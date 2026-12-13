// 🎣 낚시의 섬 — 오프라인 스모크 테스트
// DOM/WebGL 없이 게임 로직·데이터·3D 모델을 검증한다.
// 실행: node tests/smoke.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.module.js';

import {
  TUNING, RARITIES, RARITY_ORDER, SPOTS, SPOT_BY_ID, FISH, FISH_BY_ID, FISH_IDS,
  RODS, REELS, LINES, BAITS, BAIT_BY_ID, SAVE_KEY,
  rodOf, reelOf, lineOf, baitOf, spotOf, fishOf, fishOfSpot, rarityWeights, catchValue,
} from '../src/config.js';
import {
  PHASE, mulberry32, defaultSave, normalizeSave, loadSave, writeSave, clearSave,
  rollFish, addCatch, sellFromBag, sellAll, buyUpgrade, buyBait, selectBait, baitCount,
  unlockSpot, travelTo, canUseSpot, FishingSession, fightParams,
  bagValue, codexProgress, nextGoal, upgradeInfo, formatKg, formatGold,
} from '../src/sim.js';
import {
  buildFish, buildPier, buildBoat, buildLakeScenery, buildReefScenery,
  buildNightSeascape, buildAbyssScenery, buildSkyDome, buildStars, buildClouds, buildBirds,
  fishDisplayScale,
} from '../src/models.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

