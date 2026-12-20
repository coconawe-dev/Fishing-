// 🌋 2세계 — 용암 · 핏물호수 · 전설의강이 있는 이계의 바다
// 지형 함수(realm2HeightAt / realm2BiomeAt)는 THREE 없이도 동작한다 (테스트용).
import * as THREE from '../vendor/three.module.js';
import { REALM2, BIOMES } from './config.js';
import { buildPortalGate, buildAvatar, buildSignpost, buildAquariumTank } from './props.js';
import { glowTexture, groundDetail } from './textures.js';

export const R2_HALF = 380;
export const R2_EDGE = 330;            // 이 밖은 심연으로 떨어진다
export const R2_PLAZA_H = 2.6;
export const R2_VILLAGE_H = 3.0;

// 세 물길의 자리
export const R2_LAVA = { x: -140, z: 24, r: 92 };
export const R2_BLOOD = { x: 158, z: 74, r: 102 };
// 새로 추가된 세 지형 (초록 대지와 어울리는 벚꽃 연못 · 수정 호수 · 고대 폭포 계곡)
export const R2_CHERRY = { x: 185, z: -115, r: 26 };
export const R2_CRYSTAL = { x: -135, z: -170, r: 30 };
export const R2_WATERFALL = { x: 70, z: 225, r: 24 };
// 물결 메시가 실제로 덮는 반지름 — 파인 둑 가장자리까지 물이 자연스럽게 닿는다
export const R2_LAVA_VIS = R2_LAVA.r + 12;
export const R2_BLOOD_VIS = R2_BLOOD.r + 12;
export const R2_CHERRY_VIS = R2_CHERRY.r + 10;
export const R2_CRYSTAL_VIS = R2_CRYSTAL.r + 10;
export const R2_WATERFALL_VIS = R2_WATERFALL.r + 10;
export const R2_RIVER = [
  [-56, 268], [-30, 206], [4, 150], [34, 92], [40, 24],
  [22, -52], [-8, -128], [-30, -200], [-44, -276],
];
const RIVER_W = 22;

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
function fbm(x, z, oct = 4) {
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
    const px = x1 + dx * t, pz = z1 + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) best = d;
  }
  return best;
}
export function realm2RiverDist(x, z) { return distToPolyline(x, z, R2_RIVER); }
export function realm2LavaDist(x, z) { return Math.hypot(x - R2_LAVA.x, z - R2_LAVA.z); }
export function realm2BloodDist(x, z) { return Math.hypot(x - R2_BLOOD.x, z - R2_BLOOD.z); }
export function realm2CherryDist(x, z) { return Math.hypot(x - R2_CHERRY.x, z - R2_CHERRY.z); }
export function realm2CrystalDist(x, z) { return Math.hypot(x - R2_CRYSTAL.x, z - R2_CRYSTAL.z); }
export function realm2WaterfallDist(x, z) { return Math.hypot(x - R2_WATERFALL.x, z - R2_WATERFALL.z); }

