// 기본 부팅·상태 점검
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
const port = 8919;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 700, height: 460 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });
await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 120000 });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
  const f = window.fishing;
  const lights = [];
  f.scene.traverse((o) => { if (o.isLight) lights.push(o.type.slice(0, 4) + ':' + o.intensity.toFixed(1)); });
  return {
    errors: f.errors,
    frames: f.frames,
    atmo: f.world.atmo.key,
    lights: lights.slice(0, 3),
    tank: !!f.tank, preTank: !!f.preTank,
    shops: f.world.shops.length,
    pois: [...document.querySelectorAll('[data-act="travel"]')].length,
    view: f.viewModeOf,
  };
});
console.log(JSON.stringify(info));
console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
await p.screenshot({ path: '/workspace/render-local/final-boot.png', timeout: 90000 });
await b.close(); srv.kill();