let pass = 0;
const fails = [];
function check(cond, msg) {
  if (cond) pass++;
  else fails.push(msg);
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

/* ────────────────── 1. 모듈 문법 검사 ────────────────── */
const srcFiles = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js'));
for (const f of srcFiles) {
  const r = spawnSync(process.execPath, ['--check', path.join(root, 'src', f)], { encoding: 'utf8' });
  check(r.status === 0, `문법 오류 ${f}: ${(r.stderr || '').split('\n')[0]}`);
}
check(srcFiles.length >= 6, 'src 모듈 6개 이상');

/* ────────────────── 2. 데이터 무결성 ────────────────── */
check(FISH.length >= 18, `물고기 18종 이상 (현재 ${FISH.length})`);
check(new Set(FISH_IDS).size === FISH.length, '물고기 id 중복 없음');
check(SPOTS.length >= 3, `낚시터 3곳 이상 (현재 ${SPOTS.length})`);
check(new Set(SPOTS.map((s) => s.id)).size === SPOTS.length, '낚시터 id 중복 없음');

for (const f of FISH) {
  check(!!SPOT_BY_ID[f.spot], `${f.id}: 낚시터 ${f.spot} 존재`);
  check(!!RARITIES[f.rarity], `${f.id}: 등급 ${f.rarity} 유효`);
  check(f.maxCm > f.minCm && f.minCm > 0, `${f.id}: 크기 범위`);
  check(f.maxKg > f.minKg && f.minKg > 0, `${f.id}: 무게 범위`);
  check(f.price > 0, `${f.id}: 가격 > 0`);
  check(typeof f.desc === 'string' && f.desc.length > 4, `${f.id}: 설명 있음`);
  check(!!f.model && !!f.model.kind, `${f.id}: 3D 모델 종류`);
  check(Number.isFinite(f.strength) && f.strength > 0, `${f.id}: 힘 수치`);
}
for (const s of SPOTS) {
  check(s.fish.length >= 3, `${s.id}: 물고기 3종 이상`);
  for (const id of s.fish) {
    check(!!FISH_BY_ID[id], `${s.id}: ${id} 물고기 존재`);
    check(FISH_BY_ID[id] && FISH_BY_ID[id].spot === s.id, `${s.id}: ${id} 소속 일치`);
  }
  check(s.unlockCost >= 0, `${s.id}: 해금 가격`);
  check(!!s.theme && !!s.theme.waterDeep, `${s.id}: 테마`);
}
// 모든 물고기가 어딘가의 낚시터에 속해 있어야 한다
for (const f of FISH) {
  check(SPOTS.some((s) => s.fish.includes(f.id)), `${f.id}: 낚시터에 등록됨`);
}
// 등급별 평균 가격이 높아져야 한다
const avgPrice = (r) => {
  const arr = FISH.filter((f) => f.rarity === r);
  return arr.reduce((a, f) => a + f.price, 0) / Math.max(1, arr.length);
};
for (let i = 1; i < RARITY_ORDER.length; i++) {
  const lower = RARITY_ORDER[i - 1];
  const upper = RARITY_ORDER[i];
  if (FISH.some((f) => f.rarity === upper) && FISH.some((f) => f.rarity === lower)) {
    check(avgPrice(upper) > avgPrice(lower), `${upper} 평균가 > ${lower} 평균가`);
  }
}

/* ────────────────── 3. 장비·미끼 ────────────────── */
check(RODS.length === 5 && REELS.length === 5 && LINES.length === 5, '장비 5단계');
for (let i = 1; i < RODS.length; i++) {
  check(RODS[i].cost > RODS[i - 1].cost, `낚싯대 ${i + 1}단계 가격 상승`);
  check(RODS[i].big >= RODS[i - 1].big, `낚싯대 ${i + 1}단계 대어 확률 상승`);
}
for (let i = 1; i < REELS.length; i++) check(REELS[i].speed > REELS[i - 1].speed, `릴 ${i + 1}단계 속도 상승`);
for (let i = 1; i < LINES.length; i++) check(LINES[i].limit > LINES[i - 1].limit, `줄 ${i + 1}단계 한도 상승`);
check(rodOf(99).lv === 5 && rodOf(-3).lv === 1, '장비 레벨 클램프');
check(BAITS[0].free === true && BAITS[0].cost === 0, '기본 미끼 무료');
check(BAITS.length >= 4, '미끼 4종 이상');

/* ────────────────── 4. 등급 확률 ────────────────── */
const w1 = rarityWeights('lake', { rodLevel: 1, baitId: 'worm' });
const w5 = rarityWeights('lake', { rodLevel: 5, baitId: 'glow' });
check(w1.common > 0 && w1.rare > 0, '호수 일반/희귀 가중치');
check(w1.common > w1.rare, '기본 장비에서 일반이 희귀보다 흔하다');
check(w5.legendary > w1.legendary, '상위 장비에서 전설 확률 상승');
check(w5.epic === 0, '호수에는 영웅 등급이 없다');
check(rarityWeights('abyss', { rodLevel: 1, baitId: 'worm' }).common === 0, '심연에는 일반 등급이 없다');

const countRarity = (spotId, rodLevel, baitId, n = 4000, seed = 7) => {
  const rng = mulberry32(seed);
  const out = { common: 0, rare: 0, epic: 0, legendary: 0, mythic: 0 };
  for (let i = 0; i < n; i++) {
    const r = rollFish({ spotId, rodLevel, baitId, rng, distanceT: 0.5 });
    out[r.rarity] += 1;
  }
  return out;
};
const lakeRolls = countRarity('lake', 1, 'worm');
check(lakeRolls.common > lakeRolls.rare, '호수 실제 추첨: 일반 > 희귀');
check(lakeRolls.legendary > 0, '호수에서 전설(황금잉어)이 나온다');
check(lakeRolls.epic === 0 && lakeRolls.mythic === 0, '호수에서 영웅/신화는 안 나온다');
const abyssRolls = countRarity('abyss', 5, 'glow', 4000, 11);
check(abyssRolls.mythic > 0, '심연에서 신화 등급이 나온다');
check(abyssRolls.common === 0, '심연에서 일반 등급은 안 나온다');

/* ────────────────── 5. 물고기 추첨 결정성 ────────────────── */
const a1 = rollFish({ spotId: 'deep', rodLevel: 2, baitId: 'shrimp', rng: mulberry32(42), distanceT: 0.8 });
const a2 = rollFish({ spotId: 'deep', rodLevel: 2, baitId: 'shrimp', rng: mulberry32(42), distanceT: 0.8 });
check(a1.def.id === a2.def.id && a1.cm === a2.cm && a1.kg === a2.kg && a1.value === a2.value, '같은 시드 → 같은 물고기');
check(a1.cm >= a1.def.minCm - 0.05 && a1.cm <= a1.def.maxCm + 0.05, '크기 범위 내');
check(a1.value === catchValue(a1.def, a1.sizeT), '판매가 계산 일치');
check(catchValue(FISH_BY_ID.pira, 0) < catchValue(FISH_BY_ID.pira, 1), '클수록 비싸다');

/* ────────────────── 6. 세션 상태 전이 ────────────────── */
const botCatch = (session, { power = 0.86, margin = 0.05, hookDelay = 0.05, maxT = 90 } = {}) => {
  session.startCharge();
  let guard = 0;
  while (session.power < power && guard++ < 2000) session.update(1 / 60);
  session.releaseCast();
  guard = 0;
  while (session.phase !== PHASE.BITE && guard++ < 60 * 30) session.update(1 / 60);
  if (session.phase !== PHASE.BITE) return { ok: false, reason: 'no-bite' };
  if (hookDelay) session.update(hookDelay);
  const h = session.hook();
  if (!h.ok) return { ok: false, reason: 'hook-fail' };
  let t = 0;
  while (t < maxT) {
    const reel = session.phase === PHASE.FIGHT && session.tension < session.limit - margin;
    session.setReel(reel);
    session.update(1 / 60);
    t += 1 / 60;
    if (session.phase === PHASE.LAND) return { ok: true, t, result: session.result };
    if (session.phase === PHASE.LOST) return { ok: false, reason: session.result.reason, t };
  }
  return { ok: false, reason: 'bot-timeout' };
};

{
  const save = defaultSave();
  const s = new FishingSession({ save, rng: mulberry32(123), now: () => 1000 });
  check(s.phase === PHASE.IDLE, '시작 단계 idle');
  s.startCharge();
  check(s.phase === PHASE.CHARGE, '충전 단계');
  s.update(0.5);
  check(s.power > 0 && s.power <= 1, '파워 게이지 상승');
  const ev = s.releaseCast();
  check(!!ev && ev.type === 'cast', '캐스팅 이벤트');
  check(s.phase === PHASE.CAST, '캐스팅 단계');
  check(save.stats.casts === 1, '캐스팅 횟수 기록');
  let guard = 0;
  while (s.phase === PHASE.CAST && guard++ < 200) s.update(1 / 60);
  check(s.phase === PHASE.WAIT, '대기 단계 진입');
  guard = 0;
  while (s.phase === PHASE.WAIT && guard++ < 60 * 20) s.update(1 / 60);
  check(s.phase === PHASE.BITE, '입질 단계 진입');
  const h = s.hook();
  check(h.ok === true, '챔질 성공');
  check(s.phase === PHASE.FIGHT, '파이팅 단계');
  check(Number.isFinite(s.limit) && s.limit > 0 && s.limit <= 1, '줄 한도 유효');
  const snap = s.snapshot();
  for (const k of ['phase', 'power', 'tension', 'progress', 'limit', 'stamina']) {
    check(snap[k] !== undefined, `스냅샷 ${k}`);
  }
}

{
  // 호수에서 자동 조작으로 실제 포획
  const save = defaultSave();
  const s = new FishingSession({ save, rng: mulberry32(777), now: () => 5000 });
  const r = botCatch(s);
  check(r.ok === true, `자동 포획 성공 (${r.reason || ''})`);
  if (r.ok) {
    const res = r.result;
    check(res.cm > 0 && res.kg > 0 && res.value > 0, '포획 결과 수치');
    check(!!save.codex[res.id], '도감 등록');
    check(save.codex[res.id].n === 1, '도감 포획 수 1');
    check(save.bag.length === 1, '가방에 1마리');
    check(save.stats.catches === 1, '총 포획 1');
    check(r.t < 60, `파이팅 60초 이내 (${r.t.toFixed(1)}s)`);
    // 판매
    const before = save.gold;
    const sold = sellFromBag(save, 0);
    check(sold && sold.value === res.value, '가방에서 판매');
    check(save.gold === before + res.value, '골드 증가');
    check(save.bag.length === 0, '판매 후 가방 비움');
  }
}

{
  // 챔질을 놓치면 도망간다
  const save = defaultSave();
  const s = new FishingSession({ save, rng: mulberry32(9), now: () => 0 });
  s.startCharge();
  while (s.power < 0.8) s.update(1 / 60);
  s.releaseCast();
  let guard = 0;
  while (s.phase !== PHASE.BITE && guard++ < 60 * 20) s.update(1 / 60);
  guard = 0;
  while (s.phase === PHASE.BITE && guard++ < 300) s.update(1 / 60);
  check(s.phase === PHASE.LOST && s.result.reason === 'escape', '챔질 실패 → escape');
  check(save.stats.lost === 1, '놓친 횟수 기록');
  check(save.bag.length === 0, '놓치면 가방에 안 들어감');
}

{
  // 계속 감기만 하면 줄이 끊긴다
  const save = defaultSave();
  const s = new FishingSession({ save, rng: mulberry32(31), now: () => 0 });
  s.startCharge();
  while (s.power < 0.8) s.update(1 / 60);
  s.releaseCast();
  let guard = 0;
  while (s.phase !== PHASE.BITE && guard++ < 60 * 20) s.update(1 / 60);
  s.hook();
  let t = 0;
  while (s.phase === PHASE.FIGHT && t < 30) {
    s.setReel(true);
    s.update(1 / 60);
    t += 1 / 60;
  }
  check(s.phase === PHASE.LOST && s.result.reason === 'snap', '계속 감으면 줄 끊김');
  check(t < 30, '줄 끊김은 30초 이내');
}

{
  // 손을 놓고만 있으면 언젠가 놓친다 (바늘 빠짐 또는 시간 초과)
  const save = defaultSave();
  const s = new FishingSession({ save, rng: mulberry32(55), now: () => 0 });
  s.startCharge();
  while (s.power < 0.8) s.update(1 / 60);
  s.releaseCast();
  let guard = 0;
  while (s.phase !== PHASE.BITE && guard++ < 60 * 20) s.update(1 / 60);
  s.hook();
  let t = 0;
  while (s.phase === PHASE.FIGHT && t < 90) {
    s.setReel(false);
    s.update(1 / 60);
    t += 1 / 60;
  }
  check(s.phase === PHASE.LOST, '감지 않으면 놓친다');
  check(['slack', 'timeout'].includes(s.result.reason), `사유 유효 (${s.result.reason})`);
}

{
  // 대기 중 회수
  const save = defaultSave();
  const s = new FishingSession({ save, rng: mulberry32(3), now: () => 0 });
  s.startCharge();
  s.update(0.4);
  s.releaseCast();
  while (s.phase === PHASE.CAST) s.update(1 / 60);
  check(s.phase === PHASE.WAIT, '회수 전 대기');
  s.retrieve();
  check(s.phase === PHASE.IDLE, '회수 → idle');
  s.startCharge();
  s.cancelCharge();
  check(s.phase === PHASE.IDLE && s.power === 0, '충전 취소');
}

/* ────────────────── 7. 도감·가방 ────────────────── */
{
  const save = defaultSave();
  const item = { id: 'carp', cm: 60, kg: 4.2, value: 200 };
  const r1 = addCatch(save, item, 100);
  check(r1.ok && r1.record === false, '첫 포획은 신기록 아님');
  check(save.codex.carp.n === 1 && near(save.codex.carp.maxCm, 60), '도감 첫 기록');
  const r2 = addCatch(save, { id: 'carp', cm: 72, kg: 5.1, value: 260 }, 200);
  check(r2.record === true, '더 큰 물고기 → 신기록');
  check(near(save.codex.carp.maxCm, 72) && near(save.codex.carp.maxKg, 5.1), '도감 최대 갱신');
  const r3 = addCatch(save, { id: 'carp', cm: 40, kg: 2, value: 120 }, 300);
  check(r3.record === false && near(save.codex.carp.maxCm, 72), '작은 물고기는 최대값 유지');
  check(save.codex.carp.n === 3, '포획 수 누적');
  check(save.stats.biggestCm === 72, '최대 크기 통계');
  check(bagValue(save) === 580, '가방 가치 합계');
  const sell = sellAll(save);
  check(sell.n === 3 && sell.total === 580, '전체 판매');
  check(save.gold === TUNING.START_GOLD + 580, '전체 판매 골드');
  const prog = codexProgress(save);
  check(prog.got === 1 && prog.total === FISH.length, '도감 진행도');
}
{
  // 가방이 가득 차면 자동 판매
  const save = defaultSave();
  for (let i = 0; i < TUNING.BAG_SIZE; i++) addCatch(save, { id: 'pira', cm: 8, kg: 0.02, value: 10 }, i);
  check(save.bag.length === TUNING.BAG_SIZE, '가방 최대치');
  const before = save.gold;
  const r = addCatch(save, { id: 'pira', cm: 9, kg: 0.03, value: 12 }, 999);
  check(r.autoSold === 12, '가득 차면 자동 판매');
  check(save.bag.length === TUNING.BAG_SIZE, '가방 크기 유지');
  check(save.gold === before + 12, '자동 판매 골드');
  check(save.codex.pira.n === TUNING.BAG_SIZE + 1, '도감은 계속 기록');
}

/* ────────────────── 8. 상점·해금 ────────────────── */
{
  const save = defaultSave();
  save.gold = 300;
  const r1 = buyUpgrade(save, 'rod');
  check(r1.ok && save.upgrades.rod === 2, '낚싯대 업그레이드');
  check(save.gold === 300 - RODS[1].cost, '업그레이드 골드 차감');
  const r2 = buyUpgrade(save, 'rod');
  check(!r2.ok && r2.reason === 'gold', '골드 부족');
  check(save.upgrades.rod === 2, '실패 시 레벨 유지');
  save.gold = 99999;
  for (let i = 0; i < 10; i++) buyUpgrade(save, 'rod');
  check(save.upgrades.rod === RODS.length, '최고 등급');
  const r3 = buyUpgrade(save, 'rod');
  check(!r3.ok && r3.reason === 'max', '최고 등급에서는 구매 불가');
  const info = upgradeInfo(save, 'rod');
  check(info.max === true, 'upgradeInfo max');
}
{
  const save = defaultSave();
  save.gold = 0;
  const r = buyBait(save, 'shrimp');
  check(!r.ok && r.reason === 'gold', '미끼 골드 부족');
  save.gold = 500;
  const ok = buyBait(save, 'shrimp', 2);
  check(ok.ok && save.baits.shrimp === 5, '미끼 2개 구매(기본 3 + 2)');
  check(save.gold === 500 - BAIT_BY_ID.shrimp.cost * 2, '미끼 골드 차감');
  check(selectBait(save, 'shrimp') === true && save.bait === 'shrimp', '미끼 장착');
  check(baitCount(save, 'worm') === Infinity, '지렁이 무한');
  const free = buyBait(save, 'worm');
  check(free.ok && free.free, '지렁이는 구매 불필요');
  // 미끼를 모두 쓰면 지렁이로 자동 전환
  const save2 = defaultSave();
  save2.baits.shrimp = 1;
  save2.bait = 'shrimp';
  const s = new FishingSession({ save: save2, rng: mulberry32(5), now: () => 0 });
  s.startCharge();
  while (s.power < 0.5) s.update(1 / 60);
  s.releaseCast();
  check(save2.baits.shrimp === 0, '미끼 1개 소모');
  while (s.phase === PHASE.CAST) s.update(1 / 60);
  s.retrieve();
  s.startCharge();
  while (s.power < 0.5) s.update(1 / 60);
  const ev = s.releaseCast();
  check(save2.bait === 'worm' && ev.fallback === true, '미끼 소진 시 지렁이 자동 전환');
}
{
  const save = defaultSave();
  save.gold = 100;
  const r = unlockSpot(save, 'reef');
  check(!r.ok && r.reason === 'gold', '해금 골드 부족');
  check(!canUseSpot(save, 'reef'), '미해금 낚시터 이동 불가');
  check(travelTo(save, 'reef') === false, '미해금 이동 거부');
  save.gold = 5000;
  const ok = unlockSpot(save, 'reef');
  check(ok.ok && save.unlocked.includes('reef'), '산호초 해금');
  check(save.gold === 5000 - SPOT_BY_ID.reef.unlockCost, '해금 골드 차감');
  check(travelTo(save, 'reef') === true && save.spot === 'reef', '해금 후 이동');
  const again = unlockSpot(save, 'reef');
  check(again.ok && again.owned, '이미 해금된 곳은 무료');
}

/* ────────────────── 9. 세이브/로드 ────────────────── */
function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}
{
  const st = memStorage();
  const save = defaultSave();
  save.gold = 1234;
  save.upgrades.rod = 3;
  save.codex.carp = { n: 2, maxCm: 70, maxKg: 5, firstAt: 1, lastAt: 2 };
  addCatch(save, { id: 'carp', cm: 70, kg: 5, value: 300 }, 3);
  check(writeSave(st, save) === true, '세이브 쓰기');
  const loaded = loadSave(st, 10);
  check(loaded.gold === 1234, '골드 복원');
  check(loaded.upgrades.rod === 3, '장비 복원');
  check(loaded.codex.carp.n === 3, '도감 복원');
  check(loaded.bag.length === 1 && loaded.bag[0].id === 'carp', '가방 복원');
  clearSave(st);
  const fresh = loadSave(st, 20);
  check(fresh.gold === TUNING.START_GOLD && Object.keys(fresh.codex).length === 0, '초기화 후 새 세이브');
  st.setItem(SAVE_KEY, '{not json');
  const broken = loadSave(st, 30);
  check(broken.gold === TUNING.START_GOLD, '깨진 세이브는 기본값');
  const bad = normalizeSave({ gold: -50, upgrades: { rod: 99, reel: 0 }, bag: [{ id: 'nope' }], codex: { nope: { n: 5 } } }, 40);
  check(bad.gold === 0 && bad.upgrades.rod === 5 && bad.upgrades.reel === 1, '비정상 값 보정');
  check(bad.bag.length === 0 && Object.keys(bad.codex).length === 0, '알 수 없는 항목 제거');
  const throwing = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
  check(loadSave(throwing, 0).gold === TUNING.START_GOLD, '저장소 오류 시 기본값');
  check(writeSave(throwing, defaultSave()) === false, '저장 실패 감지');
}

