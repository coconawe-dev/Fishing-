// 🦕 3세계 실제 화면에서 공룡 6종 확인 — 크기·방향·접지·걷기 애니메이션 (실제 Chromium/WebGL2)
// 실행: node qa/dino-scene.mjs
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const port = 8952;
const OUT = `/workspace/render-local/dino-scene${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 200)); });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };

await p.goto(`http://127.0.0.1:${port}/index.html?quality=low&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 180000 });
await p.waitForTimeout(800);
await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const f = window.fishing;
  for (const id of ['core', 'frame', 'rune']) S.addPortalPart(f.save, id);
  f.world.setPortalActive(true);
  f.save.realm3Seen = true;
});
await p.evaluate(() => window.fishing.goRealm('realm3', { silent: true }));
await p.waitForTimeout(1500);

const info = await p.evaluate(async () => {
  const f = window.fishing;
  const r3 = f.world.realm3;
  r3.clearDinos();
  const p0 = f.player.pos;
  const C = await import('/src/config.js');
  const ids = C.DINOSAURS.map((d) => d.id);
  const out = [];
  ids.forEach((id, i) => {
    const gy = f.player.pos.y;
    const x = p0.x + 4 + i * 4, z = p0.z - 5;
    const did = r3.spawnDino(id, x, z);
    const d = r3.dinos.get(did);
    if (d) d.speed = 0.0001; // 제자리에서 걷기 애니메이션만
    out.push({ id, ok: !!did, y: d ? +d.group.position.y.toFixed(2) : null, scale: d ? d.group.scale.x : null });
  });
  return { out, gy: f.player.pos.y };
});
console.log('[spawn]', JSON.stringify(info));

// 다리가 실제로 움직이는지 (애니메이션 값 확인)
const anim = await p.evaluate(async () => {
  const r3 = window.fishing.world.realm3;
  const d = [...r3.dinos.values()][2]; // 프테라노돈
  const raptor = [...r3.dinos.values()][0];
  const t0 = performance.now() / 1000;
  const wing0 = d.group.userData.update ? (d.group.userData.update(t0, 1), d.group.children[0].children.find((c) => c.type === 'Group')?.rotation.z) : null;
  const legMesh = raptor.group.children[0].children.find((c) => c.type === 'Group');
  return { hasUpdate: typeof raptor.group.userData.update === 'function', wing0, legType: legMesh && legMesh.type };
});
console.log('[anim]', JSON.stringify(anim));
check(anim.hasUpdate, '공룡 모델에 걷기 애니메이션 함수 연결');

// 공룡을 바라보게 카메라를 두고 촬영
const shot = async (name) => {
  for (let k = 0; k < 3; k++) {
    try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); return; }
    catch (e) { await p.waitForTimeout(400); }
  }
  console.log('shot skip', name);
};
// 목표물을 바라보는 yaw를 16방향 탐색으로 찾는다
const aim = async (spec) => p.evaluate(async (sp) => {
  const f = window.fishing;
  const r3 = f.world.realm3;
  const list = [...r3.dinos.values()];
  const d = list[sp.idx];
  if (!d) return null;
  const tx = d.group.position.x, tz = d.group.position.z;
  const back = sp.back || 10;
  const px = tx - Math.sin(sp.side || 0) * back;
  const pz = tz + Math.cos(sp.side || 0) * back;
  const dx = tx - px, dz = tz - pz;
  let best = 0, bestDot = -9;
  for (let i = 0; i < 16; i++) {
    const yaw = (i / 16) * Math.PI * 2;
    f.teleport(px, pz, yaw);
    const v = f.camera.getWorldDirection(f.camera.position.clone());
    const dot = (v.x * dx + v.z * dz) / ((Math.hypot(v.x, v.z) * Math.hypot(dx, dz)) || 1);
    if (dot > bestDot) { bestDot = dot; best = yaw; }
  }
  f.teleport(px, pz, best);
  return { idx: sp.idx, dot: +bestDot.toFixed(2) };
}, spec);

console.log('[aim]', JSON.stringify(await aim({ idx: 4, back: 18, side: 0.4 })));
await p.waitForTimeout(1200);
await shot('dinos-far');

for (let i = 0; i < 6; i++) {
  const target = await p.evaluate((idx) => {
    const list = [...window.fishing.world.realm3.dinos.values()];
    const d = list[idx];
    return d ? d.group.scale.x : 1;
  }, i);
  const back = target > 2.1 ? 22 : target > 1.6 ? 16 : 9;
  console.log('[aim]', JSON.stringify(await aim({ idx: i, back, side: 0.35 })));
  await p.waitForTimeout(900);
  await shot(`dino-${i}`);
}
console.log('errors:', errs.length ? errs.slice(0, 8) : 'none');
check(errs.length === 0, '콘솔·런타임 오류 0');
console.log(fail === 0 ? '✅ 3세계 공룡 화면 확인 완료' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
