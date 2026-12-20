// 🌌 3세계 — 천공의 성운: 성운 호수 · 오로라 강 · 천공 산호초 · 별똥별 연못 · 천공 마을
// (선사시대 세계는 realm3.js로 그대로 유지되고, 이 파일은 완전히 새로운 낚시 중심 '3세계'다)
// 지형 함수(realm4HeightAt / realm4BiomeAt)는 THREE 없이도 동작한다 (테스트용).
import * as THREE from '../vendor/three.module.js';
import { REALM4, REALM4_SHOPS, REALM4_POIS, BIOMES } from './config.js';
import { buildPortalGate, buildAvatar, buildSignpost, buildCar } from './props.js';
import { groundDetail, glowTexture } from './textures.js';
import { mergeStatic } from './optimize.js';

export const R4_HALF = 400;              // 지형 평면 한 변의 절반
export const R4_EDGE = 350;              // 이 반지름 밖은 심연으로 떨어진다
export const R4_EDGE_FALL = 60;
export const R4_CAMP_H = 3.0;
export const R4_CAMP_R = 46;             // 천공 마을 평탄지 반지름
export const R4_PLAZA_R = 38;            // 귀환 포탈 앞 평탄지 반지름

// 네 바다의 자리
export const R4_NEBULA = { x: -175, z: 35, r: 92 };
export const R4_STARFALL = { x: 178, z: 150, r: 62 };
export const R4_SKYREEF = { x: 175, z: -120, r: 74 };
export const R4_AURORA = [[110, 250], [100, 200], [86, 130], [84, 60], [60, -30], [20, -120], [-30, -220]];
export const R4_AURORA_W = 20;
// 물결 메시가 실제로 덮는 반지름
export const R4_NEBULA_VIS = R4_NEBULA.r + 10;
export const R4_STARFALL_VIS = R4_STARFALL.r + 10;
export const R4_SKYREEF_VIS = R4_SKYREEF.r + 10;

// 풍경용 구릉 — [x, z, 퍼짐, 높이]
const R4_HILLS = [[-70, -210, 62, 12], [250, 40, 56, 10], [-250, -150, 60, 9]];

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
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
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
export function realm4NebulaDist(x, z) { return Math.hypot(x - R4_NEBULA.x, z - R4_NEBULA.z); }
export function realm4StarfallDist(x, z) { return Math.hypot(x - R4_STARFALL.x, z - R4_STARFALL.z); }
export function realm4SkyreefDist(x, z) { return Math.hypot(x - R4_SKYREEF.x, z - R4_SKYREEF.z); }
export function realm4AuroraDist(x, z) { return distToPolyline(x, z, R4_AURORA); }
export function realm4CampDist(x, z) { return Math.hypot(x - REALM4.camp.x, z - REALM4.camp.z); }
export function realm4PortalDist(x, z) { return Math.hypot(x - REALM4.returnPortal.x, z - REALM4.returnPortal.z); }

