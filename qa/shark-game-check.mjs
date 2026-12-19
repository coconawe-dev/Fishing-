// 🦈 상어 전 종 인게임 확인 — 손에 들기(1인칭) · 아쿠아리움 수조 · 선사시대 수조 캡처
// 실행: node qa/shark-game-check.mjs [outDir]
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const OUT = process.argv[2] || '/workspace/render-local/shark-game';
fs.mkdirSync(OUT, { recursive: true });
const port = 8919;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport: { width: 960, height: 640 } });
const errs = [];
p.on('pageerror', (e) => { errs.push('ERR ' + e.message); console.log('ERR', e.message); });
p.on('console', (m) => { if (m.type() === 'error') { errs.push('CERR ' + m.text()); console.log('CERR', m.text()); } });

await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 120000 });
await p.waitForTimeout(1200);

const SHARKS = ['coralshark', 'greatwhite', 'hammer', 'saw', 'obsidianshark', 'crimsonshark', 'megalodon', 'helicoprion'];
const shot = async (name) => {
  for (let i = 0; i < 3; i++) {
    try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); console.log('shot', name); return; } catch (e) { await p.waitForTimeout(800); }
  }
};

// 0) 선사시대 상어 2종 — 가방(들기)에는 들어가지 않으므로 세계에 직접 띄워 눈으로 확인
for (const id of ['megalodon', 'helicoprion']) {
  const ok = await p.evaluate((id) => {
    const f = window.fishing;
    f.ui.closeSheet && f.ui.closeSheet();
    return !!f.debugFish(id, 1200);
  }, id);
  await p.waitForTimeout(700);
  await shot(`world-${id}`);
  await p.evaluate((id) => window.fishing.debugFish(id, 1200), id); // 토글(다시 띄워 위치 유지)
  await p.waitForTimeout(150);
  await shot(`world-${id}-b`);
  await p.evaluate((id) => window.fishing.debugFish(id, 1200), id);
  await p.waitForTimeout(150);
}

// 1) 손에 들기 — 1인칭 화면
for (const id of SHARKS) {
  const ok = await p.evaluate((id) => {
    const f = window.fishing;
    f.ui.closeSheet && f.ui.closeSheet();
    f.putAway();
    if (!f.save.codex[id]) f.forceCatch(id);
    let idx = f.save.bag.findIndex((it) => it.id === id);
    if (idx < 0) { f.forceCatch(id); idx = f.save.bag.findIndex((it) => it.id === id); }
    if (idx < 0) return false;
    f.holdBag(idx);
    return true;
  }, id);
  await p.waitForTimeout(900);
  await shot(`hold-${id}`);
  await p.evaluate(() => window.fishing.putAway());
  await p.waitForTimeout(200);
}

// 2) 아쿠아리움 수조 — 일반 상어 6종
const aq = await p.evaluate(async () => {
  const f = window.fishing;
  const M = await import('/src/sim.js?c=1');
  const ids = ['coralshark', 'greatwhite', 'hammer', 'saw', 'obsidianshark', 'crimsonshark'];
  for (const id of ids) {
    const idx = f.save.bag.findIndex((it) => it.id === id);
    if (idx >= 0) M.addToAquarium(f.save, idx, Date.now());
  }
  f.syncTank(true);
  return { tank: f.save.aquarium.fish.filter((x) => ids.includes(x.id)).length };
});
console.log('aquarium', JSON.stringify(aq));
// 아쿠아리움 수조의 파노라마 창은 서쪽(-X)을 향하므로 물에 빠지지 않는 서쪽 관람석에서 본다
const lookYawN = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));
const tankSpots = [[102, 40], [100.5, 37.5], [102.5, 35.2]].map(([x, z], i) => [`tank-${i + 1}`, x, z, lookYawN(x, z, 112, 40)]);
for (const [name, x, z, yaw] of tankSpots) {
  await p.evaluate(([x, z, yaw]) => { window.fishing.teleport(x, z, yaw); if (window.fishing.player) window.fishing.player.pitch = 0.04; }, [x, z, yaw]);
  await p.waitForTimeout(1800);
  await shot(name);
}

// 3) 선사시대 수조 — 메갈로돈 · 헬리코프리온
const pre = await p.evaluate(async () => {
  const f = window.fishing;
  const M = await import('/src/sim.js?c=1');
  const out = {};
  for (const id of ['megalodon', 'helicoprion']) {
    f.save.fossils[id] = 10;
    M.reviveFossil(f.save, id);
    f.save.gold = 500000;
    M.buyPrehistoric(f.save, id, 10);
    out[id] = !!M.addToPrehistoricTank(f.save, id, Date.now()).ok;
  }
  f.syncPreTank(true);
  const pp = f.world.prePos || f.world.preTank && f.world.preTank.inner && f.world.preTank.inner.getWorldPosition(new f.player.pos.constructor());
  out.prePos = pp ? [pp.x, pp.z] : null;
  out.preFish = f.save.prehistoricTank.fish.map((x) => x.id);
  out.rot = f.world.preTank && f.world.preTank.group ? f.world.preTank.group.rotation.y : -2.4;
  return out;
});
console.log('pre', JSON.stringify(pre));
if (pre.prePos) {
  const [px, pz] = pre.prePos;
  const lookYaw = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));
  // 수조가 언덕 위에 있어 정면(+Z 로컬)으로 28m 떨어진 지점이 가장 잘 보인다
  const rot = typeof pre.rot === 'number' ? pre.rot : -2.4;
  const nx = Math.sin(rot), nz = Math.cos(rot);
  const preSpots = [28, 31].map((d, i) => {
    const x = px + nx * d, z = pz + nz * d;
    return [`pre-front-${i + 1}`, x, z, lookYaw(x, z, px, pz)];
  });
  for (const [name, x, z, yaw] of preSpots) {
    const at = await p.evaluate(([x, z, yaw]) => {
      window.fishing.teleport(x, z, yaw);
      window.fishing.player.pitch = 0.20;
      const pp = window.fishing.player.pos;
      return [pp.x, pp.y, pp.z, yaw];
    }, [x, z, yaw]);
    console.log(name, at.map((v) => +v.toFixed(1)));
    await p.waitForTimeout(1800);
    await shot(name);
  }
}
console.log('errors:', errs.length ? errs.slice(0, 8) : 'none');
await b.close();
srv.kill();
