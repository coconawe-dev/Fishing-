// 물고기 전수 렌더 → 스크린샷 (Chromium WebGL)
// 실행: node qa/fish-shots.mjs [view] [count]
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const view = process.argv[2] || 'side';
const per = Number(process.argv[3] || 12);
const only = process.argv[4] || '';
const OUT = process.argv[5] || `/workspace/render-local/fish/${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });

// 로컬 서버
const port = 8891;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });


await p.goto(`http://127.0.0.1:${port}/qa/fish-grid.html?view=${view}&from=0&count=1`, { waitUntil: 'load' });
const n = await p.evaluate(async () => { const c = await import('../src/config.js'); return c.FISH.length + c.PREHISTORIC.length; });

const shots = [];
for (let i = 0; i < n; i += per) {
  const q = `view=${view}&from=${i}&count=${per}${only ? '&id=' + only : ''}`;
  await p.goto(`http://127.0.0.1:${port}/qa/fish-grid.html?${q}&t=${Date.now()}`, { waitUntil: "load" });
  await p.waitForFunction(() => window.__done === true, null, { timeout: 30000 });
  await p.waitForTimeout(220);
  const file = `${OUT}/${view}-${String(i).padStart(3, '0')}.png`;
  await p.screenshot({ path: file });
  shots.push(file);
  console.log('shot', file);
}
console.log('errors:', errs.length ? errs.slice(0, 10) : 'none');
console.log('shots:', shots.length);
await b.close();
srv.kill();
