// 🏝️ 낚시의 섬 — 오픈월드 지형·바이옴·도로·식생
// heightAt / fishingBiomeAt / roadInfoAt 은 THREE 없이도 동작한다 (테스트용).
import * as THREE from '../vendor/three.module.js';
import { SHOPS, POIS, BIOMES, FISH, FISH_BY_ID, AQUARIUM } from './config.js';
import { buildFish, buildSkyDome, buildSun, buildClouds, buildBirds, mat } from './models.js';
import {
  buildShop, buildAquariumTank, buildCar, buildBoatModel, buildDock,
  buildSignpost, buildLamp, buildVillageProps,
} from './props.js';

export const SEA_LEVEL = 0;
export const WORLD_SIZE = 1700;      // 지형 한 변(m)
export const HALF = WORLD_SIZE / 2;
const TAU = Math.PI * 2;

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
  return r - Math.hypot(x - LAKE.x, z - LAKE.z);   // + 이면 호수 안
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
    // 북쪽 산맥
    const mx = x + 150, mz = z + 270;
    h += 13 * Math.exp(-((mx * mx) / (2 * 150 * 150) + (mz * mz) / (2 * 115 * 115))) * Math.min(1, d / 90);
  } else {
    h = Math.max(-70, d * 0.15);
  }

  // 호수 분지
  const ld = lakeInside(x, z);
  if (ld > -70) {
    const k = smoothstep((ld + 70) / 70);
    const depth = -2.4 - 5.5 * smoothstep(ld / 50);
    h = Math.min(h, lerp(h, depth, k));
  }
  // 강
  const rd = riverDist(x, z);
  if (rd < 58) {
    const k = smoothstep((58 - rd) / 58);
    const target = -1.1 - 2.0 * (1 - Math.min(1, rd / 20));
    h = Math.min(h, lerp(h, target, k));
  }
  // 늪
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
  { x: 42, z: 44, r: 64, h: VILLAGE_H },                     // 섬 마을 (평평한 광장)
  ...SHOPS.map((s) => ({
    x: s.x, z: s.z, r: s.id === 'aquarium' ? 20 : 14,
    h: s.id === 'boatshop' ? HARBOR_H : VILLAGE_H,
  })),
];
export const PADS = PAD_DEFS;

export function heightAt(x, z) {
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
  const h = heightAt(x, z);
  if (h >= -0.05) return null;
  if (lakeInside(x, z) > -30) return 'lake';
  if (riverDist(x, z) < 26) return 'river';
  if (swampDepth(x, z) > -12) return 'swamp';
  const r = Math.hypot(x, z);
  const coast = coastRadius(Math.atan2(z, x));
  if (r < coast - 22) return 'lake';      // 섬 안쪽의 못
  const depth = -h;
  if (depth > 30) return 'deep';
  if (depth > 13) return 'offshore';
  return 'coral';
}

export function landTint(x, z, h) {
  if (h < 0) return [0.36, 0.34, 0.24];
  if (swampDepth(x, z) > -20) return [0.22, 0.29, 0.18];
  if (h < 1.6) return [0.78, 0.71, 0.53];                    // 모래
  if (h > 30) return [0.45, 0.44, 0.42];                     // 바위
  const n = fbm(x * 0.013 + 11, z * 0.013 + 2, 3);
  if (h > 22) return [0.36, 0.42, 0.3];
  if (n > 0.58) return [0.20, 0.36, 0.20];                   // 짙은 숲
  return [0.31, 0.46, 0.26];                                 // 풀
}

export const BIOME_WATER_COLOR = {
  lake: [0.16, 0.42, 0.4],
  river: [0.15, 0.42, 0.5],
  swamp: [0.2, 0.27, 0.18],
  coral: [0.13, 0.6, 0.57],
  offshore: [0.05, 0.3, 0.48],
  deep: [0.02, 0.09, 0.22],
};