/* ────────────────────────────── 지형 ────────────────────────────── */
export function realm2HeightAt(x, z) {
  const r = Math.hypot(x, z);
  // 바닥: 검은 현무암 대지
  const n1 = fbm(x * 0.0075 + 3.4, z * 0.0078 + 8.2, 4);
  const n2 = fbm(x * 0.028 + 1.7, z * 0.03 + 4.9, 3);
  let h = 2.0 + n1 * 6.2 + (n2 - 0.5) * 2.6;
  // 가장자리는 심연으로
  const edge = smoothstep((r - (R2_EDGE - 58)) / 58);
  h = lerp(h, -26, edge);

  // 용암 웅덩이 — 바닥까지 파고 둑은 물 가장자리에서 바로 솟게
  const dl = realm2LavaDist(x, z);
  if (dl < R2_LAVA.r + 36) {
    // 완만하게 꺼지는 사면 — 둑을 높이지 않아 멀리서도 용암이 보인다
    const k = smoothstep(((R2_LAVA.r + 32) - dl) / 36);
    const floor = -3.4 - 1.6 * smoothstep(dl / R2_LAVA.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 핏물호수
  const db = realm2BloodDist(x, z);
  if (db < R2_BLOOD.r + 34) {
    const k = smoothstep(((R2_BLOOD.r + 30) - db) / 34);
    const floor = -2.5 - 1.2 * smoothstep(db / R2_BLOOD.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 전설의강
  const dr = realm2RiverDist(x, z);
  if (dr < RIVER_W + 26) {
    const k = smoothstep(((RIVER_W + 22) - dr) / 26);
    const bed = -1.5 - 0.7 * (1 - Math.min(1, dr / RIVER_W));
    h = lerp(h, Math.min(h, bed), k);
  }
  // 벚꽃 연못 · 수정 호수 · 고대 폭포 계곡
  const dch = realm2CherryDist(x, z);
  if (dch < R2_CHERRY.r + 22) {
    const k = smoothstep(((R2_CHERRY.r + 22) - dch) / 26);
    const floor = -2.0 - 0.8 * smoothstep(dch / R2_CHERRY.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  const dcr = realm2CrystalDist(x, z);
  if (dcr < R2_CRYSTAL.r + 22) {
    const k = smoothstep(((R2_CRYSTAL.r + 22) - dcr) / 26);
    const floor = -2.4 - 1.0 * smoothstep(dcr / R2_CRYSTAL.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  const dwf = realm2WaterfallDist(x, z);
  if (dwf < R2_WATERFALL.r + 22) {
    const k = smoothstep(((R2_WATERFALL.r + 22) - dwf) / 26);
    const floor = -2.2 - 0.8 * smoothstep(dwf / R2_WATERFALL.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 포탈 광장은 평평하게
  const dp = Math.hypot(x - REALM2.returnPortal.x, z - REALM2.returnPortal.z);
  if (dp < 40) h = lerp(h, R2_PLAZA_H, 1 - smoothstep(dp / 40));
  // 화목한 마을 터 — 평평하고 걷기 좋게
  const dv = Math.hypot(x - REALM2.village.x, z - REALM2.village.z);
  if (dv < 36) h = lerp(h, R2_VILLAGE_H, 1 - smoothstep(dv / 36));
  // 3세계 포탈 터 — 평평한 광장
  const d4 = Math.hypot(x - REALM2.realm4Portal.x, z - REALM2.realm4Portal.z);
  if (d4 < 34) h = lerp(h, R2_PLAZA_H, 1 - smoothstep((d4 - 16) / (34 - 16)));
  return h;
}

export function realm2BiomeAt(x, z) {
  const h = realm2HeightAt(x, z);
  if (h >= -0.05) return null;
  if (realm2LavaDist(x, z) < R2_LAVA_VIS) return 'magma';
  if (realm2BloodDist(x, z) < R2_BLOOD_VIS) return 'blood';
  if (realm2CherryDist(x, z) < R2_CHERRY_VIS) return 'cherry';
  if (realm2CrystalDist(x, z) < R2_CRYSTAL_VIS) return 'crystal';
  if (realm2WaterfallDist(x, z) < R2_WATERFALL_VIS) return 'waterfall';
  if (realm2RiverDist(x, z) < RIVER_W + 8) return 'legendriver';
  // 가장자리 심연 — 낚시는 되지 않는다
  return null;
}

export function realm2IsLava(x, z, y = null) {
  if (realm2LavaDist(x, z) >= R2_LAVA_VIS) return false;
  const h = realm2HeightAt(x, z);
  if (y !== null) return y < 0.6 && h < 0.05;
  return realm2BiomeAt(x, z) === 'magma' && h < -0.05;
}

// 지형 색: 초록 대지 · 풀빛 언덕 + 지형별 포인트 색(용암 둑·핏빛 기슭·벚꽃·수정·폭포)
export function realm2LandTint(x, z, h) {
  const n = fbm(x * 0.02 + 5.1, z * 0.022 + 2.7, 3);
  const n2 = fbm(x * 0.06 + 1.3, z * 0.06 + 7.1, 2);
  const dl = realm2LavaDist(x, z);
  const db = realm2BloodDist(x, z);
  const dr = realm2RiverDist(x, z);
  const dch = realm2CherryDist(x, z);
  const dcr = realm2CrystalDist(x, z);
  const dwf = realm2WaterfallDist(x, z);
  if (h < -0.05) {
    // 물밑
    if (dl < R2_LAVA_VIS) return [0.36, 0.10, 0.04];
    if (db < R2_BLOOD_VIS) return [0.20, 0.04, 0.07];
    if (dch < R2_CHERRY_VIS) return [0.45, 0.24, 0.34];
    if (dcr < R2_CRYSTAL_VIS) return [0.14, 0.34, 0.42];
    if (dwf < R2_WATERFALL_VIS) return [0.12, 0.34, 0.30];
    if (dr < RIVER_W + 10) return [0.12, 0.28, 0.36];
    return [0.12, 0.22, 0.16];
  }
  // 기본: 초록 들판 (밝은 풀색과 연두빛 얼룩)
  let base = [0.24 + n * 0.10, 0.46 + n * 0.16, 0.20 + n * 0.08];
  base = [base[0] + (n2 - 0.5) * 0.06, base[1] + (n2 - 0.5) * 0.08, base[2] + (n2 - 0.5) * 0.05];
  // 용암 둑 — 붉게 달아오른 흙와 균열
  if (dl < R2_LAVA_VIS + 40) {
    const k = 1 - smoothstep((dl - R2_LAVA_VIS) / 40);
    base = [lerp(base[0], 0.60, k), lerp(base[1], 0.32, k), lerp(base[2], 0.16, k)];
    const crack = Math.pow(fbm(x * 0.11 + 9, z * 0.11 + 1, 2), 3) * k;
    base = [base[0] + crack * 0.9, base[1] + crack * 0.36, base[2] + crack * 0.06];
  }
  // 핏물호수 둑 — 장밋빛 풀 기슭
  if (db < R2_BLOOD_VIS + 34) {
    const k = 1 - smoothstep((db - R2_BLOOD_VIS) / 34);
    base = [lerp(base[0], 0.56, k), lerp(base[1], 0.24, k), lerp(base[2], 0.30, k)];
  }
  // 전설의강 둑 — 별빛 모래
  if (dr < RIVER_W + 30) {
    const k = 1 - smoothstep((dr - RIVER_W) / 30);
    base = [lerp(base[0], 0.46, k), lerp(base[1], 0.58, k), lerp(base[2], 0.62, k)];
  }
  // 벚꽃 연못 — 꽃잎 내려앉은 분홍빛 풀
  if (dch < R2_CHERRY_VIS + 30) {
    const k = 1 - smoothstep((dch - R2_CHERRY_VIS) / 30);
    base = [lerp(base[0], 0.78, k), lerp(base[1], 0.52, k), lerp(base[2], 0.64, k)];
  }
  // 수정 호수 — 보랏빛과 초록이 섞인 신비로운 풀
  if (dcr < R2_CRYSTAL_VIS + 32) {
    const k = 1 - smoothstep((dcr - R2_CRYSTAL_VIS) / 32);
    base = [lerp(base[0], 0.48, k), lerp(base[1], 0.62, k), lerp(base[2], 0.82, k)];
  }
  // 폭포 계곡 — 짙고 싱싱한 초록
  if (dwf < R2_WATERFALL_VIS + 34) {
    const k = 1 - smoothstep((dwf - R2_WATERFALL_VIS) / 34);
    base = [lerp(base[0], 0.16, k), lerp(base[1], 0.58, k), lerp(base[2], 0.28, k)];
  }
  // 높은 봉우리는 밝은 잿빛
  if (h > 14) {
    const k = Math.min(1, (h - 14) / 10) * 0.55;
    base = [lerp(base[0], 0.62, k), lerp(base[1], 0.58, k), lerp(base[2], 0.56, k)];
  }
  return base;
}

export const R2_WATER = {
  magma: [0.95, 0.42, 0.06],
  blood: [0.34, 0.03, 0.08],
  legendriver: [0.24, 0.72, 0.95],
  cherry: [0.95, 0.55, 0.72],
  crystal: [0.42, 0.85, 0.95],
  waterfall: [0.28, 0.76, 0.88],
};

export function realm2PlaceNameAt(x, z) {
  const b = realm2BiomeAt(x, z);
  if (b) return BIOMES[b].name;
  if (Math.hypot(x - REALM2.village.x, z - REALM2.village.z) < 40) return REALM2.places.village || '화목한 이계 마을';
  if (Math.hypot(x - REALM2.returnPortal.x, z - REALM2.returnPortal.z) < 46) return '이계의 포탈';
  if (Math.hypot(x - REALM2.realm3Portal.x, z - REALM2.realm3Portal.z) < 32) return '선사시대 포탈';
  if (Math.hypot(x - REALM2.realm4Portal.x, z - REALM2.realm4Portal.z) < 32) return '3세계 포탈';
  if (realm2LavaDist(x, z) < R2_LAVA_VIS + 44) return '용암 둑';
  if (realm2BloodDist(x, z) < R2_BLOOD_VIS + 40) return '핏물 기슭';
  if (realm2CherryDist(x, z) < R2_CHERRY_VIS + 30) return '벚꽃 연못가';
  if (realm2CrystalDist(x, z) < R2_CRYSTAL_VIS + 30) return '수정 호숫가';
  if (realm2WaterfallDist(x, z) < R2_WATERFALL_VIS + 34) return '폭포 계곡';
  if (realm2RiverDist(x, z) < RIVER_W + 60) return '전설의강 기슭';
  return REALM2.places.land;
}

/* ────────────────────────────── 셰이더 ────────────────────────────── */
function lavaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        float a = h21(i), b = h21(i+vec2(1.0,0.0)), c = h21(i+vec2(0.0,1.0)), d = h21(i+vec2(1.0,1.0));
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
      }
      float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
      void main(){
        vec2 p = vUv * 9.0;
        float t = uTime * 0.18;
        float n = fbm(p + vec2(t, -t*0.7)) + 0.45 * fbm(p*2.2 - vec2(t*1.7, t));
        float cell = smoothstep(0.52, 0.86, n);
        float vein = smoothstep(0.62, 0.78, 1.0 - abs(n - 0.62) * 7.0);
        vec3 dark = vec3(0.28, 0.03, 0.01);
        vec3 hot = vec3(1.0, 0.52, 0.06);
        vec3 glow = vec3(1.0, 0.86, 0.42);
        vec3 c = mix(dark, hot, cell);
        c = mix(c, glow, vein * 0.85);
        c += vec3(0.55, 0.18, 0.02) * smoothstep(0.72, 1.0, n);
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false,
    side: THREE.DoubleSide,
  });
}

function bloodMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      float h21(vec2 p){ p = fract(p*vec2(127.1, 311.7)); p += dot(p, p+34.12); return fract(p.x*p.y); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        float a = h21(i), b = h21(i+vec2(1.0,0.0)), c = h21(i+vec2(0.0,1.0)), d = h21(i+vec2(1.0,1.0));
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
      }
      void main(){
        vec2 p = vUv * 7.0;
        float t = uTime * 0.12;
        float n = noise(p + vec2(t, t*0.6)) * 0.6 + noise(p*2.6 - vec2(t*1.3, 0.0)) * 0.4;
        vec3 deep = vec3(0.42, 0.05, 0.10);
        vec3 mid = vec3(0.78, 0.09, 0.20);
        vec3 sheen = vec3(1.0, 0.36, 0.40);
        vec3 c = mix(deep, mid, smoothstep(0.25, 0.8, n));
        c = mix(c, sheen, pow(smoothstep(0.62, 1.0, n), 2.0) * 0.7);
        // 느린 물결 하이라이트
        float w = sin(vUv.y * 26.0 + uTime * 0.9 + n * 6.0) * 0.5 + 0.5;
        c += vec3(0.12, 0.015, 0.03) * pow(w, 5.0);
        // 비스듬히 볼수록(역광 포함) 표면에 붉은 윤기가 흐르게 해 어둡게 죽지 않는다
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float grazing = 1.0 - clamp(viewDir.y, 0.0, 1.0);
        c = mix(c, vec3(1.0, 0.46, 0.50), pow(grazing, 3.0) * 0.32);
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false,
    side: THREE.DoubleSide,
  });
}

function legendRiverMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float h21(vec2 p){ p = fract(p*vec2(191.7, 271.3)); p += dot(p, p+17.7); return fract(p.x*p.y); }
      void main(){
        float flow = vUv.x * 26.0 - uTime * 1.6;
        float bands = sin(flow) * 0.5 + 0.5;
        float stars = pow(h21(floor(vec2(vUv.x * 520.0, vUv.y * 12.0))), 12.0);
        float twinkle = 0.6 + 0.4 * sin(uTime * 2.2 + vUv.x * 40.0);
        vec3 deep = vec3(0.06, 0.24, 0.42);
        vec3 cyan = vec3(0.28, 0.78, 1.0);
        vec3 gold = vec3(1.0, 0.86, 0.42);
        vec3 c = mix(deep, cyan, 0.35 + 0.45 * bands);
        c += gold * stars * 2.4 * twinkle;
        c += cyan * pow(bands, 6.0) * 0.35;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false,
    side: THREE.DoubleSide,
  });
}

/* ────────────────────────────── 리본(강) 지오메트리 ────────────────────────────── */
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
    const w = width * (1 + 0.18 * Math.sin(i * 1.7));
    for (const s of [-1, 1]) {
      positions.push(x + nx * w * s, y, z + nz * w * s);
      uvs.push(along / 26, s < 0 ? 0 : 1);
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

/* ────────────────────────────── 새 물길 셰이더·소품 헬퍼 ────────────────────────────── */
function colorWaterMaterial({ deep = [0.2, 0.4, 0.5], mid = [0.4, 0.75, 0.9], sheen = [1, 1, 1], sparkle = 0.6 } = {}) {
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
        vec2 p = vWorld.xz * 0.06;
        float t = uTime * 0.25;
        float n = noise(p + vec2(t, t*0.4)) * 0.6 + noise(p*2.3 - vec2(t*1.2, 0.0)) * 0.4;
        vec3 c = mix(${f3(deep)}, ${f3(mid)}, smoothstep(0.2, 0.85, n));
        c = mix(c, ${f3(sheen)}, pow(smoothstep(0.68, 1.0, n), 2.0) * 0.55);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float grazing = 1.0 - clamp(viewDir.y, 0.0, 1.0);
        c = mix(c, ${f3(sheen)}, pow(grazing, 3.0) * 0.30);
        float sp = pow(h21(floor(vWorld.xz * 2.6 + vec2(uTime * 0.8, 0.0))), 14.0);
        c += ${f3(sheen)} * sp * ${sparkle.toFixed(2)} * (0.5 + 0.5 * sin(uTime * 2.0 + vWorld.x));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    fog: false,
    side: THREE.DoubleSide,
  });
}

function buildCuteHouse({ wall = '#fff0d8', roof = '#e06a5a', door = '#7a4a2a' } = {}) {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roof, roughness: 0.7 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(7, 4.2, 6), wallMat);
  body.position.y = 2.1; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const roofM = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.2, 4), roofMat);
  roofM.position.y = 5.8; roofM.rotation.y = Math.PI / 4; roofM.castShadow = true; g.add(roofM);
  const doorM = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 0.18), new THREE.MeshStandardMaterial({ color: door, roughness: 0.7 }));
  doorM.position.set(0, 1.2, 3.05); g.add(doorM);
  for (const sx of [-2.1, 2.1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.14), new THREE.MeshStandardMaterial({ color: 0xfff0a0, emissive: 0xffd070, emissiveIntensity: 0.75 }));
    win.position.set(sx, 2.6, 3.05); g.add(win);
  }
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), trimMat);
  chim.position.set(2.0, 6.2, -1.2); g.add(chim);
  return g;
}

