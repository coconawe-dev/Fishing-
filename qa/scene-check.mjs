// 장면 점검 2 — 선사시대 수조·탑승 자세·친구 캐릭터·먹이 연출
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8913;
const OUT = `/workspace/render-local/scene${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });
const shot = async (name) => {
  for (let i = 0; i < 4; i++) {
    try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000, animations: 'disabled' }); console.log('shot', name); return; }
    catch (e) { await p.waitForTimeout(1200); }
  }
};
await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 120000 });
await p.waitForTimeout(1500);

const face = async (x, z, tx, tz) => {
  const yaw = Math.atan2(-(tx - x), -(tz - z));
  await p.evaluate(([x, z, yaw]) => window.fishing.teleport(x, z, yaw), [x, z, yaw]);
};

// 1) 선사시대 전시관 (멀리서 전체)
await face(150, 45, 148, 104);
await p.evaluate(async () => {
  const M = await import('/src/sim.js?b=1');
  const f = window.fishing;
  f.setGold(400000);
  for (const id of ['megalodon', 'mosasaurus', 'plesiosaurus']) {
    f.save.fossils[id] = 10; M.reviveFossil(f.save, id); M.buyPrehistoric(f.save, id); M.addToPrehistoricTank(f.save, id);
  }
  f.syncPreTank(true);
});
await p.waitForTimeout(2600);
await shot('s1-hall-wide');

await face(117, 72, 148, 104);
await p.waitForTimeout(2600);
await shot('s2-hall-front');

// 2) 아쿠아리움 가까이 (수조 물고기 크기)
await face(112, 30, 112, 40);
await p.evaluate(async () => {
  const M = await import('/src/sim.js?b=1');
  const f = window.fishing;
  for (const id of ['clown', 'butterfly', 'goldfish', 'seahorse', 'bluetang', 'pira', 'bungeo', 'trout']) f.forceCatch(id);
  let g = 0;
  while (f.save.bag.length && g++ < 40) M.addToAquarium(f.save, 0, Date.now());
  f.syncTank(true);
  f.save.feeds.normal = 9;
});
await p.waitForTimeout(2400);
await shot('s3-aquarium');

await p.evaluate(() => window.fishing.sprinkleTank('normal'));
await p.waitForTimeout(1000);
await shot('s4-aq-feed');
await p.waitForTimeout(1800);
await shot('s5-aq-eat');

// 3) 차에 타고 3인칭 (운전석 캐릭터)
await p.evaluate(() => { const f = window.fishing; f.teleport(34, 60, Math.PI); f.boardCar(); f.setViewMode('tp'); });
await p.waitForTimeout(2400);
await shot('s6-car-seat');

// 4) 친구 캐릭터 (걷기·낚시·물고기·보트)
await p.evaluate(() => {
  const f = window.fishing;
  f.teleport(30, 52, Math.PI);
  f.setViewMode('tp');
  f.debugPeer('친구', 30, 47, 'foot', { yaw: Math.PI, run: true, hold: 'bungeo' });
  f.debugPeer('낚시꾼', 34, 49, 'foot', { yaw: Math.PI * 0.8, fishing: true });
});
await p.waitForTimeout(2400);
await shot('s7-friends');

console.log('errors:', errs.length ? errs.slice(0, 8) : 'none');
console.log('OUT', OUT);
await b.close();
srv.kill();