/* ────────────────────────────── 도로 ────────────────────────────── */
export const ROADS = [
  // 섬 순환로
  [[-40, -240], [150, -235], [290, -150], [330, 0], [310, 130], [230, 240], [90, 290], [-80, 285], [-200, 220], [-285, 90], [-295, -60], [-235, -180], [-140, -265], [-40, -240]],
  // 마을 → 순환로 동쪽
  [[30, 46], [120, 10], [220, -60], [290, -150]],
  // 마을 → 호수 부두
  [[30, 46], [2, 24], [-14, 4], [-28, -11]],
  // 마을 → 강나루
  [[-4, 86], [-38, 118], [-62, 145]],
  // 마을 → 늪지
  [[-16, 50], [-100, 105], [-180, 158], [-228, 234]],
  // 마을 → 선착장
  [[40, 66], [82, 160], [128, 250], [166, 332]],
  // 선착장 → 산호초
  [[166, 332], [300, 300], [372, 220], [408, 146]],
];
export const ROAD_WIDTH = 7.2;

// 도로 샘플(위치·높이)을 미리 만들어 두면 바닥 높이/근접 판정이 빠르다.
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

export function roadInfoAt(x, z) {
  let best = Infinity, y = 0;
  for (const p of ROAD_POINTS) {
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

// 걷는 바닥: 지형 위, 도로/다리·부두 위면 그 높이
export function groundHeightAt(x, z) {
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

/* ────────────────────────────── 빌드 ────────────────────────────── */
export function buildWorld(scene, { quality = 'auto' } = {}) {
  const root = new THREE.Group();
  root.name = 'world';
  const isTouchLike = typeof window !== 'undefined'
    && (('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0);
  const isMobile = isTouchLike || (typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 760);
  const shadows = quality === 'high' || (quality === 'auto' && !isMobile);

  const fogColor = new THREE.Color('#cfe4ee');
  scene.fog = new THREE.FogExp2(fogColor, 0.0017);
  scene.background = fogColor;

  /* 하늘·해·구름·새 */
  const theme = {
    skyTop: '#2f74bd', skyBottom: '#ffe1b3', sun: '#fff3c9', sunPos: [-230, 120, -420],
    night: false,
  };
  const sky = buildSkyDome({ ...theme, skyTop: '#3c82c8' });
  root.add(sky);
  const sun = buildSun(theme);
  sun.scale.setScalar(0.5);
  root.add(sun);
  const clouds = buildClouds(false);
  clouds.scale.setScalar(4.5);
  clouds.position.set(0, 30, 0);
  root.add(clouds);
  const birds = buildBirds(7);
  birds.scale.setScalar(5);
  root.add(birds);

  /* 조명 */
  const hemi = new THREE.HemisphereLight(0xdff2ff, 0x445533, 1.05);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xfff0cf, 1.25);
  dir.position.set(-80, 130, -70);
  if (shadows) {
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 320;
    dir.shadow.camera.left = -70;
    dir.shadow.camera.right = 70;
    dir.shadow.camera.top = 70;
    dir.shadow.camera.bottom = -70;
    dir.shadow.bias = -0.0006;
  }
  scene.add(dir);
  scene.add(dir.target);

  /* 지형 */
  const SEG = isMobile ? 120 : 180;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const [r, g, b] = landTint(x, z, h);
    colors[i * 3] = srgbToLinear(r); colors[i * 3 + 1] = srgbToLinear(g); colors[i * 3 + 2] = srgbToLinear(b);
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, flatShading: false,
  }));
  terrain.receiveShadow = shadows;
  root.add(terrain);

  /* 물 */
  const waterGeo = buildWaterGeometry(180, isMobile ? 72 : 110);
  const water = new THREE.Mesh(waterGeo, makeWaterMaterial(fogColor, 0.0017));
  water.renderOrder = 1;
  root.add(water);

  /* 도로 */
  const road = buildRoadMesh();
  root.add(road);
  const bridgeGroup = buildBridgeRails();
  root.add(bridgeGroup);

  /* 식생 */
  const vegetation = buildVegetation({ shadows, isMobile });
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
  tank.group.rotation.y = -Math.PI / 2;
  root.add(tank.group);

  /* 마을 소품 */
  root.add(buildVillageProps(heightAt(44, 32)));

  /* 부두 */
  const docks = [];
  for (const d of DOCK_DEFS) {
    const g = buildDock(d.len, d.w);
    g.position.set(d.x, Math.max(heightAt(d.x, d.z), 0.1) + 0.05, d.z);
    g.rotation.y = d.rot;
    root.add(g);
    docks.push(d);
  }

  /* 표지판 */
  const signDefs = [
    { x: 18, z: 34, rot: -0.5, text: '호수 부두', sub: '← 400m · 잔잔한 호수' },
    { x: 50, z: 38, rot: 1.2, text: '산호초 부두', sub: '→ 600m · 산호초 바다' },
    { x: 6, z: 62, rot: 2.2, text: '늪지 부두', sub: '← 500m · 안개 늪' },
    { x: 60, z: 60, rot: 0.2, text: '보트 선착장', sub: '→ 450m · 바다로' },
  ];
  for (const s of signDefs) {
    const g = buildSignpost(s.text, s.sub);
    g.position.set(s.x, heightAt(s.x, s.z) + 0.02, s.z);
    g.rotation.y = s.rot;
    root.add(g);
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

  scene.add(root);

  /* 충돌체 */
  const colliders = [];
  for (const shop of SHOPS) colliders.push({ x: shop.x, z: shop.z, r: shop.id === 'aquarium' ? 8 : 5.5 });
  colliders.push({ x: tankPos.x, z: tankPos.z, r: 6 });
  colliders.push({ x: 42, z: 30, r: 4 });   // 분수/광장 소품
  colliders.push({ x: 34, z: 62, r: 2.6 }); // 주차된 차

  /* 미니맵 */
  const minimap = buildMinimapCanvas(200);

  const api = {
    root, scene, sky, sun, clouds, birds, terrain, water, vegetation: vegetation.group, vegInfo: vegetation.info,
    shops: shopGroups, tank, docks, carGroup, boatGroups, colliders, minimap,
    shadows,
    update(dt, t, playerPos, camPos) {
      // 하늘 돔·구름은 카메라를 따라간다
      if (camPos) {
        sky.position.set(camPos.x, camPos.y - 20, camPos.z);
        sun.position.set(camPos.x + theme.sunPos[0], theme.sunPos[1], camPos.z + theme.sunPos[2]);
      }
      clouds.children.forEach((c, i) => {
        c.position.x += Math.sin(t * 0.02 + i) * dt * 0.6;
        if (c.position.x > 260) c.position.x = -260;
      });
      if (birds.userData.update) birds.userData.update(t);
      water.material.uniforms.uTime.value = t;
      if (vegetation.update) vegetation.update(t, dt);
      if (playerPos && dir.shadow) {
        dir.position.set(playerPos.x - 60, 120, playerPos.z - 40);
        dir.target.position.set(playerPos.x, 0, playerPos.z);
        dir.target.updateMatrixWorld();
      }
      tank.update(dt, t);
    },
    showBoat(id, on) { if (boatGroups[id]) boatGroups[id].visible = on; },
  };
  return api;
}

/* ────────────────────────────── 물 지오메트리·셰이더 ────────────────────────────── */
function waterVertexColor(x, z) {
  const depth = -heightAt(x, z);
  if (depth <= 0) return [0.5, 0.72, 0.7];
  const biome = fishingBiomeAt(x, z) || 'coral';
  let base;
  if (biome === 'lake' || biome === 'river' || biome === 'swamp') {
    base = BIOME_WATER_COLOR[biome];
  } else {
    // 바다는 수심에 따라 산호초 → 먼바다 → 심해로 부드럽게 변한다
    const a = smoothstep((depth - 6) / 14);
    const b = smoothstep((depth - 20) / 18);
    const c1 = BIOME_WATER_COLOR.coral, c2 = BIOME_WATER_COLOR.offshore, c3 = BIOME_WATER_COLOR.deep;
    base = [
      lerp(lerp(c1[0], c2[0], a), c3[0], b),
      lerp(lerp(c1[1], c2[1], a), c3[1], b),
      lerp(lerp(c1[2], c2[2], a), c3[2], b),
    ];
  }
  const t = Math.min(1, depth / 20);
  let r = lerp(base[0] * 1.4, base[0], t);
  let g = lerp(base[1] * 1.3, base[1], t);
  let b = lerp(base[2] * 1.15, base[2], t);
  if (depth < 1.2) { r = lerp(r, 0.55, 0.22); g = lerp(g, 0.68, 0.22); b = lerp(b, 0.62, 0.22); }
  return [r, g, b];
}
function waterType(x, z) {
  const b = fishingBiomeAt(x, z);
  return b === 'swamp' ? 2 : (b === 'lake' || b === 'river') ? 1 : 0;
}

function buildWaterGeometry(seg, segCount) {
  const g = new THREE.BufferGeometry();
  const n = segCount + 1;
  const positions = new Float32Array(n * n * 3);
  const colors = new Float32Array(n * n * 3);
  const types = new Float32Array(n * n);
  const step = (WORLD_SIZE + 300) / segCount;
  const half = (WORLD_SIZE + 300) / 2;
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix;
      const x = -half + ix * step, z = -half + iz * step;
      positions[i * 3] = x;
      positions[i * 3 + 1] = SEA_LEVEL;
      positions[i * 3 + 2] = z;
      const c = waterVertexColor(x, z);
      colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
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

function makeWaterMaterial(fogColor, fogDensity) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(-0.5, 0.75, -0.4).normalize() },
      uFog: { value: fogColor.clone() },
      uFogDensity: { value: fogDensity },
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
        float w = sin(p.x * 0.14 + uTime * 1.05) * 0.07
                + sin(p.z * 0.19 - uTime * 0.85) * 0.05
                + sin((p.x + p.z) * 0.07 + uTime * 0.55) * 0.06;
        vec4 wp = modelMatrix * vec4(p.x, p.y + w, p.z, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying vec3 vWorld;
      varying float vType;
      uniform float uTime;
      uniform vec3 uSun;
      uniform vec3 uFog;
      uniform float uFogDensity;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec3 n = normalize(vec3(
          sin(vWorld.x * 0.09 + uTime * 0.8) * 0.09,
          1.0,
          cos(vWorld.z * 0.085 - uTime * 0.7) * 0.09
        ));
        float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
        float reflectAmt = vType > 1.5 ? 0.12 : (vType > 0.5 ? 0.32 : 0.5);
        vec3 col = mix(vColor, vec3(0.72, 0.88, 0.98), fres * reflectAmt);
        col = pow(max(col, vec3(0.0)), vec3(2.2));
        vec3 h = normalize(uSun + viewDir);
        float spec = pow(max(dot(n, h), 0.0), 90.0);
        col += vec3(1.0, 0.95, 0.82) * spec * (vType > 1.5 ? 0.12 : 0.5);
        float dist = length(cameraPosition - vWorld);
        float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFog, clamp(fog, 0.0, 0.92));
        gl_FragColor = vec4(col, 0.86);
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
      const vv = i * 0.5;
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
  const material = new THREE.MeshStandardMaterial({ color: 0x4c4f55, roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

function buildBridgeRails() {
  const g = new THREE.Group();
  const railMat = mat('#8a6a44', { roughness: 0.9 });
  // 물 위로 지나가는 도로 샘플에 난간을 세운다
  for (let i = 0; i < ROAD_POINTS.length; i += 3) {
    const p = ROAD_POINTS[i];
    if (heightAt(p.x, p.z) > -0.25) continue;
    if (i % 6 !== 0) continue;
    const next = ROAD_POINTS[Math.min(ROAD_POINTS.length - 1, i + 1)];
    const ang = Math.atan2(next.x - p.x, next.z - p.z);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), railMat);
      post.position.set(p.x + Math.cos(ang) * side * 3.7, p.y + 0.5, p.z - Math.sin(ang) * side * 3.7);
      g.add(post);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.2), railMat);
      top.position.set(p.x + Math.cos(ang) * side * 3.7, p.y + 0.95, p.z - Math.sin(ang) * side * 3.7);
      top.rotation.y = ang;
      g.add(top);
    }
  }
  return g;
}