function buildTreeProp({ trunk = '#7a5a3a', leaf = '#4fa658', scale = 1 } = {}) {
  const g = new THREE.Group();
  const trunkM = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 2.4, 7), new THREE.MeshStandardMaterial({ color: trunk, roughness: 0.9 }));
  trunkM.position.y = 1.2; trunkM.castShadow = true; g.add(trunkM);
  const leafMat = new THREE.MeshStandardMaterial({ color: leaf, roughness: 0.8, flatShading: true });
  for (const [x, y, z, r] of [[0, 3.6, 0, 1.9], [-1.0, 2.9, 0.4, 1.25], [1.0, 3.0, -0.3, 1.2]]) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leafMat);
    blob.position.set(x, y, z); blob.castShadow = true; g.add(blob);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildLampPost() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 3.4, 6), new THREE.MeshStandardMaterial({ color: 0x5a4634, roughness: 0.7 }));
  pole.position.y = 1.7; g.add(pole);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffcf6a, emissiveIntensity: 1.4 }));
  glow.position.y = 3.55; g.add(glow);
  return g;
}

/* ────────────────────────────── 2세계 건설 ────────────────────────────── */
export function buildRealm2({ shadows = true, isTouchLike = false } = {}) {
  const group = new THREE.Group();
  group.name = 'realm2';
  const updates = [];

  /* 지형 */
  const SEG = isTouchLike ? 176 : 200;
  const size = R2_HALF * 2;
  const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = realm2HeightAt(x, z);
    pos.setY(i, h);
    const hx = realm2HeightAt(x + 3, z), hz = realm2HeightAt(x, z + 3);
    const slope = Math.min(1, Math.hypot(h - hx, h - hz) / 4.0);
    let [r, g, b] = realm2LandTint(x, z, h);
    if (slope > 0.45) {
      const t = Math.min(1, (slope - 0.45) * 2.2) * 0.5;
      r = lerp(r, 0.22, t); g = lerp(g, 0.21, t); b = lerp(b, 0.23, t);
    }
    const m = 0.86 + fbm(x * 0.05 + 7, z * 0.05 + 3, 3) * 0.3;
    colors[i * 3] = srgbToLinear(clamp01(r * m));
    colors[i * 3 + 1] = srgbToLinear(clamp01(g * m));
    colors[i * 3 + 2] = srgbToLinear(clamp01(b * m));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, map: groundDetail(), roughness: 0.92, metalness: 0.02, envMapIntensity: 0.22,
  }));
  terrain.receiveShadow = shadows;
  group.add(terrain);

  /* 용암 웅덩이 */
  const lavaMat = lavaMaterial();
  const lavaGeo = new THREE.CircleGeometry(R2_LAVA_VIS, 80);
  lavaGeo.rotateX(-Math.PI / 2);
  const lava = new THREE.Mesh(lavaGeo, lavaMat);
  lava.position.set(R2_LAVA.x, 0.02, R2_LAVA.z);
  group.add(lava);
  updates.push((t) => { lavaMat.uniforms.uTime.value = t; });

  /* 핏물호수 */
  const bloodMat = bloodMaterial();
  const bloodGeo = new THREE.CircleGeometry(R2_BLOOD_VIS, 80);
  bloodGeo.rotateX(-Math.PI / 2);
  const blood = new THREE.Mesh(bloodGeo, bloodMat);
  blood.position.set(R2_BLOOD.x, 0.015, R2_BLOOD.z);
  group.add(blood);
  updates.push((t) => { bloodMat.uniforms.uTime.value = t; });

  /* 전설의강 */
  const riverMat = legendRiverMaterial();
  const river = new THREE.Mesh(buildRiverRibbon(R2_RIVER, RIVER_W + 3, 0.012), riverMat);
  group.add(river);
  updates.push((t) => { riverMat.uniforms.uTime.value = t; });

  /* 벚꽃 연못 · 수정 호수 (잔잔한 색물) */
  const cherryMat = colorWaterMaterial({ deep: [0.86, 0.42, 0.60], mid: [1.0, 0.70, 0.82], sheen: [1.0, 0.94, 0.97], sparkle: 0.8 });
  const cherryGeo = new THREE.CircleGeometry(R2_CHERRY_VIS, 64);
  cherryGeo.rotateX(-Math.PI / 2);
  const cherry = new THREE.Mesh(cherryGeo, cherryMat);
  cherry.position.set(R2_CHERRY.x, 0.015, R2_CHERRY.z);
  group.add(cherry);
  updates.push((t) => { cherryMat.uniforms.uTime.value = t; });

  const crystalMat = colorWaterMaterial({ deep: [0.16, 0.50, 0.72], mid: [0.46, 0.86, 0.96], sheen: [0.90, 1.0, 1.0], sparkle: 1.3 });
  const crystalGeo = new THREE.CircleGeometry(R2_CRYSTAL_VIS, 64);
  crystalGeo.rotateX(-Math.PI / 2);
  const crystalWater = new THREE.Mesh(crystalGeo, crystalMat);
  crystalWater.position.set(R2_CRYSTAL.x, 0.015, R2_CRYSTAL.z);
  group.add(crystalWater);
  updates.push((t) => { crystalMat.uniforms.uTime.value = t; });

  /* 고대 폭포 계곡 — 폭포수가 떨어지는 연못 */
  const wfMat = colorWaterMaterial({ deep: [0.10, 0.46, 0.56], mid: [0.34, 0.82, 0.92], sheen: [0.94, 1.0, 1.0], sparkle: 0.9 });
  const wfGeo = new THREE.CircleGeometry(R2_WATERFALL_VIS, 56);
  wfGeo.rotateX(-Math.PI / 2);
  const wfPond = new THREE.Mesh(wfGeo, wfMat);
  wfPond.position.set(R2_WATERFALL.x, 0.015, R2_WATERFALL.z);
  group.add(wfPond);
  updates.push((t) => { wfMat.uniforms.uTime.value = t; });
  // 폭포 절벽과 낙수면 — 연못 건너편(+z)에 솟아난 절벽에서 물이 쏟아진다
  const cliffMat = new THREE.MeshStandardMaterial({ color: 0x4f7a5e, roughness: 0.92, flatShading: true });
  const cliffGeo = new THREE.DodecahedronGeometry(1, 0);
  const cliffPts = [[-10, 13, 7, 9], [10, 12, 8, 7], [-2, 10, 9, 8], [16, 8, 6, 6], [-17, 8, 5, 6]];
  for (const [ox, hgt, oz, rad] of cliffPts) {
    const m = new THREE.Mesh(cliffGeo, cliffMat);
    const cx = R2_WATERFALL.x + ox, cz = R2_WATERFALL.z + 34 + oz * 0.4;
    m.position.set(cx, Math.max(0, realm2HeightAt(cx, cz)) + hgt * 0.32, cz);
    m.scale.set(rad, hgt, rad * 0.8);
    m.castShadow = shadows;
    group.add(m);
  }
  const fallMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        float f = fract(vUv.y * 3.0 + uTime * 1.4 + sin(vUv.x * 30.0) * 0.04);
        float streak = smoothstep(0.35, 0.95, h(vec2(floor(vUv.x * 22.0), floor(vUv.y * 5.0 - uTime * 3.0))));
        vec3 c = mix(vec3(0.62, 0.86, 0.96), vec3(1.0), streak * 0.8);
        float a = 0.72 + 0.2 * sin(f * 6.28);
        gl_FragColor = vec4(c, a);
      }
    `,
  });
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(12, 22), fallMat);
  fall.position.set(R2_WATERFALL.x, 12.6, R2_WATERFALL.z + 28.5);
  fall.rotation.x = 0.14;
  group.add(fall);
  updates.push((t) => { fallMat.uniforms.uTime.value = t; });

  /* 용암·핏물·강빛 조명 */
  const amb = new THREE.AmbientLight(0xb890a0, 1.15);
  group.add(amb);
  const lavaLight = new THREE.PointLight(0xff6a1e, 3.2, 150, 1.6);
  lavaLight.position.set(R2_LAVA.x, 4, R2_LAVA.z);
  group.add(lavaLight);
  const bloodLight = new THREE.PointLight(0xd0122e, 2.2, 140, 1.6);
  bloodLight.position.set(R2_BLOOD.x, 4, R2_BLOOD.z);
  group.add(bloodLight);
  const riverLight = new THREE.PointLight(0x5ad2ff, 1.4, 90, 1.8);
  riverLight.position.set(40, 4, 24);
  group.add(riverLight);
  updates.push((t) => {
    lavaLight.intensity = 2.8 + Math.sin(t * 1.7) * 0.45 + Math.sin(t * 4.3) * 0.18;
    bloodLight.intensity = 2.1 + Math.sin(t * 0.9 + 1.4) * 0.25;
    riverLight.intensity = 1.3 + Math.sin(t * 1.3 + 0.5) * 0.15;
  });

  /* 바위·뾰족한 흑요석 기둥 */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x1b1a20, roughness: 0.85, metalness: 0.18, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockCount = 84;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.11;
    const rad = R2_EDGE + 2 + (i % 4) * 9 + Math.sin(i * 2.3) * 5;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const s = 3.4 + ((i * 7) % 9) * 0.9;
    pv.set(x, realm2HeightAt(x, z) + s * 0.35, z);
    q.setFromEuler(new THREE.Euler((i % 5) * 0.08, a, (i % 7) * 0.05));
    sc.set(s, s * (0.8 + (i % 3) * 0.4), s);
    m4.compose(pv, q, sc);
    rocks.setMatrixAt(i, m4);
  }
  rocks.castShadow = shadows;
  group.add(rocks);

  /* 들판에 홰어진 현무암 돌부스러기 (불모지를 덜 비게) */
  const seed = (() => { let a = 20261; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  const scatterCount = 120;
  const scatter = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x2a2630, roughness: 0.9, metalness: 0.12, flatShading: true }), scatterCount);
  let placed = 0, guard = 0;
  while (placed < scatterCount && guard++ < scatterCount * 24) {
    const x = (seed() - 0.5) * 560, z = (seed() - 0.5) * 560;
    const h = realm2HeightAt(x, z);
    if (h < 0.2 || h > 14) continue;
    if (Math.hypot(x - REALM2.returnPortal.x, z - REALM2.returnPortal.z) < 34) continue;
    const s = 0.3 + seed() * 1.5;
    pv.set(x, h + s * 0.28, z);
    q.setFromEuler(new THREE.Euler(seed() * 0.7, seed() * 6.28, seed() * 0.6));
    sc.set(s, s * (0.6 + seed() * 0.7), s);
    m4.compose(pv, q, sc);
    scatter.setMatrixAt(placed++, m4);
  }
  scatter.count = placed;
  scatter.castShadow = shadows;
  group.add(scatter);

  /* 용암 둑의 빛나는 식은 균열 */
  const crackMat = new THREE.MeshBasicMaterial({
    color: 0xff7a24, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3;
    const rad = R2_LAVA_VIS + 3 + (i % 4) * 7;
    const x = R2_LAVA.x + Math.cos(a) * rad, z = R2_LAVA.z + Math.sin(a) * rad;
    const len = 3 + (i % 5) * 2.4;
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.42), crackMat);
    crack.rotation.x = -Math.PI / 2;
    crack.rotation.z = a + (i % 3) * 0.4;
    crack.position.set(x, realm2HeightAt(x, z) + 0.06, z);
    group.add(crack);
  }

  /* 흑요석 첨탑 (용암 지대) */
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x120e16, roughness: 0.4, metalness: 0.55, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.4;
    const rad = R2_LAVA_VIS + 8 + (i % 3) * 8;
    const x = R2_LAVA.x + Math.cos(a) * rad, z = R2_LAVA.z + Math.sin(a) * rad;
    const hgt = 5 + (i % 4) * 2.6;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.1 + (i % 3) * 0.5, hgt, 5), spireMat);
    spire.position.set(x, realm2HeightAt(x, z) + hgt / 2 - 0.4, z);
    spire.rotation.y = a;
    spire.rotation.z = (i % 2 ? 1 : -1) * 0.06;
    spire.castShadow = shadows;
    group.add(spire);
  }
  /* 핏물 뼈 첨탑 */
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd8cbb6, roughness: 0.7, metalness: 0.05 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.2;
    const rad = R2_BLOOD_VIS + 5 + (i % 2) * 7;
    const x = R2_BLOOD.x + Math.cos(a) * rad, z = R2_BLOOD.z + Math.sin(a) * rad;
    const hgt = 3.4 + (i % 3) * 1.5;
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, hgt, 6), boneMat);
    bone.position.set(x, realm2HeightAt(x, z) + hgt / 2, z);
    bone.rotation.z = 0.16 * (i % 2 ? 1 : -1);
    group.add(bone);
  }
  /* 전설의강 룬석 */
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0x2a4658, roughness: 0.35, metalness: 0.4, emissive: 0x2a8ad0, emissiveIntensity: 0.9,
  });
  for (let i = 0; i < 5; i++) {
    const idx = 1 + i * 2;
    const pt = R2_RIVER[Math.min(R2_RIVER.length - 1, idx)];
    const ang = i * 1.6;
    const x = pt[0] + Math.cos(ang) * (RIVER_W + 12), z = pt[1] + Math.sin(ang) * (RIVER_W + 12);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 0.5), runeMat);
    rune.position.set(x, realm2HeightAt(x, z) + 1.2, z);
    rune.rotation.y = ang;
    group.add(rune);
  }

  /* 불티·재 파티클 */
  const emberTex = glowTexture ? glowTexture('#ffb45a') : null;
  const emberCount = 160;
  const ePos = new Float32Array(emberCount * 3);
  const eSpeed = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (R2_LAVA.r + 60);
    ePos[i * 3] = R2_LAVA.x + Math.cos(a) * rad;
    ePos[i * 3 + 1] = Math.random() * 22;
    ePos[i * 3 + 2] = R2_LAVA.z + Math.sin(a) * rad;
    eSpeed[i] = 1.2 + Math.random() * 2.6;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const emberMat = new THREE.PointsMaterial({
    color: 0xffa04a, size: 0.9, map: emberTex || null, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  group.add(embers);
  updates.push((t, dt) => {
    const arr = emberGeo.attributes.position.array;
    for (let i = 0; i < emberCount; i++) {
      arr[i * 3 + 1] += eSpeed[i] * dt;
      arr[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.6;
      if (arr[i * 3 + 1] > 26) {
        const a = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * (R2_LAVA.r + 60);
        arr[i * 3] = R2_LAVA.x + Math.cos(a) * rad;
        arr[i * 3 + 1] = -1;
        arr[i * 3 + 2] = R2_LAVA.z + Math.sin(a) * rad;
      }
    }
    emberGeo.attributes.position.needsUpdate = true;
  });

  /* 핏물 안개 (붉은 연기) */
  const mistTex = glowTexture ? glowTexture('#c83048') : null;
  const mistCount = 44;
  const mPos = new Float32Array(mistCount * 3);
  for (let i = 0; i < mistCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (R2_BLOOD.r + 18);
    mPos[i * 3] = R2_BLOOD.x + Math.cos(a) * rad;
    mPos[i * 3 + 1] = 0.6 + Math.random() * 3.4;
    mPos[i * 3 + 2] = R2_BLOOD.z + Math.sin(a) * rad;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const mist = new THREE.Points(mistGeo, new THREE.PointsMaterial({
    color: 0xa8182e, size: 7, map: mistTex || null, transparent: true, opacity: 0.24,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  mist.frustumCulled = false;
  group.add(mist);
  updates.push((t, dt) => {
    mist.rotation.y += dt * 0.02;
  });

  /* ── 용암 지역 바위 테두리 (화산 바위들) ── */
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.95, metalness: 0.08, flatShading: true });
  const rimCount = 44;
  const rim = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rimMat, rimCount);
  for (let i = 0; i < rimCount; i++) {
    const a = (i / rimCount) * Math.PI * 2 + (i % 3) * 0.07;
    const rad = R2_LAVA_VIS + 2.5 + (i % 4) * 1.6;
    const x = R2_LAVA.x + Math.cos(a) * rad, z = R2_LAVA.z + Math.sin(a) * rad;
    const s = 2.2 + ((i * 7) % 5) * 0.55;
    pv.set(x, realm2HeightAt(x, z) + s * 0.38, z);
    q.setFromEuler(new THREE.Euler((i % 5) * 0.12, a * 1.7, (i % 4) * 0.1));
    sc.set(s, s * (0.75 + (i % 3) * 0.3), s);
    m4.compose(pv, q, sc);
    rim.setMatrixAt(i, m4);
  }
  rim.castShadow = shadows;
  group.add(rim);

  /* ── 벚꽃 연못: 분홍 벚꽃나무와 흩날리는 꽃잎 ── */
  const cherryTrees = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.2;
    const rad = R2_CHERRY_VIS + 8 + (i % 4) * 4;
    const x = R2_CHERRY.x + Math.cos(a) * rad, z = R2_CHERRY.z + Math.sin(a) * rad;
    const tree = buildTreeProp({ trunk: '#6a4a3a', leaf: i % 2 ? '#ff9ec6' : '#ffb8d8', scale: 1.25 + (i % 3) * 0.25 });
    tree.position.set(x, realm2HeightAt(x, z), z);
    tree.rotation.y = i * 1.3;
    group.add(tree);
    cherryTrees.push(tree);
  }
  const petalMat = new THREE.PointsMaterial({ color: 0xffb0d0, size: 0.55, map: glowTexture ? glowTexture('#ffb0d0') : null, transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: true });
  const petalCount = 90;
  const pPos = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    const a = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * (R2_CHERRY.r + 26);
    pPos[i * 3] = R2_CHERRY.x + Math.cos(a) * rad;
    pPos[i * 3 + 1] = 0.6 + Math.random() * 7;
    pPos[i * 3 + 2] = R2_CHERRY.z + Math.sin(a) * rad;
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  group.add(petals);
  updates.push((t, dt) => {
    const arr = petalGeo.attributes.position.array;
    for (let i = 0; i < petalCount; i++) {
      arr[i * 3 + 1] -= dt * (0.6 + (i % 4) * 0.15);
      arr[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.5;
      arr[i * 3 + 2] += dt * 0.25;
      if (arr[i * 3 + 1] < 0.2) {
        const a = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * (R2_CHERRY.r + 16);
        arr[i * 3] = R2_CHERRY.x + Math.cos(a) * rad;
        arr[i * 3 + 1] = 6 + Math.random() * 3;
        arr[i * 3 + 2] = R2_CHERRY.z + Math.sin(a) * rad;
      }
    }
    petalGeo.attributes.position.needsUpdate = true;
  });

  /* ── 수정 호수: 빛나는 수정 군집 ── */
  const crystalColors = [0x7fe8ff, 0xb890ff, 0xff9ae0, 0x8fffe0];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.3;
    const rad = R2_CRYSTAL_VIS + 9 + (i % 4) * 4;
    const x = R2_CRYSTAL.x + Math.cos(a) * rad, z = R2_CRYSTAL.z + Math.sin(a) * rad;
    const col = crystalColors[i % crystalColors.length];
    const hgt = 2.2 + (i % 4) * 1.2;
    const cm = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, roughness: 0.15, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.9 });
    const cr = new THREE.Mesh(new THREE.ConeGeometry(0.55 + (i % 3) * 0.2, hgt, 5), cm);
    cr.position.set(x, realm2HeightAt(x, z) + hgt * 0.45, z);
    cr.rotation.y = a;
    cr.rotation.z = (i % 2 ? 1 : -1) * 0.14;
    cr.castShadow = shadows;
    group.add(cr);
  }
  const crystalLight = new THREE.PointLight(0x7fe8ff, 1.4, 110, 1.8);
  crystalLight.position.set(R2_CRYSTAL.x, 5, R2_CRYSTAL.z);
  group.add(crystalLight);
  updates.push((t) => { crystalLight.intensity = 1.3 + Math.sin(t * 1.1) * 0.2; });

  /* ── 화목한 이계 마을 (집·등불·나무·주민·판매대) ── */
  const VX = REALM2.village.x, VZ = REALM2.village.z;
  const houseDefs = [
    { x: VX - 22, z: VZ - 12, rot: 1.1, roof: '#e06a5a', wall: '#fff0d8' },
    { x: VX - 16, z: VZ + 18, rot: 2.6, roof: '#5a9fd8', wall: '#f4f0e4' },
    { x: VX + 14, z: VZ + 24, rot: -2.7, roof: '#e8a84a', wall: '#fdf4dc' },
    { x: VX + 30, z: VZ + 4, rot: -1.5, roof: '#b27ad8', wall: '#f6ecf8' },
    { x: VX + 22, z: VZ - 22, rot: -0.6, roof: '#5ab88a', wall: '#eef8ec' },
    { x: VX - 20, z: VZ - 28, rot: 0.9, roof: '#d87a9a', wall: '#fff0f4' },
  ];
  const villageColliders = [];
  for (const h of houseDefs) {
    const house = buildCuteHouse(h);
    house.position.set(h.x, realm2HeightAt(h.x, h.z) + 0.02, h.z);
    house.rotation.y = h.rot;
    group.add(house);
    villageColliders.push({ x: h.x, z: h.z, r: 4.6 });
  }
  const stallMat = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.8 });
  const stall = new THREE.Group();
  const stallTable = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.1, 1.8), stallMat); stallTable.position.y = 0.55; stallTable.castShadow = true; stall.add(stallTable);
  const stallRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 2.4), new THREE.MeshStandardMaterial({ color: 0xe86a6a, roughness: 0.7 })); stallRoof.position.y = 3.0; stallRoof.rotation.z = 0.08; stall.add(stallRoof);
  for (const sx of [-2.0, 2.0]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.0, 6), stallMat); post.position.set(sx, 1.5, 0); stall.add(post); }
  const STALL_X = VX, STALL_Z = VZ + 22;
  stall.position.set(STALL_X, realm2HeightAt(STALL_X, STALL_Z) + 0.02, STALL_Z);
  group.add(stall);
  villageColliders.push({ x: STALL_X, z: STALL_Z, r: 2.8 });
  for (const [lx, lz] of [[VX - 8, VZ + 2], [VX + 8, VZ - 2], [VX + 2, VZ + 14], [VX - 4, VZ - 16]]) {
    const lamp = buildLampPost();
    lamp.position.set(lx, realm2HeightAt(lx, lz) + 0.02, lz);
    group.add(lamp);
  }
  const villageLights = [];
  for (const [lx, lz, col] of [[VX - 8, VZ + 2, 0xffcf80], [VX + 8, VZ - 2, 0xffcf80]]) {
    const pl = new THREE.PointLight(col, 1.1, 46, 1.6);
    pl.position.set(lx, realm2HeightAt(lx, lz) + 3.6, lz);
    group.add(pl);
    villageLights.push(pl);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.4;
    const rad = 28 + (i % 3) * 5;
    const x = VX + Math.cos(a) * rad, z = VZ + Math.sin(a) * rad;
    const tree = buildTreeProp({ leaf: i % 3 === 0 ? '#f0a8c8' : '#4fa658', scale: 1.15 + (i % 3) * 0.22 });
    tree.position.set(x, realm2HeightAt(x, z), z);
    group.add(tree);
  }
  const npcs = [];
  const npcDefs = [
    { x: VX - 6, z: VZ + 4, shirt: '#e07a5a', pants: '#3f4a5a', hat: '#f2d388', rot: 0.6 },
    { x: VX + 8, z: VZ + 8, shirt: '#5a9fd8', pants: '#3a3f4a', hat: null, rot: -1.2 },
    { x: VX - 2, z: VZ - 6, shirt: '#7ab86a', pants: '#4a4036', hat: '#d8b56a', rot: 2.2 },
    { x: VX + 10, z: VZ - 12, shirt: '#c88ad8', pants: '#3f4a5a', hat: null, rot: -2.4 },
  ];
  for (const d of npcDefs) {
    const av = buildAvatar({ shirt: d.shirt, pants: d.pants, hat: d.hat });
    const gy = realm2HeightAt(d.x, d.z);
    av.position.set(d.x, gy, d.z);
    av.rotation.y = d.rot;
    group.add(av);
    npcs.push({ av, baseY: gy, phase: npcs.length * 1.7 });
  }
  updates.push((t) => {
    for (const n of npcs) n.av.position.y = n.baseY + Math.sin(t * 1.4 + n.phase) * 0.05 + 0.02;
  });

  /* ── 2세계 전용 아쿠아리움은 없앴다 (모두 섬의 일반 아쿠아리움으로) ── */
  const tanks = [];

  /* ── 선사시대(3세계)로 가는 포탈 ── */
  const portal3 = buildPortalGate({ mode: 'realm2', active: true });
  portal3.position.set(REALM2.realm3Portal.x, realm2HeightAt(REALM2.realm3Portal.x, REALM2.realm3Portal.z) + 0.02, REALM2.realm3Portal.z);
  portal3.rotation.y = REALM2.realm3Portal.yaw;
  group.add(portal3);
  if (portal3.userData.update) updates.push(portal3.userData.update);
  const portal3Sign = buildSignpost('선사시대 포탈', '덫으로 공룡을 잡는 세계', '🦕');
  portal3Sign.position.set(REALM2.realm3Portal.x - 5.6, realm2HeightAt(REALM2.realm3Portal.x - 5.6, REALM2.realm3Portal.z + 2.4) + 0.02, REALM2.realm3Portal.z + 2.4);
  portal3Sign.rotation.y = REALM2.realm3Portal.yaw + 0.4;
  group.add(portal3Sign);
  const portal3Light = new THREE.PointLight(0x8affb0, 1.5, 50, 1.7);
  portal3Light.position.set(REALM2.realm3Portal.x, realm2HeightAt(REALM2.realm3Portal.x, REALM2.realm3Portal.z) + 3, REALM2.realm3Portal.z);
  group.add(portal3Light);
  updates.push((t) => { portal3Light.intensity = 1.3 + Math.sin(t * 1.6) * 0.3; });

  /* ── 3세계(천공의 성운)로 가는 포탈 — 별빛 부품 10개를 모으면 열린다 ── */
  const portal4 = buildPortalGate({
    mode: 'realm2', active: true,
    frontText: { text: '3세계 포탈', sub: '별빛 부품 10개를 모으면 열린다', icon: '🌌' },
    backText: { text: '2세계', sub: '천공의 성운으로 가는 길', icon: '🌌' },
  });
  portal4.position.set(REALM2.realm4Portal.x, realm2HeightAt(REALM2.realm4Portal.x, REALM2.realm4Portal.z) + 0.02, REALM2.realm4Portal.z);
  portal4.rotation.y = REALM2.realm4Portal.yaw;
  group.add(portal4);
  if (portal4.userData.update) updates.push(portal4.userData.update);
  const portal4Sign = buildSignpost('3세계 포탈', '별빛 부품 10개를 모으면 천공의 성운이 열린다', '🌌');
  portal4Sign.position.set(REALM2.realm4Portal.x - 5.6, realm2HeightAt(REALM2.realm4Portal.x - 5.6, REALM2.realm4Portal.z + 2.4) + 0.02, REALM2.realm4Portal.z + 2.4);
  portal4Sign.rotation.y = REALM2.realm4Portal.yaw + 0.4;
  group.add(portal4Sign);
  const portal4Light = new THREE.PointLight(0xb890ff, 1.6, 54, 1.7);
  portal4Light.position.set(REALM2.realm4Portal.x, realm2HeightAt(REALM2.realm4Portal.x, REALM2.realm4Portal.z) + 3, REALM2.realm4Portal.z);
  group.add(portal4Light);
  updates.push((t) => { portal4Light.intensity = 1.4 + Math.sin(t * 1.4 + 0.7) * 0.32; });

  /* 충돌체 목록 */
  const colliders = [
    { x: REALM2.returnPortal.x, z: REALM2.returnPortal.z, r: 3.4 },
    { x: REALM2.realm3Portal.x, z: REALM2.realm3Portal.z, r: 3.4 },
    { x: REALM2.realm4Portal.x, z: REALM2.realm4Portal.z, r: 3.4 },
    ...villageColliders,
  ];

  /* 귀환 포탈 */
  const portal = buildPortalGate({ mode: 'realm2', active: true });
  portal.position.set(REALM2.returnPortal.x, realm2HeightAt(REALM2.returnPortal.x, REALM2.returnPortal.z) + 0.02, REALM2.returnPortal.z);
  portal.rotation.y = REALM2.returnPortal.yaw;
  group.add(portal);
  if (portal.userData.update) updates.push(portal.userData.update);

  group.visible = false;

  return {
    group, terrain, lava, blood, river, portal, portal3, portal4, embers, rocks, lavaLight, bloodLight, riverLight,
    cherry, crystalWater, wfPond, fall, rim, petals, cherryTrees, tanks, npcs, colliders,
    setVisible(on) { group.visible = !!on; },
    update(t, dt) { for (const fn of updates) fn(t, dt); },
  };
}

/* ────────────────────────────── 2세계 미니맵 ────────────────────────────── */
export function buildRealm2Minimap(size = 220) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const span = R2_HALF * 2;
  const scale = span / size;
  const toWorld = (px, py) => [-R2_HALF + (px + 0.5) * scale, -R2_HALF + (py + 0.5) * scale];
  const heights = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const [x, z] = toWorld(px, py);
      heights[py * size + px] = realm2HeightAt(x, z);
    }
  }
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const [x, z] = toWorld(px, py);
      const h = heights[py * size + px];
      let c;
      if (h < 0) {
        const b = realm2BiomeAt(x, z);
        if (b === 'magma') c = [236, 110, 22];
        else if (b === 'blood') c = [170, 30, 50];
        else if (b === 'legendriver') c = [70, 176, 226];
        else if (b === 'cherry') c = [244, 140, 180];
        else if (b === 'crystal') c = [110, 216, 240];
        else if (b === 'waterfall') c = [80, 200, 220];
        else c = [50, 120, 70];
      } else {
        const t = realm2LandTint(x, z, h);
        const hx = heights[py * size + Math.min(size - 1, px + 1)] - heights[py * size + Math.max(0, px - 1)];
        const hz = heights[Math.min(size - 1, py + 1) * size + px] - heights[Math.max(0, py - 1) * size + px];
        const shade = 1 + (-hx * 0.06 - hz * 0.06) * 1.4;
        c = [255 * t[0] * shade + 10, 255 * t[1] * shade + 8, 255 * t[2] * shade + 10];
      }
      const i = (py * size + px) * 4;
      img.data[i] = Math.max(0, Math.min(255, c[0]));
      img.data[i + 1] = Math.max(0, Math.min(255, c[1]));
      img.data[i + 2] = Math.max(0, Math.min(255, c[2]));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 세 물길 테두리
  const toPx = (x, z) => [((x + R2_HALF) / span) * size, ((z + R2_HALF) / span) * size];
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
  ring(R2_LAVA.x, R2_LAVA.z, R2_LAVA_VIS, 'rgba(255,150,60,0.85)');
  ring(R2_BLOOD.x, R2_BLOOD.z, R2_BLOOD_VIS, 'rgba(220,60,90,0.8)');
  ring(R2_CHERRY.x, R2_CHERRY.z, R2_CHERRY_VIS, 'rgba(255,150,190,0.85)');
  ring(R2_CRYSTAL.x, R2_CRYSTAL.z, R2_CRYSTAL_VIS, 'rgba(120,220,250,0.85)');
  ring(R2_WATERFALL.x, R2_WATERFALL.z, R2_WATERFALL_VIS, 'rgba(90,210,230,0.85)');
  ctx.strokeStyle = 'rgba(140,220,255,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  R2_RIVER.forEach(([x, z], i) => {
    const [px, py] = toPx(x, z);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  return cv;
}
