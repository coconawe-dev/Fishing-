// 🏝️ 낚시의 섬 — 순수 게임 로직 (THREE·DOM 비의존)
// 오픈월드 저장·부품 상성·미끼·아쿠아리움·상점·낚시 세션까지.
// tests/smoke.mjs 가 이 모듈을 그대로 불러 검증한다.

import {
  TUNING, SAVE_KEY, VERSION, RARITY_ORDER, RARITIES, AQUARIUM, MAX_AQUARIUM_LEVEL,
  aquariumLevelDef, aquariumCap,
  BIOMES, BIOME_BY_ID, BIOME_IDS, FISH, FISH_BY_ID, SPECIES,
  PARTS, PART_BY_ID, PART_SLOTS, DEFAULT_PARTS, partsOfSlot,
  BAITS, BAIT_BY_ID, FEEDS, FEED_BY_ID,
  BOATS, BOAT_BY_ID, CARS, CAR_BY_ID,
  FOSSILS, FOSSIL_BY_ID, FOSSIL_CHANCE, FOSSIL_CHANCE_BY_BIOME, SPECIAL_CHANCE,
  PREHISTORIC, PREHISTORIC_BY_ID, PREHISTORIC_TANK,
  fishOf, fishOfBiome, baitOf, partOf, biomeOf, equippedParts,
  affinityScore, affinityEffects, partAffinity, rodCapacity, canHandle,
  rarityWeights, catchValue, fightDifficulty, formatGold, POI_BY_ID, POIS, SPAWN,
  SHOP_BY_ID, speciesOf, fossilOf, prehistoricOf,
  PORTAL_PARTS, PORTAL_PART_BY_ID, PORTAL_NEED, PORTAL_DROP, REALM2, REALM2_POIS, REALM3, REALM3_POIS,
  PORTAL4_PARTS, PORTAL4_PART_BY_ID, PORTAL4_NEED, PORTAL4_DROP, REALM4, REALM4_POIS,
  DINOSAURS, DINOSAUR_BY_ID, dinosaurOf, TRAPS, TRAP_BY_ID, trapOf, DINO_FARM, isFlyerDino,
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
export function randomSeed() { return (Math.random() * 0xffffffff) >>> 0; }
const rangeOf = (rng, a, b) => a + (b - a) * rng();
const pick = (rng, arr) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

/* ────────────────────────────── 단계 ────────────────────────────── */
export const PHASE = {
  IDLE: 'idle',
  CHARGE: 'charge',
  CAST: 'cast',
  WAIT: 'wait',
  BITE: 'bite',
  FIGHT: 'fight',
  LAND: 'land',
  LOST: 'lost',
};

/* ────────────────────────────── 세이브 ────────────────────────────── */
export function defaultSave() {
  return {
    version: VERSION,
    gold: TUNING.START_GOLD,
    nick: '지우',
    pos: { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw },
    parts: [...Object.values(DEFAULT_PARTS)],
    equipped: { ...DEFAULT_PARTS },
    baits: { shrimp: 3, lure: 0, glow: 0, flesh: 0, golden: 0, meat: 0, dino_lure: 0 },
    bait: 'worm',
    feeds: { normal: 2, special: 0 },
    boats: [],
    car: 'pickup',
    codex: {},
    bag: [],
    aquarium: { fish: [], level: 1, fullness: 55, lastAt: 0, pendingGold: 0, fed: 0 },
    fossils: {},              // { megalodon: 3, ... }
    revived: {},              // { megalodon: true } — 화석 10개로 부활시킨 동물
    prehistoric: [],          // 구매한 선사시대 동물 [{ id, at }]
    prehistoricTank: { fish: [], fullness: 60, lastAt: 0, pendingGold: 0, fed: 0 },
    // 선사시대 공룡 농장 (3세계 울타리 방목장) — 덫으로 잡은 공룡을 넣고 먹이를 준다
    dinoFarm: { dinos: [], fullness: 60, lastAt: 0, fed: 0, feedUntil: 0 },
    visited: ['village'],
    realm: 'island',          // 현재 세계: island | realm2 | realm3(선사시대) | realm4(새 3세계 · 천공의 성운)
    realm3Seen: false,        // 선사시대 세계에 한 번이라도 들어갔는지
    realm4Seen: false,        // 새 3세계(천공의 성운)에 한 번이라도 들어갔는지
    // 2세계 포탈 — 부품 3종을 모으면 열린다
    portal: { parts: Object.fromEntries(PORTAL_PARTS.map((p) => [p.id, 0])), unlocked: false, dry: 0, openedAt: 0 },
    // 3세계 포탈 — 별빛 부품 10종을 아주 귀하게 모으면 열린다
    portal4: { parts: Object.fromEntries(PORTAL4_PARTS.map((p) => [p.id, 0])), unlocked: false, dry: 0, openedAt: 0 },
    // 공룡 덫 (개수) 및 장착 중인 덫
    traps: Object.fromEntries(TRAPS.map((t) => [t.id, 0])),
    equipTrap: null,
    stats: { casts: 0, catches: 0, lost: 0, sold: 0, goldEarned: 0, bestValue: 0, biggestCm: 0, playTime: 0, distance: 0 },
    settings: { sound: true, quality: 'high' },
    startedAt: 0,
    lastSeenAt: 0,
  };
}

const num = (v, d, min = -Infinity, max = Infinity) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.max(min, Math.min(max, n));
};

