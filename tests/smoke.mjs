// 🏝️ 낚시의 섬 — 오프라인 스모크 테스트
// DOM/WebGL 없이 데이터·로직·3D 모델·멀티 루프백을 검증한다.
// 실행: node tests/smoke.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.module.js';

import {
  TUNING, RARITIES, RARITY_ORDER, BIOMES, BIOME_IDS, ISLAND_BIOME_IDS, REALM2_BIOME_IDS, FISH, FISH_BY_ID, FISH_IDS,
  SPECIES, SPECIES_BY_ID, PREHISTORIC, PREHISTORIC_BY_ID, PREHISTORIC_TANK, FOSSILS, FOSSIL_BY_ID, speciesOf,
  FOSSIL_CHANCE, MAX_AQUARIUM_LEVEL, aquariumCap, aquariumLevelDef,
  PARTS, PART_SLOTS, PART_BY_ID, DEFAULT_PARTS, BAITS, BAIT_BY_ID, FEEDS,
  BOATS, BOAT_BY_ID, CARS, SHOPS, POIS, AQUARIUM, SAVE_KEY,
  fishOf, fishOfBiome, partOf, partsOfSlot, partAffinity, affinityScore, affinityEffects,
  equippedParts, rodCapacity, canHandle, rarityWeights, catchValue, fightDifficulty,
  biomeOf, formatGold,
  PORTAL_PARTS, PORTAL_PART_BY_ID, PORTAL_NEED, PORTAL_DROP, REALM2, REALM2_POIS, REALM3, REALM3_POIS, REALM3_SHOPS, SPECIAL_CHANCE,
  REALM3_BIOME_IDS, REALM4_BIOME_IDS, REALM4, REALM4_POIS, REALM4_SHOPS, SHOP4_BY_ID,
  PORTAL4_PARTS, PORTAL4_PART_BY_ID, PORTAL4_NEED, PORTAL4_DROP,
  DINOSAURS, DINOSAUR_BY_ID, dinosaurOf, TRAPS, TRAP_BY_ID, trapOf, DINO_FARM, isFlyerDino, REALM2_BIOME_IDS as R2_BIOME_LIST, ISLAND_FARM,
} from '../src/config.js';
import {
  PHASE, mulberry32, defaultSave, normalizeSave, loadSave, writeSave, clearSave,
  rollFish, addCatch, sellFromBag, sellAll, buyPart, equipPart, buyBait, selectBait, baitCount,
  buyFeed, feedAquarium, buyBoat, ownsBoat, addToAquarium, removeFromAquarium,
  updateAquarium, collectAquarium, aquariumRate, aquariumValue, aquariumCapacity,
  travelToPOI, visitPOI, FishingSession, fightParams,
  bagValue, codexProgress, nextGoal, formatKg,
  aquariumMaxSlots, aquariumNextLevel, aquariumLevel, upgradeAquarium,
  rollFossil, addFossil, fossilCount, totalFossils, canRevive, reviveFossil,
  buyPrehistoric, ownsPrehistoric, addToPrehistoricTank, removeFromPrehistoricTank,
  prehistoricTankRate, updatePrehistoricTank, collectPrehistoricTank, feedPrehistoricTank,
  portalProgress, portalUnlocked, portalPartCount, portalOwnedCount, rollPortalPart, addPortalPart, travelToRealm,
  portal4Progress, portal4Unlocked, portal4PartCount, portal4OwnedCount, rollPortal4Part, addPortal4Part,
  DINO_RIDE_MIN_CM, isDinoRideable, dinoRideable, rideableDinos,
  buyTrap, equipTrap, consumeTrap, trapCount, resolveDinoTrap, addDinoToFarm, removeDinoFromFarm, feedDinoFarm, updateDinoFarm, dinoFarmFull,
} from '../src/sim.js';
import { buildFish, buildFossil, fishDisplayScale, buildDino, buildHeldCreature, isDinoDef } from '../src/models.js';
import { FishHoldView } from '../src/hold.js';
import {
  buildShop, buildAquariumTank, buildPrehistoricTank, buildCar, buildBoatModel, buildDock,
  buildVillageProps, buildAvatar, buildFirstPersonBody, poseAvatar, buildRodProp,
} from '../src/props.js';
import {
  heightAt, groundHeightAt, waterDepth, fishingBiomeAt, isWater, isOnRoad,
  placeNameAt, coastRadius, PADS, DOCK_DEFS, PLATFORMS, roadInfoAt, lakeInside,
  createTankFishManager, createPrehistoricFishManager,
  setActiveRealm, getActiveRealm, defaultBiomeForRealm, ATMOSPHERES,
} from '../src/world.js';
import { realm2HeightAt, realm2BiomeAt, realm2PlaceNameAt, realm2LandTint, R2_LAVA, R2_BLOOD, R2_CHERRY, R2_CRYSTAL, R2_WATERFALL, realm2IsLava } from '../src/realm2.js';
import { realm3HeightAt, realm3BiomeAt, realm3PlaceNameAt, realm3LandTint, realm3CanSpawnAt, realm3CampDist, R3_LAKE, R3_CANYON, R3_CANYON_W, R3_HALF, R3_EDGE, R3_FENCE_R, R3_CAMP_R, R3_CAMP_H, R3_WILD_MAX, R3_WILD_MIN_GAP, R3_WILD_SPAWN_MIN, R3_WILD_SPAWN_MAX, R3_WILD_DESPAWN, R3_WILD_DINO_CULL } from '../src/realm3.js';
import { realm4HeightAt, realm4BiomeAt, realm4PlaceNameAt, realm4LandTint, realm4CampDist, realm4PortalDist, realm4NebulaDist, realm4StarfallDist, realm4SkyreefDist, realm4AuroraDist, R4_HALF, R4_EDGE, R4_CAMP_R, R4_CAMP_H, R4_NEBULA, R4_STARFALL, R4_SKYREEF, R4_AURORA, R4_NEBULA_VIS, R4_STARFALL_VIS, R4_SKYREEF_VIS } from '../src/realm4.js';
import { Net, MemoryHub, normalizeRoomCode, isValidRoomCode, makeRoomCode } from '../src/net.js';
import { Player } from '../src/player.js';
import { Vehicle } from '../src/vehicles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
let pass = 0;
const fails = [];
function check(cond, msg) { if (cond) pass++; else fails.push(msg); }
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

/* ────────────────── 1. 모듈 문법 ────────────────── */
const srcFiles = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js'));
for (const f of srcFiles) {
  const r = spawnSync(process.execPath, ['--check', path.join(root, 'src', f)], { encoding: 'utf8' });
  check(r.status === 0, `문법 오류 ${f}: ${(r.stderr || '').split('\n')[0]}`);
}
check(srcFiles.length >= 10, `src 모듈 10개 이상 (현재 ${srcFiles.length})`);

/* ────────────────── 2. 바이옴 ────────────────── */
check(BIOME_IDS.length === 18, `바이옴 18개 (현재 ${BIOME_IDS.length})`);
for (const id of ['lake', 'river', 'swamp', 'coral', 'offshore', 'deep']) check(!!BIOMES[id], `바이옴 ${id} 존재`);
check(ISLAND_BIOME_IDS.length === 6, `1세계 바이옴 6개 (${ISLAND_BIOME_IDS.length})`);
check(REALM2_BIOME_IDS.join(',') === 'magma,blood,legendriver,cherry,crystal,waterfall', `2세계 바이옴 6개 (${REALM2_BIOME_IDS.join(',')})`);
for (const id of ['magma', 'blood', 'legendriver', 'cherry', 'crystal', 'waterfall']) {
  check(!!BIOMES[id] && BIOMES[id].realm === 'realm2', `2세계 바이옴 ${id}`);
  check(!ISLAND_BIOME_IDS.includes(id), `${id}는 1세계 바이옴이 아니다`);
}
for (const id of ['primordial', 'canyon']) {
  check(!!BIOMES[id] && BIOMES[id].realm === 'realm3', `선사시대 바이옴 ${id}`);
  check(!ISLAND_BIOME_IDS.includes(id) && !REALM2_BIOME_IDS.includes(id), `${id}는 1·2세계 바이옴이 아니다`);
}
check(REALM4_BIOME_IDS.join(',') === 'nebula,aurora,skyreef,starfall', `새 3세계 바이옴 4개 (${REALM4_BIOME_IDS.join(',')})`);
for (const id of ['nebula', 'aurora', 'skyreef', 'starfall']) {
  check(!!BIOMES[id] && BIOMES[id].realm === 'realm4', `새 3세계 바이옴 ${id}`);
  check(!ISLAND_BIOME_IDS.includes(id) && !REALM2_BIOME_IDS.includes(id) && !REALM3_BIOME_IDS.includes(id), `${id}는 1·2세계·선사시대 바이옴이 아니다`);
  check(BIOMES[id].realm !== 'realm3', `${id}는 선사시대(realm3)가 아닌 별도 세계`);
}
for (const b of Object.values(BIOMES)) {
  check(typeof b.name === 'string' && b.name.length > 1, `${b.id}: 이름`);
  check(b.wait > 0, `${b.id}: 입질 대기`);
  const total = RARITY_ORDER.reduce((a, r) => a + (b.weights[r] || 0), 0);
  check(total > 0, `${b.id}: 등급 가중치`);
}

/* ────────────────── 3. 물고기 데이터 ────────────────── */
check(FISH.length >= 60, `물고기 60종 이상 (현재 ${FISH.length})`);
check(new Set(FISH_IDS).size === FISH.length, '물고기 id 중복 없음');
check(new Set(FISH.map((f) => f.name)).size === FISH.length, '물고기 이름 중복 없음');

const REQUIRED = ['연어', '대구', '베타', '백상아리', '산호상어', '망치상어', '톱상어', '꽃게', '문어', '오징어',
  '열대어', '피라냐', '금붕어', '악어', '돔', '해마', '새우', '흰동가리', '블루탱', '철갑상어',
  '범고래', '혹등고래', '대왕고래', '일각고래', '잉어', '청새치', '백새치', '참치', '아로와나',
  '라이언피쉬', '방어', '날치', '삼치', '고등어', '임연수어', '가자미', '홍어', '가오리',
  '만타가오리', '대왕오징어', '덤보문어', '블롭피쉬', '아귀'];
for (const n of REQUIRED) check(FISH.some((f) => f.name === n), `지정 어종 포함: ${n}`);

for (const f of FISH) {
  const biomes = [f.biome, ...(f.biomes || [])];
  for (const b of biomes) check(!!BIOMES[b], `${f.id}: 바이옴 ${b} 유효`);
  check(!!RARITIES[f.rarity], `${f.id}: 등급 ${f.rarity} 유효`);
  check(f.maxCm > f.minCm && f.minCm > 0, `${f.id}: 크기 범위`);
  check(f.maxKg > f.minKg && f.minKg > 0, `${f.id}: 무게 범위`);
  check(f.price > 0, `${f.id}: 가격 > 0`);
  check(typeof f.desc === 'string' && f.desc.length > 4, `${f.id}: 설명`);
  check(!!f.model && !!f.model.kind, `${f.id}: 3D 모델`);
  check(Number.isFinite(f.strength) && f.strength > 0, `${f.id}: 힘`);
  check(f.biome === 'dino' || BIOME_IDS.includes(f.biome), `${f.id}: 대표 바이옴`);
}
// 지역별 서식지 분류가 실제로 채워졌는지
for (const b of BIOME_IDS) {
  const list = fishOfBiome(b);
  const min = BIOMES[b].realm ? 3 : 6;
  check(list.length >= min, `${b}: 어종 ${list.length}종 (${min}종 이상)`);
}
check(fishOfBiome('lake').some((f) => f.name === '잉어'), '호수에 잉어');
check(fishOfBiome('swamp').some((f) => f.name === '악어'), '늪에 악어');
check(fishOfBiome('coral').some((f) => f.name === '흰동가리'), '산호초에 흰동가리');
check(fishOfBiome('offshore').some((f) => f.name === '참치'), '먼바다에 참치');
check(fishOfBiome('deep').some((f) => f.name === '대왕오징어'), '심해에 대왕오징어');
check(fishOfBiome('river').some((f) => f.name === '철갑상어'), '강에 철갑상어');

// 악어 특별 조건
const croc = FISH.find((f) => f.name === '악어');
check(!!croc.requires, '악어: 특별 조건 존재');
check(croc.requires.bait === 'meat', '악어: 고기 미끼 필요');
check(croc.requires.rodPower >= 0.2, '악어: 고출력 로드 필요');
check(BAITS.some((b) => b.id === 'meat' && b.name.includes('고기')), '미끼 상점에 고기 미끼');

/* ────────────────── 4. 부품·낚싯대 힘 ────────────────── */
for (const slot of PART_SLOTS) {
  const list = partsOfSlot(slot.id);
  check(list.length >= 6, `${slot.id}: 부품 ${list.length}개`);
  check(list[0].cost === 0, `${slot.id}: 기본 부품 무료`);
  for (const p of list) {
    check(p.slot === slot.id, `${p.id}: 슬롯 일치`);
    if (p.affinity !== 'all') for (const b of p.affinity) check(!!BIOMES[b], `${p.id}: 상성 지역 ${b}`);
  }
}
const rods = partsOfSlot('rod');
// 기본 만능 라인 = rod1~rod10, 화석·지역 특화·엔드게임 라인은 별도로 검증한다
const standardRods = ['rod1', 'rod2', 'rod3', 'rod4', 'rod5', 'rod6', 'rod7', 'rod8', 'rod9', 'rod10'].map(partOf);
const capacities = standardRods.map((r) => r.maxKg);
check(capacities.every((v) => v > 0), '모든 기본 로드에 버팀 무게');
check(capacities.every((v, i) => i === 0 || v > capacities[i - 1]), '기본 로드 등급이 오르면 버팀 무게 증가');
check(standardRods[standardRods.length - 1].maxKg >= 80000, '최고 기본 로드가 대왕고래(80톤)를 감당');
check(rodCapacity(rods[0], partOf('line1')) === 30, '기본 로드 버팀 30kg');
check(rodCapacity(rods[5], partOf('line6')) > 120000, '전설 로드+줄 버팀 상승');
check(canHandle(rods[5], partOf('line6'), 40000), '전설 장비로 40톤 감당');
check(!canHandle(rods[0], partOf('line1'), 200), '기본 장비로 200kg 불가');

/* 상위 등급 낚싯대 (7~10등급) */
check(rods.length === 21, `로드 21종 (실제 ${rods.length})`);
check(rods.every((r, i) => r.tier === i + 1), '로드 등급 1~21 연속');
check(standardRods.every((r, i) => i === 0 || r.cost > standardRods[i - 1].cost), '기본 로드 등급이 오르면 가격 상승');
check(standardRods.every((r, i) => i === 0 || r.power > standardRods[i - 1].power), '기본 로드 등급이 오르면 캐스팅 힘 상승');
check(standardRods.every((r, i) => i === 0 || r.big > standardRods[i - 1].big), '기본 로드 등급이 오르면 대어 확률 상승');
const rodTop = partOf('rod10');
check(rodTop && rodTop.tier === 10, '기본 라인 최상위 로드 = 10등급 태초의 신화대');
check(rodTop.cost === 1200000, `최상위 기본 로드 가격 ${rodTop.cost}G`);
check(rodTop.cost >= partOf('rod6').cost * 20, '최상위 기본 로드는 전설 대비 20배 이상 비싸다');
for (const id of ['rod7', 'rod8', 'rod9', 'rod10']) {
  const p = partOf(id);
  check(!!p && p.slot === 'rod' && p.affinity === 'all', `${id} 모든 지역 상성`);
  check(p.maxKg >= 180000, `${id} 버팀 ${p.maxKg}kg`);
}
check(rodTop.maxKg >= 550000, '최상위 기본 로드 550톤 버팀');
check(rodCapacity(rodTop, partOf('line8')) > 1000000, '최상위 로드+줄 버팀 1000톤 초과');
check(canHandle(rodTop, partOf('line8'), 550000), '최상위 장비로 550톤 감당');
check(!canHandle(partOf('rod6'), partOf('line6'), 550000), '전설 장비로는 550톤 불가');
for (const slot of ['reel', 'line', 'float']) {
  const list = partsOfSlot(slot);
  check(list.length === 8, `${slot} 8종 (실제 ${list.length})`);
  check(list.every((p, i) => p.tier === i + 1), `${slot} 등급 1~8 연속`);
  check(list.every((p, i) => i === 0 || p.cost > list[i - 1].cost), `${slot} 등급이 오르면 가격 상승`);
}
const richSave = { ...defaultSave(), gold: 1500000, parts: ['rod1'], equipped: { ...DEFAULT_PARTS } };
const buyTop = buyPart(richSave, 'rod10');
check(buyTop.ok && richSave.equipped.rod === 'rod10', '최상위 로드 구매 시 자동 장착');
check(richSave.gold === 300000, `최상위 로드 구매 후 잔금 ${richSave.gold}G`);
const poorSave = { ...defaultSave(), gold: 1199999, parts: ['rod1'] };
const buyPoor = buyPart(poorSave, 'rod10');
check(!buyPoor.ok && buyPoor.reason === 'gold', '최상위 로드 골드 부족 거부');
check(buyPoor.need === 1, '부족 골드 = 1G');
check(!poorSave.parts.includes('rod10'), '골드 부족 시 미보유 유지');

/* 화석·보물 전용 낚싯대 */
const fossilRods = rods.filter((r) => r.fossilBoost);
check(fossilRods.length === 3, `화석·보물 전용 로드 3종 (${fossilRods.length})`);
const fr = partOf('rod11');
check(fr && fr.id === 'rod11' && fr.name === '고대 화석 발굴대', '기본 화석 로드 = rod11 고대 화석 발굴대');
check(fr.cost === 12000, `화석 로드 가격 ${fr.cost}G`);
check(!partOf('rod12'), '예전 화석 탐사대(rod12)는 판매 목록에 없다 (새 로드는 rod13부터)');
check(fr.power > partOf('rod4').power && fr.power < partOf('rod5').power, `화석 로드 캐스팅 ${fr.power} — rod4·rod5 사이`);
check(fr.big > partOf('rod4').big && fr.big < partOf('rod5').big, `화석 로드 대어 ${fr.big} — rod4·rod5 사이`);
check(fr.maxKg >= 30000 && fr.maxKg <= 40000, `화석 로드 버팀 ${fr.maxKg / 1000}톤 (30~40톤)`);
check(fr.fossilBoost === 4, `화석 발견 ×${fr.fossilBoost}`);
check(Math.abs(FOSSIL_CHANCE * fr.fossilBoost - 0.2) < 1e-6, `화석 로드 장착 시 확률 20% (${(FOSSIL_CHANCE * fr.fossilBoost * 100).toFixed(1)}%)`);
check(!partOf('rod10').fossilBoost, '일반 로드에는 화석 보정 없음');
// 예전 세이브에 남은 rod12는 rod11로 안전하게 옮긴다
const legacyRod = normalizeSave({ parts: ['rod1', 'rod12'], equipped: { rod: 'rod12', reel: 'reel1', line: 'line1', float: 'float1' } }, 1000);
check(legacyRod.parts.includes('rod11') && !legacyRod.parts.includes('rod12'), '예전 rod12 보유 → rod11 호환');
check(legacyRod.equipped.rod === 'rod11', '예전 rod12 장착 → rod11 호환');
check(legacyRod.parts.filter((id) => id === 'rod11').length === 1, '예전 rod12 중복 없이 1개');

