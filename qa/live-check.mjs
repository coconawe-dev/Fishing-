// 🌐 라이브(GitHub Pages) 최종 확인 — 콘솔 오류 0 · 공룡 6종 로드 · 새 기능 반영
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const OUT = `/workspace/render-local/live${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const URL = 'https://coconawe-dev.github.io/Fishing-/?v=28';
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
  const rods = C.PARTS.filter((x) => x.slot === 'rod');
  const byId = Object.fromEntries(rods.map((r) => [r.id, r]));
  return {
    realm2: r2.length, maxPrice: Math.max(...r2.map((f) => f.price)), minPrice: Math.min(...r2.map((f) => f.price)),
    fossilChance: C.FOSSIL_CHANCE, fossilBoost: byId.rod11.fossilBoost,
    realmTanks: C.REALM_TANKS.length,
    rodCount: rods.length,
    newRods: ['rod13', 'rod14', 'rod15', 'rod16', 'rod17', 'rod18', 'rod19', 'rod20', 'rod21', 'rod22'].map((id) => byId[id] ? `${id}:${byId[id].cost}:${byId[id].fossilBoost || 0}:${byId[id].portalBoost || 0}` : `MISSING:${id}`),
    rod22: byId.rod22 && { cost: byId.rod22.cost, rareBoost: byId.rod22.rareBoost, maxKg: byId.rod22.maxKg },
    rod17: byId.rod17 && { affinity: byId.rod17.affinity, cost: byId.rod17.cost },
    rod21: byId.rod21 && { fossilBoost: byId.rod21.fossilBoost, portalBoost: byId.rod21.portalBoost },
  };
});
console.log('[cfg]', JSON.stringify(cfg));
check(cfg.realm2 === 24 && cfg.maxPrice === 55000, `2세계 24종 · 최고가 ${cfg.maxPrice}G`);
check(Math.abs(cfg.fossilChance - 0.05) < 1e-9 && cfg.fossilBoost === 4, `화석 ${(cfg.fossilChance * 100).toFixed(0)}% · 로드 ×${cfg.fossilBoost}`);
check(cfg.realmTanks === 0, '2세계 전용 아쿠아리움 없음');
check(cfg.rodCount === 21, `라이브 로드 21종 (${cfg.rodCount})`);
check(cfg.newRods.length === 10 && !cfg.newRods.some((x) => x.startsWith('MISSING')), `확장 로드 10종(rod13~rod22) 라이브 반영: ${cfg.newRods.map((x) => x.split(':')[0]).join(',')}`);
check(cfg.rod22 && cfg.rod22.cost === 10000000 && cfg.rod22.rareBoost === 0.35 && cfg.rod22.maxKg === 2000000, '창세의 궁극대 1,000만 G · 희귀 +35% · 2,000톤 라이브 반영');
check(cfg.rod17 && cfg.rod17.affinity && cfg.rod17.affinity.join(',') === 'magma' && cfg.rod17.cost === 680000, '용암심장 내열대 용암 특화 · 680,000G 라이브 반영');
check(cfg.rod21 && cfg.rod21.fossilBoost === 12 && cfg.rod21.portalBoost === 3, '시공 화석 발굴함 화석 ×12 · 포탈 ×3 라이브 반영');
const liveShop = await p.evaluate(() => {
  const f = window.fishing;
  f.setGold(12000000);
  f.openShop('rodshop');
  const cards = [...document.querySelectorAll('#sheet-body .card')];
  const text = document.querySelector('#sheet-body').textContent;
  const out = {
    cards: cards.length,
    special: document.querySelectorAll('#sheet-body .card.special-rod').length,
    fossil: document.querySelectorAll('#sheet-body .card.fossil-rod').length,
    topTier: document.querySelectorAll('#sheet-body .card.top-tier').length,
    tierMax: document.querySelectorAll('#sheet-body .card.tier-max').length,
    hasUlt: text.includes('창세의 궁극대') && text.includes('10,000,000') && text.includes('희귀 +35%'),
    hasMagma: text.includes('용암심장 내열대') && text.includes('◎ 용암') && text.includes('480톤'),
    hasTreasure: text.includes('시공 화석 발굴함') && text.includes('포탈 부품 ×3.0'),
  };
  f.ui.closeSheet();
  return out;
});
console.log('[liveShop]', JSON.stringify(liveShop));
check(liveShop.cards === 21 && liveShop.special === 5 && liveShop.fossil === 3 && liveShop.topTier === 15 && liveShop.tierMax === 2, `라이브 낚싯대 상점 카드 21장 · 특화 5 · 화석 3 · 최상위 2`);
check(liveShop.hasUlt && liveShop.hasMagma && liveShop.hasTreasure, '라이브 상점에 새 낚싯대 특징(특화 지역·화석/포탈 배율·희귀 보너스) 표시');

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

// 새 3세계(천공의 성운) · 포탈 부품 10종 · 낮은 드롭률 · 공룡 탑승 2m 규칙이 라이브에 반영됐는지
const r4 = await p.evaluate(async () => {
  const R = await import(new URL('src/realm4.js', location.href).href);
  const C = await import(new URL('src/config.js', location.href).href);
  const S = await import(new URL('src/sim.js', location.href).href);
  const fish = C.FISH.filter((f) => C.REALM4_BIOME_IDS.includes(f.biome));
  const s = S.defaultSave();
  s.portal4.dry = 0;
  return {
    biomes: C.REALM4_BIOME_IDS.join(','), fish: fish.length, mythic: fish.filter((f) => f.rarity === 'mythic').length,
    maxCm: Math.max(...fish.map((f) => f.maxCm)),
    bNebula: R.realm4BiomeAt(R.R4_NEBULA.x, R.R4_NEBULA.z), bStar: R.realm4BiomeAt(R.R4_STARFALL.x, R.R4_STARFALL.z),
    bReef: R.realm4BiomeAt(R.R4_SKYREEF.x, R.R4_SKYREEF.z), bAurora: R.realm4BiomeAt(R.R4_AURORA[3][0], R.R4_AURORA[3][1]),
    spawnH: +R.realm4HeightAt(C.REALM4.spawn.x, C.REALM4.spawn.z).toFixed(2),
    parts: C.PORTAL4_PARTS.length, need: C.PORTAL4_NEED, dropBase: C.PORTAL4_DROP.base, dropMax: C.PORTAL4_DROP.max,
    portalInR2: !!C.REALM2.realm4Portal, pois: C.REALM4_POIS.length,
    portalRoll3pct: S.rollPortal4Part(s, () => 0.03, 'island') ? 'drop' : null,
    portalRoll6pct: S.rollPortal4Part(s, () => 0.06, 'island') ? 'drop' : null,
    trapCosts: C.TRAPS.map((t) => t.cost),
    rideMin: S.DINO_RIDE_MIN_CM, ride200: S.isDinoRideable(200), ride199: S.isDinoRideable(199), comp: S.dinoRideable(C.DINOSAUR_BY_ID.compsognathus, 140),
  };
});
console.log('[realm4]', JSON.stringify(r4));
check(r4.biomes === 'nebula,aurora,skyreef,starfall' && r4.fish === 16 && r4.mythic === 4 && r4.maxCm >= 5000, `새 3세계 바이옴 4 · 어종 16종(신화 4 · 최대 ${r4.maxCm}cm) 라이브 반영`);
check(r4.bNebula === 'nebula' && r4.bStar === 'starfall' && r4.bReef === 'skyreef' && r4.bAurora === 'aurora' && r4.spawnH > -1, '3세계 지형·바이옴 4곳·스폰 라이브 반영');
check(r4.parts === 10 && r4.need === 10 && r4.dropBase >= 0.05 && r4.dropBase <= 0.06 && r4.dropMax >= 0.16 && r4.dropMax <= 0.18 && r4.portalRoll3pct === 'drop' && r4.portalRoll6pct === null, `3세계 포탈 부품 10종 · 상향된 확률 (${(r4.dropBase * 100).toFixed(1)}% ~ ${(r4.dropMax * 100).toFixed(1)}%) 라이브 반영`);
check(r4.portalInR2 && r4.pois >= 6, '2세계 3세계 포탈 · 3세계 빠른 이동 라이브 반영');
check(r4.trapCosts.join(',') === '280,1400,6000,24000', `덫 가격 인하 라이브 반영 (${r4.trapCosts.join('/')}G)`);
check(r4.rideMin === 200 && r4.ride200 === true && r4.ride199 === false && r4.comp === false, '공룡 탑승 2m 이상 규칙 라이브 반영');
const opLive = await p.evaluate(() => ({
  events: document.querySelectorAll('[data-op-event]').length,
  rideBtn: !!document.getElementById('btn-ride-off'),
  seed: !!window.fishing && !!window.fishing.mountDino,
}));
console.log('[opLive]', JSON.stringify(opLive));
check(opLive.events >= 10 && opLive.rideBtn && opLive.seed, '운영자 이벤트 10종 · 공룡 내리기 버튼 라이브 반영');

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
