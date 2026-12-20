// 🏝️ 낚시의 섬 — 오픈월드 지형·바이옴·도로·식생·물·하늘·대기
// heightAt / fishingBiomeAt / roadInfoAt 은 THREE 없이도 동작한다 (테스트용).
import * as THREE from '../vendor/three.module.js';
import { SHOPS, POIS, BIOMES, FISH, FISH_BY_ID, AQUARIUM, PREHISTORIC_BY_ID, PREHISTORIC_TANK, PREHISTORIC_TANK_SCALE, REALM2, REALM2_POIS, REALM3, DINOSAUR_BY_ID, ISLAND_FARM } from './config.js';
import { buildFish, buildSkyDome, buildSun, buildClouds, buildBirds, mat } from './models.js';
import { buildDinoFarm } from './farm.js';
import {
  buildShop, buildAquariumTank, buildPrehistoricTank, buildCar, buildBoatModel, buildDock,
  buildSignpost, buildLamp, buildVillageProps, buildPortalGate,
} from './props.js';
import {
  groundDetail, sandDetail, asphaltTexture, woodTexture, stoneTexture,
  shingleTexture, plasterTexture, reedTexture, glowTexture,
} from './textures.js';
import {
  realm2HeightAt, realm2BiomeAt, realm2LandTint, realm2PlaceNameAt,
  buildRealm2, buildRealm2Minimap, R2_WATER,
  realm2LavaDist, realm2BloodDist, realm2RiverDist, realm2CherryDist, realm2CrystalDist, realm2WaterfallDist, R2_LAVA, R2_BLOOD,
} from './realm2.js';
import {
  realm3HeightAt, realm3BiomeAt, realm3LandTint, realm3PlaceNameAt,
  buildRealm3, buildRealm3Minimap,
} from './realm3.js';
import {
  realm4HeightAt, realm4BiomeAt, realm4LandTint, realm4PlaceNameAt,
  buildRealm4, buildRealm4Minimap, R4_WATER,
  realm4NebulaDist, realm4StarfallDist, realm4SkyreefDist, realm4AuroraDist,
} from './realm4.js';

const realm4NebulaClose = (x, z) => realm4NebulaDist(x, z) < 92 + 46;
const realm4StarfallClose = (x, z) => realm4StarfallDist(x, z) < 62 + 40;
const realm4SkyreefClose = (x, z) => realm4SkyreefDist(x, z) < 74 + 42;
const realm4AuroraClose = (x, z) => realm4AuroraDist(x, z) < 20 + 56;

const realm2LavaDistClose = (x, z) => realm2LavaDist(x, z) < R2_LAVA.r + 12 + 34;
const realm2BloodDistClose = (x, z) => realm2BloodDist(x, z) < R2_BLOOD.r + 12 + 24;
const realm2RiverDistClose = (x, z) => realm2RiverDist(x, z) < 58;
const realm2CherryDistClose = (x, z) => realm2CherryDist(x, z) < 48;
const realm2CrystalDistClose = (x, z) => realm2CrystalDist(x, z) < 52;
const realm2WaterfallDistClose = (x, z) => realm2WaterfallDist(x, z) < 50;

export const SEA_LEVEL = 0;
export const WORLD_SIZE = 1700;
export const HALF = WORLD_SIZE / 2;
const TAU = Math.PI * 2;
const _tankDir = new THREE.Vector3();
const _tankPos = new THREE.Vector3();

/* 현재 세계: island | realm2 | realm3(선사시대) | realm4(새 3세계 · 천공의 성운) — 지형·물·바이옴 함수가 이 값을 보고 갈아탄다 */
let activeRealm = 'island';
const REALM_IDS = ['island', 'realm2', 'realm3', 'realm4'];
export function setActiveRealm(id) { activeRealm = REALM_IDS.includes(id) ? id : 'island'; return activeRealm; }
export function getActiveRealm() { return activeRealm; }
export function defaultBiomeForRealm() { return activeRealm === 'realm2' ? 'magma' : activeRealm === 'realm3' ? 'primordial' : activeRealm === 'realm4' ? 'nebula' : 'coral'; }

/* ────────────────────────────── 노이즈 ────────────────────────────── */
function hash2(ix, iz) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  const u = smooth(fx), v = smooth(fz);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
export function fbm(x, z, oct = 4) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * f, z * f);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (t) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/* ────────────────────────────── 섬 모양 ────────────────────────────── */
export function coastRadius(th) {
  return 430 + 70 * Math.sin(th * 3 + 0.7) + 45 * Math.sin(th * 5 + 2.1) + 20 * Math.sin(th * 9 + 1.3);
}

const LAKE = { x: -195, z: -70, r: 135 };
const SWAMP = { x: -235, z: 205, r: 145 };
const RIVER = [
  [-178, 48], [-140, 82], [-96, 112], [-50, 136], [-2, 160], [50, 196], [104, 236], [158, 274], [212, 310], [268, 344],
];

function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const dx = x2 - x1, dz = z2 - z1;
    const L2 = dx * dx + dz * dz || 1;
    let t = ((x - x1) * dx + (z - z1) * dz) / L2;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + dx * t, pz = z1 + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) best = d;
  }
  return best;
}

export function lakeInside(x, z) {
  const ang = Math.atan2(z - LAKE.z, x - LAKE.x);
  const r = LAKE.r + 20 * Math.sin(ang * 3 + 1.2) + 10 * Math.sin(ang * 7 + 0.4);
  return r - Math.hypot(x - LAKE.x, z - LAKE.z);
}
export function riverDist(x, z) { return distToPolyline(x, z, RIVER); }
export function swampDepth(x, z) { return SWAMP.r - Math.hypot(x - SWAMP.x, z - SWAMP.z); }

/* ────────────────────────────── 기본 높이 ────────────────────────────── */
export function baseHeight(x, z) {
  const r = Math.hypot(x, z);
  const th = Math.atan2(z, x);
  const R = coastRadius(th);
  const d = R - r;
  let h;
  if (d >= 0) {
    const t = Math.min(1, d / 320);
    const n = fbm(x * 0.0042 + 3.1, z * 0.0042 + 7.7, 4);
    h = 0.25 + Math.pow(t, 0.9) * (6 + 11 * n);
    h += (fbm(x * 0.021 + 1.3, z * 0.021 + 4.2, 3) - 0.5) * 2.0 * Math.min(1, d / 45);
    const mx = x + 150, mz = z + 270;
    h += 13 * Math.exp(-((mx * mx) / (2 * 150 * 150) + (mz * mz) / (2 * 115 * 115))) * Math.min(1, d / 90);
  } else {
    h = Math.max(-70, d * 0.15);
  }
  const ld = lakeInside(x, z);
  if (ld > -70) {
    const k = smoothstep((ld + 70) / 70);
    const depth = -2.4 - 5.5 * smoothstep(ld / 50);
    h = Math.min(h, lerp(h, depth, k));
  }
  const rd = riverDist(x, z);
  if (rd < 58) {
    const k = smoothstep((58 - rd) / 58);
    const target = -1.1 - 2.0 * (1 - Math.min(1, rd / 20));
    h = Math.min(h, lerp(h, target, k));
  }
  const sd = swampDepth(x, z);
  if (sd > -45) {
    const k = smoothstep((sd + 45) / 45) * 0.95;
    const wet = -1.15 + 1.55 * fbm(x * 0.028 + 5.3, z * 0.028 + 9.1, 3);
    h = lerp(h, Math.min(h, wet), k);
  }
  return h;
}

/* ────────────────────────────── 평평한 마을 터 ────────────────────────────── */
const VILLAGE_H = baseHeight(42, 44);
const HARBOR_H = 1.0;
const PAD_DEFS = [
  { x: 42, z: 44, r: 64, h: VILLAGE_H },
  ...SHOPS.map((s) => ({
    x: s.x, z: s.z, r: s.id === 'aquarium' ? 20 : s.id === 'prehistoric' ? 36 : 14,
    h: s.id === 'boatshop' ? HARBOR_H : VILLAGE_H,
  })),
];
export const PADS = PAD_DEFS;

export function heightAt(x, z) {
  if (activeRealm === 'realm2') return realm2HeightAt(x, z);
  if (activeRealm === 'realm3') return realm3HeightAt(x, z);
  if (activeRealm === 'realm4') return realm4HeightAt(x, z);
  let h = baseHeight(x, z);
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    const reach = p.r * 1.75;
    if (d < reach) {
      const t = 1 - smoothstep(d / reach);
      h = lerp(h, p.h, t);
    }
  }
  return h;
}

/* ────────────────────────────── 물·바이옴 ────────────────────────────── */
export function isWater(x, z) { return heightAt(x, z) < -0.02; }
export function waterDepth(x, z) { return Math.max(0, -heightAt(x, z)); }

export function fishingBiomeAt(x, z) {
  if (activeRealm === 'realm2') return realm2BiomeAt(x, z);
  if (activeRealm === 'realm3') return realm3BiomeAt(x, z);
  if (activeRealm === 'realm4') return realm4BiomeAt(x, z);
  const h = heightAt(x, z);
  if (h >= -0.05) return null;
  if (lakeInside(x, z) > -30) return 'lake';
  if (riverDist(x, z) < 26) return 'river';
  if (swampDepth(x, z) > -12) return 'swamp';
  const r = Math.hypot(x, z);
  const coast = coastRadius(Math.atan2(z, x));
  if (r < coast - 22) return 'lake';
  const depth = -h;
  if (depth > 30) return 'deep';
  if (depth > 13) return 'offshore';
  return 'coral';
}

export function landTint(x, z, h) {
  if (activeRealm === 'realm2') return realm2LandTint(x, z, h);
  if (activeRealm === 'realm3') return realm3LandTint(x, z, h);
  if (activeRealm === 'realm4') return realm4LandTint(x, z, h);
  if (swampDepth(x, z) > -14) return h < 0 ? [0.16, 0.18, 0.11] : [0.22, 0.27, 0.16];
  if (h < -0.05) {
    // 물밑 바닥: 얕은 곳은 밝은 모래, 깊은 곳은 어두운 청록
    const d = -h;
    if (d < 4) return [0.62, 0.56, 0.40];
    if (d < 12) return [0.36, 0.40, 0.34];
    return [0.18, 0.24, 0.26];
  }
  if (h < 0.55) return [0.72, 0.66, 0.49];                    // 젖은 모래
  if (h < 1.7) return [0.82, 0.75, 0.56];                     // 모래사장
  if (swampDepth(x, z) > -20) return [0.23, 0.30, 0.19];
  if (h > 30) return [0.44, 0.43, 0.41];                      // 바위
  const n = fbm(x * 0.013 + 11, z * 0.013 + 2, 3);
  const n2 = fbm(x * 0.06 + 4, z * 0.06 + 8, 2);
  if (h > 22) return [0.35, 0.41, 0.29];
  if (n > 0.60) return [0.18, 0.33, 0.19];
  if (n < 0.36) return [0.38, 0.49, 0.26];
  return [0.29 + n2 * 0.06, 0.45 + n2 * 0.05, 0.24];
}

export const BIOME_WATER_COLOR = {
  lake: [0.07, 0.34, 0.33],
  river: [0.06, 0.34, 0.44],
  swamp: [0.12, 0.17, 0.11],
  coral: [0.03, 0.52, 0.50],
  offshore: [0.02, 0.20, 0.40],
  deep: [0.01, 0.05, 0.16],
  magma: R2_WATER.magma,
  blood: R2_WATER.blood,
  legendriver: R2_WATER.legendriver,
  cherry: R2_WATER.cherry,
  crystal: R2_WATER.crystal,
  waterfall: R2_WATER.waterfall,
  primordial: [0.12, 0.55, 0.50],
  canyon: [0.72, 0.34, 0.16],
  nebula: R4_WATER.nebula,
  aurora: R4_WATER.aurora,
  skyreef: R4_WATER.skyreef,
  starfall: R4_WATER.starfall,
};

/* ────────────────────────────── 도로 ────────────────────────────── */
export const ROADS = [
  [[-40, -240], [150, -235], [290, -150], [330, 0], [310, 130], [230, 240], [90, 290], [-80, 285], [-200, 220], [-285, 90], [-295, -60], [-235, -180], [-140, -265], [-40, -240]],
  [[30, 46], [120, 10], [220, -60], [290, -150]],
  [[30, 46], [2, 24], [-14, 4], [-28, -11]],
  [[-4, 86], [-38, 118], [-62, 145]],
  [[-16, 50], [-100, 105], [-180, 158], [-228, 234]],
  [[40, 66], [82, 160], [128, 250], [166, 332]],
  [[166, 332], [300, 300], [372, 220], [408, 146]],
];
export const ROAD_WIDTH = 7.2;

export const ROAD_POINTS = [];
for (const line of ROADS) {
  for (let i = 0; i < line.length - 1; i++) {
    const [x1, z1] = line[i], [x2, z2] = line[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(2, Math.ceil(len / 7));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      ROAD_POINTS.push({ x, z, y: Math.max(heightAt(x, z) + 0.09, 0.32), len });
    }
  }
}

