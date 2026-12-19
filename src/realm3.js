// 🦕 3세계 — 선사시대 세계: 태고의 호수 · 붉은 협곡 · 베이스캠프 · 공룡 · 덫
// 지형 함수(realm3HeightAt / realm3BiomeAt)는 THREE 없이도 동작한다 (테스트용).
import * as THREE from '../vendor/three.module.js';
import { REALM3, REALM3_POIS, REALM3_SHOPS, BIOMES, DINOSAURS, DINOSAUR_BY_ID, DINO_FARM, isFlyerDino } from './config.js';
import { buildPortalGate, buildAvatar, buildSignpost } from './props.js';
import { buildDino } from './models.js';
import { groundDetail, glowTexture } from './textures.js';
import { mergeStatic } from './optimize.js';

/* 선사시대 대륙 — 예전(땅 반지름 250 · 지형 600)보다 2.4배 넓힌 땅 (땅 반지름 600 · 지형 1440) */
export const R3_HALF = 720;            // 지형 평면 한 변의 절반
export const R3_EDGE = 600;            // 이 반지름 밖은 바다로 가라앉는다 (250 → 600, 2.4배)
export const R3_EDGE_FALL = 70;        // 해안으로 꺾이는 띠 폭
export const R3_CAMP_H = 3.2;
export const R3_CAMP_R = 80;           // 베이스캠프 평탄지 반지름 (50 → 80)
export const R3_CAMP_RIM = 11;         // 대로(남북 축·서쪽 농장 길)를 비워 둘 폭
export const R3_LAKE = { x: -250, z: -140, r: 96 };
export const R3_LAKE_VIS = R3_LAKE.r + 10;
export const R3_CANYON = [[176, 68], [226, 176], [282, 296], [262, 408], [196, 474]];
export const R3_CANYON_W = 24;
export const R3_FARM = DINO_FARM;
export const R3_FENCE_R = 44;          // 공룡 농장 울타리 반지름 (22 → 44 · 34종이 여유롭게 뛰놀 넓이)
export const R3_WILD_BOUND = R3_EDGE - 96;   // 야생 공룡이 배회할 수 있는 가장 바깥 반지름
// 풍경용 구릉 — [x, z, 퍼짐, 높이] (넓어진 대륙의 지평선을 살린다)
const R3_HILLS = [[250, -250, 66, 15], [-90, -340, 74, 12], [330, 240, 60, 8]];
// 장식물을 흩뿌릴 때 쓰는 고정 난수 (매번 같은 자리 = 테스트·재현 가능)
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/* ────────────────────────────── 노이즈 ────────────────────────────── */
function hash2(ix, iz) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  const u = smooth(fx), v = smooth(fz);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
function fbm(x, z, oct = 3) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * vnoise(x * f, z * f); norm += amp; amp *= 0.5; f *= 2.03; }
  return sum / norm;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (t) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const dx = x2 - x1, dz = z2 - z1;
    const L2 = dx * dx + dz * dz || 1;
    let t = ((x - x1) * dx + (z - z1) * dz) / L2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t));
    if (d < best) best = d;
  }
  return best;
}
export function realm3LakeDist(x, z) { return Math.hypot(x - R3_LAKE.x, z - R3_LAKE.z); }
export function realm3CanyonDist(x, z) { return distToPolyline(x, z, R3_CANYON); }
export function realm3CampDist(x, z) { return Math.hypot(x - REALM3.camp.x, z - REALM3.camp.z); }

