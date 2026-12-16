// 게임 화면 점검 — 아쿠아리움·화석·선사시대·시점·멀티
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const root = '/workspace/Fishing-';
const OUT = `/workspace/render-local/game/run${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const port = 8896;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 600 }, hasTouch: false });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });

const shot = async (name) => {
  for (let i = 0; i < 4; i++) {
    try {
      await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000, animations: 'disabled' });
      console.log('shot', name);
      return;
    } catch (e) {
      console.log('retry', name, i, e.message.slice(0, 40));
      await p.waitForTimeout(1200);
    }
  }
};
const wait = (ms) => p.waitForTimeout(ms);

await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 120000 });
await wait(1500);
console.log('boot errors:', await p.evaluate(() => window.fishing.errors));
await shot('01-village');

// 아쿠아리움 앞 — 수조를 바라본다
const face = async (x, z, tx, tz) => {
  const yaw = Math.atan2(-(tx - x), -(tz - z));
  await p.evaluate(([x, z, yaw]) => window.fishing.teleport(x, z, yaw), [x, z, yaw]);
};
await face(103, 24, 112, 40);
await wait(1600);
await shot('02-tank-outside');

// 물고기 몇 마리 넣고
await p.evaluate(() => {
  const f = window.fishing;
  const ids = ['pira', 'clown', 'butterfly', 'goldfish', 'seahorse', 'crab', 'tuna', 'greatwhite'];
  for (const id of ids) f.forceCatch(id);
  for (let i = 0; i < 8; i++) { const r = f.save.bag; if (r.length) { /* noop */ } }
  return true;
});
await p.evaluate(async () => {
  const M = await import('/src/sim.js?q=1');
  const f = window.fishing;
  let guard = 0;
  while (f.save.bag.length && guard++ < 20) M.addToAquarium(f.save, 0, Date.now());
  f.syncTank(true);
  return f.save.aquarium.fish.length;
});
await wait(2000);
await shot('03-tank-fish');

// 먹이 뿌리기
await p.evaluate(() => { window.fishing.openAquarium(); });
await wait(1600);
await shot('04-aquarium-ui');
await p.evaluate(() => {
  const f = window.fishing;
  f.save.feeds.normal = 5;
  f.ui.h.onAction('sprinkle-aq', { id: 'normal' });
});
await wait(900);
await shot('05-feeding');
await wait(2200);
await shot('06-feeding-late');

// 레벨 업
const lv = await p.evaluate(() => {
  const f = window.fishing;
  f.setGold(300000);
  f.openAquarium();
  f.ui.h.onAction('upgrade-aquarium', {});
  return { level: f.save.aquarium.level, cap: f.save.aquarium.fish.length };
});
console.log('level up', lv);
await wait(500);
await shot('07-level-up');

// 화석 교환소
await face(84, 88, 92, 96);
await wait(1800);
await shot('08-fossil-exchange');
const foss = await p.evaluate(() => {
  const f = window.fishing;
  f.openShop('fossil');
  return f.save.fossils;
});
await wait(1500);
await shot('09-fossil-ui');
// 화석 10개 → 부활 → 구매 → 수조
const rev = await p.evaluate(() => {
  const f = window.fishing;
  f.save.fossils.megalodon = 10;
  f.ui.h.onAction('revive-fossil', { id: 'megalodon' });
  const afterRevive = { revived: !!f.save.revived.megalodon, fossils: f.save.fossils.megalodon, gold: f.save.gold };
  f.ui.h.onAction('buy-prehistoric', { id: 'megalodon' });
  const afterBuy = { owned: f.save.prehistoric.length, gold: f.save.gold };
  f.ui.h.onAction('prehistoric-add', { id: 'megalodon' });
  return { afterRevive, afterBuy, tank: f.save.prehistoricTank.fish.length };
});
console.log('fossil flow', rev);
await wait(500);
await shot('10-fossil-revived');

// 선사시대 수조
await face(135, 92, 148, 104);
await wait(2400);
await shot('11-prehistoric-tank');
await p.evaluate(() => { const f = window.fishing; f.save.feeds.normal = 5; f.openShop('prehistoric'); });
await wait(1500);
await shot('12-prehistoric-ui');
await p.evaluate(() => window.fishing.ui.h.onAction('sprinkle-pre', { id: 'normal' }));
await wait(2400);
await shot('13-prehistoric-feeding');

// 시점 전환
await p.evaluate(() => window.fishing.teleport(30, 52, Math.PI));
await wait(900);
await p.evaluate(() => window.fishing.ui.h.onAction('view-toggle', {}));
await wait(1600);
await shot('14-third-person');

// 1인칭 내려다보기
await p.evaluate(() => {
  const f = window.fishing;
  f.ui.h.onAction('view-toggle', {});
  f.player.pitch = -1.0;
});
await wait(1600);
await shot('15-first-person-look-down');

// 멀티 (루프백) — 두 번째 클라이언트
const p2 = await ctx.newPage();
p2.on('pageerror', (e) => errs.push('ERR2 ' + e.message));
await p2.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p2.waitForSelector('#loading.done', { timeout: 120000 });
await wait(1200);
const hub = await p.evaluate(() => {
  const f = window.fishing;
  const h = new f.MemoryHub();
  f.startNetWithHub(h);
  return true;
});
await p2.evaluate(() => {
  const f = window.fishing;
  if (!window.__hub) window.__hub = null;
  return true;
});
// 공유 허브는 페이지 사이에 넘길 수 없으므로, 각 페이지에서 같은 hub 를 쓰도록 주입
await p.evaluate(() => { window.__hub = new (window.fishing.MemoryHub)(); window.fishing.startNetWithHub(window.__hub); });
await p2.evaluate(() => { window.__hub = null; });
console.log('hub ready', hub);

await p.evaluate(async () => { await window.fishing.makeNet().host('지우'); });
await wait(600);
await shot('16-party');

// 콘솔 에러
console.log('errors:', errs.length ? errs.slice(0, 12) : 'none');
console.log('fps frames', await p.evaluate(() => window.fishing.frames));
await b.close();
srv.kill();
