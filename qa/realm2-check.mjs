// 🌋 2세계 · 포탈 · 화석 전용 낚싯대 · 성능 점검 (실제 Chromium/WebGL2)
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8933;
const OUT = `/workspace/render-local/realm${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };
const shot = async (p, name) => { try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); } catch (e) { console.log('shot fail', name, e.message); } };
const errs = [];
const ctx = await b.newContext({ viewport: { width: 900, height: 600 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text()); });
await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 120000 });
await p.waitForTimeout(1500);

// 1) 부팅 · 두 세계 구성
const boot = await p.evaluate(() => {
  const f = window.fishing;
  return {
    realm: f.world.realm, frames: f.frames, errors: f.errors,
    realm2Visible: f.world.realm2.group.visible, islandVisible: f.world.root.visible,
    portal: !!f.world.portalGate, portalActive: !!(f.world.portalGate && f.world.portalGate.userData.active),
    r2children: f.world.realm2.group.children.length,
    dpr: f.quality.pixelRatio, canvas: f.quality.canvas, shadow: f.quality.shadows,
  };
});
console.log(JSON.stringify(boot));
check(boot.realm === 'island' && boot.islandVisible && !boot.realm2Visible, '1세계로 시작, 2세계 숨김');
check(boot.portal && !boot.portalActive, '1세계 포탈은 잠김 상태로 존재');
check(boot.r2children > 12, `2세계 그룹 구성물 ${boot.r2children}개`);
check(boot.frames > 8, `프레임 ${boot.frames} (software GL)`);
await shot(p, 'r1-island-portal');

// 2) 화석 전용 낚싯대 상점 · 구매 · 장착
await p.evaluate(() => { window.fishing.setGold(4000000); window.fishing.openShop('rodshop'); });
await p.waitForTimeout(600);
const shop = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('#sheet-body .card')];
  const titleOf = (c) => c.querySelector('.card-title b').textContent;
  const fossilCard = cards.find((c) => titleOf(c) === '고대 화석 발굴대');
  return {
    count: cards.length,
    fossilText: fossilCard ? fossilCard.textContent : '',
    buy12: !!document.querySelector('[data-act="buy-part"][data-id="rod11"]'),
    topTier: document.querySelectorAll('#sheet-body .card.top-tier').length,
    tierMax: document.querySelectorAll('#sheet-body .card.tier-max').length,
    special: document.querySelectorAll('#sheet-body .card.special-rod').length,
    fossil: document.querySelectorAll('#sheet-body .card.fossil-rod').length,
  };
});
check(shop.count === 21, `상점 로드 21종 (${shop.count})`);
check(shop.topTier === 15 && shop.tierMax === 2, `상위 카드 강조 ${shop.topTier}/${shop.tierMax}`);
check(shop.special === 5 && shop.fossil === 3, `지역 특화 ${shop.special} · 화석 전용 ${shop.fossil} 카드`);
check(shop.fossilText.includes('고대 화석 발굴대') && shop.fossilText.includes('화석 ×4.0') && shop.fossilText.includes('12,000') && shop.fossilText.includes('36톤'), '화석 전용 로드 카드(이름·효과·가격·버팀)');
await shot(p, 'r2-fossil-rod-shop');
const bought = await p.evaluate(() => {
  document.querySelector('[data-act="buy-part"][data-id="rod11"]').click();
  const f = window.fishing;
  const saved = JSON.parse(localStorage.getItem('fishing-island-v2') || '{}');
  return { rod: f.save.equipped.rod, gold: f.save.gold, savedRod: saved.equipped && saved.equipped.rod };
});
await p.waitForTimeout(400);
check(bought.rod === 'rod11', `화석 로드 구매·장착 (${bought.rod})`);
check(bought.gold === 3988000, `골드 차감 4,000,000 → ${bought.gold}`);
check(bought.savedRod === 'rod11', '화석 로드 localStorage 저장');
const rodView = await p.evaluate(() => {
  const f = window.fishing;
  let orb = 0, bands = 0;
  f.camera.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material && o.material.emissiveIntensity > 0.4 && o.geometry && o.geometry.type === 'SphereGeometry' && o.visible) orb = o.material.emissiveIntensity;
    if (o.geometry && o.geometry.type === 'TorusGeometry' && o.material && o.material.emissiveIntensity > 0.4) bands++;
  });
  return { orb, bands };
});
check(rodView.orb > 0.4, `화석 로드 초리끝 발광 (${rodView.orb.toFixed(2)})`);
check(rodView.bands >= 4, `화석 로드 등급 밴드 ${rodView.bands}개`);
await p.evaluate(() => window.fishing.ui.closeSheet());

// 3) 포탈 부품 3개 → 개방
const unlock = await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const f = window.fishing;
  for (const id of ['core', 'frame', 'rune']) S.addPortalPart(f.save, id);
  f.world.setPortalActive(S.portalUnlocked(f.save));
  return { unlocked: S.portalUnlocked(f.save), owned: S.portalOwnedCount(f.save) };
});
check(unlock.unlocked && unlock.owned === 3, '부품 3종 → 포탈 개방');
await p.waitForTimeout(300);
await shot(p, 'r3-island-portal-active');

// 4) 2세계 입장
await p.evaluate(() => window.fishing.teleport(86, 14, 2.55));
await p.waitForTimeout(400);
await p.evaluate(() => window.fishing.ui.h.onAction('enter-realm2', {}));
await p.waitForTimeout(2500);
const enter = await p.evaluate(async () => {
  const W = await import('/src/world.js');
  const f = window.fishing;
  return {
    realm: f.world.realm, saveRealm: f.save.realm,
    islandVisible: f.world.root.visible, realm2Visible: f.world.realm2.group.visible,
    px: +f.player.pos.x.toFixed(1), pz: +f.player.pos.z.toFixed(1), py: +f.player.pos.y.toFixed(2),
    atmo: f.world.atmo.key, place: W.placeNameAt(f.player.pos.x, f.player.pos.z),
    spawn: (await import('/src/config.js')).REALM2.spawn,
    colliders: f.world.colliders.length, frames: f.frames, errors: f.errors,
  };
});
console.log(JSON.stringify(enter));
check(enter.realm === 'realm2' && enter.saveRealm === 'realm2', '2세계로 이동 + 저장');
check(!enter.islandVisible && enter.realm2Visible, '섬 그룹 숨김 · 2세계 그룹 표시');
check(Math.abs(enter.px - enter.spawn.x) < 2 && Math.abs(enter.pz - enter.spawn.z) < 2, `도착 지점 (${enter.px}, ${enter.pz})`);
check(enter.py > -1.25, `땅 위에 서 있다 (y=${enter.py})`);
check(enter.place.includes('이계') || enter.place.includes('포탈'), `장소 표시: ${enter.place}`);
await shot(p, 'r4-realm2-plaza');

// 5) 세 지형 둘러보기
for (const [name, x, z, yaw] of [
  ['r5-lava', -140, 132, 0],
  ['r6-blood', 158, 190, Math.PI],
  ['r7-river', 66, -10, 2.4],
]) {
  await p.evaluate(([x, z, yaw]) => window.fishing.teleport(x, z, yaw), [x, z, yaw]);
  await p.waitForTimeout(1700);
  await shot(p, name);
}
const atmo = await p.evaluate(() => window.fishing.world.atmo.key);
console.log('atmo now', atmo);
check(['magma', 'blood', 'legendriver', 'realm2'].includes(atmo), `2세계 대기 전환 (${atmo})`);

// 6) 용암에서 낚시
const fish = await p.evaluate(async () => {
  const W = await import('/src/world.js');
  const f = window.fishing;
  f.teleport(-140, 132, 0);
  const ok = f.castNow(0.8);
  return { ok, biome: W.fishingBiomeAt(-140, 100), sessionBiome: f.session ? f.session.biome.id : null };
});
console.log(JSON.stringify(fish));
check(fish.biome === 'magma', '용암 웅덩이 바이옴');
check(fish.sessionBiome === 'magma', `용암에서 낚시 시작 (${fish.sessionBiome})`);
await p.waitForTimeout(700);
await shot(p, 'r8-lava-fishing');
const bite = await p.evaluate(() => {
  const f = window.fishing;
  let phase = null;
  for (let i = 0; i < 60; i++) {
    phase = f.forceBite();
    if (phase === 'bite') break;
    f.session.update(0.05);
  }
  return { phase, name: f.session && f.session.pending ? f.session.pending.def.name : null, biome: f.session && f.session.pending ? f.session.pending.def.biome : null };
});
console.log(JSON.stringify(bite));
check(bite.phase === 'bite', '2세계 입질 발생');
check(bite.biome === 'magma', `용암 어종이 물었다: ${bite.name}`);
await shot(p, 'r9-lava-bite');

// 7) 2세계 어종 포획 → 판매·수조 연동
const catch2 = await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const f = window.fishing;
  const r = f.forceCatch('infernoleviathan');
  const bagItem = f.save.bag[f.save.bag.length - 1];
  const sold = S.sellFromBag(f.save, f.save.bag.length - 1);
  const r2 = f.forceCatch('crimsonshark');
  const aqGeneral = S.addToAquarium(f.save, f.save.bag.length - 1, Date.now());
  return {
    ok: !!r && r.ok, name: bagItem && bagItem.id, value: bagItem && bagItem.value,
    soldGold: sold ? sold.value : 0, aqGeneral: !!aqGeneral && aqGeneral.ok, aqReason: aqGeneral && aqGeneral.reason,
    aqHasMythic: f.save.aquarium.fish.some((x) => x.id === 'crimsonshark'),
    realmTanks: !!f.save.realmTanks,
    codex: !!f.save.codex.infernoleviathan,
  };
});
console.log(JSON.stringify(catch2));
check(catch2.ok && catch2.name === 'infernoleviathan', '2세계 신화어 포획');
check(catch2.value >= 25000 && catch2.value <= 90000, `판매가 ${catch2.value}G (하향된 2세계 가격 — 인페르노 리바이어던 45,000 G 기준 27,000~78,750 G)`);
check(catch2.soldGold > 0, '2세계 어종을 판매대에서 판매');
check(catch2.aqGeneral && catch2.aqHasMythic, '핏물 어종도 1세계 일반 아쿠아리움에 전시');
check(!catch2.realmTanks, '2세계 전용 아쿠아리움은 사라졌다');
check(catch2.codex, '도감 등록');

// 8) 2세계 낚시에서 화석 확률(화석 로드 장착 상태)
const fossilRun = await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const f = window.fishing;
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const r = S.rollFossil('magma', Math.random, { boost: f.save.equipped.rod === 'rod11' ? 5 : 1 });
    if (r) n++;
  }
  return { n };
});
check(fossilRun.n > 40, `화석 로드로 400회 중 화석 ${fossilRun.n}개 (기대 92 · 기본 5% × 4배 = 약 23%)`);

// 9) 귀환
await p.evaluate(() => window.fishing.ui.h.onAction('return-island', {}));
await p.waitForTimeout(1800);
const back = await p.evaluate(() => ({
  realm: window.fishing.world.realm,
  islandVisible: window.fishing.world.root.visible,
  realm2Visible: window.fishing.world.realm2.group.visible,
  frames: window.fishing.frames, errors: window.fishing.errors,
}));
console.log(JSON.stringify(back));
check(back.realm === 'island' && back.islandVisible && !back.realm2Visible, '1세계 귀환');
await shot(p, 'r10-back-island');

// 10) 성능 지표
const perf = await p.evaluate(async () => {
  const f = window.fishing;
  await new Promise((r) => setTimeout(r, 1200));
  return {
    calls: f.renderInfo.calls, tris: f.renderInfo.tris,
    dpr: f.quality.pixelRatio, canvas: f.quality.canvas, shadowType: f.quality.shadowType,
  };
});
console.log(JSON.stringify({ ...perf, consoleErrors: errs.slice(0, 6) }));
check(perf.calls < 1400, `draw call ${perf.calls}`);
check(perf.dpr <= 1.5, `픽셀 비율 상한 ${perf.dpr}`);
check(errs.length === 0 && back.errors.length === 0, `콘솔·런타임 오류 0 (${errs.length}/${back.errors.length})`);

console.log(fail === 0 ? '✅ 2세계·포탈·화석 로드·성능 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