// 도로 근접 판정을 빠르게: 16m 격자에 도로 점을 담아 둔다.
const ROAD_GRID = new Map();
const ROAD_CELL = 16;
const cellKey = (cx, cz) => cx + ',' + cz;
for (const p of ROAD_POINTS) {
  const cx = Math.floor(p.x / ROAD_CELL), cz = Math.floor(p.z / ROAD_CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const k = cellKey(cx + dx, cz + dz);
    if (!ROAD_GRID.has(k)) ROAD_GRID.set(k, []);
    ROAD_GRID.get(k).push(p);
  }
}
function roadDistFast(x, z) {
  const list = ROAD_GRID.get(cellKey(Math.floor(x / ROAD_CELL), Math.floor(z / ROAD_CELL)));
  if (!list) return Infinity;
  let best = Infinity;
  for (const p of list) {
    const dx = x - p.x, dz = z - p.z;
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export function roadInfoAt(x, z) {
  let best = Infinity, y = 0;
  const list = ROAD_GRID.get(cellKey(Math.floor(x / ROAD_CELL), Math.floor(z / ROAD_CELL)));
  const scan = list && list.length ? list : ROAD_POINTS;
  for (const p of scan) {
    const dx = x - p.x, dz = z - p.z;
    const d = dx * dx + dz * dz;
    if (d < best) { best = d; y = p.y; }
  }
  return { dist: Math.sqrt(best), y };
}

export function isOnRoad(x, z, extra = 0) {
  return roadInfoAt(x, z).dist < ROAD_WIDTH / 2 + extra;
}

/* 부두·다리 위를 걸을 수 있게 하는 발판 목록 */
export const DOCK_DEFS = [
  { id: 'lake', x: -28, z: -14, rot: 1.40, len: 24, w: 4.2 },
  { id: 'river', x: -62, z: 147, rot: 0.17, len: 22, w: 3.8 },
  { id: 'swamp', x: -228, z: 231, rot: -2.44, len: 14, w: 3.4 },
  { id: 'coral', x: 408, z: 143, rot: -2.09, len: 40, w: 4.6 },
  { id: 'harbor', x: 166, z: 330, rot: Math.PI, len: 44, w: 8 },
];
export const PLATFORMS = DOCK_DEFS.map((d) => ({
  ...d,
  y: Math.max(heightAt(d.x, d.z), 0.1) + 0.25,
}));

export function groundHeightAt(x, z) {
  if (activeRealm === 'realm2') return realm2HeightAt(x, z);
  if (activeRealm === 'realm3') return realm3HeightAt(x, z);
  if (activeRealm === 'realm4') return realm4HeightAt(x, z);
  let h = heightAt(x, z);
  const r = roadInfoAt(x, z);
  if (r.dist < ROAD_WIDTH * 0.62 && r.y > h) h = r.y;
  for (const p of PLATFORMS) {
    const dx = x - p.x, dz = z - p.z;
    const cos = Math.cos(p.rot), sin = Math.sin(p.rot);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) < p.w / 2 + 0.35 && lz < 0.6 && lz > -p.len - 1.2) {
      if (p.y > h) h = p.y;
    }
  }
  return h;
}

/* ────────────────────────────── 대기 프리셋 ────────────────────────────── */
const SUN_DIR = new THREE.Vector3(-0.44, 0.30, -0.85).normalize();
export const ATMOSPHERES = {
  land: {
    skyTop: '#2f78c4', skyMid: '#a9d6ea', skyBottom: '#d2e8f0', fog: '#c4dfea', fogDensity: 0.00120,
    sun: '#fff0cf', sunI: 1.55, hemiSky: '#dff2ff', hemiGround: '#5d6b46', hemiI: 1.05,
    waterTint: '#bfe6ff', glitter: 1.0,
  },
  lake: {
    skyTop: '#3b6cae', skyMid: '#ffd0a4', skyBottom: '#eed7b8', fog: '#e8cdae', fogDensity: 0.0015,
    sun: '#ffcf97', sunI: 1.7, hemiSky: '#ffe1c4', hemiGround: '#4f5a3a', hemiI: 0.95,
    waterTint: '#ffd9b0', glitter: 1.25,
  },
  river: {
    skyTop: '#2f7fbf', skyMid: '#b6dcea', skyBottom: '#e4f6ff', fog: '#c8e4ea', fogDensity: 0.0012,
    sun: '#fff4d8', sunI: 1.5, hemiSky: '#dff4ff', hemiGround: '#4c5c40', hemiI: 1.0,
    waterTint: '#cdefff', glitter: 1.0,
  },
  swamp: {
    skyTop: '#5d7d78', skyMid: '#a7b7a0', skyBottom: '#c2c0a2', fog: '#93a898', fogDensity: 0.0032,
    sun: '#dfe8c8', sunI: 0.85, hemiSky: '#cfdcc4', hemiGround: '#39412c', hemiI: 1.15,
    waterTint: '#b9c8a8', glitter: 0.35,
  },
  coral: {
    skyTop: '#1f7fc4', skyMid: '#8fe6ee', skyBottom: '#c8f2f7', fog: '#a8e4ea', fogDensity: 0.0009,
    sun: '#fff6df', sunI: 1.65, hemiSky: '#d8fbff', hemiGround: '#7a7250', hemiI: 1.1,
    waterTint: '#b8f4ff', glitter: 1.15,
  },
  offshore: {
    skyTop: '#1f5f9f', skyMid: '#7fb8d8', skyBottom: '#bcdef0', fog: '#9cc6de', fogDensity: 0.0010,
    sun: '#fff2d8', sunI: 1.5, hemiSky: '#d0ecff', hemiGround: '#3a4a55', hemiI: 1.0,
    waterTint: '#cfefff', glitter: 1.1,
  },
  deep: {
    skyTop: '#0a1e38', skyMid: '#123a5c', skyBottom: '#1f4f6f', fog: '#12263a', fogDensity: 0.0026,
    sun: '#9fc4e0', sunI: 0.55, hemiSky: '#5f8fb0', hemiGround: '#101b22', hemiI: 0.6,
    waterTint: '#9fd8ff', glitter: 0.6,
  },
  /* ── 2세계 대기 ── */
  // fill·fillI: 태양 반대쪽에서 들어오는 보조광(역광 각도에서 지형이 검게 죽지 않게)
  // envI: 하늘 환경맵 반사 세기
  realm2: {
    skyTop: '#3b78c8', skyMid: '#9fd0e8', skyBottom: '#e8f4ec', fog: '#c8e6dc', fogDensity: 0.0015,
    sun: '#fff4d8', sunI: 1.55, hemiSky: '#e6f6ff', hemiGround: '#6a8a54', hemiI: 1.1,
    fill: '#dfeeff', fillI: 0.5, envI: 0.55,
    waterTint: '#cfefff', glitter: 0.9,
  },
  magma: {
    skyTop: '#3a1a3a', skyMid: '#c85a2a', skyBottom: '#ffd08a', fog: '#8a4a3a', fogDensity: 0.0020,
    sun: '#ffd09a', sunI: 1.45, hemiSky: '#ffd0a0', hemiGround: '#5a3428', hemiI: 1.15,
    fill: '#ffc890', fillI: 0.85, envI: 0.5,
    waterTint: '#ffb070', glitter: 0.55,
  },
  blood: {
    skyTop: '#3a2a5a', skyMid: '#c85a7a', skyBottom: '#ffd0d8', fog: '#a86a80', fogDensity: 0.0018,
    sun: '#ffe0d0', sunI: 1.45, hemiSky: '#ffd0dc', hemiGround: '#6a4450', hemiI: 1.2,
    fill: '#ffc0c8', fillI: 0.95, envI: 0.55,
    waterTint: '#ffc0cc', glitter: 0.4,
  },
  legendriver: {
    skyTop: '#163a8a', skyMid: '#4a9ae0', skyBottom: '#d0f4ff', fog: '#7ab8e0', fogDensity: 0.0013,
    sun: '#e8f6ff', sunI: 1.6, hemiSky: '#d0f0ff', hemiGround: '#3a5a6a', hemiI: 1.15,
    fill: '#c8e8ff', fillI: 0.7, envI: 0.6,
    waterTint: '#d0f4ff', glitter: 1.15,
  },
  cherry: {
    skyTop: '#6a9ae0', skyMid: '#ffd0e4', skyBottom: '#fff0f4', fog: '#f6dce4', fogDensity: 0.0011,
    sun: '#fff0e0', sunI: 1.6, hemiSky: '#fff0f8', hemiGround: '#8a7a68', hemiI: 1.2,
    fill: '#ffe0ec', fillI: 0.6, envI: 0.6,
    waterTint: '#ffd0e0', glitter: 1.0,
  },
  crystal: {
    skyTop: '#2a6a9a', skyMid: '#8fe0e8', skyBottom: '#e0faff', fog: '#b8e8f0', fogDensity: 0.0011,
    sun: '#f0ffff', sunI: 1.6, hemiSky: '#e0f8ff', hemiGround: '#5a7a80', hemiI: 1.2,
    fill: '#c8f0ff', fillI: 0.7, envI: 0.65,
    waterTint: '#c8f4ff', glitter: 1.3,
  },
  waterfall: {
    skyTop: '#2a7ab0', skyMid: '#9fe0d8', skyBottom: '#e8fff6', fog: '#b8e8d8', fogDensity: 0.0011,
    sun: '#f6fff0', sunI: 1.6, hemiSky: '#e0fff4', hemiGround: '#4a6a50', hemiI: 1.15,
    fill: '#d0ffe8', fillI: 0.65, envI: 0.6,
    waterTint: '#d0fff4', glitter: 0.9,
  },
  /* ── 3세계 선사시대 대기 ── */
  realm3: {
    skyTop: '#3a7ac0', skyMid: '#a8d8c8', skyBottom: '#f0f0c8', fog: '#cfe4c8', fogDensity: 0.0013,
    sun: '#fff6d8', sunI: 1.65, hemiSky: '#e8f8e8', hemiGround: '#6a7a4a', hemiI: 1.15,
    fill: '#e0f0ff', fillI: 0.55, envI: 0.55,
    waterTint: '#c8f0e0', glitter: 0.9,
  },
  primordial: {
    skyTop: '#2a6a9a', skyMid: '#8fd8d0', skyBottom: '#e8f8e0', fog: '#b8e0d0', fogDensity: 0.0012,
    sun: '#fff4d0', sunI: 1.65, hemiSky: '#e0fff0', hemiGround: '#5a7a5a', hemiI: 1.2,
    fill: '#d0f0ff', fillI: 0.65, envI: 0.6,
    waterTint: '#c8f4e8', glitter: 1.1,
  },
  canyon: {
    skyTop: '#5a8ac8', skyMid: '#ffc890', skyBottom: '#ffe8c8', fog: '#e8c8a8', fogDensity: 0.0013,
    sun: '#ffe8c0', sunI: 1.65, hemiSky: '#ffe8d0', hemiGround: '#8a5a40', hemiI: 1.15,
    fill: '#ffd8b8', fillI: 0.65, envI: 0.55,
    waterTint: '#ffe0c0', glitter: 0.8,
  },
  /* ── 새 3세계 (천공의 성운) 대기 ── */
  realm4: {
    skyTop: '#0e1a4a', skyMid: '#4a3a9a', skyBottom: '#a890e8', fog: '#6a5ab8', fogDensity: 0.0016,
    sun: '#e8e0ff', sunI: 1.45, hemiSky: '#c8c0ff', hemiGround: '#4a4480', hemiI: 1.1,
    fill: '#b8a8ff', fillI: 0.75, envI: 0.6,
    waterTint: '#c8b8ff', glitter: 1.1,
  },
  nebula: {
    skyTop: '#120e3a', skyMid: '#4a2f9a', skyBottom: '#b88ae8', fog: '#6a4ab8', fogDensity: 0.0017,
    sun: '#f0e4ff', sunI: 1.45, hemiSky: '#d0c0ff', hemiGround: '#4a3a80', hemiI: 1.15,
    fill: '#c0a8ff', fillI: 0.85, envI: 0.6,
    waterTint: '#c8a8ff', glitter: 1.3,
  },
  aurora: {
    skyTop: '#0e2a4a', skyMid: '#3a8a9a', skyBottom: '#a8f0e0', fog: '#5aa8a8', fogDensity: 0.0014,
    sun: '#e8fff8', sunI: 1.5, hemiSky: '#c8fff4', hemiGround: '#3a5a68', hemiI: 1.15,
    fill: '#b0ffe8', fillI: 0.75, envI: 0.6,
    waterTint: '#a8fff0', glitter: 1.2,
  },
  skyreef: {
    skyTop: '#1a5a9a', skyMid: '#7ac8f0', skyBottom: '#e8f8ff', fog: '#a8d8f4', fogDensity: 0.0011,
    sun: '#ffffff', sunI: 1.6, hemiSky: '#d8f4ff', hemiGround: '#5a7a9a', hemiI: 1.2,
    fill: '#c8f0ff', fillI: 0.7, envI: 0.65,
    waterTint: '#c8f4ff', glitter: 1.3,
  },
  starfall: {
    skyTop: '#2a1454', skyMid: '#8a4ab8', skyBottom: '#ffb8e8', fog: '#9a6ac8', fogDensity: 0.0015,
    sun: '#ffe8ff', sunI: 1.45, hemiSky: '#ffd8ff', hemiGround: '#5a3a78', hemiI: 1.15,
    fill: '#ffb8f0', fillI: 0.85, envI: 0.6,
    waterTint: '#ffb8f0', glitter: 1.35,
  },
};