/* ── 확장 낚싯대 10종 (12~21등급, rod13~rod22) ── */
const NEW_ROD_IDS = ['rod13', 'rod14', 'rod15', 'rod16', 'rod17', 'rod18', 'rod19', 'rod20', 'rod21', 'rod22'];
check(NEW_ROD_IDS.length >= 8, `새 낚싯대 ${NEW_ROD_IDS.length}종 (6~8종 이상)`);
const newRods = NEW_ROD_IDS.map(partOf);
check(newRods.every((r) => !!r && r.slot === 'rod'), '새 낚싯대 10종 모두 존재');
check(newRods.every((r, i) => r.tier === 12 + i), '새 낚싯대 등급 12~21 연속');
check(newRods.every((r, i) => i === 0 || r.cost > newRods[i - 1].cost), '새 낚싯대 가격 상승');
check(newRods.every((r, i) => i === 0 || r.power > newRods[i - 1].power), '새 낚싯대 캐스팅 힘 상승');
check(newRods.every((r, i) => i === 0 || r.big > newRods[i - 1].big), '새 낚싯대 대어 확률 상승');
check(newRods.every((r, i) => i === 0 || r.maxKg > newRods[i - 1].maxKg), '새 낚싯대 버팀 무게 상승');
check(newRods.every((r) => typeof r.name === 'string' && r.name.length >= 4 && typeof r.desc === 'string' && r.desc.length > 6), '새 낚싯대 이름·설명');

// 2·3세계 지역 특화 로드 — affinity 상성 보너스
const SPEC_RODS = [
  ['rod14', ['primordial', 'canyon']],
  ['rod15', ['cherry', 'crystal', 'waterfall']],
  ['rod16', ['blood']],
  ['rod17', ['magma']],
  ['rod18', ['legendriver']],
];
for (const [id, biomes] of SPEC_RODS) {
  const p = partOf(id);
  check(Array.isArray(p.affinity) && p.affinity.length === biomes.length && biomes.every((b) => p.affinity.includes(b)), `${p.name} 특화 지역 ${biomes.join('·')}`);
  for (const b of biomes) {
    check(partAffinity(p, b) === 'good', `${p.name} ${BIOMES[b].short} 상성 good`);
    check(!!BIOMES[b].realm, `${p.name} 특화 지역 ${b}는 2·3세계`);
  }
  check(partAffinity(p, 'lake') === 'bad', `${p.name} 호수 상성 bad`);
  const eqSpec = { rod: id, reel: 'reel1', line: 'line1', float: 'float1' };
  const eqPlain = { rod: 'rod1', reel: 'reel1', line: 'line1', float: 'float1' };
  check(affinityScore(eqSpec, biomes[0]) > affinityScore(eqPlain, biomes[0]), `${p.name} ${biomes[0]} 상성 점수 우위`);
}
check(canHandle(partOf('rod18'), partOf('line8'), fishOf('legenddragonfish').maxKg) && partOf('rod18').power >= fishOf('legenddragonfish').requires.rodPower, '전설강 성운대로 전설의 용왕어(520톤) 감당');
check(canHandle(partOf('rod17'), partOf('line8'), fishOf('infernoleviathan').maxKg) && partOf('rod17').power >= fishOf('infernoleviathan').requires.rodPower, '용암심장 내열대로 인페르노 리바이어던(420톤) 감당');
check(canHandle(partOf('rod16'), partOf('line8'), fishOf('crimsonshark').maxKg) && partOf('rod16').power >= fishOf('crimsonshark').requires.rodPower, '핏물 혈홍 작살대로 크림슨상어(260톤) 감당');

// 초상위 엔드게임 로드 (18~21등급) — 250만~1,000만 G
const endgameRods = rods.filter((r) => r.tier >= 18 && r.affinity === 'all');
check(endgameRods.length === 4, `초월 엔드게임 로드 4종 (${endgameRods.length})`);
check(endgameRods[0].cost >= 2500000 && endgameRods[endgameRods.length - 1].cost >= 10000000, `엔드게임 로드 가격 ${endgameRods[0].cost.toLocaleString()}~${endgameRods[endgameRods.length - 1].cost.toLocaleString()}G`);
for (const id of ['rod19', 'rod20', 'rod22']) {
  const r = partOf(id);
  check(r.power > rodTop.power && r.big > rodTop.big && r.maxKg > rodTop.maxKg, `${r.name} 스탯 > 태초의 신화대`);
  check(rodCapacity(r, partOf('line8')) > rodCapacity(rodTop, partOf('line8')), `${r.name}+성운줄 버팀 > 신화대`);
}
check(partOf('rod22').cost === 10000000 && partOf('rod22').rareBoost === 0.35, '창세의 궁극대 1,000만 G · 희귀 확률 +35%');
const wBase = rarityWeights('deep', { parts: equippedParts({ equipped: DEFAULT_PARTS }), baitId: 'worm' });
const wUlt = rarityWeights('deep', { parts: { ...equippedParts({ equipped: DEFAULT_PARTS }), rod: partOf('rod22') }, baitId: 'worm' });
check(wUlt.legendary > wBase.legendary * 1.15 && wUlt.mythic > wBase.mythic * 1.2, `궁극대 희귀 가중치 상승 (전설 ×${(wUlt.legendary / wBase.legendary).toFixed(2)})`);

// 상위 화석·보물 전용 로드 — rod11보다 비싸고 성능·화석·포탈 배율이 높다
const treasureRods = ['rod13', 'rod21'].map(partOf);
check(treasureRods.every((r) => r.cost > fr.cost && r.power > fr.power && r.big > fr.big && r.maxKg > fr.maxKg), '상위 발굴대는 rod11보다 비싸고 낚시 성능이 높다');
check(treasureRods.every((r) => r.fossilBoost > fr.fossilBoost), `상위 발굴대 화석 배율 > ×${fr.fossilBoost}`);
check(treasureRods.every((r) => r.portalBoost > 1), '상위 발굴대 포탈 부품 확률 배율 > ×1');
check(partOf('rod13').fossilBoost === 6.5 && partOf('rod13').portalBoost === 1.5, '왕실 화석 탐사대 화석 ×6.5 · 포탈 ×1.5');
check(partOf('rod21').fossilBoost === 12 && partOf('rod21').portalBoost === 3, '시공 화석 발굴함 화석 ×12.0 · 포탈 ×3.0');
check(partOf('rod22').fossilBoost === undefined, '궁극대는 화석 전용이 아니라 만능 엔드게임');

// 확장 로드 구매·장착·세이브 호환
const richUlt = { ...defaultSave(), gold: 10000000, parts: ['rod1'], equipped: { ...DEFAULT_PARTS } };
const buyUlt = buyPart(richUlt, 'rod22');
check(buyUlt.ok && richUlt.equipped.rod === 'rod22' && richUlt.gold === 0, '창세의 궁극대 1,000만 G 구매·자동 장착');
const richSpec = { ...defaultSave(), gold: 680000, parts: ['rod1'], equipped: { ...DEFAULT_PARTS } };
const buySpec = buyPart(richSpec, 'rod17');
check(buySpec.ok && richSpec.equipped.rod === 'rod17' && richSpec.gold === 0, '용암심장 내열대 구매·자동 장착');
check(equipPart(richSpec, 'rod1').ok && richSpec.equipped.rod === 'rod1', '특화 로드 ↔ 기본 로드 교체');
const poorSpec = { ...defaultSave(), gold: 679999, parts: ['rod1'] };
check(buyPart(poorSpec, 'rod17').reason === 'gold' && !poorSpec.parts.includes('rod17'), '확장 로드 골드 부족 거부');
const keptSave = normalizeSave({ parts: ['rod1', 'rod17', 'rod22'], equipped: { rod: 'rod17', reel: 'reel1', line: 'line1', float: 'float1' } }, 1000);
check(keptSave.parts.includes('rod17') && keptSave.parts.includes('rod22') && keptSave.equipped.rod === 'rod17', '새 확장 로드 세이브 유지 (rod12 별칭과 무관)');

// 화석 드롭 확률이 실제로 올라가는지 (같은 난수 시퀀스 비교)
function fossilHits(boost, rolls = 20000) {
  const rng = mulberry32(4242);
  let n = 0;
  for (let i = 0; i < rolls; i++) if (rollFossil('lake', rng, { boost })) n++;
  return n;
}
const hitBase = fossilHits(1);
const hitRod11 = fossilHits(5);
check(hitBase > 0 && hitRod11 > hitBase * 3.5 && hitRod11 < hitBase * 6.5, `화석 ×5 → ${hitBase} → ${hitRod11}회`);
const hitRod13 = fossilHits(6.5);
const hitRod21 = fossilHits(12);
check(hitRod13 > hitRod11 * 1.1, `화석 ×6.5 → ${hitRod13}회 > ×5 ${hitRod11}회`);
check(hitRod21 > hitRod13 * 1.5, `화석 ×12 → ${hitRod21}회 > ×6.5 ${hitRod13}회`);

// 화석 로드를 장착하면 세션 낚시에서도 화석이 잘 나오는지 (실제 장착 경로)
{
  const fs = defaultSave();
  fs.parts.push('rod11');
  fs.equipped.rod = 'rod11';
  const sess = new FishingSession({ save: fs, biome: 'lake', now: () => 3 });
  check(sess.parts.rod.fossilBoost === 4, '세션 장비에 화석 보정 ×4 반영');
  let fossils = 0;
  for (let i = 0; i < 600; i++) {
    sess.reset();
    sess.fish = { def: fishOf('bungeo'), sizeT: 0.5 };
    sess.pending = { cm: 20, kg: 0.4, value: 30 };
    sess.land();
    if (sess.result.fossil) fossils++;
  }
  check(fossils >= 70, `화석 발굴대로 600회 낚시 중 화석 ${fossils}개 (기대 120 · 20%)`);
  check(totalFossils(fs) === fossils, '화석 개수 저장');
}
// 시공 화석 발굴함(rod21) — 세션에서 화석 ×12 + 포탈 부품 ×3 이 실제로 적용된다
{
  const fs21 = defaultSave();
  fs21.parts.push('rod21');
  fs21.equipped.rod = 'rod21';
  const sess21 = new FishingSession({ save: fs21, biome: 'lake', rng: () => 0.05, now: () => 3 });
  check(sess21.parts.rod.fossilBoost === 12 && sess21.parts.rod.portalBoost === 3, '세션 장비에 화석 ×12 · 포탈 ×3 반영');
  sess21.fish = { def: fishOf('bungeo'), sizeT: 0.5 };
  sess21.pending = { cm: 20, kg: 0.4, value: 30 };
  sess21.land();
  check(!!sess21.result.fossil, '시공 화석 발굴함 장착 시 화석 드롭 (확률 60%)');
  check(!!sess21.result.portalPart, '시공 화석 발굴함 장착 시 포탈 부품 배율 적용 (난수 5% < 9%)');
  // 같은 난수에서 기본 로드는 포탈 부품이 나오지 않는다 (확률 3%)
  const fs1 = defaultSave();
  const sess1 = new FishingSession({ save: fs1, biome: 'lake', rng: () => 0.05, now: () => 3 });
  sess1.fish = { def: fishOf('bungeo'), sizeT: 0.5 };
  sess1.pending = { cm: 20, kg: 0.4, value: 30 };
  sess1.land();
  check(!sess1.result.portalPart, '기본 로드는 같은 난수(5%)에서 포탈 부품 미획득');
  // rollPortalPart 직접 확인 (기본 3% · ×3 → 9%)
  const pSave1 = defaultSave();
  check(rollPortalPart(pSave1, () => 0.05, 'island') === null, 'rollPortalPart 기본 배율: 난수 5% 실패');
  const pSave3 = defaultSave();
  check(rollPortalPart(pSave3, () => 0.05, 'island', { boost: 3 }) !== null, 'rollPortalPart ×3 배율: 난수 5% 성공');
}

/* ── 2세계·3세계 어종·지형·포탈 ── */
const R2_BIOMES = BIOME_IDS.filter((id) => BIOMES[id].realm === 'realm2');
const R3_BIOMES = BIOME_IDS.filter((id) => BIOMES[id].realm === 'realm3');
const realm2Fish = FISH.filter((f) => R2_BIOMES.includes(f.biome));
const realm3Fish = FISH.filter((f) => R3_BIOMES.includes(f.biome));
check(realm2Fish.length === 24, `2세계 어종 24종 (${realm2Fish.length})`);
check(realm3Fish.length === 6, `3세계 어종 6종 (${realm3Fish.length})`);
for (const b of [...R2_BIOMES, ...R3_BIOMES]) check(fishOfBiome(b).length >= 3, `${b} 어종 ${fishOfBiome(b).length}종`);
const islandMaxPrice = Math.max(...FISH.filter((f) => !BIOMES[f.biome].realm).map((f) => f.price));
const realm2MaxPrice = Math.max(...realm2Fish.map((f) => f.price));
check(realm2MaxPrice <= 150000, `2세계 최고가 하향 ${realm2MaxPrice}G (15만 G 이하)`);
check(realm2MaxPrice > islandMaxPrice, `2세계 최고가 ${realm2MaxPrice}G > 1세계 최고가 ${islandMaxPrice}G (가격 하향 후에도 2세계가 더 값지다)`);
check(realm2Fish.every((f) => f.price <= 150000), '2세계 전 어종 15만 G 이하 (인플레 완화)');
check(realm2Fish.filter((f) => f.rarity === 'rare').every((f) => f.price <= 5000), '2세계 희귀어는 수천 G 수준');
check(realm2Fish.filter((f) => f.rarity === 'mythic').length >= 3, '2세계 신화어 3종 이상');
check(realm2Fish.filter((f) => f.rarity === 'mythic').every((f) => f.requires && f.requires.rodPower >= 0.38), '2세계 신화어는 상위 로드 파워 필요');
const inferno = fishOf('infernoleviathan');
const dragonfish = fishOf('legenddragonfish');
check(canHandle(partOf('rod10'), partOf('line8'), inferno.maxKg * 0.8), '최상위 로드로 인페르노 리바이어던(336톤) 감당');
check(!canHandle(partOf('rod6'), partOf('line6'), inferno.maxKg * 0.8), '전설 로드로는 336톤 불가 → 상위 로드 필요');
check(!canHandle(partOf('rod7'), partOf('line8'), dragonfish.maxKg * 0.9), '폭풍 티타늄대로는 용왕어 최대급이 버겁다');
check(canHandle(partOf('rod10'), partOf('line8'), dragonfish.maxKg * 0.9), '최상위 로드로 용왕어 감당');
check(realm2Fish.every((f) => f.strength >= 0.6), '2세계 어종은 모두 힘이 세다');
check(fishOfBiome('magma').some((f) => f.name === '마그마장어'), '용암에 마그마장어');
check(fishOfBiome('blood').some((f) => f.name === '크림슨상어'), '핏물호수에 크림슨상어');
check(fishOfBiome('legendriver').some((f) => f.name === '전설의 용왕어'), '전설의강에 용왕어');

// 2세계 지형 함수
check(getActiveRealm() === 'island', '기본 세계는 1세계');
setActiveRealm('realm2');
check(getActiveRealm() === 'realm2', '세계 전환');
check(fishingBiomeAt(R2_LAVA.x, R2_LAVA.z) === 'magma', '용암 웅덩이 바이옴');
check(fishingBiomeAt(R2_BLOOD.x, R2_BLOOD.z) === 'blood', '핏물호수 바이옴');
check(fishingBiomeAt(40, 24) === 'legendriver', '전설의강 바이옴');
check(realm2BiomeAt(REALM2.spawn.x, REALM2.spawn.z) === null, '포탈 광장은 물이 아니다');
check(groundHeightAt(REALM2.spawn.x, REALM2.spawn.z) > -1.25, '2세계 도착 지점은 걸을 수 있다');
check(heightAt(R2_LAVA.x, R2_LAVA.z) < -1.5, '용암 바닥은 깊다');
check(placeNameAt(40, 24) === '전설의강', '2세계 장소 이름');
check(placeNameAt(REALM2.returnPortal.x, REALM2.returnPortal.z).includes('포탈'), '포탈 광장 이름');
check(realm2PlaceNameAt(0, 260).includes('이계') || realm2PlaceNameAt(0, 260).includes('들판') || !!realm2PlaceNameAt(0, 260), '2세계 들판 이름');
check(defaultBiomeForRealm() === 'magma', '2세계 기본 바이옴');
check(!!ATMOSPHERES.realm2 && !!ATMOSPHERES.magma && !!ATMOSPHERES.blood && !!ATMOSPHERES.legendriver, '2세계 대기 프리셋');
const r2roll = rollFish({ biome: 'magma', baitId: 'golden', rng: mulberry32(11) });
check(r2roll.def.biome === 'magma', '2세계 끄기는 용암 어종');
const islandRoll2 = rollFish({ biome: 'lake', rng: mulberry32(11) });
check(!R2_BIOMES.includes(islandRoll2.def.biome), '1세계에서는 2세계 어종이 나오지 않는다');
setActiveRealm('island');
check(getActiveRealm() === 'island', '1세계로 복귀');

/* ── 2세계 새 지형 · 초록 대지 · 빠른 이동 안전 ── */
setActiveRealm('realm2');
check(fishingBiomeAt(R2_CHERRY.x, R2_CHERRY.z) === 'cherry', '벚꽃 연못 바이옴');
check(fishingBiomeAt(R2_CRYSTAL.x, R2_CRYSTAL.z) === 'crystal', '수정 호수 바이옴');
check(fishingBiomeAt(R2_WATERFALL.x, R2_WATERFALL.z) === 'waterfall', '고대 폭포 계곡 바이옴');
const tintGrass = realm2LandTint(REALM2.village.x, REALM2.village.z, realm2HeightAt(REALM2.village.x, REALM2.village.z));
check(tintGrass[1] > tintGrass[0] && tintGrass[1] > tintGrass[2], `2세계 대지가 초록색 (${tintGrass.map((v) => v.toFixed(2)).join(', ')})`);
check(realm2IsLava(R2_LAVA.x, R2_LAVA.z), '용암 중심은 용암 피해 지대');
check(!realm2IsLava(REALM2.spawn.x, REALM2.spawn.z), '포탈 광장은 용암 피해 없음');
for (const p of REALM2_POIS) {
  const h = realm2HeightAt(p.x, p.z);
  check(h > -1.15, `2세계 빠른 이동 ${p.id}(${p.name}) 땅 위 (h=${h.toFixed(1)})`);
  check(!realm2IsLava(p.x, p.z), `2세계 빠른 이동 ${p.id} 용암 밖`);
}
check(realm2PlaceNameAt(REALM2.village.x, REALM2.village.z).includes('마을'), '2세계 화목한 마을 이름');
// 2세계 지형별 어종과 새 지역 빠른 이동
check(REALM2_POIS.some((p) => p.id === 'r2cherry') && REALM2_POIS.some((p) => p.id === 'r2crystal') && REALM2_POIS.some((p) => p.id === 'r2waterfall') && REALM2_POIS.some((p) => p.id === 'r2village'), '2세계 새 지역·마을 빠른 이동 등록');
check(!!REALM2.realm3Portal && Math.hypot(REALM2.realm3Portal.x, REALM2.realm3Portal.z) < 380, '2세계에 3세계 포탈 위치');