/* ────────────────────────────── 지형 ────────────────────────────── */
export function realm4HeightAt(x, z) {
  const r = Math.hypot(x, z);
  const n1 = fbm(x * 0.0078 + 1.7, z * 0.0082 + 6.4, 4);
  const n2 = fbm(x * 0.03 + 4.2, z * 0.031 + 1.9, 3);
  let h = 2.4 + n1 * 5.4 + (n2 - 0.5) * 2.2;
  for (const [hx, hz, spread, lift] of R4_HILLS) {
    const d2 = (x - hx) * (x - hx) + (z - hz) * (z - hz);
    if (d2 < spread * spread * 12) h += lift * Math.exp(-d2 / (2 * spread * spread));
  }
  const edge = smoothstep((r - (R4_EDGE - R4_EDGE_FALL)) / R4_EDGE_FALL);
  h = lerp(h, -26, edge);

  // 성운 호수
  const dn = realm4NebulaDist(x, z);
  if (dn < R4_NEBULA.r + 24) {
    const k = smoothstep(((R4_NEBULA.r + 22) - dn) / 26);
    const floor = -3.0 - 1.2 * smoothstep(dn / R4_NEBULA.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 별똥별 연못
  const ds = realm4StarfallDist(x, z);
  if (ds < R4_STARFALL.r + 24) {
    const k = smoothstep(((R4_STARFALL.r + 22) - ds) / 26);
    const floor = -2.4 - 1.0 * smoothstep(ds / R4_STARFALL.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 천공 산호초 (하늘빛 얕은 바다)
  const dk = realm4SkyreefDist(x, z);
  if (dk < R4_SKYREEF.r + 24) {
    const k = smoothstep(((R4_SKYREEF.r + 22) - dk) / 26);
    const floor = -2.2 - 0.9 * smoothstep(dk / R4_SKYREEF.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 오로라 강
  const da = realm4AuroraDist(x, z);
  if (da < R4_AURORA_W + 26) {
    const k = smoothstep(((R4_AURORA_W + 22) - da) / 26);
    const bed = -1.6 - 0.8 * (1 - Math.min(1, da / R4_AURORA_W));
    h = lerp(h, Math.min(h, bed), k);
  }
  // 천공 마을 — 반듯한 광장
  const dp = realm4CampDist(x, z);
  if (dp < R4_CAMP_R) h = lerp(h, R4_CAMP_H, 1 - smoothstep((dp - 38) / (R4_CAMP_R - 38)));
  // 귀환 포탈 앞 평탄지
  const dpt = realm4PortalDist(x, z);
  if (dpt < R4_PLAZA_R) h = lerp(h, R4_CAMP_H, 1 - smoothstep((dpt - 26) / (R4_PLAZA_R - 26)));
  return h;
}

export function realm4BiomeAt(x, z) {
  const h = realm4HeightAt(x, z);
  if (h >= -0.05) return null;
  if (realm4NebulaDist(x, z) < R4_NEBULA_VIS) return 'nebula';
  if (realm4StarfallDist(x, z) < R4_STARFALL_VIS) return 'starfall';
  if (realm4SkyreefDist(x, z) < R4_SKYREEF_VIS) return 'skyreef';
  if (realm4AuroraDist(x, z) < R4_AURORA_W + 8) return 'aurora';
  return null;
}

// 지형 색: 달빛에 젖은 라벤더 들판 + 바다별 포인트 색
export function realm4LandTint(x, z, h) {
  const n = fbm(x * 0.02 + 3.1, z * 0.022 + 5.7, 3);
  const n2 = fbm(x * 0.07 + 1.3, z * 0.07 + 2.1, 2);
  const dn = realm4NebulaDist(x, z);
  const ds = realm4StarfallDist(x, z);
  const dk = realm4SkyreefDist(x, z);
  const da = realm4AuroraDist(x, z);
  if (h < -0.05) {
    if (dn < R4_NEBULA_VIS) return [0.20, 0.14, 0.42];
    if (ds < R4_STARFALL_VIS) return [0.32, 0.16, 0.40];
    if (dk < R4_SKYREEF_VIS) return [0.14, 0.34, 0.48];
    if (da < R4_AURORA_W + 10) return [0.10, 0.36, 0.36];
    return [0.14, 0.16, 0.30];
  }
  // 기본: 달빛 라벤더·연보라 들판
  let base = [0.34 + n * 0.12, 0.32 + n * 0.14, 0.56 + n * 0.16];
  base = [base[0] + (n2 - 0.5) * 0.07, base[1] + (n2 - 0.5) * 0.07, base[2] + (n2 - 0.5) * 0.09];
  // 성운 호수 기슭 — 보랏빛 모래
  if (dn < R4_NEBULA_VIS + 34) {
    const k = 1 - smoothstep((dn - R4_NEBULA_VIS) / 34);
    base = [lerp(base[0], 0.56, k), lerp(base[1], 0.44, k), lerp(base[2], 0.78, k)];
  }
  // 별똥별 연못 기슭 — 장밋빛 보랏빛
  if (ds < R4_STARFALL_VIS + 30) {
    const k = 1 - smoothstep((ds - R4_STARFALL_VIS) / 30);
    base = [lerp(base[0], 0.70, k), lerp(base[1], 0.42, k), lerp(base[2], 0.76, k)];
  }
  // 천공 산호초 기슭 — 하늘빛 모래
  if (dk < R4_SKYREEF_VIS + 32) {
    const k = 1 - smoothstep((dk - R4_SKYREEF_VIS) / 32);
    base = [lerp(base[0], 0.52, k), lerp(base[1], 0.72, k), lerp(base[2], 0.86, k)];
  }
  // 오로라 강둑 — 청록빛
  if (da < R4_AURORA_W + 30) {
    const k = 1 - smoothstep((da - R4_AURORA_W) / 30);
    base = [lerp(base[0], 0.36, k), lerp(base[1], 0.74, k), lerp(base[2], 0.68, k)];
  }
  // 천공 마을 — 밝은 달빛 돌바닥
  const dp = realm4CampDist(x, z);
  if (dp < R4_CAMP_R) {
    const k = 1 - smoothstep(dp / R4_CAMP_R);
    base = [lerp(base[0], 0.62, k * 0.55), lerp(base[1], 0.60, k * 0.55), lerp(base[2], 0.80, k * 0.55)];
  }
  if (h > 13) {
    const k = Math.min(1, (h - 13) / 9) * 0.5;
    base = [lerp(base[0], 0.72, k), lerp(base[1], 0.70, k), lerp(base[2], 0.86, k)];
  }
  return base;
}

export const R4_WATER = {
  nebula: [0.42, 0.34, 0.88],
  aurora: [0.24, 0.88, 0.78],
  skyreef: [0.42, 0.82, 0.98],
  starfall: [0.72, 0.46, 0.92],
};

export function realm4PlaceNameAt(x, z) {
  const b = realm4BiomeAt(x, z);
  if (b) return BIOMES[b].name;
  if (realm4CampDist(x, z) < R4_CAMP_R) return REALM4.places.camp;
  if (realm4PortalDist(x, z) < 42) return '3세계 포탈';
  if (realm4NebulaDist(x, z) < R4_NEBULA_VIS + 34) return '성운 호숫가';
  if (realm4StarfallDist(x, z) < R4_STARFALL_VIS + 30) return '별똥별 연못가';
  if (realm4SkyreefDist(x, z) < R4_SKYREEF_VIS + 32) return '천공 산호초 기슭';
  if (realm4AuroraDist(x, z) < R4_AURORA_W + 40) return '오로라 강둑';
  return REALM4.places.land;
}

/* ────────────────────────────── 셰이더 ────────────────────────────── */
function cosmicWaterMaterial({ deep = [0.2, 0.12, 0.5], mid = [0.55, 0.42, 0.95], sheen = [1, 1, 1], sparkle = 1.0 } = {}) {
  const f3 = (a) => `vec3(${a[0].toFixed(3)}, ${a[1].toFixed(3)}, ${a[2].toFixed(3)})`;
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vWorld;
      void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }
    `,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv; varying vec3 vWorld;
      float h21(vec2 p){ p = fract(p*vec2(127.1, 311.7)); p += dot(p, p+34.12); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x), mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x), f.y); }
      void main(){
        vec2 p = vWorld.xz * 0.055;
        float t = uTime * 0.2;
        float n = noise(p + vec2(t, t*0.35)) * 0.6 + noise(p*2.4 - vec2(t*1.1, 0.0)) * 0.4;
        vec3 c = mix(${f3(deep)}, ${f3(mid)}, smoothstep(0.18, 0.85, n));
        c = mix(c, ${f3(sheen)}, pow(smoothstep(0.66, 1.0, n), 2.0) * 0.5);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float grazing = 1.0 - clamp(viewDir.y, 0.0, 1.0);
        c = mix(c, ${f3(sheen)}, pow(grazing, 3.0) * 0.3);
        // 별이 박힌 murmur — 가늘고 촘촘한 별알이 반짝이게 (가까이서도 블록처럼 보이지 않게)
        float tw = 0.55 + 0.45 * sin(uTime * 2.4 + h21(floor(vWorld.xz * 0.9)) * 40.0);
        float st = pow(h21(floor(vWorld.xz * 5.5 + vec2(uTime * 0.25, 0.0))), 26.0);
        c += ${f3(sheen)} * st * ${(1.9 * sparkle).toFixed(2)} * tw;
        // 잔물결 하이라이트
        float wv = sin(vWorld.x * 1.3 + uTime * 0.8 + sin(vWorld.z * 0.7) * 1.4) * 0.5 + 0.5;
        c += ${f3(sheen)} * pow(wv, 8.0) * 0.16 * ${sparkle.toFixed(2)};
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false,
    side: THREE.DoubleSide,
  });
}

function auroraRiverMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float h21(vec2 p){ p = fract(p*vec2(191.7, 271.3)); p += dot(p, p+17.7); return fract(p.x*p.y); }
      void main(){
        float flow = vUv.x * 20.0 - uTime * 1.5;
        float band = sin(flow + sin(vUv.y * 6.0) * 1.2) * 0.5 + 0.5;
        vec3 green = vec3(0.20, 0.90, 0.62);
        vec3 cyan = vec3(0.25, 0.78, 0.96);
        vec3 violet = vec3(0.62, 0.42, 0.98);
        vec3 c = mix(green, cyan, smoothstep(0.2, 0.7, band));
        c = mix(c, violet, smoothstep(0.62, 0.95, vUv.y + 0.15 * sin(flow * 0.5)) * 0.65);
        float shine = pow(band, 5.0);
        c += vec3(0.9, 1.0, 0.95) * shine * 0.5;
        float stars = pow(h21(floor(vec2(vUv.x * 360.0, vUv.y * 10.0))), 12.0);
        c += vec3(0.9, 1.0, 0.95) * stars * 1.6 * (0.6 + 0.4 * sin(uTime * 2.0 + vUv.x * 30.0));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false,
    side: THREE.DoubleSide,
  });
}

function auroraCurtainMaterial(hueA = [0.2, 0.95, 0.65], hueB = [0.62, 0.42, 0.98]) {
  const f3 = (a) => `vec3(${a[0].toFixed(3)}, ${a[1].toFixed(3)}, ${a[2].toFixed(3)})`;
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      void main(){
        float w = sin(vUv.x * 12.0 + uTime * 0.5) * 0.5 + 0.5;
        float curtain = sin(vUv.x * 46.0 + sin(uTime * 0.7 + vUv.y * 4.0) * 2.0) * 0.5 + 0.5;
        float fade = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        vec3 c = mix(${f3(hueA)}, ${f3(hueB)}, w);
        float a = fade * (0.22 + 0.30 * curtain);
        gl_FragColor = vec4(c, a);
      }
    `,
  });
}

function buildRiverRibbon(pts, width, y) {
  const positions = [], uvs = [], indices = [];
  const N = pts.length;
  let along = 0;
  for (let i = 0; i < N; i++) {
    const [x, z] = pts[i];
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(N - 1, i + 1)];
    let dx = next[0] - prev[0], dz = next[1] - prev[1];
    const L = Math.hypot(dx, dz) || 1;
    dx /= L; dz /= L;
    const nx = -dz, nz = dx;
    if (i > 0) along += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    for (const s of [-1, 1]) {
      positions.push(x + nx * width * s, y, z + nz * width * s);
      uvs.push(along / 24, s < 0 ? 0 : 1);
    }
    if (i < N - 1) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/* ────────────────────────────── 소품 헬퍼 ────────────────────────────── */
function buildStarHouse({ wall = '#e8e2ff', roof = '#7a5ad8', door = '#3a2a6a' } = {}) {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roof, roughness: 0.6, emissive: new THREE.Color(roof), emissiveIntensity: 0.16 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.0, 5.6), wallMat);
  body.position.y = 2.0; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const roofM = new THREE.Mesh(new THREE.ConeGeometry(5.4, 3.4, 4), roofMat);
  roofM.position.y = 5.6; roofM.rotation.y = Math.PI / 4; roofM.castShadow = true; g.add(roofM);
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffe88a, emissive: 0xffd45e, emissiveIntensity: 1.1, roughness: 0.3 }));
  finial.position.y = 7.6; g.add(finial);
  const doorM = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.18), new THREE.MeshStandardMaterial({ color: door, roughness: 0.7 }));
  doorM.position.set(0, 1.1, 2.85); g.add(doorM);
  for (const sx of [-1.9, 1.9]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.14), new THREE.MeshStandardMaterial({ color: 0xfff0a0, emissive: 0xffd070, emissiveIntensity: 0.85 }));
    win.position.set(sx, 2.5, 2.85); g.add(win);
  }
  return g;
}