function atmosphereKeyAt(x, z) {
  const b = fishingBiomeAt(x, z);
  if (b) return b;
  if (activeRealm === 'realm2') {
    if (realm2LavaDistClose(x, z)) return 'magma';
    if (realm2BloodDistClose(x, z)) return 'blood';
    if (realm2CherryDistClose(x, z)) return 'cherry';
    if (realm2CrystalDistClose(x, z)) return 'crystal';
    if (realm2WaterfallDistClose(x, z)) return 'waterfall';
    if (realm2RiverDistClose(x, z)) return 'legendriver';
    return 'realm2';
  }
  if (activeRealm === 'realm3') return 'realm3';
  if (activeRealm === 'realm4') {
    if (realm4NebulaClose(x, z)) return 'nebula';
    if (realm4StarfallClose(x, z)) return 'starfall';
    if (realm4SkyreefClose(x, z)) return 'skyreef';
    if (realm4AuroraClose(x, z)) return 'aurora';
    return 'realm4';
  }
  if (swampDepth(x, z) > -26) return 'swamp';
  return 'land';
}

/* ────────────────────────────── 높이 텍스처 ────────────────────────────── */
const FIELD_SPAN = WORLD_SIZE + 300;
function buildHeightField(size) {
  const data = new Uint16Array(size * size);
  for (let iz = 0; iz < size; iz++) {
    for (let ix = 0; ix < size; ix++) {
      const x = -FIELD_SPAN / 2 + (ix + 0.5) / size * FIELD_SPAN;
      const z = -FIELD_SPAN / 2 + (iz + 0.5) / size * FIELD_SPAN;
      data[iz * size + ix] = THREE.DataUtils.toHalfFloat(heightAt(x, z));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  return tex;
}

/* ────────────────────────────── 빌드 ────────────────────────────── */
export function buildWorld(scene, { quality = 'auto' } = {}) {
  const root = new THREE.Group();
  root.name = 'world';
  // 하늘·해·구름·새는 두 세계가 함께 쓰므로 별도 그룹에 둔다 (세계 전환 시 섬만 숨긴다)
  const skyRoot = new THREE.Group();
  skyRoot.name = 'sky';
  scene.add(skyRoot);
  const isTouchLike = typeof window !== 'undefined'
    && (('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0);
  const isMobile = isTouchLike || (typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 760);
  // 화질 기본값이 '고화질'이라 아이패드·스마트폰에서도 그림자가 기본으로 켜진다.
  // (실제 그림자 패스 on/off 는 main.js 의 applyQuality 가 담당한다)
  const shadows = true;

  const startAtmo = ATMOSPHERES.land;
  const fogColor = new THREE.Color(startAtmo.fog);
  scene.fog = new THREE.FogExp2(fogColor, startAtmo.fogDensity);
  scene.background = fogColor;

  /* 하늘·해·구름·새 */
  const theme = {
    skyTop: startAtmo.skyTop, skyMid: startAtmo.skyMid, skyBottom: startAtmo.skyBottom,
    sun: startAtmo.sun, sunPos: [-230, 118, -430], sunDir: SUN_DIR.toArray(), night: false,
  };
  const sky = buildSkyDome(theme);
  skyRoot.add(sky);
  const sun = buildSun(theme);
  sun.scale.setScalar(0.6);
  skyRoot.add(sun);
  const clouds = buildClouds(false);
  clouds.scale.setScalar(2.6);
  clouds.position.set(0, 30, 0);
  skyRoot.add(clouds);
  const birds = buildBirds(8);
  birds.scale.setScalar(5);
  skyRoot.add(birds);

  /* 조명 */
  const hemi = new THREE.HemisphereLight(startAtmo.hemiSky, startAtmo.hemiGround, startAtmo.hemiI);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(startAtmo.sun, startAtmo.sunI);
  dir.position.set(-110, 118, -140);
  if (shadows) {
    dir.castShadow = true;
    // 기기와 관계없이 2048×2048 부드러운 그림자(PCFSoft)를 유지한다
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 360;
    dir.shadow.camera.left = -78;
    dir.shadow.camera.right = 78;
    dir.shadow.camera.top = 78;
    dir.shadow.camera.bottom = -78;
    dir.shadow.bias = -0.0004;
    dir.shadow.normalBias = 0.03;
  }
  scene.add(dir);
  scene.add(dir.target);
  // 그림자 쪽을 살짝 들어 올리는 필 라이트
  const fill = new THREE.DirectionalLight(0xbfd8ea, 0.35);
  fill.position.set(90, 60, 120);
  scene.add(fill);

  /* 지형 */
  const SEG = isTouchLike ? 224 : 256;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    // 경사면은 바위색
    const hx = heightAt(x + 3, z), hz = heightAt(x, z + 3);
    const slope = Math.min(1, Math.hypot(h - hx, h - hz) / 4.2);
    let [r, g, b] = landTint(x, z, h);
    if (h > 2 && slope > 0.42) {
      const t = Math.min(1, (slope - 0.42) * 2.4) * 0.7;
      r = lerp(r, 0.40, t); g = lerp(g, 0.40, t); b = lerp(b, 0.38, t);
    }
    // 지형 디테일 얼룩
    const m = 0.86 + fbm(x * 0.045 + 7, z * 0.045 + 3, 3) * 0.28;
    colors[i * 3] = srgbToLinear(clamp01(r * m));
    colors[i * 3 + 1] = srgbToLinear(clamp01(g * m));
    colors[i * 3 + 2] = srgbToLinear(clamp01(b * m));
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMap = groundDetail();
  const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, map: terrainMap, roughness: 0.94, metalness: 0.0,
    envMapIntensity: 0.25,
  }));
  terrain.receiveShadow = shadows;
  root.add(terrain);

  /* 물 */
  const fieldSize = 1024;
  const heightField = buildHeightField(fieldSize);
  const waterGeo = buildWaterGeometry(isTouchLike ? 200 : 224);
  const water = new THREE.Mesh(waterGeo, makeWaterMaterial(fogColor, startAtmo.fogDensity, heightField));
  water.renderOrder = 2;
  water.frustumCulled = false;
  root.add(water);

  /* 도로 */
  const road = buildRoadMesh();
  root.add(road);
  const bridgeGroup = buildBridgeRails();
  root.add(bridgeGroup);

  /* 도로 가로등 */
  root.add(buildRoadLamps());
  /* 도로 이정표 */
  const signDefs = [
    { x: 18, z: 34, rot: -0.5, text: '호수 부두', sub: '← 400m · 잔잔한 호수', icon: '🌅' },
    { x: 50, z: 38, rot: 1.2, text: '산호초 부두', sub: '→ 600m · 산호초 바다', icon: '🐠' },
    { x: 6, z: 62, rot: 2.2, text: '늪지 부두', sub: '← 500m · 안개 늪', icon: '🌫️' },
    { x: 60, z: 60, rot: 0.2, text: '보트 선착장', sub: '→ 450m · 바다로', icon: '⛵' },
  ];
  for (const s of signDefs) {
    const g = buildSignpost(s.text, s.sub, s.icon);
    g.position.set(s.x, heightAt(s.x, s.z) + 0.02, s.z);
    g.rotation.y = s.rot;
    root.add(g);
  }

  /* 식생 */
  const vegetation = buildVegetation({ shadows, isTouchLike });
  root.add(vegetation.group);

  /* 마을·시설 */
  const shopGroups = [];
  const shopPoints = [];
  for (const shop of SHOPS) {
    const g = buildShop(shop);
    g.position.set(shop.x, heightAt(shop.x, shop.z) + 0.02, shop.z);
    g.rotation.y = shop.rot;
    root.add(g);
    shopGroups.push({ shop, group: g });
    shopPoints.push({ x: shop.x, z: shop.z, r: 7.5 });
  }

  /* 아쿠아리움 수조 */
  const tank = buildAquariumTank();
  const tankPos = { x: 112, z: 40 };
  tank.group.position.set(tankPos.x, heightAt(tankPos.x, tankPos.z) + 0.02, tankPos.z);
  // 유리 앞면이 섬 안쪽(마을 방향, -X)을 바라보게
  tank.group.rotation.y = -Math.PI / 2;
  root.add(tank.group);
  // 수조 레벨 표시 (유리 앞 명패)
  const levelSign = makeLevelSign();
  if (levelSign) {
    levelSign.mesh.position.set(tankPos.x - 3.7, heightAt(tankPos.x, tankPos.z) + 4.7, tankPos.z + 5.0);
    levelSign.mesh.rotation.y = -Math.PI / 2;
    root.add(levelSign.mesh);
  }

  /* 선사시대 수조 (초대형 전시관) */
  const preTank = buildPrehistoricTank();
  const preShop = SHOPS.find((s) => s.id === 'prehistoric');
  const prePos = preShop ? { x: preShop.x, z: preShop.z } : { x: 148, z: 104 };
  preTank.group.position.set(prePos.x, heightAt(prePos.x, prePos.z) + 0.02, prePos.z);
  preTank.group.rotation.y = preShop ? preShop.rot : -2.4;
  root.add(preTank.group);

  /* 마을 소품·광장 */
  const villageProps = buildVillageProps(heightAt(44, 32), { isMobile });
  root.add(villageProps);

  /* 1세계 선사시대 공룡 농장 — 동쪽 평탄 빈터 (3세계 농장과 같은 save.dinoFarm 공유) */
  const islandFarm = buildDinoFarm({
    name: 'islandFarm', x: ISLAND_FARM.x, z: ISLAND_FARM.z, fenceR: ISLAND_FARM.fenceR, heightAt, shadows,
  });
  root.add(islandFarm.group);

  /* 부두 */
  const docks = [];
  for (const d of DOCK_DEFS) {
    const g = buildDock(d.len, d.w, d.id);
    g.position.set(d.x, Math.max(heightAt(d.x, d.z), 0.1) + 0.05, d.z);
    g.rotation.y = d.rot;
    root.add(g);
    docks.push(d);
  }

  /* 가로등 */
  const lampSpots = [[20, 30], [52, 20], [10, 72], [86, 52], [-10, 44], [140, 300]];
  for (const [x, z] of lampSpots) {
    const g = buildLamp();
    g.position.set(x, heightAt(x, z) + 0.02, z);
    root.add(g);
  }

  /* 자동차 */
  const carGroup = buildCar('pickup');
  const carPos = { x: 34, z: 62 };
  carGroup.position.set(carPos.x, groundHeightAt(carPos.x, carPos.z), carPos.z);
  carGroup.rotation.y = Math.PI;
  root.add(carGroup);

  /* 보트 (선착장) */
  const boatGroups = {};
  const boatDefs = [
    { id: 'rowboat', x: 172, z: 376, rot: Math.PI },
    { id: 'fisher', x: 181, z: 381, rot: Math.PI },
    { id: 'yacht', x: 190, z: 387, rot: Math.PI },
  ];
  for (const b of boatDefs) {
    const g = buildBoatModel(b.id);
    g.position.set(b.x, 0.32, b.z);
    g.rotation.y = b.rot;
    g.visible = b.id === 'rowboat';
    root.add(g);
    boatGroups[b.id] = g;
  }

  /* 물속 물고기 실루엣 (부두 주변) */
  const schools = buildFishSchools(DOCK_DEFS);
  root.add(schools.mesh);

  /* 2세계 포탈 (섬 마을 동쪽) */
  const portalGate = buildPortalGate({ mode: 'island', active: false });
  portalGate.position.set(REALM2.islandPortal.x, heightAt(REALM2.islandPortal.x, REALM2.islandPortal.z) + 0.02, REALM2.islandPortal.z);
  portalGate.rotation.y = REALM2.islandPortal.yaw;
  root.add(portalGate);
  const portalSign = buildSignpost('2세계 포탈', '차원 부품 3개를 모으면 열린다', '🌀');
  portalSign.position.set(REALM2.islandPortal.x - 5.4, heightAt(REALM2.islandPortal.x - 5.4, REALM2.islandPortal.z + 3) + 0.02, REALM2.islandPortal.z + 3);
  portalSign.rotation.y = REALM2.islandPortal.yaw + 0.4;
  root.add(portalSign);

  scene.add(root);

  /* ── 2세계 ── */
  const realm2 = buildRealm2({ shadows, isTouchLike });
  scene.add(realm2.group);

  /* ── 3세계 (선사시대) ── */
  const realm3 = buildRealm3({ shadows, isTouchLike });
  scene.add(realm3.group);

  /* ── 새 3세계 (천공의 성운) ── */
  const realm4 = buildRealm4({ shadows, isTouchLike });
  scene.add(realm4.group);

  /* 충돌체 */
  const colliders = [];
  for (const shop of SHOPS) colliders.push({ x: shop.x, z: shop.z, r: shop.id === 'aquarium' ? 8 : shop.id === 'prehistoric' ? 22 : 5.5 });
  colliders.push({ x: tankPos.x, z: tankPos.z, hw: 7.8, hd: 4.0, rot: -Math.PI / 2 });
  colliders.push({ x: prePos.x, z: prePos.z, hw: 22.6, hd: 15.4, rot: preShop ? preShop.rot : -2.4 });
  colliders.push({ x: 42, z: 30, r: 4 });
  colliders.push({ x: 34, z: 62, r: 2.6 });
  colliders.push({ x: REALM2.islandPortal.x, z: REALM2.islandPortal.z, r: 3.4 });
  for (const c of islandFarm.colliders) colliders.push(c);
  const realm2Colliders = realm2.colliders || [
    { x: REALM2.returnPortal.x, z: REALM2.returnPortal.z, r: 3.4 },
  ];
  const realm3Colliders = realm3.colliders || [
    { x: REALM3.returnPortal.x, z: REALM3.returnPortal.z, r: 4.9 },
  ];
  const realm4Colliders = realm4.colliders || [];

  /* 미니맵 */
  const minimap = buildMinimapCanvas(220);
  const minimapRealm2 = buildRealm2Minimap(220);
  const minimapRealm3 = buildRealm3Minimap(220);
  const minimapRealm4 = buildRealm4Minimap(220);

  /* 대기 상태 */
  const atmo = {
    key: 'land',
    acc: 0,
    cur: {
      skyTop: new THREE.Color(startAtmo.skyTop),
      skyMid: new THREE.Color(startAtmo.skyMid),
      skyBottom: new THREE.Color(startAtmo.skyBottom),
      fog: new THREE.Color(startAtmo.fog),
      fogDensity: startAtmo.fogDensity,
      sun: new THREE.Color(startAtmo.sun),
      sunI: startAtmo.sunI,
      hemiSky: new THREE.Color(startAtmo.hemiSky),
      hemiGround: new THREE.Color(startAtmo.hemiGround),
      hemiI: startAtmo.hemiI,
      fill: new THREE.Color('#bfd8ea'),
      fillI: 0.35,
      envI: 0.55,
      glitter: startAtmo.glitter,
      waterTint: new THREE.Color(startAtmo.waterTint),
    },
  };
  const tmpC = new THREE.Color();
  const applyAtmosphere = (key, k) => {
    const p = ATMOSPHERES[key] || ATMOSPHERES.land;
    const c = atmo.cur;
    c.skyTop.lerp(tmpC.set(p.skyTop), k);
    c.skyMid.lerp(tmpC.set(p.skyMid), k);
    c.skyBottom.lerp(tmpC.set(p.skyBottom), k);
    c.fog.lerp(tmpC.set(p.fog), k);
    c.sun.lerp(tmpC.set(p.sun), k);
    c.hemiSky.lerp(tmpC.set(p.hemiSky), k);
    c.hemiGround.lerp(tmpC.set(p.hemiGround), k);
    c.fill.lerp(tmpC.set(p.fill || '#bfd8ea'), k);
    c.waterTint.lerp(tmpC.set(p.waterTint), k);
    c.fogDensity = lerp(c.fogDensity, p.fogDensity, k);
    c.sunI = lerp(c.sunI, p.sunI, k);
    c.hemiI = lerp(c.hemiI, p.hemiI, k);
    c.fillI = lerp(c.fillI, p.fillI === undefined ? 0.35 : p.fillI, k);
    c.envI = lerp(c.envI, p.envI === undefined ? 0.55 : p.envI, k);
    c.glitter = lerp(c.glitter, p.glitter, k);

    scene.fog.color.copy(c.fog);
    scene.fog.density = c.fogDensity;
    scene.background.copy(c.fog);
    dir.color.copy(c.sun);
    dir.intensity = c.sunI;
    hemi.color.copy(c.hemiSky);
    hemi.groundColor.copy(c.hemiGround);
    hemi.intensity = c.hemiI;
    // 태양 반대편 보조광 — 역광 각도에서도 그늘진 면이 살아 있게 한다
    fill.color.copy(c.fill);
    fill.intensity = c.fillI;
    if (scene.environment) scene.environmentIntensity = c.envI;
    const su = sky.userData.uniforms;
    if (su) {
      su.uTop.value.copy(c.skyTop);
      su.uMid.value.copy(c.skyMid);
      su.uBottom.value.copy(c.skyBottom);
      su.uSunColor.value.copy(c.sun);
    }
    const wu = water.material.uniforms;
    wu.uSkyTop.value.copy(c.skyTop);
    wu.uSkyHorizon.value.copy(c.skyMid).lerp(c.skyBottom, 0.55);
    wu.uSunColor.value.copy(c.sun);
    wu.uFog.value.copy(c.fog);
    wu.uFogDensity.value = c.fogDensity;
    wu.uGlitter.value = c.glitter;
    wu.uWaterTint.value.copy(c.waterTint);
  };
  applyAtmosphere('land', 1);

  const api = {
    root, skyRoot, scene, sky, sun, clouds, birds, terrain, water, vegetation: vegetation.group, vegInfo: vegetation.info,
    lights: { hemi, dir, fill },
    shops: shopGroups, tank, preTank, tankPos, prePos, docks, carGroup, boatGroups, colliders, minimap, levelSign,
    islandFarm, islandFarmPos: { x: ISLAND_FARM.x, z: ISLAND_FARM.z }, islandFarmR: ISLAND_FARM.fenceR,
    realm2, minimapRealm2, portalGate, realm3, minimapRealm3, realm4, minimapRealm4, realm: 'island',
    shadows, atmo,
    setPortalActive(on) { if (portalGate.userData.setActive) portalGate.userData.setActive(!!on); },
    setRealm(id) {
      const r2 = id === 'realm2';
      const r3 = id === 'realm3';
      const r4 = id === 'realm4';
      setActiveRealm(r4 ? 'realm4' : r3 ? 'realm3' : r2 ? 'realm2' : 'island');
      api.realm = r4 ? 'realm4' : r3 ? 'realm3' : r2 ? 'realm2' : 'island';
      root.visible = !r2 && !r3 && !r4;
      realm2.setVisible(r2);
      realm3.setVisible(r3);
      realm4.setVisible(r4);
      api.colliders = r4 ? realm4Colliders : r3 ? realm3Colliders : r2 ? realm2Colliders : colliders;
      atmo.key = r4 ? 'realm4' : r3 ? 'realm3' : r2 ? 'realm2' : 'land';
      applyAtmosphere(atmo.key, 1);
      return api.realm;
    },
    update(dt, t, playerPos, camPos) {
      if (camPos) {
        sky.position.set(camPos.x, camPos.y - 30, camPos.z);
        sun.position.set(camPos.x + theme.sunPos[0], theme.sunPos[1], camPos.z + theme.sunPos[2]);
      }
      clouds.children.forEach((c, i) => {
        c.position.x += Math.sin(t * 0.02 + i) * dt * 1.4;
        if (c.position.x > 380) c.position.x = -380;
      });
      if (camPos) clouds.position.set(camPos.x, 0, camPos.z);
      if (birds.userData.update) birds.userData.update(t);

      // 대기 전환 (바이옴) — 두 세계 공통. 매 프레임 색 계산을 피하려고 0.1초 간격으로만 적용
      if (playerPos) {
        const key = atmosphereKeyAt(playerPos.x, playerPos.z);
        if (key !== atmo.key) { atmo.key = key; atmo.acc = 1; }
        atmo.acc += dt;
        if (atmo.acc >= 0.1) {
          applyAtmosphere(atmo.key, Math.min(1, atmo.acc * 2.2));
          atmo.acc = 0;
        }
      }

      if (root.visible) {
        water.material.uniforms.uTime.value = t;
        if (vegetation.update) vegetation.update(t, dt, playerPos);
        // 수조·소품은 가까울 때만 갱신·렌더한다 (멀리 있는 수조 안 물고기는 그리지 않아 draw call을 아낀다)
        if (playerPos) {
          const dTank = Math.hypot(playerPos.x - tankPos.x, playerPos.z - tankPos.z);
          tank.inner.visible = dTank < 85;
          if (dTank < 85) tank.update(dt, t);
          const dPre = Math.hypot(playerPos.x - prePos.x, playerPos.z - prePos.z);
          preTank.inner.visible = dPre < 160;
          if (dPre < 160) preTank.update(dt, t);
          if (dTank < 90) schools.update(t, playerPos);
        } else {
          tank.update(dt, t);
          preTank.update(dt, t);
        }
        // 1세계 공룡 농장 — 거리·시야 컬링과 지연 생성을 farm 모듈이 맡는다
        islandFarm.update(t, dt, playerPos);
        if (villageProps.userData.update) villageProps.userData.update(t);
        if (portalGate.userData.update) portalGate.userData.update(t);
      } else if (realm2.group.visible) {
        // 2세계에 있는 동안은 섬 오브젝트를 아예 건너뛴다
        realm2.update(t, dt);
      } else if (realm3.group.visible) {
        realm3.update(t, dt, playerPos);
      } else if (realm4.group.visible) {
        realm4.update(t, dt, playerPos);
      }
      if (playerPos && dir.shadow) {
        dir.position.set(playerPos.x - 75, 128, playerPos.z - 95);
        dir.target.position.set(playerPos.x, 0, playerPos.z);
        dir.target.updateMatrixWorld();
      }
    },
    showBoat(id, on) { if (boatGroups[id]) boatGroups[id].visible = on; },
    setTankLevel(level) { if (levelSign) levelSign.set(level); if (tank.setLevel) tank.setLevel(level); },
  };
  return api;
}

/* ────────────────────────────── 물 지오메트리·셰이더 ────────────────────────────── */
function waterVertexColorRaw(x, z, h) {
  const depth = Math.max(0, -h);
  const biome = fishingBiomeAt(x, z) || 'coral';
  let base;
  if (biome === 'lake' || biome === 'river' || biome === 'swamp') {
    base = BIOME_WATER_COLOR[biome];
  } else {
    const a = smoothstep((depth - 6) / 14);
    const b = smoothstep((depth - 20) / 18);
    const c1 = BIOME_WATER_COLOR.coral, c2 = BIOME_WATER_COLOR.offshore, c3 = BIOME_WATER_COLOR.deep;
    base = [
      lerp(lerp(c1[0], c2[0], a), c3[0], b),
      lerp(lerp(c1[1], c2[1], a), c3[1], b),
      lerp(lerp(c1[2], c2[2], a), c3[2], b),
    ];
  }
  // 얕은 물은 모래빛이 살짝 비친다
  const shallow = 1 - Math.min(1, depth / 2.2);
  const sandR = 0.20, sandG = 0.30, sandB = 0.27;
  let r = lerp(base[0], sandR, shallow * 0.30);
  let g = lerp(base[1], sandG, shallow * 0.30);
  let b = lerp(base[2], sandB, shallow * 0.26);
  return [r, g, b];
}
function waterType(x, z) {
  const b = fishingBiomeAt(x, z);
  return b === 'swamp' ? 2 : (b === 'lake' || b === 'river') ? 1 : 0;
}

function buildWaterGeometry(segCount) {
  const g = new THREE.BufferGeometry();
  const n = segCount + 1;
  const positions = new Float32Array(n * n * 3);
  const colors = new Float32Array(n * n * 3);
  const types = new Float32Array(n * n);
  const step = FIELD_SPAN / segCount;
  const half = FIELD_SPAN / 2;
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix;
      const x = -half + ix * step, z = -half + iz * step;
      positions[i * 3] = x;
      positions[i * 3 + 1] = SEA_LEVEL;
      positions[i * 3 + 2] = z;
      const c = waterVertexColorRaw(x, z, heightAt(x, z));
      colors[i * 3] = srgbToLinear(c[0]);
      colors[i * 3 + 1] = srgbToLinear(c[1]);
      colors[i * 3 + 2] = srgbToLinear(c[2]);
      types[i] = waterType(x, z);
    }
  }
  const indices = [];
  for (let iz = 0; iz < segCount; iz++) {
    for (let ix = 0; ix < segCount; ix++) {
      const a = iz * n + ix, b = a + 1, c = a + n, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aType', new THREE.BufferAttribute(types, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function makeWaterMaterial(fogColor, fogDensity, heightField) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
      uSunColor: { value: new THREE.Color('#fff3c9') },
      uSkyTop: { value: new THREE.Color('#2f78c4') },
      uSkyHorizon: { value: new THREE.Color('#cfe4ee') },
      uFog: { value: fogColor.clone() },
      uFogDensity: { value: fogDensity },
      uWaterTint: { value: new THREE.Color('#bfe6ff') },
      uGlitter: { value: 1.0 },
      uHeight: { value: heightField },
      uHalf: { value: FIELD_SPAN / 2 },
      uWorldSize: { value: FIELD_SPAN },
    },
    vertexShader: `
      attribute vec3 color;
      attribute float aType;
      varying vec3 vColor;
      varying vec3 vWorld;
      varying float vType;
      uniform float uTime;
      void main() {
        vColor = color;
        vType = aType;
        vec3 p = position;
        float h = sin(p.x * 0.105 + uTime * 0.9) * 0.085
                + sin(p.z * 0.148 - uTime * 0.78) * 0.065
                + sin((p.x + p.z) * 0.052 + uTime * 0.55) * 0.07
                + sin((p.x - p.z) * 0.24 + uTime * 1.55) * 0.03
                + sin((p.x * 1.7 + p.z * 1.3) + uTime * 2.2) * 0.012;
        p.y += h;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying vec3 vWorld;
      varying float vType;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFog;
      uniform vec3 uWaterTint;
      uniform float uFogDensity;
      uniform float uGlitter;
      uniform sampler2D uHeight;
      uniform float uHalf;
      uniform float uWorldSize;

      float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                   mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float waveH(vec2 q, float t) {
        return sin(q.x * 0.105 + t * 0.9) * 0.085
             + sin(q.y * 0.148 - t * 0.78) * 0.065
             + sin((q.x + q.y) * 0.052 + t * 0.55) * 0.07
             + sin((q.x - q.y) * 0.24 + t * 1.55) * 0.03
             + sin((q.x * 1.7 + q.y * 1.3) + t * 2.2) * 0.012;
      }
      void main() {
        vec2 huv = (vWorld.xz + uHalf) / uWorldSize;
        float terrainH = texture2D(uHeight, huv).r;
        float depth = max(0.0, -terrainH);

        vec3 viewDir = normalize(cameraPosition - vWorld);
        float dist = length(cameraPosition - vWorld);
        float detail = clamp(1.0 - dist / 300.0, 0.10, 1.0);
        float amp = mix(0.35, 1.0, clamp(depth / 2.5, 0.0, 1.0));

        // 파도 노멀 (해석적 미분)
        float e = 0.7;
        float h0 = waveH(vWorld.xz, uTime);
        float hx = waveH(vWorld.xz + vec2(e, 0.0), uTime);
        float hz = waveH(vWorld.xz + vec2(0.0, e), uTime);
        vec3 n = normalize(vec3(-(hx - h0) / e * 2.2 * amp * detail, 1.0, -(hz - h0) / e * 2.2 * amp * detail));
        // 잔물결
        float rx = sin(vWorld.x * 1.9 + uTime * 2.4) * 0.05 + sin(vWorld.x * 0.7 - vWorld.z * 1.3 + uTime * 1.7) * 0.05;
        float rz = cos(vWorld.z * 2.2 - uTime * 2.0) * 0.05 + cos(vWorld.x * 1.1 + vWorld.z * 0.9 + uTime * 1.4) * 0.05;
        n = normalize(n + vec3(rx, 0.0, rz) * detail * 0.8);
        // 아주 먼 곳은 평평하게 (반짝임 폭주 방지)
        n = normalize(mix(vec3(0.0, 1.0, 0.0), n, clamp(detail + 0.15, 0.0, 1.0)));

        vec3 refl = reflect(-viewDir, n);
        float skyT = pow(clamp(refl.y * 0.5 + 0.5, 0.0, 1.0), 1.7);
        vec3 skyCol = mix(uSkyHorizon, uSkyTop, skyT);
        // 물 고유 색을 반사에도 섞어 하얗게 뜨지 않게 한다
        skyCol = mix(skyCol, vColor * 2.4, 0.34);

        float fres = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 5.0);
        float reflAmt = vType > 1.5 ? 0.10 : (vType > 0.5 ? 0.26 : 0.36);

        // 물빛
        float shallow = clamp(depth / 2.4, 0.0, 1.0);
        vec3 body = mix(vColor * 1.15, vColor, shallow);
        float sat = 1.0 + (1.0 - shallow) * 0.25;
        body = mix(vec3(dot(body, vec3(0.2126, 0.7152, 0.0722))), body, sat);
        float deep = smoothstep(10.0, 52.0, depth);
        body = mix(body, body * 0.42 + vec3(0.02, 0.07, 0.13), deep * 0.85);

        vec3 col = mix(body, skyCol, clamp(fres * reflAmt + 0.03, 0.0, 0.80));

        // 햇빛 반짝임
        vec3 sr = reflect(-normalize(uSunDir), n);
        float sd = max(dot(sr, viewDir), 0.0);
        float glint = pow(sd, 220.0) * 3.2 + pow(sd, 30.0) * 0.22 + pow(sd, 6.0) * 0.018;
        float sparkle = 0.45 + 0.55 * vnoise(vWorld.xz * 1.35 + vec2(uTime * 0.7, -uTime * 0.5));
        col += uSunColor * glint * sparkle * uGlitter * (vType > 1.5 ? 0.22 : 1.0);

        // 해안선 바로 앞의 포말 (깊이 1m 이내에만)
        float wob = vnoise(vWorld.xz * 0.55) * 0.5 + vnoise(vWorld.xz * 1.7) * 0.3;
        float shore = 1.0 - smoothstep(0.0, 1.15, depth + (wob - 0.6) * 0.45);
        float wash = sin(uTime * 1.3 - depth * 5.0 + wob * 6.0) * 0.5 + 0.5;
        float foam = smoothstep(0.62, 0.98, shore * (0.62 + wash * 0.55));
        foam = max(foam, smoothstep(0.94, 1.0, shore) * 0.7);
        if (vType > 1.5) foam *= 0.16;   // 늪은 잔잔한 물거품만
        // 잔잔한 물의 작은 거품 점
        foam = max(foam, smoothstep(0.90, 0.995, vnoise(vWorld.xz * 0.75 + uTime * 0.2)) * 0.06 * (1.0 - shore));
        col = mix(col, vec3(0.93, 0.98, 1.0), clamp(foam, 0.0, 0.88));

        float alpha = mix(0.42, 0.96, smoothstep(0.0, 2.2, depth));
        if (vType > 1.5) alpha = max(alpha, 0.82);
        alpha = max(alpha, foam * 0.92);

        float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFog, clamp(fog, 0.0, 0.96));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ────────────────────────────── 도로 메시 ────────────────────────────── */
function buildRoadMesh() {
  const positions = [];
  const idx = [];
  const uvs = [];
  let v = 0;
  for (const line of ROADS) {
    const pts = [];
    for (let i = 0; i < line.length - 1; i++) {
      const [x1, z1] = line[i], [x2, z2] = line[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.max(2, Math.ceil(len / 6));
      for (let j = 0; j <= n; j++) {
        if (i > 0 && j === 0) continue;
        const t = j / n;
        pts.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
      }
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next[0] - prev[0], dz = next[1] - prev[1];
      const L = Math.hypot(dx, dz) || 1;
      dx /= L; dz /= L;
      const nx = -dz, nz = dx;
      const y = Math.max(heightAt(p[0], p[1]) + 0.12, 0.34);
      const hw = ROAD_WIDTH / 2;
      positions.push(p[0] + nx * hw, y, p[1] + nz * hw, p[0] - nx * hw, y, p[1] - nz * hw);
      const vv = i * 0.34;
      uvs.push(0, vv, 1, vv);
      if (i > 0) {
        const a = v - 2, b = v - 1, c = v, d = v + 1;
        idx.push(a, c, b, b, c, d);
      }
      v += 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const map = asphaltTexture();
  if (map) { map.repeat.set(1, 1); }
  const material = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : 0x4c4f55, map, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.2,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

function buildBridgeRails() {
  const g = new THREE.Group();
  const railMat = mat('#7a5a38', { roughness: 0.9, map: woodTexture({ base: '#8a6a44', planks: 2 }) });
  const postGeo = new THREE.BoxGeometry(0.16, 1.1, 0.16);
  const beamGeo = new THREE.BoxGeometry(0.1, 0.12, 3.6);
  const posts = [];
  const beams = [];
  for (let i = 0; i < ROAD_POINTS.length; i += 2) {
    const p = ROAD_POINTS[i];
    if (heightAt(p.x, p.z) > -0.25) continue;
    const next = ROAD_POINTS[Math.min(ROAD_POINTS.length - 1, i + 1)];
    const ang = Math.atan2(next.x - p.x, next.z - p.z);
    const absAng = ang;
    for (const side of [-1, 1]) {
      const ox = Math.cos(absAng) * side * 3.8, oz = -Math.sin(absAng) * side * 3.8;
      posts.push({ x: p.x + ox, y: p.y + 0.55, z: p.z + oz, rot: absAng });
      beams.push({ x: p.x + ox, y: p.y + 1.02, z: p.z + oz, rot: absAng });
      beams.push({ x: p.x + ox, y: p.y + 0.55, z: p.z + oz, rot: absAng });
      // 물속 교각
      const depth = -heightAt(p.x + ox, p.z + oz);
      if (depth > 0.3) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, depth + 1.0, 7), railMat);
        pile.position.set(p.x + ox, p.y - (depth + 1.0) / 2 + 0.3, p.z + oz);
        g.add(pile);
      }
    }
  }
  const dummy = new THREE.Object3D();
  if (posts.length) {
    const pm = new THREE.InstancedMesh(postGeo, railMat, posts.length);
    posts.forEach((it, i) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, it.rot, 0); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix); });
    pm.instanceMatrix.needsUpdate = true;
    pm.castShadow = true;
    g.add(pm);
  }
  if (beams.length) {
    const bm = new THREE.InstancedMesh(beamGeo, railMat, beams.length);
    beams.forEach((it, i) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, it.rot, 0); dummy.updateMatrix(); bm.setMatrixAt(i, dummy.matrix); });
    bm.instanceMatrix.needsUpdate = true;
    g.add(bm);
  }
  return g;
}

/* 가로등 (도로변) */
function buildRoadLamps() {
  const g = new THREE.Group();
  const poleMat = mat('#3b4a52', { roughness: 0.55, metalness: 0.35 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe8b0, emissive: 0xffc060, emissiveIntensity: 1.4, roughness: 0.35,
  });
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.0, 6);
  poleGeo.translate(0, 2.0, 0);
  const headGeo = new THREE.ConeGeometry(0.30, 0.24, 6);
  headGeo.translate(0, 4.16, 0);
  const lanternGeo = new THREE.SphereGeometry(0.15, 8, 6);
  lanternGeo.scale(1, 1.3, 1);
  lanternGeo.translate(0, 3.86, 0);
  const spots = [];
  for (let i = 0; i < ROAD_POINTS.length; i += 9) {
    const p = ROAD_POINTS[i];
    const next = ROAD_POINTS[Math.min(ROAD_POINTS.length - 1, i + 1)];
    const ang = Math.atan2(next.x - p.x, next.z - p.z);
    const side = (i / 9) % 2 ? 1 : -1;
    spots.push({ x: p.x + Math.cos(ang) * side * (ROAD_WIDTH / 2 + 1.0), y: Math.max(p.y, 0.3), z: p.z - Math.sin(ang) * side * (ROAD_WIDTH / 2 + 1.0), rot: ang });
  }
  const dummy = new THREE.Object3D();
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, spots.length);
  spots.forEach((s, i) => { dummy.position.set(s.x, s.y, s.z); dummy.rotation.set(0, s.rot, 0); dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix); });
  poles.instanceMatrix.needsUpdate = true;
  poles.castShadow = true;
  poles.frustumCulled = false;
  g.add(poles);
  const heads = new THREE.InstancedMesh(headGeo, poleMat, spots.length);
  const lanterns = new THREE.InstancedMesh(lanternGeo, lampMat, spots.length);
  spots.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z); dummy.rotation.set(0, s.rot, 0); dummy.updateMatrix();
    heads.setMatrixAt(i, dummy.matrix);
    lanterns.setMatrixAt(i, dummy.matrix);
  });
  heads.instanceMatrix.needsUpdate = true;
  lanterns.instanceMatrix.needsUpdate = true;
  heads.frustumCulled = false;
  lanterns.frustumCulled = false;
  g.add(heads);
  g.add(lanterns);
  return g;
}

/* ────────────────────────────── 지오메트리 병합 ────────────────────────────── */
function mergeGeos(items) {
  // items: [{geo, color:[r,g,b]}...] — 정점 색을 넣어 하나의 메시로
  const pos = [], nor = [], uv = [], col = [];
  for (const it of items) {
    let g = it.geo.index ? it.geo.toNonIndexed() : it.geo;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    const c = it.color || [0.5, 0.5, 0.5];
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0);
      uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      col.push(c[0], c[1], c[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function colored(geo, color) {
  return { geo, color };
}

/* ────────────────────────────── 식생 ────────────────────────────── */
function pineGeometry(seed = 1) {
  const items = [];
  const trunk = new THREE.CylinderGeometry(0.15, 0.26, 2.6, 6);
  trunk.translate(0, 1.3, 0);
  items.push(colored(trunk, [0.34, 0.23, 0.14]));
  const layers = [
    { r: 2.2, h: 3.2, y: 3.1, c: [0.10, 0.24, 0.13] },
    { r: 1.75, h: 2.8, y: 4.2, c: [0.12, 0.28, 0.15] },
    { r: 1.25, h: 2.4, y: 5.2, c: [0.14, 0.31, 0.17] },
    { r: 0.72, h: 1.7, y: 6.1, c: [0.17, 0.35, 0.19] },
  ];
  for (const l of layers) {
    const cone = new THREE.ConeGeometry(l.r, l.h, 8, 1);
    cone.translate(0, l.y, 0);
    items.push(colored(cone, l.c));
  }
  return mergeGeos(items);
}function broadGeometry() {
  const items = [];
  const trunk = new THREE.CylinderGeometry(0.20, 0.32, 3.2, 6);
  trunk.translate(0, 1.6, 0);
  items.push(colored(trunk, [0.33, 0.23, 0.15]));
    const blobs = [
    { x: 0, y: 4.2, z: 0, r: 2.0, c: [0.14, 0.31, 0.15] },
    { x: -1.0, y: 4.5, z: 0.4, r: 1.5, c: [0.17, 0.35, 0.17] },
    { x: 0.9, y: 4.7, z: -0.3, r: 1.6, c: [0.16, 0.33, 0.16] },
    { x: 0.1, y: 5.4, z: 0.2, r: 1.3, c: [0.19, 0.38, 0.19] },
  ];
  for (const b of blobs) {
    const s = new THREE.SphereGeometry(b.r, 9, 7);
    s.translate(b.x, b.y, b.z);
    items.push(colored(s, b.c));
  }
  return mergeGeos(items);
}
function palmGeometry() {
  const items = [];
  // 휘어진 줄기
  let x = 0, y = 0;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.CylinderGeometry(0.14 - i * 0.008, 0.18 - i * 0.008, 1.1, 6);
    seg.rotateZ(-0.06 - i * 0.02);
    seg.translate(x + i * 0.10, y + i * 1.0 + 0.5, 0);
    items.push(colored(seg, [0.44, 0.34, 0.22]));
  }
  const topX = 0.46, topY = 5.1;
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU;
    const leaf = new THREE.ConeGeometry(0.42, 3.0, 4, 1, true);
    leaf.translate(0, 0, 0);
    leaf.rotateZ(Math.PI / 2 - 0.28);
    leaf.rotateY(a);
    leaf.translate(topX + Math.cos(a) * 0.1, topY - 0.1, Math.sin(a) * 0.1);
    items.push(colored(leaf, k % 2 ? [0.20, 0.44, 0.24] : [0.24, 0.50, 0.27]));
  }
  return mergeGeos(items);
}

function bushGeometry() {
  const items = [];
  for (const b of [
    { x: 0, y: 0.45, z: 0, r: 0.75 }, { x: -0.5, y: 0.35, z: 0.2, r: 0.55 },
    { x: 0.45, y: 0.38, z: -0.15, r: 0.6 }, { x: 0.1, y: 0.72, z: 0.1, r: 0.48 },
  ]) {
    const s = new THREE.SphereGeometry(b.r, 8, 6);
    s.translate(b.x, b.y, b.z);
    items.push(colored(s, [0.20, 0.38, 0.20]));
  }
  return mergeGeos(items);
}

function makeInstanced(geo, material, list, transform, { shadows = false, colorFn = null, chunk = 0, cullDist = 0 } = {}) {
  const build = (items) => {
    const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    items.forEach((it, i) => {
      transform(it, dummy);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (colorFn) { colorFn(it, c); if (mesh.setColorAt) mesh.setColorAt(i, c); }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = items.length;
    mesh.castShadow = shadows;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    if (cullDist) {
      // 멀리서 잘 안 보이는 작은 식생 — 플레이어와의 거리에 따라 숨겨 정점 처리량을 아낀다
      mesh.frustumCulled = true;
      mesh.computeBoundingSphere();
      mesh.userData.cullDist = cullDist;
    }
    return mesh;
  };
  // 큰 목록은 지형 구역(청크)별로 나눠 InstancedMesh를 만든다 → 시야(프러스텀)·그림자 카메라 밖 청크는
  // 통째로 건너뛰어 정점 처리량을 크게 줄인다 (화질·배치는 그대로).
  if (!chunk || list.length < 48) return build(list);
  const cells = new Map();
  for (const it of list) {
    const key = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk);
    let arr = cells.get(key);
    if (!arr) { arr = []; cells.set(key, arr); }
    arr.push(it);
  }
  const grp = new THREE.Group();
  for (const items of cells.values()) {
    const mesh = build(items);
    mesh.frustumCulled = true;
    mesh.computeBoundingSphere();
    grp.add(mesh);
  }
  return grp;
}

function buildVegetation({ shadows, isTouchLike = false }) {
  const group = new THREE.Group();
  let seed = 20261213;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const pineGeo = pineGeometry();
  const broadGeo = broadGeometry();
  const palmGeo = palmGeometry();
  const bushGeo = bushGeometry();
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0, flatShading: false });

  const maxTrees = isTouchLike ? 600 : 1000;
  const trees = [];
  const nearBlocked = (x, z) => {
    for (const s of SHOPS) {
      const clear = s.id === 'prehistoric' ? 36 : s.id === 'aquarium' ? 20 : 15;
      if (Math.hypot(x - s.x, z - s.z) < clear) return true;
    }
    for (const p of POIS) if (Math.hypot(x - p.x, z - p.z) < 12) return true;
    if (Math.hypot(x - 42, z - 44) < 58) return true;
    if (Math.hypot(x - 112, z - 40) < 16) return true;
    if (Math.hypot(x - 148, z - 104) < 34) return true;
    if (Math.hypot(x - ISLAND_FARM.x, z - ISLAND_FARM.z) < ISLAND_FARM.fenceR + 10) return true;
    if (roadDistFast(x, z) < ROAD_WIDTH / 2 + 4) return true;
    return false;
  };
  for (let i = 0; i < maxTrees * 5 && trees.length < maxTrees; i++) {
    const x = (rand() * 2 - 1) * 560, z = (rand() * 2 - 1) * 560;
    const h = heightAt(x, z);
    if (h < 1.0 || h > 34) continue;
    if (nearBlocked(x, z)) continue;
    const r = Math.hypot(x, z);
    const R = coastRadius(Math.atan2(z, x));
    if (r > R - 5) continue;
    const isPalm = h < 5.6 && r > R - 120 && rand() > 0.12;
    const s = (isPalm ? 0.72 : 0.68) + rand() * (isPalm ? 0.6 : 1.15);
    let type = 'pine';
    if (isPalm) type = 'palm';
    else if (h < 16 && rand() > 0.62) type = 'broad';
    trees.push({ x, z, h, s, rot: rand() * TAU, type, tint: 0.68 + rand() * 0.24 });
  }
  const pines = trees.filter((t) => t.type === 'pine');
  const broad = trees.filter((t) => t.type === 'broad');
  const palms = trees.filter((t) => t.type === 'palm');
  const scaleTree = (it, d) => {
    d.position.set(it.x, it.h - 0.2, it.z);
    d.rotation.set(0, it.rot, 0);
    d.scale.setScalar(it.s);
  };  group.add(makeInstanced(pineGeo, treeMat, pines, scaleTree, { shadows, chunk: 170, colorFn: (it, c) => c.setScalar(it.tint) }));
  group.add(makeInstanced(broadGeo, treeMat, broad, scaleTree, { shadows, chunk: 170, colorFn: (it, c) => c.setScalar(it.tint) }));
  group.add(makeInstanced(palmGeo, treeMat, palms, scaleTree, { shadows, chunk: 170, colorFn: (it, c) => c.setScalar(it.tint) }));

  // 덤불
  const bushes = [];
  for (let i = 0; i < 1600 && bushes.length < (isTouchLike ? 300 : 450); i++) {
    const x = (rand() * 2 - 1) * 540, z = (rand() * 2 - 1) * 540;
    const h = heightAt(x, z);
    if (h < 1.1 || h > 28) continue;
    if (nearBlocked(x, z)) continue;
    bushes.push({ x, z, h, s: 0.5 + rand() * 1.5, rot: rand() * TAU, tint: 0.85 + rand() * 0.35 });
  }
  group.add(makeInstanced(bushGeo, treeMat, bushes, (it, d) => {
    d.position.set(it.x, it.h - 0.1, it.z); d.rotation.set(0, it.rot, 0); d.scale.setScalar(it.s);
  }, { shadows, chunk: 170, cullDist: 120, colorFn: (it, c) => c.setScalar(it.tint) }));

  // 바위
  const rocks = [];
  for (let i = 0; i < 2000 && rocks.length < (isTouchLike ? 300 : 480); i++) {
    const x = (rand() * 2 - 1) * 540, z = (rand() * 2 - 1) * 540;
    const h = heightAt(x, z);
    if (h < -0.6 || h > 36) continue;
    if (nearBlocked(x, z)) continue;
    rocks.push({ x, z, h, s: 0.5 + rand() * 2.6, rot: rand() * TAU, tint: 0.75 + rand() * 0.5 });
  }
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8b83, roughness: 0.98, metalness: 0.0, flatShading: true });
  group.add(makeInstanced(rockGeo, rockMat, rocks, (it, d) => {
    d.position.set(it.x, it.h + (it.s * 0.25), it.z); d.rotation.set(rand() * 0.3, it.rot, rand() * 0.3);
    d.scale.set(it.s * 1.5, it.s * 1.0, it.s * 1.4);
  }, { shadows, chunk: 170, cullDist: 145, colorFn: (it, c) => c.setScalar(it.tint) }));

  // 갈대 — 작고 촘촘하게 (늪·강가)
  const reeds = [];
  const addReed = (x, z, h) => {
    if (reeds.length >= (isTouchLike ? 1300 : 2000)) return;
    reeds.push({ x, z, h: Math.max(h, 0.02), s: 0.55 + rand() * 0.65, rot: rand() * TAU });
  };
  for (let i = 0; i < 900; i++) {
    const a = rand() * TAU, d = 6 + rand() * 132;
    const x = -235 + Math.cos(a) * d, z = 205 + Math.sin(a) * d;
    const h = heightAt(x, z);
    if (h > 0.9 || h < -1.6) continue;
    if (swampDepth(x, z) < -8) continue;
    for (let k = 0; k < 3; k++) addReed(x + (rand() - 0.5) * 2.6, z + (rand() - 0.5) * 2.6, h);
  }
  for (let i = 0; i < 500; i++) {
    const t = rand();
    const seg = Math.min(RIVER.length - 2, Math.floor(t * (RIVER.length - 1)));
    const [x1, z1] = RIVER[seg], [x2, z2] = RIVER[seg + 1];
    const k = rand();
    const x = x1 + (x2 - x1) * k + (rand() - 0.5) * 16;
    const z = z1 + (z2 - z1) * k + (rand() - 0.5) * 16;
    const h = heightAt(x, z);
    if (h > 0.7 || h < -1.4) continue;
    addReed(x, z, h);
  }
  const reedGeo = mergeGeos([
    colored(new THREE.PlaneGeometry(0.7, 1.0).translate(0, 0.5, 0), [1, 1, 1]),
    colored(new THREE.PlaneGeometry(0.7, 1.0).rotateY(Math.PI / 2).translate(0, 0.5, 0), [1, 1, 1]),
  ]);
  const reedTex = reedTexture();
  const reedMat = new THREE.MeshStandardMaterial({
    map: reedTex, color: 0xffffff, alphaTest: 0.35, side: THREE.DoubleSide,
    roughness: 0.92, metalness: 0, transparent: false, vertexColors: true,
  });
  const reedWind = addWind(reedMat, 0.12);
  group.add(makeInstanced(reedGeo, reedMat, reeds, (it, d) => {
    d.position.set(it.x, it.h, it.z); d.rotation.set(0, it.rot, 0); d.scale.set(it.s, it.s * 1.35, it.s);
  }, { chunk: 150, cullDist: 125 }));

  // 수련잎
  const lilies = [];
  for (let i = 0; i < 500 && lilies.length < 90; i++) {
    const x = -235 + (rand() * 2 - 1) * 120, z = 205 + (rand() * 2 - 1) * 110;
    const h = heightAt(x, z);
    if (h > -0.15 || h < -1.6) continue;
    lilies.push({ x, z, s: 0.5 + rand() * 0.9, rot: rand() * TAU });
  }
  const lilyGeo = new THREE.CylinderGeometry(1, 1, 0.03, 12, 1, false, 0.35, TAU - 0.7);
  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x2f6b36, roughness: 0.8, side: THREE.DoubleSide });
  group.add(makeInstanced(lilyGeo, lilyMat, lilies, (it, d) => {
    d.position.set(it.x, 0.04, it.z); d.rotation.set(0, it.rot, 0); d.scale.set(0.55 * it.s, 1, 0.55 * it.s);
  }));
  // 수련꽃
  const lotus = lilies.filter((_, i) => i % 6 === 0).map((l) => ({ ...l, s: l.s * 0.7 }));
  const lotusGeo = new THREE.SphereGeometry(0.22, 8, 6);
  const lotusMat = new THREE.MeshStandardMaterial({ color: 0xffb8d0, emissive: 0x552233, emissiveIntensity: 0.2, roughness: 0.6 });
  group.add(makeInstanced(lotusGeo, lotusMat, lotus, (it, d) => {
    d.position.set(it.x, 0.16, it.z); d.scale.set(it.s, it.s * 0.7, it.s);
  }));

  // 산호 군락 (얕은 바다 바닥)
  const corals = [];
  for (let i = 0; i < 2000 && corals.length < (isTouchLike ? 180 : 300); i++) {
    const x = (rand() * 2 - 1) * 640, z = (rand() * 2 - 1) * 640;
    const h = heightAt(x, z);
    if (h > -0.9 || h < -8.5) continue;
    if (fishingBiomeAt(x, z) !== 'coral') continue;
    corals.push({ x, z, h: h + 0.1, s: 0.45 + rand() * 0.95, rot: rand() * TAU, c: Math.floor(rand() * 5) });
  }
  const coralBranch = mergeGeos([
    colored(new THREE.CylinderGeometry(0.10, 0.16, 1.1, 5).translate(0, 0.55, 0), [1, 1, 1]),
    colored(new THREE.CylinderGeometry(0.06, 0.10, 0.9, 5).rotateZ(0.5).translate(0.28, 0.45, 0), [1, 1, 1]),
    colored(new THREE.CylinderGeometry(0.06, 0.10, 0.9, 5).rotateZ(-0.55).translate(-0.26, 0.42, 0), [1, 1, 1]),
    colored(new THREE.CylinderGeometry(0.05, 0.08, 0.7, 5).rotateZ(0.2).translate(0.05, 0.85, 0.14), [1, 1, 1]),
  ]);
  const coralFan = mergeGeos([
    colored(new THREE.CircleGeometry(0.9, 14, 0, Math.PI).translate(0, 0.15, 0), [1, 1, 1]),
    colored(new THREE.CylinderGeometry(0.06, 0.08, 0.4, 5).translate(0, 0.1, 0), [1, 1, 1]),
  ]);
  const coralBrain = mergeGeos([
    colored(new THREE.SphereGeometry(0.7, 10, 7).scale(1, 0.62, 0.9).translate(0, 0.35, 0), [1, 1, 1]),
  ]);
  const coralMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.0 });
  const coralColors = ['#ff7a6a', '#ffb347', '#c78aff', '#4fd6c0', '#ff5f9e'].map((c) => new THREE.Color(c));
  const cList = [
    { geo: coralBranch, set: corals.filter((c) => c.c === 0) },
    { geo: coralFan, set: corals.filter((c) => c.c === 1 || c.c === 2) },
    { geo: coralBrain, set: corals.filter((c) => c.c >= 3) },
  ];
  for (const { geo: cg, set } of cList) {
    group.add(makeInstanced(cg, coralMat, set, (it, d) => {
      d.position.set(it.x, it.h, it.z); d.rotation.set(0, it.rot, 0);
      d.scale.set(it.s * 1.1, it.s * 1.5, it.s * 1.1);
    }, { chunk: 170, cullDist: 135, colorFn: (it, c) => c.copy(coralColors[it.c]) }));
  }

  // 해초 (얕은 바다·호수 바닥)
  const weeds = [];
  for (let i = 0; i < 700 && weeds.length < 160; i++) {
    const x = (rand() * 2 - 1) * 560, z = (rand() * 2 - 1) * 560;
    const h = heightAt(x, z);
    if (h > -1.0 || h < -6.0) continue;
    weeds.push({ x, z, h, s: 0.6 + rand() * 1.0, rot: rand() * TAU });
  }
  const weedGeo = new THREE.PlaneGeometry(0.24, 1.5).translate(0, 0.75, 0);
  const weedMat = new THREE.MeshStandardMaterial({
    color: 0x2f7f5a, roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.85,
  });
  addWind(weedMat, 0.09);
  group.add(makeInstanced(weedGeo, weedMat, weeds, (it, d) => {
    d.position.set(it.x, it.h, it.z); d.rotation.set(0, it.rot, 0); d.scale.set(it.s, it.s * 1.6, it.s);
  }, { chunk: 170, cullDist: 115 }));

  // 해변 조개·자갈
  const shells = [];
  for (let i = 0; i < 900 && shells.length < 140; i++) {
    const x = (rand() * 2 - 1) * 460, z = (rand() * 2 - 1) * 460;
    const h = heightAt(x, z);
    if (h < 0.25 || h > 1.5) continue;
    shells.push({ x, z, h, s: 0.08 + rand() * 0.14, rot: rand() * TAU, tint: 0.8 + rand() * 0.4 });
  }
  const shellGeo = new THREE.SphereGeometry(1, 7, 5).scale(1, 0.35, 1);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xf0e6d4, roughness: 0.6 });
  group.add(makeInstanced(shellGeo, shellMat, shells, (it, d) => {
    d.position.set(it.x, it.h + 0.02, it.z); d.rotation.set(0, it.rot, 0); d.scale.set(it.s, it.s, it.s * 1.3);
  }, { chunk: 170, cullDist: 65, colorFn: (it, c) => c.setScalar(it.tint) }));

  const cullables = [];
  group.traverse((o) => { if (o.isMesh && o.userData.cullDist) cullables.push(o); });
  return {
    group,
    info: {
      trees: trees.length, palms: palms.length, broad: broad.length, rocks: rocks.length,
      bushes: bushes.length, reeds: reeds.length, lilies: lilies.length, corals: corals.length, weeds: weeds.length,
    },
    count: trees.length,
    update(t, dt, playerPos) {
      if (reedWind.shader) reedWind.shader.uniforms.uTime.value = t;
      // 작은 식생(덤불·바위·갈대·산호·해초·조개)은 일정 거리 밖에서 숨긴다 (청크 단위)
      if (playerPos && cullables.length) {
        for (const m of cullables) {
          const c = m.boundingSphere ? m.boundingSphere.center : null;
          if (!c) continue;
          const d = Math.hypot(playerPos.x - c.x, playerPos.z - c.z);
          const vis = d < m.userData.cullDist + (m.boundingSphere.radius || 0) * 0.5;
          if (m.visible !== vis) m.visible = vis;
        }
      }
    },
  };
}

// 바람 흔들림 셰이더 패치
function addWind(material, strength = 0.13) {
  const rec = { shader: null };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec3 iw = vec3(0.0);
       #ifdef USE_INSTANCING
         iw = instanceMatrix[3].xyz;
       #endif
       float wnd = sin(uTime * 1.7 + iw.x * 0.42 + iw.z * 0.33) * 0.6
                 + sin(uTime * 2.9 + iw.z * 0.71 + iw.x * 0.11) * 0.4;
       float up = max(0.0, transformed.y);
       transformed.x += wnd * ${strength.toFixed(3)} * up;
       transformed.z += wnd * ${(strength * 0.6).toFixed(3)} * up;`,
    );
    rec.shader = shader;
  };
  material.customProgramCacheKey = () => 'wind' + strength;
  return rec;
}