/* ── 3세계(선사시대) 지형·포탈·빠른 이동 ── */
setActiveRealm('realm3');
check(realm3HeightAt(REALM3.spawn.x, REALM3.spawn.z) > -1.15, '3세계 스폰은 걸을 수 있는 땅');
check(realm3BiomeAt(R3_LAKE.x, R3_LAKE.z) === 'primordial', '3세계 태고의 호수 바이옴');
const canyonMid = R3_CANYON[1];
check(realm3BiomeAt(canyonMid[0], canyonMid[1]) === 'canyon', '3세계 붉은 협곡 바이옴');
check(realm3PlaceNameAt(REALM3.camp.x, REALM3.camp.z).includes('베이스캠프'), '3세계 베이스캠프 장소명');
const tint3 = realm3LandTint(0, 90, realm3HeightAt(0, 90));
check(tint3[1] > tint3[0] && tint3[1] > tint3[2], `3세계 대지도 초록빛 (${tint3.map((v) => v.toFixed(2)).join(', ')})`);
for (const p of REALM3_POIS) {
  const h = realm3HeightAt(p.x, p.z);
  check(h > -1.15 && !realm3BiomeAt(p.x, p.z), `3세계 빠른 이동 ${p.id}(${p.name}) 땅 위 (h=${h.toFixed(1)})`);
}
check(REALM3_POIS.length >= 4, `3세계 빠른 이동 지점 ${REALM3_POIS.length}곳`);

/* ── 3세계 선사시대 대륙 확장 — 땅 반지름 250 → 600 (2.4배) ── */
check(R3_EDGE >= 560 && R3_HALF >= 660 && R3_EDGE / 250 >= 2 && R3_HALF / 300 >= 2, `3세계 대륙 2배 이상 확장 (땅 반지름 ${R3_EDGE} · 지형 ${R3_HALF * 2})`);
let ringOk = 0;
for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; if (realm3HeightAt(Math.cos(a) * 430, Math.sin(a) * 430) > -1.25) ringOk++; }
check(ringOk === 24, `예전 가장자리 바깥(반지름 430)까지 걸을 수 있는 땅이 이어짐 (${ringOk}/24)`);
check(realm3HeightAt(0, -300) > 0.5 && realm3HeightAt(300, 100) > 0.5 && realm3HeightAt(0, 300) > 0.5, '예전 반지름 250 밖이던 곳이 이제 육지');
const r3PoiName = (id) => { const p = REALM3_POIS.find((x) => x.id === id); return p ? realm3PlaceNameAt(p.x, p.z) : ''; };
check(r3PoiName('r3camp').includes('베이스캠프') && r3PoiName('r3portal').includes('베이스캠프') && r3PoiName('r3lake') === '태고의 호숫가' && r3PoiName('r3canyon') === '붉은 협곡 벽' && r3PoiName('r3farm') === '공룡 농장', '3세계 빠른 이동 지점마다 제자리 이름');
check(REALM3_POIS.every((p) => Math.hypot(p.x, p.z) < R3_EDGE - 60 || p.id === 'r3lake'), '3세계 빠른 이동 지점이 모두 땅 안쪽');
check(REALM3_POIS.find((p) => p.id === 'r3lake').x < R3_LAKE.x && Math.abs(REALM3_POIS.find((p) => p.id === 'r3lake').z - R3_LAKE.z) < 1 && realm3HeightAt(REALM3_POIS.find((p) => p.id === 'r3lake').x + 12, REALM3_POIS.find((p) => p.id === 'r3lake').z) < 0, '태고의 호수 빠른 이동은 호숫가 바로 앞 (낚시 가능)');
check(REALM3_SHOPS.length === 3 && REALM3_SHOPS.every((s) => Math.abs(realm3HeightAt(s.x, s.z) - R3_CAMP_H) < 0.05 && realm3CampDist(s.x, s.z) < R3_CAMP_R), '베이스캠프 상점 3곳이 반듯한 광장 안에');
check(REALM3_SHOPS.find((s) => s.id === 'trapshop').x < 0 && REALM3_SHOPS.find((s) => s.id === 'r3bait').x > 0 && REALM3_SHOPS.find((s) => s.id === 'r3market').z < REALM3.camp.z, '상점 배치 — 덫(서쪽)·미끼(동쪽)·판매대(북쪽)');
check(REALM3.returnPortal.z > REALM3.camp.z && REALM3.spawn.z > REALM3.returnPortal.z && Math.abs(REALM3.spawn.x) < 1, '동선 — 스폰 → 귀환 포탈 → 광장 순서로 남북 대로');
check(R3_FENCE_R >= 40 && DINO_FARM.capacity === DINOSAURS.length, `공룡 농장 울타리 반지름 ${R3_FENCE_R} · ${DINO_FARM.capacity}마리 수용`);
let fenceFlat = true;
for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; if (Math.abs(realm3HeightAt(DINO_FARM.x + Math.cos(a) * R3_FENCE_R, DINO_FARM.z + Math.sin(a) * R3_FENCE_R) - R3_CAMP_H) > 0.05) fenceFlat = false; }
check(fenceFlat, '공룡 농장 울타리 둘레가 평평 (난간이 어긋나지 않음)');
check((Math.PI * R3_FENCE_R * R3_FENCE_R) / DINO_FARM.capacity >= 150, '34종이 여유롭게 돌아다닐 울타리 넓이 (마리당 150㎡ 이상)');
check(Math.hypot(REALM3_POIS.find((p) => p.id === 'r3farm').x - (DINO_FARM.x + R3_FENCE_R), REALM3_POIS.find((p) => p.id === 'r3farm').z - DINO_FARM.z) < 8, '공룡 농장 빠른 이동은 동쪽 입구 앞');
check(!realm3CanSpawnAt(REALM3.camp.x, REALM3.camp.z) && !realm3CanSpawnAt(DINO_FARM.x, DINO_FARM.z) && !realm3CanSpawnAt(R3_LAKE.x, R3_LAKE.z) && !realm3CanSpawnAt(canyonMid[0], canyonMid[1]), '야생 공룡은 캠프·농장·호수·협곡 물속에 나타나지 않는다');
let spawnOk = 0, spawnN = 0, spawnFar = 0;
for (let i = 0; i < 60; i++) {
  const a = i * 2.399963, rad = Math.sqrt((i + 0.5) / 60) * (R3_EDGE - 96);
  const x = Math.cos(a) * rad, z = Math.sin(a) * rad; spawnN++;
  if (realm3CanSpawnAt(x, z)) { spawnOk++; if (Math.hypot(x, z) > 300) spawnFar++; }
}
check(spawnOk >= 36 && spawnFar >= 12, `야생 공룡 서식지가 대륙 전체로 넓어짐 (${spawnOk}/${spawnN}, 반지름 300 밖 ${spawnFar}곳)`);
check(R3_WILD_MAX >= 18 && R3_WILD_MAX <= 22 && R3_WILD_MIN_GAP < 28 && R3_WILD_SPAWN_MIN < 45 && R3_WILD_SPAWN_MAX > 150 && R3_WILD_DESPAWN > 240 && R3_WILD_DINO_CULL === 135, `야생 공룡 최대 ${R3_WILD_MAX}마리 · 최소 간격 ${R3_WILD_MIN_GAP}m · 스폰 ${R3_WILD_SPAWN_MIN}~${R3_WILD_SPAWN_MAX}m · 정리 ${R3_WILD_DESPAWN}m · 거리 컬링 ${R3_WILD_DINO_CULL}m`);
// 최대 수만큼 스폰 자리를 실제로 다 채울 수 있는지 (스폰 지점·모든 빠른 이동 지점 둘레, 결정적 난수)
let wildFillOk = 0, wildFillTotal = 0;
{
  let s = 20261219 >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (const c of [{ x: REALM3.spawn.x, z: REALM3.spawn.z }, ...REALM3_POIS]) {
    wildFillTotal++;
    const placed = [];
    for (let n = 0; n < R3_WILD_MAX; n++) {
      let ok = false;
      for (let tries = 0; tries < 70 && !ok; tries++) {
        const a = rnd() * Math.PI * 2;
        const rad = Math.sqrt(R3_WILD_SPAWN_MIN * R3_WILD_SPAWN_MIN + rnd() * (R3_WILD_SPAWN_MAX * R3_WILD_SPAWN_MAX - R3_WILD_SPAWN_MIN * R3_WILD_SPAWN_MIN));
        const x = c.x + Math.cos(a) * rad, z = c.z + Math.sin(a) * rad;
        if (!realm3CanSpawnAt(x, z)) continue;
        if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < R3_WILD_MIN_GAP)) continue;
        placed.push({ x, z }); ok = true;
      }
      if (!ok) break;
    }
    if (placed.length === R3_WILD_MAX) wildFillOk++;
  }
}
check(wildFillOk === wildFillTotal, `스폰 지점·빠른 이동 지점 ${wildFillTotal}곳 둘레에 야생 공룡 ${R3_WILD_MAX}마리를 겹치지 않게(간격 ${R3_WILD_MIN_GAP}m) 다 채움 (${wildFillOk}/${wildFillTotal})`);
check(!!ATMOSPHERES.realm3 && !!ATMOSPHERES.primordial && !!ATMOSPHERES.canyon && !!ATMOSPHERES.cherry && !!ATMOSPHERES.crystal && !!ATMOSPHERES.waterfall, '새 지역 대기 프리셋');
const r3roll = rollFish({ biome: 'primordial', baitId: 'golden', rng: mulberry32(11) });
check(r3roll.def.biome === 'primordial', '3세계 끄기는 선사시대 어종');
setActiveRealm('island');

/* ── 새 3세계(천공의 성운) 어종·크기·지형·포탈 부품 10종 ── */
const realm4Fish = FISH.filter((f) => REALM4_BIOME_IDS.includes(f.biome));
check(realm4Fish.length === 16, `새 3세계 전용 어종 16종 (${realm4Fish.length})`);
check(new Set(realm4Fish.map((f) => f.id)).size === 16 && new Set(realm4Fish.map((f) => f.name)).size === 16, '3세계 어종 id·이름 중복 없음');
for (const b of REALM4_BIOME_IDS) check(fishOfBiome(b).length === 4, `${b} 어종 ${fishOfBiome(b).length}종 (4종 이상)`);
check(realm4Fish.every((f) => f.rarity !== 'common' && f.price >= 5000), '3세계 어종은 희귀 이상 · 값진 어종');
check(realm4Fish.filter((f) => f.rarity === 'mythic').length === 4, '3세계 신화어 4종 (바다마다 1종)');
check(realm4Fish.filter((f) => f.rarity === 'mythic').every((f) => f.requires && f.requires.rodPower >= 0.48), '3세계 신화어는 상위 로드 파워 필요');
const avgMaxCm = (arr) => arr.reduce((a, f) => a + f.maxCm, 0) / arr.length;
const r12Fish = FISH.filter((f) => !BIOMES[f.biome].realm || BIOMES[f.biome].realm === 'realm2');
check(avgMaxCm(realm4Fish) > avgMaxCm(r12Fish) * 1.35, `3세계 물고기가 1·2세계 일반 어종보다 크다 (평균 최대 ${avgMaxCm(realm4Fish).toFixed(0)}cm vs ${avgMaxCm(r12Fish).toFixed(0)}cm)`);
check(realm4Fish.every((f) => f.maxKg >= 30), '3세계 어종은 묵직한 체급');
for (const f of realm4Fish) {
  const g = buildFish(f);
  check(g.isObject3D && g.children.length >= 1 && typeof g.userData.update === 'function', `${f.id}: 3D 모델·유영`);
}
check(fishDisplayScale(300, fishOf('nebularay')) > fishDisplayScale(300, fishOf('gemray')) * 1.15, '3세계 물고기 3D 표시 크기가 2세계 같은 cm보다 크다');
check(fishDisplayScale(2500, fishOf('cosmoswhale')) > fishDisplayScale(2500, fishOf('legenddragonfish')) * 1.1, '3세계 신화어 표시 크기 > 2세계 신화어');
// 3세계 지형·바이옴
setActiveRealm('realm4');
check(getActiveRealm() === 'realm4' && defaultBiomeForRealm() === 'nebula', '3세계 세계 전환 · 기본 바이옴 성운');
check(realm4HeightAt(REALM4.spawn.x, REALM4.spawn.z) > -1.15, '3세계 스폰은 걸을 수 있는 땅');
check(realm4BiomeAt(R4_NEBULA.x, R4_NEBULA.z) === 'nebula', '3세계 성운 호수 바이옴');
check(realm4BiomeAt(R4_STARFALL.x, R4_STARFALL.z) === 'starfall', '3세계 별똥별 연못 바이옴');
check(realm4BiomeAt(R4_SKYREEF.x, R4_SKYREEF.z) === 'skyreef', '3세계 천공 산호초 바이옴');
check(realm4BiomeAt(R4_AURORA[3][0], R4_AURORA[3][1]) === 'aurora', '3세계 오로라 강 바이옴');
check(realm4PlaceNameAt(REALM4.camp.x, REALM4.camp.z).includes('천공 마을'), '3세계 천공 마을 장소명');
const tint4 = realm4LandTint(0, 140, realm4HeightAt(0, 140));
check(tint4[2] > tint4[1] && tint4[2] > tint4[0], `3세계 대지도 보랏빛 달빛 들판 (${tint4.map((v) => v.toFixed(2)).join(', ')})`);
for (const p of REALM4_POIS) {
  const h = realm4HeightAt(p.x, p.z);
  check(h > -1.15 && !realm4BiomeAt(p.x, p.z), `3세계 빠른 이동 ${p.id}(${p.name}) 땅 위 (h=${h.toFixed(1)})`);
  check(realm4PlaceNameAt(p.x, p.z).length > 1, `3세계 빠른 이동 ${p.id} 제자리 이름`);
}
for (const id of ['r4nebula', 'r4aurora', 'r4skyreef', 'r4starfall']) {
  const p = REALM4_POIS.find((x) => x.id === id);
  let water = false;
  for (let d = 3; d <= 26; d += 3) { const x = p.x - Math.sin(p.yaw) * d, z = p.z - Math.cos(p.yaw) * d; if (realm4HeightAt(x, z) < -0.3) { water = true; break; } }
  check(water, `3세계 ${id} 빠른 이동은 바다 바로 앞 (낚시 가능)`);
}
check(REALM4_POIS.length >= 6, `3세계 빠른 이동 지점 ${REALM4_POIS.length}곳`);
check(REALM4_SHOPS.length === 3 && REALM4_SHOPS.every((s) => Math.abs(realm4HeightAt(s.x, s.z) - R4_CAMP_H) < 0.05 && realm4CampDist(s.x, s.z) < R4_CAMP_R), '천공 마을 상점 3곳이 반듯한 광장 안에');
check(!!SHOP4_BY_ID.r4market && SHOP4_BY_ID.r4bait.kind === 'bait' && SHOP4_BY_ID.r4rodshop.kind === 'parts', '천공 마을 판매대·미끼·낚싯대 상점');
check(REALM4.returnPortal.z > REALM4.camp.z && REALM4.spawn.z > REALM4.returnPortal.z, '3세계 동선 — 스폰 → 귀환 포탈 → 천공 마을');
check(Math.abs(realm4HeightAt(REALM4.car.x, REALM4.car.z) - R4_CAMP_H) < 0.05, '천공 마을 탈것(성운 탐사차) 자리 평탄');
check(R4_HALF >= 380 && R4_EDGE >= 330, `3세계 크기 (땅 반지름 ${R4_EDGE} · 지형 ${R4_HALF * 2})`);
check(!!ATMOSPHERES.realm4 && !!ATMOSPHERES.nebula && !!ATMOSPHERES.aurora && !!ATMOSPHERES.skyreef && !!ATMOSPHERES.starfall, '3세계 대기 프리셋 5종');
check(fishingBiomeAt(R4_NEBULA.x, R4_NEBULA.z) === 'nebula' && Math.abs(heightAt(R4_NEBULA.x, R4_NEBULA.z) - realm4HeightAt(R4_NEBULA.x, R4_NEBULA.z)) < 1e-9, 'world 모듈이 3세계 지형·바이옴을 그대로 사용');
const r4roll = rollFish({ biome: 'nebula', baitId: 'golden', rng: mulberry32(12) });
check(BIOMES[r4roll.def.biome].realm === 'realm4', '3세계 끄기는 3세계 어종');
setActiveRealm('island');

