// ✨ 고화질 복원 + 2세계 새 단장 점검 — 안티앨리어싱 · 픽셀 비율 · PCFSoft 2048 그림자 · 초록 대지/밝은 분위기 (실제 Chromium/WebGL2)
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8934;
const OUT = `/workspace/render-local/quality${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };
const shot = async (p, name) => { try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); } catch (e) { console.log('shot fail', name, e.message.split('\n')[0]); } };

async function openCase(name, { width, height, dsf, touch, quality }) {
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('ERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });
  await p.goto(`http://127.0.0.1:${port}/index.html?quality=${quality}&t=${Date.now()}`, { waitUntil: 'load' });
  await p.waitForSelector('#loading.done', { timeout: 180000 });
  await p.waitForTimeout(1200);
  const info = await p.evaluate(() => {
    const f = window.fishing;
    const q = f.quality;
    const dir = f.world.lights && f.world.lights.dir;
    const fillL = f.world.lights && f.world.lights.fill;
    return {
      ...q, errors: f.errors, frames: f.frames,
      touchClass: document.body.classList.contains('touch'),
      shadowMap: dir ? [dir.shadow.mapSize.x, dir.shadow.mapSize.y] : null,
      shadowEnabledCasters: !!(dir && dir.castShadow),
      fill: fillL ? fillL.intensity : null,
      waterSegs: f.world.water.geometry.index ? f.world.water.geometry.index.count / 6 : null,
      terrainVerts: f.world.terrain.geometry.attributes.position.count,
      r2Verts: f.world.realm2.terrain.geometry.attributes.position.count,
    };
  });
  return { ctx, p, errs, info, name };
}

// 1) 아이패드 820×1180 · DPR 2 · 터치 — 고화질(기본)
{
  const c = await openCase('ipad-high', { width: 820, height: 1180, dsf: 2, touch: true, quality: 'high' });
  const i = c.info;
  console.log('[ipad-high]', JSON.stringify({ ...i, canvas: i.canvas, css: i.css }));
  check(i.touchClass, '아이패드 터치 기기로 인식');
  check(i.setting === 'high' && i.antialias === true, `고화질 + MSAA 안티앨리어싱 (${i.antialias})`);
  check(Math.abs(i.pixelRatio - 2.0) < 0.01, `픽셀 비율 2.0 (${i.pixelRatio})`);
  check(i.canvas[0] === 1640 && i.canvas[1] === 2360, `캔버스 1640×2360 (${i.canvas.join('×')})`);
  check(i.dpr === 2, `기기 DPR ${i.dpr}`);
  check(i.shadows === true && i.shadowType === 2, `그림자 켜짐 · PCFSoftShadowMap (${i.shadowType})`);
  check(i.shadowEnabledCasters && i.shadowMap[0] === 2048 && i.shadowMap[1] === 2048, `그림자 맵 2048×2048 (${i.shadowMap})`);
  check(i.maxAniso >= 8, `이방성 필터링 최대치 ${i.maxAniso}`);
  check(i.terrainVerts === 225 * 225, `1세계 지형 세그먼트 224 (${Math.sqrt(i.terrainVerts) - 1})`);
  check(i.waterSegs === 200 * 200, `1세계 물 세그먼트 200 (${i.waterSegs})`);
  check(i.r2Verts === 177 * 177, `2세계 지형 세그먼트 176 (${Math.sqrt(i.r2Verts) - 1})`);
  check(i.adaptive === 1, `고화질 동적 해상도 꺼짐 (scale ${i.adaptive})`);
  const before = await c.p.evaluate(() => window.fishing.quality.pixelRatio);
  await c.p.waitForTimeout(3500);
  const after = await c.p.evaluate(() => ({ pr: window.fishing.quality.pixelRatio, adaptive: window.fishing.quality.adaptive }));
  check(after.pr === before && after.adaptive === 1, `시간이 지나도 해상도 유지 (${before} → ${after.pr}, scale ${after.adaptive})`);
  check(c.errs.length === 0 && i.errors.length === 0, `콘솔·런타임 오류 0 (${c.errs.length}/${i.errors.length})`);
  await shot(c.p, 'ipad-high-island');
  await c.ctx.close();
}