/* ────────────────────────────── 물속 물고기 실루엣 ────────────────────────────── */
function buildFishSchools(docks) {
  const outline = new THREE.Shape();
  outline.moveTo(0.62, 0);
  outline.quadraticCurveTo(0.1, 0.22, -0.22, 0.16);
  outline.lineTo(-0.30, 0.34);
  outline.lineTo(-0.52, 0.02);
  outline.lineTo(-0.30, -0.34);
  outline.lineTo(-0.22, -0.16);
  outline.quadraticCurveTo(0.1, -0.22, 0.62, 0);
  const flat = new THREE.ShapeGeometry(outline, 8);
  flat.rotateX(-Math.PI / 2);
  const side = new THREE.ShapeGeometry(outline, 8);
  const geo = mergeGeos([colored(flat, [1, 1, 1]), colored(side, [1, 1, 1])]);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0a3a3c, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false,
  });
  const PER = 9;
  const mesh = new THREE.InstancedMesh(geo, mat, docks.length * PER);
  mesh.frustumCulled = false;
  const schools = docks.map((d, si) => {
    const fx = -Math.sin(d.rot), fz = -Math.cos(d.rot);
    return {
      cx: d.x + fx * d.len * 0.55,
      cz: d.z + fz * d.len * 0.55,
      items: Array.from({ length: PER }, (_, i) => ({
        phase: (i / PER) * TAU + si * 1.7,
        r: 1.5 + (i % 4) * 0.9,
        y: -0.55 - (i % 3) * 0.25,
        sp: 0.22 + (i % 3) * 0.05,
        s: 0.5 + (i % 5) * 0.12,
      })),
    };
  });
  const dummy = new THREE.Object3D();
  let idx = 0;
  return {
    mesh,
    update(t, playerPos) {
      idx = 0;
      for (const s of schools) {
        for (const it of s.items) {
          const a = t * it.sp + it.phase;
          dummy.position.set(s.cx + Math.cos(a) * it.r, it.y + Math.sin(t * 0.7 + it.phase) * 0.1, s.cz + Math.sin(a) * it.r * 0.7);
          dummy.rotation.set(0, -a + Math.PI, 0);
          dummy.scale.setScalar(it.s);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx++, dummy.matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ────────────────────────────── 위치 이름 ────────────────────────────── */
export function placeNameAt(x, z) {
  if (activeRealm === 'realm2') return realm2PlaceNameAt(x, z);
  if (activeRealm === 'realm3') return realm3PlaceNameAt(x, z);
  if (activeRealm === 'realm4') return realm4PlaceNameAt(x, z);
  if (Math.hypot(x - ISLAND_FARM.x, z - ISLAND_FARM.z) < ISLAND_FARM.fenceR + 18) return '공룡 농장';
  let best = null, bd = 170;
  for (const p of POIS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bd) { bd = d; best = p; }
  }
  if (best) return best.name;
  const b = fishingBiomeAt(x, z);
  if (b) return BIOMES[b].name;
  if (swampDepth(x, z) > -30) return '안개 늪';
  if (-lakeInside(x, z) < 60) return '호숫가';
  return '섬 안';
}

/* ────────────────────────────── 미니맵 ────────────────────────────── */
export function buildMinimapCanvas(size = 200, realm = 'island') {
  if (realm === 'realm2') return buildRealm2Minimap(size);
  if (realm === 'realm3') return buildRealm3Minimap(size);
  if (realm === 'realm4') return buildRealm4Minimap(size);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const scale = WORLD_SIZE / size;
  const heights = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = -HALF + (px + 0.5) * scale;
      const z = -HALF + (py + 0.5) * scale;
      heights[py * size + px] = heightAt(x, z);
    }
  }
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = -HALF + (px + 0.5) * scale;
      const z = -HALF + (py + 0.5) * scale;
      const h = heights[py * size + px];
      let c;
      if (h < 0) {
        const b = fishingBiomeAt(x, z) || 'coral';
        const base = BIOME_WATER_COLOR[b];
        const t = Math.min(1, -h / 16);
        c = [
          255 * lerp(base[0] * 2.0, base[0] * 0.75, t),
          255 * lerp(base[1] * 1.75, base[1] * 0.8, t),
          255 * lerp(base[2] * 1.5, base[2] * 0.9, t),
        ];
      } else {
        const t = landTint(x, z, h);
        // 경사 음영
        const hx = heights[py * size + Math.min(size - 1, px + 1)] - heights[py * size + Math.max(0, px - 1)];
        const hz = heights[Math.min(size - 1, py + 1) * size + px] - heights[Math.max(0, py - 1) * size + px];
        const shade = 1 + (-hx * 0.06 - hz * 0.06) * 1.4;
        c = [255 * t[0] * shade + 18, 255 * t[1] * shade + 22, 255 * t[2] * shade + 14];
      }
      const i = (py * size + px) * 4;
      img.data[i] = Math.max(0, Math.min(255, c[0]));
      img.data[i + 1] = Math.max(0, Math.min(255, c[1]));
      img.data[i + 2] = Math.max(0, Math.min(255, c[2]));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 해안선
  const toPx = (x, z) => [((x + HALF) / WORLD_SIZE) * size, ((z + HALF) / WORLD_SIZE) * size];
  ctx.strokeStyle = 'rgba(240,252,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 360; i++) {
    const th = (i / 360) * TAU;
    const r = coastRadius(th);
    const [px, py] = toPx(Math.cos(th) * r, Math.sin(th) * r);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // 도로 (외곽선 + 본선)
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? 'rgba(246,240,220,0.82)' : 'rgba(20,26,28,0.55)';
    ctx.lineWidth = pass ? Math.max(1, size / 150) : Math.max(2.2, size / 75);
    ctx.lineJoin = 'round';
    for (const line of ROADS) {
      ctx.beginPath();
      line.forEach(([x, z], i) => {
        const [px, py] = toPx(x, z);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
  }
  // 1세계 공룡 농장 울타리 표시
  {
    const [fx, fy] = toPx(ISLAND_FARM.x, ISLAND_FARM.z);
    const fr = Math.max(4, (ISLAND_FARM.fenceR / WORLD_SIZE) * size);
    ctx.strokeStyle = 'rgba(255,208,130,0.92)';
    ctx.lineWidth = Math.max(1.4, size / 140);
    ctx.beginPath(); ctx.arc(fx, fy, fr, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,196,110,0.28)';
    ctx.beginPath(); ctx.arc(fx, fy, fr, 0, TAU); ctx.fill();
  }
  return cv;
}

/* ────────────────────────────── 수조 물고기 ────────────────────────────── */
// 사료 알갱이 — 수면 위에서 물속으로 가라앉는다.
export function makeFeeder({ parent, size = 0.05, count = 16, top = 3.4, xr = 6, zr = 2.4, fall = 0.9, color = 0xffd27a }) {
  const group = new THREE.Group();
  group.userData.noMerge = true;
  parent.add(group);
  const geo = new THREE.SphereGeometry(size, 6, 5);
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.75, metalness: 0.0,
    emissive: new THREE.Color(color), emissiveIntensity: 0.3,
  });
  const pellets = [];
  return {
    group,
    pellets,
    sprinkle(n = count, center = null) {
      const cx = center ? center.x : 0;
      const cz = center ? center.z : 0;
      for (let i = 0; i < n; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx + (Math.random() - 0.5) * xr, top - Math.random() * 0.3, cz + (Math.random() - 0.5) * zr);
        group.add(mesh);
        pellets.push({
          mesh, vy: 0.5 + Math.random() * 0.7, drift: Math.random() * TAU,
          spin: 0.6 + Math.random() * 1.2, claimed: null,
        });
      }
      return pellets.length;
    },
    update(dt, t, floorY) {
      for (let i = pellets.length - 1; i >= 0; i--) {
        const p = pellets[i];
        p.mesh.position.y -= fall * dt * p.vy;
        p.mesh.position.x += Math.sin(t * 1.1 + p.drift) * dt * 0.18;
        p.mesh.position.z += Math.cos(t * 0.9 + p.drift) * dt * 0.12;
        p.mesh.rotation.x += dt * p.spin;
        if (p.mesh.position.y <= floorY || !p.mesh.parent) {
          if (p.mesh.parent) group.remove(p.mesh);
          pellets.splice(i, 1);
        }
      }
    },
    eat(p) {
      const idx = pellets.indexOf(p);
      if (idx >= 0) {
        if (p.mesh.parent) group.remove(p.mesh);
        pellets.splice(idx, 1);
      }
    },
  };
}