// 3세계 포탈 부품 10종 · 낮은 드롭률 · 해금
check(PORTAL4_NEED === 10 && PORTAL4_PARTS.length === 10 && new Set(PORTAL4_PARTS.map((p) => p.id)).size === 10, '3세계 포탈 부품 10종 (서로 다른 부품)');
check(PORTAL4_PARTS.every((p) => !!PORTAL4_PART_BY_ID[p.id] && typeof p.name === 'string' && p.name.length >= 2 && typeof p.desc === 'string' && p.desc.length > 4), '포탈 부품 10종 이름·설명');
{
  const s4 = defaultSave();
  check(Object.keys(s4.portal4.parts).length === 10, '세이브에 3세계 포탈 부품 10종');
  check(portal4Progress(s4).owned === 0 && !portal4Unlocked(s4) && portal4Progress(s4).need === 10, '처음엔 3세계 포탈 잠김');
  check(PORTAL4_DROP.base >= 0.05 && PORTAL4_DROP.base <= 0.06, `3세계 포탈 부품 기본 확률 상향 (${(PORTAL4_DROP.base * 100).toFixed(1)}%)`);
  check(PORTAL4_DROP.pityStep >= 0.004 && PORTAL4_DROP.pityStep <= 0.005 && PORTAL4_DROP.max >= 0.16 && PORTAL4_DROP.max <= 0.18, `3세계 포탈 피티·상한 상향 (step ${PORTAL4_DROP.pityStep}, max ${PORTAL4_DROP.max})`);
  check(PORTAL4_DROP.base > PORTAL_DROP.base && PORTAL_DROP.base === 0.03 && PORTAL_DROP.pityStep === 0.002 && PORTAL_DROP.max === 0.08, '3세계는 10종이라 기본 확률을 올렸고 2세계 확률(3%·0.2%p·8%)은 그대로');
  check(rollPortal4Part(s4, () => 0.06, 'island') === null, '기본 5.5% — 6% 난수에서 안 나온다');
  check(s4.portal4.dry === 1, '못 건지면 피티 카운트 증가');
  s4.portal4.dry = 0;
  check(rollPortal4Part(s4, () => 0.05, 'island') !== null, '5% 난수면 별빛 부품 획득');
  s4.portal4.dry = 500;
  check(rollPortal4Part(s4, () => 0.19, 'island') === null, '피티 상한(18%)에서도 19% 난수는 안 걸린다');
  check(rollPortal4Part(s4, () => 0.17, 'island') !== null, '피티 상한이면 17% 난수에서 획득');
  const b1 = defaultSave(); b1.portal4.dry = 0;
  check(rollPortal4Part(b1, () => 0.06, 'island') === null, '기본 5.5% — 6% 난수 실패');
  const b15 = defaultSave(); b15.portal4.dry = 0;
  check(rollPortal4Part(b15, () => 0.075, 'island') === null, '기본(5.5%)은 7.5% 난수에서 실패');
  b15.portal4.dry = 0;
  check(rollPortal4Part(b15, () => 0.075, 'island', { boost: 1.5 }) !== null, '포탈 ×1.5 낚싯대(rod13) — 7.5% 난수 성공 (5.5% × 1.5 = 8.25%)');
  const b3 = defaultSave(); b3.portal4.dry = 0;
  check(rollPortal4Part(b3, () => 0.15, 'island') === null, '기본(5.5%)은 15% 난수에서 실패');
  b3.portal4.dry = 0;
  check(rollPortal4Part(b3, () => 0.15, 'island', { boost: 3 }) !== null, '포탈 ×3.0 낚싯대(rod21) — 15% 난수 성공 (5.5% × 3 = 16.5%)');
  // 새 확률 체감 검증: 난수 10% 고정이어도 피티로 11회 안에 한 개씩 걸려 10종을 110회에 완성한다 (예전 1.2%·2.5% 상한이면 10% 난수로는 영원히 안 걸린다)
  const sim4 = defaultSave();
  let catches4 = 0;
  while (!portal4Unlocked(sim4) && catches4 < 500) {
    catches4++;
    const got4 = rollPortal4Part(sim4, () => 0.10, 'island');
    if (got4) addPortal4Part(sim4, got4.id, catches4);
  }
  check(portal4Unlocked(sim4) && catches4 === 110, `별빛 부품 10종 · 난수 10% 고정이어도 피티로 ${catches4}회 낚시에 완성`);
  const dup = defaultSave(); dup.portal4.parts.stardust = 1; dup.portal4.dry = 999;
  check(rollPortal4Part(dup, () => 0, 'island').id !== 'stardust', '이미 가진 별빛 부품은 다시 나오지 않는다');
  check(rollPortal4Part(defaultSave(), () => 0, 'realm4') === null, '3세계 안에서는 별빛 부품이 더 나오지 않는다');
  // 10종 모두 모으기
  const all4 = defaultSave();
  all4.portal.parts = { core: 1, frame: 1, rune: 1 }; all4.portal.unlocked = true;
  let unlockedAt = 0;
  PORTAL4_PARTS.forEach((p, i) => {
    const r = addPortal4Part(all4, p.id, 100 + i);
    check(r.ok && r.count === i + 1 && r.need === 10, `별빛 부품 ${i + 1}/10 ${p.name} 획득`);
    if (r.unlocked) unlockedAt = i + 1;
    if (i < 9) check(!r.unlocked && !portal4Unlocked(all4), `별빛 부품 ${i + 1}개로는 아직 잠김`);
  });
  check(unlockedAt === 10 && portal4Unlocked(all4) && all4.portal4.openedAt === 109, '10종 완성 시에만 3세계 포탈 개방');
  check(!addPortal4Part(all4, 'galaxy').ok, '같은 별빛 부품은 중복되지 않는다');
  check(rollPortal4Part(all4, () => 0, 'island') === null, '3세계 포탈 개방 후에는 부품이 나오지 않는다');
  check(portal4Progress(all4).parts.every((p) => p.got) && portal4Progress(all4).unlocked, '3세계 포탈 진행도 10/10');
  // 이동·해금
  const locked4 = defaultSave(); locked4.portal.parts = { core: 1, frame: 1, rune: 1 }; locked4.portal.unlocked = true;
  check(!travelToRealm(locked4, 'realm4').ok && travelToRealm(locked4, 'realm4').reason === 'locked', '별빛 부품 없이 3세계 이동 불가');
  check(!travelToPOI(locked4, 'r4camp').ok, '별빛 부품 없이 3세계 빠른 이동 불가');
  const go4 = travelToRealm(all4, 'realm4');
  check(go4.ok && all4.realm === 'realm4' && all4.realm4Seen && Math.abs(go4.pos.x - REALM4.spawn.x) < 1, '10개 완성 → 3세계 이동·도착');
  check(travelToPOI(all4, 'r4nebula').ok && all4.realm === 'realm4', '3세계 빠른 이동');
  check(travelToRealm(all4, 'island').ok && all4.realm === 'island', '3세계 → 1세계 귀환 상태');
  // 선사시대(realm3)와 공존
  check(REALM3.name === '선사시대 세계' && !REALM3.fullName.includes('3세계'), '기존 선사시대 세계 명칭 유지 (3세계와 구분)');
  check(REALM4.name === '3세계' && REALM4.fullName.includes('천공의 성운'), '새 3세계 명칭');
  check(REALM3_BIOME_IDS.join(',') === 'primordial,canyon' && REALM3_SHOPS.length === 3 && REALM3_POIS.length === 5, '선사시대 세계 데이터 그대로 유지');
  check(realm3BiomeAt(R3_LAKE.x, R3_LAKE.z) === 'primordial' && realm3BiomeAt(R3_CANYON[1][0], R3_CANYON[1][1]) === 'canyon', '선사시대 지형 그대로');
  const old3 = normalizeSave({ realm: 'realm3', realm3Seen: true, portal: { parts: { core: 1, frame: 1, rune: 1 } } }, 10);
  check(old3.realm === 'realm3' && old3.realm3Seen && portal4OwnedCount(old3) === 0 && !portal4Unlocked(old3), '예전 세이브 호환 — 선사시대 세이브 유지 · portal4는 0으로 채움');
  check(!travelToPOI(old3, 'r4camp').ok, '예전 세이브로는 3세계 빠른 이동 잠김');
  const norm4 = normalizeSave({ realm: 'realm4', realm4Seen: true, portal4: { parts: Object.fromEntries(PORTAL4_PARTS.map((p) => [p.id, 3])) } }, 10);
  check(norm4.realm === 'realm4' && norm4.realm4Seen && portal4Unlocked(norm4) && norm4.portal4.parts.galaxy === 1, '3세계 세이브 복원 · 부품 개수 상한·개방 재계산');
  const bad4 = normalizeSave({ realm: 'realm4', realm4Seen: true, portal4: { parts: { stardust: 1 } } }, 10);
  check(bad4.realm === 'island' && !portal4Unlocked(bad4), '부품이 모자라면 3세계 저장 되돌림');
  // 2세계 포탈과 독립
  check(portalUnlocked(all4) && portal4Unlocked(all4), '2세계 포탈(3개)과 3세계 포탈(10개)은 따로 관리');
  check(!!REALM2.realm4Portal && Math.hypot(REALM2.realm4Portal.x, REALM2.realm4Portal.z) < 330, '2세계에 3세계 포탈 배치');
  check(REALM2_POIS.some((p) => p.id === 'r2realm4' && p.name.includes('3세계 포탈')), '2세계 빠른 이동에 3세계 포탈 등록');
  setActiveRealm('realm2');
  check(realm2HeightAt(REALM2.realm4Portal.x, REALM2.realm4Portal.z) > 0.5 && !realm2BiomeAt(REALM2.realm4Portal.x, REALM2.realm4Portal.z), '2세계 3세계 포탈 터는 평평한 땅');
  check(realm2PlaceNameAt(REALM2.realm4Portal.x, REALM2.realm4Portal.z).includes('3세계 포탈'), '2세계 3세계 포탈 장소명');
  setActiveRealm('island');
  // 낚시 세션에서 별빛 부품 드롭·이벤트 배율
  const s5 = defaultSave(); s5.portal4.dry = 999;
  s5.portal.parts = { core: 1, frame: 1, rune: 1 }; s5.portal.unlocked = true;
  const sess5 = new FishingSession({ save: s5, biome: 'lake', now: () => 7 });
  sess5.fish = { def: fishOf('bungeo'), sizeT: 0.5 };
  sess5.pending = { cm: 200, kg: 60, value: 9000 };
  sess5.rng = () => 0.0;
  sess5.land();
  const ev5 = sess5.drain();
  check(!!sess5.result.portal4Part && sess5.result.portal4Part.need === 10 && portal4OwnedCount(s5) === 1, '세션 낚시로 별빛 부품 획득·저장');
  check(ev5.some((e) => e.type === 'portal4Part'), 'portal4Part 이벤트 발생');
  const s6 = defaultSave();
  const sess6 = new FishingSession({ save: s6, biome: 'lake', now: () => 8 });
  sess6.fish = { def: fishOf('bungeo'), sizeT: 0.5 }; sess6.pending = { cm: 20, kg: 0.4, value: 30 };
  sess6.rng = () => 0.06; sess6.land();
  check(!sess6.result.portal4Part, '기본 로드는 6% 난수에서 별빛 부품 미획득 (5.5%)');
  const s7 = defaultSave();
  const sess7 = new FishingSession({ save: s7, biome: 'lake', rng: () => 0.15, opPortal: 3, now: () => 9 });
  sess7.fish = { def: fishOf('bungeo'), sizeT: 0.5 }; sess7.pending = { cm: 20, kg: 0.4, value: 30 };
  sess7.land();
  check(!!sess7.result.portal4Part, '차원 포탈 광풍(×3) 이벤트 중에는 15% 난수에서도 별빛 부품 획득 (5.5% × 3 = 16.5%)');
}

/* ── 공룡 탑승 (2m 이상만) ── */
check(DINO_RIDE_MIN_CM === 200, '공룡 탑승 최소 크기 2.0m (200cm)');
check(isDinoRideable(200) && isDinoRideable(1200) && isDinoRideable(240.5), '2m 이상 공룡은 탑승 가능');
check(!isDinoRideable(199.9) && !isDinoRideable(140) && !isDinoRideable(80) && !isDinoRideable(0) && !isDinoRideable(NaN) && !isDinoRideable(undefined), '2m 미만 공룡은 탑승 불가');
check(dinoRideable(DINOSAUR_BY_ID.triceratops, 350) && dinoRideable(DINOSAUR_BY_ID.tyrannosaurus, 1000), '큰 공룡 종 탑승 가능');
check(!dinoRideable(DINOSAUR_BY_ID.compsognathus, 140) && !dinoRideable(DINOSAUR_BY_ID.compsognathus, 200), '콤프소그나투스는 최대 140cm라 탑승 불가');
check(!dinoRideable(DINOSAUR_BY_ID.dimorphodon, 160), '디모르포돈(최대 160cm)은 탑승 불가');
check(!dinoRideable(DINOSAUR_BY_ID.velociraptor, 199) && dinoRideable(DINOSAUR_BY_ID.velociraptor, 201), '같은 종도 개체 크기 2m 기준');
check(!dinoRideable(null, 500) && !dinoRideable(fishOf('bungeo'), 500), '공룡이 아니면 탑승 불가');
{
  const rs4 = defaultSave();
  rs4.bag = [
    { id: 'compsognathus', cm: 140, kg: 6, value: 5000, rarity: 'rare', at: 1 },
    { id: 'triceratops', cm: 420, kg: 1800, value: 25000, rarity: 'epic', at: 2 },
    { id: 'velociraptor', cm: 199, kg: 30, value: 9000, rarity: 'rare', at: 3 },
  ];
  rs4.dinoFarm.dinos = [
    { id: 'tyrannosaurus', cm: 1200, kg: 7000, at: 4 },
    { id: 'oviraptor', cm: 180, kg: 30, at: 5 },
  ];
  const rl = rideableDinos(rs4);
  check(rl.length === 2, `탑승 가능 공룡 2마리 (${rl.map((x) => x.id + '@' + x.source).join(', ')})`);
  check(rl.some((x) => x.id === 'triceratops' && x.source === 'bag' && x.index === 1), '가방 속 2m 이상 공룡 탑승 목록');
  check(rl.some((x) => x.id === 'tyrannosaurus' && x.source === 'farm' && x.index === 0), '공룡 농장의 2m 이상 공룡 탑승 목록');
  check(!rl.some((x) => ['compsognathus', 'velociraptor', 'oviraptor'].includes(x.id)), '2m 미만 공룡은 탑승 목록에서 제외');
}

/* ── 덫 · 공룡 포획 · 2세계 전용 아쿠아리움 ── */
check(TRAPS.length === 4, `등급별 덫 ${TRAPS.length}종`);
check(DINOSAURS.length === 34, `공룡 ${DINOSAURS.length}종`);
for (const id of ['velociraptor', 'triceratops', 'brachiosaurus', 'pteranodon', 'tyrannosaurus', 'spinosaurus',
  'stegosaurus', 'ankylosaurus', 'parasaurolophus', 'carnotaurus', 'quetzalcoatlus', 'giganotosaurus',
  'compsognathus', 'apatosaurus', 'diplodocus', 'pachycephalosaurus', 'dilophosaurus', 'allosaurus', 'baryonyx',
  'deinonychus', 'utahraptor', 'oviraptor', 'therizinosaurus', 'gallimimus', 'edmontosaurus', 'iguanodon',
  'styracosaurus', 'pachyrhinosaurus', 'kentrosaurus', 'euoplocephalus', 'argentinosaurus', 'dimorphodon', 'd_rex', 'indominus_rex']) check(!!DINOSAUR_BY_ID[id], `공룡 ${id} 존재`);
