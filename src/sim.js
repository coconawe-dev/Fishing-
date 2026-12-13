// 🎣 낚시 게임 — 순수 게임 로직 (THREE·DOM 비의존)
// 캐스팅 → 입질 → 챔질 → 파이팅 → 포획, 도감·가방·상점·세이브까지
// tests/smoke.mjs 가 이 모듈을 그대로 불러 수천 판을 검증한다.

import {
  TUNING, SAVE_KEY, VERSION, RARITY_ORDER, RARITIES,
  SPOTS, SPOT_BY_ID, SPOT_IDS, FISH, FISH_BY_ID,
  RODS, REELS, LINES, BAITS, BAIT_BY_ID,
  rodOf, reelOf, lineOf, baitOf, spotOf, fishOf, fishOfSpot,
  rarityWeights, catchValue, nextRod, nextReel, nextLine,
} from './config.js';

/* ────────────────────────────── 난수 ────────────────────────────── */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function randomSeed() {
  return (Math.random() * 0xffffffff) >>> 0;
}
const rangeOf = (rng, a, b) => a + (b - a) * rng();
const pick = (rng, arr) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

/* ────────────────────────────── 단계 ────────────────────────────── */
export const PHASE = {
  IDLE: 'idle',     // 던질 준비
  CHARGE: 'charge', // 파워 게이지 충전
  CAST: 'cast',     // 찌가 날아가는 중
  WAIT: 'wait',     // 입질 대기
  BITE: 'bite',     // 입질! 챔질 타이밍
  FIGHT: 'fight',   // 릴링
  LAND: 'land',     // 포획 완료
  LOST: 'lost',     // 놓침(줄 끊김·바늘 빠짐·시간 초과)
};

/* ────────────────────────────── 세이브 ────────────────────────────── */
export function defaultSave() {
  return {
    version: VERSION,
    gold: TUNING.START_GOLD,
    spot: 'lake',
    unlocked: ['lake'],
    upgrades: { rod: 1, reel: 1, line: 1 },
    baits: { shrimp: 3, lure: 0, glow: 0 },
    bait: 'worm',
    codex: {},
    bag: [],
    stats: { casts: 0, catches: 0, lost: 0, sold: 0, goldEarned: 0, bestValue: 0, biggestCm: 0, playTime: 0 },
    settings: { sound: true, quality: 'auto', shake: true },
    startedAt: 0,
    lastSeenAt: 0,
  };
}

const num = (v, d, min = -Infinity, max = Infinity) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.max(min, Math.min(max, n));
};

