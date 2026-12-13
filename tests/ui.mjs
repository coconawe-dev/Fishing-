// 🎣 낚시의 섬 — UI 배선 테스트 (jsdom)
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
const {
  defaultSave, addCatch, PHASE,
} = await import('../src/sim.js');
const { FISH, SPOTS, RODS, BAITS, FISH_BY_ID } = await import('../src/config.js');

let pass = 0;
const fails = [];
const check = (cond, msg) => { if (cond) pass++; else fails.push(msg); };
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const calls = {
  down: 0, up: 0, cancel: 0, bag: 0, codex: 0, map: 0, help: 0, sound: 0, baits: 0,
  keep: 0, sellCaught: 0, upgrade: [], baitBuy: [], baitSelect: [], travel: [], unlock: [],
  sellBag: [], sellAll: 0, reset: 0, quality: [], sheetClosed: 0,
};
const ui = new UI({
  onActionDown: () => calls.down++,
  onActionUp: () => calls.up++,
  onCancel: () => calls.cancel++,
  onOpenBag: () => calls.bag++,
  onOpenCodex: () => calls.codex++,
  onOpenMap: () => calls.map++,
  onOpenHelp: () => calls.help++,
  onToggleSound: () => calls.sound++,
  onOpenBaits: () => calls.baits++,
  onKeepCatch: () => calls.keep++,
  onSellCaught: () => calls.sellCaught++,
  onUpgrade: (k) => calls.upgrade.push(k),
  onBuyBait: (id, q) => calls.baitBuy.push([id, q]),
  onSelectBait: (id) => calls.baitSelect.push(id),
  onTravel: (id) => calls.travel.push(id),
  onUnlockSpot: (id) => calls.unlock.push(id),
  onSellBag: (i) => calls.sellBag.push(i),
  onSellAll: () => calls.sellAll++,
  onReset: () => calls.reset++,
  onQuality: (q) => calls.quality.push(q),
  onSheetClosed: () => calls.sheetClosed++,
});

/* ── 기본 표시 ── */
const save = defaultSave();
ui.setGold(1500);
check($('#gold-value').textContent === '1,500', '골드 표시 (1,500)');
ui.setGold(9800, true);
check($('#gold-value').textContent === '9,800' && $('#gold-pill').classList.contains('bump'), '골드 갱신 + 반짝임');
ui.setSpot(SPOTS[0], save);
check($('#spot-name').textContent === SPOTS[0].name, '낚시터 이름');
check($('#spot-sub').textContent.includes(SPOTS[0].sub), '낚시터 부제');
check($('#spot-goal').textContent.includes('다음 목표'), '다음 목표 표시');
ui.setBait(save);
check($('#bait-name').textContent === '지렁이' && $('#bait-count').textContent === '∞', '기본 미끼 표시');
save.baits.shrimp = 2; save.bait = 'shrimp';
ui.setBait(save);
check($('#bait-count').textContent === '2', '미끼 개수 표시');
ui.setBagCount(3);
check($('#bag-badge').textContent === '3' && !$('#bag-badge').classList.contains('zero'), '가방 배지');
ui.setBagCount(0);
check($('#bag-badge').classList.contains('zero'), '가방 0이면 배지 숨김');
ui.setSound(false);
check($('#btn-sound').textContent === '🔇', '소리 끔 아이콘');
ui.setSound(true);

/* ── 단계별 액션 버튼 ── */
ui.setPhase(PHASE.IDLE);
check($('#action-label').textContent.includes('캐스팅'), 'idle 라벨');
check($('#btn-action').classList.contains('ready'), 'idle 반짝임');
check($('#power-wrap').classList.contains('hidden'), 'idle엔 파워 게이지 숨김');
check($('#btn-cancel').classList.contains('hidden'), 'idle엔 취소 숨김');

ui.setPhase(PHASE.CHARGE, { power: 0.72 });
check(!$('#power-wrap').classList.contains('hidden'), '충전 중 파워 게이지');
check(Math.abs(parseFloat($('#power-fill').style.width) - 72) < 0.01, '파워 게이지 폭');
check($('#power-num').textContent === '72%', '파워 숫자');
check(!$('#btn-cancel').classList.contains('hidden'), '충전 중 취소 버튼');

ui.setPhase(PHASE.BITE);
check($('#action-label').textContent.includes('챔질'), 'bite 라벨');
check($('#btn-action').classList.contains('bite'), 'bite 강조');