/* ────────────────── 10. 파이팅 밸런스 ────────────────── */
{
  const save = defaultSave();
  const p1 = fightParams(FISH_BY_ID.pira, 0.5, save);
  const p2 = fightParams(FISH_BY_ID.leviathan, 0.9, save);
  check(p2.strength > p1.strength, '신화어가 더 강하다');
  const pump = { ...save, upgrades: { rod: 5, reel: 5, line: 5 } };
  const p3 = fightParams(FISH_BY_ID.leviathan, 0.9, pump);
  check(p3.limit > p1.limit, '좋은 줄은 한계 장력이 높다');
  check(p3.reelGain < p1.reelGain, '좋은 릴은 장력 상승이 완만하다');
  check(p3.speed > p1.speed, '좋은 릴은 감기 속도가 빠르다');
}
{
  // 좋은 장비로 여러 번 잡아도 밸런스가 유지되는지
  let wins = 0;
  let total = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const save = defaultSave();
    save.gold = 999999;
    for (let i = 0; i < 4; i++) { buyUpgrade(save, 'rod'); buyUpgrade(save, 'reel'); buyUpgrade(save, 'line'); }
    save.spot = 'deep';
    save.unlocked.push('deep');
    const s = new FishingSession({ save, rng: mulberry32(seed * 13 + 1), now: () => 0 });
    const r = botCatch(s, { margin: 0.04 });
    total += 1;
    if (r.ok) wins += 1;
  }
  check(wins >= total * 0.8, `숙련 조작 승률 80% 이상 (${wins}/${total})`);
}