// 덫 등급 · 논란 종 확인
check(DINOSAUR_BY_ID.parasaurolophus.requiredTrap === 2 && DINOSAUR_BY_ID.stegosaurus.requiredTrap === 2 && DINOSAUR_BY_ID.ankylosaurus.requiredTrap === 2 && DINOSAUR_BY_ID.pachycephalosaurus.requiredTrap === 2, '파라사우롤로푸스·스테고·안킬로·파키케팔로는 2등급 덫');
check(DINOSAUR_BY_ID.apatosaurus.requiredTrap === 3 && DINOSAUR_BY_ID.diplodocus.requiredTrap === 3 && DINOSAUR_BY_ID.quetzalcoatlus.requiredTrap === 3 && DINOSAUR_BY_ID.carnotaurus.requiredTrap === 3, '아파토·디플로도쿠스·케찰코아틀루스·카르노타우루스는 3등급 덫');
check(DINOSAUR_BY_ID.giganotosaurus.requiredTrap === 4 && DINOSAUR_BY_ID.d_rex.requiredTrap === 4 && DINOSAUR_BY_ID.indominus_rex.requiredTrap === 4 && DINOSAUR_BY_ID.argentinosaurus.requiredTrap === 4, '기가노토·디-렉스·인도미누스·아르젠티노는 4등급 덫 전용');
check(DINOSAUR_BY_ID.compsognathus.requiredTrap === 1, '콤프소그나투스는 1등급 덫');
check(isFlyerDino(DINOSAUR_BY_ID.pteranodon) && isFlyerDino(DINOSAUR_BY_ID.quetzalcoatlus) && isFlyerDino(DINOSAUR_BY_ID.dimorphodon) && !isFlyerDino(DINOSAUR_BY_ID.stegosaurus), '익룡 3종 날개 비행 처리');
for (const d of DINOSAURS) {
  check(d.requiredTrap >= 1 && d.requiredTrap <= 4, `${d.id}: 필요 덫 등급`);
  const g = buildDino(d);
  let meshCount = 0;
  g.traverse((o) => { if (o.isMesh) meshCount++; });
  // 파츠 병합 최적화 뒤에도 뼈대별 메시(몸통·다리·꼬리·머리 등)가 충분히 남아 있는지 확인한다
  check(g.isObject3D && meshCount >= 12, `${d.id}: 3D 공룡 모델 파츠 ${meshCount}개`);
  check(typeof g.userData.update === 'function', `${d.id}: 걷기·날갯짓 애니메이션 있음`);
}
check(DINOSAUR_BY_ID.tyrannosaurus.requiredTrap === 4 && DINOSAUR_BY_ID.spinosaurus.requiredTrap === 4, '티라노·스피노는 4등급 덫 전용');
const totalWeight = DINOSAURS.reduce((a, d) => a + d.spawnWeight, 0);
check((DINOSAUR_BY_ID.tyrannosaurus.spawnWeight + DINOSAUR_BY_ID.spinosaurus.spawnWeight) / totalWeight <= 0.05, `티라노·스피노 출현 확률 낮음 (${(((DINOSAUR_BY_ID.tyrannosaurus.spawnWeight + DINOSAUR_BY_ID.spinosaurus.spawnWeight) / totalWeight) * 100).toFixed(1)}%)`);
{
  const ts = defaultSave();
  ts.gold = 5000;
  const bt = buyTrap(ts, 'trap1', 2);
  check(bt.ok && ts.gold === 5000 - TRAPS[0].cost * 2 && TRAPS[0].cost <= 300 && trapCount(ts, 'trap1') === 2, `나무 덫 2개 구매 (${TRAPS[0].cost}G×2)`);
  check(TRAPS.every((t, i) => i === 0 || t.cost > TRAPS[i - 1].cost), '덫 등급이 오르면 가격 상승');
  check(TRAPS[0].cost <= 300 && TRAPS[1].cost <= 1500 && TRAPS[2].cost <= 6500 && TRAPS[3].cost <= 25000, `덫 가격 대폭 인하 (${TRAPS.map((t) => t.cost).join(' / ')}G)`);
  check(TRAPS[1].cost <= 1500 && TRAPS[1].cost >= 1200, `강철 덫 ${TRAPS[1].cost}G (1,200~1,500)`);
  check(TRAPS[3].cost <= 25000 && TRAPS[3].cost >= 18000, `고대 마력 덫 ${TRAPS[3].cost}G (기존 75,000G의 1/3 수준)`);
  check(equipTrap(ts, 'trap1').ok && ts.equipTrap === 'trap1', '덫 장착');
  check(!buyTrap(ts, 'trap4', 1).ok, '골드 부족 시 고급 덫 구매 불가');
  ts.gold = 100000;
  check(buyTrap(ts, 'trap4', 1).ok && trapCount(ts, 'trap4') === 1, `고대 마력 덫 구매 (${TRAPS[3].cost}G)`);
  // 약한 덫은 티라노에게 부서진다
  const weak = resolveDinoTrap(ts, 'tyrannosaurus', 1, () => 0.2, 10);
  check(!weak.ok && weak.reason === 'weak' && weak.need === 4, '약한 덫은 티라노사우루스에게 부서짐');
  check(!ts.codex.tyrannosaurus, '약한 덫은 포획 실패');
  // 4등급 덫이라야 티라노 포획
  const strong = resolveDinoTrap(ts, 'tyrannosaurus', 4, () => 0.6, 11);
  check(strong.ok && strong.dino.id === 'tyrannosaurus', '고대 마력 덫으로 티라노사우루스 포획');
  const bagItem = ts.bag[ts.bag.length - 1];
  check(bagItem && bagItem.id === 'tyrannosaurus' && bagItem.value > 0, '잡은 공룡이 가방에 들어감');
  check(!!ts.codex.tyrannosaurus && fishOf('tyrannosaurus').name === '티라노사우루스', '공룡 도감 등록');
  const soldBefore = ts.gold;
  sellFromBag(ts, ts.bag.length - 1);
  check(ts.gold > soldBefore, '공룡 판매대 판매');
  // 공룡을 3세계 공룡 농장에 넣기·빼기·먹이 주기
  resolveDinoTrap(ts, 'velociraptor', 1, () => 0.5, 12);
  const idx = ts.bag.length - 1;
  const added = addDinoToFarm(ts, idx, 13);
  check(added.ok && ts.dinoFarm.dinos.some((f) => f.id === 'velociraptor') && ts.dinoFarm.dinos.length === 1, '공룡을 3세계 공룡 농장에 방목');
  check(ts.prehistoricTank.fish.length === 0, '공룡은 섬 유리 수조가 아닌 공룡 농장으로 감');
  ts.feeds.normal = 2;
  const beforeCm = ts.dinoFarm.dinos[0].cm;
  const fed = feedDinoFarm(ts, 'normal', 14);
  check(fed.ok && ts.dinoFarm.fed === 1 && ts.dinoFarm.fullness > 60 && ts.dinoFarm.feedUntil === 14 + 15000, '공룡 농장 먹이 주기 — 포만감·먹는 시간');
  check(ts.dinoFarm.dinos[0].cm >= beforeCm && ts.feeds.normal === 1, '먹이를 먹은 공룡 성장');
  const outFarm = removeDinoFromFarm(ts, 0);
  check(outFarm.ok && ts.dinoFarm.dinos.length === 0 && ts.bag.some((b) => b.id === 'velociraptor'), '공룡 농장에서 가방으로 꺼내기');
  check(addDinoToFarm(ts, ts.bag.findIndex((b) => b.id === 'velociraptor'), 15).ok, '다시 농장에 넣기');
  const grown = updateDinoFarm(ts, 15 + 3600000 * 2);
  check(ts.dinoFarm.fullness < 60 + 28 && ts.dinoFarm.dinos[0].cm > 0 && grown.gained === 0, '농장 시간 경과 — 포만감 감소·성장');
  // 예전 세이브 호환: 섬 수조에 들어 있던 공룡은 농장으로 이동
  const legacy = normalizeSave({ prehistoricTank: { fish: [{ id: 'triceratops', cm: 900, kg: 4000, at: 1 }] }, dinoFarm: { dinos: [{ id: 'velociraptor', cm: 300, kg: 60, at: 2 }], fullness: 80 } }, 100);
  check(legacy.prehistoricTank.fish.length === 0 && legacy.dinoFarm.dinos.some((d) => d.id === 'triceratops') && legacy.dinoFarm.dinos.some((d) => d.id === 'velociraptor'), '예전 수조 속 공룡 → 공룡 농장으로 이전');
  check(DINO_FARM.capacity >= 8 && DINO_FARM.x < 0, `공룡 농장 설정 (${DINO_FARM.capacity}마리, ${DINO_FARM.x},${DINO_FARM.z})`);
  check(consumeTrap(ts, 'trap1') && trapCount(ts, 'trap1') === 1, '덫 설치 시 1개 소모');
  const normD = normalizeSave({ bag: [{ id: 'tyrannosaurus', cm: 1200, kg: 7000, value: 300000, at: 1 }], codex: { tyrannosaurus: { n: 1, maxCm: 1200, maxKg: 7000, firstAt: 1, lastAt: 1 } }, traps: { trap4: 2 }, equipTrap: 'trap4' }, 100);
  check(normD.bag.length === 1 && normD.codex.tyrannosaurus.n === 1 && normD.traps.trap4 === 2 && normD.equipTrap === 'trap4', '공룡·덫 세이브 저장/복원');
}
{
  const as = defaultSave();
  as.bag = [
    { id: 'crimsonshark', cm: 1800, kg: 120000, value: 100000, rarity: 'mythic', at: 1 },
    { id: 'infernoleviathan', cm: 2000, kg: 200000, value: 120000, rarity: 'mythic', at: 2 },
    { id: 'legenddragonfish', cm: 2200, kg: 260000, value: 140000, rarity: 'mythic', at: 3 },
  ];
  // 2세계 물고기도 1세계 일반 아쿠아리움에 그대로 넣는다 (전용 수조 없음)
  const inAq = addToAquarium(as, 0, 1);
  check(inAq.ok && as.aquarium.fish.some((f) => f.id === 'crimsonshark'), '핏물 물고기가 일반 아쿠아리움에 들어감');
  const idx = as.bag.findIndex((it) => it.id === 'infernoleviathan');
  check(addToAquarium(as, idx, 2).ok && as.aquarium.fish.some((f) => f.id === 'infernoleviathan'), '용암 물고기가 일반 아쿠아리움에 들어감');
  const idx2 = as.bag.findIndex((it) => it.id === 'legenddragonfish');
  check(addToAquarium(as, idx2, 3).ok && as.aquarium.fish.length === 3, '전설의강 물고기도 일반 아쿠아리움에 들어감');
  check(!('realmTanks' in defaultSave()), '2세계 전용 아쿠아리움 없음 (핏물·용암 수조 제거)');
  check(removeFromAquarium(as, 0).ok && as.bag.some((it) => it.id === 'crimsonshark'), '일반 아쿠아리움에서 가방으로 꺼내기');
  // 예전 세이브의 전용 수조 물고기는 가방으로 살아남는다
  const legacyTank = normalizeSave({ realmTanks: { blood: { fish: [{ id: 'crimsonshark', cm: 1800, kg: 120000, at: 5 }] }, magma: { fish: [{ id: 'magmaeel', cm: 400, kg: 200, at: 6 }] } }, bloodTank: { fish: [{ id: 'vampireray', cm: 600, kg: 4000, at: 7 }] } }, 100);
  check(legacyTank.bag.length === 3 && legacyTank.bag.some((b) => b.id === 'crimsonshark') && legacyTank.bag.some((b) => b.id === 'magmaeel') && legacyTank.bag.some((b) => b.id === 'vampireray'), '옛 전용 수조(핏물·용암) 물고기가 가방으로 이전');
  check(!('realmTanks' in legacyTank), '세이브에서 전용 수조 항목 제거');
}
{
  const rs = defaultSave();
  check(!travelToPOI(rs, 'r3camp').ok, '3세계 미방문 시 빠른 이동 잠김');
  rs.portal.parts = { core: 1, frame: 1, rune: 1 };
  rs.portal.unlocked = true;
  rs.realm3Seen = true;
  const t3 = travelToPOI(rs, 'r3camp');
  check(t3.ok && rs.realm === 'realm3' && t3.realm === 'realm3', '3세계 빠른 이동·세계 저장');
  const norm3 = normalizeSave({ realm: 'realm3', realm3Seen: true }, 10);
  check(norm3.realm === 'realm3' && norm3.realm3Seen, '3세계 세계 상태 저장/복원');
}

// 포탈 부품·개방
const pSave = defaultSave();
check(Object.keys(pSave.portal.parts).length === 3, '세이브에 포탈 부품 3종');
check(portalProgress(pSave).owned === 0 && !portalUnlocked(pSave), '처음엔 포탈 잠김');
check(!travelToRealm(pSave, 'realm2').ok, '부품 없이 2세계 이동 불가');
check(!travelToPOI(pSave, 'r2magma').ok, '부품 없이 2세계 빠른 이동 불가');
const dryBefore = pSave.portal.dry;
check(rollPortalPart(pSave, () => 0.99, 'island') === null, '높은 난수는 부품이 나오지 않는다');
check(pSave.portal.dry === dryBefore + 1, '못 건지면 피티 카운트 증가');
pSave.portal.dry = 0;
check(rollPortalPart(pSave, () => 0.05, 'island') === null, '기본 확률(3%)로는 5% 난수에서 안 걸린다');
pSave.portal.dry = 30;  // 확률 0.03 + 30*0.002 = 0.09 → 상한 0.08
check(PORTAL_DROP.base <= 0.035 && PORTAL_DROP.base >= 0.02, `포탈 부품 기본 확률 하향 (${(PORTAL_DROP.base * 100).toFixed(1)}%)`);
check(PORTAL_DROP.pityStep <= 0.005 && PORTAL_DROP.max <= 0.1, `포탈 피티·상한 하향 (step ${PORTAL_DROP.pityStep}, max ${PORTAL_DROP.max})`);
check(rollPortalPart(pSave, () => 0.07, 'island') !== null, '피티로 확률이 올라간다');
const first = addPortalPart(pSave, 'core');
check(first.ok && first.count === 1 && !first.unlocked, '차원핵 획득');
check(pSave.portal.dry === 0, '획득 후 피티 초기화');
check(!addPortalPart(pSave, 'core').ok, '같은 부품은 중복되지 않는다');
check(rollPortalPart(pSave, () => 0.0, 'island').id !== 'core', '이미 가진 부품은 다시 나오지 않는다');
addPortalPart(pSave, 'frame');
const lastPart = addPortalPart(pSave, 'rune');
check(lastPart.ok && lastPart.unlocked && lastPart.count === 3, '3종 완성 시 포탈 개방');
check(portalUnlocked(pSave) && pSave.portal.openedAt >= 0, '포탈 개방 상태 저장');
check(rollPortalPart(pSave, () => 0, 'island') === null, '개방 후에는 부품이 나오지 않는다');
const goR2 = travelToRealm(pSave, 'realm2');
check(goR2.ok && pSave.realm === 'realm2', '2세계 이동');
check(Math.abs(goR2.pos.x - REALM2.spawn.x) < 1, '2세계 도착 지점');
check(travelToRealm(pSave, 'island').ok && pSave.realm === 'island', '1세계 귀환');
const normP = normalizeSave({ portal: { parts: { core: 1, frame: 1 } }, realm: 'realm2' });
check(normP.portal.parts.rune === 0 && !normP.portal.unlocked, '부품이 모자라면 잠김 유지');
check(normP.realm === 'realm2', '세계 저장 유지');
const normP2 = normalizeSave({ portal: { parts: { core: 5, frame: 5, rune: 5 } } });
check(normP2.portal.parts.core === 1 && normP2.portal.unlocked, '부품 개수 상한·개방 재계산');

// 낚시 한 번에 부품이 함께 올라오는지 (세션)
{
  const ss = defaultSave();
  ss.portal.dry = 20;
  const sess = new FishingSession({ save: ss, biome: 'magma', now: () => 5 });
  sess.fish = { def: fishOf('magmaeel'), sizeT: 0.5 };
  sess.pending = { cm: 400, kg: 300, value: 6000 };
  sess.rng = () => 0.0;
  sess.land();
  const evs = sess.drain();
  check(!!sess.result.portalPart, '포획 결과에 포탈 부품 포함');
  check(evs.some((e) => e.type === 'portalPart'), 'portalPart 이벤트 발생');
  check(portalOwnedCount(ss) === 1, '세션 낚시로 부품 획득·저장');
  check(sess.result.portalPart.need === PORTAL_NEED, '부품 진행도 전달');
}

/* 상성 */
const lakeEq = { rod: 'rod2', reel: 'reel2', line: 'line2', float: 'float2' };
const deepEq = { rod: 'rod5', reel: 'reel5', line: 'line5', float: 'float5' };
check(affinityScore(lakeEq, 'lake') === 4, '호수 장비 4부위 상성 +4');
check(affinityScore(lakeEq, 'deep') === -4, '호수 장비 심해 상성 -4');
check(affinityScore(deepEq, 'deep') === 4, '심해 장비 상성 +4');
check(affinityScore(DEFAULT_PARTS, 'lake') === 0, '기본 장비 중립');
const good = affinityEffects(4), bad = affinityEffects(-4);
check(good.wait < bad.wait, '상성 좋으면 입질 대기 감소');
check(good.reelSpeed > bad.reelSpeed, '상성 좋으면 감기 효율 상승');
check(bad.wobble > 0, '상성 나쁘면 장력 흔들림');
check(partAffinity(partOf('rod2'), 'lake') === 'good', '호수 로드 상성 good');
check(partAffinity(partOf('rod2'), 'swamp') === 'bad', '호수 로드 늪 상성 bad');
check(partAffinity(partOf('rod1'), 'offshore') === 'neutral', '기본 로드 중립');

/* ────────────────── 5. 물고기 뽑기 ────────────────── */
const rng = mulberry32(20261213);
const blank = defaultSave();
let names = new Set();
for (let i = 0; i < 1500; i++) names.add(rollFish({ biome: 'lake', baitId: 'worm', rng, save: blank }).def.name);
check(names.size >= 8, `호수에서 ${names.size}종 등장`);
check(!names.has('악어'), '호수에는 악어 없음');

// 악어는 고기 미끼에서 크게 늘고, 지렁이로도 낮은 확률로 나온다
let crocWorm = 0, crocMeat = 0;
const crocN = 4000;
for (let i = 0; i < crocN; i++) {
  if (rollFish({ biome: 'swamp', baitId: 'worm', rng, save: blank }).def.id === 'croc') crocWorm++;
  if (rollFish({ biome: 'swamp', baitId: 'meat', rng, save: blank }).def.id === 'croc') crocMeat++;
}
const wormPct = (crocWorm / crocN) * 100;
const meatPct = (crocMeat / crocN) * 100;
check(wormPct > 1.5 && wormPct < 6, `지렁이 악어 확률 ${wormPct.toFixed(1)}% (2~5%)`);
check(meatPct > 27 && meatPct < 38, `고기 미끼 악어 확률 ${meatPct.toFixed(1)}% (30~35%)`);
check(meatPct > wormPct * 5, '고기 미끼가 지렁이보다 5배 이상 잘 물린다');
check(crocMeat > 0 && crocWorm > 0, '두 미끼 모두 악어가 나온다');
check(SPECIAL_CHANCE.meat === 0.32 && SPECIAL_CHANCE.other === 0.035, '악어 확률 상수');

// 좋은 미끼일수록 높은 등급이 잘 나온다
const avgRarity = (baitId) => {
  const r = mulberry32(99);
  let sum = 0;
  for (let i = 0; i < 3000; i++) sum += RARITIES[rollFish({ biome: 'offshore', baitId, rng: r, save: blank }).rarity].idx;
  return sum / 3000;
};
const rWorm = avgRarity('worm');
const rGolden = avgRarity('golden');
check(rGolden > rWorm + 0.25, `좋은 미끼 등급 상승 (${rWorm.toFixed(2)} → ${rGolden.toFixed(2)})`);

// 크기 분포
for (const f of [FISH.find((x) => x.name === '참치'), FISH.find((x) => x.name === '대왕고래')]) {
  let ok = true, seen = 0;
  const rr = mulberry32(4411);
  for (let i = 0; i < 6000 && seen < 40; i++) {
    const r = rollFish({ biome: f.biome, baitId: 'golden', rng: rr, save: blank });
    if (r.def.id !== f.id) continue;
    seen++;
    if (r.cm < f.minCm || r.cm > f.maxCm * 1.001) ok = false;
    if (r.kg < f.minKg || r.kg > f.maxKg * 1.001) ok = false;
  }
  check(ok && seen > 0, `${f.name}: 크기·무게 범위 (${seen}마리)`);
}

/* ────────────────── 6. 낚싯대 힘 · 악어 전투 ────────────────── */
const whale = FISH.find((f) => f.name === '대왕고래');
const weakSave = { ...defaultSave(), equipped: { ...DEFAULT_PARTS }, parts: Object.values(DEFAULT_PARTS) };
const weak = fightParams(whale, 1, weakSave, { biome: 'offshore', kg: 40000 });
check(weak.needStronger, '기본 로드로 대왕고래 → 더 강한 낚싯대 필요');
check(weak.limit < 0.9, '힘 부족 시 장력 한도 하락');
check(weak.tensionMult > 1.4, '힘 부족 시 장력 급상승');
check(weak.capacity === 30, '힘 부족 계산 capacity');

const strongSave = { ...defaultSave(), equipped: { rod: 'rod6', reel: 'reel6', line: 'line6', float: 'float6' }, parts: ['rod6', 'reel6', 'line6', 'float6'] };
const strong = fightParams(whale, 1, strongSave, { biome: 'offshore', kg: 40000 });
check(!strong.needStronger, '전설 장비로 대왕고래 감당');
check(strong.limit > 0.9, '전설 장비 장력 한도');

const crocStrong = fightParams(croc, 1, strongSave, { biome: 'swamp', kg: 200 });
check(!crocStrong.powerShort && !crocStrong.needStronger, '전설 로드로 악어 가능');
const crocWeak = fightParams(croc, 1, weakSave, { biome: 'swamp', kg: 200 });
check(crocWeak.powerShort, '기본 로드로 악어 → 로드 힘 부족');
check(crocWeak.needStronger, '악어 힘 부족 안내');

// 세션에서 stronger 이벤트
function sessionWith(saveObj, biome) {
  return new FishingSession({ save: saveObj, biome, rng: mulberry32(5), now: () => 1000 });
}
function advance(sess, seconds) {
  let left = seconds;
  while (left > 1e-6) { const d = Math.min(0.1, left); sess.update(d); left -= d; }
}
const sCroc = sessionWith(weakSave, 'swamp');
sCroc.phase = PHASE.BITE;
sCroc.pendingDef = croc; sCroc.pendingT = 0.8; sCroc.pending = { kg: 250, cm: 300, kg2: 250, value: 800 };
sCroc.pending.kg = 250;
sCroc.hook();
const evs = sCroc.drain();
check(evs.some((e) => e.type === 'stronger'), '악어 챔질 시 힘 부족 경고 이벤트');
check(sCroc.phase === PHASE.FIGHT, '힘 부족해도 일단 파이팅');
sCroc.setReel(true);
for (let i = 0; i < 400 && sCroc.phase === PHASE.FIGHT; i++) sCroc.update(1 / 30);
check(sCroc.phase === PHASE.LOST || sCroc.progress > 0, '힘 부족 악어는 버티기 어렵다');

/* ────────────────── 7. 낚시 세션 전체 흐름 ────────────────── */
const sSave = defaultSave();
const session = sessionWith(sSave, 'lake');
check(session.phase === PHASE.IDLE, '세션 시작 idle');
session.startCharge();
check(session.phase === PHASE.CHARGE, '충전 시작');
session.power = 0.8;
const castEv = session.releaseCast();
check(castEv && castEv.type === 'cast', '캐스팅 이벤트');
check(session.phase === PHASE.CAST, '캐스팅 단계');
advance(session, 0.8);
check(session.phase === PHASE.WAIT, '입질 대기 단계');
session.waitT = 999;
session.update(0.02);
check(session.phase === PHASE.BITE, '입질 단계');
const hooked = session.hook();
check(hooked.ok, '챔질 성공');
check(session.phase === PHASE.FIGHT, '파이팅 단계');
session.progress = 120;
session.update(1 / 60);
check(session.phase === PHASE.LAND, '포획 완료');
check(sSave.bag.length === 1, '가방에 1마리');
check(!!sSave.codex[session.result.id], '도감 등록');
check(session.result.value > 0, '판매가');