// 반짝 — 먹이를 받아먹을 때 작은 빛무리
export function makeSparkles(parent, n = 16) {
  const tex = glowTexture();
  const pool = [];
  const group = new THREE.Group();
  group.userData.noMerge = true;
  parent.add(group);
  for (let i = 0; i < n; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xfff0b8, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    spr.scale.setScalar(0.01);
    spr.visible = false;
    group.add(spr);
    pool.push({ spr, life: 0, max: 1 });
  }
  let cursor = 0;
  return {
    group,
    burst(x, y, z, scale = 0.5, color = 0xfff0b8) {
      for (let k = 0; k < 2; k++) {
        const s = pool[cursor % pool.length];
        cursor++;
        s.spr.position.set(x + (Math.random() - 0.5) * 0.2, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2);
        s.spr.material.color.setHex(color);
        s.spr.material.opacity = 0.95;
        s.spr.visible = true;
        s.life = 0;
        s.max = 0.55;
        s.scale = scale;
        s.spr.scale.setScalar(scale * 0.6);
      }
    },
    update(dt) {
      for (const s of pool) {
        if (!s.spr.visible) continue;
        s.life += dt;
        const k = s.life / s.max;
        if (k >= 1) { s.spr.visible = false; s.spr.material.opacity = 0; continue; }
        s.spr.scale.setScalar((s.scale || 0.5) * (0.6 + k * 1.6));
        s.spr.material.opacity = 0.95 * (1 - k);
        s.spr.position.y += dt * 0.18;
      }
    },
  };
}