export function normalizeSave(raw, now = 0) {
  const s = defaultSave();
  if (!raw || typeof raw !== 'object') { s.startedAt = now; s.lastSeenAt = now; s.aquarium.lastAt = now; return s; }
  s.gold = Math.floor(num(raw.gold, s.gold, 0, 9e12));
  s.nick = typeof raw.nick === 'string' && raw.nick.trim() ? raw.nick.trim().slice(0, 10) : '지우';

  // 위치
  const p = raw.pos && typeof raw.pos === 'object' ? raw.pos : {};
  s.pos = {
    x: num(p.x, SPAWN.x, -2000, 2000),
    z: num(p.z, SPAWN.z, -2000, 2000),
    yaw: num(p.yaw, SPAWN.yaw, -Math.PI * 4, Math.PI * 4),
  };

  // 부품 (예전 세이브 호환: 화석 전용 로드가 rod11 1종으로 정리되며 rod12 → rod11로 옮긴다)
  // 새 로드는 rod13부터 시작하므로 새 rod12와 충돌하지 않는다.
  const PART_ALIAS = { rod12: 'rod11' };
  const aliasPart = (id) => PART_ALIAS[id] || id;
  const owned = Array.isArray(raw.parts) ? raw.parts.map(aliasPart).filter((id) => PART_BY_ID[id]) : [];
  for (const id of Object.values(DEFAULT_PARTS)) if (!owned.includes(id)) owned.push(id);
  s.parts = [...new Set(owned)];
  const eq = raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {};
  for (const slot of PART_SLOTS) {
    const id = slot.id === 'rod' ? aliasPart(eq[slot.id]) : eq[slot.id];
    s.equipped[slot.id] = (PART_BY_ID[id] && PART_BY_ID[id].slot === slot.id && s.parts.includes(id))
      ? id : DEFAULT_PARTS[slot.id];
  }

  // 미끼
  const bt = raw.baits && typeof raw.baits === 'object' ? raw.baits : {};
  s.baits = {};
  for (const b of BAITS) if (!b.free) s.baits[b.id] = Math.floor(num(bt[b.id], 0, 0, 99999));
  s.bait = BAIT_BY_ID[raw.bait] ? raw.bait : 'worm';

  // 사료
  const fd = raw.feeds && typeof raw.feeds === 'object' ? raw.feeds : {};
  s.feeds = {};
  for (const f of FEEDS) s.feeds[f.id] = Math.floor(num(fd[f.id], 0, 0, 9999));

  // 보트·차
  s.boats = Array.isArray(raw.boats) ? [...new Set(raw.boats.filter((id) => BOAT_BY_ID[id]))] : [];
  s.car = CAR_BY_ID[raw.car] ? raw.car : 'pickup';

  // 도감
  s.codex = {};
  if (raw.codex && typeof raw.codex === 'object') {
    for (const [id, e] of Object.entries(raw.codex)) {
      const def = FISH_BY_ID[id] || DINOSAUR_BY_ID[id] || prehistoricOf(id);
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
      const def = it && (FISH_BY_ID[it.id] || DINOSAUR_BY_ID[it.id]);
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

  // 아쿠아리움
  const aq = raw.aquarium && typeof raw.aquarium === 'object' ? raw.aquarium : {};
  s.aquarium.level = Math.floor(num(aq.level, 1, 1, MAX_AQUARIUM_LEVEL));
  s.aquarium.fish = [];
  if (Array.isArray(aq.fish)) {
    for (const it of aq.fish.slice(0, aquariumCap(s.aquarium.level))) {
      const def = it && FISH_BY_ID[it.id];
      if (!def) continue;
      s.aquarium.fish.push({
        id: def.id,
        cm: num(it.cm, def.minCm, 0.1, def.maxCm * 2),
        kg: num(it.kg, def.minKg, 0.001, def.maxKg * 3),
        at: Math.floor(num(it.at, 0, 0)),
      });
    }
  }
  s.aquarium.fullness = num(aq.fullness, 55, 0, 100);
  s.aquarium.lastAt = Math.floor(num(aq.lastAt, now, 0)) || now;
  s.aquarium.pendingGold = num(aq.pendingGold, 0, 0, 9e9);
  s.aquarium.fed = Math.floor(num(aq.fed, 0, 0, 1e9));

  // 화석 · 부활 · 선사시대 동물
  s.fossils = {};
  if (raw.fossils && typeof raw.fossils === 'object') {
    for (const f of FOSSILS) {
      const n = Math.floor(num(raw.fossils[f.id], 0, 0, 9999));
      if (n > 0) s.fossils[f.id] = n;
    }
  }
  s.revived = {};
  if (raw.revived && typeof raw.revived === 'object') {
    for (const f of FOSSILS) if (raw.revived[f.id]) s.revived[f.id] = true;
  }
  s.prehistoric = [];
  if (Array.isArray(raw.prehistoric)) {
    for (const it of raw.prehistoric.slice(0, 40)) {
      const id = it && (typeof it === 'string' ? it : it.id);
      const def = prehistoricOf(id);
      if (!def || !s.revived[def.fossilId]) continue;
      s.prehistoric.push({ id: def.id, at: Math.floor(num(it && it.at, 0, 0)) });
    }
  }
  const pt = raw.prehistoricTank && typeof raw.prehistoricTank === 'object' ? raw.prehistoricTank : {};
  s.prehistoricTank = { fish: [], fullness: num(pt.fullness, 60, 0, 100), lastAt: Math.floor(num(pt.lastAt, now, 0)) || now, pendingGold: num(pt.pendingGold, 0, 0, 9e9), fed: Math.floor(num(pt.fed, 0, 0, 1e9)) };
  // 선사시대 공룡 농장 (3세계) — 덫으로 잡은 공룡은 여기서 방목·사육
  const df = raw.dinoFarm && typeof raw.dinoFarm === 'object' ? raw.dinoFarm : {};
  s.dinoFarm = { dinos: [], fullness: num(df.fullness, 60, 0, 100), lastAt: Math.floor(num(df.lastAt, now, 0)) || now, fed: Math.floor(num(df.fed, 0, 0, 1e9)), feedUntil: 0 };
  const pushFarmDino = (it, def) => {
    if (s.dinoFarm.dinos.length >= DINO_FARM.capacity) return;
    s.dinoFarm.dinos.push({ id: def.id, cm: num(it.cm, def.maxCm * 0.6, 0.1, def.maxCm * 2), kg: num(it.kg, def.maxKg * 0.5, 0.001, def.maxKg * 3), at: Math.floor(num(it.at, 0, 0)) });
  };
  if (Array.isArray(df.dinos)) {
    for (const it of df.dinos) {
      const def = it && DINOSAUR_BY_ID[it.id];
      if (def) pushFarmDino(it, def);
    }
  }
  if (Array.isArray(pt.fish)) {
    for (const it of pt.fish) {
      const def = it && prehistoricOf(it.id);
      if (def) {
        if (s.prehistoricTank.fish.length < PREHISTORIC_TANK.capacity) s.prehistoricTank.fish.push({ id: def.id, cm: num(it.cm, def.maxCm * 0.7, 0.1, def.maxCm * 1.2), kg: num(it.kg, def.maxKg * 0.5, 0.001, def.maxKg * 1.5), at: Math.floor(num(it.at, 0, 0)) });
      } else if (it && DINOSAUR_BY_ID[it.id]) {
        // 예전 세이브 호환: 섬 수조에 들어 있던 공룡은 3세계 공룡 농장으로 옮긴다
        pushFarmDino(it, DINOSAUR_BY_ID[it.id]);
      }
    }
  }

  // 예전 세이브에 같은 동물이 보관함·수조에 중복으로 쌓인 경우를 정리한다
  {
    const inTank = new Set(s.prehistoricTank.fish.map((it) => it.id));
    const seenStore = new Set();
    s.prehistoric = s.prehistoric.filter((it) => {
      if (inTank.has(it.id) || seenStore.has(it.id)) return false;
      seenStore.add(it.id);
      return true;
    });
  }

  // 방문 지점
  s.visited = Array.isArray(raw.visited) ? [...new Set(raw.visited.filter((id) => POI_BY_ID[id]))] : ['village'];

  // 세계 · 포탈
  s.realm = raw.realm === 'realm2' ? 'realm2' : raw.realm === 'realm3' ? 'realm3' : raw.realm === 'realm4' ? 'realm4' : 'island';
  s.realm3Seen = !!raw.realm3Seen;
  s.realm4Seen = !!raw.realm4Seen;
  // (정리) 예전 2세계 전용 수조(핏물/용암)에 있던 물고기는 잃지 않고 가방으로 옮긴다
  const legacyTankFish = [];
  for (const key of ['realmTanks', 'bloodTank', 'lavaTank', 'magmaTank']) {
    const src = raw[key];
    if (!src || typeof src !== 'object') continue;
    if (Array.isArray(src.fish)) legacyTankFish.push(...src.fish);
    for (const tk of Object.values(src)) if (tk && Array.isArray(tk.fish)) legacyTankFish.push(...tk.fish);
  }
  for (const it of legacyTankFish) {
    const def = it && (FISH_BY_ID[it.id] || DINOSAUR_BY_ID[it.id]);
    if (!def) continue;
    s.bag.push({
      id: def.id,
      cm: num(it.cm, def.minCm, 0.1, def.maxCm * 2),
      kg: num(it.kg, def.minKg, 0.001, def.maxKg * 3),
      value: Math.floor(num(it.value, catchValue(def, Math.min(1, num(it.cm, def.minCm, 0.1, def.maxCm * 2) / def.maxCm)), 1, 9e9)),
      rarity: def.rarity,
      at: Math.floor(num(it.at, 0, 0)),
    });
  }
  // 덫
  const tr = raw.traps && typeof raw.traps === 'object' ? raw.traps : {};
  s.traps = {};
  for (const t of TRAPS) s.traps[t.id] = Math.floor(num(tr[t.id], 0, 0, 999));
  s.equipTrap = TRAP_BY_ID[raw.equipTrap] ? raw.equipTrap : null;
  const rp = raw.portal && typeof raw.portal === 'object' ? raw.portal : {};
  const rpParts = rp.parts && typeof rp.parts === 'object' ? rp.parts : {};
  s.portal = { parts: {}, unlocked: false, dry: Math.floor(num(rp.dry, 0, 0, 9999)), openedAt: Math.floor(num(rp.openedAt, 0, 0)) };
  for (const p of PORTAL_PARTS) s.portal.parts[p.id] = Math.floor(num(rpParts[p.id], 0, 0, 1));
  s.portal.unlocked = PORTAL_PARTS.every((p) => s.portal.parts[p.id] > 0);
  // 3세계 포탈 부품 10종 (예전 세이브에는 없으므로 0으로 채운다)
  const rq = raw.portal4 && typeof raw.portal4 === 'object' ? raw.portal4 : {};
  const rqParts = rq.parts && typeof rq.parts === 'object' ? rq.parts : {};
  s.portal4 = { parts: {}, unlocked: false, dry: Math.floor(num(rq.dry, 0, 0, 99999)), openedAt: Math.floor(num(rq.openedAt, 0, 0)) };
  for (const p of PORTAL4_PARTS) s.portal4.parts[p.id] = Math.floor(num(rqParts[p.id], 0, 0, 1));
  s.portal4.unlocked = PORTAL4_PARTS.every((p) => s.portal4.parts[p.id] > 0);
  // 새 3세계를 본 적 없으면 realm4 저장은 되돌린다 (선사시대 realm3은 그대로 둔다)
  if (s.realm === 'realm4' && !(s.realm4Seen && s.portal4.unlocked)) s.realm = 'island';

  // 통계
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  for (const k of Object.keys(s.stats)) s.stats[k] = num(st[k], 0, 0, 9e12);

  const se = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  // 화질: 고화질(기본) / 보통. 예전 저장값(auto·low)도 새 값으로 옮긴다.
  const rawQ = se.quality === 'medium' || se.quality === 'low' ? 'medium' : 'high';
  s.settings = {
    sound: se.sound !== false,
    quality: rawQ,
  };
  s.startedAt = Math.floor(num(raw.startedAt, now, 0));
  s.lastSeenAt = Math.floor(num(raw.lastSeenAt, now, 0));
  if (!s.startedAt) s.startedAt = s.lastSeenAt || now;
  if (!s.aquarium.lastAt) s.aquarium.lastAt = now;
  return s;
}

export function loadSave(storage, now = 0) {
  if (!storage) return defaultSave();
  try {
    const txt = storage.getItem(SAVE_KEY);
    if (!txt) { const s = defaultSave(); s.startedAt = now; s.lastSeenAt = now; s.aquarium.lastAt = now; return s; }
    return normalizeSave(JSON.parse(txt), now);
  } catch (e) {
    return normalizeSave(null, now);
  }
}

export function writeSave(storage, save) {
  if (!storage) return false;
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch (e) { return false; }
}

export function clearSave(storage) {
  try { storage.removeItem(SAVE_KEY); return true; } catch (e) { return false; }
}

/* ────────────────────────────── 물고기 뽑기 ────────────────────────────── */
export function rollFish({
  biome = 'lake', parts = null, baitId = 'worm', score = 0,
  rng = Math.random, distanceT = 0.5, luck = 0, sizeBoost = 1,
} = {}) {
  const b = biomeOf(biome);
  // 특별 조건(예: 악어=고기 미끼)이 있는 어종은 조건 미끼에서 확률이 크게 오르고,
  // 다른 미끼로도 낮은 확률로 올라온다.
  const all = fishOfBiome(b.id);
  const special = all.find((f) => f.requires && f.requires.bait);
  let forced = null;
  if (special) {
    const p = baitId === special.requires.bait ? SPECIAL_CHANCE.meat : SPECIAL_CHANCE.other;
    if (rng() < p) forced = special;
  }
  // 조건 어종은 일반 풀에서 빼고, 위의 전용 확률로만 등장하게 한다 (확률이 정확해진다)
  const pool = all.filter((f) => f !== special && (!f.requires || !f.requires.bait || f.requires.bait === baitId));
  const usePool = pool.length ? pool : all.filter((f) => f !== special);
  const partsObj = parts || equippedParts({ equipped: DEFAULT_PARTS });
  const weights = rarityWeights(b.id, { parts: partsObj, baitId, score });
  // 운영자 이벤트·피버 보너스 — 높은 등급일수록 가중치가 커진다
  if (luck > 0) {
    const lm = { common: 1, rare: 1 + 0.35 * luck, epic: 1 + 0.85 * luck, legendary: 1 + 1.7 * luck, mythic: 1 + 2.6 * luck };
    for (const r of Object.keys(weights)) weights[r] = Math.max(0, weights[r]) * (lm[r] || 1);
  }
  let def = null;
  let rarity = null;
  if (forced) {
    def = forced;
    rarity = forced.rarity;
  } else {
    const avail = RARITY_ORDER.filter((r) => usePool.some((f) => f.rarity === r));
    const total = avail.reduce((a, r) => a + Math.max(0, weights[r] || 0), 0) || 1;
    let roll = rng() * total;
    rarity = avail[0];
    for (const r of avail) {
      roll -= Math.max(0, weights[r] || 0);
      if (roll <= 0) { rarity = r; break; }
    }
    const cands = usePool.filter((f) => f.rarity === rarity);
    def = pick(rng, cands);
  }
  const rod = partsObj.rod || partOf('rod1');
  const bait = baitOf(baitId);
  const bias = (1 + rod.big * 2.1 + bait.big * 1.5 + Math.max(0, Math.min(1, distanceT)) * 0.35) * Math.max(1, sizeBoost || 1);
  const sizeT = Math.min(1, Math.pow(rng(), 1 / bias));
  const cm = Math.round((def.minCm + (def.maxCm - def.minCm) * Math.pow(sizeT, 1.35)) * 10) / 10;
  const kg = Math.round((def.minKg + (def.maxKg - def.minKg) * Math.pow(sizeT, 1.6)) * 1000) / 1000;
  return {
    def, rarity, sizeT, cm, kg, value: catchValue(def, sizeT),
    difficulty: fightDifficulty(baitId, rarity, sizeT, score),
  };
}

/* ────────────────────────────── 포획·도감 ────────────────────────────── */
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

  const caught = { id: def.id, cm: item.cm, kg: item.kg, value: item.value, rarity: def.rarity, at: now };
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

export function bagValue(save) { return save.bag.reduce((a, it) => a + it.value, 0); }

export function sellFromBag(save, index, mult = 1) {
  if (index < 0 || index >= save.bag.length) return null;
  const [item] = save.bag.splice(index, 1);
  const gain = Math.max(0, Math.round(item.value * (mult || 1)));
  item.paid = gain;
  save.gold += gain;
  save.stats.sold += 1;
  save.stats.goldEarned += gain;
  return item;
}

export function sellAll(save, mult = 1) {
  const n = save.bag.length;
  if (!n) return { total: 0, n: 0, base: 0 };
  const base = bagValue(save);
  const total = Math.max(0, Math.round(base * (mult || 1)));
  save.bag = [];
  save.gold += total;
  save.stats.sold += n;
  save.stats.goldEarned += total;
  return { total, n, base };
}

/* ────────────────────────────── 상점: 부품 ────────────────────────────── */
export function ownsPart(save, partId) { return Array.isArray(save.parts) && save.parts.includes(partId); }

export function buyPart(save, partId) {
  const part = partOf(partId);
  if (!part) return { ok: false, reason: 'invalid' };
  if (ownsPart(save, partId)) return { ok: false, reason: 'owned' };
  if (save.gold < part.cost) return { ok: false, reason: 'gold', need: part.cost - save.gold };
  save.gold -= part.cost;
  save.parts.push(partId);
  save.equipped[part.slot] = partId;
  return { ok: true, part, spent: part.cost, equipped: true };
}

export function equipPart(save, partId) {
  const part = partOf(partId);
  if (!part || !ownsPart(save, partId)) return { ok: false, reason: 'notOwned' };
  save.equipped[part.slot] = partId;
  return { ok: true, part };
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

export function consumeBait(save) {
  const bait = BAIT_BY_ID[save.bait] || BAITS[0];
  if (bait.free) return { id: bait.id, fallback: false };
  if ((save.baits[bait.id] || 0) > 0) {
    save.baits[bait.id] -= 1;
    return { id: bait.id, fallback: false };
  }
  save.bait = 'worm';
  return { id: 'worm', fallback: true };
}

/* ────────────────────────────── 상점: 사료·보트 ────────────────────────────── */
export function buyFeed(save, feedId, qty = 1) {
  const feed = FEED_BY_ID[feedId];
  if (!feed) return { ok: false, reason: 'invalid' };
  const count = Math.max(1, Math.min(99, qty | 0));
  const cost = feed.cost * count;
  if (save.gold < cost) return { ok: false, reason: 'gold', need: cost - save.gold };
  save.gold -= cost;
  save.feeds[feedId] = (save.feeds[feedId] || 0) + count;
  return { ok: true, spent: cost, count: save.feeds[feedId] };
}

export function ownsBoat(save, boatId) {
  if (boatId === 'rowboat') return true;          // 선착장의 삭은 나룻배는 누구나 쓸 수 있다
  return Array.isArray(save.boats) && save.boats.includes(boatId);
}

export function buyBoat(save, boatId) {
  const boat = BOAT_BY_ID[boatId];
  if (!boat) return { ok: false, reason: 'invalid' };
  if (ownsBoat(save, boatId)) return { ok: false, reason: 'owned' };
  if (save.gold < boat.cost) return { ok: false, reason: 'gold', need: boat.cost - save.gold };
  save.gold -= boat.cost;
  save.boats.push(boatId);
  return { ok: true, boat, spent: boat.cost };
}

/* ────────────────────────────── 아쿠아리움 ────────────────────────────── */
export function aquariumLevel(save) { return aquariumLevelDef(save.aquarium.level || 1).level; }
// 레벨에 따른 수용 한도
export function aquariumMaxSlots(save) { return aquariumCap(save.aquarium.level || 1); }
export function aquariumCapacity(save) { return aquariumMaxSlots(save) - save.aquarium.fish.length; }
// 다음 레벨 정보 (최고 레벨이면 null)
export function aquariumNextLevel(save) {
  const lv = Math.max(1, Math.min(MAX_AQUARIUM_LEVEL, save.aquarium.level || 1));
  if (lv >= MAX_AQUARIUM_LEVEL) return null;
  return AQUARIUM.levels[lv] || null;
}

export function upgradeAquarium(save) {
  const next = aquariumNextLevel(save);
  if (!next) return { ok: false, reason: 'max' };
  if (save.gold < next.cost) return { ok: false, reason: 'gold', need: next.cost - save.gold, next };
  save.gold -= next.cost;
  save.aquarium.level = next.level;
  save.stats.goldEarned = (save.stats.goldEarned || 0);
  return { ok: true, level: next.level, spent: next.cost, def: next };
}

export function aquariumValue(save) {
  return save.aquarium.fish.reduce((a, it) => {
    const def = FISH_BY_ID[it.id];
    return a + (def ? catchValue(def, Math.min(1, it.cm / def.maxCm)) : 0);
  }, 0);
}

// 분당 골드 (포만감 100 기준 · 레벨 수입 보너스 포함)
export function aquariumRate(save) {
  const def = aquariumLevelDef(save.aquarium.level || 1);
  const base = save.aquarium.fish.reduce((a, it) => {
    const f = FISH_BY_ID[it.id];
    if (!f) return a;
    return a + f.price * AQUARIUM.incomePerMinute;
  }, 0);
  return base * (save.aquarium.fullness / 100) * (def.income || 1);
}

export function addToAquarium(save, bagIndex, now = 0) {
  if (bagIndex < 0 || bagIndex >= save.bag.length) return { ok: false, reason: 'bag' };
  const it0 = save.bag[bagIndex];
  const def0 = it0 && fishOf(it0.id);
  if (!def0) return { ok: false, reason: 'bag' };
  if (def0.biome === 'dino') return { ok: false, reason: 'dino' };
  const cap = aquariumMaxSlots(save);
  if (save.aquarium.fish.length >= cap) return { ok: false, reason: 'full', cap, level: save.aquarium.level || 1 };
  const [it] = save.bag.splice(bagIndex, 1);
  save.aquarium.fish.push({ id: it.id, cm: it.cm, kg: it.kg, at: now });
  return { ok: true, item: it };
}

/* ── 공룡 덫 상점 ── */
export function trapCount(save, trapId) { return (save.traps && save.traps[trapId]) || 0; }
export function ownedTrapCount(save) { return TRAPS.reduce((a, t) => a + trapCount(save, t.id), 0); }
export function buyTrap(save, trapId, qty = 1) {
  const t = TRAP_BY_ID[trapId];
  if (!t) return { ok: false, reason: 'invalid' };
  const count = Math.max(1, Math.min(99, qty | 0));
  const cost = t.cost * count;
  if (save.gold < cost) return { ok: false, reason: 'gold', need: cost - save.gold };
  save.gold -= cost;
  if (!save.traps) save.traps = {};
  save.traps[t.id] = trapCount(save, t.id) + count;
  if (!save.equipTrap) save.equipTrap = t.id;
  return { ok: true, trap: t, count: save.traps[t.id], spent: cost };
}
export function equipTrap(save, trapId) {
  const t = TRAP_BY_ID[trapId];
  if (!t || trapCount(save, trapId) <= 0) return { ok: false, reason: 'none' };
  save.equipTrap = trapId;
  return { ok: true, trap: t };
}
export function consumeTrap(save, trapId) {
  if (trapCount(save, trapId) <= 0) return false;
  save.traps[trapId] -= 1;
  if (save.traps[trapId] <= 0 && save.equipTrap === trapId) {
    const nextOwned = TRAPS.find((t) => trapCount(save, t.id) > 0);
    save.equipTrap = nextOwned ? nextOwned.id : null;
  }
  return true;
}
// 현재 장착 중인 덫 중 가장 좋은 것(또는 지정 덫)의 정의
// 덫으로 공룡 포획 시도 — 덫 성능이 부족하면 부서지고, 충분하면 포획(상위 공룡은 확률 낮음)
export function resolveDinoTrap(save, dinoId, trapTier, rng = Math.random, now = 0) {
  const def = dinosaurOf(dinoId);
  if (!def) return { ok: false, reason: 'invalid' };
  const tier = Number(trapTier) || 0;
  if (tier < def.requiredTrap) return { ok: false, reason: 'weak', need: def.requiredTrap, name: def.name };
  // 고급 덫일수록 확률적이 아니라 확실히 잡힌다. 단, 티라노·스피노는 덫 등급이 딱 맞을 때(4)만 잡히고, 베이스 확률은 낮게 유지.
  const sizeT = Math.round(Math.min(1, Math.max(0, rng())) * 100) / 100;
  const cm = Math.round(def.minCm + (def.maxCm - def.minCm) * sizeT);
  const kg = Math.round((def.minKg + (def.maxKg - def.minKg) * Math.pow(sizeT, 1.3)) * 10) / 10;
  const value = catchValue(def, sizeT);
  const res = addCatch(save, { id: def.id, cm, kg, value }, now);
  if (!res.ok) return { ok: false, reason: 'bag' };
  return { ok: true, dino: def, caught: res.caught, record: res.record, autoSold: res.autoSold };
}

export function removeFromAquarium(save, tankIndex) {
  if (tankIndex < 0 || tankIndex >= save.aquarium.fish.length) return { ok: false, reason: 'tank' };
  if (save.bag.length >= TUNING.BAG_SIZE) return { ok: false, reason: 'bagFull' };
  const [it] = save.aquarium.fish.splice(tankIndex, 1);
  const def = FISH_BY_ID[it.id];
  save.bag.push({
    id: it.id, cm: it.cm, kg: it.kg,
    value: catchValue(def, Math.min(1, it.cm / def.maxCm)),
    rarity: def.rarity, at: Date.now(),
  });
  return { ok: true, item: it };
}

// 시간 경과: 포만감 감소 + 수입 적립 (최대 8시간)
export function updateAquarium(save, now = Date.now()) {
  const aq = save.aquarium;
  const last = Number.isFinite(aq.lastAt) ? aq.lastAt : now;
  const hours = Math.max(0, Math.min(AQUARIUM.maxCollectHours, (now - last) / 3600000));
  aq.lastAt = now;
  if (hours <= 0) return { gained: 0, decayed: 0 };
  const avgFull = Math.max(0, aq.fullness - (AQUARIUM.decayPerHour * hours) / 2) / 100;
  const mul = aquariumLevelDef(aq.level || 1).income || 1;
  const base = aq.fish.reduce((a, it) => {
    const def = FISH_BY_ID[it.id];
    return a + (def ? def.price * AQUARIUM.incomePerMinute : 0);
  }, 0);
  const gained = base * mul * avgFull * hours * 60;
  aq.pendingGold = Math.min(9e9, aq.pendingGold + gained);
  aq.fullness = Math.max(0, aq.fullness - AQUARIUM.decayPerHour * hours);
  return { gained, decayed: AQUARIUM.decayPerHour * hours };
}

export function collectAquarium(save, now = Date.now()) {
  updateAquarium(save, now);
  const gold = Math.floor(save.aquarium.pendingGold);
  if (gold <= 0) return { ok: false, gold: 0 };
  save.aquarium.pendingGold -= gold;
  save.gold += gold;
  save.stats.goldEarned += gold;
  return { ok: true, gold };
}

export function feedAquarium(save, feedId, now = Date.now()) {
  const feed = FEED_BY_ID[feedId];
  if (!feed) return { ok: false, reason: 'invalid' };
  if (!save.aquarium.fish.length) return { ok: false, reason: 'empty' };
  if ((save.feeds[feedId] || 0) <= 0) return { ok: false, reason: 'none' };
  updateAquarium(save, now);
  save.feeds[feedId] -= 1;
  save.aquarium.fullness = Math.min(100, save.aquarium.fullness + feed.fullness);
  let grew = 0;
  for (const it of save.aquarium.fish) {
    const def = FISH_BY_ID[it.id];
    if (!def) continue;
    const before = it.cm;
    it.cm = Math.min(def.maxCm, it.cm + (def.maxCm - it.cm) * feed.grow);
    it.kg = Math.min(def.maxKg, it.kg + (def.maxKg - it.kg) * feed.grow * 0.8);
    if (it.cm > before) grew++;
  }
  save.aquarium.fed += 1;
  return { ok: true, feed, fullness: save.aquarium.fullness, grew };
}

/* ────────────────────────────── 화석 ────────────────────────────── */
export function fossilCount(save, id) { return (save.fossils && save.fossils[id]) || 0; }
export function totalFossils(save) { return FOSSILS.reduce((a, f) => a + fossilCount(save, f.id), 0); }

// 낚시 한 번에 화석이 걸릴지 — 아주 드물게. 화석 전용 낚싯대는 boost 배율만큼 잘 나온다.
export function rollFossil(biomeId = 'lake', rng = Math.random, { boost = 1 } = {}) {
  const mul = FOSSIL_CHANCE_BY_BIOME[biomeId] || 1;
  const chance = Math.min(0.9, FOSSIL_CHANCE * mul * Math.max(1, boost || 1));
  if (rng() >= chance) return null;
  const total = FOSSILS.reduce((a, f) => a + (f.weight || 1), 0);
  let roll = rng() * total;
  for (const f of FOSSILS) {
    roll -= (f.weight || 1);
    if (roll <= 0) return f;
  }
  return FOSSILS[0];
}

export function addFossil(save, fossilId, now = 0) {
  const def = fossilOf(fossilId);
  if (!def) return { ok: false };
  save.fossils[def.id] = fossilCount(save, def.id) + 1;
  return { ok: true, fossil: def, count: save.fossils[def.id], at: now };
}

export function canRevive(save, fossilId) {
  const def = fossilOf(fossilId);
  if (!def) return { ok: false, reason: 'invalid' };
  if (save.revived[def.id]) return { ok: false, reason: 'already', def };
  const have = fossilCount(save, def.id);
  if (have < def.need) return { ok: false, reason: 'fossils', have, need: def.need, def };
  return { ok: true, def, have };
}

// 화석 10개 → 선사시대 동물 부활(해금)
export function reviveFossil(save, fossilId) {
  const r = canRevive(save, fossilId);
  if (!r.ok) return r;
  save.fossils[fossilId] = fossilCount(save, fossilId) - r.def.need;
  if (save.fossils[fossilId] <= 0) delete save.fossils[fossilId];
  save.revived[fossilId] = true;
  const animal = prehistoricOf(r.def.animal);
  // 도감 등록 — 부활시킨 선사시대 동물도 도감에 기록된다
  if (animal) {
    const prev = save.codex[animal.id];
    if (!prev) save.codex[animal.id] = { n: 1, maxCm: animal.maxCm, maxKg: animal.maxKg, firstAt: Date.now(), lastAt: Date.now() };
  }
  return { ok: true, fossil: r.def, animal, spent: r.def.need };
}

/* ────────────────────────────── 선사시대 동물 ────────────────────────────── */
// 보관함(save.prehistoric)에 있는가 (수조에 넣기 전 단계)
export function ownsPrehistoric(save, id) {
  return (save.prehistoric || []).some((it) => it.id === id);
}
// 보관함 또는 선사시대 수조에 이미 가지고 있는가 — 같은 동물을 두 번 사지 않게
export function hasPrehistoric(save, id) {
  if (ownsPrehistoric(save, id)) return true;
  const fish = (save.prehistoricTank && save.prehistoricTank.fish) || [];
  return fish.some((it) => it.id === id);
}
export function prehistoricTankFull(save) { return save.prehistoricTank.fish.length >= PREHISTORIC_TANK.capacity; }

export function buyPrehistoric(save, id, now = 0) {
  const def = prehistoricOf(id);
  if (!def) return { ok: false, reason: 'invalid' };
  if (!save.revived[def.fossilId]) return { ok: false, reason: 'locked', def };
  if (hasPrehistoric(save, id)) return { ok: false, reason: 'owned', def };
  if (save.gold < def.reviveGold) return { ok: false, reason: 'gold', need: def.reviveGold - save.gold, def };
  save.gold -= def.reviveGold;
  if (!Array.isArray(save.prehistoric)) save.prehistoric = [];
  save.prehistoric.push({ id: def.id, at: now });
  return { ok: true, animal: def, spent: def.reviveGold, stored: save.prehistoric.length };
}

// 구매한 동물을 거대한 선사시대 수조에 넣는다
export function addToPrehistoricTank(save, id, now = 0) {
  const def = prehistoricOf(id);
  if (!def) return { ok: false, reason: 'invalid' };
  if (!ownsPrehistoric(save, id)) return { ok: false, reason: 'notOwned' };
  if (prehistoricTankFull(save)) return { ok: false, reason: 'full' };
  const idx = save.prehistoric.findIndex((it) => it.id === id);
  if (idx < 0) return { ok: false, reason: 'notOwned' };
  save.prehistoric.splice(idx, 1);
  save.prehistoricTank.fish.push({ id, cm: Math.round(def.minCm + (def.maxCm - def.minCm) * 0.7), kg: Math.round(def.minKg + (def.maxKg - def.minKg) * 0.5), at: now });
  return { ok: true, animal: def };
}

export function removeFromPrehistoricTank(save, index) {
  if (index < 0 || index >= save.prehistoricTank.fish.length) return { ok: false, reason: 'tank' };
  const [it] = save.prehistoricTank.fish.splice(index, 1);
  if (!Array.isArray(save.prehistoric)) save.prehistoric = [];
  // 보관함에 같은 동물이 이미 있으면 중복으로 넣지 않는다
  if (!save.prehistoric.some((x) => x.id === it.id)) save.prehistoric.push({ id: it.id, at: Date.now() });
  return { ok: true, item: it };
}

export function prehistoricTankRate(save) {
  const base = save.prehistoricTank.fish.reduce((a, it) => {
    const def = prehistoricOf(it.id) || dinosaurOf(it.id);
    return a + (def ? def.price * PREHISTORIC_TANK.incomePerMinute : 0);
  }, 0);
  return base * (save.prehistoricTank.fullness / 100);
}

/* ── 선사시대 공룡 농장 (3세계 울타리 방목장) ── */
export function dinoFarmFull(save) {
  if (!save.dinoFarm) save.dinoFarm = { dinos: [], fullness: 60, lastAt: Date.now(), fed: 0, feedUntil: 0 };
  return save.dinoFarm.dinos.length >= DINO_FARM.capacity;
}
// 덫으로 잡은 공룡을 공룡 농장에 넣는다 (가방에서 꺼내 방목)
export function addDinoToFarm(save, bagIndex, now = 0) {
  if (bagIndex < 0 || bagIndex >= save.bag.length) return { ok: false, reason: 'bag' };
  const it = save.bag[bagIndex];
  const def = it && dinosaurOf(it.id);
  if (!def) return { ok: false, reason: 'invalid' };
  if (dinoFarmFull(save)) return { ok: false, reason: 'full' };
  save.bag.splice(bagIndex, 1);
  save.dinoFarm.dinos.push({ id: it.id, cm: it.cm, kg: it.kg, at: now });
  return { ok: true, animal: def, item: it, count: save.dinoFarm.dinos.length };
}
// 구이름 호환 (예전 코드가 부를 수 있어 농장으로 연결)
export const addDinoToPrehistoricTank = addDinoToFarm;
// 농장에서 공룡을 빼서 가방으로 되돌린다
export function removeDinoFromFarm(save, index) {
  if (!save.dinoFarm || index < 0 || index >= save.dinoFarm.dinos.length) return { ok: false, reason: 'farm' };
  if (save.bag.length >= TUNING.BAG_SIZE) return { ok: false, reason: 'bagFull' };
  const it = save.dinoFarm.dinos[index];
  const def = dinosaurOf(it.id);
  if (!def) return { ok: false, reason: 'invalid' };
  save.dinoFarm.dinos.splice(index, 1);
  save.bag.push({ id: it.id, cm: it.cm, kg: it.kg, value: catchValue(def, Math.min(1, it.cm / def.maxCm)), rarity: def.rarity, at: Date.now() });
  return { ok: true, animal: def, item: it };
}
// 농장에 사료를 준다 — 포만감 회복 + 공룡 성장 + 농장 안 공룡들이 먹이 자리로 모인다
export function feedDinoFarm(save, feedId = 'normal', now = 0) {
  const feed = FEED_BY_ID[feedId];
  if (!feed) return { ok: false, reason: 'invalid' };
  if (!save.dinoFarm || !save.dinoFarm.dinos.length) return { ok: false, reason: 'empty' };
  if ((save.feeds[feedId] || 0) <= 0) return { ok: false, reason: 'none' };
  save.feeds[feedId] -= 1;
  save.dinoFarm.fed += 1;
  save.dinoFarm.fullness = Math.min(100, save.dinoFarm.fullness + feed.fullness);
  save.dinoFarm.lastAt = now;
  save.dinoFarm.feedUntil = now + 15000;
  let grew = 0;
  for (const it of save.dinoFarm.dinos) {
    const def = DINOSAUR_BY_ID[it.id];
    if (!def) continue;
    const before = it.cm;
    it.cm = Math.min(def.maxCm, it.cm + (def.maxCm - it.cm) * feed.grow * 0.8);
    it.kg = Math.min(def.maxKg, it.kg + (def.maxKg - it.kg) * feed.grow * 0.8);
    if (it.cm > before) grew++;
  }
  return { ok: true, feed, grew, fullness: save.dinoFarm.fullness };
}
// 시간 경과에 따른 농장 포만감 감소·성장 (상한 12시간)
export function updateDinoFarm(save, now = 0) {
  const df = save.dinoFarm;
  if (!df) return { gained: 0 };
  const last = Number.isFinite(df.lastAt) ? df.lastAt : now;
  const hours = Math.max(0, Math.min(12, (now - last) / 3600000));
  df.lastAt = now;
  if (hours <= 0) return { gained: 0 };
  df.fullness = Math.max(0, df.fullness - DINO_FARM.decayPerHour * hours);
  for (const it of df.dinos) {
    const def = DINOSAUR_BY_ID[it.id];
    if (!def) continue;
    const growth = 1 + (DINO_FARM.growthPerHour / 100) * hours;
    it.cm = Math.min(def.maxCm, it.cm * growth);
    it.kg = Math.min(def.maxKg, it.kg * growth);
  }
  return { gained: 0 };
}

export function updatePrehistoricTank(save, now = Date.now()) {
  const pt = save.prehistoricTank;
  const last = Number.isFinite(pt.lastAt) ? pt.lastAt : now;
  const hours = Math.max(0, Math.min(PREHISTORIC_TANK.maxCollectHours, (now - last) / 3600000));
  pt.lastAt = now;
  if (hours <= 0) return { gained: 0 };
  const avgFull = Math.max(0, pt.fullness - (PREHISTORIC_TANK.decayPerHour * hours) / 2) / 100;
  const base = pt.fish.reduce((a, it) => {
    const def = prehistoricOf(it.id) || dinosaurOf(it.id);
    return a + (def ? def.price * PREHISTORIC_TANK.incomePerMinute : 0);
  }, 0);
  const gained = base * avgFull * hours * 60;
  pt.pendingGold = Math.min(9e9, pt.pendingGold + gained);
  pt.fullness = Math.max(0, pt.fullness - PREHISTORIC_TANK.decayPerHour * hours);
  return { gained };
}

export function collectPrehistoricTank(save, now = Date.now()) {
  updatePrehistoricTank(save, now);
  const gold = Math.floor(save.prehistoricTank.pendingGold);
  if (gold <= 0) return { ok: false, gold: 0 };
  save.prehistoricTank.pendingGold -= gold;
  save.gold += gold;
  save.stats.goldEarned += gold;
  return { ok: true, gold };
}

export function feedPrehistoricTank(save, feedId, now = Date.now()) {
  const feed = FEED_BY_ID[feedId];
  if (!feed) return { ok: false, reason: 'invalid' };
  if (!save.prehistoricTank.fish.length) return { ok: false, reason: 'empty' };
  if ((save.feeds[feedId] || 0) <= 0) return { ok: false, reason: 'none' };
  updatePrehistoricTank(save, now);
  save.feeds[feedId] -= 1;
  save.prehistoricTank.fullness = Math.min(100, save.prehistoricTank.fullness + feed.fullness);
  let grew = 0;
  for (const it of save.prehistoricTank.fish) {
    const def = prehistoricOf(it.id) || dinosaurOf(it.id);
    if (!def) continue;
    const before = it.cm;
    it.cm = Math.min(def.maxCm, it.cm + (def.maxCm - it.cm) * feed.grow * 0.6);
    it.kg = Math.min(def.maxKg, it.kg + (def.maxKg - it.kg) * feed.grow * 0.5);
    if (it.cm > before) grew++;
  }
  save.prehistoricTank.fed += 1;
  return { ok: true, feed, fullness: save.prehistoricTank.fullness, grew };
}

/* ────────────────────────────── 빠른 이동 ────────────────────────────── */
export function travelToPOI(save, poiId, now = 0) {
  const poi = POI_BY_ID[poiId] || REALM2_POIS.find((p) => p.id === poiId) || REALM3_POIS.find((p) => p.id === poiId) || REALM4_POIS.find((p) => p.id === poiId);
  if (!poi) return { ok: false, reason: 'invalid' };
  if (poi.realm === 'realm2' && !portalUnlocked(save)) return { ok: false, reason: 'locked' };
  if (poi.realm === 'realm3' && !save.realm3Seen) return { ok: false, reason: 'locked' };
  if (poi.realm === 'realm4' && !(portal4Unlocked(save) && save.realm4Seen)) return { ok: false, reason: 'locked' };
  save.realm = poi.realm === 'realm3' ? 'realm3' : poi.realm === 'realm4' ? 'realm4' : poi.realm === 'realm2' ? 'realm2' : 'island';
  save.pos = { x: poi.x, z: poi.z, yaw: poi.yaw };
  if (!save.visited.includes(poiId)) save.visited.push(poiId);
  return { ok: true, poi, realm: save.realm };
}

export function visitPOI(save, poiId) {
  if (!POI_BY_ID[poiId]) return false;
  if (save.visited.includes(poiId)) return false;
  save.visited.push(poiId);
  return true;
}

/* ────────────────────────────── 2세계 포탈 ────────────────────────────── */
export function portalPartCount(save, id) {
  return (save.portal && save.portal.parts && save.portal.parts[id]) || 0;
}
export function portalOwnedCount(save) {
  return PORTAL_PARTS.filter((p) => portalPartCount(save, p.id) > 0).length;
}
export function portalUnlocked(save) {
  return PORTAL_PARTS.every((p) => portalPartCount(save, p.id) > 0);
}
export function portalProgress(save) {
  const owned = portalOwnedCount(save);
  return {
    owned, need: PORTAL_NEED, unlocked: portalUnlocked(save),
    parts: PORTAL_PARTS.map((p) => ({ ...p, count: portalPartCount(save, p.id), got: portalPartCount(save, p.id) > 0 })),
  };
}

// 낚시 한 번에 포탈 부품이 함께 올라올지 — 못 건질수록 확률이 올라간다(피티)
// 이미 가진 부품은 다시 나오지 않으므로 항상 3종을 차례로 모은다.
// boost: 화석·보물 전용 상위 낚싯대의 포탈 부품 확률 배율(기본 1)
export function rollPortalPart(save, rng = Math.random, realm = 'island', { boost = 1 } = {}) {
  if (!save || !save.portal) return null;
  if (portalUnlocked(save)) return null;
  const missing = PORTAL_PARTS.filter((p) => portalPartCount(save, p.id) < 1);
  if (!missing.length) return null;
  const dry = Math.max(0, save.portal.dry || 0);
  const mul = Math.max(1, boost || 1);
  let chance = Math.min(PORTAL_DROP.max, PORTAL_DROP.base + dry * PORTAL_DROP.pityStep);
  if (realm === 'realm2') chance = Math.min(PORTAL_DROP.max, chance * PORTAL_DROP.realm2Bonus);
  if (mul > 1) chance = Math.min(0.5, chance * mul);
  if (rng() >= chance) {
    save.portal.dry = dry + 1;
    return null;
  }
  const pickDef = missing[Math.min(missing.length - 1, Math.floor(rng() * missing.length))];
  return pickDef;
}

export function addPortalPart(save, partId, now = 0) {
  const def = PORTAL_PART_BY_ID[partId];
  if (!def || !save.portal) return { ok: false, reason: 'invalid' };
  if (portalPartCount(save, partId) > 0) return { ok: false, reason: 'owned', part: def };
  save.portal.parts[partId] = 1;
  save.portal.dry = 0;
  const owned = portalOwnedCount(save);
  const unlocked = portalUnlocked(save);
  if (unlocked && !save.portal.openedAt) save.portal.openedAt = now;
  save.portal.unlocked = unlocked;
  return { ok: true, part: def, count: owned, need: PORTAL_NEED, unlocked };
}

// 1세계 ↔ 2·3·4세계 이동: 위치·세계를 함께 기록한다
export function travelToRealm(save, realm) {
  if (realm !== 'realm2' && realm !== 'realm3' && realm !== 'realm4' && realm !== 'island') return { ok: false, reason: 'invalid' };
  if (realm === 'realm2' && !portalUnlocked(save)) return { ok: false, reason: 'locked' };
  if (realm === 'realm3' && !save.realm3Seen) return { ok: false, reason: 'locked' };
  if (realm === 'realm4' && !portal4Unlocked(save)) return { ok: false, reason: 'locked' };
  save.realm = realm;
  if (realm === 'realm3') save.realm3Seen = true;
  if (realm === 'realm4') save.realm4Seen = true;
  const at = realm === 'realm2' ? REALM2.spawn : realm === 'realm3' ? REALM3.spawn : realm === 'realm4' ? REALM4.spawn : { x: REALM2.islandPortal.x - 6, z: REALM2.islandPortal.z + 10, yaw: 2.55 };
  save.pos = { x: at.x, z: at.z, yaw: at.yaw };
  return { ok: true, realm, pos: save.pos };
}

/* ────────────────────────────── 3세계 포탈 (별빛 부품 10종) ────────────────────────────── */
export function portal4PartCount(save, id) {
  return (save.portal4 && save.portal4.parts && save.portal4.parts[id]) || 0;
}
export function portal4OwnedCount(save) {
  return PORTAL4_PARTS.filter((p) => portal4PartCount(save, p.id) > 0).length;
}
export function portal4Unlocked(save) {
  return PORTAL4_PARTS.every((p) => portal4PartCount(save, p.id) > 0);
}
export function portal4Progress(save) {
  const owned = portal4OwnedCount(save);
  return {
    owned, need: PORTAL4_NEED, unlocked: portal4Unlocked(save),
    parts: PORTAL4_PARTS.map((p) => ({ ...p, count: portal4PartCount(save, p.id), got: portal4PartCount(save, p.id) > 0 })),
  };
}
// 3세계 포탈 부품 — 기본 5.5% · 피티 회당 +0.5%p · 상한 18%
// boost: 화석·보물 전용 상위 낚싯대(rod13 ×1.5 · rod21 ×3.0) 배율
export function rollPortal4Part(save, rng = Math.random, realm = 'island', { boost = 1 } = {}) {
  if (!save || !save.portal4) return null;
  if (portal4Unlocked(save)) return null;
  if (realm === 'realm4') return null;               // 이미 3세계 안에서는 더 나오지 않는다
  const missing = PORTAL4_PARTS.filter((p) => portal4PartCount(save, p.id) < 1);
  if (!missing.length) return null;
  const dry = Math.max(0, save.portal4.dry || 0);
  const mul = Math.max(1, boost || 1);
  let chance = Math.min(PORTAL4_DROP.max, PORTAL4_DROP.base + dry * PORTAL4_DROP.pityStep);
  if (realm === 'realm2') chance = Math.min(PORTAL4_DROP.max, chance * PORTAL4_DROP.realm2Bonus);
  if (mul > 1) chance = Math.min(0.5, chance * mul);
  if (rng() >= chance) {
    save.portal4.dry = dry + 1;
    return null;
  }
  const pickDef = missing[Math.min(missing.length - 1, Math.floor(rng() * missing.length))];
  return pickDef;
}
export function addPortal4Part(save, partId, now = 0) {
  const def = PORTAL4_PART_BY_ID[partId];
  if (!def || !save.portal4) return { ok: false, reason: 'invalid' };
  if (portal4PartCount(save, partId) > 0) return { ok: false, reason: 'owned', part: def };
  save.portal4.parts[partId] = 1;
  save.portal4.dry = 0;
  const owned = portal4OwnedCount(save);
  const unlocked = portal4Unlocked(save);
  if (unlocked && !save.portal4.openedAt) save.portal4.openedAt = now;
  save.portal4.unlocked = unlocked;
  return { ok: true, part: def, count: owned, need: PORTAL4_NEED, unlocked };
}

/* ────────────────────────────── 공룡 탑승 (2m 이상만) ────────────────────────────── */
export const DINO_RIDE_MIN_CM = 200;   // 잡은 공룡의 실제 몸길이(cm)가 2.0m 이상이어야 탄다
export function isDinoRideable(cm) {
  const c = Number(cm);
  return Number.isFinite(c) && c >= DINO_RIDE_MIN_CM;
}
export function dinoRideable(def, cm) {
  if (!def || !DINOSAUR_BY_ID[def.id]) return false;
  // 개체 크기(cm)가 2.0m 이상이어야 한다 — 종의 최대 크기가 2m 미만이면 절대 탈 수 없다
  const c = Math.min(Number(cm), Number(def.maxCm) || Infinity);
  return isDinoRideable(c);
}
export function rideableDinos(save) {
  const out = [];
  for (let i = 0; i < save.bag.length; i++) {
    const it = save.bag[i];
    if (DINOSAUR_BY_ID[it.id] && isDinoRideable(it.cm)) out.push({ source: 'bag', index: i, id: it.id, cm: it.cm, def: DINOSAUR_BY_ID[it.id] });
  }
  const farm = (save.dinoFarm && save.dinoFarm.dinos) || [];
  for (let i = 0; i < farm.length; i++) {
    const it = farm[i];
    if (DINOSAUR_BY_ID[it.id] && isDinoRideable(it.cm)) out.push({ source: 'farm', index: i, id: it.id, cm: it.cm, def: DINOSAUR_BY_ID[it.id] });
  }
  return out;
}

/* ────────────────────────────── 파이팅 밸런스 ────────────────────────────── */
export function fightParams(def, sizeT, save, { biome = null, difficulty = 1, biomeScore = null, kg = 0 } = {}) {
  const rar = RARITIES[def.rarity] || RARITIES.common;
  const parts = equippedParts(save);
  const score = biomeScore == null ? (biome ? affinityScore(save.equipped, biome) : 0) : biomeScore;
  const eff = affinityEffects(score);
  const strength = Math.max(0.2, ((def.strength || 0.4) + sizeT * 0.18 + rar.idx * 0.02) * difficulty);

  // ── 낚싯대 힘 대 물고기 무게 ──
  const capacity = rodCapacity(parts.rod, parts.line);
  const overload = capacity > 0 ? Math.max(0, (kg || 0) / capacity) : 0;
  const powerShort = !!(def.requires && def.requires.rodPower && (parts.rod.power || 0) < def.requires.rodPower);
  const needStronger = overload > 0.2 || powerShort;

  const limitPenalty = Math.min(0.24, overload * 0.07 + (powerShort ? 0.18 : 0));
  const tensionMult = eff.tension * (1 + Math.min(3, overload) * 0.85 + (powerShort ? 0.9 : 0));
  const wobble = eff.wobble + Math.min(0.3, overload * 0.09) + (powerShort ? 0.16 : 0);
  const speedMult = (1 / (1 + Math.min(2.5, overload) * 0.6)) * (powerShort ? 0.55 : 1);

  return {
    strength,
    stamina: 1,
    limit: Math.min(0.995, (parts.line.limit + (parts.rod.maxTension || 0)) - limitPenalty),
    reelGain: TUNING.REEL_GAIN * (1 - parts.reel.control),
    speed: parts.reel.speed * eff.reelSpeed * speedMult,
    lineName: parts.line.name,
    wobble,
    tensionMult,
    effects: eff,
    score,
    capacity,
    overload,
    needStronger,
    powerShort,
    kg: kg || 0,
    rodName: parts.rod.name,
  };
}

/* ────────────────────────────── 낚시 세션 ────────────────────────────── */
export class FishingSession {
  constructor({ save, biome = 'lake', rng = Math.random, now = () => Date.now(), tuning = TUNING, opLuck = 0, opFossil = 1, opGold = 1, opPortal = 1, opGiant = 1, opFast = 1 } = {}) {
    this.save = save;
    this.biome = biomeOf(biome);
    this.rng = rng;
    this.now = now;
    this.tuning = tuning;
    this.opLuck = opLuck;       // 운영자 이벤트: 전설/신화 확률 보너스
    this.opFossil = opFossil;   // 운영자 이벤트: 화석 확률 배수
    this.opGold = opGold;       // 운영자 이벤트: 판매 골드 배수
    this.opPortal = opPortal;   // 운영자 이벤트: 포탈 부품 확률 배수 (차원 포탈 광풍)
    this.opGiant = opGiant;     // 운영자 이벤트: 대어 크기·무게 배율 (거대화)
    this.opFast = opFast;       // 운영자 이벤트: 입질 대기 시간 배율 (초고속 입질)
    this.events = [];
    this.phase = PHASE.IDLE;
    this.reset();
    this.casts = 0;
  }

  get parts() { return equippedParts(this.save); }
  get score() { return affinityScore(this.save.equipped, this.biome.id); }
  get effects() { return affinityEffects(this.score); }

  setBiome(biome) {
    if (this.phase !== PHASE.IDLE) return false;
    this.biome = biomeOf(biome);
    return true;
  }

  reset() {
    this.power = 0;
    this.dir = 1;
    this.castT = 0;
    this.waitT = 0;
    this.biteT = 0;
    this.biteDelay = 0;
    this.nibbleIn = 0;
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
    this.wobble = 0;
    this.tensionMult = 1;
    this.reelSpeed = 1;
    this.needStronger = false;
    this.powerShort = false;
    this.capacity = 0;
    this.overload = 0;
  }

  emit(type, data = {}) {
    const ev = { type, ...data, t: this.now() };
    this.events.push(ev);
    return ev;
  }

  drain() { const out = this.events; this.events = []; return out; }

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
    const rod = this.parts.rod;
    this.distance = 9 + power * (18 + rod.power * 14);
    this.distanceT = Math.max(0, Math.min(1, (power - 0.15) / 0.85));
    this.castT = 0;
    this.phase = PHASE.CAST;
    this.save.stats.casts += 1;
    this.casts += 1;
    const ev = this.emit('cast', { power, distance: this.distance, baitId: this.baitId, fallback: bait.fallback, biome: this.biome.id });
    if (bait.fallback) this.emit('baitEmpty');
    return ev;
  }

  hook() {
    if (this.phase !== PHASE.BITE) return { ok: false, reason: this.phase === PHASE.FIGHT ? 'already' : 'early' };
    const def = this.pendingDef;
    const sizeT = this.pendingT;
    this.fish = { def, sizeT };
    const params = fightParams(def, sizeT, this.save, {
      biome: this.biome.id, difficulty: this.pendingDifficulty || 1, biomeScore: this.score,
      kg: (this.pending && this.pending.kg) || 0,
    });
    this.limit = params.limit;
    this.reelGain = params.reelGain;
    this.reelSpeed = params.speed;
    this.strength = params.strength;
    this.wobble = params.wobble;
    this.tensionMult = params.tensionMult;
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
    this.capacity = params.capacity;
    this.overload = params.overload;
    this.needStronger = params.needStronger;
    this.powerShort = params.powerShort;
    this.emit('hook', { id: def.id, rarity: def.rarity });
    if (this.needStronger) {
      const msg = params.powerShort
        ? '이 악어를 감당할 낚싯대 힘이 부족합니다! 심해 강화대 이상이 필요해요'
        : `이 물고기는 ${Math.round((this.pending.kg || 0) * 10) / 10}kg — 더 강한 낚싯대가 필요합니다!`;
      this.emit('stronger', { message: msg, kg: this.pending.kg, capacity: params.capacity });
    }
    this.scheduleSurge();
    return { ok: true, fish: def, overloaded: this.needStronger };
  }

  scheduleSurge() {
    const s = this.strength || 0.5;
    const durBase = 0.45 + 0.9 * this.rng();
    this.surgeDur = durBase * (0.8 + s * 0.7);
    this.surgeBase = Math.min(1.05, (0.55 + 0.45 * this.rng()) * (0.6 + s * 0.7));
    this.gapLeft = (0.55 + 1.35 * this.rng()) * (1.15 - s * 0.35);
    this.surgeLeft = 0;
  }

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

  update(dt) {
    if (!(dt > 0)) return;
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
          const eff = this.effects;
          const base = this.biome.wait * (1 - bait.wait) * (1 - this.parts.float.wait) * eff.wait;
          const fast = Math.max(0.15, Math.min(1, this.opFast || 1));
          this.biteDelay = Math.max(T.WAIT_MIN, Math.min(T.WAIT_MAX, base * (0.55 + this.rng() * 1.15) * fast));
          this.nibbleIn = this.rng() < T.NIBBLE_CHANCE ? rangeOf(this.rng, T.NIBBLE_MIN, T.NIBBLE_MAX) : Infinity;
          this.hookWindow = T.HOOK_WINDOW * eff.window;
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
          this.pending = rollFish({
            biome: this.biome.id, parts: this.parts, baitId: this.baitId,
            score: this.score, rng: this.rng, distanceT: this.distanceT, luck: this.opLuck || 0,
            sizeBoost: this.opGiant || 1,
          });
          this.pendingDef = this.pending.def;
          this.pendingT = this.pending.sizeT;
          this.pendingDifficulty = this.pending.difficulty;
          const bigFish = (RARITIES[this.pending.rarity] || RARITIES.common).idx >= 2;
          this.hookWindow = (bigFish ? T.HOOK_WINDOW_BIG : T.HOOK_WINDOW) * this.effects.window;
          this.biteT = 0;
          this.phase = PHASE.BITE;
          this.emit('bite', { window: this.hookWindow, rarity: this.pending.rarity });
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
      case PHASE.FIGHT: this.tickFight(dt); break;
      default: break;
    }
  }

  tickFight(dt) {
    const T = this.tuning;
    this.fightT += dt;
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
    const gain = ((reeling ? this.reelGain : 0) + T.SURGE_TENSION * this.surgeAmp * (0.75 + 0.35 * (this.fish ? this.fish.sizeT : 0.5))) * this.tensionMult;
    const drain = reeling ? 0 : T.RELEASE_DRAIN;
    // 지역 상성이 나쁘면 장력이 일정하지 않고 흔들린다
    const wob = this.wobble ? (Math.sin(this.fightT * 8.7) * 0.6 + Math.sin(this.fightT * 21.3 + 1.7) * 0.4) * this.wobble : 0;
    this.tension += (gain - drain + wob) * dt;
    this.tension = Math.max(0, Math.min(1.08, this.tension));

    const zone = this.tension > 0.72 ? 0.82 : 1;
    const heavy = 1.22 - Math.min(1.15, this.strength || 0.5) * 0.5;
    const speed = T.PROGRESS_RATE * this.reelSpeed * heavy * (0.3 + 0.7 * (1 - this.surgeAmp)) * zone;
    this.progress += (reeling ? speed : -T.PROGRESS_BACK) * dt;
    this.progress = Math.max(0, Math.min(120, this.progress));

    this.stamina = Math.max(0, this.stamina - T.STAMINA_RATE * dt * (reeling ? 1 : 0.25) * (1 - this.surgeAmp * 0.5));

    if (this.tension >= 0.999) { this.fail('snap', this.needStronger ? '줄이 끊어졌어요! 더 강한 낚싯대가 필요합니다' : '줄이 끊어졌어요! 장력을 낮춰 감아 주세요'); return; }
    if (this.tension >= this.limit) {
      this.snapT += dt;
      if (this.snapT >= T.TENSION_SNAP_TIME) {
        this.fail('snap', this.needStronger ? '낚싯대 힘이 부족해 줄이 끊어졌어요! 더 강한 낚싯대가 필요합니다' : '줄이 끊어졌어요! 빨간 구간에서는 놓아 주세요');
        return;
      }
    } else {
      this.snapT = Math.max(0, this.snapT - dt * 1.6);
    }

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
    if (!this.fish) { this.fail('timeout', '물고기를 놓쳤어요'); return; }
    const { def, sizeT } = this.fish;
    const size = this.pending;
    const value = this.opGold && this.opGold > 1 ? Math.round(size.value * this.opGold) : size.value;
    const item = { id: def.id, cm: size.cm, kg: size.kg, value };
    const res = addCatch(this.save, item, this.now());
    this.result = {
      phase: 'land', id: def.id, name: def.name, rarity: def.rarity,
      cm: size.cm, kg: size.kg, value, record: res.record,
      autoSold: res.autoSold || 0, sizeT, biome: this.biome.id, difficulty: this.pendingDifficulty || 1,
      kg: size.kg, needStronger: this.needStronger, capacity: this.capacity,
    };
    // 아주 드물게 함께 올라오는 화석 (화석 전용 낚싯대는 확률 상승)
    const fossilBoost = ((this.parts.rod && this.parts.rod.fossilBoost) || 1) * (this.opFossil || 1);
    const fossil = rollFossil(this.biome.id, this.rng, { boost: fossilBoost });
    if (fossil) {
      const fr = addFossil(this.save, fossil.id, this.now());
      this.result.fossil = { id: fossil.id, name: fossil.name, icon: fossil.icon, count: fr.count, need: fossil.need };
    }
    this.phase = PHASE.LAND;
    this.reelOn = false;
    this.emit('land', this.result);
    if (this.result.fossil) this.emit('fossil', this.result.fossil);
    // 함께 올라온 포탈 부품 (2세계 포탈) — 상위 화석·보물 낚싯대는 배율만큼 더 잘 나온다
    const realm = (this.biome && this.biome.realm) === 'realm2' ? 'realm2' : (this.biome && this.biome.realm) === 'realm3' ? 'realm3' : (this.biome && this.biome.realm) === 'realm4' ? 'realm4' : 'island';
    const portalBoost = ((this.parts.rod && this.parts.rod.portalBoost) || 1) * Math.max(1, this.opPortal || 1);
    const partDef = rollPortalPart(this.save, this.rng, realm, { boost: portalBoost });
    if (partDef) {
      const pr = addPortalPart(this.save, partDef.id, this.now());
      if (pr.ok) {
        this.result.portalPart = { id: partDef.id, name: partDef.name, icon: partDef.icon, count: pr.count, need: pr.need, unlocked: pr.unlocked };
        this.emit('portalPart', this.result.portalPart);
      }
    }
    // 함께 올라온 3세계 포탈 부품 (별빛 부품 10종 · 기본 5.5% · 피티 상한 18%) — 2세계 포탈 부품과 별개로 판정한다
    const part4 = rollPortal4Part(this.save, this.rng, realm, { boost: portalBoost });
    if (part4) {
      const pr4 = addPortal4Part(this.save, part4.id, this.now());
      if (pr4.ok) {
        this.result.portal4Part = { id: part4.id, name: part4.name, icon: part4.icon, count: pr4.count, need: pr4.need, unlocked: pr4.unlocked };
        this.emit('portal4Part', this.result.portal4Part);
      }
    }
    if (res.autoSold) this.emit('autoSold', { value: res.autoSold });
  }

  fail(reason, message) {
    this.phase = PHASE.LOST;
    this.reelOn = false;
    this.save.stats.lost += 1;
    this.result = { phase: 'lost', reason, message };
    this.emit('lost', this.result);
  }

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
      limit: this.limit || this.parts.line.limit,
      progress: Math.min(100, Math.max(0, this.progress)),
      stamina: this.stamina,
      reelOn: this.reelOn,
      biteT: this.biteT,
      hookWindow: this.hookWindow || this.tuning.HOOK_WINDOW,
      fish: this.fish && this.fish.def ? { id: this.fish.def.id, rarity: this.fish.def.rarity } : null,
      result: this.result,
      biome: this.biome.id,
      score: this.score,
      wobble: this.wobble,
      needStronger: this.needStronger,
      capacity: this.capacity,
    };
  }
}