/* ────────────────────────────── 지형 ────────────────────────────── */
export function realm3HeightAt(x, z) {
  const r = Math.hypot(x, z);
  const n1 = fbm(x * 0.008 + 2.3, z * 0.008 + 5.1, 4);
  const n2 = fbm(x * 0.026 + 8.2, z * 0.026 + 1.7, 3);
  let h = 2.8 + n1 * 6.0 + (n2 - 0.5) * 2.0;
  // 먼 구릉
  for (const [hx, hz, spread, lift] of R3_HILLS) {
    const d2 = (x - hx) * (x - hx) + (z - hz) * (z - hz);
    if (d2 < spread * spread * 12) h += lift * Math.exp(-d2 / (2 * spread * spread));
  }
  const edge = smoothstep((r - (R3_EDGE - R3_EDGE_FALL)) / R3_EDGE_FALL);
  h = lerp(h, -26, edge);
  // 태고의 호수
  const dl = realm3LakeDist(x, z);
  if (dl < R3_LAKE.r + 24) {
    const k = smoothstep(((R3_LAKE.r + 22) - dl) / 26);
    const floor = -2.4 - 1.0 * smoothstep(dl / R3_LAKE.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 붉은 협곡 강
  const dc = realm3CanyonDist(x, z);
  if (dc < R3_CANYON_W + 26) {
    const k = smoothstep(((R3_CANYON_W + 22) - dc) / 26);
    const bed = -1.6 - 0.8 * (1 - Math.min(1, dc / R3_CANYON_W));
    h = lerp(h, Math.min(h, bed), k);
  }
  // 베이스캠프 평탄지 — 광장 안쪽(반지름 46)은 반듯하게, 가장자리는 자연 지형으로 부드럽게
  const dp = realm3CampDist(x, z);
  if (dp < R3_CAMP_R) {
    const campInner = 60;
    h = lerp(h, R3_CAMP_H, 1 - smoothstep((dp - campInner) / (R3_CAMP_R - campInner)));
  }
  // 공룡 농장 평탄지 — 울타리 안쪽과 살짝 바깥(반지름 50)까지 반듯하게 평평
  const dfd = Math.hypot(x - R3_FARM.x, z - R3_FARM.z);
  const farmReach = R3_FARM.r + 14;
  if (dfd < farmReach) {
    const farmInner = R3_FENCE_R + 6;
    h = lerp(h, R3_CAMP_H, 1 - smoothstep((dfd - farmInner) / (farmReach - farmInner)));
  }
  return h;
}

// 야생 공룡이 나타날 수 있는 땅인가 — 물·협곡·호숫가·캠프·농장·해안 절벽을 피한다
export function realm3CanSpawnAt(x, z) {
  if (Math.hypot(x, z) > R3_WILD_BOUND) return false;
  if (realm3CampDist(x, z) < R3_CAMP_R + 6) return false;
  if (Math.hypot(x - R3_FARM.x, z - R3_FARM.z) < R3_FENCE_R + 10) return false;
  if (realm3LakeDist(x, z) < R3_LAKE.r + 34) return false;
  if (realm3CanyonDist(x, z) < R3_CANYON_W + 32) return false;
  return realm3HeightAt(x, z) >= 0.6 && !realm3BiomeAt(x, z);
}

export function realm3BiomeAt(x, z) {
  const h = realm3HeightAt(x, z);
  if (h >= -0.05) return null;
  if (realm3LakeDist(x, z) < R3_LAKE_VIS) return 'primordial';
  if (realm3CanyonDist(x, z) < R3_CANYON_W + 8) return 'canyon';
  return null;
}

export function realm3LandTint(x, z, h) {
  const n = fbm(x * 0.03 + 4.1, z * 0.03 + 6.3, 3);
  const n2 = fbm(x * 0.08 + 1.2, z * 0.08 + 2.4, 2);
  const dl = realm3LakeDist(x, z);
  const dc = realm3CanyonDist(x, z);
  const dp = realm3CampDist(x, z);
  if (h < -0.05) {
    if (dl < R3_LAKE_VIS) return [0.12, 0.34, 0.30];
    if (dc < R3_CANYON_W + 10) return [0.42, 0.22, 0.12];
    return [0.14, 0.24, 0.16];
  }
  // 선사시대의 욱은 초록 들판
  let base = [0.22 + n * 0.12 + (n2 - 0.5) * 0.05, 0.48 + n * 0.16 + (n2 - 0.5) * 0.07, 0.18 + n * 0.08];
  // 호수 기슭 — 청록 모래
  if (dl < R3_LAKE_VIS + 26) {
    const k = 1 - smoothstep((dl - R3_LAKE_VIS) / 26);
    base = [lerp(base[0], 0.44, k), lerp(base[1], 0.60, k), lerp(base[2], 0.46, k)];
  }
  // 협곡 — 붉은 모래와 붉은 절벽
  if (dc < R3_CANYON_W + 42) {
    const k = 1 - smoothstep((dc - R3_CANYON_W) / 42);
    base = [lerp(base[0], 0.72, k), lerp(base[1], 0.36, k), lerp(base[2], 0.18, k)];
  }
  // 캠프 — 포근한 흙빛 섞인 연초록
  if (dp < R3_CAMP_R) {
    const k = 1 - smoothstep(dp / R3_CAMP_R);
    base = [lerp(base[0], 0.52, k * 0.5), lerp(base[1], 0.60, k * 0.5), lerp(base[2], 0.30, k * 0.5)];
  }
  if (h > 13) {
    const k = Math.min(1, (h - 13) / 9) * 0.5;
    base = [lerp(base[0], 0.62, k), lerp(base[1], 0.58, k), lerp(base[2], 0.54, k)];
  }
  return base;
}

export function realm3PlaceNameAt(x, z) {
  const b = realm3BiomeAt(x, z);
  if (b) return BIOMES[b].name;
  if (Math.hypot(x - R3_FARM.x, z - R3_FARM.z) < R3_FARM.r + 16) return REALM3.places.farm;
  if (realm3CampDist(x, z) < R3_CAMP_R) return REALM3.places.camp;
  if (realm3LakeDist(x, z) < R3_LAKE_VIS + 34) return '태고의 호숫가';
  if (realm3CanyonDist(x, z) < R3_CANYON_W + 42) return '붉은 협곡 벽';
  if (Math.hypot(x - REALM3.returnPortal.x, z - REALM3.returnPortal.z) < 40) return '선사시대 포탈';
  return REALM3.places.land;
}

/* ────────────────────────────── 소품 ────────────────────────────── */
function buildHut({ wall = '#d8b888', roof = '#8a5a34', scale = 1 } = {}) {
  const g = new THREE.Group();
  const wallM = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.1, 3.4, 8), wallM);
  body.position.y = 1.7; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const roofM = new THREE.Mesh(new THREE.ConeGeometry(3.9, 2.8, 8), new THREE.MeshStandardMaterial({ color: roof, roughness: 0.85 }));
  roofM.position.y = 4.6; roofM.castShadow = true; g.add(roofM);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, 0.2), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.8 }));
  door.position.set(0, 1.05, 2.85); g.add(door);
  g.scale.setScalar(scale);
  return g;
}
function buildPalm({ scale = 1 } = {}) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 6.4, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 }));
  trunk.position.y = 3.2; trunk.rotation.z = 0.06; trunk.castShadow = true; g.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f9a52, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.2, 4), leafMat);
    const a = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 1.7, 6.4, Math.sin(a) * 1.7);
    leaf.rotation.z = Math.cos(a) * 1.05;
    leaf.rotation.x = -Math.sin(a) * 1.05;
    leaf.castShadow = true;
    g.add(leaf);
  }
  g.scale.setScalar(scale);
  return g;
}
function buildCampLamp() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x5a4634 }));
  pole.position.y = 1.6; g.add(pole);
  const fire = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb04a, emissiveIntensity: 1.5 }));
  fire.position.y = 3.35; g.add(fire);
  return g;
}