// 두 수조가 함께 쓰는 물고기 관리자.
// opts: sizeFor(f, def), swimFor(i, def), area {x, y, z}, pellet {size,count,top,xr,zr,fall}, eatRadius, sparkleScale
function makeTankManager(tank, opts) {
  const items = [];
  const feeder = makeFeeder({ parent: tank.inner, ...opts.pellet });
  const sparkles = makeSparkles(tank.inner, 18);
  const floorY = opts.floorY != null ? opts.floorY : -1.15;
  const eatRadius = opts.eatRadius || 0.34;

  const brighten = (group) => {
    group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.userData && m.userData.noBrighten) continue;
        if (m.isMeshStandardMaterial) {
          m.envMapIntensity = Math.max(m.envMapIntensity || 0, 1.1);
          m.roughness = Math.min(m.roughness ?? 0.5, 0.38);
          if (m.emissive && m.emissive.getHex() !== 0) {
            m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 0.35);
          }
          m.needsUpdate = true;
        }
      }
    });
  };

  return {
    get feeder() { return feeder; },
    sprinkle(feedId, n) {
      return feeder.sprinkle(n || opts.pellet.count, opts.pelletCenter ? opts.pelletCenter() : null);
    },
    sync(list) {
      while (items.length > list.length) {
        const it = items.pop();
        tank.inner.remove(it.group);
      }
      list.forEach((f, i) => {
        if (items[i] && items[i].id === f.id) {
          items[i].data = f;
          const def = items[i].def;
          if (def) items[i].group.scale.setScalar(opts.sizeFor(f, def));
          return;
        }
        if (items[i]) { tank.inner.remove(items[i].group); items[i] = null; }
        const def = FISH_BY_ID[f.id] || (opts.defOf ? opts.defOf(f.id) : null);
        if (!def) return;
        const group = buildFish(def);
        group.scale.setScalar(opts.sizeFor(f, def));
        brighten(group);
        const swim = opts.swimFor(i, def, list.length);
        group.userData.swim = swim;
        group.userData.feed = { state: 'swim', target: null, timer: 0, happy: 0 };
        group.position.set(swim.x0 || 0, swim.y, swim.zc || 1.2);
        tank.inner.add(group);
        items[i] = { id: f.id, group, def, data: f };
      });
      items.length = list.length;
    },
    update(t, dt = 0.016) {
      feeder.update(dt, t, floorY);
      sparkles.update(dt);
      const pellets = feeder.pellets;
      for (const it of items) {
        if (!it) continue;
        const s = it.group.userData.swim;
        const fd = it.group.userData.feed;
        const a = t * s.speed * s.dir + s.phase;
        const r = s.r * (1 + Math.sin(t * 0.4 + s.phase) * 0.09);
        const px = s.cx + Math.cos(a) * r;
        const pz = (s.zc || 1.2) + Math.sin(a * 0.9 + s.phase * 0.5) * (s.zr || 0.6);
        const py = s.y + Math.sin(t * 0.8 + s.phase) * s.bob * 0.45;
        // 먹이 찾기
        if (fd.state === 'swim' && pellets.length) {
          let best = null, bd = opts.seekRange || 6;
          for (const p of pellets) {
            if (p.claimed && p.claimed !== it) continue;
            const d = p.mesh.position.distanceTo(it.group.position);
            if (d < bd) { bd = d; best = p; }
          }
          if (best) {
            best.claimed = it;
            fd.target = best;
            fd.state = 'seek';
          }
        }
        if (fd.state === 'seek' && fd.target) {
          const target = fd.target.mesh.position;
          const dir = _tankDir.copy(target).sub(it.group.position);
          const dist = dir.length();
          if (dist < eatRadius || !fd.target.mesh.parent) {
            // 냠 — 알갱이가 사라지고 반짝
            if (fd.target.mesh.parent) {
              sparkles.burst(target.x, target.y, target.z, opts.sparkleScale || 0.5);
              feeder.eat(fd.target);
            }
            if (it.group.userData.mouth) {
              const mouth = it.group.userData.mouth;
              mouth.scale.multiplyScalar(1.7);
              setTimeout(() => { if (mouth) mouth.scale.multiplyScalar(1 / 1.7); }, 220);
            }
            fd.state = 'swim';
            fd.target = null;
            fd.happy = 1.0;
          } else {
            const step = Math.min(1, (opts.eatSpeed || 1.5) * dt / Math.max(0.001, dist));
            it.group.position.lerp(target, step);
            const heading = Math.atan2(dir.z, dir.x);
            it.group.rotation.y = -heading;
            if (it.group.userData.update) it.group.userData.update(t + s.phase);
            continue;
          }
        }
        // 기본 유영
        let x = px, z = pz, y = py;
        if (fd.happy > 0) {
          fd.happy = Math.max(0, fd.happy - dt);
          y += Math.sin((1 - fd.happy) * 18) * 0.06;
        }
        // 유영 위치로 부드럽게
        if (fd.state === 'seek') {
          it.group.position.lerp(_tankPos.set(x, y, z), Math.min(1, dt * 2));
        } else {
          it.group.position.set(x, y, z);
        }
        const heading = Math.atan2(-(pz - z), px - x);
        it.group.rotation.y = heading;
        it.group.rotation.z = Math.sin(t * 0.7 + s.phase) * (s.crab ? 0.02 : 0.06);
        if (it.group.userData.update) it.group.userData.update(t + s.phase);
      }
    },
    count() { return items.length; },
  };
}