// 어떤 형태의 저장값이든 안전한 세이브로 만든다.
export function normalizeSave(raw, now = 0) {
  const base = defaultSave();
  if (!raw || typeof raw !== 'object') { base.startedAt = now; base.lastSeenAt = now; return base; }
  const s = base;
  s.gold = Math.floor(num(raw.gold, base.gold, 0, 9e12));
  s.unlocked = Array.isArray(raw.unlocked)
    ? [...new Set(['lake', ...raw.unlocked.filter((id) => SPOT_BY_ID[id])])]
    : ['lake'];
  s.spot = s.unlocked.includes(raw.spot) ? raw.spot : 'lake';
  const up = raw.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {};
  s.upgrades.rod = Math.round(num(up.rod, 1, 1, RODS.length));
  s.upgrades.reel = Math.round(num(up.reel, 1, 1, REELS.length));
  s.upgrades.line = Math.round(num(up.line, 1, 1, LINES.length));
  const bt = raw.baits && typeof raw.baits === 'object' ? raw.baits : {};
  s.baits = {
    shrimp: Math.floor(num(bt.shrimp, 0, 0, 9999)),
    lure: Math.floor(num(bt.lure, 0, 0, 9999)),
    glow: Math.floor(num(bt.glow, 0, 0, 9999)),
  };
  s.bait = BAIT_BY_ID[raw.bait] ? raw.bait : 'worm';
  // 도감
  s.codex = {};
  if (raw.codex && typeof raw.codex === 'object') {
    for (const [id, e] of Object.entries(raw.codex)) {
      const def = FISH_BY_ID[id];
      if (!def || !e || typeof e !== 'object') continue;
      s.codex[id] = {
        n: Math.floor(num(e.n, 0, 0, 1e9)),
        maxCm: num(e.maxCm, 0, 0, def.maxCm * 2),
        maxKg: num(e.maxKg, 0, 0, def.maxKg * 3),
        firstAt: Math.floor(num(e.firstAt, 0, 0)),
        lastAt: Math.floor(num(e.lastAt, 0, 0)),
      };
    }
  }
  // 가방
  s.bag = [];
  if (Array.isArray(raw.bag)) {
    for (const it of raw.bag.slice(0, TUNING.BAG_SIZE)) {
      const def = it && FISH_BY_ID[it.id];
      if (!def) continue;
      s.bag.push({
        id: def.id,
        cm: num(it.cm, def.minCm, 0.1, def.maxCm * 2),
        kg: num(it.kg, def.minKg, 0.001, def.maxKg * 3),
        value: Math.floor(num(it.value, def.price, 1, 9e9)),
        rarity: def.rarity,
        at: Math.floor(num(it.at, 0, 0)),
      });
    }
  }
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  for (const k of Object.keys(s.stats)) s.stats[k] = num(st[k], 0, 0, 9e12);
  const se = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  s.settings = {
    sound: se.sound !== false,
    quality: ['auto', 'high', 'low'].includes(se.quality) ? se.quality : 'auto',
    shake: se.shake !== false,
  };
  s.startedAt = Math.floor(num(raw.startedAt, now, 0));
  s.lastSeenAt = Math.floor(num(raw.lastSeenAt, now, 0));
  if (!s.startedAt) s.startedAt = s.lastSeenAt || now;
  return s;
}

export function loadSave(storage, now = 0) {
  if (!storage) return defaultSave();
  try {
    const txt = storage.getItem(SAVE_KEY);
    if (!txt) { const s = defaultSave(); s.startedAt = now; s.lastSeenAt = now; return s; }
    return normalizeSave(JSON.parse(txt), now);
  } catch (e) {
    return normalizeSave(null, now);
  }
}

export function writeSave(storage, save) {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch (e) {
    return false;
  }
}

export function clearSave(storage) {
  try { storage.removeItem(SAVE_KEY); return true; } catch (e) { return false; }
}

/* ────────────────────────────── 물고기 뽑기 ────────────────────────────── */
// distanceT: 0(가까움)~1(멀리) — 멀리 던질수록 큰 물고기가 걸린다
export function rollFish({ spotId, rodLevel = 1, baitId = 'worm', rng = Math.random, distanceT = 0.5 }) {
  const spot = spotOf(spotId);
  const pool = spot.fish.map(fishOf).filter(Boolean);
  const weights = rarityWeights(spot.id, { rodLevel, baitId });
  // 이 낚시터에 실제로 있는 등급만 후보
  const avail = RARITY_ORDER.filter((r) => pool.some((f) => f.rarity === r));
  const total = avail.reduce((a, r) => a + Math.max(0, weights[r] || 0), 0) || 1;
  let roll = rng() * total;
  let rarity = avail[0];
  for (const r of avail) {
    roll -= Math.max(0, weights[r] || 0);
    if (roll <= 0) { rarity = r; break; }
  }
  const cands = pool.filter((f) => f.rarity === rarity);
  const def = pick(rng, cands);
  const rod = rodOf(rodLevel);
  const bait = baitOf(baitId);
  const bias = 1 + rod.big * 2.1 + bait.big * 1.5 + Math.max(0, Math.min(1, distanceT)) * 0.35;
  const sizeT = Math.min(1, Math.pow(rng(), 1 / bias));
  const cm = Math.round((def.minCm + (def.maxCm - def.minCm) * Math.pow(sizeT, 1.35)) * 10) / 10;
  const kg = Math.round((def.minKg + (def.maxKg - def.minKg) * Math.pow(sizeT, 1.6)) * 1000) / 1000;
  return { def, rarity, sizeT, cm, kg, value: catchValue(def, sizeT) };
}