/* ────────────────────────────── 3세계 건설 ────────────────────────────── */
export function buildRealm3({ shadows = true, isTouchLike = false } = {}) {
  const group = new THREE.Group();
  group.name = 'realm3';
  const updates = [];
  const dinos = new Map();      // id → { group, def, home, speed, phase, flying, y }
  const traps = new Map();      // id → { group, x, z, def, born, lure }
  let dinoSeq = 0, trapSeq = 0;

  /* 지형 — 넓어진 대륙(1440×1440)을 촘촘히: 한 칸 5m 내외 */
  const SEG = isTouchLike ? 240 : 288;
  const size = R3_HALF * 2;
  const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = realm3HeightAt(x, z);
    pos.setY(i, h);
    const [r, g, b] = realm3LandTint(x, z, h);
    const m = 0.88 + fbm(x * 0.06 + 3, z * 0.06 + 1, 2) * 0.24;
    colors[i * 3] = srgbToLinear(clamp01(r * m));
    colors[i * 3 + 1] = srgbToLinear(clamp01(g * m));
    colors[i * 3 + 2] = srgbToLinear(clamp01(b * m));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, map: groundDetail(), roughness: 0.93, metalness: 0.0, envMapIntensity: 0.2,
  }));
  terrain.receiveShadow = shadows;
  group.add(terrain);

  /* 태고의 호수 */
  const lakeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vWorld; void main(){ vWorld=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vWorld;
      float h21(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.12); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x), mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x), f.y); }
      void main(){
        vec2 p = vWorld.xz * 0.05; float t = uTime * 0.22;
        float n = noise(p + vec2(t, t*0.4)) * 0.6 + noise(p*2.4 - vec2(t*1.2, 0.0)) * 0.4;
        vec3 c = mix(vec3(0.08,0.36,0.34), vec3(0.30,0.78,0.70), smoothstep(0.2,0.85,n));
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float grazing = 1.0 - clamp(viewDir.y, 0.0, 1.0);
        c = mix(c, vec3(0.88,1.0,0.96), pow(grazing, 3.0) * 0.3);
        float sp = pow(h21(floor(vWorld.xz * 2.4 + vec2(uTime * 0.8, 0.0))), 14.0);
        c += vec3(1.0,0.96,0.8) * sp * 0.7;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false, side: THREE.DoubleSide,
  });
  const lakeGeo = new THREE.CircleGeometry(R3_LAKE_VIS, 72);
  lakeGeo.rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(lakeGeo, lakeMat);
  lake.position.set(R3_LAKE.x, 0.015, R3_LAKE.z);
  group.add(lake);
  updates.push((t) => { lakeMat.uniforms.uTime.value = t; });

  /* 붉은 협곡 강 (리본) */
  const canyonMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vWorld; void main(){ vUv=uv; vWorld=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv; varying vec3 vWorld;
      float h21(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.12); return fract(p.x*p.y); }
      void main(){
        float bands = sin(vUv.x * 34.0 - uTime * 2.2 + sin(vUv.y * 6.0) * 1.2) * 0.5 + 0.5;
        vec3 c = mix(vec3(0.46,0.22,0.10), vec3(0.90,0.52,0.26), bands * 0.7 + 0.15);
        c = mix(c, vec3(1.0,0.86,0.64), pow(bands, 5.0) * 0.45);
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false, side: THREE.DoubleSide,
  });
  {
    const pts = R3_CANYON, W = R3_CANYON_W + 8;
    const positions = [], uvs = [], indices = [];
    let along = 0;
    const N = pts.length;
    for (let i = 0; i < N; i++) {
      const [x, z] = pts[i];
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(N - 1, i + 1)];
      let dx = next[0] - prev[0], dz = next[1] - prev[1];
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const nx = -dz, nz = dx;
      if (i > 0) along += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      for (const s of [-1, 1]) {
        positions.push(x + nx * W * s, 0.012, z + nz * W * s);
        uvs.push(along / 22, s < 0 ? 0 : 1);
      }
      if (i < N - 1) { const a = i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices); g.computeVertexNormals();
    const river = new THREE.Mesh(g, canyonMat);
    group.add(river);
    updates.push((t) => { canyonMat.uniforms.uTime.value = t; });
  }

  /* 베이스캠프 — 아늑한 오두막·모닥불·등불·나무·주민 */
  const CX = REALM3.camp.x, CZ = REALM3.camp.z;
  const colliders = [{ x: REALM3.returnPortal.x, z: REALM3.returnPortal.z, r: 4.9 }];
  // 오두막은 광장을 등지고 둘러 앉는다 — 남쪽 대로(포탈)와 서쪽 대로(농장)는 비워 둔다
  const hutDefs = [
    { x: CX - 26, z: CZ + 26, roof: '#8a5a34' }, { x: CX + 26, z: CZ + 26, roof: '#a86a3a' },
    { x: CX - 48, z: CZ + 14, roof: '#7a4a2c' }, { x: CX + 48, z: CZ + 14, roof: '#96603a' },
    { x: CX - 12, z: CZ - 52, roof: '#8f5a34' }, { x: CX + 16, z: CZ - 54, roof: '#a0693e' },
  ];
  const decor = new THREE.Group();
  decor.name = 'realm3Decor';
  const rng = seeded(20261219);