export function createTankFishManager(tank) {
  // 관람석에서 여러 마리가 함께 헤엄쳐도 여유롭게 보이도록 크기를 줄인다 (체급 차이는 유지)
  const sizeFor = (f, def) => {
    const t = Math.min(1, f.cm / Math.max(1, def.maxCm));
    const crab = (def.model && def.model.kind) === 'crab';
    const base = 0.46 + t * 0.62;
    // 새 3세계(천공의 성운) 물고기는 수조에서도 한 체급 더 크게 유영한다
    const realm4 = !!(def.biome && BIOMES[def.biome] && BIOMES[def.biome].realm === 'realm4');
    const out = crab ? base * 0.8 : base;
    return realm4 ? Math.min(1.7, out * 1.3) : out;
  };
  return makeTankManager(tank, {
    sizeFor,
    floorY: -1.1,
    eatRadius: 0.34,
    eatSpeed: 1.6,
    seekRange: 7,
    sparkleScale: 0.34,
    pellet: { size: 0.045, count: 18, top: 3.4, xr: 7, zr: 2.4, fall: 0.75 },
    swimFor: (i, def) => {
      const crab = (def.model && def.model.kind) === 'crab';
      return {
        r: crab ? 1.9 : 1.5 + (i % 4) * 0.62,
        y: crab ? -0.26 + (i % 2) * 0.10 : -0.30 + (i % 4) * 0.42,
        zc: crab ? 1.55 : 1.25,
        zr: crab ? 0.5 : 0.55 + (i % 3) * 0.2,
        cx: crab ? -2.3 : 0,
        phase: (i / 6) * Math.PI * 2,
        speed: crab ? 0.20 + (i % 3) * 0.04 : 0.26 + (i % 4) * 0.05,
        bob: crab ? 0.07 : 0.16 + (i % 3) * 0.07,
        dir: i % 2 ? 1 : -1,
        crab,
      };
    },
  });
}