function buildCrystalTree({ leaf = '#9fd8ff', glow = 0.5, scale = 1 } = {}) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.4, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x5a4a84, roughness: 0.85 }));
  trunk.position.y = 1.6; trunk.castShadow = true; g.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: leaf, emissive: new THREE.Color(leaf), emissiveIntensity: glow, roughness: 0.35, flatShading: true });
  for (const [x, y, z, r] of [[0, 4.6, 0, 1.9], [-1.0, 3.7, 0.4, 1.2], [1.0, 3.8, -0.3, 1.2]]) {
    const blob = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), leafMat);
    blob.position.set(x, y, z); blob.castShadow = true; g.add(blob);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildStarLamp() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 3.4, 6), new THREE.MeshStandardMaterial({ color: 0x4a3a7a, roughness: 0.6 }));
  pole.position.y = 1.7; g.add(pole);
  const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffd45e, emissiveIntensity: 1.6 }));
  glow.position.y = 3.7; g.add(glow);
  return g;
}

/* ────────────────────────────── 3세계 건설 ────────────────────────────── */
export function buildRealm4({ shadows = true, isTouchLike = false } = {}) {
  const group = new THREE.Group();
  group.name = 'realm4';
  const updates = [];

  /* 지형 */
  const SEG = isTouchLike ? 176 : 200;
  const size = R4_HALF * 2;
  const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = realm4HeightAt(x, z);
    pos.setY(i, h);
    const hx = realm4HeightAt(x + 3, z), hz = realm4HeightAt(x, z + 3);
    const slope = Math.min(1, Math.hypot(h - hx, h - hz) / 4.0);
    let [r, g, b] = realm4LandTint(x, z, h);
    if (slope > 0.45) {
      const t = Math.min(1, (slope - 0.45) * 2.2) * 0.45;
      r = lerp(r, 0.28, t); g = lerp(g, 0.26, t); b = lerp(b, 0.42, t);
    }
    const m = 0.88 + fbm(x * 0.055 + 5, z * 0.055 + 2, 3) * 0.26;
    colors[i * 3] = srgbToLinear(clamp01(r * m));
    colors[i * 3 + 1] = srgbToLinear(clamp01(g * m));
    colors[i * 3 + 2] = srgbToLinear(clamp01(b * m));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, map: groundDetail(), roughness: 0.9, metalness: 0.04, envMapIntensity: 0.28,
  }));
  terrain.receiveShadow = shadows;
  group.add(terrain);

  /* 성운 호수 */
  const nebulaMat = cosmicWaterMaterial({ deep: [0.16, 0.10, 0.42], mid: [0.46, 0.36, 0.92], sheen: [0.92, 0.86, 1.0], sparkle: 1.2 });
  const nebulaGeo = new THREE.CircleGeometry(R4_NEBULA_VIS, 72);
  nebulaGeo.rotateX(-Math.PI / 2);
  const nebula = new THREE.Mesh(nebulaGeo, nebulaMat);
  nebula.position.set(R4_NEBULA.x, 0.015, R4_NEBULA.z);
  group.add(nebula);
  updates.push((t) => { nebulaMat.uniforms.uTime.value = t; });

  /* 별똥별 연못 */
  const starMat = cosmicWaterMaterial({ deep: [0.34, 0.12, 0.44], mid: [0.78, 0.46, 0.92], sheen: [1.0, 0.92, 0.96], sparkle: 1.5 });
  const starGeo = new THREE.CircleGeometry(R4_STARFALL_VIS, 64);
  starGeo.rotateX(-Math.PI / 2);
  const starWater = new THREE.Mesh(starGeo, starMat);
  starWater.position.set(R4_STARFALL.x, 0.015, R4_STARFALL.z);
  group.add(starWater);
  updates.push((t) => { starMat.uniforms.uTime.value = t; });

  /* 천공 산호초 (하늘빛 바다) */
  const reefMat = cosmicWaterMaterial({ deep: [0.08, 0.40, 0.62], mid: [0.46, 0.82, 0.98], sheen: [0.95, 1.0, 1.0], sparkle: 1.3 });
  const reefGeo = new THREE.CircleGeometry(R4_SKYREEF_VIS, 72);
  reefGeo.rotateX(-Math.PI / 2);
  const reefWater = new THREE.Mesh(reefGeo, reefMat);
  reefWater.position.set(R4_SKYREEF.x, 0.015, R4_SKYREEF.z);
  group.add(reefWater);
  updates.push((t) => { reefMat.uniforms.uTime.value = t; });

  /* 오로라 강 */
  const riverMat = auroraRiverMaterial();
  const river = new THREE.Mesh(buildRiverRibbon(R4_AURORA, R4_AURORA_W + 3, 0.012), riverMat);
  group.add(river);
  updates.push((t) => { riverMat.uniforms.uTime.value = t; });

  /* 하늘의 오로라 커튼 */
  const curtains = [];
  for (const [x, y, z, ry, w, h, a, b] of [
    [-60, 58, -60, 0.35, 260, 46, [0.2, 0.95, 0.65], [0.4, 0.55, 0.98]],
    [30, 70, 10, -0.55, 300, 54, [0.3, 0.85, 0.95], [0.72, 0.42, 0.98]],
    [150, 62, 120, 0.9, 240, 42, [0.2, 0.9, 0.7], [0.9, 0.45, 0.9]],
  ]) {
    const mat = auroraCurtainMaterial(a, b);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.rotation.z = 0.25;
    group.add(m);
    curtains.push({ mat });
    updates.push((t) => { mat.uniforms.uTime.value = t; });
  }

  /* 조명 */
  const amb = new THREE.AmbientLight(0xb8a8e8, 1.15);
  group.add(amb);
  const nebulaLight = new THREE.PointLight(0x8a6cff, 2.8, 170, 1.5);
  nebulaLight.position.set(R4_NEBULA.x, 5, R4_NEBULA.z);
  group.add(nebulaLight);
  const starLight = new THREE.PointLight(0xff8ae0, 2.2, 130, 1.6);
  starLight.position.set(R4_STARFALL.x, 5, R4_STARFALL.z);
  group.add(starLight);
  const reefLight = new THREE.PointLight(0x6fd8ff, 2.0, 140, 1.6);
  reefLight.position.set(R4_SKYREEF.x, 5, R4_SKYREEF.z);
  group.add(reefLight);
  const auroraLight = new THREE.PointLight(0x5affd0, 1.6, 110, 1.7);
  auroraLight.position.set(84, 5, 60);
  group.add(auroraLight);
  const campLight = new THREE.PointLight(0xffe0a0, 2.2, 80, 1.6);
  campLight.position.set(REALM4.camp.x, 7, REALM4.camp.z);
  group.add(campLight);
  updates.push((t) => {
    nebulaLight.intensity = 2.5 + Math.sin(t * 1.3) * 0.45;
    starLight.intensity = 2.0 + Math.sin(t * 1.7 + 1.1) * 0.35;
    reefLight.intensity = 1.9 + Math.sin(t * 1.1 + 2.2) * 0.3;
    auroraLight.intensity = 1.5 + Math.sin(t * 1.5 + 0.4) * 0.3;
    campLight.intensity = 2.0 + Math.sin(t * 2.1) * 0.25;
  });

  /* 테두리 절벽 바위 (어두운 별자리 바위) */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a2650, roughness: 0.86, metalness: 0.2, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockCount = 80;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.11;
    const rad = R4_EDGE + 2 + (i % 4) * 9 + Math.sin(i * 2.3) * 5;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const s = 3.2 + ((i * 7) % 9) * 0.85;
    pv.set(x, realm4HeightAt(x, z) + s * 0.35, z);
    q.setFromEuler(new THREE.Euler((i % 5) * 0.08, a, (i % 7) * 0.05));
    sc.set(s, s * (0.8 + (i % 3) * 0.4), s);
    m4.compose(pv, q, sc);
    rocks.setMatrixAt(i, m4);
  }
  rocks.castShadow = shadows;
  group.add(rocks);

  /* 장식 그룹 (정적 병합) */
  const decor = new THREE.Group();
  decor.name = 'realm4Decor';
  const rng = seeded(20261220);
  const nearPOI = (x, z, r = 12) => REALM4_POIS.some((p) => Math.hypot(x - p.x, z - p.z) < r)
    || Math.hypot(x - REALM4.camp.x, z - REALM4.camp.z) < 36
    || Math.hypot(x - REALM4.returnPortal.x, z - REALM4.returnPortal.z) < 36;

  // 별빛 나무 — 마을 둘레와 들판에
  for (let i = 0; i < 60; i++) {
    const a = rng() * Math.PI * 2, rad = 30 + Math.sqrt(rng()) * (R4_EDGE - 80);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const h = realm4HeightAt(x, z);
    if (h < 0.45 || realm4BiomeAt(x, z)) continue;
    if (nearPOI(x, z, 12)) continue;
    if (realm4AuroraDist(x, z) < R4_AURORA_W + 22) continue;
    const tree = buildCrystalTree({ leaf: i % 3 === 0 ? '#ffb8e8' : i % 3 === 1 ? '#9fd8ff' : '#c8b0ff', glow: 0.45, scale: 1.1 + rng() * 0.7 });
    tree.position.set(x, h - 0.05, z);
    tree.rotation.y = rng() * 6.28;
    decor.add(tree);
  }
  // 마을 둘레 별빛 나무 고리
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3, rad = 34 + (i % 3) * 4;
    const x = REALM4.camp.x + Math.cos(a) * rad, z = REALM4.camp.z + Math.sin(a) * rad;
    if (Math.abs(x) < 10 && z > 20) continue;           // 남쪽 포탈 대로 비움
    if (Math.abs(x) < 12 && z < 4) continue;            // 북쪽 판매대 자리
    if (REALM4_SHOPS.some((s) => Math.hypot(x - s.x, z - s.z) < 9)) continue;
    if (nearPOI(x, z, 8)) continue;
    const tree = buildCrystalTree({ leaf: i % 2 ? '#9fd8ff' : '#ffb8e8', glow: 0.5, scale: 1.05 + (i % 3) * 0.15 });
    tree.position.set(x, realm4HeightAt(x, z), z);
    tree.rotation.y = i * 1.3;
    decor.add(tree);
  }
  // 수정 첨탑 군집 — 네 물가 둘레에
  const spireCols = [0x7fe8ff, 0xb890ff, 0xff9ae0, 0x8fffe0, 0xffe88a];
  for (let c = 0; c < 48; c++) {
    const which = c % 4;
    let cx, cz, cr;
    if (which === 0) { cx = R4_NEBULA.x; cz = R4_NEBULA.z; cr = R4_NEBULA_VIS + 10; }
    else if (which === 1) { cx = R4_STARFALL.x; cz = R4_STARFALL.z; cr = R4_STARFALL_VIS + 9; }
    else if (which === 2) { cx = R4_SKYREEF.x; cz = R4_SKYREEF.z; cr = R4_SKYREEF_VIS + 10; }
    else { const pt = R4_AURORA[(c * 3) % R4_AURORA.length]; cx = pt[0]; cz = pt[1]; cr = R4_AURORA_W + 16; }
    const a = rng() * Math.PI * 2, rad = cr + rng() * 18;
    const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
    const h = realm4HeightAt(x, z);
    if (h < 0.3 || realm4BiomeAt(x, z)) continue;
    if (Math.hypot(x - REALM4.camp.x, z - REALM4.camp.z) < R4_CAMP_R + 4) continue;
    if (Math.hypot(x - REALM4.returnPortal.x, z - REALM4.returnPortal.z) < R4_PLAZA_R + 4) continue;
    if (nearPOI(x, z, 13)) continue;
    const col = spireCols[c % spireCols.length];
    const hgt = 3.0 + rng() * 4.5;
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, roughness: 0.18, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.92 });
    for (let k = 0; k < 3; k++) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.5 + rng() * 0.4, hgt * (0.6 + rng() * 0.5), 5), mat);
      const ox = (rng() - 0.5) * 3.2, oz = (rng() - 0.5) * 3.2;
      spire.position.set(x + ox, realm4HeightAt(x + ox, z + oz) + hgt * 0.4, z + oz);
      spire.rotation.z = (rng() - 0.5) * 0.3;
      spire.castShadow = shadows;
      decor.add(spire);
    }
  }
  // 천공 산호초 — 물가 둘레 형형색색 산호 (작은 가지)
  const coralCols = [0xff9ad8, 0x7fe8ff, 0xffe88a, 0xb890ff, 0x8fffe0];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.2;
    const rad = R4_SKYREEF_VIS + 4 + (i % 4) * 3;
    const x = R4_SKYREEF.x + Math.cos(a) * rad, z = R4_SKYREEF.z + Math.sin(a) * rad;
    if (nearPOI(x, z, 11)) continue;
    const col = coralCols[i % coralCols.length];
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.6, flatShading: true });
    for (let k = 0; k < 3; k++) {
      const hgt = 1.4 + rng() * 1.8;
      const branch = new THREE.Mesh(new THREE.ConeGeometry(0.35, hgt, 5), mat);
      const ox = (rng() - 0.5) * 2.0, oz = (rng() - 0.5) * 2.0;
      branch.position.set(x + ox, realm4HeightAt(x + ox, z + oz) + hgt * 0.45, z + oz);
      branch.rotation.z = (rng() - 0.5) * 0.45;
      branch.castShadow = shadows;
      decor.add(branch);
    }
  }
  mergeStatic(decor);
  group.add(decor);

  /* 떠 있는 섬 조각 (하늘을 천천히 떠도는 바위) */
  const floaters = [];
  const floatMat = new THREE.MeshStandardMaterial({ color: 0x4a4480, roughness: 0.85, flatShading: true });
  const floatCrystalMat = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x7fd8ff, emissiveIntensity: 0.9, roughness: 0.25, flatShading: true });
  for (const [fx, fy, fz, fs] of [[-60, 26, 60, 4.2], [70, 32, -40, 5.4], [130, 24, 60, 3.6], [-40, 30, -120, 4.6], [40, 36, 190, 4.0], [-150, 28, -60, 4.8]]) {
    const isle = new THREE.Group();
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), floatMat);
    base.scale.set(fs, fs * 0.5, fs); base.castShadow = shadows; isle.add(base);
    const cr = new THREE.Mesh(new THREE.ConeGeometry(fs * 0.28, fs * 0.7, 5), floatCrystalMat);
    cr.position.y = fs * 0.55; isle.add(cr);
    const small = new THREE.Mesh(new THREE.ConeGeometry(fs * 0.18, fs * 0.45, 5), floatCrystalMat);
    small.position.set(fs * 0.35, fs * 0.4, fs * 0.1); isle.add(small);
    isle.position.set(fx, fy, fz);
    group.add(isle);
    floaters.push({ isle, baseY: fy, phase: fx * 0.13 + fz * 0.07 });
  }
  updates.push((t) => {
    for (const f of floaters) {
      f.isle.position.y = f.baseY + Math.sin(t * 0.5 + f.phase) * 1.4;
      f.isle.rotation.y = t * 0.05 + f.phase;
    }
  });

  /* 별가루·반딧불 파티클 */
  const dustTex = glowTexture ? glowTexture('#c8b8ff') : null;
  const dustCount = 200;
  const dPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * (R4_EDGE - 20);
    dPos[i * 3] = Math.cos(a) * rad;
    dPos[i * 3 + 1] = 1 + Math.random() * 24;
    dPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xc8b8ff, size: 0.8, map: dustTex || null, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  dust.frustumCulled = false;
  group.add(dust);
  updates.push((t, dt) => {
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < dustCount; i++) {
      arr[i * 3 + 1] += dt * (0.25 + (i % 5) * 0.06);
      arr[i * 3] += Math.sin(t * 0.4 + i) * dt * 0.35;
      if (arr[i * 3 + 1] > 27) {
        const a = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * (R4_EDGE - 20);
        arr[i * 3] = Math.cos(a) * rad; arr[i * 3 + 1] = 0.5; arr[i * 3 + 2] = Math.sin(a) * rad;
      }
    }
    dustGeo.attributes.position.needsUpdate = true;
  });

  /* 별똥별 연못 위로 떨어지는 별똥별 */
  const meteorTex = glowTexture ? glowTexture('#ffe88a') : null;
  const meteorCount = 46;
  const mPos = new Float32Array(meteorCount * 3);
  const mSpd = new Float32Array(meteorCount);
  for (let i = 0; i < meteorCount; i++) {
    const a = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * (R4_STARFALL.r + 20);
    mPos[i * 3] = R4_STARFALL.x + Math.cos(a) * rad;
    mPos[i * 3 + 1] = 4 + Math.random() * 26;
    mPos[i * 3 + 2] = R4_STARFALL.z + Math.sin(a) * rad;
    mSpd[i] = 2.0 + Math.random() * 2.5;
  }
  const meteorGeo = new THREE.BufferGeometry();
  meteorGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const meteors = new THREE.Points(meteorGeo, new THREE.PointsMaterial({
    color: 0xffe88a, size: 1.1, map: meteorTex || null, transparent: true, opacity: 0.9,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  meteors.frustumCulled = false;
  group.add(meteors);
  updates.push((t, dt) => {
    const arr = meteorGeo.attributes.position.array;
    for (let i = 0; i < meteorCount; i++) {
      arr[i * 3 + 1] -= mSpd[i] * dt;
      arr[i * 3] -= dt * 1.2;
      if (arr[i * 3 + 1] < 0.8) {
        const a = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * (R4_STARFALL.r + 20);
        arr[i * 3] = R4_STARFALL.x + Math.cos(a) * rad + 6;
        arr[i * 3 + 1] = 26 + Math.random() * 4;
        arr[i * 3 + 2] = R4_STARFALL.z + Math.sin(a) * rad;
      }
    }
    meteorGeo.attributes.position.needsUpdate = true;
  });

  /* ── 천공 마을 (집·등불·주민·상점) ── */
  const CX = REALM4.camp.x, CZ = REALM4.camp.z;
  const colliders = [
    { x: REALM4.returnPortal.x, z: REALM4.returnPortal.z, r: 4.9 },
  ];
  const houseDefs = [
    { x: CX - 24, z: CZ - 14, roof: '#7a5ad8', wall: '#ece6ff' },
    { x: CX + 24, z: CZ - 16, roof: '#5a8ad8', wall: '#e8f0ff' },
    { x: CX - 36, z: CZ + 14, roof: '#d86a9a', wall: '#fff0f6' },
    { x: CX + 36, z: CZ + 12, roof: '#4ab8a8', wall: '#e8fff8' },
    { x: CX - 10, z: CZ - 34, roof: '#c88a3a', wall: '#fff6e0' },
    { x: CX + 12, z: CZ - 34, roof: '#8a6ad8', wall: '#f0eaff' },
  ];
  for (const h of houseDefs) {
    const house = buildStarHouse(h);
    house.position.set(h.x, realm4HeightAt(h.x, h.z) + 0.02, h.z);
    house.rotation.y = Math.atan2(CX - h.x, CZ - h.z);
    group.add(house);
    colliders.push({ x: h.x, z: h.z, r: 4.4 });
  }
  // 별빛 등불
  for (const [lx, lz] of [[CX - 12, CZ + 18], [CX + 12, CZ + 18], [CX - 12, CZ - 6], [CX + 12, CZ - 6], [CX - 8, CZ + 44], [CX + 8, CZ + 44]]) {
    const lamp = buildStarLamp();
    lamp.position.set(lx, realm4HeightAt(lx, lz) + 0.02, lz);
    group.add(lamp);
  }
  // 상점 천막·간판
  const stallMat = new THREE.MeshStandardMaterial({ color: 0x5a4a94, roughness: 0.8 });
  const STALL_COLORS = { r4market: 0x7a5ad8, r4bait: 0x4a9ab8, r4rodshop: 0xc86a9a };
  for (const s of REALM4_SHOPS) {
    const st = new THREE.Group();
    const table = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.05, 1.8), stallMat); table.position.y = 0.52; table.castShadow = true; st.add(table);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 2.4), new THREE.MeshStandardMaterial({ color: STALL_COLORS[s.id] || 0x6a5ab8, roughness: 0.65, emissive: new THREE.Color(STALL_COLORS[s.id] || 0x6a5ab8), emissiveIntensity: 0.2 })); roof.position.y = 2.9; st.add(roof);
    for (const sx of [-2.0, 2.0]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.9, 6), stallMat); post.position.set(sx, 1.45, 0); st.add(post); }
    st.position.set(s.x, realm4HeightAt(s.x, s.z) + 0.02, s.z);
    st.rotation.y = s.rot || 0;
    group.add(st);
    const front = s.rot || 0;
    const sx2 = s.x + Math.sin(front) * 3.4, sz2 = s.z + Math.cos(front) * 3.4;
    const sign = buildSignpost(s.name, '천공 마을', s.icon);
    sign.position.set(sx2, realm4HeightAt(sx2, sz2) + 0.2, sz2);
    sign.rotation.y = front;
    group.add(sign);
    colliders.push({ x: s.x, z: s.z, r: 2.6 });
  }
  // 주민
  const npcs = [];
  for (const [ox, oz, shirt, hat] of [[-8, 6, '#7a8ae0', '#ffe08a'], [9, 4, '#5ab8c8', null], [6, 18, '#c88ae0', '#d8c8ff'], [-9, 20, '#e0a0c0', null]]) {
    const av = buildAvatar({ shirt, pants: '#3a3a5a', hat });
    const x = CX + ox, z = CZ + oz, gy = realm4HeightAt(x, z) + 0.02;
    av.position.set(x, gy, z);
    av.rotation.y = Math.atan2(CX - x, CZ - z);
    group.add(av);
    npcs.push({ av, baseY: gy, phase: npcs.length * 1.5 });
  }
  updates.push((t) => { for (const n of npcs) n.av.position.y = n.baseY + Math.sin(t * 1.3 + n.phase) * 0.05; });

  /* 안내 간판 — 마을 입구와 바다마다 */
  for (const p of REALM4_POIS) {
    if (p.id === 'r4portal' || p.id === 'r4camp') continue;
    const sign = buildSignpost(p.name, '낚시터', p.icon);
    sign.position.set(p.x + 4.2, realm4HeightAt(p.x + 4.2, p.z + 2.2) + 0.02, p.z + 2.2);
    sign.rotation.y = p.yaw + 0.5;
    group.add(sign);
  }

  /* 성운 탐사차 — 천공 마을에 세워 둔 탈것 (main.js 가 Vehicle 로 조종) */
  const car = buildCar('pickup');
  car.name = 'realm4Car';
  const carX = REALM4.car.x, carZ = REALM4.car.z;
  car.position.set(carX, realm4HeightAt(carX, carZ), carZ);
  car.rotation.y = REALM4.car.yaw;
  group.add(car);

  /* 귀환 포탈 (3세계 → 2세계) */
  const portal = buildPortalGate({ mode: 'realm2', active: true });
  portal.position.set(REALM4.returnPortal.x, realm4HeightAt(REALM4.returnPortal.x, REALM4.returnPortal.z) + 0.02, REALM4.returnPortal.z);
  portal.rotation.y = REALM4.returnPortal.yaw;
  group.add(portal);
  if (portal.userData.update) updates.push(portal.userData.update);
  const portalSign = buildSignpost('2세계 귀환 포탈', '이계의 들판으로 돌아간다', '🌀');
  portalSign.position.set(REALM4.returnPortal.x + 5.4, realm4HeightAt(REALM4.returnPortal.x + 5.4, REALM4.returnPortal.z - 2) + 0.02, REALM4.returnPortal.z - 2);
  portalSign.rotation.y = 0.5;
  group.add(portalSign);

  group.visible = false;
  const api = {
    group, terrain, nebula, starWater, reefWater, river, portal, car, colliders, rocks, npcs, curtains, floaters,
    portals: [portal],
    setVisible(on) { group.visible = !!on; },
    update(t, dt) { for (const fn of updates) fn(t, dt); },
  };
  return api;
}