/* ────────────────────────────── 포획·도감 ────────────────────────────── */
// 물고기를 가방에 넣는다. 가방이 가득 차면 자동으로 판매한다.
export function addCatch(save, item, now = 0) {
  const def = fishOf(item.id);
  if (!def) return { ok: false };
  const prev = save.codex[def.id];
  const record = !!prev && (item.cm > prev.maxCm || item.kg > prev.maxKg);
  const entry = prev || { n: 0, maxCm: 0, maxKg: 0, firstAt: now, lastAt: 0 };
  entry.n += 1;
  entry.maxCm = Math.max(entry.maxCm, item.cm);
  entry.maxKg = Math.max(entry.maxKg, item.kg);
  entry.lastAt = now;
  if (!entry.firstAt) entry.firstAt = now;
  save.codex[def.id] = entry;

  save.stats.catches += 1;
  save.stats.biggestCm = Math.max(save.stats.biggestCm, item.cm);
  save.stats.bestValue = Math.max(save.stats.bestValue, item.value);

  const caught = {
    id: def.id, cm: item.cm, kg: item.kg, value: item.value, rarity: def.rarity, at: now,
  };
  let autoSold = 0;
  if (save.bag.length >= TUNING.BAG_SIZE) {
    autoSold = caught.value;
    save.gold += autoSold;
    save.stats.sold += 1;
    save.stats.goldEarned += autoSold;
  } else {
    save.bag.push(caught);
  }
  return { ok: true, record, autoSold, bagFull: save.bag.length >= TUNING.BAG_SIZE, entry, caught };
}

export function bagValue(save) {
  return save.bag.reduce((a, it) => a + it.value, 0);
}

export function sellFromBag(save, index) {
  if (index < 0 || index >= save.bag.length) return null;
  const [item] = save.bag.splice(index, 1);
  save.gold += item.value;
  save.stats.sold += 1;
  save.stats.goldEarned += item.value;
  return item;
}

export function sellAll(save) {
  const total = bagValue(save);
  const n = save.bag.length;
  if (!n) return { total: 0, n: 0 };
  save.bag = [];
  save.gold += total;
  save.stats.sold += n;
  save.stats.goldEarned += total;
  return { total, n };
}

/* ────────────────────────────── 상점 ────────────────────────────── */
const UPGRADE_LISTS = { rod: RODS, reel: REELS, line: LINES };
const UPGRADE_NAMES = { rod: '낚싯대', reel: '릴', line: '낚싯줄' };

export function upgradeInfo(save, kind) {
  const list = UPGRADE_LISTS[kind];
  if (!list) return null;
  const lv = save.upgrades[kind] || 1;
  const next = kind === 'rod' ? nextRod(lv) : kind === 'reel' ? nextReel(lv) : nextLine(lv);
  return { kind, label: UPGRADE_NAMES[kind], current: list[lv - 1], next, max: !next };
}

export function buyUpgrade(save, kind) {
  const info = upgradeInfo(save, kind);
  if (!info) return { ok: false, reason: 'invalid' };
  if (!info.next) return { ok: false, reason: 'max' };
  if (save.gold < info.next.cost) return { ok: false, reason: 'gold', need: info.next.cost - save.gold };
  save.gold -= info.next.cost;
  save.upgrades[kind] = info.next.lv;
  return { ok: true, item: info.next, spent: info.next.cost };
}

export function buyBait(save, baitId, qty = 1) {
  const bait = BAIT_BY_ID[baitId];
  if (!bait) return { ok: false, reason: 'invalid' };
  if (bait.free) return { ok: true, free: true, spent: 0 };
  const count = Math.max(1, Math.min(99, qty | 0));
  const cost = bait.cost * count;
  if (save.gold < cost) return { ok: false, reason: 'gold', need: cost - save.gold };
  save.gold -= cost;
  save.baits[baitId] = (save.baits[baitId] || 0) + count;
  return { ok: true, spent: cost, count: save.baits[baitId] };
}

export function baitCount(save, baitId) {
  const bait = BAIT_BY_ID[baitId];
  if (!bait) return 0;
  if (bait.free) return Infinity;
  return save.baits[baitId] || 0;
}

export function selectBait(save, baitId) {
  if (!BAIT_BY_ID[baitId]) return false;
  if (baitCount(save, baitId) <= 0) return false;
  save.bait = baitId;
  return true;
}

