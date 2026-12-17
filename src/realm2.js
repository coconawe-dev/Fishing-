// 🌋 2세계 — 용암 · 핏물호수 · 전설의강이 있는 이계의 바다
// 지형 함수(realm2HeightAt / realm2BiomeAt)는 THREE 없이도 동작한다 (테스트용).
import * as THREE from '../vendor/three.module.js';
import { REALM2, BIOMES } from './config.js';
import { buildPortalGate } from './props.js';
import { glowTexture, basaltDetail } from './textures.js';

export const R2_HALF = 340;
export const R2_EDGE = 292;            // 이 밖은 심연으로 떨어진다
export const R2_PLAZA_H = 2.6;

// 세 물길의 자리
export const R2_LAVA = { x: -140, z: 24, r: 92 };
export const R2_BLOOD = { x: 158, z: 74, r: 102 };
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

  // 용암 웅덩이 — 바닥까지 파고 테두리를 솟게
  const dl = realm2LavaDist(x, z);
  if (dl < R2_LAVA.r + 70) {
    // 완만하게 꺼지는 사면 — 둑을 높이지 않아 멀리서도 용암이 보인다
    const k = smoothstep(((R2_LAVA.r + 66) - dl) / 70);
    const floor = -3.4 - 1.6 * smoothstep(dl / R2_LAVA.r);
    h = lerp(h, Math.min(h, floor), k);
  }
  // 핏물호수
  const db = realm2BloodDist(x, z);
  if (db < R2_BLOOD.r + 62) {
    const k = smoothstep(((R2_BLOOD.r + 58) - db) / 62);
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
  // 포탈 광장은 평평하게
  const dp = Math.hypot(x - REALM2.returnPortal.x, z - REALM2.returnPortal.z);
  if (dp < 40) h = lerp(h, R2_PLAZA_H, 1 - smoothstep(dp / 40));
  return h;
}

export function realm2BiomeAt(x, z) {
  const h = realm2HeightAt(x, z);
  if (h >= -0.05) return null;
  if (realm2LavaDist(x, z) < R2_LAVA.r + 6) return 'magma';
  if (realm2BloodDist(x, z) < R2_BLOOD.r + 6) return 'blood';
  if (realm2RiverDist(x, z) < RIVER_W + 8) return 'legendriver';
  // 가장자리 심연 — 낚시는 되지 않는다
  return null;
}

export function realm2IsLava(x, z) {
  return realm2BiomeAt(x, z) === 'magma' && realm2HeightAt(x, z) < -0.05;
}

// 지형 색: 검은 현무암 + 용암 균열 + 핏빛 자갈 + 전설의강 금빛 모래
export function realm2LandTint(x, z, h) {
  const n = fbm(x * 0.02 + 5.1, z * 0.022 + 2.7, 3);
  const dl = realm2LavaDist(x, z);
  const db = realm2BloodDist(x, z);
  const dr = realm2RiverDist(x, z);
  if (h < -0.05) {
    // 물밑
    if (dl < R2_LAVA.r + 10) return [0.30, 0.06, 0.02];
    if (db < R2_BLOOD.r + 10) return [0.16, 0.02, 0.04];
    if (dr < RIVER_W + 10) return [0.10, 0.22, 0.30];
    return [0.05, 0.05, 0.07];
  }
  let base = [0.36 + n * 0.14, 0.31 + n * 0.10, 0.33 + n * 0.10];
  // 용암 둑 — 붉게 달아오른 균열
  if (dl < R2_LAVA.r + 62) {
    const k = 1 - smoothstep((dl - R2_LAVA.r) / 62);
    base = [lerp(base[0], 0.58, k), lerp(base[1], 0.24, k), lerp(base[2], 0.14, k)];
    const crack = Math.pow(fbm(x * 0.11 + 9, z * 0.11 + 1, 2), 3) * k;
    base = [base[0] + crack * 0.9, base[1] + crack * 0.34, base[2] + crack * 0.06];
  }
  // 핏물호수 둑 — 검붉은 자갈
  if (db < R2_BLOOD.r + 48) {
    const k = 1 - smoothstep((db - R2_BLOOD.r) / 48);
    base = [lerp(base[0], 0.44, k), lerp(base[1], 0.13, k), lerp(base[2], 0.19, k)];
  }
  // 전설의강 둑 — 별빛 모래
  if (dr < RIVER_W + 30) {
    const k = 1 - smoothstep((dr - RIVER_W) / 30);
    base = [lerp(base[0], 0.56, k), lerp(base[1], 0.55, k), lerp(base[2], 0.47, k)];
  }
  // 높은 봉우리는 잿빛
  if (h > 12) {
    const k = Math.min(1, (h - 12) / 8) * 0.6;
    base = [lerp(base[0], 0.46, k), lerp(base[1], 0.44, k), lerp(base[2], 0.45, k)];
  }
  return base;
}

export const R2_WATER = {
  magma: [0.95, 0.42, 0.06],
  blood: [0.34, 0.03, 0.08],
  legendriver: [0.24, 0.72, 0.95],
};

