// 상어 전 종 6면(측면·정면·3·4·위·뒤·아래) 렌더 → 스크린샷 (Chromium WebGL)
// 실행: node qa/shark-shots.mjs [outDir] [ids] [t]
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || '/workspace/render-local/shark';
const argIds = process.argv[3] || 'coralshark,hammer,saw,greatwhite,obsidianshark,crimsonshark,megalodon,helicoprion';
const t = process.argv[4] || '1.2';
const zoom = process.argv[5] || '';
const ids = argIds.split(',');
fs.mkdirSync(OUT, { recursive: true });

const port = 8894;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport: { width: 1500, height: 1200 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });

for (const id of ids) {
  await p.goto(`http://127.0.0.1:${port}/qa/shark-grid.html?id=${id}&t=${t}&zoom=${zoom}&r=${Date.now()}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__done === true, null, { timeout: 60000 });
  await p.waitForTimeout(180);
  const file = `${OUT}/${id}${zoom ? '-' + zoom : ''}.png`;
  await p.screenshot({ path: file, timeout: 90000 });
  console.log('shot', file);
}
console.log('errors:', errs.length ? errs.slice(0, 8) : 'none');
await b.close();
srv.kill();