// 선사시대 수조 — 거대한 동물이 천천히 위압적으로 유영한다
export function createPrehistoricFishManager(tank) {
  const sizeFor = (f, def) => {
    const t = Math.min(1, (f.cm || def.minCm) / Math.max(1, def.maxCm));
    return PREHISTORIC_TANK_SCALE * (0.72 + t * 0.45);
  };
  return makeTankManager(tank, {
    sizeFor,
    defOf: (id) => PREHISTORIC_BY_ID[id] || DINOSAUR_BY_ID[id] || null,
    floorY: -1.1,
    eatRadius: 1.2,
    eatSpeed: 3.2,
    seekRange: 26,
    sparkleScale: 1.6,
    pellet: { size: 0.26, count: 22, top: 15.5, xr: 22, zr: 12, fall: 1.6 },
    swimFor: (i, def) => ({
      r: 9 + (i % 3) * 3.2,
      y: 2.4 + (i % 4) * 2.6,
      zc: (i % 2 ? 1 : -1) * 3.2,
      zr: 4.5 + (i % 3) * 1.2,
      cx: 0,
      phase: (i / 4) * Math.PI * 2,
      speed: 0.10 + (i % 3) * 0.02,
      bob: 1.1,
      dir: i % 2 ? 1 : -1,
    }),
  });
}

/* ────────────────────────────── 수조 레벨 명패 ────────────────────────────── */
function makeLevelSign() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
  }));
  const draw = (level) => {
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(8,30,40,0.82)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(8, 8, 496, 240, 28); else ctx.rect(8, 8, 496, 240);
    ctx.fill();
    ctx.strokeStyle = '#5fe0d0';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#e8ffff';
    ctx.font = '800 96px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Lv.${level}`, 256, 108);
    ctx.fillStyle = '#8fe8dc';
    ctx.font = '700 52px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('아쿠아리움', 256, 190);
    tex.needsUpdate = true;
  };
  draw(1);
  return { mesh, set: draw, texture: tex };
}