// 빠른 이동 지점 바로 위에는 장식물(바위·야자수·절벽 바위)을 놓지 않는다 (착지 자리 확보)
const nearPOI = (x, z, r = 11) => REALM3_POIS.some((p) => Math.hypot(x - p.x, z - p.z) < r);
  // 대로(남북 축: 판매대↔포탈↔스폰 · 서쪽: 광장↔공룡 농장 입구)를 비워 둔다
  const pathClear = (x, z) => !(Math.abs(x - CX) < R3_CAMP_RIM && z > CZ - 40 && z < CZ + 86)
    && !(Math.abs(z - CZ) < R3_CAMP_RIM && x < CX && x > R3_FARM.x + R3_FENCE_R - 10);
  for (const h of hutDefs) {
    const hut = buildHut({ roof: h.roof });
    hut.position.set(h.x, realm3HeightAt(h.x, h.z) + 0.02, h.z);
    hut.rotation.y = Math.atan2(CX - h.x, CZ - h.z);
    group.add(hut);
    colliders.push({ x: h.x, z: h.z, r: 3.4 });
  }
  // 모닥불
  const fireX = CX, fireZ = CZ;
  const fire = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.8, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a20 }));
    log.position.set(Math.cos(a) * 0.45, 0.25, Math.sin(a) * 0.45);
    log.rotation.z = Math.cos(a) * 0.6; log.rotation.x = Math.sin(a) * 0.6;
    fire.add(log);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 7), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a20, emissiveIntensity: 1.6 }));
  flame.position.y = 0.85; fire.add(flame);
  fire.position.set(fireX, realm3HeightAt(fireX, fireZ) + 0.02, fireZ);
  group.add(fire);
  colliders.push({ x: fireX, z: fireZ, r: 1.5 });
  const campLight = new THREE.PointLight(0xffa850, 2.2, 60, 1.5);
  campLight.position.set(fireX, realm3HeightAt(fireX, fireZ) + 3.2, fireZ);
  group.add(campLight);
  updates.push((t) => { flame.scale.y = 1 + Math.sin(t * 7.0) * 0.12; campLight.intensity = 2.0 + Math.sin(t * 5.0) * 0.35; });
  // 등불 — 광장 네 모퉁이와 남쪽 대로 양쪽
  for (const [lx, lz] of [[CX - 16, CZ + 16], [CX + 16, CZ + 16], [CX - 16, CZ - 16], [CX + 16, CZ - 16], [CX - 8, CZ + 38], [CX + 8, CZ + 38]]) {
    const lamp = buildCampLamp();
    lamp.position.set(lx, realm3HeightAt(lx, lz) + 0.02, lz);
    group.add(lamp);
  }
  // 캠프 둘레 야자수 — 대로를 비워 두고 두른다 (장식물 그룹에 넣어 병합)
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + 0.22;
    const rad = 60 + (i % 4) * 5;
    const x = CX + Math.cos(a) * rad, z = CZ + Math.sin(a) * rad;
    if (!pathClear(x, z)) continue;
    if (hutDefs.some((h) => Math.hypot(x - h.x, z - h.z) < 7)) continue;
    const tree = buildPalm({ scale: 1.25 + (i % 3) * 0.3 });
    tree.position.set(x, realm3HeightAt(x, z), z);
    tree.rotation.y = i * 1.4;
    decor.add(tree);
    colliders.push({ x, z, r: 0.9 });
  }
  const npcs = [];
  for (const [ox, oz, shirt, hat] of [[-11, 3, '#d88a5a', '#d8b56a'], [12, 2, '#5aa0c8', null], [8, 20, '#78b86a', '#f2d388'], [-10, 21, '#c88ad8', null], [2, 27, '#e0a060', null]]) {
    const av = buildAvatar({ shirt, pants: '#4a4036', hat });
    const x = CX + ox, z = CZ + oz, gy = realm3HeightAt(x, z) + 0.02;
    av.position.set(x, gy, z);
    av.rotation.y = Math.atan2(CX - x, CZ - z);
    group.add(av);
    npcs.push({ av, baseY: gy, phase: npcs.length * 1.4 });
  }
  updates.push((t) => { for (const n of npcs) n.av.position.y = n.baseY + Math.sin(t * 1.3 + n.phase) * 0.05; });

  /* 캠프 상점 — 설정(REALM3_SHOPS)의 자리·방향을 그대로 써서 천막·간판·상호작용이 어긋나지 않는다.
     rot: 천막 앞면(+z)이 향하는 방향 = (sin rot, cos rot) → 모두 광장(모닥불) 쪽을 바라본다. */
  const stallMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.85 });
  const STALL_COLORS = { trapshop: 0x8a7a6a, r3bait: 0x5a8aa8, r3market: 0xc86a5a };
  for (const s of REALM3_SHOPS) {
    const st = new THREE.Group();
    const table = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.05, 1.8), stallMat); table.position.y = 0.52; table.castShadow = true; st.add(table);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 2.4), new THREE.MeshStandardMaterial({ color: STALL_COLORS[s.id] || 0x9a7a5a, roughness: 0.75 })); roof.position.y = 2.9; st.add(roof);
    for (const sx of [-2.0, 2.0]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.9, 6), stallMat); post.position.set(sx, 1.45, 0); st.add(post); }
    const gy = realm3HeightAt(s.x, s.z) + 0.02;
    st.position.set(s.x, gy, s.z);
    st.rotation.y = s.rot || 0;
    group.add(st);
    const front = s.rot || 0;
    const sx2 = s.x + Math.sin(front) * 3.4, sz2 = s.z + Math.cos(front) * 3.4;
    const sign = buildSignpost(s.name, '베이스캠프', s.icon);
    sign.position.set(sx2, realm3HeightAt(sx2, sz2) + 0.2, sz2);
    sign.rotation.y = front;                       // 간판 글씨가 광장 쪽에서 읽힌다
    group.add(sign);
    colliders.push({ x: s.x, z: s.z, r: 2.6 });
  }

  /* 고대 유적 기둥 — 캠프 둘레에 흩어진 돌기둥 */
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8a80, roughness: 0.9 });
  for (let i = 0; i < 16; i++) {
    const a = i * 0.41 + 0.2, rad = 46 + (i % 4) * 7;
    const x = CX + Math.cos(a) * rad, z = CZ + Math.sin(a) * rad;
    if (!pathClear(x, z)) continue;
    if (hutDefs.some((h) => Math.hypot(x - h.x, z - h.z) < 9)) continue;
    if (REALM3_SHOPS.some((s) => Math.hypot(x - s.x, z - s.z) < 9)) continue;
    const hgt = 4.5 + (i % 3) * 2.2;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, hgt, 1.1), stoneMat);
    pillar.position.set(x, realm3HeightAt(x, z) + hgt / 2 - 0.2, z);
    pillar.rotation.y = a * 1.7; pillar.rotation.z = (i % 2 ? 1 : -1) * 0.06;
    pillar.castShadow = shadows; group.add(pillar);
  }

  /* ── 넓어진 대륙 장식물: 바위 · 야자수 · 고사리 (한 그룹에 모아 병합 → 그리기 호출 최소화) ── */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6a6058, roughness: 0.92, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 120; i++) {
    const a = rng() * Math.PI * 2, rad = 56 + Math.sqrt(rng()) * (R3_WILD_BOUND + 6);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const h = realm3HeightAt(x, z);
    if (h < 0.35 || realm3BiomeAt(x, z)) continue;
    if (realm3CampDist(x, z) < R3_CAMP_R + 2) continue;
    if (Math.hypot(x - R3_FARM.x, z - R3_FARM.z) < R3_FENCE_R + 8) continue;
    if (realm3CanyonDist(x, z) < R3_CANYON_W + 24) continue;
    if (!pathClear(x, z) || nearPOI(x, z, 12)) continue;
    const s = 1.7 + rng() * 2.9;
    const rk = new THREE.Mesh(rockGeo, rockMat);
    rk.position.set(x, h + s * 0.3, z);
    rk.scale.set(s, s * 0.78, s);
    rk.rotation.y = rng() * 3.1;
    rk.castShadow = shadows;
    decor.add(rk);
  }
  for (let i = 0; i < 110; i++) {
    const a = rng() * Math.PI * 2, rad = 40 + Math.sqrt(rng()) * (R3_WILD_BOUND - 30);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const h = realm3HeightAt(x, z);
    if (h < 0.45 || realm3BiomeAt(x, z)) continue;
    if (realm3CampDist(x, z) < R3_CAMP_R + 4) continue;
    if (Math.hypot(x - R3_FARM.x, z - R3_FARM.z) < R3_FENCE_R + 12) continue;
    if (realm3CanyonDist(x, z) < R3_CANYON_W + 20) continue;
    if (realm3LakeDist(x, z) < R3_LAKE_VIS + 4) continue;
    if (!pathClear(x, z) || nearPOI(x, z, 12)) continue;
    const tree = buildPalm({ scale: 1.4 + rng() * 0.8 });
    tree.position.set(x, h - 0.04, z);
    tree.rotation.y = rng() * 6.28;
    decor.add(tree);
  }
  // 고사리 군락 — 절반은 호숫가·초원 가장자리, 절반은 대륙 곳곳에
  const frondGeo = new THREE.ConeGeometry(0.42, 1.9, 3, 1, true);
  frondGeo.translate(0, 0.95, 0);
  const fernMats = [
    new THREE.MeshStandardMaterial({ color: 0x3f8f4c, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x5aa85a, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }),
  ];
  for (let c = 0; c < 84; c++) {
    let cx = 0, cz = 0, ok = false;
    for (let tries = 0; tries < 8 && !ok; tries++) {
      if (c % 2 === 0) {
        const a = rng() * Math.PI * 2, rr = R3_LAKE_VIS + 2 + rng() * 34;
        cx = R3_LAKE.x + Math.cos(a) * rr; cz = R3_LAKE.z + Math.sin(a) * rr;
      } else {
        const a = rng() * Math.PI * 2, rr = 40 + Math.sqrt(rng()) * (R3_WILD_BOUND - 10);
        cx = Math.cos(a) * rr; cz = Math.sin(a) * rr;
      }
      const h = realm3HeightAt(cx, cz);
      if (h < 0.4 || realm3BiomeAt(cx, cz)) continue;
      if (realm3CampDist(cx, cz) < R3_CAMP_R - 8) continue;
      if (realm3CanyonDist(cx, cz) < R3_CANYON_W + 12) continue;
      if (Math.hypot(cx - R3_FARM.x, cz - R3_FARM.z) < R3_FENCE_R + 8) continue;
      if (!pathClear(cx, cz) || nearPOI(cx, cz, 12)) continue;
      ok = true;
    }
    if (!ok) continue;
    for (let j = 0; j < 3; j++) {
      const fxj = cx + (rng() - 0.5) * 8, fzj = cz + (rng() - 0.5) * 8;
      if (realm3HeightAt(fxj, fzj) < 0.4 || realm3BiomeAt(fxj, fzj)) continue;
      const fern = new THREE.Group();
      const sc = 0.75 + rng() * 0.85;
      const n = 5;
      for (let k = 0; k < n; k++) {
        const leaf = new THREE.Mesh(frondGeo, fernMats[(k + j + c) % 2]);
        leaf.rotation.order = 'YXZ';
        leaf.rotation.y = (k / n) * Math.PI * 2 + rng() * 0.6;
        leaf.rotation.x = 0.95 + rng() * 0.3;
        leaf.scale.setScalar(sc);
        leaf.position.y = 0.04;
        leaf.castShadow = shadows;
        fern.add(leaf);
      }
      fern.position.set(fxj, realm3HeightAt(fxj, fzj) + 0.02, fzj);
      fern.rotation.y = rng() * 6.28;
      decor.add(fern);
    }
  }
  // 협곡 붉은 절벽 바위 — 구간 길이에 맞춰 촘촘히
  const canyonRockMat = new THREE.MeshStandardMaterial({ color: 0xb0552a, roughness: 0.95, flatShading: true });
  for (let i = 0; i < R3_CANYON.length - 1; i++) {
    const [x1, z1] = R3_CANYON[i], [x2, z2] = R3_CANYON[i + 1];
    const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L, nz = dx / L;
    const steps = Math.max(4, Math.round(L / 24));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const bx = x1 + dx * t, bz = z1 + dz * t;
      for (const side of [-1, 1]) {
        if ((i + k + (side > 0 ? 0 : 1)) % 3 === 0) continue;
        const off = R3_CANYON_W + 10 + ((i + k) % 3) * 3;
        const rx = bx + nx * off * side, rz = bz + nz * off * side;
        if (nearPOI(rx, rz, 13)) continue;
        const s = 4.2 + ((i * 3 + k + (side > 0 ? 1 : 0)) % 4) * 1.6;
        const rk = new THREE.Mesh(rockGeo, canyonRockMat);
        rk.position.set(rx, realm3HeightAt(rx, rz) + s * 0.55, rz);
        rk.scale.set(s, s * 1.35, s);
        rk.castShadow = shadows;
        decor.add(rk);
      }
    }
  }
  mergeStatic(decor);
  group.add(decor);

  /* ── 선사시대 공룡 농장 — 울타리 방목장 (전시·사육) ── */
  const FK = R3_FARM;
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.85 });
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'dinoFarm';
  const POSTS = 52;                        // 울타리 반지름 44 — 기둥 간격 약 5.3m
  const GATE_A = 0.14;                     // 동쪽(+x) 입구 반각 — 약 12m 너비
  for (let i = 0; i < POSTS; i++) {
    const a = (i / POSTS) * Math.PI * 2;
    // 입구: 동쪽(+x, 각도 0 근처)을 비워 둔다
    if (Math.abs(a < Math.PI ? a : a - Math.PI * 2) < GATE_A) continue;
    const px = FK.x + Math.cos(a) * R3_FENCE_R, pz = FK.z + Math.sin(a) * R3_FENCE_R;
    const gy = realm3HeightAt(px, pz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 2.6, 6), fenceMat);
    post.position.set(px, gy + 1.3, pz);
    post.castShadow = shadows; fenceGroup.add(post);
    colliders.push({ x: px, z: pz, r: 0.75 });
    // 다음 기둥과의 사이에 가로 두 줄 난간
    const a2 = ((i + 1) / POSTS) * Math.PI * 2;
    if (!(Math.abs(a2 < Math.PI ? a2 : a2 - Math.PI * 2) < GATE_A)) {
      const qx = FK.x + Math.cos(a2) * R3_FENCE_R, qz = FK.z + Math.sin(a2) * R3_FENCE_R;
      const mx = (px + qx) / 2, mz = (pz + qz) / 2, len = Math.hypot(qx - px, qz - pz);
      const ang = Math.atan2(-(qz - pz), qx - px);
      for (const ry of [1.05, 1.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.12, 0.15, 0.1), fenceMat);
        rail.position.set(mx, gy + ry, mz);
        rail.rotation.y = ang;
        rail.castShadow = shadows; fenceGroup.add(rail);
      }
    }
  }
  // 입구 기둥(기둥 머리 장식) + 간판
  for (const s of [-1, 1]) {
    const a = s * GATE_A;
    const px = FK.x + Math.cos(a) * R3_FENCE_R, pz = FK.z + Math.sin(a) * R3_FENCE_R;
    const gy = realm3HeightAt(px, pz);
    const big = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 3.4, 6), fenceMat);
    big.position.set(px, gy + 1.7, pz); big.castShadow = shadows; fenceGroup.add(big);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xc88a3a }));
    cap.position.set(px, gy + 3.6, pz); fenceGroup.add(cap);
  }
  const farmSign = buildSignpost('공룡 농장', '덫으로 잡은 공룡을 방목하는 울타리 목장', '🦖');
  farmSign.position.set(FK.x + R3_FENCE_R + 3.2, realm3HeightAt(FK.x + R3_FENCE_R + 3.2, FK.z + 11) + 0.02, FK.z + 11);
  farmSign.rotation.y = 1.15;               // 캠프(동쪽)에서 오는 길 손님이 글씨를 읽는다
  fenceGroup.add(farmSign);
  // 사료 여물통·건초 더미·물통 — 넓어진 울타리 안쪽에 널찍이
  const troughMat = new THREE.MeshStandardMaterial({ color: 0x9a7a4a, roughness: 0.85 });
  const trough = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 1.3), troughMat);
  trough.position.set(FK.x + 10, realm3HeightAt(FK.x + 10, FK.z - 6) + 0.35, FK.z - 6); trough.castShadow = shadows; fenceGroup.add(trough);
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xe0c060, roughness: 0.9 });
  for (const [hx, hz, hr] of [[FK.x + 4.5, FK.z - 10, 1.15], [FK.x + 1.5, FK.z - 11.5, 0.8], [FK.x - 18, FK.z + 15, 1.0], [FK.x - 26, FK.z - 12, 0.9]]) {
    const hay = new THREE.Mesh(new THREE.ConeGeometry(hr, hr * 1.5, 8), hayMat);
    hay.position.set(hx, realm3HeightAt(hx, hz) + hr * 0.7, hz); hay.castShadow = shadows; fenceGroup.add(hay);
  }
  const waterTrough = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 1.4), new THREE.MeshStandardMaterial({ color: 0x5a8a9a, roughness: 0.3, metalness: 0.2 }));
  waterTrough.position.set(FK.x - 12, realm3HeightAt(FK.x - 12, FK.z + 7) + 0.25, FK.z + 7); fenceGroup.add(waterTrough);
  colliders.push({ x: FK.x + 10, z: FK.z - 6, r: 2.0 }, { x: FK.x - 12, z: FK.z + 7, r: 1.7 });
  const farmLight = new THREE.PointLight(0xffe0a0, 1.4, 90, 1.6);
  farmLight.position.set(FK.x + 2, realm3HeightAt(FK.x, FK.z) + 5, FK.z);
  fenceGroup.add(farmLight);
  updates.push((t) => { farmLight.intensity = 1.25 + Math.sin(t * 1.3) * 0.2; });
  group.add(fenceGroup);
  const farmGroup = new THREE.Group();
  farmGroup.name = 'farmDinos';
  group.add(farmGroup);
  const farmDinos = new Map();
  let farmSeq = 0, farmLastT = 0, farmFeedUntil = -1;
  const FEED_PT = { x: FK.x + 10, z: FK.z - 6 };

  /* 포탈 (3세계 → 2세계 귀환) */
  const portal = buildPortalGate({ mode: 'realm2', active: true });
  portal.position.set(REALM3.returnPortal.x, realm3HeightAt(REALM3.returnPortal.x, REALM3.returnPortal.z) + 0.02, REALM3.returnPortal.z);
  portal.rotation.y = REALM3.returnPortal.yaw;
  group.add(portal);
  if (portal.userData.update) updates.push(portal.userData.update);
  const portalSign = buildSignpost('2세계 귀환 포탈', '이계의 마을로 돌아간다', '🌀');
  portalSign.position.set(REALM3.returnPortal.x + 5.4, realm3HeightAt(REALM3.returnPortal.x + 5.4, REALM3.returnPortal.z - 2) + 0.02, REALM3.returnPortal.z - 2);
  group.add(portalSign);

  /* 덫·공룡 관련 API */
  const trapGroup = new THREE.Group();
  trapGroup.name = 'traps';
  group.add(trapGroup);
  const dinoGroup = new THREE.Group();
  dinoGroup.name = 'dinos';
  group.add(dinoGroup);

  function addTrapModel(def) {
    const g = new THREE.Group();
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x6a5a4a, roughness: 0.8 });
    const ringMat = new THREE.MeshStandardMaterial({
      color: def.tier >= 4 ? 0xb888ff : def.tier === 3 ? 0x7fd0e0 : def.tier === 2 ? 0x9aa8b4 : 0x8a6a44,
      emissive: def.tier >= 4 ? 0x8a5aff : def.tier === 3 ? 0x2a8aa8 : 0x000000,
      emissiveIntensity: def.tier >= 3 ? 0.8 : 0.0, metalness: 0.5, roughness: 0.4,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 8, 20), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.18; g.add(ring);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.18, 12), baseMat);
    plate.position.y = 0.09; g.add(plate);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55 + def.tier * 0.08, 5), ringMat);
      spike.position.set(Math.cos(a) * 1.15, 0.32, Math.sin(a) * 1.15);
      spike.rotation.z = -Math.cos(a) * 0.5;
      spike.rotation.x = Math.sin(a) * 0.5;
      g.add(spike);
    }
    return g;
  }

  const api = {
    group, terrain, lake, portal, colliders, dinos, traps, trapGroup, dinoGroup, fenceGroup, farmGroup, farmDinos, farmPoint: FEED_PT,
    onTrap: null,
    setVisible(on) { group.visible = !!on; },
    // 공룡 농장 동기화 — 세이브의 공룡 농장 목록과 3D 공룡들을 맞춘다
    syncFarm(list = []) {
      const sig = list.map((it) => `${it.id}:${Math.round(it.cm)}:${Math.round(it.kg)}`).join('|');
      if (api._farmSig === sig) return;
      api._farmSig = sig;
      for (const d of farmDinos.values()) farmGroup.remove(d.group);
      farmDinos.clear();
      list.forEach((it, i) => {
        const def = DINOSAUR_BY_ID[it.id];
        if (!def) return;
        const model = buildDino(def);
        const sc = (def.scale || 1) * 1.15;
        model.scale.setScalar(sc);
        // 황금각으로 넓어진 울타리 안에 고르게 펼쳐 놓는다 — 34종이 한곳에 몰리지 않게
        const a = i * 2.399963 + 0.5;
        const rad = Math.min(R3_FENCE_R - 8, 6 + Math.sqrt(i + 0.4) * 5.4);
        const x = FK.x + Math.cos(a) * rad, z = FK.z + Math.sin(a) * rad;
        model.position.set(x, realm3HeightAt(x, z) + 0.05, z);
        model.rotation.y = a + Math.PI;
        farmGroup.add(model);
        const flying = isFlyerDino(def);
        farmDinos.set('f' + (++farmSeq), {
          id: 'f' + farmSeq, def, group: model, x, z, hx: x, hz: z,
          tx: x + (Math.random() - 0.5) * 8, tz: z + (Math.random() - 0.5) * 8,
          speed: flying ? 3.2 : (def.dinoKind === 'brachio' ? 0.7 : 1.4 + (i % 3) * 0.35), phase: i * 1.7, flying, eating: 0,
        });
      });
    },
    triggerFarmFeed(t = farmLastT) { farmFeedUntil = t + 14; },
    spawnDino(id, x, z, { home = null } = {}) {
      const def = DINOSAUR_BY_ID[id];
      if (!def) return null;
      const model = buildDino(def);
      const gy = realm3HeightAt(x, z);
      const flying = isFlyerDino(def);
      model.position.set(x, gy + (flying ? 9 : 0.05), z);
      model.scale.setScalar(def.scale || 1);
      dinoGroup.add(model);
      const did = 'd' + (++dinoSeq);
      const entry = {
        id: did, def, group: model,
        home: home || { x, z }, hx: x, hz: z,
        tx: x, tz: z, speed: flying ? 4.2 : (def.dinoKind === 'brachio' ? 0.7 : def.requiredTrap >= 4 ? 1.8 : 2.2 + (dinoSeq % 3) * 0.4),
        phase: Math.random() * 6.28, flying, cooled: 0,
      };
      dinos.set(did, entry);
      return did;
    },
    removeDino(did) {
      const d = dinos.get(did);
      if (!d) return false;
      dinoGroup.remove(d.group);
      dinos.delete(did);
      return true;
    },
    clearDinos() { for (const id of [...dinos.keys()]) api.removeDino(id); },
    placeTrap(x, z, def, { lure = false } = {}) {
      const g = addTrapModel(def);
      const gy = realm3HeightAt(x, z);
      g.position.set(x, gy + 0.02, z);
      trapGroup.add(g);
      const tid = 't' + (++trapSeq);
      traps.set(tid, { id: tid, group: g, x, z, def, born: null, lure });
      return tid;
    },
    removeTrap(tid) {
      const t = traps.get(tid);
      if (!t) return false;
      trapGroup.remove(t.group);
      traps.delete(tid);
      return true;
    },
    clearTraps() { for (const id of [...traps.keys()]) api.removeTrap(id); },
    update(t, dt, playerPos = null) {
      for (const fn of updates) fn(t, dt);
      farmLastT = t;
      // 공룡 농장 — 울타리 안을 배회하고, 먹이를 주면 여물통으로 모여든다
      for (const d of farmDinos.values()) {
        const feeding = t < farmFeedUntil;
        let gx, gz;
        if (feeding) {
          const idx = (d.phase * 10) % 5;
          gx = FEED_PT.x - 2.5 + idx; gz = FEED_PT.z + ((idx % 2) ? 2.2 : -2.2);
        } else { gx = d.tx; gz = d.tz; }
        const dx = gx - d.group.position.x, dz = gz - d.group.position.z;
        const gd = Math.hypot(dx, dz) || 1;
        if (feeding && gd < 2.0) {
          d.eating = 1;
          d.group.rotation.x = 0.18 + Math.sin(t * 5 + d.phase) * 0.1;
        } else {
          d.eating = 0;
          d.group.rotation.x = 0;
          const sp = d.speed * (feeding ? 1.6 : 0.7);
          const step = Math.min(gd, sp * dt);
          d.group.position.x += (dx / gd) * step;
          d.group.position.z += (dz / gd) * step;
          d.group.rotation.y = Math.atan2(dx, dz);
          if (!feeding && gd < 0.7) {
            const a = Math.random() * Math.PI * 2, rad = Math.random() * (R3_FENCE_R - 6);
            d.tx = FK.x + Math.cos(a) * rad; d.tz = FK.z + Math.sin(a) * rad;
          }
        }
        // 울타리 밖으로 나가지 않게 안쪽으로 제한
        const ex = d.group.position.x - FK.x, ez = d.group.position.z - FK.z;
        const er = Math.hypot(ex, ez);
        if (er > R3_FENCE_R - 3) {
          d.group.position.x = FK.x + (ex / er) * (R3_FENCE_R - 3);
          d.group.position.z = FK.z + (ez / er) * (R3_FENCE_R - 3);
        }
        const gy = realm3HeightAt(d.group.position.x, d.group.position.z);
        d.group.position.y = (d.flying ? gy + 3.2 + Math.sin(t * 1.6 + d.phase) * 0.5 : gy + 0.05 + Math.abs(Math.sin(t * (d.speed * 2.4) + d.phase)) * 0.07);
        // 다리·꼬리·날개 애니메이션 (먹이 앞에서는 잔걸음, 돌아다닐 때는 걷기)
        if (d.group.userData.update) d.group.userData.update(t, d.eating ? 0.32 : (feeding ? 1.15 : 0.8));
      }
      // 덫이 공룡/플레이어를 유인한다 — 가까운 공룡은 덫 쪽으로 걸어온다
      const trapArr = [...traps.values()];
      for (const d of dinos.values()) {
        // 스폰지 주변 넓은 배회 — 물·협곡·농장으로 들어가지 않는 곳만 고른다
        const dx = d.tx - d.group.position.x, dz = d.tz - d.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.6) {
          let picked = false;
          for (let k = 0; k < 6 && !picked; k++) {
            const a = Math.random() * Math.PI * 2, rad = 10 + Math.random() * 26;
            const tx = d.hx + Math.cos(a) * rad, tz = d.hz + Math.sin(a) * rad;
            if (realm3HeightAt(tx, tz) < 0.5 || realm3BiomeAt(tx, tz)) continue;
            if (Math.hypot(tx - R3_FARM.x, tz - R3_FARM.z) < R3_FENCE_R + 2) continue;
            if (realm3CampDist(tx, tz) < R3_CAMP_R - 6) continue;
            d.tx = tx; d.tz = tz; picked = true;
          }
          if (!picked) { d.tx = d.hx; d.tz = d.hz; }
        }
        let target = null;
        for (const tr of trapArr) {
          const reach = tr.lure ? 84 : 40;
          if (Math.hypot(tr.x - d.group.position.x, tr.z - d.group.position.z) < reach) { target = tr; break; }
        }
        const goalX = target ? target.x : d.tx, goalZ = target ? target.z : d.tz;
        let gx = goalX - d.group.position.x, gz = goalZ - d.group.position.z;
        let gd = Math.hypot(gx, gz) || 1;
        const sp = target ? d.speed * 1.35 : d.speed;
        let nx = d.group.position.x + (gx / gd) * sp * dt;
        let nz = d.group.position.z + (gz / gd) * sp * dt;
        // 배회 중 물·협곡·해안으로 빠지려 하면 자기 자리(홈)로 발길을 돌린다
        if (!target && (realm3HeightAt(nx, nz) < 0.2 || realm3BiomeAt(nx, nz) || Math.hypot(nx, nz) > R3_WILD_BOUND + 20)) {
          d.tx = d.hx; d.tz = d.hz;
          gx = d.hx - d.group.position.x; gz = d.hz - d.group.position.z; gd = Math.hypot(gx, gz) || 1;
          nx = d.group.position.x + (gx / gd) * sp * dt;
          nz = d.group.position.z + (gz / gd) * sp * dt;
          if (realm3HeightAt(nx, nz) < 0.2) { nx = d.group.position.x; nz = d.group.position.z; }
        }
        d.group.position.x = nx;
        d.group.position.z = nz;
        const gy = realm3HeightAt(d.group.position.x, d.group.position.z);
        if (d.flying) {
          d.group.position.y = Math.max(4, gy) + 9 + Math.sin(t * 1.7 + d.phase) * 0.8;
          d.group.rotation.y = Math.atan2(gx, gz);
          d.group.rotation.z = Math.sin(t * 3 + d.phase) * 0.1;
        } else {
          d.group.position.y = gy + 0.05 + Math.abs(Math.sin(t * (d.speed * 2.2) + d.phase)) * 0.08;
          d.group.rotation.y = Math.atan2(gx, gz);
          if (d.group.userData.update) d.group.userData.update(t, target ? 1.25 : (d.speed > 1.6 ? 1.0 : 0.6));
        }
        // 덫 발동
        if (target) {
          const td = Math.hypot(target.x - d.group.position.x, target.z - d.group.position.z);
          if (td < 2.9 && !target.busy) {
            target.busy = true;
            if (api.onTrap) api.onTrap(d, target);
            break;
          }
        }
      }
    },
  };
  group.visible = false;
  return api;
}