function consumeBait(save) {
  const bait = BAIT_BY_ID[save.bait] || BAITS[0];
  if (bait.free) return { id: bait.id, fallback: false };
  if ((save.baits[bait.id] || 0) > 0) {
    save.baits[bait.id] -= 1;
    return { id: bait.id, fallback: false };
  }
  save.bait = 'worm';
  return { id: 'worm', fallback: true };
}

export function unlockSpot(save, spotId) {
  const spot = SPOT_BY_ID[spotId];
  if (!spot) return { ok: false, reason: 'invalid' };
  if (save.unlocked.includes(spotId)) return { ok: true, owned: true };
  if (save.gold < spot.unlockCost) return { ok: false, reason: 'gold', need: spot.unlockCost - save.gold };
  save.gold -= spot.unlockCost;
  save.unlocked.push(spotId);
  return { ok: true, spent: spot.unlockCost };
}

export function travelTo(save, spotId) {
  if (!SPOT_BY_ID[spotId]) return false;
  if (!save.unlocked.includes(spotId)) return false;
  save.spot = spotId;
  return true;
}

export function canUseSpot(save, spotId) {
  return !!SPOT_BY_ID[spotId] && save.unlocked.includes(spotId);
}

/* ────────────────────────────── 파이팅 밸런스 ────────────────────────────── */
export function fightParams(def, sizeT, save) {
  const rar = RARITIES[def.rarity] || RARITIES.common;
  const rod = rodOf(save.upgrades.rod);
  const line = lineOf(save.upgrades.line);
  const reel = reelOf(save.upgrades.reel);
  const strength = Math.max(0.2, (def.strength || 0.4) + sizeT * 0.18 + rar.idx * 0.02);
  return {
    strength,
    stamina: 1,
    limit: Math.min(0.995, line.limit + rod.maxTension),
    reelGain: TUNING.REEL_GAIN * (1 - reel.control),
    speed: reel.speed,
    lineName: line.name,
  };
}

/* ────────────────────────────── 낚시 세션 ────────────────────────────── */
export class FishingSession {
  /**
   * @param {object} opts
   * @param {object} opts.save 세이브 객체(직접 변형됨)
   * @param {string} [opts.spotId]
   * @param {() => number} [opts.rng]
   * @param {() => number} [opts.now] ms 시계
   */
  constructor({ save, spotId = null, rng = Math.random, now = () => Date.now(), tuning = TUNING } = {}) {
    this.save = save;
    this.spotId = spotId || save.spot;
    this.spot = spotOf(this.spotId);
    this.rng = rng;
    this.now = now;
    this.tuning = tuning;
    this.events = [];
    this.phase = PHASE.IDLE;
    this.reset();
    this.casts = 0;
  }

  get rod() { return rodOf(this.save.upgrades.rod); }
  get reel() { return reelOf(this.save.upgrades.reel); }
  get line() { return lineOf(this.save.upgrades.line); }

  reset() {
    this.power = 0;
    this.dir = 1;
    this.castT = 0;
    this.waitT = 0;
    this.biteT = 0;
    this.biteDelay = 0;
    this.nibbleIn = 0;
    this.nibbleAt = 0;
    this.tension = 0;
    this.progress = 0;
    this.stamina = 1;
    this.reelOn = false;
    this.fightT = 0;
    this.slackT = 0;
    this.snapT = 0;
    this.distance = 0;
    this.distanceT = 0.5;
    this.fish = null;
    this.result = null;
    this.baitId = 'worm';
    this.baitFallback = false;
    this.castSeen = false;
  }