/* ────────────────────────────── 식생 ────────────────────────────── */
function buildVegetation({ shadows, isMobile }) {
  const group = new THREE.Group();
  let seed = 20261213;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const pineGeo = new THREE.ConeGeometry(1, 1, 7);
  pineGeo.translate(0, 0.5, 0);
  const palmGeo = new THREE.SphereGeometry(1, 7, 4);
  palmGeo.scale(1, 0.32, 1);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const bushGeo = new THREE.SphereGeometry(1, 6, 4);
  bushGeo.scale(1, 0.7, 1);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4f32, roughness: 1, flatShading: true });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 1, flatShading: true });
  const pineMat2 = new THREE.MeshStandardMaterial({ color: 0x3f7f46, roughness: 1, flatShading: true });
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x4f8f3f, roughness: 1, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7d8078, roughness: 1, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x3a6b34, roughness: 1, flatShading: true });

  const maxTrees = isMobile ? 420 : 760;
  const trees = [];
  const palms = [];
  const rocks = [];
  const bushes = [];
  const reeds = [];
  const lilies = [];
  const corals = [];
  const snags = [];
  const nearBlocked = (x, z) => {
    for (const s of SHOPS) if (Math.hypot(x - s.x, z - s.z) < 16) return true;
    for (const p of POIS) if (Math.hypot(x - p.x, z - p.z) < 14) return true;
    if (Math.hypot(x - 42, z - 44) < 62) return true;          // 마을 광장
    if (Math.hypot(x - 112, z - 40) < 17) return true;         // 아쿠아리움 수조
    if (isOnRoad(x, z, 5)) return true;
    return false;
  };
  for (let i = 0; i < maxTrees * 4 && trees.length < maxTrees; i++) {
    const x = (rand() * 2 - 1) * 520, z = (rand() * 2 - 1) * 520;
    const h = heightAt(x, z);
    if (h < 0.9 || h > 32) continue;
    if (nearBlocked(x, z)) continue;
    const r = Math.hypot(x, z);
    const R = coastRadius(Math.atan2(z, x));
    if (r > R - 6) continue;
    const isPalm = h < 5.2 && r > R - 110 && rand() > 0.15;
    const s = (isPalm ? 0.8 : 0.7) + rand() * (isPalm ? 0.7 : 1.3);
    if (isPalm) palms.push({ x, z, h, s, rot: rand() * TAU });
    else trees.push({ x, z, h, s, rot: rand() * TAU, alt: rand() > 0.5 });
    if (rand() > 0.7) {
      const bx = x + (rand() - 0.5) * 14, bz = z + (rand() - 0.5) * 14;
      if (heightAt(bx, bz) > 0.9 && !isOnRoad(bx, bz, 3)) bushes.push({ x: bx, z: bz, h: heightAt(bx, bz), s: 0.5 + rand() * 1.4 });
    }
  }
  // 늪 갈대·수련잎
  for (let i = 0; i < 700 && reeds.length < 180; i++) {
    const x = -235 + (rand() * 2 - 1) * 170, z = 205 + (rand() * 2 - 1) * 150;
    const h = heightAt(x, z);
    if (swampDepth(x, z) < -10) continue;
    if (h > 0.6 || h < -1.0) continue;
    reeds.push({ x, z, h: Math.max(h, 0.0), s: 0.6 + rand() * 1.2, rot: rand() * TAU });
    if (rand() > 0.45 && h < 0.05 && lilies.length < 90) lilies.push({ x: x + (rand() - 0.5) * 6, z: z + (rand() - 0.5) * 6, h: 0.04, s: 0.5 + rand() * 0.9, rot: rand() * TAU });
  }
  // 늪 부두 근처는 갈대를 촘촘히
  for (let i = 0; i < 140; i++) {
    const a = rand() * TAU, d = 6 + rand() * 70;
    const x = -228 + Math.cos(a) * d, z = 231 + Math.sin(a) * d;
    const h = heightAt(x, z);
    if (h > 0.4 || h < -1.4) continue;
    for (let k = 0; k < 3; k++) {
      reeds.push({ x: x + (rand() - 0.5) * 3, z: z + (rand() - 0.5) * 3, h: Math.max(h, 0), s: 0.7 + rand() * 1.1, rot: rand() * TAU });
    }
  }
  // 늪 고목
  for (let i = 0; i < 260 && snags.length < 34; i++) {
    const x = -235 + (rand() * 2 - 1) * 130, z = 205 + (rand() * 2 - 1) * 120;
    const h = heightAt(x, z);
    if (h < -0.8 || h > 0.9) continue;
    if (swampDepth(x, z) < 0) continue;
    snags.push({ x, z, h: Math.max(h, 0), s: 0.7 + rand() * 0.7, rot: rand() * TAU });
  }
  // 산호초 (얕은 바다 바닥) — 부두 근처 보강
  for (let i = 0; i < 240; i++) {
    const a = rand() * TAU, d = 10 + rand() * 90;
    const x = 408 + Math.cos(a) * d, z = 143 + Math.sin(a) * d;
    const h = heightAt(x, z);
    if (h > -0.8 || h < -7) continue;
    if (fishingBiomeAt(x, z) !== 'coral') continue;
    corals.push({ x, z, h: h + 0.15, s: 0.6 + rand() * 1.4, rot: rand() * TAU, c: Math.floor(rand() * 4) });
  }
  for (let i = 0; i < 900 && corals.length < 260; i++) {
    const x = (rand() * 2 - 1) * 620, z = (rand() * 2 - 1) * 620;
    const h = heightAt(x, z);
    if (h > -0.8 || h < -7) continue;
    if (fishingBiomeAt(x, z) !== 'coral') continue;
    corals.push({ x, z, h: h + 0.15, s: 0.5 + rand() * 1.5, rot: rand() * TAU, c: Math.floor(rand() * 4) });
  }
  for (let i = 0; i < 900 && rocks.length < 240; i++) {
    const x = (rand() * 2 - 1) * 500, z = (rand() * 2 - 1) * 500;
    const h = heightAt(x, z);
    if (h < -0.4 || h > 34) continue;
    if (nearBlocked(x, z)) continue;
    rocks.push({ x, z, h, s: 0.6 + rand() * 2.4, rot: rand() * TAU });
  }

  const dummy = new THREE.Object3D();
  const makeInstanced = (geo, material, list, scaleFn, yOff = 0) => {
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((it, i) => {
      dummy.position.set(it.x, it.h + yOff, it.z);
      const s = scaleFn(it);
      dummy.scale.set(s.x, s.y, s.z);
      dummy.rotation.set(0, it.rot || 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = shadows;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    return mesh;
  };

  group.add(makeInstanced(trunkGeo, trunkMat, [...trees, ...palms], (it) => ({ x: 0.8 * it.s, y: it.s * (it.alt ? 5 : 4), z: 0.8 * it.s })));
  group.add(makeInstanced(pineGeo, pineMat, trees.filter((t) => !t.alt), (t) => ({ x: 2.5 * t.s, y: 6.5 * t.s, z: 2.5 * t.s }), 3.4));
  group.add(makeInstanced(pineGeo, pineMat2, trees.filter((t) => t.alt), (t) => ({ x: 2.1 * t.s, y: 5.2 * t.s, z: 2.1 * t.s }), 3.0));
  group.add(makeInstanced(palmGeo, palmMat, palms, (p) => ({ x: 3.4 * p.s, y: 1.5 * p.s, z: 3.4 * p.s }), 4.4));
  group.add(makeInstanced(rockGeo, rockMat, rocks, (r) => ({ x: 1.6 * r.s, y: 1.0 * r.s, z: 1.5 * r.s })));
  group.add(makeInstanced(bushGeo, bushMat, bushes, (b) => ({ x: 1.1 * b.s, y: 0.8 * b.s, z: 1.1 * b.s }), 0.3));

  // 갈대 (가는 원뿔)
  const reedGeo = new THREE.ConeGeometry(0.34, 1, 5);
  reedGeo.translate(0, 0.5, 0);
  const reedMat = new THREE.MeshStandardMaterial({ color: 0xc9c07a, roughness: 1, flatShading: true, side: THREE.DoubleSide });
  group.add(makeInstanced(reedGeo, reedMat, reeds, (r) => ({ x: r.s * 1.2, y: 2.2 * r.s, z: r.s * 1.2 })));
  // 갈대 이삭
  if (reeds.length) {
    const seedGeo = new THREE.SphereGeometry(0.16, 6, 5);
    const seedMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 1, flatShading: true });
    const seedMesh = new THREE.InstancedMesh(seedGeo, seedMat, reeds.length);
    reeds.forEach((r, i) => {
      dummy.position.set(r.x, r.h + 2.2 * r.s + 0.1, r.z);
      const sc = 0.6 + r.s * 0.5;
      dummy.scale.set(sc, sc * 1.8, sc);
      dummy.rotation.set(0, r.rot, 0);
      dummy.updateMatrix();
      seedMesh.setMatrixAt(i, dummy.matrix);
    });
    seedMesh.instanceMatrix.needsUpdate = true;
    seedMesh.frustumCulled = false;
    group.add(seedMesh);
  }
  // 늪 고목
  const snagGeo = new THREE.CylinderGeometry(0.16, 0.34, 1, 6);
  snagGeo.translate(0, 0.5, 0);
  const snagMat = new THREE.MeshStandardMaterial({ color: 0x6b5f50, roughness: 1, flatShading: true });
  group.add(makeInstanced(snagGeo, snagMat, snags, (t) => ({ x: t.s, y: 3.6 * t.s, z: t.s })));
  // 수련잎
  const lilyGeo = new THREE.CylinderGeometry(1, 1, 0.04, 9);
  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.9, side: THREE.DoubleSide });
  group.add(makeInstanced(lilyGeo, lilyMat, lilies, (l) => ({ x: 1.1 * l.s, y: 0.02, z: 1.1 * l.s }), 0.02));
  // 산호 군락
  const coralGeo = new THREE.ConeGeometry(0.5, 1, 6);
  coralGeo.translate(0, 0.5, 0);
  const coralMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, flatShading: true });
  const coralMesh = makeInstanced(coralGeo, coralMat, corals, (c) => ({ x: c.s * 0.8, y: c.s * 2.2, z: c.s * 0.8 }));
  const coralColors = [new THREE.Color('#ff7a6a'), new THREE.Color('#ffb347'), new THREE.Color('#c78aff'), new THREE.Color('#4fd6c0')];
  corals.forEach((c, i) => { if (coralMesh.setColorAt) coralMesh.setColorAt(i, coralColors[c.c]); });
  if (coralMesh.instanceColor) coralMesh.instanceColor.needsUpdate = true;
  group.add(coralMesh);

  return {
    group,
    info: { trees: trees.length, palms: palms.length, rocks: rocks.length, bushes: bushes.length, reeds: reeds.length, lilies: lilies.length, corals: corals.length, snags: snags.length },
    count: trees.length + palms.length,
  };
}