/* ────────────────────────────── 3세계 미니맵 ────────────────────────────── */
export function buildRealm3Minimap(size = 220) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const span = R3_HALF * 2;
  const scale = span / size;
  const toWorld = (px, py) => [-R3_HALF + (px + 0.5) * scale, -R3_HALF + (py + 0.5) * scale];
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const [x, z] = toWorld(px, py);
      const h = realm3HeightAt(x, z);
      let c;
      if (h < 0) {
        const b = realm3BiomeAt(x, z);
        if (b === 'primordial') c = [70, 178, 162];
        else if (b === 'canyon') c = [200, 108, 52];
        else c = [54, 110, 70];
      } else {
        const t = realm3LandTint(x, z, h);
        const shade = 1 + (h - 4) * 0.02;
        c = [255 * t[0] * shade + 8, 255 * t[1] * shade + 10, 255 * t[2] * shade + 6];
      }
      const i = (py * size + px) * 4;
      img.data[i] = Math.max(0, Math.min(255, c[0]));
      img.data[i + 1] = Math.max(0, Math.min(255, c[1]));
      img.data[i + 2] = Math.max(0, Math.min(255, c[2]));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const toPx = (x, z) => [((x + R3_HALF) / span) * size, ((z + R3_HALF) / span) * size];
  ctx.strokeStyle = 'rgba(255,235,170,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  R3_CANYON.forEach(([x, z], i) => { const [px, py] = toPx(x, z); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,220,120,0.9)';
  const [cx, cy] = toPx(REALM3.camp.x, REALM3.camp.z);
  ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
  // 공룡 농장 울타리 링
  ctx.strokeStyle = 'rgba(255,220,120,0.75)';
  ctx.lineWidth = 1.2;
  const [fx, fy] = toPx(R3_FARM.x, R3_FARM.z);
  ctx.beginPath(); ctx.arc(fx, fy, (R3_FENCE_R / span) * size, 0, Math.PI * 2); ctx.stroke();
  return cv;
}
