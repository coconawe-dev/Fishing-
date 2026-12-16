// 선사시대 수조·먹이·멀티 화면 점검
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8912;
const OUT = `/workspace/render-local/pre${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 600 } });
const p = await ctx.newPage();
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

// 화석·부활·구매·전시 상태 만들기
await p.evaluate(async () => {
  const M = await import('/src/sim.js?a=1');
  const f = window.fishing;
  f.setGold(400000);
  for (const id of ['megalodon', 'mosasaurus', 'plesiosaurus']) {
    f.save.fossils[id] = 10;
    M.reviveFossil(f.save, id);
    M.buyPrehistoric(f.save, id);
    M.addToPrehistoricTank(f.save, id);
  }
  f.syncPreTank(true);
  return f.save.prehistoricTank.fish.length;
});
await p.waitForTimeout(800);

const face = async (x, z, tx, tz) => {
  const yaw = Math.atan2(-(tx - x), -(tz - z));
  await p.evaluate(([x, z, yaw]) => window.fishing.teleport(x, z, yaw), [x, z, yaw]);
};
await face(140, 92, 148, 104);
await p.waitForTimeout(2500);
await shot('p1-prehistoric-hall');
await face(146, 74, 148, 104);
await p.waitForTimeout(2500);
await shot('p2-prehistoric-front');

// 먹이 뿌리기 (시트를 닫고 3D 연출)
await p.evaluate(() => { const f = window.fishing; f.save.feeds.normal = 5; f.openShop('prehistoric'); });
await p.waitForTimeout(600);
await p.evaluate(() => window.fishing.ui.h.onAction('sprinkle-pre', { id: 'normal' }));
await p.waitForTimeout(900);
await shot('p3-pre-sprinkle');
await p.waitForTimeout(2200);
await shot('p4-pre-eat');

// 아쿠아리움 가까이
await face(110, 33, 112, 40);
await p.waitForTimeout(1200);
await p.evaluate(async () => {
  const M = await import('/src/sim.js?a=1');
  const f = window.fishing;
  for (const id of ['clown', 'butterfly', 'goldfish', 'seahorse', 'bluetang', 'crab', 'tuna', 'pira']) f.forceCatch(id);
  let g = 0;
  while (f.save.bag.length && g++ < 30) M.addToAquarium(f.save, 0, Date.now());
  f.syncTank(true);
  f.save.feeds.normal = 8;
  f.player.pitch = -0.1;
  return f.save.aquarium.fish.length;
});
await p.waitForTimeout(1800);
await shot('a1-tank-close');
await p.evaluate(() => window.fishing.ui.h.onAction('sprinkle-aq', { id: 'normal' }));
await p.waitForTimeout(900);
await shot('a2-aq-sprinkle');
await p.waitForTimeout(1600);
await shot('a3-aq-eat');

// 멀티 — 같은 허브를 쓰는 두 번째 페이지
const p2 = await ctx.newPage();
p2.on('pageerror', (e) => errs.push('ERR2 ' + e.message));
await p2.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p2.waitForSelector('#loading.done', { timeout: 120000 });
await p2.waitForTimeout(1000);
// 1번 페이지의 허브를 2번 페이지에 옮길 수 없으므로, 2번에서 만든 허브를 1번에 주입한다
await p2.evaluate(() => {
  const f = window.fishing;
  f.teleport(36, 50, Math.PI * 1.5);
  return true;
});
await p.evaluate(() => window.fishing.teleport(30, 52, Math.PI * 1.5));
await p2.evaluate(async () => {
  const f = window.fishing;
  const hub = new f.MemoryHub();
  f.startNetWithHub(hub);
  const n = f.makeNet();
  f.attachNet(n);
  await n.host('친구');
  return n.roomCode;
});
await p.waitForTimeout(1500);
await shot('m1-party-self');
console.log('errors:', errs.length ? errs.slice(0, 8) : 'none');
console.log('OUT', OUT);
await b.close();
srv.kill();
