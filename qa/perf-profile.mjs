// 📊 렉 원인 프로파일 — 세계·수조·공룡 농장별 draw call·삼각형·메시 수·프레임/JS 시간 측정 (실제 Chromium/WebGL2)
// 실행: node qa/perf-profile.mjs [라벨]   ※ renderer.info 는 메인 패스 값(그림자 패스 제외, three r169)
// 시나리오: 1세계 스폰 → 아쿠아리움 60마리 → 선사시대 수조 6마리 → 1세계 공룡 농장 34마리 → 3세계
//          공룡 농장 34마리(+야생) → 3세계 야생 20마리 → 2세계 마을
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
const port = 8971;
const TAG = process.argv[2] || 'run';
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 300)); });
const client = await ctx.newCDPSession(p);
await client.send('Performance.enable');

await p.goto(`http://127.0.0.1:${port}/index.html?quality=high&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 240000 });
await p.waitForTimeout(800);
console.log(`[${TAG}] booted, quality=`, JSON.stringify(await p.evaluate(() => window.fishing.quality)));

const metrics = async () => {
  const { metrics: list } = await client.send('Performance.getMetrics');
  const o = {};
  for (const m of list) o[m.name] = m.value;
  return o;
};

async function measure(label, frames = 8) {
  const m0 = await metrics();
  const res = await p.evaluate(async (n) => {
    const f = window.fishing;
    const ts = [];
    await new Promise((resolve) => {
      let k = 0;
      const step = (t) => {
        ts.push(t);
        if (++k >= n) resolve(); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const dt = [];
    for (let i = 1; i < ts.length; i++) dt.push(ts[i] - ts[i - 1]);
    dt.sort((a, c) => a - c);
    const info = f.renderInfo;
    // 씬 통계
    let visibleMeshes = 0, visibleCasters = 0, visibleTris = 0, totalMeshes = 0, instanced = 0;
    const scene = f.scene;
    scene.updateMatrixWorld(true);
    const hidden = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return true; return false; };
    scene.traverseVisible((o) => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return;
      visibleMeshes++;
      if (o.isInstancedMesh) instanced++;
      const geo = o.geometry;
      const cnt = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0);
      const inst = o.isInstancedMesh ? o.count : 1;
      visibleTris += (cnt / 3) * inst;
      if (o.castShadow) visibleCasters++;
    });
    return {
      calls: info.calls, tris: info.tris, frame: info.frame,
      visibleMeshes, visibleCasters, visibleTris: Math.round(visibleTris), instanced,
      frameMsMedian: +dt[Math.floor(dt.length / 2)].toFixed(1),
      frameMsMean: +(dt.reduce((a, c) => a + c, 0) / dt.length).toFixed(1),
      frameMsMax: +dt[dt.length - 1].toFixed(1),
      mem: { geometries: f.renderer.info.memory.geometries, textures: f.renderer.info.memory.textures, programs: f.renderer.info.programs ? f.renderer.info.programs.length : -1 },
    };
  }, frames);
  const m1 = await metrics();
  const scriptMs = ((m1.ScriptDuration - m0.ScriptDuration) * 1000);
  const taskMs = ((m1.TaskDuration - m0.TaskDuration) * 1000);
  res.scriptMsPerFrame = +(scriptMs / frames).toFixed(1);
  res.taskMsPerFrame = +(taskMs / frames).toFixed(1);
  res.label = label;
  console.log(`[${TAG}] ` + JSON.stringify(res) + ` errs=${errs.length}`);
  return res;
}

const out = [];
// 1) 1세계 스폰 지점
out.push(await measure('island-spawn'));

// 2) 아쿠아리움 — 수조 가득(60마리, 상어 8종 포함)
await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  const ids = ['coralshark', 'greatwhite', 'hammer', 'saw', 'obsidianshark', 'crimsonshark', 'megalodon', 'helicoprion'];
  const others = C.SPECIES.filter((d) => d.id !== 'crab' && !(d.model && d.model.kind === 'croc') && !ids.includes(d.id));
  f.save.aquarium.level = 5;
  f.save.aquarium.fish = [];
  ids.forEach((id, i) => f.save.aquarium.fish.push({ id, cm: (C.SPECIES_BY_ID[id]?.maxCm || 100) * 0.8, kg: 10, at: Date.now() }));
  for (let i = 0; i < 52; i++) {
    const d = others[(i * 7) % others.length];
    f.save.aquarium.fish.push({ id: d.id, cm: (d.maxCm || 50) * 0.8, kg: 3, at: Date.now() });
  }
  f.syncTank(true);
  f.world.setTankLevel(5);
  f.teleport(100, 40, -Math.PI / 2);
});
await p.waitForTimeout(500);
// 유리 앞을 바라보게
await p.evaluate(() => { const f = window.fishing; f.player.yaw = -Math.PI / 2; f.player.pitch = 0.05; });
await p.waitForTimeout(300);
out.push(await measure('island-aquarium60'));

// 3) 선사시대 수조 — 6마리 (모사사우루스·메갈로돈 등)
await p.evaluate(async () => {
  const f = window.fishing;
  f.save.prehistoricTank.fish = [
    { id: 'mosasaurus', cm: 1200, kg: 1000, at: Date.now() },
    { id: 'megalodon', cm: 1500, kg: 3000, at: Date.now() },
    { id: 'dunkleosteus', cm: 600, kg: 400, at: Date.now() },
    { id: 'plesiosaurus', cm: 900, kg: 800, at: Date.now() },
    { id: 'kronosaurus', cm: 1100, kg: 1000, at: Date.now() },
    { id: 'livyatan', cm: 1500, kg: 3000, at: Date.now() },
  ];
  f.syncPreTank(true);
  f.teleport(126, 88, 0.75);
});
await p.waitForTimeout(500);
await p.evaluate(() => { const f = window.fishing; const dx = 148 - 126, dz = 104 - 88; f.player.yaw = Math.atan2(-dx, -dz); f.player.pitch = 0.10; });
await p.waitForTimeout(300);
out.push(await measure('island-pretank6'));

// 3b) 1세계 공룡 농장 — 34마리 (3세계와 같은 save.dinoFarm 공유)
await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  f.save.dinoFarm.dinos = C.DINOSAURS.map((d) => ({ id: d.id, cm: d.maxCm * 0.7, kg: d.maxKg * 0.5, at: Date.now() }));
  f.world.islandFarm.syncFarm(f.save.dinoFarm.dinos);
  f.teleport(319, 10, Math.PI / 2);
  await new Promise((r) => setTimeout(r, 400));
});
await p.waitForTimeout(900);
out.push(await measure('island-farm34'));

// 4) 3세계 — 공룡 농장 34마리 + 야생 20마리
await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const S = await import('/src/sim.js');
  const f = window.fishing;
  for (const id of ['core', 'frame', 'rune']) S.addPortalPart(f.save, id);
  f.world.setPortalActive(true);
  f.save.realm3Seen = true;
  f.save.dinoFarm.dinos = C.DINOSAURS.map((d, i) => ({ id: d.id, cm: d.maxCm * 0.7, kg: d.maxKg * 0.5, at: Date.now() }));
  f.goRealm('realm3', { silent: true });
  await new Promise((r) => setTimeout(r, 500));
});
await p.waitForTimeout(1500);
await p.evaluate(() => { const f = window.fishing; f.teleport(-100, 30, Math.PI / 2); f.player.yaw = Math.PI / 2; f.player.pitch = 0.03; });
await p.waitForTimeout(700);
out.push(await measure('realm3-farm34'));

// 5) 3세계 — 야생 공룡 20마리 (캠프 근처)
await p.evaluate(async () => {
  const f = window.fishing;
  f.teleport(-20, 40, Math.PI / 2);
  f.player.yaw = Math.PI / 2;
  await new Promise((r) => setTimeout(r, 300));
});
await p.waitForTimeout(1200);
out.push(await measure('realm3-wild20'));

// 6) 2세계 마을
await p.evaluate(async () => {
  const f = window.fishing;
  f.goRealm('realm2', { silent: true });
  await new Promise((r) => setTimeout(r, 400));
  f.teleport(108, -104, Math.PI);
  f.player.yaw = Math.PI; f.player.pitch = 0.03;
});
await p.waitForTimeout(1200);
out.push(await measure('realm2-village'));

console.log(`[${TAG}] errors:`, JSON.stringify(errs.slice(0, 5)));
await b.close();
srv.kill();