/* ────────────────── 11. 기타 헬퍼 ────────────────── */
check(formatKg(0.042) === '0.042kg', 'formatKg 소형');
check(formatKg(12.345) === '12.3kg', 'formatKg 중형');
check(formatGold(1234) === '1,234', 'formatGold');
{
  const save = defaultSave();
  const goal = nextGoal(save);
  check(!!goal && goal.cost > 0, '다음 목표 제시');
  const cheapest = Math.min(...['rod', 'reel', 'line'].map((k) => upgradeInfo(save, k).next?.cost ?? Infinity));
  check(goal.cost <= cheapest, '가장 싼 목표 우선');
}

/* ────────────────── 12. 3D 모델 ────────────────── */
{
  const kinds = new Set();
  for (const f of FISH) {
    const g = buildFish(f);
    const box = new THREE.Box3().setFromObject(g);
    const size = new THREE.Vector3();
    box.getSize(size);
    check(g.children.length > 0, `${f.id}: 모델 생성`);
    check(Number.isFinite(size.x) && size.x > 0.1, `${f.id}: 크기 유효`);
    check(Number.isFinite(size.y) && size.y > 0.01, `${f.id}: 높이 유효`);
    check(typeof g.userData.update === 'function', `${f.id}: 애니메이션 함수`);
    g.userData.update(0.7);
    g.userData.update(2.4);
    kinds.add(f.model.kind);
  }
  check(kinds.size >= 6, `모델 종류 6가지 이상 (${[...kinds].join(',')})`);
  const props = [
    ['부두', buildPier()], ['배', buildBoat(false)], ['밤배', buildBoat(true, false)],
    ['호수', buildLakeScenery()], ['산호초', buildReefScenery()], ['밤바다', buildNightSeascape()],
    ['심연', buildAbyssScenery()], ['구름', buildClouds(false)], ['새', buildBirds(3)],
  ];
  for (const [name, g] of props) {
    const box = new THREE.Box3().setFromObject(g);
    const size = new THREE.Vector3();
    box.getSize(size);
    check(g.children.length > 0, `${name} 소품 생성`);
    check(Number.isFinite(size.x) && Number.isFinite(size.y) && Number.isFinite(size.z), `${name} 좌표 유효`);
  }
  const sky = buildSkyDome(SPOTS[0].theme);
  check(sky.isMesh && !!sky.material && !!sky.material.uniforms, '하늘 돔 셰이더');
  const stars = buildStars(120);
  check(stars.isPoints && stars.geometry.attributes.position.count === 120, '별 120개');
  const b = buildBirds(2);
  b.userData.update(1.5);
  check(true, '새 애니메이션');
  check(fishDisplayScale(9, FISH_BY_ID.clown) < fishDisplayScale(200, FISH_BY_ID.napoleon), '큰 물고기는 크게 보인다');
  check(fishDisplayScale(3000, FISH_BY_ID.dragonking) <= 9, '신화어 표시 크기 상한');
}

/* ────────────────── 결과 ────────────────── */
if (fails.length) {
  console.log(`\n❌ FAIL ${fails.length}건 / PASS ${pass}건`);
  for (const f of fails.slice(0, 60)) console.log(' -', f);
  process.exit(1);
} else {
  console.log(`✅ 모든 테스트 통과 — ${pass} checks`);
}