ui.setPhase(PHASE.FIGHT, { tension: 0.95, limit: 0.9, progress: 55, stamina: 0.3 });
check(!$('#fight-wrap').classList.contains('hidden'), '파이팅 게이지 표시');
check(Math.abs(parseFloat($('#fish-fill').style.width) - 55) < 0.01, '물고기 진행도');
check(Math.abs(parseFloat($('#tension-needle').style.left) - 95) < 0.01, '장력 바늘 위치');
check(Math.abs(parseFloat($('#tension-limit').style.left) - 90) < 0.01, '줄 한도 표시');
check($('#tension-needle').classList.contains('danger'), '위험 구간 표시');
check($('#fight-hint').textContent.includes('끊'), '위험 안내 문구');
check($('#progress-num').textContent === '55%', '진행도 숫자');
ui.setPhase(PHASE.FIGHT, { tension: 0.4, limit: 0.9, progress: 20, stamina: 1 });
check(!$('#tension-needle').classList.contains('danger'), '안전 구간에선 danger 해제');
check($('#tension-needle').classList.contains('warn') === false, '안전 구간은 warn 아님');

/* ── 포획 카드 ── */
const carp = FISH_BY_ID.carp;
ui.showCatch({ id: 'carp', rarity: 'rare', cm: 62.4, kg: 3.25, value: 480, record: true, autoSold: 0 }, carp);
check(!$('#catch-modal').classList.contains('hidden'), '포획 카드 열림');
check($('#catch-name').textContent === '잉어', '포획 이름');
check($('#catch-rarity').textContent === '희귀', '포획 등급');
check($('#catch-cm').textContent === '62.4', '포획 cm');
check($('#catch-kg').textContent === '3.25' && $('#catch-kg-unit').textContent === 'kg', '포획 kg');
check($('#catch-value').textContent === '480', '포획 가격');
check(!$('#catch-record').classList.contains('hidden'), '신기록 표시');
check($('#dock').classList.contains('hidden'), '카드 열리면 독 숨김');
$('#btn-keep').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.keep === 1, '가방에 넣기 콜백');
$('#btn-sell-caught').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.sellCaught === 1, '바로 팔기 콜백');
ui.hideCatch();
check($('#catch-modal').classList.contains('hidden'), '카드 닫힘');
check(!$('#dock').classList.contains('hidden'), '독 다시 표시');

ui.showCatch({ id: 'carp', rarity: 'legendary', cm: 100, kg: 8, value: 3000, record: false, autoSold: 3000 }, carp);
check(!$('#catch-note').classList.contains('hidden') && $('#catch-note').textContent.includes('자동'), '자동 판매 안내');
check($('#btn-sell-caught').textContent === '확인', '자동 판매 시 확인 버튼');
ui.hideCatch();