  emit(type, data = {}) {
    const ev = { type, ...data, t: this.now() };
    this.events.push(ev);
    return ev;
  }

  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }

  /* ── 캐스팅 ── */
  startCharge() {
    if (this.phase !== PHASE.IDLE) return false;
    this.phase = PHASE.CHARGE;
    this.power = 0;
    this.dir = 1;
    this.result = null;
    this.emit('chargeStart');
    return true;
  }

  cancelCharge() {
    if (this.phase !== PHASE.CHARGE) return false;
    this.phase = PHASE.IDLE;
    this.power = 0;
    this.emit('chargeCancel');
    return true;
  }

  releaseCast() {
    if (this.phase !== PHASE.CHARGE) return null;
    const power = Math.max(0.12, Math.min(1, this.power));
    const bait = consumeBait(this.save);
    this.baitId = bait.id;
    this.baitFallback = bait.fallback;
    this.power = power;
    this.distance = 8 + power * (17 + this.rod.power * 11);
    this.distanceT = Math.max(0, Math.min(1, (power - 0.15) / 0.85));
    this.castT = 0;
    this.phase = PHASE.CAST;
    this.save.stats.casts += 1;
    this.casts += 1;
    const ev = this.emit('cast', { power, distance: this.distance, baitId: this.baitId, fallback: bait.fallback });
    if (bait.fallback) this.emit('baitEmpty');
    return ev;
  }

  /* ── 챔질 ── */
  hook() {
    if (this.phase !== PHASE.BITE) return { ok: false, reason: this.phase === PHASE.FIGHT ? 'already' : 'early' };
    const def = this.pendingDef;
    const sizeT = this.pendingT;
    this.fish = { def, sizeT };
    const params = fightParams(def, sizeT, this.save);
    this.limit = params.limit;
    this.reelGain = params.reelGain;
    this.reelSpeed = params.speed;
    this.strength = params.strength;
    this.tension = 0.34;
    this.progress = 4;
    this.stamina = 1;
    this.reelOn = false;
    this.fightT = 0;
    this.slackT = 0;
    this.snapT = 0;
    this.surgeAmp = 0;
    this.surgeLeft = 0;
    this.surgeDur = 0;
    this.gapLeft = 0.5;
    this.phase = PHASE.FIGHT;
    this.emit('hook', { id: def.id, rarity: def.rarity });
    this.scheduleSurge();
    return { ok: true, fish: def };
  }

  /* ── 입질 대기 스케줄 ── */
  scheduleSurge() {
    // 다음 물고기 저항(달아나기) 예약
    const s = this.strength || 0.5;
    const durBase = 0.45 + 0.9 * this.rng();
    this.surgeDur = durBase * (0.8 + s * 0.7);
    this.surgeBase = Math.min(1.05, (0.55 + 0.45 * this.rng()) * (0.6 + s * 0.7));
    this.gapLeft = (0.55 + 1.35 * this.rng()) * (1.15 - s * 0.35);
    this.surgeLeft = 0;
  }

  // 대기/입질 중 낚싯대를 거둬들인다
  retrieve() {
    if (this.phase !== PHASE.WAIT && this.phase !== PHASE.BITE) return false;
    this.phase = PHASE.IDLE;
    this.reset();
    this.emit('retrieve');
    return true;
  }

  setReel(on) {
    const v = !!on;
    if (v === this.reelOn) return this.reelOn;
    this.reelOn = v;
    if (this.phase === PHASE.FIGHT) this.emit(v ? 'reelStart' : 'reelStop');
    return this.reelOn;
  }

  /* ── 메인 업데이트 ── */
  update(dt) {
    if (!(dt > 0)) return;
    // 고정 스텝으로 쪼개 계산 (프레임 드랍에도 동일한 결과)
    let left = Math.min(dt, 0.5);
    const step = 1 / 60;
    while (left > 1e-6) {
      const s = Math.min(step, left);
      this.tick(s);
      left -= s;
      if (this.phase === PHASE.IDLE || this.phase === PHASE.LAND || this.phase === PHASE.LOST) break;
    }
  }

  tick(dt) {
    const T = this.tuning;
    switch (this.phase) {
      case PHASE.CHARGE: {
        this.power += this.dir * T.POWER_RATE * dt;
        if (this.power >= 1) { this.power = 1; this.dir = -1; }
        else if (this.power <= 0) { this.power = 0; this.dir = 1; }
        break;
      }
      case PHASE.CAST: {
        this.castT += dt;
        if (this.castT >= T.CAST_TIME) {
          this.castT = T.CAST_TIME;
          this.phase = PHASE.WAIT;
          this.waitT = 0;
          const bait = baitOf(this.baitId);
          const base = this.spot.wait * (1 - bait.wait) * (1 - this.rod.power * 0.12);
          this.biteDelay = Math.max(T.WAIT_MIN, Math.min(T.WAIT_MAX, base * (0.55 + this.rng() * 1.15)));
          this.nibbleIn = this.rng() < T.NIBBLE_CHANCE ? rangeOf(this.rng, T.NIBBLE_MIN, T.NIBBLE_MAX) : Infinity;
          this.emit('waitStart', { delay: this.biteDelay });
        }
        break;
      }
      case PHASE.WAIT: {
        this.waitT += dt;
        if (this.nibbleIn !== Infinity) {
          this.nibbleIn -= dt;
          if (this.nibbleIn <= 0 && this.waitT < this.biteDelay) {
            this.emit('nibble');
            this.nibbleIn = rangeOf(this.rng, T.NIBBLE_MIN, T.NIBBLE_MAX);
          }
        }
        if (this.waitT >= this.biteDelay) {
          const spot = this.spot;
          this.pending = rollFish({
            spotId: spot.id, rodLevel: this.save.upgrades.rod, baitId: this.baitId,
            rng: this.rng, distanceT: this.distanceT,
          });
          this.pendingDef = this.pending.def;
          this.pendingT = this.pending.sizeT;
          const bigFish = (RARITIES[this.pending.rarity] || RARITIES.common).idx >= 2;
          this.hookWindow = bigFish ? T.HOOK_WINDOW_BIG : T.HOOK_WINDOW;
          this.biteT = 0;
          this.phase = PHASE.BITE;
          this.emit('bite', { window: this.hookWindow });
        }
        break;
      }
      case PHASE.BITE: {
        this.biteT += dt;
        if (this.biteT > this.hookWindow) {
          this.fail('escape', '아쉽다! 물고기가 미끼만 먹고 달아났어요');
        }
        break;
      }
      case PHASE.FIGHT: {
        this.tickFight(dt);
        break;
      }
      default: break;
    }
  }

  tickFight(dt) {
    const T = this.tuning;
    this.fightT += dt;
    // 물고기 저항 파형
    if (this.surgeLeft > 0) {
      this.surgeLeft -= dt;
      const p = 1 - Math.max(0, this.surgeLeft) / this.surgeDur;
      this.surgeAmp = Math.sin(Math.PI * Math.max(0, Math.min(1, p))) * this.surgeBase * (0.55 + 0.45 * this.stamina);
    } else {
      this.surgeAmp = 0;
      this.gapLeft -= dt;
      if (this.gapLeft <= 0) {
        this.scheduleSurge();
        this.surgeLeft = this.surgeDur;
        this.emit('surge', { strength: this.surgeBase });
      }
    }

    const reeling = this.reelOn;
    const gain = (reeling ? this.reelGain : 0) + T.SURGE_TENSION * this.surgeAmp * (0.75 + 0.35 * (this.fish ? this.fish.sizeT : 0.5));
    const drain = reeling ? 0 : T.RELEASE_DRAIN;
    this.tension += (gain - drain) * dt;
    this.tension = Math.max(0, Math.min(1.08, this.tension));

    // 진행도
    const zone = this.tension > 0.72 ? 0.82 : 1;
    const heavy = 1.22 - Math.min(1.15, this.strength || 0.5) * 0.5;
    const speed = T.PROGRESS_RATE * this.reelSpeed * heavy * (0.3 + 0.7 * (1 - this.surgeAmp)) * zone;
    this.progress += (reeling ? speed : -T.PROGRESS_BACK) * dt;
    this.progress = Math.max(0, Math.min(120, this.progress));

    // 물고기 체력
    this.stamina = Math.max(0, this.stamina - T.STAMINA_RATE * dt * (reeling ? 1 : 0.25) * (1 - this.surgeAmp * 0.5));

    // 줄 끊김
    if (this.tension >= 0.999) { this.fail('snap', '줄이 끊어졌어요! 장력을 낮춰 감아 주세요'); return; }
    if (this.tension >= this.limit) {
      this.snapT += dt;
      if (this.snapT >= T.TENSION_SNAP_TIME) { this.fail('snap', '줄이 끊어졌어요! 빨간 구간에서는 놓아 주세요'); return; }
    } else {
      this.snapT = Math.max(0, this.snapT - dt * 1.6);
    }

    // 줄 처짐(바늘 빠짐)
    if (this.tension < T.SLACK_TENSION) {
      this.slackT += dt;
      if (this.slackT >= T.SLACK_LIMIT) { this.fail('slack', '줄이 너무 처져서 바늘이 빠졌어요'); return; }
    } else {
      this.slackT = Math.max(0, this.slackT - dt * 2);
    }

    if (this.progress >= 100) { this.land(); return; }
    if (this.fightT >= T.FIGHT_TIMEOUT) { this.fail('timeout', '물고기가 힘을 다 써 버렸어요… 도망갔습니다'); }
  }

  land() {
    const { def, sizeT } = this.fish;
    const size = this.pending;
    const item = { id: def.id, cm: size.cm, kg: size.kg, value: size.value };
    const res = addCatch(this.save, item, this.now());
    this.result = {
      phase: 'land', id: def.id, name: def.name, rarity: def.rarity,
      cm: size.cm, kg: size.kg, value: size.value, record: res.record,
      autoSold: res.autoSold || 0, sizeT,
    };
    this.phase = PHASE.LAND;
    this.reelOn = false;
    this.emit('land', this.result);
    if (res.autoSold) this.emit('autoSold', { value: res.autoSold });
  }

  fail(reason, message) {
    this.phase = PHASE.LOST;
    this.reelOn = false;
    this.save.stats.lost += 1;
    this.result = { phase: 'lost', reason, message };
    this.emit('lost', this.result);
  }

  // 결과 화면을 닫고 다시 던질 수 있게
  resetToIdle() {
    if (this.phase !== PHASE.LAND && this.phase !== PHASE.LOST) return false;
    this.phase = PHASE.IDLE;
    this.reset();
    this.emit('ready');
    return true;
  }

  snapshot() {
    return {
      phase: this.phase,
      power: this.power,
      distance: this.distance,
      tension: this.tension,
      limit: this.limit || this.line.limit,
      progress: Math.min(100, Math.max(0, this.progress)),
      stamina: this.stamina,
      reelOn: this.reelOn,
      biteT: this.biteT,
      hookWindow: this.hookWindow || this.tuning.HOOK_WINDOW,
      fish: this.fish && this.fish.def ? { id: this.fish.def.id, rarity: this.fish.def.rarity } : null,
      result: this.result,
    };
  }
}