export function realm2PlaceNameAt(x, z) {
  const b = realm2BiomeAt(x, z);
  if (b) return BIOMES[b].name;
  if (realm2LavaDist(x, z) < R2_LAVA.r + 80) return '용암 둑';
  if (realm2BloodDist(x, z) < R2_BLOOD.r + 70) return '핏물 기슭';
  if (realm2RiverDist(x, z) < RIVER_W + 60) return '전설의강 기슭';
  if (Math.hypot(x - REALM2.returnPortal.x, z - REALM2.returnPortal.z) < 46) return '이계의 포탈';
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
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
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
        vec3 deep = vec3(0.32, 0.04, 0.08);
        vec3 mid = vec3(0.66, 0.07, 0.17);
        vec3 sheen = vec3(1.0, 0.30, 0.34);
        vec3 c = mix(deep, mid, smoothstep(0.25, 0.8, n));
        c = mix(c, sheen, pow(smoothstep(0.62, 1.0, n), 2.0) * 0.7);
        // 느린 물결 하이라이트
        float w = sin(vUv.y * 26.0 + uTime * 0.9 + n * 6.0) * 0.5 + 0.5;
        c += vec3(0.10, 0.01, 0.02) * pow(w, 5.0);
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

/* ────────────────────────────── 2세계 건설 ────────────────────────────── */
export function buildRealm2({ shadows = true, isTouchLike = false } = {}) {
  const group = new THREE.Group();
  group.name = 'realm2';
  const updates = [];

  /* 지형 */
  const SEG = isTouchLike ? 132 : 168;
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
    vertexColors: true, map: basaltDetail(), roughness: 0.9, metalness: 0.06, envMapIntensity: 0.18,
  }));
  terrain.receiveShadow = shadows;
  group.add(terrain);

  /* 용암 웅덩이 */
  const lavaMat = lavaMaterial();
  const lavaGeo = new THREE.CircleGeometry(R2_LAVA.r + 4, 64);
  lavaGeo.rotateX(-Math.PI / 2);
  const lava = new THREE.Mesh(lavaGeo, lavaMat);
  lava.position.set(R2_LAVA.x, 0.02, R2_LAVA.z);
  group.add(lava);
  updates.push((t) => { lavaMat.uniforms.uTime.value = t; });

  /* 핏물호수 */
  const bloodMat = bloodMaterial();
  const bloodGeo = new THREE.CircleGeometry(R2_BLOOD.r + 4, 64);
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

  /* 용암·핏물·강빛 조명 */
  const amb = new THREE.AmbientLight(0xa88294, 0.95);
  group.add(amb);
  const lavaLight = new THREE.PointLight(0xff6a1e, 3.2, 150, 1.6);
  lavaLight.position.set(R2_LAVA.x, 4, R2_LAVA.z);
  group.add(lavaLight);
  const bloodLight = new THREE.PointLight(0xd0122e, 1.6, 110, 1.8);
  bloodLight.position.set(R2_BLOOD.x, 4, R2_BLOOD.z);
  group.add(bloodLight);
  const riverLight = new THREE.PointLight(0x5ad2ff, 1.4, 90, 1.8);
  riverLight.position.set(40, 4, 24);
  group.add(riverLight);
  updates.push((t) => {
    lavaLight.intensity = 2.8 + Math.sin(t * 1.7) * 0.45 + Math.sin(t * 4.3) * 0.18;
    bloodLight.intensity = 1.5 + Math.sin(t * 0.9 + 1.4) * 0.2;
    riverLight.intensity = 1.3 + Math.sin(t * 1.3 + 0.5) * 0.15;
  });

  /* 바위·뾰족한 흑요석 기둥 */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x1b1a20, roughness: 0.85, metalness: 0.18, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockCount = isTouchLike ? 54 : 84;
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
  const scatterCount = isTouchLike ? 70 : 120;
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
    const rad = R2_LAVA.r + 6 + (i % 4) * 7;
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
    const rad = R2_LAVA.r + 16 + (i % 3) * 8;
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
    const rad = R2_BLOOD.r + 12 + (i % 2) * 7;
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
  const emberCount = isTouchLike ? 90 : 160;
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
  const mistCount = isTouchLike ? 26 : 44;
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

  /* 귀환 포탈 */
  const portal = buildPortalGate({ mode: 'realm2', active: true });
  portal.position.set(REALM2.returnPortal.x, realm2HeightAt(REALM2.returnPortal.x, REALM2.returnPortal.z) + 0.02, REALM2.returnPortal.z);
  portal.rotation.y = REALM2.returnPortal.yaw;
  group.add(portal);
  if (portal.userData.update) updates.push(portal.userData.update);

  group.visible = false;

  return {
    group, terrain, lava, blood, river, portal, embers, rocks, lavaLight, bloodLight, riverLight,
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
        else if (b === 'blood') c = [128, 18, 34];
        else if (b === 'legendriver') c = [70, 176, 226];
        else c = [34, 16, 22];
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
  ring(R2_LAVA.x, R2_LAVA.z, R2_LAVA.r + 4, 'rgba(255,150,60,0.85)');
  ring(R2_BLOOD.x, R2_BLOOD.z, R2_BLOOD.r + 4, 'rgba(220,60,90,0.8)');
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