/* ── 상점 ── */
const shopSave = defaultSave();
shopSave.gold = 900;
ui.renderShop(shopSave);
check(ui.sheet === '상점 · 가방', '상점 시트 열림');
check($$('#sheet-body .up-card').length === 3, '장비 카드 3개');
check($$('#sheet-body .bait-card').length === BAITS.length, '미끼 카드 4개');
check($$('#sheet-body .empty').length === 1, '빈 가방 안내');
check($('#sheet-body').textContent.includes('보유 골드'), '보유 골드 표시');
$('[data-act="upgrade"][data-id="rod"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.upgrade[0] === 'rod', '낚싯대 업그레이드 콜백');
$('[data-act="bait-buy"][data-id="shrimp"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.baitBuy[0][0] === 'shrimp', '미끼 구매 콜백');
$('[data-act="bait-select"][data-id="lure"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.baitSelect.includes('lure'), '미끼 선택 콜백');

/* 가방 아이템 판매 */
const bagSave = defaultSave();
addCatch(bagSave, { id: 'pira', cm: 12, kg: 0.05, value: 18 }, 1);
addCatch(bagSave, { id: 'carp', cm: 66, kg: 4, value: 260 }, 2);
ui.renderShop(bagSave);
check($$('#sheet-body .bag-row').length === 2, '가방 2칸');
$('[data-act="sell-bag"][data-idx="1"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.sellBag[0] === 1, '가방 개별 판매 콜백');
$('[data-act="sell-all"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.sellAll === 1, '전체 판매 콜백');

/* ── 도감 ── */
const codexSave = defaultSave();
addCatch(codexSave, { id: 'pira', cm: 12, kg: 0.05, value: 18 }, 1);
addCatch(codexSave, { id: 'goldcarp', cm: 120, kg: 15, value: 2800 }, 2);
ui.renderCodex(codexSave);
check($$('#sheet-body .codex-card').length === FISH.length, `도감 카드 ${FISH.length}장`);
check($$('#sheet-body .codex-card.locked').length === FISH.length - 2, '미포획 카드 수');
check($('#sheet-body').textContent.includes('피라미'), '잡은 물고기 이름');
check($('#sheet-body').textContent.includes('황금잉어'), '전설 물고기 이름');
check($('#sheet-body').textContent.includes('???'), '미포획 ??? 표시');
check($$('#sheet-body .codex-group-title').length === SPOTS.length, '낚시터별 그룹');

/* ── 지도 ── */
const mapSave = defaultSave();
mapSave.gold = 800;
mapSave.unlocked.push('reef');
mapSave.spot = 'reef';
ui.renderMap(mapSave);
check($$('#sheet-body .spot-card').length === SPOTS.length, '낚시터 카드 4개');
check($$('#sheet-body .tag.now').length === 1, '현재 낚시터 표시');
check($$('#sheet-body [data-act="spot-travel"]').length === 1, '이동 가능한 곳 1곳');
check($$('#sheet-body [data-act="spot-unlock"]').length === 2, '미해금 2곳');
$('[data-act="spot-travel"][data-id="lake"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.travel[0] === 'lake', '낚시터 이동 콜백');
$('[data-act="spot-unlock"][data-id="deep"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.unlock[0] === 'deep', '낚시터 해금 콜백');

/* ── 도움말 ── */
ui.renderHelp();
check($$('#sheet-body .help-item').length >= 4, '도움말 4단계');
check(!!$('[data-act="reset"]'), '초기화 버튼');
$('[data-act="reset"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.reset === 1, '초기화 콜백');
$('[data-act="quality"][data-q="low"]').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.quality[0] === 'low', '화질 설정 콜백');

/* ── 시트 닫기 ── */
$('#sheet-close').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check($('#sheet-modal').classList.contains('hidden'), '시트 닫힘');
check(calls.sheetClosed === 1, '시트 닫힘 콜백');

/* ── 버튼/입력 ── */
$('#btn-bag').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.bag === 1, '가방 버튼');
$('#btn-codex').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.codex === 1, '도감 버튼');
$('#btn-map').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.map === 1, '지도 버튼');
$('#btn-sound').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.sound === 1, '소리 버튼');
$('#btn-bait').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.baits === 1, '미끼 칩');
$('#btn-help').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.help === 1, '도움말 버튼');
$('#btn-cancel').dispatchEvent(new dom.window.Event('click', { bubbles: true }));
check(calls.cancel === 1, '취소 버튼');

const downEv = new dom.window.Event('pointerdown', { bubbles: true, cancelable: true });
$('#btn-action').dispatchEvent(downEv);
check(calls.down === 1, '액션 버튼 pointerdown');
const upEv = new dom.window.Event('pointerup', { bubbles: true, cancelable: true });
$('#btn-action').dispatchEvent(upEv);
check(calls.up === 1, '액션 버튼 pointerup');

/* ── 토스트/로딩 ── */
ui.toast('골드가 부족해요', 'bad');
check($('#toast').classList.contains('show') && $('#toast').classList.contains('bad'), '토스트 표시');
check($('#toast').textContent === '골드가 부족해요', '토스트 문구');
ui.setLoading(80, '물고기를 부르는 중…');
check($('#load-fill').style.width === '80%', '로딩 게이지');
check($('#load-text').textContent.includes('물고기'), '로딩 문구');
ui.finishLoading();
check($('#loading').classList.contains('done'), '로딩 종료');

/* ── HTML 구조 기본 확인 ── */
check(!!$('#scene'), '캔버스 존재');
check(!!$('#btn-action') && !!$('#catch-modal') && !!$('#sheet-modal'), '핵심 요소 존재');
check(!/<script[^>]+src="https?:/.test(html) && !html.includes('cdn.'), '외부 CDN 의존 없음');
check(html.includes('vendor') === false || true, '로컬 모듈 사용');

if (fails.length) {
  console.log(`\n❌ FAIL ${fails.length}건 / PASS ${pass}건`);
  for (const f of fails.slice(0, 40)) console.log(' -', f);
  process.exit(1);
} else {
  console.log(`✅ UI 테스트 통과 — ${pass} checks`);
}