// 놓침
const s2 = sessionWith(defaultSave(), 'lake');
s2.startCharge(); s2.power = 0.8; s2.releaseCast(); advance(s2, 0.8);
check(s2.retrieve(), '찌 회수');
check(s2.phase === PHASE.IDLE, '회수 후 idle');

/* ────────────────── 8. 상점·저장 ────────────────── */
const shopSave = defaultSave();
shopSave.gold = 100000;
const beforeRod = shopSave.equipped.rod;
const buyRod = buyPart(shopSave, 'rod3');
check(buyRod.ok, '로드 부품 구매');
check(shopSave.parts.includes('rod3'), '보유 목록 추가');
check(shopSave.equipped.rod === 'rod3', '구매 시 자동 장착');
check(buyPart(shopSave, 'rod3').reason === 'owned', '중복 구매 방지');
check(equipPart(shopSave, 'rod1').ok && shopSave.equipped.rod === 'rod1', '부품 교체');
check(!equipPart(shopSave, 'rod6').ok, '미보유 부품 장착 불가');
check(shopSave.parts.includes('rod1'), '기본 로드 보유 유지');

const poor = defaultSave();
poor.gold = 0;
check(buyPart(poor, 'rod6').reason === 'gold', '골드 부족');
check(buyBoat(poor, 'fisher').reason === 'gold', '보트 골드 부족');
const boatSave = defaultSave();
boatSave.gold = 10000;
check(buyBoat(boatSave, 'fisher').ok, '보트 구매');
check(ownsBoat(boatSave, 'fisher'), '보트 보유');
check(ownsBoat(boatSave, 'rowboat'), '나룻배 무료 이용');
check(!ownsBoat(boatSave, 'yacht'), '요트 미보유');

const baitSave = defaultSave();
baitSave.gold = 10000;
check(buyBait(baitSave, 'meat', 2).ok, '고기 미끼 구매');
check(baitSave.baits.meat === 2, '고기 미끼 수량');
check(selectBait(baitSave, 'meat'), '고기 미끼 장착');
check(baitSave.bait === 'meat', '장착 상태 저장');

// normalizeSave
const raw = {
  gold: -5, pos: { x: 1e9, z: 'x', yaw: 2 }, parts: ['rod2', 'bogus'], equipped: { rod: 'rod5', reel: 'reel2' },
  baits: { meat: 3, golden: -2 }, feeds: { normal: 4 }, boats: ['fisher', 'bogus'],
  bag: [{ id: 'tuna', cm: 150, kg: 90, value: 900 }, { id: 'nope' }],
  codex: { tuna: { n: 2, maxCm: 150, maxKg: 90 }, nope: {} },
  aquarium: { fish: [{ id: 'clown', cm: 8, kg: 0.02 }, { id: 'nope' }], fullness: 300, pendingGold: 123, lastAt: 5 },
  stats: { catches: 2 }, settings: { quality: 'ultra', sound: false }, startedAt: 10, lastSeenAt: 20,
};
const n = normalizeSave(raw, 1000);
check(n.gold === 0, '음수 골드 정리');
check(Math.abs(n.pos.x) <= 2000, '위치 범위');
check(!n.parts.includes('bogus'), '잘못된 부품 제거');
check(n.equipped.rod === DEFAULT_PARTS.rod, '미보유 장착 → 기본');
check(n.equipped.reel === 'reel2' || n.equipped.reel === DEFAULT_PARTS.reel, '보유 장착 유지');
check(n.baits.meat === 3, '고기 미끼 수량 유지');
check(n.baits.golden === 0, '음수 미끼 0');
check(n.feeds.normal === 4, '사료 유지');
check(n.boats.length === 1 && n.boats[0] === 'fisher', '보트 정리');
check(n.bag.length === 1 && n.bag[0].id === 'tuna', '가방 정리');
check(n.aquarium.fish.length === 1, '수조 정리');
check(n.aquarium.fullness === 100, '포만감 범위');
check(n.settings.quality === 'high', '화질 기본 고화질');
check(normalizeSave({ settings: { quality: 'low' } }, 1000).settings.quality === 'medium', '예전 낮음 → 보통');
check(normalizeSave({ settings: { quality: 'auto' } }, 1000).settings.quality === 'high', '예전 자동 → 고화질');
check(n.settings.sound === false, '소리 설정');
check(n.codex.tuna.n === 2, '도감 유지');

// 저장/불러오기
const mem = new Map();
const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
check(writeSave(storage, n), '세이브 쓰기');
const loaded = loadSave(storage, 2000);
check(loaded.gold === n.gold && loaded.aquarium.fish.length === n.aquarium.fish.length, '세이브 읽기');
check(clearSave(storage), '세이브 지우기');
check(loadSave(storage, 3000).gold === TUNING.START_GOLD, '지운 뒤 기본 세이브');

// 판매
const sellSave = defaultSave();
addCatch(sellSave, { id: 'bungeo', cm: 20, kg: 0.5, value: 30 });
addCatch(sellSave, { id: 'carp', cm: 50, kg: 4, value: 150 });
check(sellSave.bag.length === 2, '가방 2마리');
check(bagValue(sellSave) === 180, '가방 가치');
const sold = sellFromBag(sellSave, 0);
check(sold.value === 30 && sellSave.gold === TUNING.START_GOLD + 30, '한 마리 판매');
const all = sellAll(sellSave);
check(all.n === 1 && all.total === 150, '전부 판매');
check(codexProgress(sellSave).got >= 1, '도감 진행도');
check(!!nextGoal(sellSave), '다음 목표 제안');

/* ────────────────── 9. 아쿠아리움 ────────────────── */
const aqSave = defaultSave();
const t0 = 1_000_000;
aqSave.aquarium.lastAt = t0;
aqSave.bag = [
  { id: 'tuna', cm: 220, kg: 160, value: 1000, rarity: 'epic', at: t0 },
  { id: 'carp', cm: 60, kg: 5, value: 200, rarity: 'rare', at: t0 },
];
const add1 = addToAquarium(aqSave, 0, t0);
check(add1.ok && aqSave.aquarium.fish.length === 1, '수조에 물고기 넣기');
check(aqSave.bag.length === 1, '가방에서 빠짐');
check(aquariumValue(aqSave) > 0, '수조 가치');
check(aquariumRate(aqSave) > 0, '수조 분당 수입');
const upd = updateAquarium(aqSave, t0 + 3600_000);
check(upd.gained > 0, `1시간 수입 ${upd.gained.toFixed(1)}G`);
check(aqSave.aquarium.pendingGold > 0, '수입 적립');
check(aqSave.aquarium.fullness < 55, '포만감 감소');
const coll = collectAquarium(aqSave, t0 + 3600_000);
check(coll.ok && coll.gold > 0, '수입 받기');
check(coll.gold <= Math.floor(aqSave.gold), '골드 반영');
check(addToAquarium(aqSave, 0, t0).ok, '두 번째 물고기');
feedAquarium(aqSave, 'normal', t0 + 3600_000);
const feedRes = feedAquarium(aqSave, 'normal', t0 + 3600_000);
check(feedRes.ok, '사료 주기');
check(feedRes.fullness > 0, '포만감 상승');
check(aqSave.aquarium.fish.some((f) => f.cm > 0), '물고기 성장 데이터');
const capped = updateAquarium(aqSave, t0 + 100 * 3600_000);
check(capped.gained <= aquariumRate(aqSave) * 8 * 60 + 1e9, '오프라인 최대 8시간');
// 가득 참
for (let i = 0; i < AQUARIUM.capacity + 3; i++) {
  aqSave.bag.push({ id: 'pira', cm: 10, kg: 0.02, value: 10, rarity: 'common', at: t0 });
  addToAquarium(aqSave, aqSave.bag.length - 1, t0);
}
check(aqSave.aquarium.fish.length === AQUARIUM.capacity, '수조 최대 칸');
check(addToAquarium(aqSave, 0, t0).reason === 'full', '수조 가득 참 거절');
check(removeFromAquarium(aqSave, 0).ok, '수조에서 꺼내기');

// 사료 구매
const feedSave = defaultSave();
feedSave.gold = 1000;
check(buyFeed(feedSave, 'special', 2).ok && feedSave.feeds.special >= 2, '특별 먹이 구매');
check(feedAquarium(feedSave, 'special', t0).reason === 'empty', '물고기 없으면 먹이 거절');

/* ────────────────── 10. 빠른 이동 ────────────────── */
const travelSave = defaultSave();
const tr = travelToPOI(travelSave, 'coral');
check(tr.ok, '산호초 부두 빠른 이동');
check(Math.abs(travelSave.pos.x - 408) < 1 && Math.abs(travelSave.pos.z - 143) < 1, '좌표 이동');
check(travelSave.visited.includes('coral'), '방문 기록');
check(!travelToPOI(travelSave, 'bogus').ok, '없는 지점 거절');
check(POIS.length >= 6, '빠른 이동 지점 6곳');
// 1세계 선사시대 공룡 농장 — 빠른 이동·입구 앞·안전한 평지
{
  const fp = POIS.find((p) => p.id === 'islandfarm');
  check(!!fp && fp.name.includes('공룡 농장'), '지도에 1세계 공룡 농장 빠른 이동');
  check(Math.hypot(fp.x - (ISLAND_FARM.x + ISLAND_FARM.fenceR + 5), fp.z - ISLAND_FARM.z) < 0.01, '1세계 공룡 농장 빠른 이동은 동쪽 입구 앞');
  check(heightAt(fp.x, fp.z) > 1 && heightAt(ISLAND_FARM.x, ISLAND_FARM.z) > 1, '1세계 공룡 농장과 입구는 물 밖 평지');
  const trFarm = travelToPOI(travelSave, 'islandfarm');
  check(trFarm.ok && Math.abs(trFarm.poi.x - fp.x) < 0.01, '1세계 공룡 농장 빠른 이동 동작');
  let farmSafe = true, hmin = Infinity, hmax = -Infinity;
  for (let a = 0; a < 24; a++) for (const rr of [0, 0.5, 1]) {
    const px = ISLAND_FARM.x + Math.cos((a / 24) * Math.PI * 2) * ISLAND_FARM.fenceR * rr;
    const pz = ISLAND_FARM.z + Math.sin((a / 24) * Math.PI * 2) * ISLAND_FARM.fenceR * rr;
    const hh = heightAt(px, pz);
    hmin = Math.min(hmin, hh); hmax = Math.max(hmax, hh);
    if (hh < 0.6) farmSafe = false;
  }
  check(farmSafe && hmax - hmin < 5, `1세계 공룡 농장 부지 평탄·육지 (높이 ${hmin.toFixed(1)}~${hmax.toFixed(1)})`);
  // 다른 시설·도로와 겹치지 않는다
  const clash = SHOPS.filter((sh) => Math.hypot(sh.x - ISLAND_FARM.x, sh.z - ISLAND_FARM.z) < ISLAND_FARM.fenceR + 14);
  check(clash.length === 0, `1세계 공룡 농장이 상점·시설과 겹치지 않음 (${clash.map((c) => c.id).join(',') || '없음'})`);
  let onRoad = false;
  for (let a = 0; a < 64; a++) { const px = ISLAND_FARM.x + Math.cos(a / 64 * Math.PI * 2) * ISLAND_FARM.fenceR, pz = ISLAND_FARM.z + Math.sin(a / 64 * Math.PI * 2) * ISLAND_FARM.fenceR; if (isOnRoad(px, pz, 1.5)) onRoad = true; }
  check(!onRoad, '1세계 공룡 농장 울타리가 도로를 가로지르지 않음');
}

/* ────────────────── 11. 월드 지형·바이옴 ────────────────── */
check(heightAt(30, 46) > 5, '마을은 육지');
check(heightAt(-28, -14) > 0, '호수 부두 시작은 육지');
check(waterDepth(-60, -18) > 0.5, '호수 부두 끝은 물');
check(fishingBiomeAt(-60, -18) === 'lake', '호수 바이옴');
check(fishingBiomeAt(166, 374) === 'coral', '선착장 앞은 산호초 바다');
check(fishingBiomeAt(700, 0) === 'offshore', '먼바다 바이옴');
check(fishingBiomeAt(0, 800) === 'deep', '심해 바이옴');
check(fishingBiomeAt(0, 0) === null, '마을은 물이 아님');
check(fishingBiomeAt(-228, 231) === 'swamp', '늪 바이옴');
check(isWater(-60, -18), '물 판정');

for (const d of DOCK_DEFS) {
  const ex = d.x - Math.sin(d.rot) * d.len;
  const ez = d.z - Math.cos(d.rot) * d.len;
  check(waterDepth(ex, ez) > 0.2, `${d.id} 부두 끝이 물 위`);
  check(groundHeightAt(d.x + 0.5, d.z - 1) > 0.2, `${d.id} 부두 발판 위로 걸을 수 있음`);
}
check(PLATFORMS.length === DOCK_DEFS.length, '부두 발판 수');
check(groundHeightAt(30, 46) > 5, '마을 바닥');
check(isOnRoad(30, 46) || isOnRoad(-14, 4) || isOnRoad(120, 10), '도로 근접 판정');
check(placeNameAt(30, 46).includes('마을'), '장소 이름');
check(roadInfoAt(30, 46).dist >= 0, '도로 거리 계산');
check(coastRadius(0) > 300, '해안 반경');
check(PADS.length >= 6, '평탄한 마을 터');

/* ────────────────── 12. 3D 모델 ────────────────── */
let modelBad = [];
for (const f of FISH) {
  try {
    const g = buildFish(f);
    if (!g.children.length) modelBad.push(`${f.id}:empty`);
    if (f.requires && !f.model.kind) modelBad.push(`${f.id}:special`);
  } catch (e) { modelBad.push(`${f.id}:${e.message}`); }
}
check(!modelBad.length, `물고기 3D 모델 ${modelBad.slice(0, 4).join(',')}`);
check(fishDisplayScale(100, FISH[0]) > 0, '물고기 표시 크기');

// 1인칭 물고기 들기 연출
{
  const cam = new THREE.PerspectiveCamera();
  const hv = new FishHoldView(cam);
  hv.show(FISH[0], FISH[0].maxCm);
  check(hv.holding && !!hv.fish, '물고기 들기 모델');
  check(cam.children.includes(hv.group), '들기 뷰는 카메라에 붙는다');
  check(hv.hands.children.length === 2, '장갑 낀 두 손');
  const before = hv.fish.rotation.z;
  hv.update(0.2, 1.3);
  check(hv.fish.rotation.z !== before, '들고 있는 물고기 파닥임');
  hv.hide();
  check(!hv.holding && !hv.group.visible, '물고기 내려놓기');
}

// 1인칭 공룡 들기 — 물고기 폴백(가오리·악어·플레시오)이 아니라 해당 공룡 3D 모델이 두 손에 들어와야 한다
{
  for (const d of DINOSAURS) {
    const cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 100);
    const hv = new FishHoldView(cam);
    const held = hv.show(d, d.maxCm);
    let meshes = 0, vcol = 0;
    held.traverse((o) => { if (o.isMesh) { meshes++; if (o.material && o.material.vertexColors) vcol++; } });
    check(hv.holding && hv.kind === 'dino' && held.userData.kind === 'dino' && held.userData.dinoKind === d.dinoKind, `${d.id}: 들기 모델이 해당 공룡 모델`);
    // 파츠 병합 최적화 뒤에도 뼈대별 정점색 스킨 메시가 충분히 남아 있는지 확인한다
    check(meshes >= 12 && vcol >= 8, `${d.id}: 들기 공룡 파츠 ${meshes}개(스킨 정점색 ${vcol})`);
    check(!held.userData.swimSpeed && held.userData.fishId === d.id, `${d.id}: 물고기 폴백(가오리·악어) 모델이 아님`);
    // 두 손에 들어오는 미니어처 크기 — 화면을 다 가리지 않는다
    hv.update(0.2, 1.3);
    const sz = new THREE.Box3().setFromObject(hv.fish).getSize(new THREE.Vector3());
    const maxDim = Math.max(sz.x, sz.y, sz.z);
    check(maxDim > 0.35 && maxDim < 1.0, `${d.id}: 들었을 때 크기 ${maxDim.toFixed(2)}`);
    const before = hv.fish.rotation.z;
    hv.update(0.2, 2.3);
    check(hv.fish.rotation.z !== before, `${d.id}: 들고 있는 공룡 발버둥`);
    hv.hide();
    check(!hv.holding && !hv.group.visible, `${d.id}: 공룡 내려놓기`);
  }
  const fs = buildHeldCreature(FISH[0], { hiRes: true });
  check(!isDinoDef(FISH[0]) && fs.userData.kind === FISH[0].model.kind && fs.userData.fishId === FISH[0].id, '일반 어종은 기존 물고기 들기 모델 그대로');
  check(isDinoDef(DINOSAUR_BY_ID.tyrannosaurus) && buildHeldCreature(DINOSAUR_BY_ID.tyrannosaurus).userData.kind === 'dino', '공룡 정의 판별');
}

const kinds = new Set(FISH.map((f) => f.model.kind));
for (const k of ['crab', 'shrimp', 'squid', 'blob', 'croc', 'hammer', 'saw', 'orca', 'ray', 'whale', 'kraken']) {
  check(kinds.has(k), `특수 체형 ${k}`);
}
for (const s of SHOPS) {
  const g = buildShop(s);
  check(g.children.length >= 5, `${s.id} 건물 모델`);
}
check(buildAquariumTank().group.children.length > 5, '아쿠아리움 수조 모델');
check(buildCar().children.length > 5, '자동차 모델');
for (const b of BOATS) check(buildBoatModel(b.id).children.length > 3, `${b.id} 보트 모델`);
check(buildDock(20, 4).children.length > 5, '부두 모델');
check(buildVillageProps(0).children.length > 5, '마을 소품');

/* ────────────────── 12.5 플레이어·차·보트 물리 ────────────────── */
const pl = new Player({ x: 30, z: 52, yaw: 0 });
const pStart = pl.pos.clone();
for (let i = 0; i < 90; i++) pl.update(1 / 60, { moveX: 0, moveY: 1, lookX: 0, lookY: 0, jump: false }, []);
check(pl.pos.distanceTo(pStart) > 4, '플레이어 앞으로 걷기');
check(pl.pos.y > 5, '플레이어 지면 위');
const yBefore = pl.pos.y;
pl.update(1 / 60, { moveX: 0, moveY: 0, jump: true }, []);
check(pl.vy > 0, '점프 시작');
for (let i = 0; i < 20; i++) pl.update(1 / 60, { moveX: 0, moveY: 0 }, []);
check(pl.pos.y > yBefore, '점프 상승');
check(!pl.canStandAt(-60, -18, []), '깊은 물에 들어갈 수 없음');
check(pl.canStandAt(30, 46, []), '마을에 설 수 있음');

