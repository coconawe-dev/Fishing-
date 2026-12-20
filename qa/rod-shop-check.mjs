// 🎣 확장 낚싯대 21종(rod13~rod22) — 실제 Chromium(WebGL2) 점검
// 상점 표시(특화 지역·버팀·화석/포탈 배율·희귀 보너스), 구매·장착·저장, 1인칭 3D 외형, 성능·상성
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8926;
const OUT = `/workspace/render-local/rod${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };
const shot = async (name) => { try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); } catch (e) { console.log('shot fail', name, e.message); } };

await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 120000 });
await p.waitForTimeout(1200);

// 1) 상점: 로드 21종 + 새 확장 로드 10종 카드 표시
await p.evaluate(() => { window.fishing.setGold(12000000); window.fishing.openShop('rodshop'); });
await p.waitForTimeout(500);
const shop = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('#sheet-body .card')];
  const titleOf = (c) => c.querySelector('.card-title b').textContent;
  const card = (name) => cards.find((c) => titleOf(c) === name);
  const magma = card('용암심장 내열대');
  const treasure = card('시공 화석 발굴함');
  const ult = card('창세의 궁극대');
  return {
    cards: cards.length,
    titles: cards.map(titleOf),
    prices: cards.map((c) => c.querySelector('.price').textContent.trim()),
    topTier: document.querySelectorAll('#sheet-body .card.top-tier').length,
    tierMax: document.querySelectorAll('#sheet-body .card.tier-max').length,
    special: document.querySelectorAll('#sheet-body .card.special-rod').length,
    fossil: document.querySelectorAll('#sheet-body .card.fossil-rod').length,
    buy10: !!document.querySelector('[data-act="buy-part"][data-id="rod10"]:not([disabled])'),
    buy22: !!document.querySelector('[data-act="buy-part"][data-id="rod22"]:not([disabled])'),
    noRod12: !document.querySelector('[data-id="rod12"]'),
    magmaText: magma ? magma.textContent : '',
    treasureText: treasure ? treasure.textContent : '',
    ultText: ult ? ult.textContent : '',
    fossilBaseText: card('고대 화석 발굴대') ? card('고대 화석 발굴대').textContent : '',
    text: document.querySelector('#sheet-body').textContent,
  };
});
check(shop.cards === 21, `상점 로드 카드 21장 (${shop.cards})`);
check(shop.titles.slice(10).join(',') === '고대 화석 발굴대,왕실 화석 탐사대,선사시대 태고대,환상의 오로라대,핏물 혈홍 작살대,용암심장 내열대,전설강 성운대,성운의 초월대,차원의 지배자대,시공 화석 발굴함,창세의 궁극대', '로드 순서(11~21등급): ' + shop.titles.slice(10).join(','));
check(shop.prices.slice(10).join('|') === '🪙 12,000|🪙 160,000|🪙 240,000|🪙 420,000|🪙 560,000|🪙 680,000|🪙 960,000|🪙 2,500,000|🪙 4,800,000|🪙 7,500,000|🪙 10,000,000', '11~21등급 가격: ' + shop.prices.slice(10).join(' | '));
check(shop.topTier === 15 && shop.tierMax === 2, `상위 등급 강조 (top-tier ${shop.topTier}, tier-max ${shop.tierMax})`);
check(shop.special === 5 && shop.fossil === 3, `지역 특화 카드 ${shop.special}장 · 화석/보물 전용 카드 ${shop.fossil}장`);
check(shop.buy10 && shop.buy22, '골드 충분 시 rod10·rod22 구매 버튼 활성');
check(shop.noRod12, '예전 화석 탐사대(rod12) 카드 없음');
check(shop.text.includes('21등급') && shop.text.includes('10등급') && shop.text.includes('12등급') && shop.text.includes('16등급'), '등급 라벨 표시');
check(shop.fossilBaseText.includes('고대 화석 발굴대') && shop.fossilBaseText.includes('화석 ×4.0') && shop.fossilBaseText.includes('36톤') && shop.fossilBaseText.includes('중급 성능'), '기본 화석 로드 — 화석 ×4.0 · 36톤 · 12,000G');
check(shop.magmaText.includes('◎ 용암') && shop.magmaText.includes('480톤') && shop.magmaText.includes('캐스팅 +50%') && shop.magmaText.includes('◎ 지역 특화'), '용암 특화 로드 — ◎ 용암 · 480톤 · 캐스팅 +50%');
check(shop.treasureText.includes('화석 ×12.0') && shop.treasureText.includes('포탈 부품 ×3.0') && shop.treasureText.includes('1,250톤') && shop.treasureText.includes('🦴 화석 전용'), '시공 화석 발굴함 — 화석 ×12.0 · 포탈 부품 ×3.0 · 1,250톤');
check(shop.ultText.includes('희귀 +35%') && shop.ultText.includes('2,000톤') && shop.ultText.includes('★ 초월 엔드게임') && shop.ultText.includes('10,000,000'), '창세의 궁극대 — 희귀 +35% · 2,000톤 · 1,000만 G');
await shot('s1-rod-shop-expanded');

// 2) 창세의 궁극대(rod22) 구매 → 장착 → 저장(localStorage)
const buy22 = await p.evaluate(() => {
  document.querySelector('[data-act="buy-part"][data-id="rod22"]').click();
  const f = window.fishing;
  const saved = JSON.parse(localStorage.getItem('fishing-island-v2') || '{}');
  const cards = [...document.querySelectorAll('#sheet-body .card')];
  const eq = cards.find((c) => c.textContent.includes('창세의 궁극대'));
  return { equipped: f.save.equipped.rod, gold: f.save.gold, parts: f.save.parts.slice(-2), savedRod: saved.equipped && saved.equipped.rod, equippedLabel: !!eq && eq.className.includes('equipped') };
});
await p.waitForTimeout(400);
check(buy22.equipped === 'rod22', `구매 후 자동 장착 (${buy22.equipped})`);
check(buy22.gold === 2000000, `골드 차감 12,000,000 → ${buy22.gold}`);
check(buy22.parts.includes('rod22'), '보유 목록에 rod22');
check(buy22.savedRod === 'rod22', `localStorage 저장 (${buy22.savedRod})`);
check(buy22.equippedLabel, '구매 후 장착 중 카드 표시');
await shot('s2-rod22-equipped-card');

// 3) 1인칭 3D 외형 — rod22는 전용 색·초고광택·강한 발광
const viewState = () => p.evaluate(() => {
  const f = window.fishing;
  let orb = null, bands = 0, bandEmissive = null;
  const mats = [];
  f.camera.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry && o.geometry.type, m = o.material;
    if (!m) return;
    if (g === 'SphereGeometry' && m.emissiveIntensity > 0.4 && o.visible) orb = m.emissiveIntensity;
    if (g === 'TorusGeometry' && m.emissiveIntensity > 0.4) { bands++; bandEmissive = m.emissiveIntensity; }
    if (g === 'CylinderGeometry' && m.metalness > 0.2) mats.push({ metalness: m.metalness, roughness: m.roughness, color: '#' + m.color.getHexString() });
  });
  return { orb, bands, bandEmissive, mats };
});
const findMat = (view, color) => view.mats.find((m) => m.color === color);
await p.evaluate(() => {
  const f = window.fishing;
  f.ui.closeSheet();
  f.teleport(70, 40, Math.PI * 0.5);
  f.enterFishing();
});
await p.waitForTimeout(1500);
const v22 = await viewState();
const m22 = findMat(v22, '#f0e6ff');
check(!!m22 && m22.metalness >= 0.95 && m22.roughness <= 0.1, `rod22 1인칭 로드 재질 (${JSON.stringify(m22)})`);
check(v22.orb !== null && v22.bands >= 4 && (v22.bandEmissive || 0) >= 1.2, `rod22 초리끝 발광·등급 밴드 (emissive ${v22.bandEmissive && v22.bandEmissive.toFixed(2)}, ${v22.bands}개)`);
await shot('s3-rod22-first-person');

// 4) 상점에서 용암심장 내열대(rod17) 구매 → 외형이 전용 색·광택으로 바뀐다
const buy17 = await p.evaluate(() => {
  const f = window.fishing;
  f.setGold(680000);
  f.openShop('rodshop');
  document.querySelector('[data-act="buy-part"][data-id="rod17"]').click();
  const saved = JSON.parse(localStorage.getItem('fishing-island-v2') || '{}');
  return { equipped: f.save.equipped.rod, gold: f.save.gold, savedRod: saved.equipped && saved.equipped.rod };
});
await p.waitForTimeout(500);
check(buy17.equipped === 'rod17' && buy17.gold === 0 && buy17.savedRod === 'rod17', `용암심장 내열대 구매·장착·저장 (${buy17.equipped}, 잔금 ${buy17.gold})`);
const v17 = await viewState();
const m17 = findMat(v17, '#d84a12');
check(!!m17 && Math.abs(m17.metalness - 0.72) < 1e-6 && m17.roughness === 0.24, `rod17 1인칭 전용 색·광택 (${JSON.stringify(m17)})`);
check(!findMat(v17, '#f0e6ff'), '로드를 바꾸면 이전 로드(rod22) 색은 사라진다');
await shot('s4-rod17-first-person');

// 5) 하위 등급(rod1)으로 바꾸면 외형도 되돌아간다
const low = await p.evaluate(async () => {
  const M = await import('/src/sim.js?r=1');
  const f = window.fishing;
  M.equipPart(f.save, 'rod1');
  f.ui.h.onAction('equip-part', { id: 'rod1' });
  f.ui.closeSheet();
  return { equipped: f.save.equipped.rod };
});
await p.waitForTimeout(600);
check(low.equipped === 'rod1', `기본 로드로 교체 (${low.equipped})`);
const v1 = await viewState();
const m1 = findMat(v1, '#8a6a44');
check(!!m1 && m1.metalness <= 0.3, `rod1 외형 복귀 (${JSON.stringify(m1)})`);
check(!findMat(v1, '#d84a12'), '이전 특화 로드 색 제거');

// 6) 성능·상성·화석/포탈 배율·희귀 보너스
const perf = await p.evaluate(async () => {
  const C = await import('/src/config.js?r=1');
  const castDist = (p) => 9 + 1.0 * (18 + p.power * 14);
  const eq = (rod) => ({ rod, reel: 'reel1', line: 'line8', float: 'float1' });
  const parts22 = { ...C.equippedParts({ equipped: { ...C.DEFAULT_PARTS } }), rod: C.partOf('rod22') };
  const parts1 = C.equippedParts({ equipped: { ...C.DEFAULT_PARTS } });
  const wBase = C.rarityWeights('deep', { parts: parts1, baitId: 'worm' });
  const wUlt = C.rarityWeights('deep', { parts: parts22, baitId: 'worm' });
  return {
    cast1: castDist(C.partOf('rod1')), cast10: castDist(C.partOf('rod10')), cast22: castDist(C.partOf('rod22')),
    cap10: C.rodCapacity(C.partOf('rod10'), C.partOf('line8')), cap22: C.rodCapacity(C.partOf('rod22'), C.partOf('line8')),
    big22: C.partOf('rod22').big, maxKg22: C.partOf('rod22').maxKg,
    affMagma: C.affinityScore(eq('rod17'), 'magma'), affLake: C.affinityScore(eq('rod17'), 'lake'),
    affBlood: C.affinityScore(eq('rod16'), 'blood'), affLegend: C.affinityScore(eq('rod18'), 'legendriver'),
    affCanyon: C.affinityScore(eq('rod14'), 'canyon'), affCherry: C.affinityScore(eq('rod15'), 'cherry'),
    fossil13: C.partOf('rod13').fossilBoost, fossil21: C.partOf('rod21').fossilBoost,
    portal13: C.partOf('rod13').portalBoost, portal21: C.partOf('rod21').portalBoost,
    rareRatio: wUlt.legendary / wBase.legendary,
    rodCount: C.PARTS.filter((x) => x.slot === 'rod').length,
  };
});
check(perf.rodCount === 21, `로드 21종 (${perf.rodCount})`);
check(perf.cast22 > perf.cast10 + 3 && perf.cast10 > perf.cast1 + 5, `캐스팅 최대 거리 ${perf.cast1.toFixed(1)}m → ${perf.cast10.toFixed(1)}m → ${perf.cast22.toFixed(1)}m`);
check(perf.cap22 > perf.cap10 * 2, `rod22+성운줄 버팀 ${Math.round(perf.cap22).toLocaleString()}kg > rod10 ${Math.round(perf.cap10).toLocaleString()}kg`);
check(perf.big22 >= 1.4 && perf.maxKg22 === 2000000, `rod22 대어 +${Math.round(perf.big22 * 100)}% · ${(perf.maxKg22 / 1000).toLocaleString()}톤`);
check(perf.affMagma > 0 && perf.affLake < 0, `용암 특화 상성: 용암 ${perf.affMagma > 0 ? '+' : ''}${perf.affMagma} / 호수 ${perf.affLake}`);
check(perf.affBlood > 0 && perf.affLegend > 0 && perf.affCanyon > 0 && perf.affCherry > 0, '핏물·전설의강·협곡·벚꽃 특화 상성 +');
check(perf.fossil13 === 6.5 && perf.fossil21 === 12 && perf.portal13 === 1.5 && perf.portal21 === 3, '상위 발굴대 화석 ×6.5/×12 · 포탈 ×1.5/×3');
check(perf.rareRatio > 1.15, `창세의 궁극대 희귀 가중치 ×${perf.rareRatio.toFixed(2)}`);
await p.evaluate(() => window.fishing.ui.closeSheet());

// 7) 콘솔·런타임 오류
await p.waitForTimeout(1200);
const info = await p.evaluate(() => ({ errors: window.fishing.errors, frames: window.fishing.frames, lost: window.fishing.renderInfo.lost }));
console.log(JSON.stringify({ ...info, consoleErrors: errs.slice(0, 6) }));
check(info.errors.length === 0 && errs.length === 0, `런타임·콘솔 오류 0 (${info.errors.length}/${errs.length})`);
check(info.frames > 30 && !info.lost, `프레임 ${info.frames} · WebGL 컨텍스트 정상`);

console.log(fail === 0 ? '✅ 확장 낚싯대 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