// 2) 아이폰 390×844 · DPR 3 · 터치 — 고화질(2.5배 슈퍼샘플)
{
  const c = await openCase('iphone-high', { width: 390, height: 844, dsf: 3, touch: true, quality: 'high' });
  const i = c.info;
  console.log('[iphone-high]', JSON.stringify({ pixelRatio: i.pixelRatio, canvas: i.canvas, antialias: i.antialias, shadowType: i.shadowType, shadowMap: i.shadowMap }));
  check(i.setting === 'high' && i.antialias === true, `고화질 + MSAA (${i.antialias})`);
  check(Math.abs(i.pixelRatio - 2.5) < 0.01, `픽셀 비율 2.5 (${i.pixelRatio})`);
  check(i.canvas[0] === 975 && i.canvas[1] === 2110, `캔버스 975×2110 (${i.canvas.join('×')})`);
  check(i.shadows === true && i.shadowType === 2 && i.shadowMap[0] === 2048, `PCFSoft 2048 그림자 (${i.shadowType}/${i.shadowMap})`);
  check(i.adaptive === 1, `동적 해상도 꺼짐 (${i.adaptive})`);
  check(c.errs.length === 0 && i.errors.length === 0, `콘솔·런타임 오류 0 (${c.errs.length}/${i.errors.length})`);
  await shot(c.p, 'iphone-high-island');
  await c.ctx.close();
}

// 3) 데스크톱 1024×640 · DPR 1 — 고화질(2배 슈퍼샘플) vs 보통
{
  const c = await openCase('desktop-high', { width: 1024, height: 640, dsf: 1, touch: false, quality: 'high' });
  const i = c.info;
  console.log('[desktop-high]', JSON.stringify({ pixelRatio: i.pixelRatio, canvas: i.canvas, antialias: i.antialias }));
  check(i.touchClass === false, '데스크톱은 터치 아님');
  check(Math.abs(i.pixelRatio - 2.0) < 0.01 && i.canvas[0] === 2048 && i.canvas[1] === 1280, `데스크톱 고화질 2배 (${i.pixelRatio}, ${i.canvas.join('×')})`);
  check(i.antialias === true && i.shadowType === 2 && i.terrainVerts === 257 * 257, 'MSAA · PCFSoft · 지형 256 세그먼트');
  check(c.errs.length === 0, `콘솔 오류 0 (${c.errs.length})`);
  await c.p.evaluate(() => window.fishing.ui.h.onAction('quality', { q: 'medium' }));
  await c.p.waitForTimeout(400);
  const med = await c.p.evaluate(() => window.fishing.quality);
  check(med.setting === 'medium' && med.pixelRatio <= 1.0 && med.shadows === false, `보통 전환 시 1.0배 · 그림자 끔 (${med.pixelRatio}, shadows ${med.shadows})`);
  await c.ctx.close();
}

// 4) 아이패드 보통 모드 — 해상도 상한 1.5 · 그림자 끔
{
  const c = await openCase('ipad-medium', { width: 820, height: 1180, dsf: 2, touch: true, quality: 'medium' });
  const i = c.info;
  console.log('[ipad-medium]', JSON.stringify({ pixelRatio: i.pixelRatio, canvas: i.canvas, shadows: i.shadows }));
  check(i.pixelRatio <= 1.5 + 1e-6 && i.shadows === false, `보통 화질 — 픽셀 비율 ${i.pixelRatio}, 그림자 ${i.shadows}`);
  check(c.errs.length === 0, `콘솔 오류 0 (${c.errs.length})`);
  await c.ctx.close();
}

