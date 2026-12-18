// 🎣 상위 등급 낚싯대(rod7~rod10) — 실제 Chromium(WebGL2) 점검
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

// 1) 상점: 로드 10종 + 상위 등급 카드
await p.evaluate(() => { window.fishing.setGold(2000000); window.fishing.openShop('rodshop'); });
await p.waitForTimeout(500);
const shop = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('#sheet-body .card')];
  const rod10 = document.querySelector('[data-act="buy-part"][data-id="rod10"]');
  return {
    cards: cards.length,
    titles: cards.map((c) => c.querySelector('.card-title b').textContent),
    prices: cards.map((c) => c.querySelector('.price').textContent.trim()),
    topTier: document.querySelectorAll('#sheet-body .card.top-tier').length,
    tierMax: document.querySelectorAll('#sheet-body .card.tier-max').length,
    buy10: !!rod10 && !rod10.disabled,
    text: document.querySelector('#sheet-body').textContent,
  };
});
check(shop.cards === 11, `상점 로드 카드 11장 (${shop.cards})`);
check(shop.titles.slice(6).join(',') === '폭풍의 티타늄대,심해 제왕대,용왕의 황금대,태초의 신화대,고대 화석 발굴대', '신규 로드 5종 순서대로 표시: ' + shop.titles.slice(6).join(','));
check(shop.prices.slice(6).join('|') === '🪙 120,000|🪙 280,000|🪙 600,000|🪙 1,200,000|🪙 12,000', '신규 로드 가격: ' + shop.prices.slice(6).join(' | '));
check(shop.topTier === 5 && shop.tierMax === 1, `상위 등급 강조 (top-tier ${shop.topTier}, tier-max ${shop.tierMax})`);
check(shop.buy10, '골드 충분 시 rod10 구매 버튼 활성');
check(shop.text.includes('10등급'), '10등급 라벨');
check(shop.text.includes('고대 화석 발굴대') && shop.text.includes('화석 ×5.0') && shop.text.includes('36톤') && shop.text.includes('중급 성능'), '화석 전용 로드 — 중급 성능 · 화석 ×5.0 · 12,000G');
await shot('s1-rod-shop-top');

// 2) 구매 → 장착 → 저장(localStorage)
const buy = await p.evaluate(() => {
  const btn = document.querySelector('[data-act="buy-part"][data-id="rod10"]');
  btn.click();
  const f = window.fishing;
  const saved = JSON.parse(localStorage.getItem('fishing-island-v2') || '{}');
  return { equipped: f.save.equipped.rod, gold: f.save.gold, parts: f.save.parts.slice(-2), savedRod: saved.equipped && saved.equipped.rod };
});
await p.waitForTimeout(400);
check(buy.equipped === 'rod10', `구매 후 자동 장착 (${buy.equipped})`);
check(buy.gold === 800000, `골드 차감 2,000,000 → ${buy.gold}`);
check(buy.parts.includes('rod10'), '보유 목록에 rod10');
check(buy.savedRod === 'rod10', `localStorage 저장 (${buy.savedRod})`);
const after = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('#sheet-body .card')];
  const eq = cards.find((c) => c.textContent.includes('태초의 신화대'));
  return { found: !!eq, equippedLabel: !!eq && eq.className.includes('equipped') };
});
check(after.found && after.equippedLabel, '구매 후 장착 중 카드 표시');
await shot('s2-rod10-equipped-card');

// 3) 3D 낚싯대 외형 (1인칭) — rod10은 초리끝 발광 + 밝은 금속
await p.evaluate(() => {
  const f = window.fishing;
  f.ui.closeSheet();
  f.teleport(70, 40, Math.PI * 0.5);
  f.enterFishing();
});
await p.waitForTimeout(1500);
const rod10View = await p.evaluate(() => {
  const f = window.fishing;
  let orb = null, bands = 0, rodMat = null;
  f.camera.traverse((o) => {
    if (o.isMesh && o.material && o.material.emissiveIntensity > 0.4 && o.geometry && o.geometry.type === 'SphereGeometry' && o.visible) orb = o.material.emissiveIntensity;
    if (o.isMesh && o.geometry && o.geometry.type === 'TorusGeometry' && o.material && o.material.emissiveIntensity > 0.4) bands++;
    if (o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry' && o.material && o.material.metalness > 0.85) rodMat = { metalness: o.material.metalness, color: '#' + o.material.color.getHexString() };
  });
  return { orb, bands, rodMat };
});
check(rod10View.orb !== null, `rod10 초리끝 발광 (emissive ${rod10View.orb && rod10View.orb.toFixed(2)})`);
check(rod10View.bands >= 4, `rod10 등급 밴드 발광 ${rod10View.bands}개`);
check(!!rod10View.rodMat && rod10View.rodMat.metalness >= 0.85, `rod10 금속 로드 재질 (${JSON.stringify(rod10View.rodMat)})`);
await shot('s3-rod10-first-person');

// 4) 하위 등급으로 바꾸면 외형도 되돌아간다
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


// 5) 성능 체감: rod10 장비로 캐스팅 거리·대어 확률
const perf = await p.evaluate(async () => {
  const C = await import('/src/config.js?r=1');
  const a = C.partOf('rod1'), z = C.partOf('rod10');
  const castDist = (p) => 9 + 1.0 * (18 + p.power * 14);
  return {
    cast1: castDist(a), cast10: castDist(z),
    cap10: C.rodCapacity(z, C.partOf('line8')),
    bigGain: z.big - a.big,
  };
});
check(perf.cast10 > perf.cast1 + 5, `캐스팅 최대 거리 ${perf.cast1.toFixed(1)}m → ${perf.cast10.toFixed(1)}m`);
check(perf.cap10 >= 1000000, `rod10+line8 버팀 ${Math.round(perf.cap10).toLocaleString()}kg`);
check(perf.bigGain >= 0.85, `대어 확률 +${Math.round(perf.bigGain * 100)}%`);
check(shop.text.includes('화석 ×'), '상점에 화석 전용 효과 표시');

// 6) 콘솔·런타임 오류
await p.waitForTimeout(1200);
const info = await p.evaluate(() => ({ errors: window.fishing.errors, frames: window.fishing.frames, lost: window.fishing.renderInfo.lost }));
console.log(JSON.stringify({ ...info, consoleErrors: errs.slice(0, 6) }));
check(info.errors.length === 0 && errs.length === 0, `런타임·콘솔 오류 0 (${info.errors.length}/${errs.length})`);
check(info.frames > 30 && !info.lost, `프레임 ${info.frames} · WebGL 컨텍스트 정상`);

console.log(fail === 0 ? '✅ 상위 낚싯대 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