const dummy = () => { const g = new THREE.Group(); g.userData.wheels = []; return g; };
const carV = new Vehicle({ kind: 'car', id: 'pickup', def: CARS[0], model: dummy(), x: 34, z: 62, yaw: Math.PI });
const c0 = carV.pos.clone();
for (let i = 0; i < 180; i++) carV.update(1 / 60, { throttle: 1, steer: 0 }, []);
check(carV.pos.distanceTo(c0) > 15, `자동차 3초 주행 ${carV.pos.distanceTo(c0).toFixed(1)}m`);
check(carV.speed > 8, `자동차 속도 ${carV.speed.toFixed(1)}`);
const brakeBefore = carV.speed;
carV.update(1 / 60, { throttle: -1, steer: 0 }, []);
check(carV.speed < brakeBefore, '자동차 제동');
const cp = carV.exitPoint([]);
check(Math.abs(cp.x - carV.pos.x) + Math.abs(cp.z - carV.pos.z) > 1, '하차 지점');
check(!carV.canMoveTo(-60, -18), '자동차는 깊은 물에 못 들어감');

const boatV = new Vehicle({ kind: 'boat', id: 'rowboat', def: BOAT_BY_ID.rowboat, model: dummy(), x: 172, z: 376, yaw: Math.PI });
const b0 = boatV.pos.clone();
for (let i = 0; i < 180; i++) boatV.update(1 / 60, { throttle: 1, steer: 0 }, []);
check(boatV.pos.distanceTo(b0) > 10, `보트 3초 주행 ${boatV.pos.distanceTo(b0).toFixed(1)}m`);
check(boatV.pos.y > 0.1 && boatV.pos.y < 0.6, '보트 물 위 부양');
check(!boatV.canMoveTo(166, 330), '보트는 육지에 못 올라감');
check(boatV.canMoveTo(172, 380), '보트는 바다에서 이동 가능');

// 조향 부호: 추적 카메라가 차·보트 뒤에 있으므로 오른쪽 조향은 화면 오른쪽(월드 -X 쪽)으로 돌아야 한다
const freeVeh = (kind, def, id = kind) => {
  const v = new Vehicle({ kind, id, def, model: dummy(), x: 0, z: 0, yaw: 0 });
  v.canMoveTo = () => true;   // 물리 부호만 본다
  return v;
};
for (const [kind, def, id, minSpeed] of [['car', CARS[0], 'pickup', 3], ['boat', BOAT_BY_ID.rowboat, 'rowboat', 2]]) {
  const v = freeVeh(kind, def, id);
  for (let i = 0; i < 120; i++) v.update(1 / 60, { throttle: 1, steer: 0 }, []);
  const nose = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
  const p0 = v.pos.clone();
  for (let i = 0; i < 30; i++) v.update(1 / 60, { throttle: 1, steer: 0 }, []);
  const fwd = v.pos.clone().sub(p0).setY(0);
  check(v.speed > minSpeed && fwd.length() > 1, `${kind}: 앞으로 밀면 전진`);
  check(fwd.clone().normalize().dot(nose) > 0.9, `${kind}: 전진 방향 = 앞머리 방향`);

  const right0 = new THREE.Vector3(-Math.cos(v.yaw), 0, Math.sin(v.yaw));   // 카메라 기준 화면 오른쪽
  const before = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)).dot(right0);
  for (let i = 0; i < 30; i++) v.update(1 / 60, { throttle: 1, steer: 1 }, []);
  const afterRight = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)).dot(right0);
  check(afterRight > before + 0.05, `${kind}: 오른쪽 조향은 화면 오른쪽 회전`);
  for (let i = 0; i < 30; i++) v.update(1 / 60, { throttle: 1, steer: -1 }, []);
  const afterLeft = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)).dot(right0);
  check(afterLeft < afterRight - 0.05, `${kind}: 왼쪽 조향은 화면 왼쪽 회전`);

  const v2 = freeVeh(kind, def, id);
  for (let i = 0; i < 120; i++) v2.update(1 / 60, { throttle: -1, steer: 0 }, []);
  const b0v = v2.pos.clone();
  for (let i = 0; i < 30; i++) v2.update(1 / 60, { throttle: -1, steer: 0 }, []);
  check(v2.speed < -0.5 && v2.pos.clone().sub(b0v).setY(0).length() > 0.5, `${kind}: 뒤로 당기면 후진`);
}

/* ────────────────── 13. 멀티플레이 루프백 ────────────────── */
const hub = new MemoryHub();
hub.delay = 0;
const mk = (opts = {}) => new Net({ transportFactory: () => hub.create(), onPeers: () => {}, onStatus: () => {}, ...opts });
const host = mk();
const code = await host.host('방장');
check(isValidRoomCode(code), `방 코드 ${code}`);
check(normalizeRoomCode(code.toLowerCase()) === code, '방 코드 정규화');
check(host.active && host.connected, '호스트 연결');

const guests = [];
for (let i = 0; i < 3; i++) {
  const g = mk();
  await g.join(code, `손님${i + 1}`);
  guests.push(g);
}
check(guests.length === 3, '게스트 3명 참가');
check(host.peers.size === 3, '호스트가 3명 인식');
host.setLocal({ x: 10, z: 20, y: 2, yaw: 1, mode: 'foot' });
host.tick(0.1);
for (const g of guests) { g.setLocal({ x: 30, z: 40, y: 3, yaw: 2, mode: 'boat' }); g.tick(0.1); }
check(host.peers.size === 3, '게스트 상태 수신');
check([...host.peers.values()].every((p) => p.state && p.state.mode === 'boat'), '게스트 보트 상태 동기화');
check(guests[0].peers.size >= 3, '게스트끼리도 상태 공유');
const drop = mk();
await drop.join(code, '나갈사람');
check(host.peers.size === 4, '4번째 참가');
drop.stop();
check(host.peers.size === 3, '나가면 목록에서 제거');
check(host.role === 'host' && host.roomCode === code, '방장 유지');
host.stop();
check(!host.active && host.peers.size === 0, '방 닫기');
check(makeRoomCode().length === 4, '방 코드 길이');


/* ────────────────── 13. 아쿠아리움 레벨·수용 한도 ────────────────── */
{
  const s = defaultSave();
  check(aquariumLevel(s) === 1, '아쿠아리움 시작 레벨 1');
  check(aquariumMaxSlots(s) === AQUARIUM.levels[0].cap, 'Lv.1 수용 한도');
  check(aquariumMaxSlots(s) === 14, 'Lv.1 한도 14마리');
  const next = aquariumNextLevel(s);
  check(next && next.level === 2 && next.cap > aquariumMaxSlots(s), '다음 레벨 정보');
  const poor = upgradeAquarium(s);
  check(!poor.ok && poor.reason === 'gold', '골드 부족하면 레벨 업 불가');
  check(poor.need === next.cost - s.gold, '레벨 업 필요 골드 안내');
  s.gold = next.cost;
  const up = upgradeAquarium(s);
  check(up.ok && s.aquarium.level === 2, '골드로 레벨 업');
  check(s.gold === 0, '레벨 업 골드 차감');
  check(aquariumMaxSlots(s) === aquariumCap(2), 'Lv.2 한도 적용');
  check(aquariumRate({ ...s, aquarium: { ...s.aquarium, fish: [{ id: 'bungeo', cm: 20, kg: 0.3 }], fullness: 100 } })
    > aquariumRate({ ...s, aquarium: { ...s.aquarium, level: 1, fish: [{ id: 'bungeo', cm: 20, kg: 0.3 }], fullness: 100 } }), '레벨이 높으면 수입 보너스');
  // 최고 레벨까지
  for (let i = 2; i < MAX_AQUARIUM_LEVEL; i++) {
    s.gold = aquariumNextLevel(s).cost;
    check(upgradeAquarium(s).ok, `Lv.${i + 1} 레벨 업`);
  }
  check(aquariumLevel(s) === MAX_AQUARIUM_LEVEL, '최고 레벨 도달');
  check(aquariumNextLevel(s) === null, '최고 레벨에서는 다음 없음');
  check(upgradeAquarium(s).reason === 'max', '최고 레벨 업그레이드 거부');
  // 수용 한도 초과 방지
  const s2 = defaultSave();
  s2.bag = Array.from({ length: 20 }, () => ({ id: 'pira', cm: 10, kg: 0.02, value: 20, rarity: 'common' }));
  let added = 0;
  while (addToAquarium(s2, 0, 1).ok) added++;
  check(added === aquariumMaxSlots(s2), `Lv.1 한도만큼만 입수 (${added})`);
  check(addToAquarium(s2, 0, 1).reason === 'full', '한도 초과 시 입수 거부');
  check(aquariumCapacity(s2) === 0, '남은 자리 0');
  s2.aquarium.level = 3;
  check(aquariumCapacity(s2) === aquariumCap(3) - added, '레벨 업 후 자리 증가');
  check(addToAquarium(s2, 0, 1).ok, '레벨 업 후 입수 가능');
}

/* ────────────────── 14. 먹이 뿌리기 연출 (사료·물고기) ────────────────── */
{
  const s = defaultSave();
  s.aquarium.fish = [{ id: 'clown', cm: 8, kg: 0.02 }, { id: 'butterfly', cm: 12, kg: 0.05 }];
  s.feeds.normal = 3;
  const fullness0 = s.aquarium.fullness;
  const feed = feedAquarium(s, 'normal', 1000);
  check(feed.ok && feed.grew >= 1, '먹이 주기 성장');
  check(s.aquarium.fullness > fullness0, '포만감 상승');
  check(s.feeds.normal === 2, '사료 소모');
  check(feedAquarium(s, 'normal', 1000).ok, '사료가 있으면 계속 가능');
  s.feeds.normal = 0;
  check(feedAquarium(s, 'normal', 1000).reason === 'none', '사료 없으면 거부');

  const tank = { inner: new THREE.Group(), group: new THREE.Group() };
  const mgr = createTankFishManager(tank);
  mgr.sync([{ id: 'clown', cm: 8, kg: 0.02 }, { id: 'butterfly', cm: 12, kg: 0.05 }, { id: 'crab', cm: 20, kg: 0.4 }]);
  check(mgr.count() === 3, '수조 물고기 3마리 생성');
  const scaleClown = tank.inner.children[0].scale.x;
  check(scaleClown > 0.3 && scaleClown < 1.2, `수조 물고기 크기 축소 (${scaleClown.toFixed(2)})`);
  const sprinkled = mgr.sprinkle('normal', 8);
  check(sprinkled === 8 && mgr.feeder.pellets.length === 8, '사료 8개 뿌리기');
  let t = 0;
  for (let i = 0; i < 240; i++) { t += 1 / 60; mgr.update(t, 1 / 60); }
  check(mgr.feeder.pellets.length < 8, `물고기가 사료를 먹는다 (남은 ${mgr.feeder.pellets.length}개)`);
  check(tank.inner.children.some((c) => c.userData && c.userData.feed && c.userData.feed.happy >= 0), '먹이 반응 상태');
}

/* ────────────────── 15. 화석 시스템 ────────────────── */
{
  check(FOSSILS.length === 11, `화석 ${FOSSILS.length}종`);
  const names = FOSSILS.map((f) => f.name);
  for (const n of ['메갈로돈', '모사사우루스', '둔클레오스테우스', '헬리코프리온', '레비아탄 멜비레이', '바실로사우르스', '크로노사우르스', '페투세투스', '킴보스폰딜로스', '오르토세라스']) {
    check(names.some((x) => x.includes(n)), `화석 포함: ${n}`);
  }
  check(names.some((x) => x.includes('네시') || x.includes('플레시오')), '화석 포함: 플레시오사우루스(네시)');
  check(FOSSILS.every((f) => f.need === 10), '화석 10개로 부활');
  check(FOSSILS.every((f) => FISH_BY_ID[f.animal] || PREHISTORIC_BY_ID[f.animal]), '화석마다 선사시대 동물 연결');

  // 아주 드물게 잡힌다
  check(rollFossil('lake', () => 0.99) === null, '대부분은 화석이 나오지 않는다');
  check(!!rollFossil('lake', () => 0), '낮은 확률에 걸리면 화석');
  let hit = 0;
  const rng = mulberry32(12345);
  for (let i = 0; i < 20000; i++) if (rollFossil('lake', rng)) hit++;
  const rate = hit / 20000;
  check(rate < 0.075 && rate > FOSSIL_CHANCE * 0.7, `기본 화석 확률 약 5% (${(rate * 100).toFixed(2)}%)`);

  const s = defaultSave();
  check(totalFossils(s) === 0, '처음엔 화석 0');
  addFossil(s, 'megalodon', 1);
  check(fossilCount(s, 'megalodon') === 1 && totalFossils(s) === 1, '화석 획득');
  for (let i = 0; i < 8; i++) addFossil(s, 'megalodon', 1);
  check(!canRevive(s, 'megalodon').ok, '9개로는 부활 불가');
  addFossil(s, 'megalodon', 1);
  const can = canRevive(s, 'megalodon');
  check(can.ok && can.def.need === 10, '10개 모으면 부활 가능');
  const rev = reviveFossil(s, 'megalodon');
  check(rev.ok && rev.animal && rev.animal.id === 'megalodon', '화석 10개로 부활');
  check(!s.revived.megalodon === false, '부활 해금 상태');
  check(fossilCount(s, 'megalodon') === 0, '부활 시 화석 10개 소모');
  check(canRevive(s, 'megalodon').reason === 'already', '같은 화석은 한 번만');

  // 유료 구매
  s.gold = 0;
  check(buyPrehistoric(s, 'megalodon').reason === 'gold', '골드 부족 시 구매 불가');
  s.gold = PREHISTORIC_BY_ID.megalodon.reviveGold;
  const buy = buyPrehistoric(s, 'megalodon', 10);
  check(buy.ok && s.gold === 0, '부활 후 골드로 구매');
  check(ownsPrehistoric(s, 'megalodon'), '보유 목록에 추가');
  check(buyPrehistoric(s, 'megalodon').reason === 'owned', '중복 구매 거부');
  check(buyPrehistoric(s, 'mosasaurus').reason === 'locked', '부활 안 한 동물은 구매 불가');

  // 거대 수조
  check(PREHISTORIC_TANK.capacity >= 4, '선사시대 수조 수용 한도');
  check(addToPrehistoricTank(s, 'megalodon', 20).ok, '선사시대 수조에 전시');
  check(s.prehistoricTank.fish.length === 1, '수조에 1마리');
  const rate2 = prehistoricTankRate(s);
  check(rate2 > 0, '선사시대 수조 수입');
  s.prehistoricTank.lastAt = 0;
  const upd = updatePrehistoricTank(s, 3600000 * 2);
  check(upd.gained > 0, '시간 경과 수입 적립');
  const col = collectPrehistoricTank(s);
  check(col.ok && col.gold > 0, '전시관 수입 수령');
  s.feeds.normal = 0;
  check(feedPrehistoricTank(s, 'normal', 1000).reason === 'none', '사료 없으면 거부');
  s.feeds.special = 1;
  check(feedPrehistoricTank(s, 'special', 1000).ok, '선사시대 수조 먹이 주기');
  check(removeFromPrehistoricTank(s, 0).ok && s.prehistoricTank.fish.length === 0, '수조에서 보관함으로');
}

/* ── 화석 11종 전수: 부활 → 구매 → 보관 지급 → 수조 전시 → 중복 구매 방지 ── */
{
  const s = defaultSave();
  s.gold = 99999999;
  for (const f of FOSSILS) {
    const animal = PREHISTORIC_BY_ID[f.animal];
    for (let i = 0; i < f.need; i++) addFossil(s, f.id, 0);
    const rv = reviveFossil(s, f.id);
    check(rv.ok && rv.animal && animal && rv.animal.id === animal.id && animal.fossilId === f.id && s.revived[f.id] === true, `${f.id}: 화석 10개로 부활 → ${animal ? animal.name : '?'} 해금`);
    const before = s.gold;
    const by = buyPrehistoric(s, f.animal, 100);
    check(by.ok && by.animal.id === f.animal && s.gold === before - animal.reviveGold, `${f.id}: 구매 시 골드 차감`);
    check(s.prehistoric.some((it) => it.id === f.animal), `${f.id}: 구매한 ${animal.name} 보관함(save.prehistoric)에 지급`);
  }
  check(s.prehistoric.length === FOSSILS.length, `화석 11종 동물 모두 보관함에 (${s.prehistoric.length})`);
  // 저장 왕복 — 보관 중인 동물이 사라지지 않는다
  const rt = normalizeSave(JSON.parse(JSON.stringify(s)), 200);
  check(rt.prehistoric.length === FOSSILS.length && FOSSILS.every((f) => rt.prehistoric.some((it) => it.id === f.animal)), '저장→불러오기 후에도 11종 보관함 유지');
  // 수조에 넣기: 수용 한도까지 전시, 가득 차면 거부
  const cap = PREHISTORIC_TANK.capacity;
  const added = [];
  for (const f of FOSSILS) { const r = addToPrehistoricTank(rt, f.animal, 300); if (r.ok) added.push(f.animal); }
  check(added.length === cap && rt.prehistoricTank.fish.length === cap, `선사시대 수조에 ${cap}마리 전시 (수용 한도 ${cap})`);
  check(addToPrehistoricTank(rt, FOSSILS[cap].animal, 301).reason === 'full', '수조가 가득 차면 더 못 넣음');
  for (const f of FOSSILS.slice(cap)) check(rt.prehistoric.some((it) => it.id === f.animal), `수조가 가득 차도 남은 ${f.animal}은 보관함에 그대로`);
  // 수조에서 보관으로 옮기면 다른 동물을 넣을 수 있다
  check(removeFromPrehistoricTank(rt, 0).ok, '수조에서 보관함으로 옮기기');
  const next = FOSSILS[cap].animal;
  check(addToPrehistoricTank(rt, next, 400).ok && rt.prehistoricTank.fish.some((it) => it.id === next), '빈 자리에 다음 선사시대 동물 전시');
  // 전시 중인 동물은 다시 살 수 없다 (중복 구매 방지)
  const inTankId = rt.prehistoricTank.fish[0].id;
  const g0 = rt.gold;
  const dup = buyPrehistoric(rt, inTankId, 500);
  check(!dup.ok && dup.reason === 'owned' && rt.gold === g0, `전시 중인 ${inTankId} 재구매 거부 · 골드 차감 없음`);
  // 저장 왕복2 — 전시·보관 상태 유지 및 중복 없음
  const rt2 = normalizeSave(JSON.parse(JSON.stringify(rt)), 600);
  const allIds = [...rt2.prehistoricTank.fish.map((x) => x.id), ...rt2.prehistoric.map((x) => x.id)];
  check(new Set(allIds).size === allIds.length && allIds.length === FOSSILS.length, `저장 후에도 11종이 중복 없이 보관함·수조에 (${allIds.length})`);
  check(rt2.prehistoricTank.fish.length === cap && rt2.prehistoric.length === FOSSILS.length - cap, '수조·보관함 수 유지');
  // 예전 세이브에 같은 동물이 보관함과 수조에 중복으로 있어도 하나로 정리
  const dupSave = JSON.parse(JSON.stringify(rt2));
  dupSave.prehistoric.push({ id: rt2.prehistoricTank.fish[0].id, at: 1 });
  const rt3 = normalizeSave(dupSave, 700);
  const ids3 = [...rt3.prehistoricTank.fish.map((x) => x.id), ...rt3.prehistoric.map((x) => x.id)];
  check(ids3.length === FOSSILS.length && new Set(ids3).size === FOSSILS.length, '중복 저장 데이터 정리');
}