// 5) 가벼운 컨텍스트(900×600 DPR 1 고화질): 2세계 새 단장 + 핏물호수 밝기 + 새 지형
{
  const c = await openCase('realm2-light', { width: 900, height: 600, dsf: 1, touch: false, quality: 'high' });
  const p = c.p;
  await p.evaluate(async () => {
    const S = await import('/src/sim.js');
    const f = window.fishing;
    for (const id of ['core', 'frame', 'rune']) S.addPortalPart(f.save, id);
    f.world.setPortalActive(true);
    f.teleport(86, 14, 2.55);
    f.ui.h.onAction('enter-realm2', {});
  });
  await p.waitForTimeout(1600);
  const r2 = await p.evaluate(async () => {
    const f = window.fishing;
    const r = f.world.realm2;
    const mat = r.terrain.material;
    return {
      realm: f.world.realm, island: f.world.root.visible, r2: r.group.visible, r3: f.world.realm3.group.visible,
      tanks: r.tanks ? r.tanks.length : 0, npcs: r.npcs ? r.npcs.length : 0,
      portal3: !!r.portal3, cherry: !!r.cherry, crystal: !!r.crystalWater, wf: !!r.wfPond, fall: !!r.fall, rim: !!r.rim,
      colliders: r.colliders ? r.colliders.length : 0,
      atmo: f.world.atmo.key, terrainMapName: mat.map && mat.map.name,
      worldLights: f.world.lights ? { fill: f.world.lights.fill.intensity, hemi: f.world.lights.hemi.intensity } : null,
    };
  });
  console.log('[realm2-light]', JSON.stringify(r2));
  check(r2.realm === 'realm2' && !r2.island && r2.r2 && !r2.r3, '2세계 전환 · 그룹 표시');
  check(r2.tanks === 2, `2세계 전용 아쿠아리움 2개 (${r2.tanks})`);
  check(r2.npcs === 4 && r2.portal3 && r2.colliders >= 10, `화목한 마을 주민 ${r2.npcs}명 · 선사시대 포탈 · 충돌체 ${r2.colliders}개`);
  check(r2.cherry && r2.crystal && r2.wf && r2.fall && r2.rim, '벚꽃 연못 · 수정 호수 · 폭포 계곡 · 용암 바위 테두리');
  check(r2.atmo === 'realm2' && r2.terrainMapName === 'ground', `초록 대지 지형 텍스처 (${r2.terrainMapName}) · 대기 ${r2.atmo}`);
  // 핏물호수 기슭에서 밝기 측정
  const lum = await (async () => {
    await p.evaluate(() => window.fishing.teleport(158, -58, Math.PI));
    await p.waitForTimeout(1700);
    const v = await p.evaluate(async () => {
      const f = window.fishing;
      const url = f.renderNow();
      const out = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const cv = document.createElement('canvas');
            cv.width = img.width; cv.height = img.height;
            const g = cv.getContext('2d');
            g.drawImage(img, 0, 0);
            const d = g.getImageData(0, Math.floor(cv.height * 0.45), cv.width, Math.floor(cv.height * 0.55)).data;
            let sum = 0, n = 0;
            for (let i = 0; i < d.length; i += 4 * 17) { sum += d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722; n++; }
            resolve(+(sum / Math.max(1, n)).toFixed(1));
          } catch (e) { resolve(-1); }
        };
        img.onerror = () => resolve(-2);
        img.src = url;
      });
      return { lum: out, atmo: f.world.atmo.key, fill: +f.world.lights.fill.intensity.toFixed(2), hemi: +f.world.lights.hemi.intensity.toFixed(2) };
    });
    await shot(p, 'realm2-blood-shore');
    return v;
  })();
  console.log('[realm2 blood]', JSON.stringify(lum));
  check(lum.atmo === 'blood', `핏물호수 대기 (${lum.atmo})`);
  check(lum.lum > 30, `핏물호수 기슭 화면 밝기 ${lum.lum} (어둡지 않음)`);
  check(lum.fill >= 0.8 && lum.hemi >= 1.1, `역광 보조광 유지 (fill ${lum.fill}, hemi ${lum.hemi})`);
  await p.evaluate(() => window.fishing.teleport(108, -118, Math.PI));
  await p.waitForTimeout(1500);
  await shot(p, 'realm2-village');
  await p.evaluate(() => window.fishing.teleport(185, -80, Math.PI));
  await p.waitForTimeout(1500);
  await shot(p, 'realm2-cherry');
  await p.evaluate(() => window.fishing.teleport(-135, -124, Math.PI));
  await p.waitForTimeout(1500);
  await shot(p, 'realm2-crystal');
  await p.evaluate(() => window.fishing.teleport(70, 186, Math.PI));
  await p.waitForTimeout(1500);
  await shot(p, 'realm2-waterfall');
  check(c.errs.length === 0, `2세계 여행 후 콘솔 오류 0 (${c.errs.length})`);
  await c.ctx.close();
}

console.log(fail === 0 ? '✅ 고화질 복원·2세계 단장 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