/* ────────────────────────────── 표시 헬퍼 ────────────────────────────── */
export function formatKg(kg) {
  if (kg >= 1000) return `${(kg / 1000).toFixed(2)}톤`;
  if (kg >= 100) return `${kg.toFixed(0)}kg`;
  if (kg >= 10) return `${kg.toFixed(1)}kg`;
  if (kg >= 1) return `${kg.toFixed(2)}kg`;
  return `${kg.toFixed(3)}kg`;
}
export function formatCm(cm) { return `${cm.toFixed(cm < 100 ? 1 : 0)}cm`; }
export { formatGold };

export function codexProgress(save) {
  const total = SPECIES.length;
  const got = SPECIES.filter((f) => save.codex[f.id] && save.codex[f.id].n > 0).length;
  const revived = PREHISTORIC.filter((f) => save.revived && save.revived[f.fossilId]).length;
  return { got, total, pct: Math.round((got / total) * 100), revived, prehistoricTotal: PREHISTORIC.length };
}

export function nextGoal(save) {
  const cands = [];
  for (const p of PARTS) {
    if (!ownsPart(save, p.id) && p.cost > 0) cands.push({ type: 'part', id: p.id, label: `${PART_SLOTS.find((s) => s.id === p.slot).name} ${p.name}`, cost: p.cost });
  }
  for (const b of BOATS) {
    if (!ownsBoat(save, b.id) && b.cost > 0) cands.push({ type: 'boat', id: b.id, label: `${b.name} 구매`, cost: b.cost });
  }
  for (const f of FEEDS) {
    if ((save.feeds[f.id] || 0) <= 0) cands.push({ type: 'feed', id: f.id, label: `${f.name} 사기`, cost: f.cost });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => a.cost - b.cost);
  return cands[0];
}

export { TUNING, FISH, SPECIES, PARTS, BAITS, FEEDS, BOATS, CARS, BIOMES, BIOME_IDS, RARITIES, POIS, FOSSILS, PREHISTORIC, AQUARIUM, PREHISTORIC_TANK };