/* ────────────────────────────── 3세계 미니맵 ────────────────────────────── */
export function buildRealm4Minimap(size = 220) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const span = R4_HALF * 2;
  const scale = span / size;
  const toWorld = (px, py) => [-R4_HALF + (px + 0.5) * scale, -R4_HALF + (py + 0.5) * scale];
  const heights = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const [x, z] = toWorld(px, py);
      heights[py * size + px] = realm4HeightAt(x, z);
    }
  }
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const [x, z] = toWorld(px, py);
      const h = heights[py * size + px];
      let c;
      if (h < 0) {
        const b = realm4BiomeAt(x, z);
        if (b === 'nebula') c = [128, 110, 230];
        else if (b === 'starfall') c = [190, 140, 240];
        else if (b === 'skyreef') c = [110, 200, 245];
        else if (b === 'aurora') c = [80, 220, 200];
        else c = [60, 70, 120];
      } else {
        const t = realm4LandTint(x, z, h);
        const hx = heights[py * size + Math.min(size - 1, px + 1)] - heights[py * size + Math.max(0, px - 1)];
        const hz = heights[Math.min(size - 1, py + 1) * size + px] - heights[Math.max(0, py - 1) * size + px];
        const shade = 1 + (-hx * 0.06 - hz * 0.06) * 1.3;
        c = [255 * t[0] * shade + 6, 255 * t[1] * shade + 6, 255 * t[2] * shade + 12];
      }
      const i = (py * size + px) * 4;
      img.data[i] = Math.max(0, Math.min(255, c[0]));
      img.data[i + 1] = Math.max(0, Math.min(255, c[1]));
      img.data[i + 2] = Math.max(0, Math.min(255, c[2]));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const toPx = (x, z) => [((x + R4_HALF) / span) * size, ((z + R4_HALF) / span) * size];
  const ring = (cx, cz, r, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const [px, py] = toPx(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  };
  ring(R4_NEBULA.x, R4_NEBULA.z, R4_NEBULA_VIS, 'rgba(160,140,255,0.85)');
  ring(R4_STARFALL.x, R4_STARFALL.z, R4_STARFALL_VIS, 'rgba(230,170,255,0.85)');
  ring(R4_SKYREEF.x, R4_SKYREEF.z, R4_SKYREEF_VIS, 'rgba(130,220,255,0.85)');
  ctx.strokeStyle = 'rgba(120,240,220,0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  R4_AURORA.forEach(([x, z], i) => { const [px, py] = toPx(x, z); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
  ctx.stroke();
  // 마을·포탈 표시
  ctx.fillStyle = 'rgba(255,230,150,0.9)';
  const [cx, cy] = toPx(REALM4.camp.x, REALM4.camp.z);
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
  const [qx, qy] = toPx(REALM4.returnPortal.x, REALM4.returnPortal.z);
  ctx.fillStyle = 'rgba(200,164,255,0.95)';
  ctx.beginPath(); ctx.arc(qx, qy, 3.0, 0, Math.PI * 2); ctx.fill();
  return cv;
}
