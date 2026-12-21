// 🏝️ 낚시의 섬 — UI 배선 테스트 (jsdom)
// 실행: node tests/ui.mjs   (필요: npm i --no-save jsdom)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

let JSDOM;
try {
  ({ JSDOM } = await import('jsdom'));
} catch (e) {
  console.log('SKIP: jsdom 없음 (npm i --no-save jsdom)');
  process.exit(0);
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'https://example.test/', pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;

const { UI } = await import('../src/ui.js');
const { defaultSave, addCatch, PHASE, aquariumMaxSlots } = await import('../src/sim.js');
const { FISH, BIOMES, PARTS, BOATS, BAITS, FEEDS, SHOPS, FOSSILS, PREHISTORIC, AQUARIUM, POIS, REALM2_POIS, REALM4_POIS, PORTAL_PARTS, PORTAL4_PARTS, TRAPS } = await import('../src/config.js');
const { isDinoRideable } = await import('../src/sim.js');

let pass = 0;
const fails = [];
const check = (cond, msg) => { if (cond) pass++; else fails.push(msg); };
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const calls = {
  actionDown: 0, actionUp: 0, interact: 0, vehicle: 0, jump: 0, toggleSound: 0,
  open: [], catchChoice: [], action: [], sheetClosed: 0, pedal: [], view: 0, opEvent: [], opFly: [],
};
const ui = new UI({
  onActionDown: () => calls.actionDown++,
  onActionUp: () => calls.actionUp++,
  onInteract: () => calls.interact++,
  onVehicle: () => calls.vehicle++,
  onJump: () => calls.jump++,
  onToggleSound: () => calls.toggleSound++,
  onOpen: (n) => calls.open.push(n),
  onCatch: (k) => calls.catchChoice.push(k),
  onAction: (a, d) => calls.action.push({ a, d }),
  onSheetClosed: () => calls.sheetClosed++,
  onPedal: (v) => calls.pedal.push(v),
  onView: () => calls.view++,
  onOperatorEvent: (id) => calls.opEvent.push(id),
  onOperatorFly: (dir, pressed) => calls.opFly.push({ dir, pressed }),
});

const save = defaultSave();
save.gold = 50000;
save.bag = [
  { id: 'bungeo', cm: 22, kg: 0.4, value: 30, rarity: 'common', at: 1 },
  { id: 'tuna', cm: 180, kg: 80, value: 900, rarity: 'epic', at: 2 },
];
save.codex = { pira: { n: 2, maxCm: 12, maxKg: 0.03, firstAt: 1, lastAt: 2 }, croc: { n: 1, maxCm: 300, maxKg: 200, firstAt: 1, lastAt: 2 } };
save.aquarium.fish = [{ id: 'clown', cm: 8, kg: 0.02, at: 1 }];
save.aquarium.fullness = 70;
save.aquarium.pendingGold = 123;
save.parts = ['rod1', 'reel1', 'line1', 'float1', 'rod2'];
save.equipped = { rod: 'rod2', reel: 'reel1', line: 'line1', float: 'float1' };
save.boats = ['fisher'];
const ctx = { save, biome: 'lake', drawMap: () => { ctx.mapDrawn = (ctx.mapDrawn || 0) + 1; } };

/* ── 상단 버튼 ── */
$('#btn-view').click();
check(calls.view === 1, '시점 전환 버튼');
ui.setView('tp');
check($('#btn-view').textContent.length > 0 && $('#app').className.includes('view-tp'), '3인칭 표시');
ui.setView('fp');
check(!$('#app').className.includes('view-tp'), '1인칭 표시');
for (const [sel, name] of [['#btn-bag', 'bag'], ['#btn-codex', 'codex'], ['#btn-map', 'map'], ['#btn-party', 'party'], ['#btn-menu', 'menu']]) {
  $(sel).click();
  check(calls.open.includes(name), `${sel} → ${name}`);
}
$('#btn-sound').click();
check(calls.toggleSound === 1, '소리 버튼');
$('#btn-interact').click();
check(calls.interact === 1, '상호작용 버튼');
$('#btn-vehicle').click();
check(calls.vehicle === 1, '차 버튼');
$('#btn-jump').click();
check(calls.jump === 1, '점프 버튼');

/* ── 낚시 버튼 눌림/뗌 ── */
const btn = $('#btn-cast');
btn.dispatchEvent(new dom.window.PointerEvent('pointerdown', { bubbles: true }));
btn.dispatchEvent(new dom.window.PointerEvent('pointerup', { bubbles: true }));
check(calls.actionDown === 1 && calls.actionUp === 1, '캐스팅 버튼 down/up');

/* ── 상단 정보 ── */
ui.setGold(12345, true);
check($('#gold-value').textContent === '12,345', '골드 표시');
ui.setBagCount(7);
check($('#bag-badge').textContent === '7', '가방 배지');
ui.setSound(false);
check($('#btn-sound').textContent === '🔇', '소리 아이콘');
ui.setPlace('섬 마을', 'lake', 4, 2);
check($('#place-name').textContent === '섬 마을', '장소 표시');
check($('#biome-chip').textContent.includes('잔잔한 호수'), '바이옴 칩');
check($('#affinity-chip').textContent.includes('최적'), '상성 칩 최적');
check($('#party-chip').textContent.includes('3명'), '같이하기 칩');
ui.setPlace('섬 마을', null, null, 0);
check($('#affinity-chip').classList.contains('hidden'), '물가 아닐 때 상성 숨김');
ui.setPrompt('낚싯대 상점 · 열기', 'E');
check(!$('#prompt').classList.contains('hidden') && $('#prompt-text').textContent.includes('낚싯대'), '상호작용 안내');
ui.setPrompt(null);
check($('#prompt').classList.contains('hidden'), '안내 숨김');
ui.setMode('car');
check($('#app').className.includes('mode-car'), '차 모드 클래스');
ui.setVehicle('픽업트럭', 42);
check($('#vehicle-speed').textContent.includes('42'), '차 속도 표시');
ui.setMode('fishing');
check(!$('#crosshair').classList.contains('hidden'), '낚시 조준점');

/* ── 낚시 단계 ── */
ui.setPhase(PHASE.CHARGE, {});
check(!$('#power-wrap').classList.contains('hidden'), '파워 게이지 표시');
ui.setPower(0.55);
check($('#power-num').textContent === '55%', '파워 수치');
ui.setPhase(PHASE.BITE, {});
check($('#btn-cast').className.includes('bite'), '입질 버튼 강조');
ui.setPhase(PHASE.FIGHT, { reelOn: true });
check(!$('#fight-wrap').classList.contains('hidden'), '파이팅 게이지');
ui.setFight({ progress: 62, tension: 0.5, limit: 0.9 });
check($('#progress-num').textContent === '62%', '진행도');
check($('#tension-num').textContent === '50%', '장력');
check(parseFloat($('#tension-limit').style.left) > 40, '장력 한도 표시');
ui.setPhase(PHASE.IDLE, {});

/* ── 포획 카드 ── */
const def = FISH.find((f) => f.name === '참치');
ui.showCatch({ id: def.id, name: def.name, rarity: 'epic', cm: 210, kg: 130, value: 1200, record: true, autoSold: 0, difficulty: 1.3, needStronger: true }, def, save);
check(!$('#catch-modal').classList.contains('hidden'), '포획 카드 열림');
check($('#catch-name').textContent === '참치', '포획 이름');
check($('#catch-rarity').textContent === '영웅', '포획 등급');
check($('#catch-record').textContent.includes('신기록'), '신기록 표시');
check($('#catch-biome').textContent.includes('먼바다'), '포획 바이옴');
check(!$('#btn-tank-caught').disabled, '수조 넣기 버튼 활성');
$('#btn-keep').click();
$('#btn-sell-caught').click();
$('#btn-tank-caught').click();
check(calls.catchChoice.join(',') === 'keep,sell,tank', '포획 선택 버튼');
ui.hideCatch();
check($('#catch-modal').classList.contains('hidden'), '포획 카드 닫힘');

/* ── 부품 상점 ── */
ui.renderParts(ctx);
check($('#sheet-title').textContent.includes('낚싯대 상점'), '부품 상점 제목');
check($$('#sheet-body .tab').length === 4, '부품 탭 4개');
check($('#sheet-body').textContent.includes('버팀'), '로드 버팀 스탯');
check($('#sheet-body').textContent.includes('30kg'), '기본 로드 30kg');
check($$('#sheet-body .card').length === 21, `로드 21종 (${$$('#sheet-body .card').length})`);
check($('#sheet-body').textContent.includes('10등급'), '10등급 로드 표시');
check($('#sheet-body').textContent.includes('1,200,000'), '최상위 일반 로드 가격 표시');
check($('#sheet-body').textContent.includes('12,000'), '화석 전용 로드 가격(12,000) 표시');
check($('#sheet-body').textContent.includes('21등급'), '21등급 확장 로드 표시');
check($$('#sheet-body .card.top-tier').length === 15, `상위 등급 카드 15장 강조 (${$$('#sheet-body .card.top-tier').length})`);
check($$('#sheet-body .card.tier-max').length === 2, `최상위 초월 카드 2장 (${$$('#sheet-body .card.tier-max').length})`);
check($$('#sheet-body .card.fossil-rod').length === 3, `화석·보물 전용 카드 3장 (${$$('#sheet-body .card.fossil-rod').length})`);
check($$('#sheet-body .card.special-rod').length === 5, `지역 특화 카드 5장 (${$$('#sheet-body .card.special-rod').length})`);
const cardOf = (name) => $$('#sheet-body .card').find((c) => c.querySelector('.card-title b').textContent === name);
const topCard = $$('#sheet-body .card.top-tier').pop();
check(topCard.className.includes('tier-max'), '최상위 카드 강조');
check(topCard.textContent.includes('창세의 궁극대') && topCard.textContent.includes('10,000,000'), '최상위 = 창세의 궁극대 1,000만 G');
check(topCard.textContent.includes('희귀 +35%') && topCard.textContent.includes('2,000톤'), '궁극대 희귀 +35% · 2,000톤 표시');
check(topCard.textContent.includes('★ 초월 엔드게임'), '초월 엔드게임 라벨');
const fossilCard = cardOf('고대 화석 발굴대');
check(!!fossilCard && fossilCard.className.includes('fossil-rod'), '화석 전용 로드 카드 강조');
check(fossilCard.textContent.includes('36톤') && fossilCard.textContent.includes('화석 ×4.0') && fossilCard.textContent.includes('화석 전용'), '화석 전용 로드 이름·버팀·효과·라벨');
const royalFossil = cardOf('왕실 화석 탐사대');
check(!!royalFossil && royalFossil.textContent.includes('12등급'), '왕실 화석 탐사대 = 12등급');
check(royalFossil.textContent.includes('화석 ×6.5') && royalFossil.textContent.includes('포탈 부품 ×1.5') && royalFossil.textContent.includes('280톤'), '상위 발굴대 화석 ×6.5 · 포탈 ×1.5 · 280톤 표시');
check(royalFossil.textContent.includes('🦴 화석 전용'), '상위 발굴대 화석 전용 라벨');
const magmaCard = cardOf('용암심장 내열대');
check(!!magmaCard && magmaCard.className.includes('special-rod'), '지역 특화 로드 카드 강조');
check(magmaCard.textContent.includes('16등급') && magmaCard.textContent.includes('◎ 용암'), '용암심장 내열대 16등급 · 용암 특화 표시');
check(magmaCard.textContent.includes('480톤') && magmaCard.textContent.includes('캐스팅 +50%'), '용암심장 내열대 성능 표시');
check(magmaCard.textContent.includes('◎ 지역 특화'), '지역 특화 라벨');
const legendCard = cardOf('전설강 성운대');
check(!!legendCard && legendCard.textContent.includes('◎ 전설의강') && legendCard.textContent.includes('640톤'), '전설강 성운대 특화 지역·버팀 표시');
const treasureCard = cardOf('시공 화석 발굴함');
check(!!treasureCard && treasureCard.textContent.includes('화석 ×12.0') && treasureCard.textContent.includes('포탈 부품 ×3.0') && treasureCard.textContent.includes('1,250톤'), '시공 화석 발굴함 화석 ×12 · 포탈 ×3 · 1,250톤');
const topBuy = $('[data-act="buy-part"][data-id="rod11"]');
check(!!topBuy && !topBuy.disabled, '12,000G 화석 전용 로드 구매 버튼 활성');
const priceyBuy = $('[data-act="buy-part"][data-id="rod10"]');
check(!!priceyBuy && priceyBuy.disabled, '골드 부족 시 최상위 일반 로드 구매 버튼 잠김');
const newBuyLocked = $('[data-act="buy-part"][data-id="rod17"]');
check(!!newBuyLocked && newBuyLocked.disabled, '골드 부족 시 확장 특화 로드 구매 버튼 잠김');
check(!$('[data-act="buy-part"][data-id="rod12"]'), '예전 화석 탐사대(rod12) 카드 없음');
// 골드를 넉넉히 주면 확장 로드 구매 버튼이 열린다
const richCtx = { ...ctx, save: { ...save, gold: 10000000, parts: [...save.parts], equipped: { ...save.equipped }, portal: save.portal } };
ui.renderParts(richCtx);
const ultBuy = $('[data-act="buy-part"][data-id="rod22"]');
check(!!ultBuy && !ultBuy.disabled, '1,000만 G 보유 시 창세의 궁극대 구매 버튼 활성');
ultBuy.click();
check(calls.action.some((x) => x.a === 'buy-part' && x.d.id === 'rod22'), '확장 로드 구매 액션 전달');
ui.renderParts(ctx);
const buyBtn = $('[data-act="buy-part"][data-id="rod3"]');
check(!!buyBtn, '구매 버튼');
buyBtn.click();
check(calls.action.some((x) => x.a === 'buy-part' && x.d.id === 'rod3'), '구매 액션 전달');
// 탭 전환
const reelTab = $('[data-act="part-tab"][data-slot="reel"]');
reelTab.click();
check($('#sheet-body').textContent.includes('스피닝릴'), '릴 탭 전환');
check(ui.partTab === 'reel', '탭 상태');
$('[data-act="part-tab"][data-slot="line"]').click();
check($('#sheet-body').textContent.includes('버팀 보정'), '줄 버팀 보정');
$('[data-act="part-tab"][data-slot="rod"]').click();

/* ── 미끼 상점 ── */
ui.renderBait(ctx);
check($('#sheet-title').textContent.includes('미끼'), '미끼 상점 제목');
check($('#sheet-body').textContent.includes('고기 미끼'), '고기 미끼 판매');
check($('#sheet-body').textContent.includes('잡기 어려'), '미끼 난이도 안내');
check($$('#sheet-body .card').length === BAITS.length, '미끼 전체 표시');
$('[data-act="buy-bait"][data-id="glow"]').click();
check(calls.action.some((x) => x.a === 'buy-bait' && x.d.id === 'glow'), '미끼 구매 액션');

/* ── 사료 상점 ── */
ui.renderFeed(ctx);
check($('#sheet-body').textContent.includes('특별 영양'), '사료 상점');
check($('[data-act="buy-feed"]'), '사료 구매 버튼');

/* ── 보트 상점 ── */
ui.renderBoat(ctx);
check($('#sheet-body').textContent.includes('낚싯배'), '보트 상점');
check($('#sheet-body').textContent.includes('보유 중'), '보유 보트 표시');
check($('#sheet-body').textContent.includes('나룻배') && $('#sheet-body').textContent.includes('무료'), '무료 나룻배');

/* ── 판매대 ── */
ui.renderMarket(ctx);
check($('#sheet-body').textContent.includes('가방 2/30'), '판매대 가방 수');
check($('#sheet-body').textContent.includes('전부 팔기'), '전부 팔기');
check($$('#sheet-body [data-act="sell-bag"]').length === 2, '물고기별 판매 버튼');
$('[data-act="sell-bag"][data-i="0"]').click();
check(calls.action.some((x) => x.a === 'sell-bag' && x.d.i === '0'), '판매 액션');
$('[data-act="sell-all"]').click();
check(calls.action.some((x) => x.a === 'sell-all'), '전부 판매 액션');

/* ── 가방 ── */
ui.renderBag(ctx);
check($('#sheet-body').textContent.includes('판매대에서'), '가방 안내');
check($('#sheet-body').textContent.includes('수조'), '가방 수조 안내');
check($$('#sheet-body [data-act="hold-bag"]').length === 2, '가방 물고기 들기 버튼');
$('[data-act="hold-bag"]').click();
check(calls.action.some((x) => x.a === 'hold-bag' && x.d.i === '0'), '물고기 들기 액션');

/* ── 아쿠아리움 ── */
ui.renderAquarium(ctx);
check($('#sheet-title').textContent.includes('아쿠아리움'), '아쿠아리움 제목');
check($('#sheet-body').textContent.includes('수조 1/14'), '수조 칸');
check($('#sheet-body').textContent.includes('수입 받기'), '수입 받기');
check($$('#sheet-body [data-act="tank-add"]').length === 2, '가방 물고기 넣기 버튼');
check($$('#sheet-body [data-act="feed-aq"]').length === 2, '먹이 버튼');
$('[data-act="tank-add"]').click();
check(calls.action.some((x) => x.a === 'tank-add'), '수조 넣기 액션');
$('[data-act="feed-aq"][data-id="normal"]').click();
check(calls.action.some((x) => x.a === 'feed-aq' && x.d.id === 'normal'), '먹이 액션');
$('[data-act="collect-aq"]').click();
check(calls.action.some((x) => x.a === 'collect-aq'), '수입 받기 액션');
// 레벨·한도·먹이 뿌리기
check($('#sheet-body').textContent.includes('Lv.1'), '아쿠아리움 레벨 표시');
check($('#sheet-body').textContent.includes(`/${aquariumMaxSlots(save)}`), '레벨별 수용 한도 표시');
check(!!$('[data-act="upgrade-aquarium"]'), '수조 레벨 업 버튼');
check($('[data-act="upgrade-aquarium"]').textContent.includes('레벨 업'), '레벨 업 라벨');
check($$('#sheet-body [data-act="sprinkle-aq"]').length === FEEDS.length, '사료 뿌리기 버튼');
$('[data-act="upgrade-aquarium"]').click();
check(calls.action.some((x) => x.a === 'upgrade-aquarium'), '레벨 업 액션');
$('[data-act="sprinkle-aq"][data-id="normal"]').click();
check(calls.action.some((x) => x.a === 'sprinkle-aq' && x.d.id === 'normal'), '사료 뿌리기 액션');
// 가득 찼을 때 다음 레벨 안내
const saveFull = { ...save, aquarium: { ...save.aquarium, fish: Array.from({ length: AQUARIUM.capacity }, (_, i) => ({ id: 'pira', cm: 9, kg: 0.02, at: i })) } };
ui.renderAquarium({ ...ctx, save: saveFull });
check($('#sheet-body').textContent.includes('가득'), '수조 가득 참 안내');
check($('#sheet-body').textContent.includes('Lv.2'), '다음 레벨 안내');

/* ── 화석 교환소 ── */
ui.renderFossil(ctx);
check($('#sheet-title').textContent.includes('화석'), '화석 교환소 제목');
for (const f of FOSSILS) check($('#sheet-body').textContent.includes(f.name), `화석 목록: ${f.name}`);
check($$('#sheet-body [data-act="revive-fossil"]').length === FOSSILS.length, '화석별 부활 버튼');
check($('[data-act="revive-fossil"]').disabled, '화석이 모자라면 부활 버튼 잠김');
const saveFossil = { ...save, fossils: { megalodon: 10 }, revived: {}, gold: 500000 };
ui.renderFossil({ ...ctx, save: saveFossil });
const revBtn = $('[data-act="revive-fossil"][data-id="megalodon"]');
check(revBtn && !revBtn.disabled, '화석 10개면 부활 가능');
revBtn.click();
check(calls.action.some((x) => x.a === 'revive-fossil' && x.d.id === 'megalodon'), '부활 액션');
const saveRevived = { ...save, fossils: {}, revived: { megalodon: true }, gold: 500000 };
ui.renderFossil({ ...ctx, save: saveRevived });
check($('#sheet-body').textContent.includes('부활 완료'), '부활 완료 표시');
check(!!$('[data-act="buy-prehistoric"][data-id="megalodon"]'), '부활 후 구매 버튼');
$('[data-act="buy-prehistoric"][data-id="megalodon"]').click();
check(calls.action.some((x) => x.a === 'buy-prehistoric' && x.d.id === 'megalodon'), '선사시대 동물 구매 액션');
const saveOwned = { ...save, recovered: true, revived: { megalodon: true }, prehistoric: [{ id: 'megalodon', at: 1 }] };
ui.renderFossil({ ...ctx, save: saveOwned });
check(!!$('[data-act="prehistoric-add"][data-id="megalodon"]'), '수조에 넣기 버튼');

/* ── 선사시대 수조 ── */
const savePre = { ...save, prehistoricTank: { fish: [{ id: 'megalodon', cm: 1500, kg: 40000, at: 1 }], fullness: 60, lastAt: 1, pendingGold: 50, fed: 1 } };
ui.renderPrehistoric({ ...ctx, save: savePre });
check($('#sheet-title').textContent.includes('선사시대'), '선사시대 수조 제목');
check($('#sheet-body').textContent.includes('거대 전시관 1/'), '거대 전시관 수용 표시');
check($('#sheet-body').textContent.includes('메갈로돈'), '전시 중인 동물');
check($$('#sheet-body [data-act="sprinkle-pre"]').length === FEEDS.length, '선사시대 사료 뿌리기 버튼');
check(!!$('[data-act="collect-pre"]'), '전시관 수입 받기');
$('[data-act="sprinkle-pre"][data-id="normal"]').click();
check(calls.action.some((x) => x.a === 'sprinkle-pre'), '선사시대 사료 액션');
// 선사시대 수조 시트에서도 보관 중인 동물을 바로 수조에 넣을 수 있다
ui.renderPrehistoric({ ...ctx, save: { ...savePre, prehistoric: [{ id: 'livyatan', at: 1 }] } });
check($('#sheet-body').textContent.includes('보관 중인 선사시대 동물'), '선사시대 수조 시트 — 보관 중인 동물 안내');
const preAddBtn = $('[data-act="prehistoric-add"][data-id="livyatan"]');
check(!!preAddBtn && !preAddBtn.disabled, '선사시대 수조 시트 — 보관 중인 동물 바로 수조에 넣기 버튼');
preAddBtn.click();
check(calls.action.some((x) => x.a === 'prehistoric-add' && x.d.id === 'livyatan'), '선사시대 수조 시트의 수조에 넣기 액션');
// 이미 수조에 전시 중인 동물은 화석 교환소에서 구매 버튼이 사라진다 (중복 구매 방지)
ui.renderFossil({ ...ctx, save: { ...save, revived: { megalodon: true }, prehistoric: [], prehistoricTank: { ...save.prehistoricTank, fish: [{ id: 'megalodon', cm: 1500, kg: 40000, at: 1 }] } } });
check(!$('[data-act="buy-prehistoric"][data-id="megalodon"]'), '전시 중인 동물은 구매 버튼 없음');
check($('#sheet-body').textContent.includes('전시 중'), '전시 중 표시');
// 보관 중이면 카드에서 바로 수조에 넣기
ui.renderFossil({ ...ctx, save: { ...save, revived: { megalodon: true }, prehistoric: [{ id: 'megalodon', at: 1 }] } });
check(!!$('[data-act="prehistoric-add"][data-id="megalodon"]') && !$('[data-act="buy-prehistoric"][data-id="megalodon"]'), '보관 중인 동물 — 구매 버튼 대신 수조에 넣기');

/* ── 포획 카드 (화석 동봉) ── */
ui.showCatch({ phase: 'land', id: 'bungeo', name: '붕어', rarity: 'common', cm: 22, kg: 0.4, value: 30, record: false, difficulty: 1, fossil: { id: 'megalodon', name: '메갈로돈 화석', count: 3, need: 10 } }, FISH.find((f) => f.id === 'bungeo'), save);
check($('#catch-note').textContent.includes('화석'), '포획 카드에 화석 안내');
check($('#catch-note').textContent.includes('3/10'), '포획 카드 화석 개수');
ui.hideCatch();

/* ── 도감 ── */
ui.renderCodex(ctx);
check($('#sheet-title').textContent.includes('도감'), '도감 제목');
check($('#sheet-body').textContent.includes('170'), '도감 전체 종 수(물고기 125 + 선사시대 11 + 공룡 34)');
check($('#sheet-body').textContent.includes('성운 호수') && $('#sheet-body').textContent.includes('3세계') && $('#sheet-body').textContent.includes('별똥별 연못'), '도감 3세계 새 바다 섹션');
check($('#sheet-body').textContent.includes('선사시대'), '도감 선사시대 섹션');
check($('#sheet-body').textContent.includes('용암'), '도감 2세계 · 용암 섹션');
check($('#sheet-body').textContent.includes('전설의강'), '도감 2세계 · 전설의강 섹션');
check($('#sheet-body').textContent.includes('메갈로돈 화석'), '도감 화석 진행 표시');

/* ── 지도 ── */
ui.renderMap(ctx);
check($('#sheet-title').textContent.includes('지도'), '지도 제목');
check(!!$('#map-canvas'), '지도 캔버스');
check($$('#sheet-body [data-act="travel"]').length >= 6, '빠른 이동 6곳');
$('[data-act="travel"][data-id="coral"]').click();
check(calls.action.some((x) => x.a === 'travel' && x.d.id === 'coral'), '빠른 이동 액션');
check(!!$('[data-act="enter-realm2"]'), '지도에 2세계 포탈 버튼');

/* ── 2세계 포탈 · 가방 · 2세계 지도 ── */
const locked = {
  owned: 1, need: 3, unlocked: false,
  parts: [{ id: 'core', got: true }, { id: 'frame', got: false }, { id: 'rune', got: false }],
};
const pctx = { ...ctx, realm: 'island', portal: locked, pois: POIS };
ui.renderPortal(pctx);
check($('#sheet-title').textContent.includes('2세계 포탈'), '포탈 시트 제목');
check($('#sheet-body').textContent.includes('차원핵'), '포획한 부품 이름');
check($('#sheet-body').textContent.includes('부품 2개 더 필요'), '부족 부품 안내');
check(!$('[data-act="enter-realm2"]'), '부품 부족 시 입장 버튼 없음');
ui.renderPortal({ ...pctx, portal: { ...locked, owned: 3, unlocked: true, parts: PORTAL_PARTS.map((p) => ({ id: p.id, got: true })) } });
check(!!$('[data-act="enter-realm2"]'), '부품 3개 완성 시 입장 버튼');
$('[data-act="enter-realm2"]').click();
check(calls.action.some((x) => x.a === 'enter-realm2'), '2세계 입장 액션');
ui.renderPortal({ ...pctx, realm: 'realm2', portal: { ...locked, owned: 3, unlocked: true } });
check($('#sheet-title').textContent.includes('1세계 귀환'), '귀환 포탈 시트');
$('[data-act="return-island"]').click();
check(calls.action.some((x) => x.a === 'return-island'), '1세계 귀환 액션');
ui.renderBag(pctx);
check($('#sheet-body').textContent.includes('차원 부품 1/3'), '가방에 부품 진행도');
check($$('#sheet-body .portal-chip').length === PORTAL_PARTS.length + PORTAL4_PARTS.length, `가방 부품 칩 ${PORTAL_PARTS.length + PORTAL4_PARTS.length}개 (2세계 3 + 3세계 10)`);
check($$('#sheet-body .portal-chip.on').length === 1, '가진 부품만 켜짐');
check($('#sheet-body').textContent.includes('별빛 부품 0/10'), '가방에 3세계 포탈 진행도 0/10');
ui.renderMap({ ...pctx, realm: 'realm2', portal: { ...locked, unlocked: true }, pois: REALM2_POIS });
check($('#sheet-title').textContent.includes('2세계 지도'), '2세계 지도 제목');
check($$('#sheet-body [data-act="travel"]').length === REALM2_POIS.length, '2세계 빠른 이동 지점');
check(!!$('[data-act="return-island"]'), '2세계 지도에 귀환 버튼');
check($('#sheet-body').textContent.includes('용암'), '2세계 지도 안내');
ui.closeSheet();

/* ── 같이하기 ── */
ui.renderParty({ ...ctx, net: { active: false, status: '대기', players: [] } });
check($('#sheet-body').textContent.includes('방 만들기'), '방 만들기');
check($('#sheet-body').textContent.includes('참가하기'), '방 참가');
check($('#sheet-body').textContent.includes('공용 광장'), '공용 광장 참가');
$('[data-act="party-public"]').click();
check(calls.action.some((x) => x.a === 'party-public'), '공용 광장 액션');
$('#nick-input').value = '지우';
$('[data-act="party-host"]').click();
check(calls.action.some((x) => x.a === 'party-host'), '방 만들기 액션');
ui.renderParty({ ...ctx, net: { active: true, code: 'AB12', role: 'host', status: '연결됨', players: [{ nick: '친구' }] } });
check($('#sheet-body').textContent.includes('AB12'), '방 코드 표시');
check($('#sheet-body').textContent.includes('친구'), '같이하는 사람');
check($('#sheet-body').textContent.includes('초대 링크'), '초대 링크 버튼');
$('[data-act="party-copy"]').click();
check(calls.action.some((x) => x.a === 'party-copy'), '초대 복사 액션');
$('[data-act="party-leave"]').click();
check(calls.action.some((x) => x.a === 'party-leave'), '나가기 액션');

/* ── 설정 ── */
ui.renderMenu(ctx);
check($('#sheet-body').textContent.includes('화질'), '화질 설정');
check($('#sheet-body').textContent.includes('조작 방법'), '조작 안내');
check($('#sheet-body').textContent.includes('v2.8') || $('#sheet-body').textContent.includes('170종'), '버전 표기');
$('[data-act="quality"][data-q="high"]').click();
check(calls.action.some((x) => x.a === 'quality' && x.d.q === 'high'), '화질 변경 액션');
$('[data-act="quality"][data-q="medium"]').click();
check(calls.action.some((x) => x.a === 'quality' && x.d.q === 'medium'), '화질 보통 액션');
$('[data-act="sound-off"]').click();
check(calls.action.some((x) => x.a === 'sound-off'), '소리 끄기 액션');

/* ── 덫 상점 · 2세계 전용 아쿠아리움 · 공룡 도감 · 체력/피격 UI ── */
ui.renderTrapShop(ctx);
check($('#sheet-title').textContent.includes('덫 상점'), '덫 상점 제목');
check($$('#sheet-body .card').length === TRAPS.length, `덫 ${TRAPS.length}종 카드`);
check(!!$('[data-act="buy-trap"][data-id="trap1"]'), '덫 구매 버튼');
ui.renderTrapShop({ ...ctx, save: { ...save, gold: 300 } });
check($('[data-act="buy-trap"][data-id="trap4"]').disabled, '골드 부족 시 고급 덫 구매 잠김');
check($('[data-act="buy-trap"][data-id="trap1"]').disabled === false, '저렴해진 나무 덫은 소액(300G)으로 구매 가능');
const saveEx = { ...save, gold: 200000, traps: { trap1: 1, trap2: 0, trap3: 0, trap4: 1 }, equipTrap: 'trap1',
  codex: { ...save.codex, tyrannosaurus: { n: 1, maxCm: 1200, maxKg: 7000, firstAt: 1, lastAt: 1 } },
  bag: [{ id: 'crimsonshark', cm: 1800, kg: 120000, value: 100000, rarity: 'mythic', at: 1 }, { id: 'tyrannosaurus', cm: 1200, kg: 7000, value: 280000, rarity: 'mythic', at: 2 }] };
ui.renderTrapShop({ ...ctx, save: saveEx });
check($('[data-act="buy-trap"][data-id="trap4"]').disabled === false, '골드 충분 시 덫 구매 버튼 활성');
check($('[data-act="equip-trap"][data-id="trap1"]') === null, '이미 장착 중인 덫은 장착 버튼 없음');
ui.renderAquarium({ ...ctx, save: saveEx });
check($$('#sheet-body [data-act="tank-add"]').length >= 1, '2세계 물고기도 일반 아쿠아리움에 넣는 버튼이 보인다');
check(!$('#sheet-body').textContent.includes('핏물 아쿠아리움'), '2세계 전용 아쿠아리움 안내 없음');
ui.renderCodex({ ...ctx, save: saveEx });
check($('#sheet-body').textContent.includes('선사시대 · 공룡'), '도감 공룡 섹션');
check($('#sheet-body').textContent.includes('티라노사우루스'), '도감 티라노사우루스 등록 표시');
ui.renderBag({ ...ctx, save: saveEx });
check($('#sheet-body').textContent.includes('티라노사우루스'), '가방 공룡 표시');
ui.renderMarket({ ...ctx, save: saveEx });
check($('#sheet-body').textContent.includes('티라노사우루스'), '판매대 공룡 표시');
ui.setHealth(40, 100, true);
check(!$('#hp-wrap').classList.contains('hidden') && $('#hp-fill').style.width === '40%', '체력 바 표시');
ui.setHealth(100, 100, false);
check($('#hp-wrap').classList.contains('hidden'), '체력 바 숨김');
ui.hurtFlash();
check($('#hurt-flash').classList.contains('on'), '피격 화면 플래시');
ui.setTrapVisible(true);
check(!$('#btn-trap').classList.contains('hidden'), '덫 버튼 표시');
ui.setTrapLabel('🪤3');
check($('#trap-label').textContent === '🪤3', '덫 버튼 라벨');

ui.renderPrehistoric({ ...ctx, save: saveEx });
check($('#sheet-body').textContent.includes('공룡 농장'), '선사시대 수조 시트의 공룡 농장 안내');
ui.renderDinoFarm({ ...ctx, save: { ...saveEx, dinoFarm: { dinos: [{ id: 'tyrannosaurus', cm: 1200, kg: 7000, at: 1 }], fullness: 45, fed: 2, lastAt: 1 }, feeds: { normal: 1, special: 0 } } });
check($('#sheet-title').textContent.includes('공룡 농장'), '공룡 농장 시트 제목');
check($('#sheet-body').textContent.includes('공룡 농장 1/'), '공룡 농장 수용 현황');
check(!!$('[data-act="farm-remove"]'), '농장에서 가방으로 꺼내기 버튼');
check(!!$('[data-act="farm-add"]'), '가방 속 공룡을 농장에 넣기 버튼');
check(!!$('[data-act="feed-farm"][data-id="normal"]'), '공룡 농장 먹이 주기 버튼');

/* ── 운영자 모드('샘플보기') UI ── */
ui.renderMenu(ctx);
check(!!$('[data-act="sample-view"]') && $('[data-act="sample-view"]').textContent.includes('샘플보기'), '설정 맨 아래 샘플보기 버튼');
check(!$('#sheet-body').textContent.includes('운영자 모드가 켜져'), '일반 상태에는 운영자 안내 없음');
$('[data-act="sample-view"]').click();
check(calls.action.some((x) => x.a === 'sample-view'), '샘플보기 클릭 액션');
ui.renderSampleView({ ...ctx, sampleError: '' });
check($('#sheet-title').textContent.includes('샘플보기'), '샘플보기 입력창 제목');
check(!!$('#sample-input') && $('#sample-input').tagName === 'INPUT', '샘플보기 문구 입력칸');
check(!!$('[data-act="sample-submit"]'), '샘플보기 확인 버튼');
$('[data-act="sample-submit"]').click();
check(calls.action.some((x) => x.a === 'sample-submit'), '샘플보기 확인 액션');
ui.renderSampleView({ ...ctx, sampleError: '문구가 일치하지 않아요' });
check($('#sheet-body').textContent.includes('문구가 일치하지 않아요'), '샘플보기 오류 문구 표시');
ui.renderMenu({ ...ctx, operator: { active: true, buffs: [] } });
check($('#sheet-body').textContent.includes('운영자 모드가 켜져 있어요') && $('#sheet-body').textContent.includes("다시 돌아가려면 설정에서 '샘플보기'를 다시 클릭하세요"), '운영자 모드 안내 문구');
ui.setOperatorUi({ active: true, buffs: [{ id: 'luck', name: '🌟 전설/신화 확률 UP', remain: 65000 }] });
check(!$('#op-panel').classList.contains('hidden') && document.body.classList.contains('operator'), '운영자 이벤트 패널 표시');
check(!$('#op-banner').classList.contains('hidden') && $('#op-banner').textContent.includes('전설/신화 확률 UP'), '진행 중 이벤트 배너');
check($('[data-op-event="luck"]').classList.contains('active'), '활성 이벤트 버튼 표시');
$('[data-op-event="luck"]').click();
check(calls.opEvent.includes('luck'), '운영자 이벤트 버튼 콜백');
$('#op-fly-up').dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
$('#op-fly-up').dispatchEvent(new dom.window.Event('pointerup', { bubbles: true }));
check(calls.opFly.some((x) => x.dir === 1 && x.pressed === true) && calls.opFly.some((x) => x.dir === 1 && x.pressed === false), '비행 상승 버튼 누름/뗌');
ui.setOperatorUi({ active: false, buffs: [] });
check($('#op-panel').classList.contains('hidden') && $('#op-banner').classList.contains('hidden') && !document.body.classList.contains('operator'), '운영자 종료 시 패널·배너 숨김');
// 다른 플레이어 화면 — 내가 운영자가 아니어도 운영자 이벤트 배너가 보인다
ui.setOperatorUi({ active: false, buffs: [{ id: 'gold', name: '💰 골드 2배 이벤트', remain: 65000 }], remote: true, local: false });
check($('#op-panel').classList.contains('hidden') && !$('#op-banner').classList.contains('hidden'), '일반 플레이어 화면 — 운영자 패널 없이 배너만 표시');
check($('#op-banner').textContent.includes('운영자 이벤트 진행 중') && $('#op-banner').textContent.includes('골드 2배'), '일반 플레이어 배너 — 운영자 이벤트 문구·이름');
ui.setOperatorUi({ active: false, buffs: [] });
check($('#op-banner').classList.contains('hidden'), '원격 이벤트 종료 시 배너 숨김');

/* ── 운영자 이벤트 10종 확장 ── */
ui.setOperatorUi({ active: true, buffs: [] });
const opBtns = $$('[data-op-event]');
check(opBtns.length >= 10, `운영자 이벤트 버튼 ${opBtns.length}개 (8~10종 이상)`);
const opIds = opBtns.map((b) => b.dataset.opEvent);
for (const id of ['luck', 'fossil', 'gold', 'fever', 'rush', 'portal', 'giant', 'legend', 'dino', 'fastbite']) {
  check(opIds.includes(id), `운영자 이벤트 ${id} 버튼 존재`);
}
check(new Set(opIds).size === opIds.length, '운영자 이벤트 버튼 id 중복 없음');
$('[data-op-event="portal"]').click();
$('[data-op-event="fastbite"]').click();
check(calls.opEvent.includes('portal') && calls.opEvent.includes('fastbite'), '새 운영자 이벤트 버튼 콜백');
ui.setOperatorUi({ active: true, buffs: [{ id: 'portal', name: '🌀 차원 포탈 광풍', remain: 90000 }, { id: 'giant', name: '🐋 거대화 대풍년', remain: 90000 }] });
check($('[data-op-event="portal"]').classList.contains('active') && $('[data-op-event="giant"]').classList.contains('active') && !$('[data-op-event="luck"]').classList.contains('active'), '새 이벤트 활성 버튼 표시');
check(document.body.classList.contains('op-live-portal') && document.body.classList.contains('op-live-giant') && !document.body.classList.contains('op-live-gold'), '이벤트별 화면 빛 효과 클래스');
check($('#op-banner').textContent.includes('차원 포탈 광풍') && $('#op-banner').textContent.includes('거대화 대풍년'), '새 이벤트 배너 표시');
ui.setOperatorUi({ active: false, buffs: [] });
check(!document.body.classList.contains('op-live-portal') && !document.body.classList.contains('op-live-giant'), '이벤트 종료 시 화면 빛 효과 해제');

/* ── 새 3세계 포탈 UI · 공룡 탑승 UI ── */
{
  const portal4Locked = { owned: 4, need: 10, unlocked: false, parts: PORTAL4_PARTS.map((p, i) => ({ id: p.id, got: i < 4 })) };
  const full4 = { owned: 10, need: 10, unlocked: true, parts: PORTAL4_PARTS.map((p) => ({ id: p.id, got: true })) };
  const full3 = { owned: 3, need: 3, unlocked: true, parts: PORTAL_PARTS.map((p) => ({ id: p.id, got: true })) };
  ui.renderPortal({ ...pctx, portal: full3, portal4: portal4Locked });
  check($('#sheet-body').textContent.includes('2세계 포탈') && $('#sheet-body').textContent.includes('3세계 포탈'), '포탈 시트에 2세계·3세계 포탈이 함께 보인다');
  check($('#sheet-body').textContent.includes('차원 부품 3/3') && $('#sheet-body').textContent.includes('별빛 부품 4/10'), '2세계(3개)·3세계(10개) 진행도가 각각 표시');
  check($('#sheet-body').textContent.includes('기본 5.5%') && $('#sheet-body').textContent.includes('18%'), '포탈 시트에 3세계 별빛 부품 새 확률 안내 (기본 5.5% · 최대 18%)');
  check($$('#sheet-body .portal4-chips .portal-chip').length === 10 && $$('#sheet-body .portal4-chips .portal-chip.on').length === 4, '3세계 별빛 부품 칩 10개 · 4개 획득 표시');
  const enter4Locked = $('[data-act="enter-realm4"]');
  check(!enter4Locked || enter4Locked.disabled, '별빛 부품 부족 시 3세계 입장 버튼 잠김');
  check($$('#sheet-body [data-act="enter-realm2"]').length === 0 || !$('[data-act="enter-realm2"]').disabled, '2세계 부품 완성 시 2세계 입장 가능');
  ui.renderPortal({ ...pctx, portal: locked, portal4: full4 });
  const enter4 = $('[data-act="enter-realm4"]');
  check(!!enter4 && !enter4.disabled, '별빛 부품 10개 완성 시 3세계 바로 이동 버튼 활성');
  enter4.click();
  check(calls.action.some((x) => x.a === 'enter-realm4'), '3세계 입장 액션');
  ui.renderPortal({ ...pctx, realm: 'realm4', portal: full3, portal4: full4, pois: REALM4_POIS });
  check($('#sheet-title').textContent.includes('3세계') && !!$('[data-act="return-realm2"]'), '3세계 포탈 시트 — 2세계 귀환 버튼');
  $('[data-act="return-realm2"]').click();
  check(calls.action.some((x) => x.a === 'return-realm2'), '2세계 귀환 액션');
  // 가방·지도·지도 버튼
  ui.renderBag({ ...ctx, portal: locked, portal4: portal4Locked, save: { ...save, bag: [
    { id: 'compsognathus', cm: 120, kg: 5, value: 5000, rarity: 'rare', at: 1 },
    { id: 'triceratops', cm: 420, kg: 1800, value: 25000, rarity: 'epic', at: 2 },
    { id: 'tyrannosaurus', cm: 1000, kg: 6000, value: 180000, rarity: 'mythic', at: 3 },
  ] } });
  check($('#sheet-body').textContent.includes('3세계 포탈 · 별빛 부품 4/10'), '가방에 3세계 포탈 10개 진행도');
  const rideBag = $$('#sheet-body [data-act="ride-bag"]');
  check(rideBag.length === 3, '가방 속 공룡마다 타기 버튼');
  check(rideBag[0].disabled === true && rideBag[0].textContent.includes('2m 이상'), '2m 미만 공룡(콤프소그나투스 1.2m)은 타기 비활성 · 2m 이상 안내');
  check(rideBag[1].disabled === false && rideBag[2].disabled === false, '2m 이상 공룡(트리케라톱스 4.2m·티라노 10m)은 타기 활성');
  rideBag[1].click();
  check(calls.action.some((x) => x.a === 'ride-bag' && x.d.i === '1'), '가방 타기 버튼 액션');
  ui.renderDinoFarm({ ...ctx, save: { ...save, bag: [{ id: 'velociraptor', cm: 199, kg: 30, value: 9000, rarity: 'rare', at: 1 }, { id: 'brachiosaurus', cm: 1800, kg: 30000, value: 60000, rarity: 'legendary', at: 2 }],
    dinoFarm: { dinos: [{ id: 'tyrannosaurus', cm: 1200, kg: 7000, at: 1 }, { id: 'oviraptor', cm: 180, kg: 30, at: 2 }], fullness: 50, fed: 1, lastAt: 1 }, feeds: { normal: 1, special: 0 } } });
  const rideFarm = $$('#sheet-body [data-act="ride-farm"]');
  check(rideFarm.length === 2 && rideFarm[0].disabled === false && rideFarm[1].disabled === true, '농장 공룡 타기 — 2m 이상 활성 · 미만 비활성');
  rideFarm[0].click();
  check(calls.action.some((x) => x.a === 'ride-farm' && x.d.i === '0'), '농장 타기 버튼 액션');
  ui.renderMap({ ...ctx, realm: 'island', portal: locked, portal4: full4, pois: POIS });
  check(!!$('[data-act="enter-realm4"]'), '섬 지도에도 별빛 부품 완성 시 3세계 바로 이동 버튼');
  ui.renderMap({ ...ctx, realm: 'realm4', portal: full3, portal4: full4, pois: REALM4_POIS });
  check($('#sheet-title').textContent.includes('3세계 지도'), '3세계 지도 제목');
  check($$('#sheet-body [data-act="travel"]').length === REALM4_POIS.length, '3세계 빠른 이동 지점');
  check(!!$('[data-act="return-realm2"]') && $('#sheet-body').textContent.includes('성운 호수'), '3세계 지도 — 귀환 버튼·바다 안내');
  // 탑승 안내 막대
  ui.setMode('dino');
  ui.setRideBar(true, '🦖 티라노사우루스(12.0m) 탑승 중');
  check(!$('#ride-bar').classList.contains('hidden') && $('#ride-label').textContent.includes('티라노사우루스'), '공룡 탑승 막대·내리기 버튼 표시');
  check(!!$('#btn-ride-off') && $('#btn-vehicle').title.includes('내리기'), '공룡 탑승 중 내리기 버튼');
  ui.setMode('foot');
  check($('#ride-bar').classList.contains('hidden'), '하차 시 탑승 막대 숨김');
  ui.closeSheet();
}

/* ── 토스트·시트 닫기 ── */
ui.toast('테스트 알림', 'good');
check($('#toast').textContent === '테스트 알림' && $('#toast').className.includes('show'), '토스트 표시');
$('#sheet-close').click();
check(calls.sheetClosed === 1, '시트 닫기 콜백');
check(!ui.isSheetOpen(), '시트 닫힘 상태');

/* ── 로딩 ── */
ui.setLoading(50, '절반');
check($('#load-fill').style.width === '50%' && $('#load-text').textContent === '절반', '로딩 진행');
ui.finishLoading();
check($('#loading').classList.contains('done'), '로딩 완료');

console.log(`\n${pass} checks passed, ${fails.length} failed`);
if (fails.length) {
  console.log('\n실패:');
  for (const f of fails.slice(0, 30)) console.log(` - ${f}`);
  process.exit(1);
}
console.log('✅ 모든 UI 테스트 통과');
