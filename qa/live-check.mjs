// 🌐 라이브(GitHub Pages) 최종 확인 — 콘솔 오류 0 · 공룡 6종 로드 · 새 기능 반영
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const OUT = `/workspace/render-local/live${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const URL = 'https://coconawe-dev.github.io/Fishing-/?v=25';
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport: { width: 1100, height: 720 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 200)); });
let fail = 0;
const check = (c, m) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); if (!c) fail++; };

await p.goto(URL, { waitUntil: 'load', timeout: 120000 });
await p.waitForSelector('#loading.done', { timeout: 240000 });
await p.waitForTimeout(1500);

const boot = await p.evaluate(() => ({
  hasFishing: !!window.fishing,
  errors: window.fishing ? window.fishing.errors.slice(0, 5) : [],
  version: document.querySelector('.note') ? '' : '',
  dinos: !!window.fishing && !!window.fishing.world.realm3,
}));
check(boot.hasFishing, '라이브 게임 부팅');
check(boot.errors.length === 0, `부팅 오류 ${boot.errors.length}건`);

// 2세계 가격 · 화석 확률 · 전용 수조 제거가 라이브에 반영됐는지
const cfg = await p.evaluate(async () => {
  const C = await import(new URL('src/config.js', location.href).href);
  const r2 = C.FISH.filter((f) => ['magma', 'blood', 'legendriver', 'cherry', 'crystal', 'waterfall'].includes(f.biome));
  return {
    realm2: r2.length, maxPrice: Math.max(...r2.map((f) => f.price)), minPrice: Math.min(...r2.map((f) => f.price)),
    fossilChance: C.FOSSIL_CHANCE, fossilBoost: C.PARTS.find((x) => x.id === 'rod11').fossilBoost,
    realmTanks: C.REALM_TANKS.length,
  };
});
console.log('[cfg]', JSON.stringify(cfg));
check(cfg.realm2 === 24 && cfg.maxPrice === 55000, `2세계 24종 · 최고가 ${cfg.maxPrice}G`);
check(Math.abs(cfg.fossilChance - 0.05) < 1e-9 && cfg.fossilBoost === 4, `화석 ${(cfg.fossilChance * 100).toFixed(0)}% · 로드 ×${cfg.fossilBoost}`);
check(cfg.realmTanks === 0, '2세계 전용 아쿠아리움 없음');

// 3세계 선사시대 2.4배 확장 · 34종 공룡 농장이 라이브에 반영됐는지
const r3 = await p.evaluate(async () => {
  const R = await import(new URL('src/realm3.js', location.href).href);
  const C = await import(new URL('src/config.js', location.href).href);
  const lake = C.REALM3_POIS.find((x) => x.id === 'r3lake');
  return {
    half: R.R3_HALF, edge: R.R3_EDGE, fence: R.R3_FENCE_R, capacity: C.DINO_FARM.capacity,
    lakeH: +R.realm3HeightAt(lake.x, lake.z).toFixed(1), pois: C.REALM3_POIS.length,
  };
});
console.log('[realm3]', JSON.stringify(r3));
check(r3.half >= 660 && r3.edge >= 560 && r3.fence >= 40 && r3.capacity === 34 && r3.lakeH > -1.15 && r3.pois >= 5, `3세계 선사시대 2.4배 확장 · 공룡 농장 ${r3.capacity}마리 · 울타리 ${r3.fence}m`);

// 공룡 6종 모델 생성 확인
const dinos = await p.evaluate(async () => {
  const M = await import(new URL('src/models.js', location.href).href);
  const C = await import(new URL('src/config.js', location.href).href);
  const out = [];
  for (const d of C.DINOSAURS) {
    const g = M.buildDino(d);
    let meshes = 0;
    g.traverse((o) => { if (o.isMesh) meshes++; });
    out.push({ id: d.id, meshes, anim: typeof g.userData.update === 'function' });
  }
  return out;
});
console.log('[dinos]', JSON.stringify(dinos));
check(dinos.length === 34 && dinos.every((d) => d.meshes >= 12 && d.anim), `공룡 ${dinos.length}종 모델·애니메이션 라이브 로드`);

// 상어 8종 재구성 모델 확인 (등·가슴·배·뒷·꼬리지느러미, 아가미, 이빨·나선이빨, NaN 0)
const sharks = await p.evaluate(async () => {
  const M = await import(new URL('src/models.js', location.href).href);
  const C = await import(new URL('src/config.js', location.href).href);
  const ids = ['coralshark', 'greatwhite', 'hammer', 'saw', 'obsidianshark', 'crimsonshark', 'megalodon', 'helicoprion'];
  const out = [];
  for (const id of ids) {
    const def = C.SPECIES_BY_ID[id];
    if (!def) { out.push({ id, missing: true }); continue; }
    const g = M.buildFish(def);
    let meshes = 0, nan = false;
    g.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      const pa = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
      if (!pa) return;
      for (let i = 0; i < pa.count; i++) if (!Number.isFinite(pa.getX(i)) || !Number.isFinite(pa.getY(i)) || !Number.isFinite(pa.getZ(i))) { nan = true; break; }
    });
    out.push({ id, meshes, nan, anim: typeof g.userData.update === 'function' });
  }
  return out;
});
console.log('[sharks]', JSON.stringify(sharks));
check(sharks.length === 8 && sharks.every((x) => x.meshes >= 10 && !x.nan && x.anim), `상어 8종 재구성 모델 라이브 로드 (파츠 ${sharks.map((x) => x.meshes).join('/')})`);

// 샘플보기 문구 정규화 (따옴표·공백 무시)
const sample = await p.evaluate(() => {
  const f = window.fishing;
  const a = f.normalizeSampleCode('  “샘플보기  피클 낚시” ');
  const r = f.submitSampleCode('샘플보기피클낚시');
  const on = f.operator.active;
  if (on) f.ui.h.onAction('sample-view', {});
  return { a, r, on };
});
check(sample.a === '샘플보기피클낚시' && sample.on === true, '라이브 샘플보기 정규화·입력 동작');

await p.screenshot({ path: `${OUT}/live.png`, timeout: 90000 }).catch(() => {});
console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
check(errs.length === 0, `라이브 콘솔 오류 0 (${errs.length})`);
console.log(fail === 0 ? '✅ 라이브 확인 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
process.exit(fail ? 1 : 0);