/* ────────────────────────────── 미니맵 ────────────────────────────── */
export function buildMinimapCanvas(size = 200) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const scale = WORLD_SIZE / size;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = -HALF + (px + 0.5) * scale;
      const z = -HALF + (py + 0.5) * scale;
      const h = heightAt(x, z);
      let c;
      if (h < 0) {
        const b = fishingBiomeAt(x, z) || 'coral';
        const base = BIOME_WATER_COLOR[b];
        const t = Math.min(1, -h / 18);
        c = [255 * lerp(base[0] * 1.6, base[0] * 0.9, t), 255 * lerp(base[1] * 1.4, base[1] * 0.9, t), 255 * lerp(base[2] * 1.2, base[2] * 0.95, t)];
      } else {
        const t = landTint(x, z, h);
        const shade = 0.75 + 0.25 * Math.min(1, h / 20);
        c = [255 * t[0] * shade + 30, 255 * t[1] * shade + 30, 255 * t[2] * shade + 20];
      }
      const i = (py * size + px) * 4;
      img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 도로
  ctx.strokeStyle = 'rgba(240,236,220,0.75)';
  ctx.lineWidth = Math.max(1, size / 140);
  for (const line of ROADS) {
    ctx.beginPath();
    line.forEach(([x, z], i) => {
      const px = ((x + HALF) / WORLD_SIZE) * size;
      const py = ((z + HALF) / WORLD_SIZE) * size;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  return cv;
}

/* ────────────────────────────── 위치 이름 ────────────────────────────── */
export function placeNameAt(x, z) {
  let best = null, bd = 170;
  for (const p of POIS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bd) { bd = d; best = p; }
  }
  if (best) return best.name;
  const b = fishingBiomeAt(x, z);
  if (b) return BIOMES[b].name;
  return '섬 안';
}

/* 아쿠아리움 수조 물고기 관리 (world 쪽 표현) */
export function createTankFishManager(tank) {
  const items = [];
  return {
    sync(list) {
      // 수조 물고기 모델을 저장 상태와 맞춘다
      while (items.length > list.length) {
        const it = items.pop();
        tank.inner.remove(it.group);
      }
      list.forEach((f, i) => {
        if (items[i] && items[i].id === f.id) {
          items[i].def = FISH_BY_ID[f.id];
          const s = 0.32 + Math.min(1, f.cm / FISH_BY_ID[f.id].maxCm) * 0.5;
          items[i].group.scale.setScalar(s);
          return;
        }
        if (items[i]) { tank.inner.remove(items[i].group); items[i] = null; }
        const def = FISH_BY_ID[f.id];
        if (!def) return;
        const group = buildFish(def);
        const s = 0.32 + Math.min(1, f.cm / def.maxCm) * 0.5;
        group.scale.setScalar(s);
        const r = 1.2 + (i % 4) * 0.6;
        group.userData.swim = { r, y: -0.6 + (i % 3) * 0.55, phase: i * 1.7, speed: 0.35 + (i % 3) * 0.12 };
        tank.inner.add(group);
        items[i] = { id: f.id, group, def };
      });
      items.length = list.length;
    },
    update(t) {
      for (const it of items) {
        if (!it) continue;
        const s = it.group.userData.swim;
        it.group.position.set(Math.cos(t * s.speed + s.phase) * s.r, s.y + Math.sin(t * 0.9 + s.phase) * 0.15, Math.sin(t * s.speed + s.phase) * (s.r * 0.55));
        it.group.rotation.y = -t * s.speed + s.phase + Math.PI / 2;
      }
    },
    count() { return items.length; },
  };
}