/* ────────────────────────────── 편의 함수 ────────────────────────────── */
export function formatKg(kg) {
  if (kg >= 1000) return `${(kg / 1000).toFixed(2)}톤`;
  if (kg >= 100) return `${kg.toFixed(0)}kg`;
  if (kg >= 10) return `${kg.toFixed(1)}kg`;
  if (kg >= 1) return `${kg.toFixed(2)}kg`;
  return `${kg.toFixed(3)}kg`;
}
export function formatCm(cm) {
  return `${cm.toFixed(cm < 100 ? 1 : 0)}cm`;
}
export function formatGold(g) {
  return Math.floor(g).toLocaleString('ko-KR');
}

// 도감 완성도
export function codexProgress(save) {
  const total = FISH.length;
  const got = FISH.filter((f) => save.codex[f.id] && save.codex[f.id].n > 0).length;
  return { got, total, pct: Math.round((got / total) * 100) };
}

// 다음 목표(가장 싼 업그레이드/해금) 힌트
export function nextGoal(save) {
  const cands = [];
  for (const kind of ['rod', 'reel', 'line']) {
    const info = upgradeInfo(save, kind);
    if (info && info.next) cands.push({ type: 'upgrade', kind, label: `${UPGRADE_NAMES[kind]} ${info.next.name}`, cost: info.next.cost });
  }
  for (const s of SPOTS) {
    if (!save.unlocked.includes(s.id)) cands.push({ type: 'spot', id: s.id, label: `${s.name} 해금`, cost: s.unlockCost });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => a.cost - b.cost);
  return cands[0];
}

export { TUNING, SPOTS, FISH, RODS, REELS, LINES, BAITS, RARITIES, SPOT_IDS };