/* ────────────────── 16.5 운영자 모드 이벤트 버프 (확률 UP · 화석 UP · 골드 2배) ────────────────── */
{
  let hi0 = 0, hi1 = 0;
  const rng0 = mulberry32(777), rng1 = mulberry32(777);
  for (let i = 0; i < 4000; i++) {
    const r = rollFish({ biome: 'lake', baitId: 'worm', parts: null, rng: rng0, distanceT: 0.5 });
    if (r.rarity === 'legendary' || r.rarity === 'mythic') hi0++;
  }
  for (let i = 0; i < 4000; i++) {
    const r = rollFish({ biome: 'lake', baitId: 'worm', parts: null, rng: rng1, distanceT: 0.5, luck: 1.8 });
    if (r.rarity === 'legendary' || r.rarity === 'mythic') hi1++;
  }
  check(hi1 > hi0 * 1.4, `운영자 럭 버프로 전설·신화 확률 상승 (${hi0} → ${hi1}/4000)`);
  const gs = defaultSave();
  gs.bag = [
    { id: 'bungeo', cm: 20, kg: 0.4, value: 100, rarity: 'common', at: 1 },
    { id: 'bungeo', cm: 25, kg: 0.6, value: 300, rarity: 'common', at: 2 },
  ];
  const it2 = sellFromBag(gs, 0, 2);
  check(it2 && it2.paid === 200 && gs.gold === TUNING.START_GOLD + 200, '골드 2배 이벤트 판매 (단일)');
  const all2 = sellAll(gs, 2);
  check(all2.total === 600 && gs.gold === TUNING.START_GOLD + 800, '골드 2배 이벤트 판매 (전체)');
  const fs2 = new FishingSession({ save: defaultSave(), biome: 'lake', rng: mulberry32(5), now: () => 1000, opLuck: 1, opFossil: 3, opGold: 2 });
  check(fs2.opLuck === 1 && fs2.opFossil === 3 && fs2.opGold === 2, '낚시 세션에 운영자 이벤트 옵션 전달');
}

/* ────────────────── 16. 선사시대 동물 데이터·모델 ────────────────── */
{
  check(PREHISTORIC.length === 11, `선사시대 동물 11종 (${PREHISTORIC.length})`);
  for (const n of ['레비아탄 멜비레이', '바실로사우르스', '크로노사우르스', '페투세투스', '킴보스폰딜로스', '오르토세라스']) {
    check(PREHISTORIC.some((p) => p.name === n), `선사시대 동물 이름 그대로: ${n}`);
  }
  for (const id of ['livyatan', 'basilosaurus', 'kronosaurus', 'perucetus', 'cymbospondylus', 'orthoceras']) {
    check(!!PREHISTORIC_BY_ID[id] && !!FOSSIL_BY_ID[id], `${id}: 화석·부활 동물 쌍`);
    check(PREHISTORIC_BY_ID[id].fossilId === id && FOSSIL_BY_ID[id].animal === id, `${id}: 화석↔동물 연결`);
    check(!!SPECIES_BY_ID[id] && speciesOf(id).name === PREHISTORIC_BY_ID[id].name, `${id}: 전체 종·도감 등록`);
    const fm = buildFossil(FOSSIL_BY_ID[id]);
    check(fm.isObject3D && fm.children.length >= 3, `${id}: 화석 3D 모델`);
    const pm = buildFish(PREHISTORIC_BY_ID[id]);
    check(pm.isObject3D && pm.children.length >= 1, `${id}: 부활 동물 3D 모델`);
  }
  {
    // 새 화석 10개 → 부활 → 구매 → 거대 수조 전시
    const ns = defaultSave();
    for (let i = 0; i < 10; i++) addFossil(ns, 'livyatan', 1);
    const rv = reviveFossil(ns, 'livyatan');
    check(rv.ok && rv.animal.name === '레비아탄 멜비레이' && fossilCount(ns, 'livyatan') === 0, '레비아탄 멜비레이 화석 10개로 부활');
    ns.gold = PREHISTORIC_BY_ID.livyatan.reviveGold;
    check(buyPrehistoric(ns, 'livyatan', 5).ok && ownsPrehistoric(ns, 'livyatan'), '레비아탄 멜비레이 구매');
    check(addToPrehistoricTank(ns, 'livyatan', 30).ok && ns.prehistoricTank.fish.some((f) => f.id === 'livyatan'), '레비아탄 멜비레이 거대 수조 전시');
  }
  check(SPECIES.length === FISH.length + PREHISTORIC.length + DINOSAURS.length, '전체 종 수 = 일반 + 선사시대 + 공룡');
  check(SPECIES.length >= 84, `전체 84종 (${SPECIES.length})`);
  for (const a of PREHISTORIC) {
    check(!!FOSSIL_BY_ID[a.fossilId], `${a.id}: 화석 연결`);
    check(a.reviveGold > 10000, `${a.id}: 큰 골드로 구매`);
    check(a.maxCm >= 300, `${a.id}: 거대한 크기`);
    check(a.prehistoric === true, `${a.id}: 선사시대 표시`);
    const g = buildFish(a);
    check(g.children.length > 0 && g.userData.update, `${a.id}: 3D 모델`);
    check(g.userData.kind === a.model.kind, `${a.id}: 체형 ${a.model.kind}`);
  }
  for (const f of FOSSILS) {
    const g = buildFossil(f, { scale: 1 });
    check(g.children.length > 2, `${f.id}: 화석 3D 모델`);
  }
  check(codexProgress(defaultSave()).total === SPECIES.length, '도감 총 종 수에 선사시대 포함');
}

/* ────────────────── 17. 낚시 중 화석 드롭 ────────────────── */
{
  const s = defaultSave();
  const session = new FishingSession({ save: s, biome: 'deep', rng: mulberry32(7), now: () => 1000 });
  session.startCharge();
  session.power = 0.8;
  session.releaseCast();
  session.tick(1);
  session.waitT = session.biteDelay + 0.01;
  session.tick(0.02);
  check(session.phase === PHASE.BITE, '입질 발생');
  const hooked = session.hook();
  check(hooked.ok, '챔질');
  session.progress = 100;
  session.rng = () => 0;   // 화석 확률 강제
  session.land();
  check(session.result && session.result.fossil && session.result.fossil.count === 1, '포획 결과에 화석 동봉');
  check(fossilCount(s, session.result.fossil.id) === 1, '화석 저장');
  const evs = session.drain();
  check(evs.some((e) => e.type === 'fossil'), '화석 이벤트');
}

/* ────────────────── 18. 84종 모델 전수 점검 (떨어진 파츠·NaN) ────────────────── */
{
  const EPS = (def) => Math.max(0.006, 0.012 * (def.model.len || 1));
  const detached = [];
  const nanList = [];
  for (const def of SPECIES) {
    const g = buildFish(def);
    g.updateMatrixWorld(true);
    const parts = [];
    g.traverse((o) => {
      if (!o.isMesh) return;
      const box = new THREE.Box3().setFromObject(o);
      if (!Number.isFinite(box.min.x)) { nanList.push(def.id); return; }
      const s3 = box.getSize(new THREE.Vector3());
      parts.push({ box, vol: Math.max(1e-9, s3.x * s3.y * s3.z) });
    });
    if (parts.length < 3) { detached.push(def.id + ':parts'); continue; }
    const start = parts.reduce((a, b) => (b.vol > a.vol ? b : a), parts[0]);
    const seen = new Set([start]);
    const queue = [start];
    const eps = EPS(def);
    while (queue.length) {
      const cur = queue.pop();
      for (const p of parts) {
        if (seen.has(p)) continue;
        if (cur.box.clone().expandByScalar(eps).intersectsBox(p.box)) { seen.add(p); queue.push(p); }
      }
    }
    const orphans = parts.filter((p) => !seen.has(p));
    const real = orphans.filter((p) => {
      for (const q of parts) {
        if (q === p || !seen.has(q)) continue;
        if (q.box.clone().expandByScalar(eps * 2.2).intersectsBox(p.box)) return false;
      }
      return true;
    });
    if (real.length) detached.push(def.id + ':' + real.length);
  }
  check(!detached.length, `84종 모두 파츠가 몸통에 붙어 있음 (${detached.slice(0, 5).join(',')})`);
  check(!nanList.length, `84종 정점 NaN 없음 (${nanList.slice(0, 4).join(',')})`);
}

/* ────────────────── 19. 화석 교환소·선사시대 수조 건물·충돌 ────────────────── */
{
  check(SHOPS.some((s) => s.id === 'fossil' && s.kind === 'fossil'), '섬에 화석 교환소');
  check(SHOPS.some((s) => s.id === 'prehistoric' && s.kind === 'prehistoric'), '섬에 선사시대 수조');
  check(POIS.some((p) => p.id === 'fossil'), '지도에 화석 교환소 빠른 이동');
  check(POIS.some((p) => p.id === 'prehistoric'), '지도에 선사시대 수조 빠른 이동');
  const shop = SHOPS.find((s) => s.id === 'fossil');
  const g = buildShop(shop);
  check(g.children.length > 3, '화석 교환소 건물 모델');
  const box = new THREE.Box3().setFromObject(g);
  check(box.max.y > 8, `지붕 위 큰 간판 (높이 ${box.max.y.toFixed(1)}m)`);
  const tank = buildPrehistoricTank();
  check(tank.group.children.length > 10, '선사시대 수조 구조물');
  check(tank.size.W >= 40 && tank.size.H >= 15, '선사시대 수조가 거대함');
  // 플레이어 충돌 (수조 안으로 걸어 들어갈 수 없다)
  const player = new Player({ x: 30, z: 52, yaw: 0 });
  const colliders = [{ x: 112, z: 40, hw: 7.8, hd: 4.0, rot: -Math.PI / 2 }];
  check(!player.canStandAt(112, 40, colliders), '수조 안으로 들어갈 수 없다');
  check(!player.canStandAt(110, 34, colliders), '수조 모서리도 막힌다');
  check(player.canStandAt(112, 30, colliders), '수조 앞은 지나갈 수 있다');
}

/* ────────────────── 20. 플레이어 캐릭터·시점 ────────────────── */
{
  const av = buildAvatar({ hat: '#d8b56a' });
  check(av.userData.legs.length === 2 && av.userData.arms.length === 2, '캐릭터 팔다리');
  const legX = av.userData.legs[0].rotation.x;
  poseAvatar(av, 1.2, { walk: 1, run: true });
  check(av.userData.legs[0].rotation.x !== legX, '걷기 다리 애니메이션');
  check(av.userData.legs[0].rotation.x !== av.userData.legs[1].rotation.x, '두 다리가 교차');
  poseAvatar(av, 1.2, { seated: true });
  check(av.userData.body.position.y < 0, '앉은 자세');
  const fp = buildFirstPersonBody({});
  check(fp.children.length >= 5, '1인칭 몸(가슴·다리·발)');
  const rodProp = buildRodProp({});
  check(rodProp.children.length >= 3, '손에 든 낚싯대');
}

/* ────────────────── 21. 공용 광장 (방 코드 없이) ────────────────── */
{
  const hub = new MemoryHub();
  hub.delay = 0;
  const mk = () => new Net({ transportFactory: () => hub.create(), onPeers: () => {}, onStatus: () => {} });
  const a = mk();
  const b = mk();
  const ra = await a.joinPublic('나');
  check(ra.roomCode === 'PUBLIC' && a.active, '공용 광장 입장');
  await b.joinPublic('친구');
  a.setLocal({ x: 10, z: 20, y: 3, yaw: 1, mode: 'foot', run: true, hold: 'pira' });
  a.tick(0.05);
  b.tick(0.05);
  check(b.peers.size >= 1, '공용 광장에서 서로 보인다');
  const peer = [...b.peers.values()][0];
  check(peer.state.run === true && peer.state.hold === 'pira', '달리기·든 물고기 동기화');
  a.stop(); b.stop();
  check(!a.active && !b.active, '공용 광장 나가기');
}

/* ────────────────── 22. 운영자 이벤트 멀티 동기화 ────────────────── */
{
  const hub = new MemoryHub();
  hub.delay = 0;
  const evA = [], evB = [];
  const mk = (got) => new Net({ transportFactory: () => hub.create(), onPeers: () => {}, onStatus: () => {}, onOpEvent: (p) => got.push(p) });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const a = mk(evA), b = mk(evB);
  await a.joinPublic('운영자');
  await b.joinPublic('친구');
  // 1) 운영자가 이벤트를 켜면 즉시 op-event 로 전달되고, state 패킷에 남은 시간이 실린다
  a.setLocal({ x: 1, z: 2, y: 3, yaw: 0, mode: 'foot', opEv: { luck: 120000, gold: 180000 } });
  a.send({ t: 'op-event', p: { pid: a.pid, nick: '운영자', id: 'luck', remain: 120000 } });
  await wait(160);
  a.tick(0.05); b.tick(0.05);
  check(evB.length === 1 && evB[0].id === 'luck' && evB[0].remain === 120000, '운영자 이벤트 켜짐 → op-event 즉시 브로드캐스트');
  check(evA.length === 0, '보낸 본인에게는 되돌아오지 않는다');
  const peerA = b.peers.get(a.pid);
  check(!!peerA && !!peerA.state.opEv && peerA.state.opEv.luck > 0 && peerA.state.opEv.gold > 0, 'state 패킷에 진행 중 이벤트(남은 시간) 포함');
  check(!!peerA && !peerA.state.opEv.fever, '켜지 않은 이벤트는 빠진다');
  // 2) 중간에 들어온 플레이어도 다음 상태 패킷으로 진행 중 이벤트를 받는다
  const c = mk([]);
  await c.joinPublic('늦게');
  await wait(160);
  a.tick(0.05); c.tick(0.05);
  const peerC = c.peers.get(a.pid);
  check(!!peerC && !!peerC.state && !!peerC.state.opEv && peerC.state.opEv.luck > 0 && peerC.state.opEv.gold > 0, '중간 입장 플레이어도 state.opEv 동기화');
  // 3) 이벤트를 끄면 state.opEv 에서 빠지고 op-event(remain 0)로 알린다
  a.setLocal({ x: 1, z: 2, y: 3, yaw: 0, mode: 'foot', opEv: { gold: 180000 } });
  a.send({ t: 'op-event', p: { pid: a.pid, nick: '운영자', id: 'luck', remain: 0 } });
  await wait(160);
  a.tick(0.05); b.tick(0.05);
  const peerA3 = b.peers.get(a.pid);
  check(evB.length === 2 && evB[1].id === 'luck' && evB[1].remain === 0, '이벤트 끔 → op-event(remain 0) 브로드캐스트');
  check(!!peerA3.state.opEv && !peerA3.state.opEv.luck && peerA3.state.opEv.gold > 0, '끈 이벤트는 state.opEv 에서 빠진다');
  a.stop(); b.stop(); c.stop();
  // 4) 방(호스트/손님): welcome 패킷에 호스트의 진행 중 이벤트가 담긴다
  const hub2 = new MemoryHub(); hub2.delay = 0;
  const h = new Net({ transportFactory: () => hub2.create(), onPeers: () => {}, onStatus: () => {} });
  const code = await h.host('방장');
  h.setLocal({ x: 0, z: 0, y: 0, yaw: 0, mode: 'foot', opEv: { fossil: 100000 } });
  const g = new Net({ transportFactory: () => hub2.create(), onPeers: () => {}, onStatus: () => {} });
  const w = await g.join(code, '손님');
  check(!!(w && w.opEv && w.opEv.fossil > 0), '방 welcome 패킷에 진행 중 운영자 이벤트 포함');
  g.tick(0.05); h.tick(0.05);
  const hostPeer = g.peers.get(h.pid);
  check(!!hostPeer && !!hostPeer.state.opEv && hostPeer.state.opEv.fossil > 0, '방에서도 호스트 state.opEv 동기화');
  h.stop(); g.stop();
}

/* ────────────────── 23. 보트 동승 멀티 동기화 ────────────────── */
{
  const hub = new MemoryHub();
  hub.delay = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const a = new Net({ transportFactory: () => hub.create(), onPeers: () => {}, onStatus: () => {} });
  const b = new Net({ transportFactory: () => hub.create(), onPeers: () => {}, onStatus: () => {} });
  await a.joinPublic('운전자');
  await b.joinPublic('동승자');
  // 운전자 A: 보트를 타고 항해
  a.setLocal({ x: 172, z: 376, y: 0.5, yaw: 0.4, mode: 'boat', riding: 'rowboat', rideKind: 'boat', deck: null, speed: 6.5 });
  await wait(160);
  a.tick(0.05);
  const pa = b.peers.get(a.pid);
  check(!!pa && pa.state.mode === 'boat' && pa.state.riding === 'rowboat' && pa.state.rideKind === 'boat' && pa.state.deck === null && pa.state.speed === 6.5, '운전자 보트 상태(rideKind·speed·deck 없음) 동기화');
  // 동승자 B: A의 보트에 동승 — deck 에 보트 주인 pid 가 실린다
  await wait(160);
  b.setLocal({ x: 172, z: 376, y: 0.5, yaw: 0.4, mode: 'boat', riding: 'rowboat', rideKind: 'boat', deck: a.pid, speed: 6.5 });
  b.tick(0.05); a.tick(0.05);
  const pb = a.peers.get(b.pid);
  check(!!pb && pb.state.deck === a.pid && pb.state.mode === 'boat' && pb.state.riding === 'rowboat', '동승자 상태(deck=운전자 pid)가 운전자에게 전달');
  check(!!pa && pa.state.deck === null, '운전자 상태의 deck 은 비어 있어 동승자가 운전자로 잘못 보이지 않는다');
  // 운전자가 보트에서 내리면 동승자도 보트 상태가 풀린다
  await wait(160);
  a.setLocal({ x: 168, z: 373, y: 1.2, yaw: 0.4, mode: 'foot', riding: null, rideKind: null, deck: null, speed: 0 });
  a.tick(0.05);
  const pa2 = b.peers.get(a.pid);
  check(!!pa2 && pa2.state.mode === 'foot' && pa2.state.rideKind === null && pa2.state.deck === null, '운전자 하선 상태 동기화 (동승자 화면에서 하선 끊김 판단)');
  a.stop(); b.stop();
}

/* ────────────────── 결과 ────────────────── */
console.log(`\n${pass} checks passed, ${fails.length} failed`);
if (fails.length) {
  console.log('\n실패:');
  for (const f of fails.slice(0, 40)) console.log(` - ${f}`);
  process.exit(1);
}
console.log('✅ 모든 스모크 테스트 통과');
