// 🎣 낚시의 섬 — 3D 물고기 모델·하늘·구름
// 외부 모델 파일 없이 매끈한 몸통(BufferGeometry)·지느러미·캔버스 텍스처로 만든다.
// 모든 어종은 등·가슴·배·뒷·꼬리지느러미를 갖추고, 스스로 유영 애니메이션을 돌린다.
import * as THREE from '../vendor/three.module.js';
import { maxAnisotropy } from './textures.js';
import { mergeRigid, protectAnimated } from './optimize.js';
import { buildFishV2, setFishFallback } from './fish-models.js?v=29';

const TAU = Math.PI * 2;
const ANISO = () => Math.min(16, maxAnisotropy());

/* ────────────────────────────── 공용 재질/지오메트리 ────────────────────────────── */
const geoCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) {
    const g = make();
    g.userData.shared = true;
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}
const sphereGeo = () => geo('sphere', () => new THREE.SphereGeometry(1, 20, 14));
const sphereLo = () => geo('sphereLo', () => new THREE.SphereGeometry(1, 12, 9));
const cylGeo = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 12));
const coneGeo = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 12));
const boxGeo = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const planeGeo = () => geo('plane', () => new THREE.PlaneGeometry(1, 1));

export function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...extra });
}
export function basicMat(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, ...extra });
}

export function shade(hex, k) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * k)));
  return `#${c.getHexString()}`;
}

/* ────────────────────────────── 몸통 텍스처 ────────────────────────────── */
const texCache = new Map();
function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return cv;
}

// 몸통 무늬: x = 몸 길이 방향, y = 등(0) → 배(1)
// hi=true 면 손에 든 모습처럼 화면 가까이 볼 때 쓰는 고해상도(1024×512) 텍스처를 만든다.
export function patternTexture(m, { hi = false } = {}) {
  const key = [m.color, m.belly, m.pattern, m.patternColor, m.glow || 0, m.kind || 'fish', hi ? 'hi' : ''].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const W = hi ? 1024 : 512, H = hi ? 512 : 256;
  const K = (W / 512) * (W / 512);
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const base = new THREE.Color(m.color);
  const belly = new THREE.Color(m.belly || shade(m.color, 1.3));
  const dark = new THREE.Color(m.color).multiplyScalar(0.72);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `#${dark.getHexString()}`);
  g.addColorStop(0.30, m.color);
  g.addColorStop(0.62, m.color);
  g.addColorStop(0.82, `#${belly.getHexString()}`);
  g.addColorStop(1, `#${belly.clone().multiplyScalar(0.94).getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 미세한 비늘 윤기
  ctx.globalAlpha = 0.10;
  for (let i = 0; i < 260 * K; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
    ctx.beginPath(); ctx.ellipse(x, y, 5 + Math.random() * 10, 2 + Math.random() * 3, 0, 0, TAU); ctx.fill();
  }
  // 고운 비늘 결 (수조·손에 든 모습 가까이서도 비늘이 살아 보이게)
  ctx.globalAlpha = 0.07;
  for (let i = 0; i < 1500 * K; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    ctx.strokeStyle = i % 3 ? '#ffffff' : '#000000';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + Math.random() * 4, 1 + Math.random() * 1.6, 0, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const pc = m.patternColor || '#ffffff';
  const pattern = m.pattern || 'none';
  if (pattern === 'stripes') {
    ctx.globalAlpha = 0.82;
    for (let i = 0; i < 7; i++) {
      const x = W * (0.09 + i * 0.135);
      const w = W * 0.028;
      const grad = ctx.createLinearGradient(x - w, 0, x + w, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, pc);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - w, H * 0.05, w * 2, H * 0.62);
    }
  } else if (pattern === 'bands') {
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = pc;
    for (const u of [0.10, 0.36, 0.62, 0.86]) {
      const x = W * u;
      ctx.beginPath();
      ctx.moveTo(x - W * 0.02, H * 0.02);
      ctx.quadraticCurveTo(x + W * 0.03, H * 0.4, x - W * 0.01, H * 0.9);
      ctx.lineTo(x + W * 0.045, H * 0.92);
      ctx.quadraticCurveTo(x + W * 0.09, H * 0.4, x + W * 0.04, H * 0.02);
      ctx.closePath(); ctx.fill();
    }
  } else if (pattern === 'spots') {
    let rnd = 3;
    const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
    for (let i = 0; i < 54; i++) {
      const x = rand() * W, y = rand() * H * 0.86;
      const r = 3 + rand() * 9;
      ctx.globalAlpha = 0.35 + rand() * 0.45;
      ctx.fillStyle = pc;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.25, r * 0.85, 0, 0, TAU); ctx.fill();
    }
  } else if (pattern === 'scales') {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = pc;
    ctx.lineWidth = 2;
    for (let y = H * 0.06; y < H * 0.82; y += H * 0.075) {
      const row = Math.round(y / (H * 0.075));
      for (let x = (row % 2 ? 0 : 14); x < W; x += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 15, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#ffffff';
    for (let y = H * 0.06; y < H * 0.82; y += H * 0.075) {
      const row = Math.round(y / (H * 0.075));
      for (let x = (row % 2 ? 0 : 14); x < W; x += 28) {
        ctx.beginPath();
        ctx.arc(x - 1, y - 1.5, 15, 0.22 * Math.PI, 0.78 * Math.PI);
        ctx.stroke();
      }
    }
  } else if (pattern === 'grad') {
    const gg = ctx.createLinearGradient(0, 0, 0, H * 0.75);
    gg.addColorStop(0, pc);
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, W, H * 0.75);
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 1;
  // 등 윗부분 어둡게 (입체감)
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.22);
  top.addColorStop(0, 'rgba(0,0,0,0.30)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, H * 0.22);

  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  if (hi) tex.userData.ephemeral = true;   // 들기 뷰에서 내려놓을 때 정리한다
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = ANISO();
  if (!hi) texCache.set(key, tex);   // 고해상도(들기용)는 캐시하지 않고 내려놓을 때 정리한다
  return tex;
}

// 등딱지(갑각) 무늬 — 위에서 내려다본 평면 UV 로 입힌다.
// 가운데가 짙고 가장자리로 갈수록 밝아지는 꽃게 특유의 테두리 + 점무늬.
function carapaceTexture(m, { hi = false } = {}) {
  const key = ['carapace', m.color, m.belly, m.patternColor, hi ? 'hi' : ''].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const S = hi ? 1024 : 512;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const belly = m.belly || '#ffd9b8';
  const pat = m.patternColor || shade(m.color, 0.72);
  let seed = 20261214;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // 바탕: 등딱지 전체를 덮는 짙은 주홍 바탕 (가장자리만 얇게 밝은 테를 둔다)
  ctx.fillStyle = shade(m.color, 0.80);
  ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.10, S * 0.5, S * 0.5, S * 0.50);
  g.addColorStop(0, shade(m.color, 0.98));
  g.addColorStop(0.55, shade(m.color, 0.82));
  g.addColorStop(0.86, shade(m.color, 0.70));
  g.addColorStop(1, shade(m.color, 0.62));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // 꽃게 특유의 얼룩 — 짙은 반점과 밝은 반점이 섞인 대리석 무늬 (방향성 없이 흩뿌린다)
  for (let i = 0; i < 190; i++) {
    const x = rnd() * S, y = rnd() * S;
    const rr = (5 + rnd() * 22) * (S / 512);
    ctx.globalAlpha = 0.08 + rnd() * 0.18;
    ctx.fillStyle = pat;
    ctx.beginPath();
    ctx.ellipse(x, y, rr * (0.6 + rnd() * 0.9), rr * (0.4 + rnd() * 0.7), rnd() * TAU, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 150; i++) {
    const x = rnd() * S, y = rnd() * S;
    ctx.globalAlpha = 0.06 + rnd() * 0.16;
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.arc(x, y, (1.2 + rnd() * 3.8) * (S / 512), 0, TAU);
    ctx.fill();
  }

  // 가장자리의 얇은 어두운 홈 (갑각 끝선)
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = shade(m.color, 0.42);
  ctx.lineWidth = S * 0.008;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.5, S * 0.470, S * 0.466, 0, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  if (hi) tex.userData.ephemeral = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = ANISO();
  if (!hi) texCache.set(key, tex);
  return tex;
}

// 지느러미 살(rays) 텍스처
function finTexture(color) {
  const key = 'fin:' + color;
  if (texCache.has(key)) return texCache.get(key);
  const W = 128, H = 128;
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const base = new THREE.Color(color);
  const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  const dark = base.clone().multiplyScalar(0.68);
  const g = ctx.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, `#${dark.getHexString()}`);
  g.addColorStop(0.5, `#${base.getHexString()}`);
  g.addColorStop(1, `#${light.getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  for (let i = 0; i < 16; i++) {
    const x = (i / 15) * W;
    ctx.lineWidth = 1 + (i % 3) * 0.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 + (x - W / 2) * 0.24, H);
    ctx.quadraticCurveTo(x * 0.9 + W * 0.05, H * 0.55, x, 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  for (let i = 0; i < 10; i++) {
    const y = H * (0.1 + i * 0.09);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y + 2); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = ANISO();
  texCache.set(key, tex);
  return tex;
}

/* ────────────────────────────── 몸통 지오메트리 ────────────────────────────── */
// 매끈한 유선형 몸통: 꼬리(t=0)에서 코(t=1)까지 타원 단면을 부드럽게 이어 붙인다.
function bodyGeometry({ L = 1, H = 0.36, W = 0.26, segments = 26, radial = 22, head = 0.24, tailW = 0.2, belly = 0.92, arch = 0.04, dorsal = 0.08 } = {}) {
  const pos = [], uv = [], idx = [];
  const profile = (t) => {
    // 코끝 둥글게
    let headK = 1;
    if (t > 1 - head) {
      const k = (t - (1 - head)) / head;
      headK = Math.max(0.20, Math.sqrt(Math.max(0, 1 - k * k * 0.94)));
    }
    // 꼬리 자루
    let tailK = 1;
    if (t < 0.34) {
      const k = t / 0.34;
      tailK = tailW + (1 - tailW) * Math.pow(k, 0.62);
    }
    return headK * tailK;
  };
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = (t - 0.5) * L;
    const p = profile(t);
    const ry = H * 0.5 * p;
    const rz = W * 0.5 * p;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      const sy = Math.sin(a);
      const sz = Math.cos(a);
      // 등은 살짝 솟고 배는 납작하게
      const y = sy * ry * (sy > 0 ? 1 + dorsal : belly);
      const z = sz * rz;
      pos.push(x, y + (t - 0.5) * arch * L * 0.2, z);
      // u: 몸 길이, v: 등(0) → 배(1)
      uv.push(t, 1 - (sy + 1) * 0.5);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // 코·꼬리 캡
  const nose = pos.length / 3;
  pos.push(L * 0.5, (0.5 - 0.5) * arch * L * 0.2, 0); uv.push(1, 0.5);
  const tail = nose + 1;
  pos.push(-L * 0.5, 0, 0); uv.push(0, 0.5);
  const last = segments * (radial + 1);
  for (let j = 0; j < radial; j++) {
    idx.push(last + j, nose, last + j + 1);
    idx.push(tail, j, j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 뱀형(장어·고래) — 꼬리에서 코까지 길게 이어지는 몸통
function serpentGeometry(L, H, W, { rings = 24, radial = 20, head = 0.8 } = {}) {
  const pos = [], uv = [], idx = [];
  const prof = (t) => (t < head
    ? 0.10 + 0.90 * Math.pow(Math.max(0, t) / head, 0.66)
    : 1 - 0.30 * Math.pow((t - head) / Math.max(1e-4, 1 - head), 1.8));
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const x = (t - 0.5) * L;
    const f = prof(t);
    const ry = H * 0.5 * f;
    const rz = W * 0.5 * f;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      pos.push(x, Math.sin(a) * ry, Math.cos(a) * rz);
      uv.push(t, 1 - (Math.sin(a) + 1) * 0.5);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ────────────────────────────── 지느러미 ────────────────────────────── */
// 부드러운 곡선 윤곽의 지느러미 판
function finMesh(points, material, { curve = 0.35 } = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i];
    if (i < points.length - 1) {
      const [nx, ny] = points[i + 1];
      shape.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 8);
  const m = new THREE.Mesh(g, material);
  m.castShadow = false;
  return m;
}

function tailShape(kind, size = 1) {
  const s = size;
  switch (kind) {
    case 'fork':
      return [[0, 0], [-0.26 * s, 0.24 * s], [-0.44 * s, 0.30 * s], [-0.24 * s, 0.03 * s], [-0.24 * s, -0.03 * s], [-0.44 * s, -0.30 * s], [-0.26 * s, -0.24 * s]];
    case 'crescent':
      return [[0, 0], [-0.28 * s, 0.28 * s], [-0.52 * s, 0.36 * s], [-0.28 * s, 0.05 * s], [-0.28 * s, -0.05 * s], [-0.52 * s, -0.36 * s], [-0.28 * s, -0.28 * s]];
    case 'round':
      return [[0, 0.03], [-0.14 * s, 0.22 * s], [-0.32 * s, 0.24 * s], [-0.42 * s, 0.0], [-0.32 * s, -0.24 * s], [-0.14 * s, -0.22 * s], [0, -0.03]];
    case 'sail':
      return [[0, 0], [-0.18 * s, 0.28 * s], [-0.40 * s, 0.46 * s], [-0.58 * s, 0.26 * s], [-0.50 * s, 0.0], [-0.58 * s, -0.26 * s], [-0.40 * s, -0.46 * s], [-0.18 * s, -0.28 * s]];
    case 'none':
      return null;
    case 'fan':
    default:
      return [[0, 0.03], [-0.15 * s, 0.26 * s], [-0.30 * s, 0.31 * s], [-0.38 * s, 0.0], [-0.30 * s, -0.31 * s], [-0.15 * s, -0.26 * s], [0, -0.03]];
  }
}

function flukeShape(size = 1) {
  const s = size;
  // 가로 꼬리 (고래·범고래) — XY 평면을 나중에 눕힌다
  return [[0, 0], [-0.34 * s, 0.30 * s], [-0.62 * s, 0.34 * s], [-0.40 * s, 0.02 * s], [-0.62 * s, -0.34 * s], [-0.34 * s, -0.30 * s]];
}

/* ────────────────────────────── 물고기 본체 ────────────────────────────── */
function buildFishLegacy(def, { silhouette = false, hiRes = false } = {}) {
  const m = def.model || {};
  const group = new THREE.Group();
  const anims = [];
  const glow = m.glow || 0;
  let customEyes = false;

  const bodyTex = silhouette ? null : patternTexture(m, { hi: hiRes });
  const bodyMat = silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.5, depthWrite: false })
    : new THREE.MeshStandardMaterial({
      map: bodyTex,
      color: bodyTex ? 0xffffff : m.color,
      roughness: 0.40,
      metalness: 0.12,
      emissive: new THREE.Color(m.color),
      emissiveIntensity: glow * 0.6,
      envMapIntensity: 0.7,
    });
  const finBase = m.fin || m.color;
  const finTex = silhouette ? null : finTexture(finBase);
  const finMat = silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({
      map: finTex,
      color: finTex ? 0xffffff : finBase,
      roughness: 0.5,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: true,
      emissive: new THREE.Color(finBase),
      emissiveIntensity: glow * 0.4,
      envMapIntensity: 0.5,
    });
  const finSoft = silhouette
    ? finMat
    : new THREE.MeshStandardMaterial({
      color: finBase, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.72,
      side: THREE.DoubleSide, emissive: new THREE.Color(finBase), emissiveIntensity: glow * 0.35,
    });

  const kind = m.kind || 'fish';
  const L = m.len || 1;
  const Hh = m.height || 0.35;
  const Ww = m.width || 0.26;
  const tailSize = m.tailSize || 1;

  const body = new THREE.Group();
  group.add(body);

  const eyeWhite = silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0xf7fbff);
  const eyeBlack = silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0x14181c);
  const glintMat = silhouette ? eyeBlack : basicMat(0xffffff);

  let noseX = L * 0.5;

  const addEyes = (x, y, z, size, spread = 1) => {
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(sphereLo(), eyeWhite);
      w.scale.setScalar(size);
      w.position.set(x, y, side * z);
      body.add(w);
      const p = new THREE.Mesh(sphereLo(), eyeBlack);
      p.scale.setScalar(size * 0.55);
      p.position.set(x + size * 0.45, y + size * 0.05, side * (z + size * 0.5));
      body.add(p);
      if (!silhouette) {
        const gl = new THREE.Mesh(sphereLo(), glintMat);
        gl.scale.setScalar(size * 0.2);
        gl.position.set(x + size * 0.62, y + size * 0.35, side * (z + size * 0.62));
        body.add(gl);
      }
    }
    customEyes = true;
  };

  // 공통 지느러미 부착 헬퍼
  const addCaudal = (shapeKind, size = tailSize, opts = {}) => {
    const pts = tailShape(shapeKind, size);
    if (!pts) return null;
    const t = finMesh(pts, opts.soft ? finSoft : finMat);
    t.scale.set(L * (opts.scaleX || 0.9), Hh * (opts.scaleY || 1.75), 1);
    t.position.set(-L * (opts.at || 0.47), opts.y || 0, 0);
    body.add(t);
    anims.push((tt) => { t.rotation.y = Math.sin(tt * 3.1 + 0.4) * 0.40; });
    return t;
  };
  const addDorsal = (type = 'small', at = 0, hScale = 1) => {
    let pts;
    if (type === 'shark') pts = [[0.15, 0], [-0.02, 0.34], [-0.16, 0.30], [-0.20, 0.02]];
    else if (type === 'sail') pts = [[0.30, 0], [0.02, 0.46], [-0.26, 0.40], [-0.40, 0.10], [-0.36, 0]];
    else if (type === 'large') pts = [[0.20, 0], [0.02, 0.28], [-0.24, 0.22], [-0.30, 0.02]];
    else if (type === 'ridge') pts = [[0.40, 0], [0.05, 0.16], [-0.42, 0.14], [-0.46, 0.0]];
    else if (type === 'hump') pts = [[0.10, 0], [-0.02, 0.12], [-0.26, 0.10], [-0.24, 0.0]];
    else pts = [[0.12, 0], [0.0, 0.17], [-0.18, 0.14], [-0.22, 0.0]];
    const d = finMesh(pts, finMat);
    d.scale.set(L * 0.5, Hh * 1.9 * hScale, 1);
    d.position.set(at, Hh * 0.47, 0);
    body.add(d);
    anims.push((tt) => { d.rotation.z = Math.sin(tt * 2.2) * 0.05; });
    return d;
  };
  const addPectorals = (x = L * 0.16, y = -Hh * 0.10, z = Ww * 0.4, size = 1, kindOf = 'normal') => {
    for (const side of [-1, 1]) {
      const pts = kindOf === 'long'
        ? [[0, 0.06], [-0.30, 0.22], [-0.72, 0.10], [-0.55, -0.04], [-0.2, -0.08]]
        : [[0, 0.07], [-0.20, 0.09], [-0.30, -0.02], [-0.16, -0.10], [0.02, -0.05]];
      const p = finMesh(pts, finSoft);
      p.scale.set(L * 0.48 * size, Hh * 1.35 * size, 1);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = side * 0.55;
      p.position.set(x, y, side * z);
      body.add(p);
      anims.push((tt) => { p.rotation.y = Math.sin(tt * 3.4 + side * 1.2) * 0.30; });
    }
  };
  const addPelvics = (x = L * 0.06, y = -Hh * 0.42, z = Ww * 0.22, size = 1) => {
    for (const side of [-1, 1]) {
      const p = finMesh([[0, 0], [-0.12, 0.02], [-0.22, -0.14], [-0.06, -0.16]], finSoft);
      p.scale.set(L * 0.34 * size, Hh * 1.5 * size, 1);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = side * 0.25;
      p.position.set(x, y, side * z);
      body.add(p);
      anims.push((tt) => { p.rotation.y = Math.sin(tt * 3 + side * 0.6) * 0.18; });
    }
  };
  const addAnal = (x = -L * 0.16, size = 1) => {
    const a = finMesh([[0.12, 0], [-0.02, -0.18], [-0.20, -0.14], [-0.18, 0.0]], finSoft);
    a.scale.set(L * 0.34 * size, Hh * 1.6 * size, 1);
    a.position.set(x, -Hh * 0.44, 0);
    body.add(a);
    anims.push((tt) => { a.rotation.z = Math.sin(tt * 2.6) * 0.05; });
  };
  const addGills = (x = L * 0.26) => {
    if (silhouette) return;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const g = new THREE.Mesh(boxGeo(), mat(shade(m.color, 0.72), { roughness: 0.6 }));
        g.scale.set(L * 0.012, Hh * 0.30, Ww * 0.012);
        g.position.set(x - i * L * 0.035, -Hh * 0.02, side * Ww * 0.485);
        body.add(g);
      }
    }
  };
  const addLateral = (y = Hh * 0.06) => {
    if (silhouette) return;
    const line = new THREE.Mesh(boxGeo(), basicMat(shade(m.color, 0.62)));
    line.scale.set(L * 0.62, Hh * 0.014, Ww * 0.02);
    line.position.set(-L * 0.02, y, Ww * 0.49);
    body.add(line);
    const line2 = line.clone();
    line2.position.z = -Ww * 0.49;
    body.add(line2);
  };
  const addMouth = (x, y, w = 0.05) => {
    if (silhouette) return;
    const mm = new THREE.Mesh(new THREE.TorusGeometry(w * L, w * L * 0.14, 5, 12, Math.PI * 0.9), mat(shade(m.color, 0.55), { roughness: 0.8 }));
    mm.position.set(x, y, 0);
    mm.rotation.set(Math.PI / 2, 0, Math.PI * 0.05);
    mm.scale.set(1, 0.5, 1);
    body.add(mm);
  };

  if (kind === 'ray') {
    // 가오리 — 매끈한 마름모 몸 + 큰 날개지느러미 + 긴 꼬리
    const b = new THREE.Mesh(bodyGeometry({ L: L * 1.1, H: Hh * 1.25, W: Ww * 1.1, segments: 20, radial: 20, head: 0.3, tailW: 0.12 }), bodyMat);
    b.scale.set(0.94, 1, 0.9);
    body.add(b);
    for (const side of [-1, 1]) {
      const wingShape = [[0, 0.02], [-L * 0.10, side * Ww * 0.52], [-L * 0.30, side * Ww * 0.98], [-L * 0.52, side * Ww * 0.78],
        [-L * 0.52, side * Ww * 0.34], [-L * 0.24, side * Ww * 0.10]];
      const wing = finMesh(wingShape.map(([x, z]) => [x, z]), finSoft, { curve: 0.5 });
      wing.rotation.x = -Math.PI / 2;
      wing.position.set(L * 0.16, 0.01, 0);
      wing.userData.side = side;
      body.add(wing);
      anims.push((t) => { wing.rotation.z = side * Math.sin(t * 1.9 + side * 0.3) * 0.34; });
      // 배지느러미
      const pel = finMesh([[0, 0], [-0.1, -0.05], [-0.2, -0.16], [-0.05, -0.12]], finSoft);
      pel.scale.set(L * 0.3, Hh * 0.9, 1);
      pel.rotation.x = -Math.PI / 2;
      pel.position.set(-L * 0.06, -Hh * 0.12, side * Ww * 0.18);
      body.add(pel);
    }
    // 꼬리 (채찍)
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * L, 0.035 * L, L * 1.0, 6), bodyMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-L * 0.55, 0.01, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.x = Math.sin(t * 2.2) * 0.10; });
    // 등 쪽 작은 지느러미
    const d = finMesh([[0.06, 0], [-0.02, 0.10], [-0.12, 0.06], [-0.10, 0]], finSoft);
    d.scale.set(L * 0.3, Hh * 0.9, 1);
    d.position.set(-L * 0.10, Hh * 0.16, 0);
    body.add(d);
    addEyes(L * 0.22, Hh * 0.22, Ww * 0.16, Math.max(0.02, Hh * 0.10));
    noseX = L * 0.42;
  } else if (kind === 'eel') {
    // 장어 — 긴 몸통 + 등·뒷지느러미가 꼬리까지 이어짐
    const mesh = new THREE.Mesh(serpentGeometry(L, Hh, Ww, { rings: 26, radial: 16, head: 0.9 }), bodyMat);
    body.add(mesh);
    const ridge = finMesh([[L * 0.30, 0], [-L * 0.46, 0], [-L * 0.46, 0.10], [-L * 0.3, 0.12], [L * 0.1, 0.10]], finSoft);
    ridge.position.set(0, Hh * 0.42, 0);
    body.add(ridge);
    const anal = finMesh([[L * 0.22, 0], [-L * 0.46, 0], [-L * 0.46, -0.09], [L * 0.1, -0.08]], finSoft);
    anal.position.set(0, -Hh * 0.42, 0);
    body.add(anal);
    const tail = finMesh(tailShape('fan', 0.5), finMat);
    tail.scale.set(L * 0.20, Hh * 2.0, 1);
    tail.position.set(-L * 0.50, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 3.4 - 1.2) * 0.42; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 3.4) * 0.09; });
    addPectorals(L * 0.24, -Hh * 0.05, Ww * 0.4, 0.55);
    addEyes(L * 0.38, Hh * 0.16, Ww * 0.36, Math.max(0.018, Hh * 0.16));
    addMouth(L * 0.49, -Hh * 0.02, 0.03);
    noseX = L * 0.52;
  } else if (kind === 'whale' || kind === 'orca') {
    // 고래·용왕 — 매끈한 거대 몸통 + 가로 꼬리 + 긴 가슴지느러미
    const isOrca = kind === 'orca';
    const mesh = new THREE.Mesh(serpentGeometry(L, Hh, Ww, { rings: 26, radial: 22, head: isOrca ? 0.86 : 0.8 }), bodyMat);
    body.add(mesh);
    if (isOrca) {
      const belly = new THREE.Mesh(bodyGeometry({ L: L * 0.8, H: Hh * 0.5, W: Ww * 0.94, segments: 20, radial: 16, head: 0.2, tailW: 0.3 }), mat(m.belly || '#ffffff', { roughness: 0.55 }));
      belly.position.set(L * 0.03, -Hh * 0.24, 0);
      belly.scale.set(1, 1, 1);
      body.add(belly);
      for (const side of [-1, 1]) {
        const patch = new THREE.Mesh(sphereLo(), mat(m.belly || '#ffffff', { roughness: 0.5 }));
        patch.scale.set(L * 0.10, Hh * 0.075, Ww * 0.10);
        patch.position.set(L * 0.34, Hh * 0.23, side * Ww * 0.38);
        body.add(patch);
      }
      addEyes(L * 0.40, Hh * 0.15, Ww * 0.40, Math.max(0.018, Hh * 0.055));
    } else {
      // 배의 세로 주름
      if (!silhouette) {
        for (let i = 0; i < 6; i++) {
          const pleat = new THREE.Mesh(boxGeo(), mat(shade(m.belly || m.color, 0.9), { roughness: 0.9 }));
          pleat.scale.set(L * 0.24, Hh * 0.012, Ww * 0.02);
          pleat.position.set(L * (0.14 - i * 0.02), -Hh * 0.40, (i - 2.5) * Ww * 0.10);
          body.add(pleat);
        }
        const blow = new THREE.Mesh(new THREE.CylinderGeometry(Ww * 0.05, Ww * 0.06, Hh * 0.05, 8), mat(shade(m.color, 0.7)));
        blow.position.set(L * 0.30, Hh * 0.44, 0);
        body.add(blow);
      }
      addEyes(L * 0.42, Hh * 0.12, Ww * 0.40, Math.max(0.018, Hh * 0.05));
    }
    // 가슴지느러미
    for (const side of [-1, 1]) {
      const p = finMesh([[0, 0.04], [-0.5, 0.3], [-1.15, 0.1], [-0.9, -0.06], [-0.3, -0.12]], finSoft);
      p.scale.set(L * (isOrca ? 0.5 : 0.62), Hh * (isOrca ? 0.9 : 1.15), 1);
      p.position.set(L * 0.2, -Hh * 0.14, side * Ww * 0.42);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = side * 0.5;
      body.add(p);
      anims.push((t) => { p.rotation.y = side * Math.sin(t * 1.4) * 0.14; });
    }
    // 등지느러미
    if (m.dorsal !== 'none') {
      if (isOrca) {
        const d = finMesh([[0.06, 0], [-0.02, 0.95], [-0.14, 0.9], [-0.16, 0.02]], finMat);
        d.scale.set(L * 0.25, Hh * 1.0, 1);
        d.position.set(-L * 0.01, Hh * 0.42, 0);
        d.rotation.z = 0.12;
        body.add(d);
      } else addDorsal(m.dorsal === 'small' ? 'small' : m.dorsal, -L * 0.05, 1.0);
    }
    // 가로 꼬리
    const fl = finMesh(flukeShape(tailSize), finMat);
    fl.scale.set(L * 0.34, Hh * 1.15, 1);
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(-L * 0.5, 0, 0);
    body.add(fl);
    anims.push((t) => { fl.rotation.z = Math.sin(t * 1.6 - 1.2) * 0.22; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.6) * 0.045; });
    noseX = L * 0.5;
  } else if (kind === 'kraken') {
    // 문어·크라켄 — 매끈한 머리 + 부드러운 다리
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.62, H: Hh * 1.05, W: Ww * 1.0, segments: 18, radial: 20, head: 0.34, tailW: 0.45 }), bodyMat);
    head.rotation.z = Math.PI / 2;
    head.position.set(L * 0.02, Hh * 0.62, 0);
    body.add(head);
    const mantle = new THREE.Mesh(sphereGeo(), bodyMat);
    mantle.scale.set(L * 0.20, Hh * 0.44, Ww * 0.40);
    mantle.position.set(L * 0.0, Hh * 1.10, 0);
    body.add(mantle);
    const tip = new THREE.Mesh(coneGeo(), bodyMat);
    tip.scale.set(Ww * 0.24, Hh * 0.32, Ww * 0.24);
    tip.position.set(L * 0.02, Hh * 1.52, 0);
    body.add(tip);
    anims.push((t) => { mantle.scale.y = Hh * 0.44 * (1 + Math.sin(t * 1.3) * 0.05); });
    const legs = m.legs || 8;
    const legScale = m.legScale || 1;
    for (let i = 0; i < legs; i++) {
      const a = (i / legs) * TAU;
      const leg = new THREE.Group();
      leg.rotation.order = 'YXZ';
      leg.position.set(L * 0.04, Hh * 0.22, 0);
      let parent = leg;
      for (let s = 0; s < 7; s++) {
        const joint = new THREE.Group();
        joint.position.y = -0.085 * L * legScale;
        const piece = new THREE.Mesh(cylGeo(), s > 4 ? finSoft : bodyMat);
        const r = 0.075 * L * (1 - s * 0.06);
        piece.scale.set(r, 0.20 * L * legScale, r);
        joint.add(piece);
        parent.add(joint);
        parent = joint;
        anims.push((t) => {
          joint.rotation.z = Math.sin(t * 2.0 + i * 0.8 + s * 0.6) * (0.10 + s * 0.012);
          joint.rotation.x = Math.cos(t * 1.6 + i * 0.5 + s * 0.45) * (0.08 + s * 0.01);
        });
      }
      leg.rotation.y = a;
      leg.rotation.x = 0.5 + (i % 3) * 0.10;
      body.add(leg);
    }
    if (m.extras?.includes('ears')) {
      for (const side of [-1, 1]) {
        const ear = finMesh([[0, 0], [-0.2, 0.4], [-0.5, 0.46], [-0.4, 0.06]], finSoft);
        ear.scale.set(L * 0.8, Hh * 0.8, 1);
        ear.position.set(L * 0.02, Hh * 1.0, side * Ww * 0.34);
        ear.rotation.y = side * 0.55;
        body.add(ear);
        anims.push((t) => { ear.rotation.z = side * Math.sin(t * 2.3 + side) * 0.22; });
      }
    }
    addEyes(L * 0.18, Hh * 0.70, Ww * 0.50, Math.max(0.02, 0.075 * L));
    noseX = L * 0.45;
  } else if (kind === 'squid') {
    // 오징어 — 매끈한 원뿔 몸통 + 삼각지느러미 + 다리
    const mantle = new THREE.Mesh(bodyGeometry({ L: L * 1.25, H: Hh * 0.95, W: Ww * 0.95, segments: 18, radial: 18, head: 0.28, tailW: 0.05 }), bodyMat);
    mantle.position.set(-L * 0.18, 0, 0);
    body.add(mantle);
    for (const side of [-1, 1]) {
      const fin = finMesh([[0, 0.02], [-0.30, 0.26], [-0.52, 0.06], [-0.30, -0.22]], finMat);
      fin.scale.set(L * 0.65, Hh * 1.4, 1);
      fin.position.set(-L * 0.44, 0, 0);
      fin.rotation.x = -Math.PI / 2;
      fin.rotation.z = side * 0.12;
      body.add(fin);
      anims.push((t) => { fin.rotation.z = side * (0.12 + Math.sin(t * 2.4) * 0.16); });
    }
    const head = new THREE.Mesh(sphereGeo(), bodyMat);
    head.scale.set(L * 0.17, Hh * 0.5, Ww * 0.5);
    head.position.set(L * 0.20, 0, 0);
    body.add(head);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const arm = new THREE.Mesh(cylGeo(), bodyMat);
      arm.scale.set(0.028 * L, 0.5 * L, 0.028 * L);
      arm.rotation.z = Math.PI / 2 + 0.12;
      arm.rotation.x = Math.cos(a) * 0.4;
      arm.rotation.y = Math.sin(a) * 0.4;
      arm.position.set(L * 0.45, -Hh * 0.04 + Math.cos(a) * Ww * 0.18, Math.sin(a) * Ww * 0.26);
      body.add(arm);
      anims.push((t) => { arm.rotation.y = Math.sin(t * 2.2 + i) * 0.26; });
    }
    for (const side of [-1, 1]) {
      const tent = new THREE.Mesh(cylGeo(), bodyMat);
      tent.scale.set(0.022 * L, 1.25 * L, 0.022 * L);
      tent.rotation.z = Math.PI / 2;
      tent.rotation.x = side * 0.28;
      tent.position.set(L * 0.9, -Hh * 0.08, side * Ww * 0.16);
      body.add(tent);
      const club = new THREE.Mesh(sphereLo(), finSoft);
      club.scale.set(0.055 * L, 0.05 * L, 0.045 * L);
      club.position.set(L * 1.55, -Hh * 0.08, side * Ww * 0.22);
      body.add(club);
      anims.push((t) => { tent.rotation.x = side * 0.28 + Math.sin(t * 1.5) * 0.14; });
    }
    addEyes(L * 0.26, Hh * 0.10, Ww * 0.42, Math.max(0.016, 0.062 * L));
    noseX = L * 0.42;
  } else if (kind === 'horse') {
    // 해마 — S자 몸 + 말린 꼬리 + 등·가슴지느러미
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(L * 0.18, Hh * 0.55, 0),
      new THREE.Vector3(L * 0.05, Hh * 0.25, 0),
      new THREE.Vector3(L * 0.10, -Hh * 0.02, 0),
      new THREE.Vector3(L * 0.02, -Hh * 0.35, 0),
      new THREE.Vector3(-L * 0.16, -Hh * 0.50, 0),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, Hh * 0.19, 10, false), bodyMat);
    body.add(tube);
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.32, H: Hh * 0.42, W: Ww * 0.72, segments: 12, radial: 14, head: 0.4 }), bodyMat);
    head.rotation.z = Math.PI / 2;
    head.position.set(L * 0.22, Hh * 0.58, 0);
    body.add(head);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(Hh * 0.055, Hh * 0.07, L * 0.22, 8), bodyMat);
    snout.rotation.z = Math.PI / 2;
    snout.position.set(L * 0.38, Hh * 0.52, 0);
    body.add(snout);
    const crown = finMesh([[0, 0], [-0.02, 0.2], [-0.14, 0.24], [-0.18, 0.04]], finSoft);
    crown.scale.set(L * 0.8, Hh * 0.9, 1);
    crown.position.set(L * 0.16, Hh * 0.72, 0);
    body.add(crown);
    const curl = new THREE.Mesh(new THREE.TorusGeometry(Hh * 0.13, Hh * 0.04, 6, 14, Math.PI * 1.5), bodyMat);
    curl.position.set(-L * 0.17, -Hh * 0.48, 0);
    curl.rotation.z = 0.6;
    body.add(curl);
    anims.push((t) => { curl.rotation.z = 0.6 + Math.sin(t * 2.1) * 0.12; });
    // 등지느러미 (등 중앙), 가슴지느러미, 배지느러미, 꼬리지느러미
    const d = finMesh([[0.14, 0], [0.0, 0.16], [-0.18, 0.10], [-0.18, 0]], finSoft);
    d.scale.set(L * 0.6, Hh * 0.8, 1);
    d.position.set(-L * 0.02, -Hh * 0.10, Ww * 0.10);
    d.rotation.y = 0.5;
    body.add(d);
    for (const side of [-1, 1]) {
      const p = finMesh([[0, 0.02], [-0.1, 0.1], [-0.2, 0.0], [-0.08, -0.06]], finSoft);
      p.scale.set(L * 0.45, Hh * 0.6, 1);
      p.position.set(L * 0.10, Hh * 0.18, side * Ww * 0.42);
      p.rotation.y = side * 0.5;
      body.add(p);
      anims.push((t) => { p.rotation.z = side * Math.sin(t * 4.2) * 0.3; });
    }
    const tail = finMesh(tailShape('fan', 0.6), finSoft);
    tail.scale.set(L * 0.22, Hh * 0.9, 1);
    tail.position.set(-L * 0.2, -Hh * 0.5, 0);
    body.add(tail);
    addEyes(L * 0.24, Hh * 0.6, Ww * 0.22, Math.max(0.012, 0.05 * L));
    noseX = L * 0.48;
  } else if (kind === 'crab') {
    // 꽃게 (Portunus trituberculatus) — 넓고 납작한 등딱지 + 양옆 가시 + 눈자루·더듬이
    // + 앞으로 뻗은 집게발 1쌍 + 걷는다리 3쌍 + 넓적한 헤엄다리 1쌍.
    // 물고기 몸통(유선형)을 돌려 쓰지 않고 갑각류 구조로 새로 만든다. 등은 +Y, 앞은 +X.
    const carL = L * 0.76;        // 등딱지 앞뒤 길이
    const carW = Ww * 1.20;       // 등딱지 좌우 폭 (넓적하게)
    const carH = Hh * 0.30;       // 등딱지 높이 (납작하게)
    const shellTex = silhouette ? null : carapaceTexture(m, { hi: hiRes });
    const shellMat = silhouette
      ? bodyMat
      : new THREE.MeshStandardMaterial({
        map: shellTex,
        color: shellTex ? 0xffffff : shade(m.color, 0.85),
        roughness: 0.56,
        metalness: 0.02,
        emissive: new THREE.Color(m.color),
        emissiveIntensity: glow * 0.4,
        envMapIntensity: 0.45,
      });
    // 수조의 밝은 조명 보정(brighten)을 받지 않게: 갑각이 하얗게 날아가지 않도록
    shellMat.userData = { ...(shellMat.userData || {}), noBrighten: true };
    const limbMat = silhouette
      ? bodyMat
      : new THREE.MeshStandardMaterial({
        color: shade(m.color, 0.86),
        roughness: 0.5,
        metalness: 0.02,
        emissive: new THREE.Color(m.color),
        emissiveIntensity: glow * 0.4,
        envMapIntensity: 0.5,
      });
    limbMat.userData = { ...(limbMat.userData || {}), noBrighten: true };
    const bellyMat = silhouette
      ? bodyMat
      : new THREE.MeshStandardMaterial({ color: shade(m.belly || '#ffd9b8', 0.86), roughness: 0.6, metalness: 0.0 });
    bellyMat.userData = { ...(bellyMat.userData || {}), noBrighten: true };

    // 등딱지 — 위에서 내려다본 UV(얼룩 무늬)로 덮은 납작한 둥근 천장 + 가장자리 옆벽
    const shellGeo = geo('crabShell', () => {
      const rings = 18, sectors = 52;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= rings; i++) {
        const r = Math.min(1, i / (rings - 2));
        // r<1: 둥근 천장, 마지막 두 줄은 가장자리에서 아래로 짧게 떨어지는 옆벽
        const y = i <= rings - 2 ? Math.pow(Math.max(0, 1 - Math.pow(r, 3)), 0.45) : -(i - (rings - 2)) * 0.09;
        for (let j = 0; j <= sectors; j++) {
          const a = (j / sectors) * TAU;
          const ca = Math.cos(a), sa = Math.sin(a);
          // 뒤쪽(-X)이 살짝 좁은 꽃게 갑각 실루엣
          const shape = 1 - 0.07 * Math.max(0, -ca);
          pos.push(ca * r * 0.5, y, sa * r * 0.5 * shape);
          uv.push(0.5 + ca * r * 0.48, 0.5 + sa * r * 0.48 * shape);
        }
      }
      for (let i = 0; i < rings; i++) {
        for (let j = 0; j < sectors; j++) {
          const a = i * (sectors + 1) + j;
          const b = a + sectors + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.scale.set(carL, carH, carW);
    body.add(shell);
    // 배갑 (등딱지 아래를 감추는 납작한 배) — 갑각 테 밖으로 튀어나오지 않게
    const bellyPlate = new THREE.Mesh(sphereLo(), bellyMat);
    bellyPlate.scale.set(carL * 0.40, carH * 0.30, carW * 0.40);
    bellyPlate.position.y = -carH * 0.24;
    body.add(bellyPlate);
    // 배마디 (꼬리판)
    if (!silhouette) {
      for (let i = 0; i < 3; i++) {
        const seg = new THREE.Mesh(boxGeo(), bellyMat);
        seg.scale.set(carL * 0.13, carH * 0.10, carW * (0.17 - i * 0.022));
        seg.position.set(-carL * (0.26 - i * 0.085), -carH * 0.46, 0);
        seg.rotation.z = 0.12;
        body.add(seg);
      }
    }

    // 가시 하나를 p에서 dir 방향으로 뻗는다
    const spikeAt = (p, dir, len, thick, material) => {
      const d = dir.clone().normalize();
      const sp = new THREE.Mesh(coneGeo(), material);
      sp.scale.set(thick, len, thick);
      sp.position.copy(p).addScaledVector(d, len * 0.5);
      sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      body.add(sp);
      return sp;
    };
    // 옆 가시 (앞에서 뒤로 5개씩, 맨 뒤 가시가 가장 길게 옆으로 뻗는다)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const ang = 0.52 + i * 0.30;
        const ex = Math.cos(ang);
        const ez = Math.sin(ang) * side;
        const p = new THREE.Vector3(ex * carL * 0.47, -carH * 0.10, ez * carW * 0.47);
        const dir = new THREE.Vector3(ex * 0.50, 0.10, ez);
        const len = L * (0.070 + i * 0.028 + (i === 4 ? 0.075 : 0));
        spikeAt(p, dir, len, L * 0.026, limbMat);
      }
    }
    // 이마니 (눈 사이 앞쪽 톱니 3개)
    for (let i = -1; i <= 1; i++) {
      const p = new THREE.Vector3(carL * 0.45, carH * 0.03, i * carW * 0.11);
      spikeAt(p, new THREE.Vector3(1, 0.18, i * 0.35), L * 0.075, L * 0.022, limbMat);
    }

    // 눈자루 — 앞 가장자리 위로 살짝 솟은 작은 두 눈 (집게눈)
    for (const side of [-1, 1]) {
      const eyeG = new THREE.Group();
      eyeG.position.set(carL * 0.455, carH * 0.10, side * carW * 0.10);
      eyeG.rotation.z = -0.30;
      eyeG.rotation.x = side * -0.20;
      body.add(eyeG);
      const stalk = new THREE.Mesh(cylGeo(), limbMat);
      stalk.scale.set(L * 0.011, L * 0.10, L * 0.011);
      stalk.position.y = L * 0.05;
      eyeG.add(stalk);
      const ball = new THREE.Mesh(sphereLo(), eyeBlack);
      ball.scale.setScalar(L * 0.026);
      ball.position.y = L * 0.102;
      eyeG.add(ball);
      if (!silhouette) {
        const glint = new THREE.Mesh(sphereLo(), glintMat);
        glint.scale.setScalar(L * 0.008);
        glint.position.set(L * 0.012, L * 0.112, side * L * 0.012);
        eyeG.add(glint);
      }
      anims.push((t) => { eyeG.rotation.z = -0.30 + Math.sin(t * 1.3 + side) * 0.07; });
    }

    // 더듬이 — 앞쪽으로 길게 뻗은 한 쌍 + 짧은 한 쌍
    for (const side of [-1, 1]) {
      for (const [lenK, tilt, thin] of [[0.46, 0.40, 0.0055], [0.24, 0.62, 0.0042]]) {
        const antG = new THREE.Group();
        antG.position.set(carL * 0.36, carH * 0.12, side * carW * 0.27);
        antG.rotation.set(side * 0.38, 0, -1.18 + tilt * 0.18);
        body.add(antG);
        const ant = new THREE.Mesh(cylGeo(), silhouette ? bodyMat : finSoft);
        ant.scale.set(L * thin, L * lenK, L * thin);
        ant.position.y = L * lenK * 0.5;
        antG.add(ant);
        const base = -1.18 + tilt * 0.18;
        anims.push((t) => {
          antG.rotation.z = base + Math.sin(t * 1.7 + side + lenK * 4) * 0.07;
          antG.rotation.x = side * (0.38 + Math.sin(t * 1.1 + side) * 0.05);
        });
      }
    }

    const segGeo = () => geo('crabSeg', () => new THREE.CylinderGeometry(0.80, 1, 1, 10));

    // 집게발 (앞다리) — 위팔 → 팔꿈치 → 손바닥 → 집게 두 손가락
    for (const side of [-1, 1]) {
      const clawRoot = new THREE.Group();
      clawRoot.position.set(carL * 0.26, carH * 0.10, side * carW * 0.36);
      clawRoot.rotation.y = -side * 0.62;
      body.add(clawRoot);
      const merus = new THREE.Mesh(segGeo(), limbMat);
      merus.scale.set(L * 0.052, L * 0.20, L * 0.052);
      merus.rotation.z = -Math.PI / 2;
      merus.position.x = L * 0.10;
      clawRoot.add(merus);
      const joint1 = new THREE.Mesh(sphereLo(), limbMat);
      joint1.scale.setScalar(L * 0.055);
      joint1.position.x = L * 0.20;
      clawRoot.add(joint1);

      const elbow = new THREE.Group();
      elbow.position.x = L * 0.20;
      elbow.rotation.z = 0.26;
      elbow.rotation.y = side * 0.45;
      clawRoot.add(elbow);
      const carpus = new THREE.Mesh(segGeo(), limbMat);
      carpus.scale.set(L * 0.062, L * 0.14, L * 0.062);
      carpus.rotation.z = -Math.PI / 2;
      carpus.position.x = L * 0.07;
      elbow.add(carpus);
      const joint2 = new THREE.Mesh(sphereLo(), limbMat);
      joint2.scale.setScalar(L * 0.064);
      joint2.position.x = L * 0.14;
      elbow.add(joint2);

      const palm = new THREE.Group();
      palm.position.x = L * 0.14;
      palm.rotation.z = -0.20;
      elbow.add(palm);
      // 손바닥 — 납작하고 두툼한 집게 몸통
      const palmMesh = new THREE.Mesh(sphereGeo(), limbMat);
      palmMesh.scale.set(L * 0.185, L * 0.072, L * 0.082);
      palmMesh.position.x = L * 0.12;
      palm.add(palmMesh);
      if (!silhouette) {
        // 손바닥 위쪽 능선 (집게의 두툼한 등)
        for (let i = 0; i < 2; i++) {
          const ridge = new THREE.Mesh(sphereLo(), limbMat);
          ridge.scale.set(L * 0.055, L * 0.010, L * 0.026);
          ridge.position.set(L * (0.08 + i * 0.075), L * 0.058, 0);
          palm.add(ridge);
        }
      }
      // 고정 손가락 (아래쪽 집게)
      const fixed = new THREE.Mesh(coneGeo(), limbMat);
      fixed.scale.set(L * 0.034, L * 0.145, L * 0.028);
      fixed.rotation.z = -Math.PI / 2 - 0.18;
      fixed.position.set(L * 0.300, -L * 0.022, 0);
      palm.add(fixed);
      // 움직이는 손가락 (위쪽 집게) — 벌렸다 오므린다
      const dactyl = new THREE.Group();
      dactyl.position.set(L * 0.235, L * 0.042, 0);
      palm.add(dactyl);
      const dactylBase = new THREE.Mesh(sphereLo(), limbMat);
      dactylBase.scale.setScalar(L * 0.030);
      dactyl.add(dactylBase);
      const dactylMesh = new THREE.Mesh(coneGeo(), limbMat);
      dactylMesh.scale.set(L * 0.026, L * 0.135, L * 0.022);
      dactylMesh.rotation.z = -Math.PI / 2 - 0.30;
      dactylMesh.position.x = L * 0.070;
      dactyl.add(dactylMesh);
      anims.push((t) => {
        const open = 0.5 + 0.5 * Math.sin(t * 1.5 + side * 1.7);
        dactyl.rotation.z = 0.04 + open * 0.26;
      });
      anims.push((t) => {
        clawRoot.rotation.z = Math.sin(t * 0.85 + side * 1.1) * 0.10;
        clawRoot.rotation.y = -side * (0.62 + Math.sin(t * 0.65 + side) * 0.07);
      });
    }

    // 걷는다리 3쌍 — 위팔·무릎·발끝 세 마디, 갑각 열에서 아치를 그리고 발끝이 바닥을 짚는다
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const root = new THREE.Group();
        root.position.set(carL * (0.22 - i * 0.20), -carH * 0.22, side * carW * 0.46);
        root.rotation.y = -side * (0.34 + i * 0.24);
        body.add(root);
        const hip = new THREE.Mesh(sphereLo(), limbMat);
        hip.scale.setScalar(L * 0.036);
        root.add(hip);
        const merus = new THREE.Group();
        merus.rotation.z = 0.38;
        root.add(merus);
        const m1 = new THREE.Mesh(cylGeo(), limbMat);
        m1.scale.set(L * 0.033, L * 0.28, L * 0.033);
        m1.rotation.z = -Math.PI / 2;
        m1.position.x = L * 0.14;
        merus.add(m1);
        const knee = new THREE.Group();
        knee.position.x = L * 0.28;
        knee.rotation.z = -1.05;
        merus.add(knee);
        const kneeJoint = new THREE.Mesh(sphereLo(), limbMat);
        kneeJoint.scale.setScalar(L * 0.031);
        knee.add(kneeJoint);
        const m2 = new THREE.Mesh(cylGeo(), limbMat);
        m2.scale.set(L * 0.026, L * 0.28, L * 0.026);
        m2.rotation.z = -Math.PI / 2;
        m2.position.x = L * 0.14;
        knee.add(m2);
        const ankle = new THREE.Group();
        ankle.position.x = L * 0.28;
        ankle.rotation.z = -0.55;
        knee.add(ankle);
        const ankleJoint = new THREE.Mesh(sphereLo(), limbMat);
        ankleJoint.scale.setScalar(L * 0.024);
        ankle.add(ankleJoint);
        const tip = new THREE.Mesh(coneGeo(), limbMat);
        tip.scale.set(L * 0.023, L * 0.18, L * 0.023);
        tip.rotation.z = -Math.PI / 2;
        tip.position.x = L * 0.09;
        ankle.add(tip);
        anims.push((t) => {
          const ph = i * 1.05 + (side > 0 ? 0 : Math.PI);
          root.rotation.z = Math.sin(t * 2.2 + ph) * 0.10;
          knee.rotation.z = -1.05 + Math.sin(t * 2.2 + ph + 0.55) * 0.13;
        });
      }
    }

    // 헤엄다리 (맨 뒤 넓적한 다리) — 물속에서 부채처럼 젓는다
    for (const side of [-1, 1]) {
      const sw = new THREE.Group();
      sw.position.set(-carL * 0.34, -carH * 0.12, side * carW * 0.40);
      sw.rotation.y = -side * 1.28;
      sw.rotation.z = -0.05;
      body.add(sw);
      const swCyl = new THREE.Mesh(cylGeo(), limbMat);
      swCyl.scale.set(L * 0.028, L * 0.18, L * 0.028);
      swCyl.rotation.z = -Math.PI / 2;
      swCyl.position.x = L * 0.09;
      sw.add(swCyl);
      const swJoint = new THREE.Mesh(sphereLo(), limbMat);
      swJoint.scale.setScalar(L * 0.030);
      swJoint.position.x = L * 0.18;
      sw.add(swJoint);
      // 넓적한 날개 모양 마지막 마디 (헤엄다리)
      const paddle = new THREE.Mesh(sphereLo(), silhouette ? finMat : finSoft);
      paddle.scale.set(L * 0.115, L * 0.014, L * 0.070);
      paddle.position.set(L * 0.29, -L * 0.006, 0);
      paddle.rotation.z = -0.18;
      sw.add(paddle);
      anims.push((t) => {
        const ph = side > 0 ? 0 : Math.PI;
        sw.rotation.z = -0.05 + Math.sin(t * 5.0 + ph) * 0.20;
        paddle.rotation.x = Math.sin(t * 5.0 + ph + 0.45) * 0.40;
      });
    }
    customEyes = true;
    noseX = L * 0.82;
  } else if (kind === 'shrimp') {
    // 새우 — 마디진 몸 + 긴 더듬이 + 부채꼬리 + 헤엄다리
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(bodyGeometry({ L: L * 0.3, H: Hh * 0.9, W: Ww * 0.9, segments: 8, radial: 10, head: 0.3, tailW: 0.6 }), bodyMat);
      const k = 1 - i * 0.12;
      seg.scale.set(k, k, k);
      seg.position.set(L * (0.26 - i * 0.11), -Hh * 0.05 - i * 0.015, 0);
      body.add(seg);
    }
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.4, H: Hh * 1.1, W: Ww * 1.05, segments: 10, radial: 12, head: 0.5, tailW: 0.7 }), bodyMat);
    head.rotation.z = Math.PI / 2;
    head.position.set(L * 0.33, Hh * 0.02, 0);
    body.add(head);
    const rostrum = new THREE.Mesh(coneGeo(), finSoft);
    rostrum.scale.set(0.03 * L, 0.26 * L, 0.03 * L);
    rostrum.rotation.z = -Math.PI / 2;
    rostrum.position.set(L * 0.56, Hh * 0.12, 0);
    body.add(rostrum);
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(cylGeo(), finSoft);
      ant.scale.set(0.01 * L, 0.9 * L, 0.01 * L);
      ant.rotation.z = Math.PI / 2 - 0.22;
      ant.rotation.x = side * 0.3;
      ant.position.set(L * 0.5, Hh * 0.2, side * Ww * 0.12);
      body.add(ant);
      anims.push((t) => { ant.rotation.x = side * 0.3 + Math.sin(t * 2.4 + side) * 0.12; });
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Mesh(cylGeo(), finSoft);
        leg.scale.set(0.009 * L, 0.2 * L, 0.009 * L);
        leg.position.set(L * (0.26 - i * 0.09), -Hh * 0.45, side * Ww * 0.28);
        leg.rotation.x = side * 0.5;
        body.add(leg);
        anims.push((t) => { leg.rotation.z = Math.sin(t * 5 + i + side) * 0.3; });
      }
    }
    const tail = finMesh(tailShape('fan', 0.55), finMat);
    tail.scale.set(L * 0.3, Hh * 1.1, 1);
    tail.position.set(-L * 0.40, -Hh * 0.12, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 4.4) * 0.4; });
    anims.push((t) => { body.rotation.z = Math.sin(t * 2.2) * 0.05; });
    addEyes(L * 0.4, Hh * 0.28, Ww * 0.28, 0.032 * L);
    noseX = L * 0.58;
  } else if (kind === 'blob') {
    // 블롭피쉬 — 젤리 같은 몸 + 작은 지느러미
    const blob = new THREE.Mesh(bodyGeometry({ L: L * 1.0, H: Hh * 1.25, W: Ww * 1.25, segments: 18, radial: 20, head: 0.4, tailW: 0.4 }), bodyMat);
    blob.scale.set(0.9, 0.9, 0.9);
    body.add(blob);
    const nose = new THREE.Mesh(sphereGeo(), bodyMat);
    nose.scale.set(L * 0.14, Hh * 0.16, Ww * 0.16);
    nose.position.set(L * 0.41, -Hh * 0.02, 0);
    body.add(nose);
    addMouth(L * 0.46, -Hh * 0.22, 0.06);
    addEyes(L * 0.30, Hh * 0.18, Ww * 0.34, Math.max(0.02, 0.055 * L));
    addCaudal('round', 0.9, { soft: true, scaleY: 2.0 });
    addDorsal('hump', -L * 0.02, 0.9);
    addPectorals(L * 0.12, -Hh * 0.2, Ww * 0.36, 0.7);
    addPelvics(L * 0.02, -Hh * 0.5, Ww * 0.2, 0.7);
    anims.push((t) => { body.rotation.z = Math.sin(t * 1.2) * 0.04; });
    noseX = L * 0.52;
  } else if (kind === 'croc') {
    // 악어 — 매끈한 주둥이·몸통·긴 꼬리·네 다리
    const torso = new THREE.Mesh(bodyGeometry({ L: L * 0.86, H: Hh * 1.05, W: Ww * 1.15, segments: 20, radial: 18, head: 0.3, tailW: 0.45 }), bodyMat);
    torso.position.set(-L * 0.08, 0, 0);
    body.add(torso);
    const snout = new THREE.Mesh(bodyGeometry({ L: L * 0.56, H: Hh * 0.5, W: Ww * 0.72, segments: 14, radial: 14, head: 0.3, tailW: 0.72 }), bodyMat);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(L * 0.42, -Hh * 0.03, 0);
    body.add(snout);
    const jaw = new THREE.Mesh(bodyGeometry({ L: L * 0.5, H: Hh * 0.18, W: Ww * 0.56, segments: 12, radial: 10, head: 0.2, tailW: 0.7 }), mat(m.belly || '#c8cfa8', { roughness: 0.7 }));
    jaw.rotation.z = -Math.PI / 2;
    jaw.position.set(L * 0.4, -Hh * 0.19, 0);
    body.add(jaw);
    anims.push((t) => { jaw.position.y = -Hh * 0.19 - Math.max(0, Math.sin(t * 1.2)) * Hh * 0.05; });
    if (!silhouette) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const tooth = new THREE.Mesh(coneGeo(), basicMat(0xfffbe8));
          tooth.scale.set(0.011 * L, 0.06 * L, 0.011 * L);
          tooth.rotation.z = Math.PI;
          tooth.position.set(L * (0.22 + i * 0.055), -Hh * 0.09, side * Ww * 0.24);
          body.add(tooth);
        }
      }
      for (let i = 0; i < 9; i++) {
        const ridge = new THREE.Mesh(coneGeo(), mat(shade(m.color, 0.8), { roughness: 0.9 }));
        ridge.scale.set(0.024 * L, 0.075 * L, 0.024 * L);
        ridge.position.set(-L * 0.36 + i * L * 0.085, Hh * 0.48, 0);
        body.add(ridge);
      }
    }
    for (const side of [-1, 1]) {
      for (const zf of [0.24, -0.28]) {
        const leg = new THREE.Mesh(cylGeo(), bodyMat);
        leg.scale.set(0.042 * L, 0.32 * L, 0.042 * L);
        leg.position.set(L * zf, -Hh * 0.5, side * Ww * 0.52);
        leg.rotation.x = side * 0.6;
        body.add(leg);
        const foot = new THREE.Mesh(sphereLo(), finSoft);
        foot.scale.set(0.07 * L, 0.03 * L, 0.09 * L);
        foot.position.set(L * zf, -Hh * 0.66, side * (Ww * 0.52 + 0.06));
        body.add(foot);
        anims.push((t) => { leg.rotation.z = Math.sin(t * 2.4 + zf * 10 + side) * 0.18; });
      }
      addEyes(L * 0.2, Hh * 0.34, Ww * 0.30, Math.max(0.018, 0.055 * L));
    }
    // 꼬리 (매끈한 뱀형)
    const tail = new THREE.Mesh(serpentGeometry(L * 0.75, Hh * 0.55, Ww * 0.6, { rings: 16, radial: 14, head: 0.92 }), bodyMat);
    tail.rotation.z = -Math.PI / 2;
    tail.position.set(-L * 0.52, -Hh * 0.02, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 2.4) * 0.30; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.2 + 0.4) * 0.05; });
    // 꼬리 끝 지느러미
    const tailFin = finMesh([[0, 0], [-0.2, 0.12], [-0.3, 0], [-0.2, -0.12]], finSoft);
    tailFin.scale.set(L * 0.12, Hh * 0.4, 1);
    tailFin.position.set(-L * 0.92, 0, 0);
    body.add(tailFin);
    noseX = L * 0.72;
  } else if (kind === 'hammer') {
    // 망치상어 — 매끈한 머리 + 양옆으로 넓은 망치
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.96, H: Hh, W: Ww, segments: 22, radial: 20, head: 0.25, tailW: 0.18 }), bodyMat);
    body.add(b);
    const head = new THREE.Mesh(sphereGeo(), bodyMat);
    head.scale.set(L * 0.10, Hh * 0.30, Ww * 1.05);
    head.position.set(L * 0.44, Hh * 0.02, 0);
    body.add(head);
    if (!silhouette) {
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(sphereLo(), eyeWhite);
        w.scale.setScalar(Math.max(0.015, 0.045 * L));
        w.position.set(L * 0.44, Hh * 0.10, side * Ww * 1.02);
        body.add(w);
        const p = new THREE.Mesh(sphereLo(), eyeBlack);
        p.scale.setScalar(Math.max(0.008, 0.024 * L));
        p.position.set(L * 0.45, Hh * 0.11, side * (Ww * 1.02 + 0.012));
        body.add(p);
      }
    }
    customEyes = true;
    addDorsal('shark', -L * 0.02, 1.1);
    addDorsal('hump', -L * 0.26, 0.5);
    addPectorals(L * 0.1, -Hh * 0.16, Ww * 0.4, 1.05);
    addPelvics(-L * 0.16, -Hh * 0.4, Ww * 0.24, 0.7);
    addAnal(-L * 0.3, 0.7);
    addCaudal('crescent', tailSize, { scaleY: 2.4 });
    addGills(L * 0.2);
    noseX = L * 0.6;
  } else if (kind === 'saw') {
    // 톱상어 — 매끈한 톱 주둥이
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.86, H: Hh, W: Ww, segments: 22, radial: 18, head: 0.24, tailW: 0.2 }), bodyMat);
    body.add(b);
    const rostrum = new THREE.Mesh(bodyGeometry({ L: L * 0.66, H: Hh * 0.24, W: Ww * 0.4, segments: 14, radial: 10, head: 0.2, tailW: 0.65 }), bodyMat);
    rostrum.rotation.z = -Math.PI / 2;
    rostrum.position.set(L * 0.68, 0, 0);
    body.add(rostrum);
    if (!silhouette) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const tooth = new THREE.Mesh(coneGeo(), basicMat(0xf2f6f0));
          tooth.scale.set(0.01 * L, 0.055 * L, 0.01 * L);
          tooth.rotation.x = side * Math.PI / 2;
          tooth.position.set(L * (0.44 + i * 0.062), 0, side * Ww * 0.11);
          body.add(tooth);
        }
      }
    }
    addDorsal('shark', -L * 0.04, 0.9);
    addDorsal('hump', -L * 0.28, 0.45);
    addPectorals(L * 0.08, -Hh * 0.18, Ww * 0.4, 0.95);
    addPelvics(-L * 0.14, -Hh * 0.4, Ww * 0.22, 0.65);
    addAnal(-L * 0.3, 0.6);
    addCaudal('crescent', tailSize, { scaleY: 2.2 });
    addGills(L * 0.22);
    addEyes(L * 0.34, Hh * 0.26, Ww * 0.32, Math.max(0.016, 0.045 * L));
    noseX = L * 1.0;
  } else if (kind === 'angler') {
    // 아귀 — 큰 머리 + 이빨 + 유인 돌기
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.94, H: Hh, W: Ww, segments: 20, radial: 20, head: 0.38, tailW: 0.22 }), bodyMat);
    body.add(b);
    const jaw = new THREE.Mesh(bodyGeometry({ L: L * 0.42, H: Hh * 0.3, W: Ww * 0.6, segments: 12, radial: 12, head: 0.3, tailW: 0.6 }), mat(m.belly || shade(m.color, 1.2), { roughness: 0.8 }));
    jaw.rotation.z = -Math.PI / 2;
    jaw.position.set(L * 0.28, -Hh * 0.16, 0);
    body.add(jaw);
    anims.push((t) => { jaw.position.y = -Hh * 0.16 - Math.max(0, Math.sin(t * 0.9)) * Hh * 0.04; });
    if (!silhouette) {
      for (let i = 0; i < 9; i++) {
        const tooth = new THREE.Mesh(coneGeo(), basicMat(0xfffbe8));
        tooth.scale.set(0.013 * L, 0.05 * L, 0.013 * L);
        tooth.rotation.z = Math.PI;
        tooth.position.set(L * (0.16 + i * 0.035), -Hh * 0.10, (i % 2 ? 1 : -1) * Ww * 0.24);
        body.add(tooth);
      }
      // 유인 돌기
      const stalk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(L * 0.18, Hh * 0.42, 0),
        new THREE.Vector3(L * 0.30, Hh * 0.92, 0),
        new THREE.Vector3(L * 0.5, Hh * 0.8, 0),
      ]), 8, 0.012 * L, 5, false), mat(shade(m.color, 0.7)));
      body.add(stalk);
      const bulb = new THREE.Mesh(sphereLo(), new THREE.MeshStandardMaterial({
        color: 0xd8fffa, emissive: 0x9affea, emissiveIntensity: 2.2, roughness: 0.3,
      }));
      bulb.scale.setScalar(0.05 * L);
      bulb.position.set(L * 0.5, Hh * 0.8, 0);
      body.add(bulb);
      anims.push((t) => { bulb.scale.setScalar(0.045 * L + Math.sin(t * 3) * 0.006 * L); });
    }
    addDorsal('hump', -L * 0.08, 0.8);
    addPectorals(L * 0.1, -Hh * 0.2, Ww * 0.34, 0.8);
    addPelvics(-L * 0.02, -Hh * 0.46, Ww * 0.2, 0.7);
    addAnal(-L * 0.26, 0.7);
    addCaudal(m.tail || 'round', tailSize, { soft: true, scaleY: 1.9 });
    addEyes(L * 0.3, Hh * 0.2, Ww * 0.34, Math.max(0.018, 0.05 * L));
    noseX = L * 0.5;
  } else if (kind === 'shark' || kind === 'long' || kind === 'fish') {
    // 일반어·상어·청새치 — 매끈한 유선형 몸통
    const isShark = kind === 'shark';
    const isLong = kind === 'long';
    const b = new THREE.Mesh(bodyGeometry({
      L: L * 0.96, H: isShark ? Hh : Hh * 1.0, W: isShark ? Ww : Ww,
      segments: 24, radial: 22,
      head: isLong ? 0.22 : 0.26, tailW: isShark ? 0.16 : 0.2,
      belly: isShark ? 0.95 : 0.92, arch: isLong ? 0.02 : 0.05,
    }), bodyMat);
    body.add(b);
    if (isShark) {
      const snout = new THREE.Mesh(bodyGeometry({ L: L * 0.18, H: Hh * 0.5, W: Ww * 0.65, segments: 10, radial: 12, head: 0.5, tailW: 0.8 }), bodyMat);
      snout.rotation.z = -Math.PI / 2;
      snout.position.set(L * 0.46, -Hh * 0.06, 0);
      body.add(snout);
      // 입·이빨
      if (!silhouette) {
        for (let i = 0; i < 8; i++) {
          const tooth = new THREE.Mesh(coneGeo(), basicMat(0xfffbe8));
          tooth.scale.set(0.01 * L, 0.04 * L, 0.01 * L);
          tooth.rotation.z = Math.PI;
          tooth.position.set(L * (0.24 + i * 0.026), -Hh * 0.28, (i % 2 ? 1 : -1) * Ww * 0.26);
          body.add(tooth);
        }
      }
      addGills(L * 0.22);
    }
    if (isLong) {
      const bill = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * L, 0.03 * L, L * 0.42, 8), mat(shade(m.color, 0.75), { roughness: 0.4 }));
      bill.rotation.z = -Math.PI / 2;
      bill.position.set(L * 0.78, Hh * 0.04, 0);
      body.add(bill);
      noseX = L * 0.98;
    }
    addCaudal(m.tail || (isShark ? 'crescent' : 'fan'), tailSize, {
      scaleY: isShark ? 2.4 : 2.1,
      soft: !isShark,
    });
    addDorsal(isShark ? 'shark' : (m.dorsal || 'small'), isShark ? -L * 0.02 : -L * 0.03, isShark ? 1.2 : 1.0);
    if (isShark) {
      addDorsal('hump', -L * 0.30, 0.5);
      addAnal(-L * 0.32, 0.6);
    } else {
      addAnal(-L * 0.24, 0.8);
    }
    addPectorals(L * 0.14, -Hh * 0.14, Ww * 0.40, isShark ? 1.05 : 0.9, m.extras?.includes('wingfins') ? 'long' : 'normal');
    addPelvics(-L * 0.02, -Hh * 0.44, Ww * 0.24, 0.8);
    addLateral();
    if (!isShark) addGills(L * 0.26);
    addEyes(L * 0.34, Hh * 0.16, Ww * 0.40, Math.max(0.018, Hh * 0.09));
    addMouth(L * 0.46, -Hh * 0.12, 0.045);
  } else {
    // 알 수 없는 체형도 최소 지느러미를 갖춘 유선형으로
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.96, H: Hh, W: Ww, segments: 22, radial: 20, head: 0.26, tailW: 0.2 }), bodyMat);
    body.add(b);
    addCaudal(m.tail || 'fan', tailSize, { scaleY: 2.1, soft: true });
    addDorsal(m.dorsal || 'small', -L * 0.02, 1.0);
    addPectorals(L * 0.14, -Hh * 0.14, Ww * 0.4, 0.9);
    addPelvics(-L * 0.02, -Hh * 0.44, Ww * 0.24, 0.8);
    addAnal(-L * 0.24, 0.8);
    addLateral();
    addGills(L * 0.26);
    addEyes(L * 0.34, Hh * 0.16, Ww * 0.4, Math.max(0.018, Hh * 0.09));
    addMouth(L * 0.46, -Hh * 0.1, 0.045);
  }

  /* ── 부가 요소 (수염·뿔·발광·이빨·돛 등) ── */
  const extras = m.extras || [];
  if (extras.includes('whiskers') && !silhouette) {
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(L * 0.40, -Hh * 0.02, side * Ww * 0.12),
        new THREE.Vector3(L * 0.52, -Hh * 0.10, side * Ww * 0.30),
        new THREE.Vector3(L * 0.56, -Hh * 0.24, side * Ww * 0.44),
      ]);
      const wh = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.010 * L, 5, false), mat(shade(m.color, 0.7)));
      body.add(wh);
      anims.push((t) => { wh.rotation.z = Math.sin(t * 1.6 + side) * 0.10; });
    }
  }
  if (extras.includes('bighead')) {
    const hd = new THREE.Mesh(sphereGeo(), bodyMat);
    hd.scale.set(L * 0.26, Hh * 0.66, Ww * 0.66);
    hd.position.set(L * 0.28, Hh * 0.04, 0);
    body.add(hd);
  }
  if (extras.includes('tusk') && !silhouette) {
    const tusk = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * L, 0.038 * L, 1.0 * L, 8), basicMat(0xf2ead8));
    tusk.rotation.z = -Math.PI / 2 + 0.12;
    tusk.position.set(L * 0.72, Hh * 0.14, 0);
    body.add(tusk);
    const tip = new THREE.Mesh(coneGeo(), basicMat(0xf2ead8));
    tip.scale.set(0.038 * L, 0.12 * L, 0.038 * L);
    tip.rotation.z = -Math.PI / 2 + 0.12;
    tip.position.set(L * 1.22, Hh * 0.20, 0);
    body.add(tip);
  }
  if (extras.includes('longfins')) {
    // (고래 가슴지느러미는 위에서 김) 추가 등지느러미 없음
  }
  if (extras.includes('wingfins')) {
    for (const side of [-1, 1]) {
      const wing = finMesh([[0, 0.04], [-0.18, 0.62], [-0.75, 0.5], [-0.62, 0.02]], finMat);
      wing.scale.set(L * 0.8, Hh * 1.1, 1);
      wing.position.set(L * 0.18, Hh * 0.02, side * Ww * 0.3);
      wing.rotation.x = -Math.PI / 2;
      wing.rotation.z = side * 1.15;
      body.add(wing);
      anims.push((t) => { wing.rotation.z = side * (1.15 + Math.sin(t * 5) * 0.16); });
    }
  }
  if (extras.includes('spines')) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(coneGeo(), finSoft);
        sp.scale.set(0.014 * L, 0.40 * L, 0.014 * L);
        sp.position.set(-L * 0.26 + i * L * 0.11, Hh * 0.30, side * Ww * 0.36);
        sp.rotation.x = side * 1.0;
        sp.rotation.z = -0.3;
        body.add(sp);
        anims.push((t) => { sp.rotation.z = -0.3 + Math.sin(t * 2 + i) * 0.05; });
      }
    }
  }
  if (extras.includes('horns')) {
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(coneGeo(), finSoft);
      h.scale.set(0.05 * L, 0.26 * L, 0.05 * L);
      h.position.set(L * 0.34, Hh * 0.4, side * Ww * 0.24);
      h.rotation.z = -0.5;
      h.rotation.x = side * 0.45;
      body.add(h);
    }
  }
  if (extras.includes('teeth') && !silhouette) {
    for (let i = 0; i < 8; i++) {
      const tooth = new THREE.Mesh(coneGeo(), basicMat(0xfffbe8));
      tooth.scale.set(0.012 * L, 0.045 * L, 0.012 * L);
      tooth.position.set(L * (0.30 + i * 0.024), -Hh * 0.18, Ww * 0.28 * (i % 2 ? 1 : -1));
      tooth.rotation.z = Math.PI;
      body.add(tooth);
    }
  }
  if (extras.includes('beak')) {
    const beak = new THREE.Mesh(coneGeo(), mat('#ff8f6b'));
    beak.scale.set(0.05 * L, 0.10 * L, 0.05 * L);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(L * 0.48, -Hh * 0.04, 0);
    body.add(beak);
  }
  if (extras.includes('snout')) {
    const snout = new THREE.Mesh(coneGeo(), bodyMat);
    snout.scale.set(0.035 * L, 0.14 * L, 0.035 * L);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(L * 0.52, -Hh * 0.06, 0);
    body.add(snout);
  }
  if (extras.includes('bill') && kind !== 'long') {
    const bill = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * L, 0.024 * L, L * 0.34, 6), mat(shade(m.color, 0.7)));
    bill.rotation.z = -Math.PI / 2;
    bill.position.set(L * 0.74, 0, 0);
    body.add(bill);
  }
  if (extras.includes('finlets')) {
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(coneGeo(), basicMat(0xffe14d));
      f.scale.set(0.018 * L, 0.045 * L, 0.009 * L);
      f.position.set(-L * (0.18 + i * 0.05), Hh * 0.14, 0);
      body.add(f);
    }
  }
  if (extras.includes('spike')) {
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(coneGeo(), finSoft);
      s.scale.set(0.018 * L, 0.09 * L, 0.018 * L);
      s.position.set(-L * (0.1 + i * 0.1), Hh * 0.46, 0);
      s.rotation.z = 0.3;
      body.add(s);
    }
  }
  if (extras.includes('mane') && !silhouette) {
    for (let i = 0; i < 9; i++) {
      const mf = new THREE.Mesh(coneGeo(), new THREE.MeshStandardMaterial({
        color: 0xffe9a0, emissive: 0xffb020, emissiveIntensity: 0.6, roughness: 0.5,
      }));
      mf.scale.set(0.018 * L, 0.18 * L, 0.055 * L);
      mf.position.set(L * (0.26 - i * 0.07), Hh * 0.44, 0);
      mf.rotation.z = 0.6 + i * 0.12;
      body.add(mf);
      anims.push((t) => { mf.rotation.z = 0.6 + i * 0.12 + Math.sin(t * 2 - i * 0.4) * 0.14; });
    }
  }
  if (extras.includes('scar') && !silhouette) {
    const sc = new THREE.Mesh(boxGeo(), basicMat(0xf2f6fa));
    sc.scale.set(0.13 * L, 0.012, 0.012);
    sc.position.set(L * 0.02, Hh * 0.26, Ww * 0.3);
    body.add(sc);
  }
  if (extras.includes('sparkle') && !silhouette) {
    const pts = [];
    let rnd = 7;
    const rand = () => { rnd = (rnd * 48271) % 2147483647; return rnd / 2147483647; };
    for (let i = 0; i < 18; i++) pts.push((rand() - 0.5) * L * 1.3, (rand() - 0.5) * Hh * 1.6, (rand() - 0.5) * Ww * 1.8);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xfff3b0, size: 0.05 * L, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, map: null,
    }));
    body.add(stars);
    anims.push((t) => { stars.rotation.x = t * 0.5; stars.rotation.y = t * 0.35; });
  }

  /* ── 유영 애니메이션 ── */
  const phase = (def.id ? def.id.length * 0.73 : 1) % TAU;
  const swimSpeed = kind === 'ray' ? 1.5 : kind === 'croc' ? 1.6 : kind === 'crab' ? 1.45 : 2.4;
  group.userData.update = (t) => {
    const tt = t * swimSpeed + phase;
    for (const fn of anims) fn(tt);
    // 몸 전체의 부드러운 상하·좌우 유영 (꽃게는 좌우로 휘지 않고 살짝만 흔들린다)
    body.position.y = Math.sin(tt * 0.72) * Hh * (kind === 'crab' ? 0.025 : 0.05);
    body.rotation.z = Math.sin(tt * 0.55) * (kind === 'crab' ? 0.022 : 0.045);
    if (kind !== 'croc' && kind !== 'crab' && kind !== 'horse') body.rotation.y = Math.sin(tt * 0.5 + 0.6) * 0.03;
  };
  group.userData.lengthX = L;
  group.userData.heightH = Hh * 2;
  group.userData.fishId = def.id;
  group.userData.kind = kind;
  group.userData.swimSpeed = swimSpeed;
  // 같은 뼈대 그룹의 정적 파츠를 병합해 draw call을 크게 줄인다 (수조에 여러 마리가 있어도 부담 없게)
  protectAnimated(group);
  mergeRigid(group);
  return group;
}

/* ────────────────────────────── 지느러미 ────────────────────────────── */
// 지느러미 판 — 얇은 입체(Extrude)로 만들어 옆·앞 어느 각도에서도 살아 보이게 한다.
const FIN_DEPTH = 0.014;
function shapeFin(points, material, { thickness = FIN_DEPTH, smooth = true, corners = [] } = {}) {
  const shape = new THREE.Shape();
  const cornerSet = corners && corners.length ? new Set(corners) : null;
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i];
    if (smooth && i < points.length - 1 && !(cornerSet && cornerSet.has(i))) {
      const [nx, ny] = points[i + 1];
      // 다음 점이 꼭짓점(뾰족한 끝)이면 곡선을 꼭짓점까지 그린다
      if (cornerSet && cornerSet.has(i + 1)) shape.quadraticCurveTo(x, y, nx, ny);
      else shape.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = false;
  return mesh;
}

// 정규화된 꼬리지느러미 (밑동이 (0,0), -X 로 뻗고 높이는 ±1)
const TAIL_SHAPES = {
  fork: [[0, 0.08], [-0.30, 0.42], [-0.84, 1.0], [-0.54, 0.40], [-0.40, 0.12], [-0.40, -0.12], [-0.54, -0.40], [-0.84, -1.0], [-0.30, -0.42], [0, -0.08]],
  crescent: [[0, 0.07], [-0.30, 0.28], [-0.94, 0.92], [-0.50, 0.28], [-0.42, 0.08], [-0.42, -0.08], [-0.50, -0.28], [-0.94, -0.92], [-0.30, -0.28], [0, -0.07]],
  fan: [[0, 0.08], [-0.30, 0.46], [-0.64, 0.74], [-0.90, 0.42], [-0.96, 0.0], [-0.90, -0.42], [-0.64, -0.74], [-0.30, -0.46], [0, -0.08]],
  round: [[0, 0.08], [-0.28, 0.44], [-0.60, 0.66], [-0.86, 0.30], [-0.88, 0.0], [-0.86, -0.30], [-0.60, -0.66], [-0.28, -0.44], [0, -0.08]],
  sail: [[0, 0.08], [-0.24, 0.56], [-0.56, 0.98], [-0.94, 0.64], [-1.02, 0.0], [-0.94, -0.64], [-0.56, -0.98], [-0.24, -0.56], [0, -0.08]],
  spear: [[0, 0.09], [-0.35, 0.34], [-0.95, 1.05], [-0.42, 0.28], [-0.36, 0.0], [-0.42, -0.28], [-0.95, -1.05], [-0.35, -0.34], [0, -0.09]],
  none: null,
};
// 정규화된 등지느러미 (밑동 0, 앞쪽 0 → 뒤쪽 -1, 높이 0~1)
const DORSAL_SHAPES = {
  small: [[0.02, 0], [-0.10, 0.70], [-0.52, 0.52], [-0.68, 0.06], [-0.66, 0]],
  large: [[0.04, 0], [-0.04, 0.98], [-0.44, 0.82], [-0.66, 0.24], [-0.72, 0]],
  sail: [[0.10, 0], [0.04, 0.62], [-0.34, 1.05], [-0.74, 0.74], [-0.92, 0.16], [-0.90, 0]],
  shark: [[0.04, 0], [-0.10, 1.05], [-0.34, 0.52], [-0.30, 0]],
  ridge: [[0.04, 0], [0.0, 0.34], [-0.94, 0.26], [-0.98, 0]],
  hump: [[0.04, 0], [-0.10, 0.54], [-0.52, 0.44], [-0.62, 0]],
  long: [[0.04, 0], [-0.02, 0.52], [-0.96, 0.44], [-1.0, 0.02]],
  none: null,
};
const ANAL_SHAPES = {
  small: [[0.5, 0], [-0.15, 0.5], [-0.7, 0.28], [-0.6, 0]],
  long: [[0.6, 0], [-0.1, 0.42], [-1.0, 0.34], [-0.96, 0]],
};
const PECTORAL_SHAPE = [[0.02, 0.10], [-0.30, 0.34], [-0.72, 0.16], [-0.96, -0.04], [-0.52, -0.26], [-0.10, -0.14]];
const PELVIC_SHAPE = [[0.02, 0.04], [-0.38, 0.30], [-0.82, -0.10], [-0.42, -0.42]];

/* ══════════════════════════════ 상어 전용 빌더 ══════════════════════════════ */
// 실제 상어의 체형·지느러미 비율을 따른다.
//  · 꼬리 자루(얇고 좌우로 납작한 용골) → 최대 둘레(주둥이 뒤 38%) → 원추형 주둥이
//  · 높고 뒤로 젖혀진 낫 모양 제1등지느러미 + 작은 제2등지느러미 + 뒷지느러미
//  · 배지느러미, 넓고 뒤·아래로 젖힌 가슴지느러미
//  · 상엽이 더 길고 뒤로 휘어진 비대칭 초승달 꼬리지느러미
//  · 몸 옆 5줄 아가미, 배쪽 앞에 자리한 입과 삼각 이빨, 눈은 머리 옆면에 살짝 묻힌 작은 검은 눈
// 정규화된 지느러미 윤곽 — 밑동은 y<0 으로 몸통 안에 묻어 틈이 없게 한다.
const SHARK_DORSAL = [
  [0.14, -0.22], [0.10, 0.00], [0.03, 0.36], [-0.10, 0.78], [-0.26, 1.00],
  [-0.17, 0.62], [-0.20, 0.32], [-0.32, 0.10], [-0.50, 0.00], [-0.48, -0.22],
];
const SHARK_ANAL = [
  [0.12, -0.22], [0.08, 0.00], [0.01, 0.34], [-0.12, 0.72], [-0.27, 1.00],
  [-0.18, 0.56], [-0.21, 0.28], [-0.32, 0.08], [-0.46, 0.00], [-0.44, -0.22],
];
const SHARK_PECTORAL = [
  [0.08, 0.20], [-0.20, 0.32], [-0.55, 0.28], [-1.02, 0.02],
  [-0.70, -0.06], [-0.30, -0.20], [0.04, -0.20],
];
const SHARK_PELVIC = [
  [0.04, 0.04], [-0.30, 0.30], [-0.86, 0.02], [-0.52, -0.24], [-0.05, -0.12],
];
// 비대칭 초승달 꼬리 — 윗엽이 더 길고 더 뒤로 휘며, 아랫엽도 뚜렷하게 발달한다.
const SHARK_TAIL = [
  [0.06, 0.12], [-0.05, 0.30], [-0.20, 0.60], [-0.46, 1.02],
  [-0.36, 0.68], [-0.30, 0.36], [-0.25, 0.08],
  [-0.25, -0.10], [-0.32, -0.34], [-0.46, -0.80],
  [-0.28, -0.48], [-0.10, -0.18], [0.06, -0.10],
];

// 상어 몸통 반지름 곡선 (t: 0=꼬리 끝 → 1=주둥이 끝). 최대 둘레는 tMax.
function sharkProfile(t, o = {}) {
  const tMax = o.tMax ?? 0.62, rTail = o.rTail ?? 0.115, rEnd = o.rEnd ?? 0;
  const tailPow = o.tailPow ?? 1.5, snoutPow = o.snoutPow ?? 2.15, snoutExp = o.snoutExp ?? 1.0;
  if (t <= 0) return rTail;
  if (t >= 1) return rEnd;
  if (t < tMax) {
    const s = t / tMax;
    return rTail + (1 - rTail) * Math.pow(Math.sin(s * Math.PI * 0.5), tailPow);
  }
  const u = (t - tMax) / (1 - tMax);
  return rEnd + (1 - rEnd) * Math.pow(Math.max(0, 1 - Math.pow(u, snoutPow)), snoutExp);
}

// 단면 타원 반지름 — 꼬리 자루는 좌우로 납작(수직 용골), 머리 끝은 살짝 넓적
function sharkSectionAt(t, H, W, o = {}) {
  const r = sharkProfile(t, o);
  const keel = o.keel ?? 0.60, keelT = o.keelT ?? 0.28;
  const wf = keel + (1 - keel) * Math.min(1, Math.max(0, t / keelT))
    + (o.headWide ?? 0.10) * Math.min(1, Math.max(0, (t - 0.72) / 0.28));
  const hs0 = o.headSlimStart ?? 0.70;
  const hf = 1 - (o.headSlim ?? 0.10) * Math.min(1, Math.max(0, (t - hs0) / Math.max(0.05, 1 - hs0)));
  return { r, ry: H * 0.5 * r * hf, rz: W * 0.5 * r * wf };
}

function sharkBodyGeometry(L, H, W, o = {}) {
  const x0 = o.x0 ?? -0.46 * L, x1 = o.x1 ?? 0.50 * L;
  const tEnd = o.tEnd ?? 0.998;
  const segments = o.segments ?? 40, radial = o.radial ?? 24;
  const belly = o.belly ?? 0.90;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const t = f * tEnd;
    const x = x0 + (x1 - x0) * f;
    const { ry, rz } = sharkSectionAt(t, H, W, o);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      const sy = Math.sin(a), sz = Math.cos(a);
      pos.push(x, sy >= 0 ? sy * ry : sy * ry * belly, sz * rz);
      // 상어는 등쪽이 본래 색(어두움), 배쪽이 밝은 색이 되도록 v 를 뒤집는다 (텍스처 상단 = 등)
      // 등줄기(v=1)가 RepeatWrapping 경계에서 배 색으로 넘어가지 않도록 안쪽으로 살짝 여유를 둔다
      uv.push(Math.min(1, Math.max(0, t)), 0.004 + (sy + 1) * 0.5 * 0.992);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const nose = pos.length / 3;
  pos.push(x1, o.noseY ?? 0, 0); uv.push(1, 0.5);
  const tail = nose + 1;
  pos.push(x0, 0, 0); uv.push(0, 0.5);
  const last = segments * (radial + 1);
  for (let j = 0; j < radial; j++) {
    idx.push(last + j, nose, last + j + 1);
    idx.push(tail, j, j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 납작하고 매끄럽게 좁아지는 톱 주둥이 블레이드 (+X 로 뻗는다)
function flatBladeGeometry(len, wBase, wTip, hBase, hTip, { segments = 16, radial = 12, tipRound = 0.86 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = t * len;
    let k = 1;
    if (t > tipRound) {
      const q = (t - tipRound) / (1 - tipRound);
      k = Math.sqrt(Math.max(0.0009, 1 - q * q * 0.992));
    }
    const w = (wBase + (wTip - wBase) * Math.pow(t, 0.85)) * k;
    const h = (hBase + (hTip - hBase) * t) * k;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      pos.push(x, Math.sin(a) * h, Math.cos(a) * w);
      uv.push(t, 0.004 + (Math.sin(a) + 1) * 0.5 * 0.992);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const tip = pos.length / 3;
  pos.push(len + wTip * 0.25, 0, 0); uv.push(1, 0.5);
  const base = tip + 1;
  pos.push(0, 0, 0); uv.push(0, 0.5);
  const last = segments * (radial + 1);
  for (let j = 0; j < radial; j++) {
    idx.push(last + j, tip, last + j + 1);
    idx.push(base, j, j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 망치상어 두부확장(cephalofoil) — 몸통 앞에서 좌우로 뻗고 끝이 뒤로 살짝 휘어진 납작한 망치
function cephalofoilGeometry({ x0, chord, thick, halfSpan, sweep, nu = 30, nt = 20 }) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) {
    const u = -1 + (2 * i) / nu;
    const au = Math.abs(u);
    const k = Math.sqrt(Math.max(0.0004, 1 - Math.pow(au, 5.0) * 0.985));
    const cx = x0 - sweep * Math.pow(au, 1.6);
    const ch = chord * k;
    const th = thick * (0.50 + 0.50 * k);
    for (let j = 0; j <= nt; j++) {
      const a = (j / nt) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const x = cx + ca * ch;
      const y = sa * th * (sa < 0 ? 0.88 : 1.0);
      pos.push(x, y, u * halfSpan);
      uv.push(Math.min(1, Math.max(0, 0.5 + (x - x0) / (chord * 2))), 0.004 + (sa + 1) * 0.5 * 0.992);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nt; j++) {
      const a = i * (nt + 1) + j;
      const b = a + nt + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const c0 = pos.length / 3;
  pos.push(x0 - sweep, 0, -halfSpan); uv.push(0.03, 0.5);
  const c1 = c0 + 1;
  pos.push(x0 - sweep, 0, halfSpan); uv.push(0.03, 0.5);
  const firstRing = 0, lastRing = nu * (nt + 1);
  for (let j = 0; j < nt; j++) {
    idx.push(c0, firstRing + j + 1, firstRing + j);
    idx.push(c1, lastRing + j, lastRing + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildShark(kind, S) {
  const { m, body, bodyMat, finMat, finSoft, boneMat, mouthMat, silhouette, anims, L, Hh, Ww, tailSize, has } = S;
  const sides = [-1, 1];
  const toothGeo4 = geo('tooth4', () => new THREE.ConeGeometry(1, 1, 4));
  const eyeMat = silhouette ? null : new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.12, metalness: 0.3 });
  const slitMat = silhouette ? null : mat(shade(m.color, 0.42), { roughness: 0.85 });
  const latMat = silhouette ? null : basicMat(shade(m.color, 0.62));
  const scarMat = silhouette ? null : basicMat(0xf2f6fa);
  const whorlBandMat = silhouette ? null : mat(shade(m.belly || m.color, 0.50), { roughness: 0.75 });
  const glintMat = S.glintMat;

  let M = null;
  const setBody = (o) => {
    const x0 = o.x0 ?? -0.46 * L, x1 = o.x1 ?? 0.50 * L, tEnd = o.tEnd ?? 0.998;
    const belly = o.belly ?? 0.90;
    const tOfX = (x) => Math.max(0, Math.min(1, ((x - x0) / (x1 - x0)) * tEnd));
    const secAt = (x) => sharkSectionAt(tOfX(x), Hh, Ww, o);
    M = {
      o, x0, x1, secAt, tOfX, belly,
      top: (x) => secAt(x).ry,
      bot: (x) => -secAt(x).ry * belly,
      zAt: (x, y) => {
        const s = secAt(x);
        const k = y >= 0 ? s.ry : s.ry * belly;
        return s.rz * Math.sqrt(Math.max(0, 1 - (y * y) / Math.max(1e-9, k * k)));
      },
    };
    const mesh = new THREE.Mesh(sharkBodyGeometry(L, Hh, Ww, o), bodyMat);
    body.add(mesh);
    return mesh;
  };

  // ── 지느러미 ──
  const addDorsalFin = (atX, size = 1, opts = {}) => {
    const sy = Hh * 0.62 * size * (opts.h || 1);
    const sx = L * 0.30 * size * (opts.w || 1);
    const baseY = M.top(atX) - Hh * 0.015;
    const f = shapeFin(opts.shape || SHARK_DORSAL, finMat, { smooth: true, corners: [4] });
    f.scale.set(sx, sy, Math.max(0.45, L * 0.36));
    f.position.set(atX, baseY, 0);
    f.rotation.z = opts.lean || 0;
    body.add(f);
    anims.push((tt) => { f.rotation.z = (opts.lean || 0) + Math.sin(tt * 1.9 + atX) * 0.025; });
    return f;
  };
  const addAnalFin = (atX, size = 0.42) => {
    const sy = Hh * 0.62 * size, sx = L * 0.30 * size;
    const baseY = M.bot(atX) + Hh * 0.012;
    const f = shapeFin(SHARK_ANAL, finSoft, { smooth: true, corners: [4] });
    f.scale.set(sx, -sy, Math.max(0.45, L * 0.36));
    f.position.set(atX, baseY, 0);
    body.add(f);
    anims.push((tt) => { f.rotation.z = Math.sin(tt * 2.1 + 1.2) * 0.03; });
    return f;
  };
  // 지느러미를 몸 옆에서 수평 날개처럼 펼친다: span(뒤·밖·아래 방향) 과 chord(앞·밖 방향) 기저로 자세를 잡는다
  const addSideFinPair = (shape, matF, { atX, y, size, spanLen, chordLen, corners, sweep = 0.72, down = 0.28, flap = 0.12, speed = 2.8, embed = 0.05, phaseK = 1.1 }) => {
    for (const side of sides) {
      const sd = new THREE.Vector3(-Math.cos(sweep), -down, side * Math.sin(sweep)).normalize();
      const c = new THREE.Vector3(Math.sin(sweep), 0, side * Math.cos(sweep));
      c.addScaledVector(sd, -c.dot(sd)).normalize();
      const xAxis = sd.clone().negate();
      const yAxis = c;
      const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
      const pivot = new THREE.Group();
      pivot.position.set(atX, y, side * (M.zAt(atX, y) - Ww * embed));
      pivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
      body.add(pivot);
      const f = shapeFin(shape, matF, { smooth: true, corners });
      f.scale.set(spanLen, chordLen, Math.max(0.4, L * 0.36));
      pivot.add(f);
      anims.push((tt) => { f.rotation.x = Math.sin(tt * speed + side * phaseK) * flap; });
    }
  };
  const addPectoralPair = (atX, yFrac = -0.28, size = 1, opts = {}) => {
    addSideFinPair(SHARK_PECTORAL, finSoft, {
      atX, y: Hh * yFrac, size, spanLen: L * 0.235 * size, chordLen: Hh * 0.86 * size, corners: [3],
      sweep: opts.sweep ?? 0.76, down: opts.down ?? 0.30, flap: 0.12, speed: 2.8, embed: 0.05,
    });
  };
  const addPelvicPair = (atX, size = 0.6) => {
    addSideFinPair(SHARK_PELVIC, finSoft, {
      atX, y: M.bot(atX) * 0.55, size, spanLen: L * 0.12 * size, chordLen: Hh * 0.44 * size, corners: [2],
      sweep: 0.62, down: 0.55, flap: 0.08, speed: 2.4, embed: 0.04, phaseK: 0.4,
    });
  };
  const addTailFin = (atX, size = 1, opts = {}) => {
    const sx = L * 0.34 * size * (opts.w || 1), sy = Hh * 0.54 * size * (opts.h || 1);
    const f = shapeFin(SHARK_TAIL, finMat, { smooth: true, corners: [3, 9] });
    f.scale.set(sx, sy, Math.max(0.5, L * 0.42));
    f.position.set(atX, opts.y ?? 0, 0);
    body.add(f);
    anims.push((tt) => { f.rotation.y = Math.sin(tt * 2.6 + 0.4) * 0.30; });
    return f;
  };

  // ── 몸 표면을 따라가는 가는 선 (아가미 틈·흉터·옆줄) ──
  const surfaceTube = (pts, radius, material) => {
    const v3 = pts.map(([x, y, out = 0]) => new THREE.Vector3(x, y, out));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v3), Math.max(4, pts.length * 2), radius, 4, false);
    const mesh = new THREE.Mesh(g, material);
    body.add(mesh);
    return mesh;
  };
  const addGills = (xFirst, opts = {}) => {
    if (silhouette) return;
    const count = opts.count ?? 5, gap = (opts.gap ?? 0.0155) * L;
    const yMid = (opts.yMid ?? 0.0) * Hh;
    const span = opts.span ?? 0.72;
    for (const side of sides) {
      for (let i = 0; i < count; i++) {
        const x = xFirst - i * gap;
        const s = M.secAt(x);
        const h = s.ry * span;
        const pts = [];
        for (let k = 0; k <= 4; k++) {
          const f = k / 4;                         // 위 → 아래
          const yy = yMid + h * (0.55 - f * 1.10);
          const xx = x - f * 0.007 * L;            // 아래쪽이 뒤로 살짝 기울어
          pts.push([xx, yy, side * (M.zAt(xx, yy) + 0.0012 * L)]);
        }
        surfaceTube(pts, Math.max(0.0022 * L, 0.003), slitMat);
      }
    }
  };
  const addLateralLine = () => {
    if (silhouette) return;
    for (const side of sides) {
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const x = L * (0.25 - (k / 8) * 0.60);
        const s = M.secAt(x);
        const y = s.ry * 0.12;
        pts.push([x, y, side * (M.zAt(x, y) + 0.0008 * L)]);
      }
      surfaceTube(pts, Math.max(0.0011 * L, 0.0016), latMat);
    }
  };
  const addScars = () => {
    if (silhouette) return;
    for (const [dx, dy, len] of [[0, 0, 0.085], [0.040, -0.030, 0.062], [0.072, -0.070, 0.048]]) {
      const xa = L * (0.035 + dx), ya = Hh * (0.40 + dy);
      const pts = [];
      for (let k = 0; k <= 3; k++) {
        const f = k / 3;
        const xx = xa - L * len * f * 0.78, yy = ya + Hh * 0.13 * (f - 0.5);
        pts.push([xx, yy, M.zAt(xx, yy) + 0.0016 * L]);
      }
      surfaceTube(pts, Math.max(0.0024 * L, 0.003), scarMat);
    }
  };

  // ── 눈 — 머리 옆면에 살짝 묻힌 작은 검은 눈 ──
  const addSharkEyes = (x, y, size, zAbs) => {
    if (silhouette) return;
    for (const side of sides) {
      const z = zAbs != null ? zAbs : (M.zAt(x, y) - size * 0.30);
      const e = new THREE.Mesh(sphereLo(), eyeMat);
      e.scale.set(size * 0.82, size, size);
      e.position.set(x, y, side * z);
      body.add(e);
      const g = new THREE.Mesh(sphereLo(), glintMat);
      g.scale.setScalar(size * 0.18);
      g.position.set(x + size * 0.33, y + size * 0.30, side * (z + size * 0.76));
      body.add(g);
    }
  };

  // ── 입 — 배쪽 앞에 자리한 초승달 입 틈 안에서 윗턱·아랫턱 이빨이 서로 마주 보며 맞물린다 ──
  // 실제 상어처럼 이빨은 몸 밖으로 튀어나오지 않고 어두운 입 안쪽에 작고 촘촘하게 자리한다.
  const toothSize = (tone) => {
    // h = 이빨 높이, w = 밑동 반너비(밑변 ≈ 0.8h), d = 두께
    if (tone === 'mega') return { h: 0.026 * L, w: 0.0105 * L, d: 0.0034 * L };
    if (tone === 'normal') return { h: 0.018 * L, w: 0.0072 * L, d: 0.0024 * L };
    if (tone === 'small') return { h: 0.013 * L, w: 0.0052 * L, d: 0.0018 * L };
    return null;
  };
  const addSharkMouth = (xFront, opts = {}) => {
    if (silhouette) return;
    const phiMax = opts.phiMax ?? 1.04;
    const sweep = (opts.sweep ?? 0.050) * L;
    const gap = (opts.gap ?? 0.026) * L;
    const belly = M.belly;
    // back01: 0 = 윗턱(앞쪽) 가장자리, 1 = 아랫턱(뒤쪽) 가장자리 — 입꼬리(phi=±phiMax)에서는 두 가장자리가 만난다
    const rimPt = (phi, back01) => {
      const taper = Math.cos(Math.min(1, Math.abs(phi) / phiMax) * Math.PI * 0.5);
      const x = xFront - sweep * Math.pow(phi / phiMax, 2) - back01 * gap * taper;
      const sec = M.secAt(x);
      return { x, y: -sec.ry * belly * Math.cos(phi), z: sec.rz * Math.sin(phi), sec, phi };
    };
    // 단면 바깥(배쪽) 법선 — 이빨이 배 표면 밖으로 향하는 기준
    const outAt = (rim) => {
      const ny = -Math.cos(rim.phi) * rim.sec.rz, nz = Math.sin(rim.phi) * rim.sec.ry * belly;
      const nl = Math.hypot(ny, nz) || 1;
      return { y: ny / nl, z: nz / nl };
    };
    // 1) 입 틈 — 배 표면을 따라 얇게 붙는 어두운 초승달 막 (몸 밖으로 튀어나오지 않는다)
    {
      const N = 26;
      const pos = [], idx = [];
      const lift = 0.0010 * L;
      for (let k = 0; k <= N; k++) {
        const phi = -phiMax + (2 * phiMax) * (k / N);
        const f = rimPt(phi, 0), m = rimPt(phi, 0.5), r = rimPt(phi, 1);
        const out = outAt(f);
        pos.push(
          f.x, f.y + out.y * lift, f.z + out.z * lift,
          m.x, m.y + out.y * lift, m.z + out.z * lift,
          r.x, r.y + out.y * lift, r.z + out.z * lift,
        );
        if (k < N) {
          const a = k * 3;
          idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
          idx.push(a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
        }
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      sg.setIndex(idx);
      sg.computeVertexNormals();
      const slotMat = mouthMat.clone();
      slotMat.side = THREE.DoubleSide;
      slotMat.roughness = 0.95;
      slotMat.polygonOffset = true;
      slotMat.polygonOffsetFactor = -2;
      slotMat.polygonOffsetUnits = -2;
      slotMat.userData = { noBrighten: true };
      body.add(new THREE.Mesh(sg, slotMat));
    }
    // 2) 입술 선 — 앞 가장자리를 따라가는 가는 어두운 테두리
    {
      const pts = [];
      const lift = 0.0012 * L;
      for (let k = 0; k <= 12; k++) {
        const phi = -phiMax + (2 * phiMax) * (k / 12);
        const p = rimPt(phi, 0);
        const out = outAt(p);
        pts.push(new THREE.Vector3(p.x, p.y + out.y * lift, p.z + out.z * lift));
      }
      const band = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, (opts.thick ?? 0.0018) * L, 5, false), mouthMat);
      body.add(band);
    }
    // 3) 이빨 — 윗줄은 뒤(아랫턱)로, 아랫줄은 앞(윗턱)으로 비스듬히 뻗어 입 틈 위에서 서로 맞물린다
    const ts = toothSize(opts.tone ?? 'small');
    if (!ts) return;
    const n = opts.n ?? (opts.tone === 'mega' ? 7 : 9);
    const upY = new THREE.Vector3(0, 1, 0);
    for (const row of ['upper', 'lower']) {
      const cnt = row === 'upper' ? n : n - 1;
      for (let i = 0; i < cnt; i++) {
        const s = -1 + 2 * ((i + (row === 'lower' ? 1 : 0)) / Math.max(1, n - (row === 'lower' ? 1 : 0)));
        const phi = s * phiMax * 0.86;
        const rim = rimPt(phi, row === 'lower' ? 1 : 0);
        const out = outAt(rim);
        const dirV = new THREE.Vector3(row === 'upper' ? -0.78 : 0.78, out.y * 0.64, out.z * 0.64).normalize();
        const edge = 1 - Math.abs(s) * 0.22;
        const k = (row === 'upper' ? 1 : 0.86) * edge;
        const h = ts.h * k;
        const t = new THREE.Mesh(toothGeo4, boneMat);
        t.scale.set(ts.w * k, h, ts.d * k);
        t.quaternion.setFromUnitVectors(upY, dirV);
        t.position.set(rim.x, rim.y + out.y * 0.0016 * L, rim.z + out.z * 0.0016 * L).addScaledVector(dirV, h * 0.45);
        body.add(t);
      }
    }
  };
  // 납작한 머리(망치 두부·톱상어 머리) 밑면의 타원 입 — 어두운 입 안쪽에서 두 줄 이빨이 맞물린다
  const addVentralMouth = ({ cx, bottomY, halfW, tone = 'small', n = 8, sweep = 0.02 * L, yR }) => {
    if (silhouette) return;
    const yr = yR ?? Hh * 0.075;
    const halfL = Math.max(L * 0.040, halfW * 0.55);          // 입 타원의 앞뒤 반지름
    // 어두운 입 안쪽 — 밑면에 납작하게 붙은 타원 (아래로 살짝만 볼록)
    const mm = new THREE.Mesh(sphereLo(), mouthMat);
    mm.scale.set(halfL, yr * 0.46, halfW);
    mm.position.set(cx, bottomY + yr * 0.20, 0);
    body.add(mm);
    const ts = toothSize(tone);
    if (!ts) return;
    const upY = new THREE.Vector3(0, 1, 0);
    const rimZ = (s) => halfW * 0.82 * Math.sin(s * Math.PI * 0.5 * 0.92);
    const arch = (z) => Math.sqrt(Math.max(0.08, 1 - (z / halfW) * (z / halfW)));
    for (const row of ['front', 'rear']) {
      const cnt = row === 'front' ? n : n - 1;
      for (let i = 0; i < cnt; i++) {
        const s = -1 + 2 * ((i + (row === 'rear' ? 1 : 0)) / Math.max(1, n - (row === 'rear' ? 1 : 0)));
        const z = rimZ(s);
        const ax = halfL * 0.84 * arch(z);
        const x = row === 'front' ? cx + ax - halfL * 0.06 : cx - ax + halfL * 0.06;
        const edge = 1 - Math.abs(s) * 0.22;
        const k = (row === 'front' ? 1 : 0.84) * edge;
        const h = ts.h * k;
        const dirV = row === 'front'
          ? new THREE.Vector3(-1, -0.20, -s * 0.42).normalize()
          : new THREE.Vector3(1, -0.20, s * 0.42).normalize();
        const t = new THREE.Mesh(toothGeo4, boneMat);
        t.scale.set(ts.w * k, h, ts.d * k);
        t.quaternion.setFromUnitVectors(upY, dirV);
        // 밑면 표면 바로 아래(살짝 바깥)에 얹혀 입 틈 위로 보이게 — 입 가장자리에서는 표면 곡선을 따라 조금 위로
        const y = bottomY + 0.0006 * L + (1 - arch(z)) * yr * 0.40;
        t.position.set(x, y, z).addScaledVector(dirV, h * 0.45);
        body.add(t);
      }
    }
  };

  let noseX = L * 0.5;

  if (kind === 'hammer') {
    // ── 망치상어 — 매끄러운 몸통 + T자 두부확장 + 양 끝 눈 ──
    const halfSpan = Ww * 0.95, chord = L * 0.085, thick = Hh * 0.29, sweep = L * 0.028, fx0 = L * 0.430;
    setBody({ x0: -0.46 * L, x1: L * 0.445, tEnd: 0.845, tMax: 0.58, rTail: 0.115, tailPow: 1.5, snoutPow: 2.1, snoutExp: 1.0, belly: 0.88, keel: 0.60, headSlim: 0.36, headSlimStart: 0.55, headWide: 0.0 });
    const foil = new THREE.Mesh(cephalofoilGeometry({ x0: fx0, chord, thick, halfSpan, sweep }), bodyMat);
    body.add(foil);
    // 두부확장 양 끝의 눈 — 실제 귀상어처럼 끝단 앞쪽에 달린다
    const tipX = fx0 - sweep + chord * 0.14 * 0.2;
    const eyeS = Math.max(0.016, Hh * 0.092) * (m.eyes || 1);
    addSharkEyes(tipX, 0.0, eyeS, halfSpan - eyeS * 0.42);
    // 콧구멍 — 앞 가장자리 양쪽 끝 근처
    if (!silhouette) {
      for (const side of sides) {
        const u = 0.80;
        const k = Math.sqrt(1 - Math.pow(u, 5.0) * 0.985);
        const cx = fx0 - sweep * Math.pow(u, 1.6) + chord * k * 0.52;
        const cy = -thick * (0.50 + 0.50 * k) * 0.62;
        const ns = new THREE.Mesh(sphereLo(), slitMat);
        ns.scale.set(L * 0.016, Hh * 0.020, L * 0.020);
        ns.position.set(cx, cy, side * u * halfSpan);
        body.add(ns);
      }
    }
    addVentralMouth({ cx: fx0 + L * 0.004, bottomY: -thick * 0.88, halfW: Ww * 0.30, tone: 'small', n: 8, sweep: 0.026 * L, yR: Hh * 0.085 });
    addGills(L * 0.305, { gap: 0.0165, span: 0.74 });
    addDorsalFin(-L * 0.02, 1.0, { h: 1.08 });
    addDorsalFin(-L * 0.30, 0.34, { h: 0.95 });
    addAnalFin(-L * 0.30, 0.40);
    addPectoralPair(L * 0.20, -0.30, 1.0);
    addPelvicPair(-L * 0.08, 0.62);
    addTailFin(-L * 0.435, 1.0, { h: 1.08 });
    addLateralLine();
    noseX = fx0 + chord * 0.06;
  } else if (kind === 'saw') {
    // ── 톱상어 — 납작한 몸 + 양옆에 톱니가 대칭으로 박힌 긴 톱 주둥이 ──
    setBody({ x0: -0.46 * L, x1: L * 0.44, tEnd: 0.90, tMax: 0.60, rTail: 0.14, tailPow: 1.35, snoutPow: 1.9, snoutExp: 1.0, belly: 0.80, keel: 0.56, keelT: 0.30, headSlim: 0.24, headWide: 0.02 });
    // 톱 주둥이 — 납작하게 좁아지는 블레이드
    const rosLen = L * 0.46, rosX0 = L * 0.425;
    const secEnd = M.secAt(L * 0.44);
    const wBase = secEnd.rz * 1.02, hBase = Hh * 0.115;
    const wTip = wBase * 0.58, hTip = hBase * 0.40;
    const blade = new THREE.Mesh(flatBladeGeometry(rosLen, wBase, wTip, hBase, hTip), bodyMat);
    blade.position.set(rosX0, 0, 0);
    body.add(blade);
    // 톱니 — 양옆에 대칭으로 촘촘히 박힌 납작한 삼각 톱니
    if (!silhouette) {
      const NT = 11;
      const toothLen = L * 0.044, toothChord = L * 0.016, toothThick = L * 0.006;
      for (let i = 0; i < NT; i++) {
        const f = (i + 0.55) / NT;
        const tt = 0.06 + f * 0.88;
        const x = rosX0 + rosLen * tt;
        const k = tt > 0.86 ? Math.sqrt(Math.max(0.05, 1 - Math.pow((tt - 0.86) / 0.14, 2) * 0.95)) : 1;
        const w = (wBase + (wTip - wBase) * Math.pow(tt, 0.85)) * k;
        for (const side of sides) {
          const th = new THREE.Mesh(toothGeo4, boneMat);
          th.scale.set(toothChord * 0.85, toothLen, toothThick);
          th.rotation.x = side * Math.PI / 2;
          th.position.set(x, 0, side * (w + toothLen * 0.40));
          body.add(th);
        }
      }
    }
    addSharkEyes(L * 0.335, M.top(L * 0.335) * 0.80, Math.max(0.016, Hh * 0.125));
    addVentralMouth({ cx: L * 0.365, bottomY: M.bot(L * 0.365), halfW: Ww * 0.24, tone: 'small', n: 8, sweep: 0.020 * L, yR: Hh * 0.070 });
    // 톱상어의 아가미는 머리 밑면에 있다 — 배쪽 아래 옆면에 짧게 자리한다
    addGills(L * 0.300, { gap: 0.0165, span: 0.66, yMid: -0.14 });
    addDorsalFin(-L * 0.10, 1.05, { h: 1.15 });
    addDorsalFin(-L * 0.29, 0.62, { h: 1.0 });
    addPectoralPair(L * 0.19, -0.16, 1.0, { sweep: 1.02, down: 0.10 });
    addPelvicPair(-L * 0.02, 0.60);
    addTailFin(-L * 0.435, 0.86, { h: 0.94, w: 0.92 });
    addLateralLine();
    noseX = rosX0 + rosLen;
  } else if (kind === 'helico') {
    // ── 헬리코프리온 — 유선형 상어 몸 + 아래턱 안쪽 입 속에 감긴 나선 이빨(whorl) ──
    setBody({ x0: -0.46 * L, x1: L * 0.50, tEnd: 0.998, tMax: 0.58, rTail: 0.12, tailPow: 1.45, snoutPow: 2.05, snoutExp: 1.0, belly: 0.86, keel: 0.62, headSlim: 0.05, headWide: 0.06 });
    const wx = L * 0.408, R = Hh * 0.175;
    const secW = M.secAt(wx);
    const bellyW = -secW.ry * M.belly;
    const wy = bellyW + R * 0.74;             // 나선 대부분이 입 안에 묻히고 아래쪽 가장자리만 살짝 보인다
    // 아래턱 — 목 밑에서 나선 이빨을 받치는 낮은 턱
    const jA = new THREE.Vector3(L * 0.285, M.bot(L * 0.285) * 0.62, 0), jB = new THREE.Vector3(wx + R * 0.58, bellyW + R * 0.10, 0);
    const jLen = jA.distanceTo(jB) * 1.04;
    const jAng = Math.atan2(jB.y - jA.y, jB.x - jA.x);
    const jawGeo = bodyGeometry({ L: jLen, H: Hh * 0.16, W: Ww * 0.28, segments: 14, radial: 16, head: 0.44, tailW: 0.66, belly: 0.95 });
    { // 상어 몸통과 같은 색 방향(등=본래 색, 배=밝은 색)으로 uv 뒤집기
      const ua = jawGeo.attributes.uv;
      for (let i = 0; i < ua.count; i++) ua.setY(i, 1 - ua.getY(i));
      ua.needsUpdate = true;
    }
    const jaw = new THREE.Mesh(jawGeo, bodyMat);
    jaw.position.copy(jA).add(jB).multiplyScalar(0.5);
    jaw.rotation.z = jAng;
    body.add(jaw);
    // 나선 이빨 — 세로 단면(XY) 안에서 소용돌이치며 감기는 톱니 (입 안에 쏙 들어간 크기)
    const whorl = new THREE.Group();
    whorl.position.set(wx, wy, 0);
    body.add(whorl);
    const turns = 2.30 * TAU;
    const spR = (th) => R * (0.24 + 0.76 * Math.pow(Math.max(0, th) / turns, 0.85));
    const bpts = [];
    for (let i = 0; i <= 40; i++) {
      const th = (i / 40) * turns;
      const r = spR(th);
      bpts.push(new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * r, 0));
    }
    if (!silhouette) {
      const band = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bpts), 40, R * 0.12, 5, false), whorlBandMat);
      whorl.add(band);
      const NT = 22;
      for (let i = 0; i < NT; i++) {
        const th = ((i + 0.5) / NT) * turns;
        const u = th / turns;
        const r = spR(th);
        const h = R * (0.26 + 0.40 * Math.pow(u, 0.8));
        const t = new THREE.Mesh(toothGeo4, boneMat);
        t.scale.set(h * 0.42, h, h * 0.24);
        t.rotation.z = th - Math.PI / 2;
        t.position.set(Math.cos(th) * (r + h * 0.42), Math.sin(th) * (r + h * 0.42), 0);
        whorl.add(t);
      }
      anims.push((t) => { whorl.rotation.z = Math.sin(t * 1.3) * 0.04; });
    }
    addSharkMouth(L * 0.436, { phiMax: 1.0, sweep: 0.058, gap: 0.052, tone: 'none' });
    addSharkEyes(L * 0.385, M.secAt(L * 0.385).ry * 0.30, Math.max(0.014, Hh * 0.085 * (m.eyes || 1)));    addSharkEyes(L * 0.385, M.secAt(L * 0.385).ry * 0.30, Math.max(0.014, Hh * 0.085 * (m.eyes || 1)));
    addGills(L * 0.320, { gap: 0.0155 });
    addDorsalFin(-L * 0.02, 1.0, { h: 1.04 });
    addDorsalFin(-L * 0.30, 0.36, { h: 0.95 });
    addAnalFin(-L * 0.30, 0.40);
    addPectoralPair(L * 0.19, -0.28, 1.0);
    addPelvicPair(-L * 0.08, 0.62);
    addTailFin(-L * 0.435, 1.0);
    addLateralLine();
    noseX = wx + R * 1.2;
  } else {
    // ── 일반 상어 (백상아리·산호상어·흑요석상어·크림슨상어·메갈로돈) ──
    const mega = S.id === 'megalodon' || has('megatooth');
    const heavy = S.id === 'megalodon' ? { tMax: 0.56, snoutPow: 2.35, tailPow: 1.55, rTail: 0.12 } : {};
    setBody({ x0: -0.46 * L, x1: 0.50 * L, tEnd: 0.998, tMax: 0.59, rTail: 0.112, tailPow: 1.5, snoutPow: 2.15, snoutExp: 1.0, belly: 0.88, keel: 0.60, headSlim: 0.08, headWide: 0.08, ...heavy });
    const tone = has('megatooth') ? 'mega' : (has('teeth') ? 'normal' : 'small');
    addSharkMouth(L * (mega ? 0.415 : 0.425), { phiMax: 1.22, sweep: 0.056, tone, n: mega ? 9 : 11, thick: mega ? 0.0155 : 0.0135 });
    addSharkEyes(L * 0.385, M.secAt(L * 0.385).ry * 0.30, Math.max(0.016, Hh * 0.085 * (m.eyes || 1)));
    addGills(L * 0.315, { gap: 0.0155 });
    addDorsalFin(-L * 0.02, 1.0, { h: mega ? 1.05 : 1.0 });
    addDorsalFin(-L * 0.30, 0.34, { h: 0.95 });
    addAnalFin(-L * 0.30, 0.40);
    addPectoralPair(L * 0.19, -0.30, 1.0);
    addPelvicPair(-L * 0.08, 0.62);
    addTailFin(-L * 0.435, 1.0);
    addLateralLine();
    if (has('scar')) addScars();
    noseX = L * 0.5;
  }
  return noseX;
}

/* ────────────────────────────── 물고기 본체 ────────────────────────────── */
// 84종(79 + 선사시대 5) 공용 빌더. 종마다 model 스펙만 바꿔도 확실히 달라 보이게,
// 모든 지느러미·눈·입·이빨·수염이 몸통에 붙어 있도록 위치를 몸통 계산에서 끌어낸다.
export function buildFishNew(def, { silhouette = false, hiRes = false } = {}) {
  const m = def.model || {};
  const group = new THREE.Group();
  const anims = [];
  const glow = m.glow || 0;
  const kind = m.kind || 'fish';
  const L = m.len || 1;
  const Hh = m.height || 0.35;
  const Ww = m.width || 0.26;
  const tailSize = m.tailSize || 1;

  const bodyTex = silhouette ? null : patternTexture(m, { hi: hiRes });
  const bodyMat = silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.5, depthWrite: false })
    : new THREE.MeshStandardMaterial({
      map: bodyTex,
      color: bodyTex ? 0xffffff : m.color,
      roughness: 0.38,
      metalness: 0.14,
      emissive: new THREE.Color(m.color),
      emissiveIntensity: glow * 0.55,
      envMapIntensity: 0.75,
    });
  const finBase = m.fin || m.color;
  const finTex = silhouette ? null : finTexture(finBase);
  const finMat = silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({
      map: finTex,
      color: finTex ? 0xffffff : finBase,
      roughness: 0.46,
      metalness: 0.06,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(finBase),
      emissiveIntensity: glow * 0.35,
      envMapIntensity: 0.55,
    });
  const finSoft = silhouette
    ? finMat
    : new THREE.MeshStandardMaterial({
      color: finBase, roughness: 0.5, metalness: 0.05, transparent: true, opacity: 0.8,
      side: THREE.DoubleSide, emissive: new THREE.Color(finBase), emissiveIntensity: glow * 0.3,
    });
  const boneMat = silhouette ? null : basicMat(0xf3ecd8);
  const mouthMat = silhouette ? null : mat(shade(m.color, 0.42), { roughness: 0.9 });

  const body = new THREE.Group();
  group.add(body);

  const eyeWhite = silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0xf8fcff);
  const eyeBlack = silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0x101418);
  const glintMat = silhouette ? eyeBlack : basicMat(0xffffff);

  let noseX = L * 0.5;
  const eyeR = Math.max(0.018, Math.min(0.075, Hh * 0.15)) * (m.eyes || 1);

  const addEyes = (x = L * 0.33, y = Hh * 0.12, z = Ww * 0.45, size = eyeR) => {
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(sphereLo(), eyeWhite);
      w.scale.setScalar(size);
      w.position.set(x, y, side * z);
      body.add(w);
      const p = new THREE.Mesh(sphereLo(), eyeBlack);
      p.scale.setScalar(size * 0.58);
      p.position.set(x + size * 0.22, y + size * 0.02, side * (z + size * 0.52));
      body.add(p);
      if (!silhouette) {
        const gl = new THREE.Mesh(sphereLo(), glintMat);
        gl.scale.setScalar(size * 0.2);
        gl.position.set(x + size * 0.42, y + size * 0.42, side * (z + size * 0.76));
        body.add(gl);
      }
    }
  };

  // 꼬리 — 몸통 꼬리 자루에 밑동을 겹쳐 붙인다
  const addCaudal = (shapeKind = 'fan', size = tailSize, opts = {}) => {
    const pts = TAIL_SHAPES[shapeKind];
    if (!pts) return null;
    const t = shapeFin(pts, opts.soft ? finSoft : finMat, { smooth: shapeKind === 'fan' || shapeKind === 'round' || shapeKind === 'sail' });
    const sx = L * 0.235 * (opts.scaleX || 1) * size;
    const sy = Hh * 0.52 * (opts.scaleY || 1) * size;
    t.scale.set(sx, sy, Math.max(0.6, L * 0.5));
    t.position.set(-L * (opts.at || 0.465) + L * 0.012, opts.y || 0, 0);
    body.add(t);
    anims.push((tt) => { t.rotation.y = Math.sin(tt * 2.6 + 0.4) * 0.32; });
    return t;
  };
  // 등지느러미 — 몸통 윗면에 밑동을 박는다
  const addDorsal = (type = 'small', at = -L * 0.02, hScale = 1, opts = {}) => {
    const pts = DORSAL_SHAPES[type] || DORSAL_SHAPES.small;
    if (!pts) return null;
    const d = shapeFin(pts, opts.soft ? finSoft : finMat);
    const baseY = opts.baseY != null ? opts.baseY : Hh * 0.44;
    d.scale.set(L * 0.30 * (opts.scaleX || 1), Hh * (opts.scaleY || 0.52) * hScale, Math.max(0.6, L * 0.5));
    d.position.set(at, baseY, 0);
    body.add(d);
    anims.push((tt) => { d.rotation.z = Math.sin(tt * 1.9) * 0.035; });
    return d;
  };
  // 뒷지느러미
  const addAnal = (at = -L * 0.20, size = 1, opts = {}) => {
    const a = shapeFin(ANAL_SHAPES[opts.long ? 'long' : 'small'], finSoft);
    a.scale.set(L * 0.20 * size, Hh * 0.34 * size, Math.max(0.5, L * 0.4));
    a.position.set(at, -Hh * 0.40, 0);
    body.add(a);
    anims.push((tt) => { a.rotation.z = Math.sin(tt * 2.2) * 0.04; });
    return a;
  };
  // 가슴지느러미 — 몸 옆면에 붙어 옆에서도 또렷하게 보인다
  const addPectorals = (x = L * 0.14, y = -Hh * 0.08, z = Ww * 0.44, size = 1, opts = {}) => {
    for (const side of [-1, 1]) {
      const pts = opts.long ? [[0.02, 0.08], [-0.36, 0.30], [-0.92, 0.12], [-1.0, -0.06], [-0.5, -0.22], [-0.08, -0.12]] : PECTORAL_SHAPE;
      const p = shapeFin(pts, finSoft);
      p.scale.set(L * 0.17 * size, Hh * 0.62 * size, Math.max(0.5, L * 0.45));
      p.position.set(x, y, side * z);
      p.rotation.y = side * 0.62;
      p.rotation.z = -0.22;
      body.add(p);
      anims.push((tt) => { p.rotation.y = side * (0.62 + Math.sin(tt * 2.8 + side * 1.1) * 0.22); });
    }
  };
  // 배지느러미
  const addPelvics = (x = L * 0.02, y = -Hh * 0.36, z = Ww * 0.26, size = 1) => {
    for (const side of [-1, 1]) {
      const p = shapeFin(PELVIC_SHAPE, finSoft);
      p.scale.set(L * 0.11 * size, Hh * 0.30 * size, Math.max(0.4, L * 0.3));
      p.position.set(x, y, side * z);
      p.rotation.y = side * 0.35;
      p.rotation.z = -0.1;
      body.add(p);
      anims.push((tt) => { p.rotation.z = -0.1 + Math.sin(tt * 2.6 + side) * 0.1; });
    }
  };
  const addGills = (x = L * 0.25, count = 3) => {
    if (silhouette) return;
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        const g = new THREE.Mesh(boxGeo(), mat(shade(m.color, 0.68), { roughness: 0.7 }));
        g.scale.set(L * 0.008, Hh * 0.26, Ww * 0.008);
        g.position.set(x - i * L * 0.03, -Hh * 0.02, side * Ww * 0.475);
        g.rotation.z = -0.16;
        body.add(g);
      }
    }
  };
  const addLateral = (y = Hh * 0.04) => {
    if (silhouette) return;
    for (const side of [-1, 1]) {
      const line = new THREE.Mesh(boxGeo(), basicMat(shade(m.color, 0.66)));
      line.scale.set(L * 0.5, Hh * 0.012, Ww * 0.012);
      line.position.set(-L * 0.04, y, side * Ww * 0.49);
      body.add(line);
    }
  };
  const addMouth = (x = L * 0.455, y = -Hh * 0.04, w = 1) => {
    if (silhouette) return null;
    const mm = new THREE.Mesh(sphereLo(), mouthMat);
    mm.scale.set(L * 0.03 * w, Hh * 0.05 * w, Ww * 0.42 * w);
    mm.position.set(x, y, 0);
    body.add(mm);
    return mm;
  };
  const addTeeth = (x0 = L * 0.30, x1 = L * 0.44, y = -Hh * 0.07, n = 7, len = 0.05, zk = 0.16) => {
    if (silhouette) return;
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const tooth = new THREE.Mesh(coneGeo(), boneMat);
        tooth.scale.set(L * 0.011, L * len, L * 0.011);
        tooth.rotation.z = Math.PI;
        tooth.position.set(x0 + (x1 - x0) * (i / Math.max(1, n - 1)), y, side * Ww * zk);
        body.add(tooth);
      }
    }
  };

  const has = (name) => (m.extras || []).includes(name);
  const bodySegments = 26;
  const bodyRadial = 20;

  /* ── 체형별 몸통 ── */
  if (kind === 'ray' || (kind === 'fish' && has('flat'))) {
    // 가오리·가자미 — 납작한 마름모 몸 + 큰 날개지느러미 + 긴 꼬리
    const b = new THREE.Mesh(bodyGeometry({ L: L * 1.02, H: Hh * 1.1, W: Ww * 1.06, segments: 20, radial: 18, head: 0.30, tailW: 0.14 }), bodyMat);
    b.scale.set(0.92, 1, 0.94);
    body.add(b);
    for (const side of [-1, 1]) {
      const wing = shapeFin([
        [0.06, 0.0], [-L * 0.06, side * Ww * 0.44], [-L * 0.24, side * Ww * 0.98], [-L * 0.48, side * Ww * 1.0],
        [-L * 0.54, side * Ww * 0.52], [-L * 0.30, side * Ww * 0.16],
      ], finSoft, { smooth: true });
      wing.rotation.x = -Math.PI / 2;
      wing.position.set(L * 0.10, -Hh * 0.02, 0);
      body.add(wing);
      anims.push((t) => { wing.rotation.z = side * Math.sin(t * 1.7 + side * 0.3) * 0.30; });
    }
    // 꼬리 (채찍) — 몸 뒤에 이어 붙인다
    const tailLen = L * (kind === 'ray' ? 0.95 : 0.5);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(L * 0.006, L * 0.026, tailLen, 6), bodyMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-L * 0.44 - tailLen * 0.44, Hh * 0.02, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.x = Math.sin(t * 2.0) * 0.09; });
    if (has('tailwhip')) {
      const spine = new THREE.Mesh(coneGeo(), mat(shade(m.color, 0.6)));
      spine.scale.set(L * 0.012, L * 0.07, L * 0.012);
      spine.rotation.z = Math.PI / 2;
      spine.position.set(-L * 0.44 - tailLen * 0.92, Hh * 0.02, 0);
      body.add(spine);
    }
    // 눈은 등 위쪽에
    addEyes(L * 0.20, Hh * 0.30, Ww * 0.13, Math.max(0.018, Hh * 0.13));
    addMouth(L * 0.40, -Hh * 0.10, 0.7);
    noseX = L * 0.42;
  } else if (kind === 'eel') {
    // 장어 — 긴 몸통 + 꼬리까지 이어지는 등·뒷지느러미
    const mesh = new THREE.Mesh(serpentGeometry(L * 0.98, Hh, Ww, { rings: 30, radial: 16, head: 0.88 }), bodyMat);
    body.add(mesh);
    const ridge = shapeFin([[L * 0.34, 0], [-L * 0.46, 0], [-L * 0.46, Hh * 0.55], [-L * 0.24, Hh * 0.62], [L * 0.2, Hh * 0.40]], finSoft, { smooth: false });
    ridge.position.set(0, Hh * 0.30, 0);
    body.add(ridge);
    const anal = shapeFin([[L * 0.22, 0], [-L * 0.46, 0], [-L * 0.46, -Hh * 0.5], [L * 0.1, -Hh * 0.34]], finSoft, { smooth: false });
    anal.position.set(0, -Hh * 0.30, 0);
    body.add(anal);
    const tail = shapeFin(TAIL_SHAPES.round, finMat, { smooth: true });
    tail.scale.set(L * 0.12, Hh * 0.8, Math.max(0.5, L * 0.4));
    tail.position.set(-L * 0.47, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 3.2 - 1.2) * 0.34; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 3.0) * 0.07; });
    addPectorals(L * 0.30, -Hh * 0.04, Ww * 0.42, 0.5);
    addEyes(L * 0.40, Hh * 0.16, Ww * 0.34, Math.max(0.016, Hh * 0.17));
    addMouth(L * 0.485, -Hh * 0.02, 0.7);
    noseX = L * 0.5;
  } else if (kind === 'whale' || kind === 'orca') {
    // 고래·용왕 — 매끈한 거대 몸통 + 가로 꼬리 + 긴 가슴지느러미
    const isOrca = kind === 'orca';
    const mesh = new THREE.Mesh(serpentGeometry(L, Hh, Ww, { rings: 28, radial: 22, head: isOrca ? 0.86 : 0.8 }), bodyMat);
    body.add(mesh);
    if (isOrca) {
      const belly = new THREE.Mesh(bodyGeometry({ L: L * 0.78, H: Hh * 0.5, W: Ww * 0.9, segments: 20, radial: 16, head: 0.2, tailW: 0.3 }), mat(m.belly || '#ffffff', { roughness: 0.55 }));
      belly.position.set(L * 0.04, -Hh * 0.26, 0);
      body.add(belly);
      for (const side of [-1, 1]) {
        const patch = new THREE.Mesh(sphereLo(), mat(m.belly || '#ffffff', { roughness: 0.5 }));
        patch.scale.set(L * 0.09, Hh * 0.07, Ww * 0.09);
        patch.position.set(L * 0.33, Hh * 0.24, side * Ww * 0.36);
        body.add(patch);
      }
      addEyes(L * 0.40, Hh * 0.16, Ww * 0.40, Math.max(0.016, Hh * 0.06));
    } else {
      if (!silhouette) {
        for (let i = 0; i < 6; i++) {
          const pleat = new THREE.Mesh(boxGeo(), mat(shade(m.belly || m.color, 0.9), { roughness: 0.9 }));
          pleat.scale.set(L * 0.22, Hh * 0.008, Ww * 0.014);
          pleat.position.set(L * (0.12 - i * 0.02), -Hh * 0.40, (i - 2.5) * Ww * 0.09);
          body.add(pleat);
        }
        const blow = new THREE.Mesh(new THREE.CylinderGeometry(Ww * 0.04, Ww * 0.05, Hh * 0.04, 8), mat(shade(m.color, 0.7)));
        blow.position.set(L * 0.26, Hh * 0.44, 0);
        body.add(blow);
      }
      addEyes(L * 0.40, Hh * 0.12, Ww * 0.40, Math.max(0.016, Hh * 0.055));
    }
    for (const side of [-1, 1]) {
      const p = shapeFin([[0.02, 0.05], [-0.55, 0.34], [-1.15, 0.14], [-0.95, -0.10], [-0.3, -0.16]], finSoft, { smooth: true });
      p.scale.set(L * (isOrca ? 0.34 : 0.42), Hh * (isOrca ? 0.8 : 1.0), Math.max(0.6, L * 0.5));
      p.position.set(L * 0.18, -Hh * 0.16, side * Ww * 0.42);
      p.rotation.y = side * 0.5;
      p.rotation.z = -0.12;
      body.add(p);
      anims.push((t) => { p.rotation.y = side * (0.5 + Math.sin(t * 1.3) * 0.12); });
    }
    if (m.dorsal !== 'none') {
      if (isOrca) {
        const d = shapeFin([[0.05, 0], [-0.05, 1.0], [-0.3, 0.5], [-0.28, 0]], finMat, { smooth: false });
        d.scale.set(L * 0.24, Hh * 0.95, Math.max(0.5, L * 0.4));
        d.position.set(-L * 0.01, Hh * 0.42, 0);
        body.add(d);
      } else {
        addDorsal(m.dorsal === 'small' ? 'small' : m.dorsal, -L * 0.06, 1.0, { scaleY: 0.55 });
      }
    }
    const fl = shapeFin(flukeShape(tailSize), finMat, { smooth: true });
    fl.scale.set(L * 0.20, Hh * 0.9, Math.max(0.6, L * 0.55));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(-L * 0.475, 0, 0);
    body.add(fl);
    anims.push((t) => { fl.rotation.z = Math.sin(t * 1.5 - 1.2) * 0.20; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.5) * 0.04; });
    addMouth(L * 0.47, -Hh * 0.12, 1.1);
    noseX = L * 0.5;
  } else if (kind === 'mosasaur') {
    // 모사사우루스 — 긴 몸 + 긴 턱 + 네 개의 노 지느러미 + 세로 꼬리지느러미
    const mesh = new THREE.Mesh(serpentGeometry(L, Hh, Ww, { rings: 30, radial: 20, head: 0.7 }), bodyMat);
    body.add(mesh);
    // 긴 주둥이
    const snout = new THREE.Mesh(bodyGeometry({ L: L * 0.5, H: Hh * 0.55, W: Ww * 0.62, segments: 14, radial: 14, head: 0.42, tailW: 0.3 }), bodyMat);
    snout.position.set(L * 0.56, -Hh * 0.04, 0);
    body.add(snout);
    addTeeth(L * 0.30, L * 0.78, -Hh * 0.10, 10, 0.045, 0.24);
    addMouth(L * 0.79, -Hh * 0.10, 1.0);
    addEyes(L * 0.32, Hh * 0.16, Ww * 0.38, Math.max(0.016, Hh * 0.08));
    // 노 지느러미 4개
    for (const side of [-1, 1]) {
      for (const [xp, sc] of [[L * 0.18, 1.0], [-L * 0.14, 0.82]]) {
        const p = shapeFin([[0.02, 0.06], [-0.45, 0.30], [-0.98, 0.06], [-0.7, -0.24], [-0.2, -0.18]], finSoft, { smooth: true });
        p.scale.set(L * 0.28 * sc, Hh * 0.55 * sc, Math.max(0.6, L * 0.5));
        p.position.set(xp, -Hh * 0.14, side * Ww * 0.40);
        p.rotation.y = side * 0.55;
        p.rotation.z = -0.1;
        body.add(p);
        anims.push((t) => { p.rotation.z = -0.1 + side * Math.sin(t * 1.4 + xp) * 0.16; });
      }
      // 등·배 쪽 작은 능선
      for (let i = 0; i < 10; i++) {
        const ridge = new THREE.Mesh(coneGeo(), mat(shade(m.color, 0.72), { roughness: 0.85 }));
        ridge.scale.set(L * 0.014, L * 0.035, L * 0.014);
        ridge.position.set(-L * 0.4 + i * L * 0.08, Hh * 0.44, 0);
        body.add(ridge);
      }
    }
    const tail = shapeFin(TAIL_SHAPES.crescent, finMat, { smooth: false });
    tail.scale.set(L * 0.19, Hh * 0.85, Math.max(0.5, L * 0.45));
    tail.position.set(-L * 0.47, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 2.2) * 0.3; });
    addDorsal('ridge', -L * 0.10, 0.8, { scaleY: 0.5 });
    noseX = L * 0.82;
  } else if (kind === 'plesio') {
    // 플레시오사우루스 — 긴 목 + 작은 머리 + 네 개의 큰 지느러미
    const torso = new THREE.Mesh(bodyGeometry({ L: L * 0.62, H: Hh * 1.05, W: Ww * 1.0, segments: 22, radial: 20, head: 0.26, tailW: 0.42 }), bodyMat);
    torso.position.set(-L * 0.1, 0, 0);
    body.add(torso);
    // 목 — 앞으로 뻗는 가느다란 마디
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(L * 0.16, Hh * 0.10, 0),
      new THREE.Vector3(L * 0.34, Hh * 0.20, 0),
      new THREE.Vector3(L * 0.46, Hh * 0.30, 0),
      new THREE.Vector3(L * 0.56, Hh * 0.34, 0),
    ]);
    const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 16, Hh * 0.20, 12, false), bodyMat);
    body.add(neck);
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.24, H: Hh * 0.46, W: Ww * 0.52, segments: 14, radial: 14, head: 0.4, tailW: 0.6 }), bodyMat);
    head.position.set(L * 0.62, Hh * 0.34, 0);
    body.add(head);
    addTeeth(L * 0.58, L * 0.72, Hh * 0.26, 6, 0.035, 0.2);
    addMouth(L * 0.735, Hh * 0.30, 0.7);
    addEyes(L * 0.62, Hh * 0.42, Ww * 0.24, Math.max(0.014, Hh * 0.10));
    for (const side of [-1, 1]) {
      for (const [xp, sc, tilt] of [[L * 0.02, 1.15, 0.3], [-L * 0.22, 0.95, -0.2]]) {
        const p = shapeFin([[0.02, 0.08], [-0.30, 0.44], [-0.86, 0.52], [-1.0, -0.04], [-0.5, -0.26]], finSoft, { smooth: true });
        p.scale.set(L * 0.30 * sc, Hh * 0.62 * sc, Math.max(0.6, L * 0.5));
        p.position.set(xp, -Hh * 0.20, side * Ww * 0.36);
        p.rotation.y = side * 0.6;
        p.rotation.z = -0.16 + tilt * 0.2;
        body.add(p);
        anims.push((t) => { p.rotation.z = -0.16 + tilt * 0.2 + side * Math.sin(t * 1.5 + xp) * 0.18; });
      }
    }
    // 짧은 꼬리
    const tail = new THREE.Mesh(serpentGeometry(L * 0.34, Hh * 0.4, Ww * 0.36, { rings: 10, radial: 12, head: 0.9 }), bodyMat);
    tail.position.set(-L * 0.52, 0, 0);
    body.add(tail);
    const fin = shapeFin([[0.02, 0], [-0.4, 0.5], [-0.8, 0.2], [-0.6, -0.3]], finSoft, { smooth: true });
    fin.scale.set(L * 0.10, Hh * 0.5, Math.max(0.5, L * 0.4));
    fin.position.set(-L * 0.66, 0, 0);
    body.add(fin);
    addDorsal('ridge', -L * 0.16, 0.7, { scaleY: 0.45 });
    noseX = L * 0.72;
  } else if (kind === 'dunkle') {
    // 둔클레오스테우스 — 뼈 갑옷 머리 + 이빨 대신 칼날 턱 + 두툼한 몸
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.9, H: Hh, W: Ww, segments: 24, radial: 20, head: 0.34, tailW: 0.24 }), bodyMat);
    body.add(b);
    const plateMat = silhouette ? bodyMat : mat(shade(m.belly || m.color, 1.06), { roughness: 0.45, metalness: 0.25 });
    const headPlate = new THREE.Mesh(bodyGeometry({ L: L * 0.42, H: Hh * 0.96, W: Ww * 0.96, segments: 16, radial: 18, head: 0.5, tailW: 0.8 }), plateMat);
    headPlate.position.set(L * 0.34, Hh * 0.04, 0);
    body.add(headPlate);
    // 갑옷 마디
    for (let i = 0; i < 4; i++) {
      const seam = new THREE.Mesh(boxGeo(), mat(shade(m.color, 0.62)));
      seam.scale.set(L * 0.012, Hh * 0.82, Ww * 0.9);
      seam.position.set(L * (0.16 + i * 0.06), Hh * 0.02, 0);
      body.add(seam);
    }
    // 위·아래 뼈 칼날
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(coneGeo(), boneMat);
        blade.scale.set(L * 0.014, L * 0.08, L * 0.012);
        blade.rotation.z = Math.PI;
        blade.position.set(L * (0.30 + i * 0.055), -Hh * 0.12, side * Ww * 0.24);
        body.add(blade);
      }
    }
    addMouth(L * 0.54, -Hh * 0.06, 1.2);
    addEyes(L * 0.40, Hh * 0.18, Ww * 0.40, Math.max(0.014, Hh * 0.07));
    addDorsal('hump', -L * 0.10, 1.0, { scaleY: 0.5 });
    addAnal(-L * 0.22);
    addPectorals(L * 0.12, -Hh * 0.16, Ww * 0.42, 0.9);
    addPelvics(-L * 0.04, -Hh * 0.38, Ww * 0.24, 0.8);
    const tail = shapeFin(TAIL_SHAPES.crescent, finMat, { smooth: false });
    tail.scale.set(L * 0.18, Hh * 0.75, Math.max(0.5, L * 0.45));
    tail.position.set(-L * 0.455, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 2.2) * 0.3; });
    body.add(tail);
    noseX = L * 0.56;
  } else if (kind === 'hammer' || kind === 'saw' || kind === 'helico' || kind === 'shark') {
    // 상어류 — 실제 상어 체형 전용 빌더 (주둥이·지느러미·꼬리·아가미·입·이빨·망치머리·톱·나선이빨)
    noseX = buildShark(kind, { id: def.id, m, body, bodyMat, finMat, finSoft, boneMat, mouthMat, eyeBlack, glintMat, silhouette, anims, L, Hh, Ww, tailSize, has });
  } else if (kind === 'livyatan') {
    // 레비아탄 멜비레이 — 거대한 둥근 이마(향유기관)와 어른 팔만 한 이빨을 가진 거대 향유고래
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.88, H: Hh, W: Ww, segments: 26, radial: 22, head: 0.9, tailW: 0.3 }), bodyMat);
    b.position.set(-L * 0.04, 0, 0);
    body.add(b);
    // 둥근 이마(향유기관) — 앞쪽 위로 불룩한 거대한 머리
    const forehead = new THREE.Mesh(bodyGeometry({ L: L * 0.42, H: Hh * 0.84, W: Ww * 0.94, segments: 18, radial: 20, head: 0.66, tailW: 0.96 }), bodyMat);
    forehead.position.set(L * 0.30, Hh * 0.14, 0);
    body.add(forehead);
    // 가느다란 아래턱
    const jaw = new THREE.Mesh(bodyGeometry({ L: L * 0.36, H: Hh * 0.16, W: Ww * 0.6, segments: 14, radial: 12, head: 0.5, tailW: 0.7 }), mat(m.belly || '#e8eef2', { roughness: 0.6 }));
    jaw.position.set(L * 0.34, -Hh * 0.34, 0);
    body.add(jaw);
    // 아래턱에서 위로 솟은 거대한 이빨
    if (!silhouette) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const tooth = new THREE.Mesh(coneGeo(), boneMat);
          tooth.scale.set(L * 0.017, L * 0.08, L * 0.017);
          tooth.position.set(L * (0.27 + i * 0.032), -Hh * 0.26, side * Ww * 0.16);
          body.add(tooth);
        }
      }
    }
    addEyes(L * 0.22, -Hh * 0.04, Ww * 0.44, Math.max(0.014, Hh * 0.055));
    addMouth(L * 0.51, -Hh * 0.22, 0.9);
    addDorsal('small', -L * 0.14, 1.0, { scaleY: 0.35 });
    for (const side of [-1, 1]) {
      const p = shapeFin([[0.02, 0.05], [-0.55, 0.34], [-1.15, 0.14], [-0.95, -0.10], [-0.3, -0.16]], finSoft, { smooth: true });
      p.scale.set(L * 0.34, Hh * 0.68, Math.max(0.6, L * 0.5));
      p.position.set(L * 0.12, -Hh * 0.26, side * Ww * 0.42);
      p.rotation.y = side * 0.5;
      body.add(p);
      anims.push((t) => { p.rotation.y = side * (0.5 + Math.sin(t * 1.3) * 0.12); });
    }
    const fl = shapeFin(flukeShape(tailSize), finMat, { smooth: true });
    fl.scale.set(L * 0.22, Hh * 0.95, Math.max(0.6, L * 0.55));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(-L * 0.465, 0, 0);
    body.add(fl);
    anims.push((t) => { fl.rotation.z = Math.sin(t * 1.4 - 1.2) * 0.2; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.3) * 0.04; });
    noseX = L * 0.54;
  } else if (kind === 'basilo') {
    // 바실로사우르스 — 길고 뱀 같은 몸 + 작은 머리 + 가로 꼬리지느러미
    const mesh = new THREE.Mesh(serpentGeometry(L * 0.94, Hh, Ww, { rings: 34, radial: 18, head: 0.92 }), bodyMat);
    body.add(mesh);
    const snout = new THREE.Mesh(bodyGeometry({ L: L * 0.26, H: Hh * 0.64, W: Ww * 0.68, segments: 12, radial: 14, head: 0.38, tailW: 0.9 }), bodyMat);
    snout.position.set(L * 0.50, 0, 0);
    body.add(snout);
    addTeeth(L * 0.52, L * 0.62, -Hh * 0.10, 5, 0.035, 0.2);
    addMouth(L * 0.62, -Hh * 0.06, 0.7);
    addEyes(L * 0.42, Hh * 0.14, Ww * 0.4, Math.max(0.012, Hh * 0.14));
    const ridge = shapeFin([[L * 0.32, 0], [-L * 0.44, 0], [-L * 0.44, Hh * 0.26], [-L * 0.1, Hh * 0.34], [L * 0.18, Hh * 0.22]], finSoft, { smooth: false });
    ridge.position.set(0, Hh * 0.36, 0);
    body.add(ridge);
    addPectorals(L * 0.24, -Hh * 0.16, Ww * 0.40, 0.55);
    const fl = shapeFin(flukeShape(tailSize), finMat, { smooth: true });
    fl.scale.set(L * 0.16, Hh * 0.9, Math.max(0.6, L * 0.42));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(-L * 0.47, 0, 0);
    body.add(fl);
    anims.push((t) => { fl.rotation.z = Math.sin(t * 2.0 - 1.2) * 0.24; });
    anims.push((t) => { body.rotation.y = Math.sin(t + 0.3) * 0.08; });
    noseX = L * 0.62;
  } else if (kind === 'krono') {
    // 크로노사우르스 — 짧고 굵은 목 + 거대한 두개골 + 네 개의 큰 지느러미 (플리오사우루스)
    const torso = new THREE.Mesh(bodyGeometry({ L: L * 0.66, H: Hh, W: Ww, segments: 24, radial: 20, head: 0.4, tailW: 0.42 }), bodyMat);
    torso.position.set(-L * 0.08, 0, 0);
    body.add(torso);
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(L * 0.14, Hh * 0.08, 0),
      new THREE.Vector3(L * 0.24, Hh * 0.14, 0),
      new THREE.Vector3(L * 0.34, Hh * 0.18, 0),
    ]);
    const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 10, Hh * 0.34, 14, false), bodyMat);
    body.add(neck);
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.38, H: Hh * 0.66, W: Ww * 0.68, segments: 16, radial: 16, head: 0.5, tailW: 0.92 }), bodyMat);
    head.position.set(L * 0.50, Hh * 0.20, 0);
    body.add(head);
    addTeeth(L * 0.46, L * 0.68, Hh * 0.08, 8, 0.05, 0.2);
    addMouth(L * 0.68, Hh * 0.12, 0.9);
    addEyes(L * 0.44, Hh * 0.32, Ww * 0.32, Math.max(0.014, Hh * 0.12));
    for (const side of [-1, 1]) {
      for (const [xp, sc, tilt] of [[L * 0.02, 1.2, 0.3], [-L * 0.24, 1.0, -0.2]]) {
        const p = shapeFin([[0.02, 0.08], [-0.30, 0.44], [-0.86, 0.52], [-1.0, -0.04], [-0.5, -0.26]], finSoft, { smooth: true });
        p.scale.set(L * 0.30 * sc, Hh * 0.66 * sc, Math.max(0.6, L * 0.5));
        p.position.set(xp, -Hh * 0.16, side * Ww * 0.36);
        p.rotation.y = side * 0.6;
        p.rotation.z = -0.16 + tilt * 0.2;
        body.add(p);
        anims.push((t) => { p.rotation.z = -0.16 + tilt * 0.2 + side * Math.sin(t * 1.5 + xp) * 0.18; });
      }
    }
    const tail = new THREE.Mesh(serpentGeometry(L * 0.30, Hh * 0.42, Ww * 0.38, { rings: 10, radial: 12, head: 0.9 }), bodyMat);
    tail.position.set(-L * 0.54, 0, 0);
    body.add(tail);
    const fin = shapeFin([[0.02, 0], [-0.4, 0.5], [-0.8, 0.2], [-0.6, -0.3]], finSoft, { smooth: true });
    fin.scale.set(L * 0.10, Hh * 0.5, Math.max(0.5, L * 0.4));
    fin.position.set(-L * 0.66, 0, 0);
    body.add(fin);
    addDorsal('ridge', -L * 0.14, 0.7, { scaleY: 0.4 });
    noseX = L * 0.68;
  } else if (kind === 'perucetus') {
    // 페투세투스 — 초거대 중량급 고대 고래: 둥글고 두툼한 몸 + 작은 머리 + 짧은 지느러미
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.92, H: Hh, W: Ww, segments: 28, radial: 24, head: 0.56, tailW: 0.26 }), bodyMat);
    body.add(b);
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.26, H: Hh * 0.56, W: Ww * 0.6, segments: 14, radial: 16, head: 0.55, tailW: 0.8 }), bodyMat);
    head.position.set(L * 0.44, -Hh * 0.08, 0);
    body.add(head);
    addMouth(L * 0.56, -Hh * 0.16, 0.9);
    addEyes(L * 0.36, -Hh * 0.04, Ww * 0.36, Math.max(0.012, Hh * 0.05));
    if (!silhouette) {
      for (let i = 0; i < 5; i++) {
        const pleat = new THREE.Mesh(boxGeo(), mat(shade(m.belly || m.color, 0.88), { roughness: 0.9 }));
        pleat.scale.set(L * 0.30, Hh * 0.012, Ww * 0.02);
        pleat.position.set(L * (0.10 - i * 0.03), -Hh * 0.40, Ww * 0.08 + (i - 2) * Ww * 0.08);
        body.add(pleat);
      }
    }
    for (const side of [-1, 1]) {
      const p = shapeFin([[0.02, 0.05], [-0.5, 0.30], [-1.0, 0.12], [-0.8, -0.12], [-0.28, -0.14]], finSoft, { smooth: true });
      p.scale.set(L * 0.22, Hh * 0.44, Math.max(0.6, L * 0.4));
      p.position.set(L * 0.18, -Hh * 0.34, side * Ww * 0.44);
      p.rotation.y = side * 0.5;
      body.add(p);
      anims.push((t) => { p.rotation.y = side * (0.5 + Math.sin(t * 1.1) * 0.1); });
    }
    const fl = shapeFin(flukeShape(tailSize), finMat, { smooth: true });
    fl.scale.set(L * 0.18, Hh * 0.7, Math.max(0.6, L * 0.5));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(-L * 0.47, 0, 0);
    body.add(fl);
    anims.push((t) => { fl.rotation.z = Math.sin(t * 1.2 - 1.2) * 0.16; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.2) * 0.035; });
    noseX = L * 0.56;
  } else if (kind === 'ichthyo') {
    // 킴보스폰딜로스 — 유선형 어룡: 길고 뾰족한 주둥이 + 큰 눈 + 세로 초승달 꼬리
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.84, H: Hh, W: Ww, segments: 26, radial: 20, head: 0.34, tailW: 0.2 }), bodyMat);
    body.add(b);
    const snout = new THREE.Mesh(bodyGeometry({ L: L * 0.40, H: Hh * 0.40, W: Ww * 0.44, segments: 14, radial: 14, head: 0.28, tailW: 0.9 }), bodyMat);
    snout.position.set(L * 0.46, -Hh * 0.02, 0);
    body.add(snout);
    addTeeth(L * 0.40, L * 0.62, -Hh * 0.10, 8, 0.03, 0.16);
    addMouth(L * 0.64, -Hh * 0.06, 0.6);
    addEyes(L * 0.26, Hh * 0.14, Ww * 0.40, Math.max(0.016, Hh * 0.2));
    addDorsal('shark', -L * 0.02, 1.0, { scaleY: 0.55 });
    addPectorals(L * 0.14, -Hh * 0.18, Ww * 0.42, 0.85);
    addPelvics(-L * 0.16, -Hh * 0.34, Ww * 0.24, 0.7);
    const tail = shapeFin(TAIL_SHAPES.crescent, finMat, { smooth: false });
    tail.scale.set(L * 0.20, Hh * 0.9, Math.max(0.5, L * 0.45));
    tail.position.set(-L * 0.44, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 2.4) * 0.3; });
    noseX = L * 0.66;
  } else if (kind === 'ortho') {
    // 오르토세라스 — 곧은 원뿔 껍데기(마디 고리) + 앞쪽 머리와 촉수
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(Ww * 0.62, Ww * 0.06, L * 0.86, 18, 6, false), bodyMat);
    cone.rotation.z = -Math.PI / 2;
    cone.position.set(-L * 0.04, 0, 0);
    body.add(cone);
    if (!silhouette) {
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const rx = -L * 0.38 + t * L * 0.70;
        const rr = Ww * (0.10 + t * 0.50);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, Ww * 0.045, 8, 20), finMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(rx, 0, 0);
        body.add(ring);
      }
    }
    const head = new THREE.Mesh(sphereLo(), bodyMat);
    head.scale.set(L * 0.12, Hh * 0.44, Ww * 0.5);
    head.position.set(L * 0.40, 0, 0);
    body.add(head);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tnt = new THREE.Mesh(coneGeo(), finMat);
      tnt.scale.set(L * 0.03, L * 0.16, L * 0.03);
      tnt.rotation.z = -Math.PI / 2;
      tnt.position.set(L * 0.50, Math.sin(a) * Hh * 0.22, Math.cos(a) * Ww * 0.22);
      body.add(tnt);
    }
    addEyes(L * 0.36, Hh * 0.14, Ww * 0.36, Math.max(0.014, Hh * 0.16));
    addMouth(L * 0.49, 0, 0.6);
    const funnel = new THREE.Mesh(coneGeo(), finMat);
    funnel.scale.set(L * 0.05, L * 0.12, L * 0.05);
    funnel.rotation.z = Math.PI / 2;
    funnel.position.set(L * 0.30, -Hh * 0.30, 0);
    body.add(funnel);
    noseX = L * 0.54;
  } else if (kind === 'kraken') {
    // 문어·크라켄 — 매끈한 머리 + 부드러운 다리
    const headMesh = new THREE.Mesh(bodyGeometry({ L: L * 0.62, H: Hh * 1.05, W: Ww * 1.0, segments: 20, radial: 20, head: 0.34, tailW: 0.45 }), bodyMat);
    headMesh.rotation.z = Math.PI / 2;
    headMesh.position.set(L * 0.04, Hh * 0.66, 0);
    body.add(headMesh);
    const mantle = new THREE.Mesh(sphereGeo(), bodyMat);
    mantle.scale.set(L * 0.20, Hh * 0.42, Ww * 0.42);
    mantle.position.set(0, Hh * 1.12, 0);
    body.add(mantle);
    const tip = new THREE.Mesh(coneGeo(), bodyMat);
    tip.scale.set(Ww * 0.22, Hh * 0.30, Ww * 0.22);
    tip.position.set(0, Hh * 1.54, 0);
    body.add(tip);
    anims.push((t) => { mantle.scale.y = Hh * 0.42 * (1 + Math.sin(t * 1.3) * 0.045); });
    const legs = m.legs || 8;
    const legScale = m.legScale || 1;
    for (let i = 0; i < legs; i++) {
      const a = (i / legs) * TAU;
      const leg = new THREE.Group();
      leg.position.set(0, Hh * 0.42, 0);
      let parent = leg;
      for (let s = 0; s < 6; s++) {
        const joint = new THREE.Group();
        joint.position.y = -0.075 * L * legScale;
        const piece = new THREE.Mesh(cylGeo(), s > 4 ? finSoft : bodyMat);
        const r = 0.06 * L * (1 - s * 0.09);
        piece.scale.set(r, 0.16 * L * legScale, r);
        joint.add(piece);
        parent.add(joint);
        parent = joint;
        anims.push((t) => {
          joint.rotation.z = Math.sin(t * 1.9 + i * 0.8 + s * 0.55) * (0.08 + s * 0.015);
          joint.rotation.x = Math.cos(t * 1.5 + i * 0.5 + s * 0.4) * (0.06 + s * 0.012);
        });
      }
      leg.rotation.y = a;
      leg.rotation.x = 0.34 + (i % 3) * 0.08;
      body.add(leg);
    }
    if (has('ears')) {
      for (const side of [-1, 1]) {
        const ear = shapeFin([[0, 0], [-0.2, 0.4], [-0.5, 0.46], [-0.4, 0.06]], finSoft);
        ear.scale.set(L * 0.7, Hh * 0.6, Math.max(0.5, L * 0.4));
        ear.position.set(L * 0.02, Hh * 1.05, side * Ww * 0.30);
        ear.rotation.y = side * 0.6;
        body.add(ear);
        anims.push((t) => { ear.rotation.z = side * Math.sin(t * 2.2 + side) * 0.2; });
      }
    }
    addEyes(L * 0.12, Hh * 0.80, Ww * 0.46, Math.max(0.02, 0.085 * L));
    addMouth(L * 0.10, Hh * 0.46, 0.7);
    noseX = L * 0.35;
  } else if (kind === 'squid') {
    // 오징어 — 원뿔 몸통 + 삼각지느러미 + 여덟 팔 + 두 긴 촉수
    const mantle = new THREE.Mesh(bodyGeometry({ L: L * 1.05, H: Hh * 0.95, W: Ww * 0.95, segments: 18, radial: 18, head: 0.26, tailW: 0.06 }), bodyMat);
    mantle.position.set(-L * 0.24, 0, 0);
    body.add(mantle);
    for (const side of [-1, 1]) {
      const fin = shapeFin([[0, 0.02], [-0.34, 0.34], [-0.6, 0.06], [-0.34, -0.24]], finMat, { smooth: true });
      fin.scale.set(L * 0.44, Hh * 1.15, Math.max(0.5, L * 0.4));
      fin.position.set(-L * 0.5, 0, 0);
      fin.rotation.x = -Math.PI / 2;
      fin.rotation.z = side * 0.1;
      body.add(fin);
      anims.push((t) => { fin.rotation.z = side * (0.1 + Math.sin(t * 2.3) * 0.14); });
    }
    const head = new THREE.Mesh(sphereGeo(), bodyMat);
    head.scale.set(L * 0.14, Hh * 0.46, Ww * 0.5);
    head.position.set(L * 0.24, 0, 0);
    body.add(head);
    // 여덟 팔 — 머리 앞에서 짧게 뻗는다
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(L * 0.014, L * 0.026, L * 0.46, 6), bodyMat);
      arm.rotation.z = Math.PI / 2 - 0.18;
      arm.rotation.x = Math.cos(a) * 0.30;
      arm.rotation.y = Math.sin(a) * 0.55;
      arm.position.set(L * 0.48, -Hh * 0.02 + Math.cos(a) * Ww * 0.16, Math.sin(a) * Ww * 0.28);
      body.add(arm);
      anims.push((t) => { arm.rotation.y = Math.sin(t * 2.1 + i) * 0.22 + Math.sin(a) * 0.55; });
    }
    // 두 긴 촉수 + 끝의 창
    for (const side of [-1, 1]) {
      const tent = new THREE.Mesh(new THREE.CylinderGeometry(L * 0.011, L * 0.020, L * 0.9, 6), bodyMat);
      tent.rotation.z = Math.PI / 2;
      tent.rotation.x = side * 0.18;
      tent.position.set(L * 0.92, -Hh * 0.06, side * Ww * 0.14);
      body.add(tent);
      const club = new THREE.Mesh(sphereLo(), finSoft);
      club.scale.set(L * 0.055, L * 0.038, L * 0.038);
      club.position.set(L * 1.36, -Hh * 0.06, side * Ww * 0.2);
      body.add(club);
      anims.push((t) => { tent.rotation.x = side * 0.18 + Math.sin(t * 1.4) * 0.12; });
    }
    addEyes(L * 0.28, Hh * 0.12, Ww * 0.40, Math.max(0.016, 0.065 * L));
    noseX = L * 0.4;
  } else if (kind === 'horse') {
    // 해마 — S자 몸 + 말린 꼬리 + 등·가슴지느러미
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(L * 0.14, Hh * 0.50, 0),
      new THREE.Vector3(L * 0.02, Hh * 0.20, 0),
      new THREE.Vector3(L * 0.08, -Hh * 0.05, 0),
      new THREE.Vector3(L * 0.0, -Hh * 0.32, 0),
      new THREE.Vector3(-L * 0.14, -Hh * 0.48, 0),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, Hh * 0.17, 12, false), bodyMat);
    body.add(tube);
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.30, H: Hh * 0.40, W: Ww * 0.66, segments: 12, radial: 14, head: 0.42, tailW: 0.7 }), bodyMat);
    head.position.set(L * 0.20, Hh * 0.52, 0);
    body.add(head);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(Hh * 0.05, Hh * 0.065, L * 0.24, 8), bodyMat);
    snout.rotation.z = Math.PI / 2;
    snout.position.set(L * 0.36, Hh * 0.47, 0);
    body.add(snout);
    const crown = shapeFin([[0, 0], [-0.02, 0.2], [-0.14, 0.24], [-0.18, 0.04]], finSoft);
    crown.scale.set(L * 0.5, Hh * 0.55, Math.max(0.4, L * 0.3));
    crown.position.set(L * 0.16, Hh * 0.70, 0);
    body.add(crown);
    const curl = new THREE.Mesh(new THREE.TorusGeometry(Hh * 0.11, Hh * 0.035, 6, 14, Math.PI * 1.5), bodyMat);
    curl.position.set(-L * 0.15, -Hh * 0.47, 0);
    curl.rotation.z = 0.6;
    body.add(curl);
    anims.push((t) => { curl.rotation.z = 0.6 + Math.sin(t * 2.1) * 0.1; });
    const d = shapeFin(DORSAL_SHAPES.small, finSoft);
    d.scale.set(L * 0.34, Hh * 0.34, Math.max(0.4, L * 0.3));
    d.position.set(-L * 0.02, -Hh * 0.12, 0);
    d.rotation.y = 0.4;
    body.add(d);
    for (const side of [-1, 1]) {
      const p = shapeFin([[0, 0.02], [-0.1, 0.12], [-0.22, 0.0], [-0.08, -0.08]], finSoft);
      p.scale.set(L * 0.26, Hh * 0.30, Math.max(0.4, L * 0.25));
      p.position.set(L * 0.10, Hh * 0.18, side * Ww * 0.34);
      p.rotation.y = side * 0.5;
      body.add(p);
      anims.push((t) => { p.rotation.z = side * Math.sin(t * 4) * 0.26; });
    }
    addEyes(L * 0.24, Hh * 0.56, Ww * 0.20, Math.max(0.012, 0.048 * L));
    addMouth(L * 0.46, Hh * 0.44, 0.5);
    noseX = L * 0.48;
  } else if (kind === 'shrimp') {
    // 새우 — 마디진 몸 + 긴 더듬이 + 부채꼬리 + 헤엄다리
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(bodyGeometry({ L: L * 0.28, H: Hh * 0.92, W: Ww * 0.9, segments: 8, radial: 12, head: 0.3, tailW: 0.68 }), bodyMat);
      const k = 1 - i * 0.1;
      seg.scale.set(k, k, k);
      seg.position.set(L * (0.24 - i * 0.105), -Hh * 0.04 - i * 0.012, 0);
      body.add(seg);
    }
    const head = new THREE.Mesh(bodyGeometry({ L: L * 0.36, H: Hh * 1.05, W: Ww * 1.0, segments: 10, radial: 14, head: 0.5, tailW: 0.7 }), bodyMat);
    head.position.set(L * 0.32, Hh * 0.02, 0);
    body.add(head);
    const rostrum = new THREE.Mesh(coneGeo(), finSoft);
    rostrum.scale.set(0.022 * L, 0.24 * L, 0.022 * L);
    rostrum.rotation.z = -Math.PI / 2;
    rostrum.position.set(L * 0.52, Hh * 0.12, 0);
    body.add(rostrum);
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(cylGeo(), finSoft);
      ant.scale.set(0.008 * L, 0.8 * L, 0.008 * L);
      ant.rotation.z = Math.PI / 2 - 0.16;
      ant.rotation.x = side * 0.32;
      ant.position.set(L * 0.52, Hh * 0.20, side * Ww * 0.1);
      body.add(ant);
      anims.push((t) => { ant.rotation.x = side * 0.32 + Math.sin(t * 2.2 + side) * 0.1; });
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Mesh(cylGeo(), finSoft);
        leg.scale.set(0.007 * L, 0.16 * L, 0.007 * L);
        leg.position.set(L * (0.26 - i * 0.085), -Hh * 0.40, side * Ww * 0.26);
        leg.rotation.x = side * 0.5;
        body.add(leg);
        anims.push((t) => { leg.rotation.z = Math.sin(t * 4.4 + i + side) * 0.26; });
      }
    }
    const tail = shapeFin(TAIL_SHAPES.fan, finMat, { smooth: true });
    tail.scale.set(L * 0.12, Hh * 0.5, Math.max(0.4, L * 0.35));
    tail.position.set(-L * 0.355, -Hh * 0.1, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 4) * 0.32; });
    anims.push((t) => { body.rotation.z = Math.sin(t * 2.2) * 0.04; });
    addEyes(L * 0.38, Hh * 0.24, Ww * 0.30, 0.032 * L);
    noseX = L * 0.56;
  } else if (kind === 'blob') {
    // 블롭피쉬 — 젤리 같은 몸 + 처진 입
    const blob = new THREE.Mesh(bodyGeometry({ L: L * 0.92, H: Hh * 1.2, W: Ww * 1.2, segments: 18, radial: 20, head: 0.42, tailW: 0.5 }), bodyMat);
    blob.scale.set(0.94, 0.94, 0.94);
    body.add(blob);
    addMouth(L * 0.42, -Hh * 0.16, 0.9);
    addEyes(L * 0.26, Hh * 0.12, Ww * 0.40, Math.max(0.02, 0.05 * L));
    addCaudal('round', 0.7, { soft: true, scaleY: 0.8 });
    addDorsal('hump', -L * 0.04, 0.8);
    addPectorals(L * 0.10, -Hh * 0.16, Ww * 0.36, 0.7);
    addPelvics(-L * 0.02, -Hh * 0.44, Ww * 0.2, 0.6);
    anims.push((t) => { body.rotation.z = Math.sin(t * 1.1) * 0.035; });
    noseX = L * 0.48;
  } else if (kind === 'croc') {
    // 악어 — 낮고 넓적한 몸통 · 둥근 U자 주둥이 · 눈두덩 · 등 골판 · 꺾인 네 다리 · 긴 꼬리
    // 구형 UV에서 나오는 소용돌이 무늬를 피하려고 악어는 단색 가죽 재질을 쓴다
    const skinMat = silhouette ? bodyMat : mat(shade(m.color, 1.04), { roughness: 0.46, metalness: 0.12 });
    const bellyMat = mat(m.belly || '#c8cfa8', { roughness: 0.80, metalness: 0.03 });
    const scuteMat = mat(shade(m.color, 0.72), { roughness: 0.88, metalness: 0.03, flatShading: true });
    const clawMat = silhouette ? boneMat : basicMat(0xe6dfc8);
    const eyeGold = silhouette ? eyeBlack : mat(0xd8a01e, { roughness: 0.35, metalness: 0.1, emissive: 0x6a4a08, emissiveIntensity: 0.35 });
    const eyeSlit = silhouette ? eyeBlack : basicMat(0x140f06);

    // ── 몸통: 가슴·허리·골반이 겹치는 납작한 타원 ──
    const torso = new THREE.Mesh(sphereGeo(), skinMat);
    torso.scale.set(L * 0.27, Hh * 0.56, Ww * 0.82);
    torso.position.set(L * 0.01, 0, 0);
    body.add(torso);
    const chest = new THREE.Mesh(sphereGeo(), skinMat);
    chest.scale.set(L * 0.17, Hh * 0.50, Ww * 0.76);
    chest.position.set(L * 0.20, 0, 0);
    body.add(chest);
    const hips = new THREE.Mesh(sphereGeo(), skinMat);
    hips.scale.set(L * 0.18, Hh * 0.50, Ww * 0.72);
    hips.position.set(-L * 0.20, 0, 0);
    body.add(hips);
    const belly = new THREE.Mesh(sphereGeo(), bellyMat);
    belly.scale.set(L * 0.33, Hh * 0.14, Ww * 0.62);
    belly.position.set(L * 0.01, -Hh * 0.30, 0);
    body.add(belly);

    // ── 머리: 목 → 머리뼈 ──
    const neck = new THREE.Mesh(sphereGeo(), skinMat);
    neck.scale.set(L * 0.10, Hh * 0.44, Ww * 0.66);
    neck.position.set(L * 0.31, Hh * 0.01, 0);
    body.add(neck);
    const skull = new THREE.Mesh(sphereGeo(), skinMat);
    skull.scale.set(L * 0.115, Hh * 0.36, Ww * 0.62);
    skull.position.set(L * 0.37, Hh * 0.06, 0);
    body.add(skull);

    // ── 위턱: 위에서 보면 둥근 U자, 옆에서 보면 납작한 긴 주둥이 ──
    const snoutLen = L * 0.34;
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(Ww * 0.27, Ww * 0.38, snoutLen, 14, 1), skinMat);
    snout.rotation.z = Math.PI / 2;
    snout.scale.set(0.34, 1, 1);
    snout.position.set(L * 0.40 + snoutLen * 0.5, Hh * 0.05, 0);
    body.add(snout);
    const snoutTip = new THREE.Mesh(sphereGeo(), skinMat);
    snoutTip.scale.set(L * 0.035, Hh * 0.17, Ww * 0.29);
    snoutTip.position.set(L * 0.735, Hh * 0.05, 0);
    body.add(snoutTip);

    // ── 아래턱: 뒤쪽을 축으로 살짝 벌어진다 ──
    const jawGroup = new THREE.Group();
    jawGroup.position.set(L * 0.40, -Hh * 0.06, 0);
    body.add(jawGroup);
    const jawLen = L * 0.31;
    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(Ww * 0.23, Ww * 0.31, jawLen, 12, 1), bellyMat);
    jaw.rotation.z = Math.PI / 2;
    jaw.scale.set(0.30, 1, 1);
    jaw.position.set(jawLen * 0.5, -Hh * 0.05, 0);
    jawGroup.add(jaw);
    const jawTip = new THREE.Mesh(sphereGeo(), bellyMat);
    jawTip.scale.set(L * 0.03, Hh * 0.12, Ww * 0.24);
    jawTip.position.set(jawLen - L * 0.01, -Hh * 0.05, 0);
    jawGroup.add(jawTip);
    anims.push((t) => { jawGroup.rotation.z = -Math.max(0, Math.sin(t * 1.25)) * 0.05; });

    // ── 콧구멍 · 눈두덩 · 황금빛 눈 ──
    if (!silhouette) {
      for (const side of [-1, 1]) {
        const nostril = new THREE.Mesh(sphereLo(), skinMat);
        nostril.scale.set(L * 0.024, Hh * 0.07, Ww * 0.06);
        nostril.position.set(L * 0.735, Hh * 0.13, side * Ww * 0.10);
        body.add(nostril);
        const brow = new THREE.Mesh(sphereGeo(), skinMat);
        brow.scale.set(L * 0.06, Hh * 0.10, Ww * 0.15);
        brow.position.set(L * 0.375, Hh * 0.26, side * Ww * 0.34);
        body.add(brow);
        const eye = new THREE.Mesh(sphereLo(), eyeGold);
        eye.scale.setScalar(Math.max(0.012, L * 0.021));
        eye.position.set(L * 0.385, Hh * 0.21, side * Ww * 0.44);
        body.add(eye);
        const slit = new THREE.Mesh(boxGeo(), eyeSlit);
        slit.scale.set(L * 0.004, L * 0.032, L * 0.003);
        slit.position.set(L * 0.398, Hh * 0.21, side * Ww * 0.455);
        body.add(slit);
      }
    }

    // ── 턱선을 따라 맞물린 이빨 ──
    if (!silhouette) {
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const x = L * (0.44 + 0.27 * t);
        const wz = Ww * (0.30 - 0.07 * t);
        for (const side of [-1, 1]) {
          const up = new THREE.Mesh(coneGeo(), boneMat);
          up.scale.set(0.008 * L, (0.040 - 0.014 * t) * L, 0.008 * L);
          up.rotation.z = Math.PI;
          up.position.set(x, -Hh * 0.03, side * wz);
          body.add(up);
          const lo = new THREE.Mesh(coneGeo(), boneMat);
          lo.scale.set(0.007 * L, (0.034 - 0.012 * t) * L, 0.007 * L);
          lo.position.set(x, -Hh * 0.13, side * (wz - Ww * 0.04));
          body.add(lo);
        }
      }
    }

    // ── 등 골판(scute): 몸통 두 줄 ──
    if (!silhouette) {
      for (let i = 0; i < 11; i++) {
        const x = L * (0.20 - i * 0.048);
        const s = 1 - (i / 11) * 0.4;
        for (const side of [-1, 1]) {
          const sc = new THREE.Mesh(coneGeo(), scuteMat);
          sc.scale.set(0.024 * L * s, 0.075 * L * s, 0.030 * L * s);
          sc.position.set(x, Hh * 0.29, side * Ww * 0.20 * s);
          sc.rotation.z = side * 0.12;
          body.add(sc);
        }
      }
    }

    // ── 네 다리: 어깨 → 팔꿈치 → 발 → 발톱이 이어지게 ──
    const limbSeg = (parent, a, b, radius) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = Math.max(1e-4, dir.length());
      const mesh = new THREE.Mesh(cylGeo(), skinMat);
      mesh.scale.set(radius, len, radius * 0.9);
      mesh.position.copy(a).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      parent.add(mesh);
      return mesh;
    };
    const makeLeg = (sx, sz, side, front) => {
      const shoulder = new THREE.Vector3(L * sx, -Hh * 0.14, side * Ww * sz);
      const elbow = new THREE.Vector3(L * (sx + (front ? 0.04 : 0.06)), -Hh * 0.52, side * Ww * (sz + 0.24));
      const ankle = new THREE.Vector3(L * (sx + (front ? 0.12 : 0.14)), -Hh * 0.62, side * Ww * (sz + 0.34));
      const g = new THREE.Group();
      g.position.copy(shoulder);
      body.add(g);
      const e = elbow.clone().sub(shoulder);
      const a = ankle.clone().sub(shoulder);
      limbSeg(g, new THREE.Vector3(0, 0, 0), e, Ww * 0.14);
      limbSeg(g, e, a, Ww * 0.105);
      const pad = new THREE.Mesh(sphereLo(), skinMat);
      pad.scale.set(L * 0.070, Hh * 0.10, Ww * 0.20);
      pad.position.copy(a).add(new THREE.Vector3(L * 0.02, -Hh * 0.02, 0));
      g.add(pad);
      if (!silhouette) {
        for (let c = -1; c <= 1; c++) {
          const claw = new THREE.Mesh(coneGeo(), clawMat);
          claw.scale.set(0.009 * L, 0.045 * L, 0.009 * L);
          claw.rotation.z = -Math.PI / 2;
          claw.position.set(a.x + L * 0.055, a.y - Hh * 0.03, a.z + c * Ww * 0.06);
          g.add(claw);
        }
      }
      const phase = (front ? 0 : Math.PI) + (side > 0 ? 0.7 : 0);
      anims.push((t) => {
        g.rotation.z = side * 0.10 + Math.sin(t * 1.6 + phase) * 0.09;
        g.rotation.y = Math.sin(t * 1.6 + phase + 0.9) * 0.15;
      });
      return g;
    };
    for (const side of [-1, 1]) makeLeg(0.17, 0.52, side, true);
    for (const side of [-1, 1]) makeLeg(-0.21, 0.50, side, false);

    // ── 꼬리: 굵은 밑동에서 가늘게, 3마디 사슬로 S자 유영 ──
    const tailRoot = new THREE.Group();
    tailRoot.position.set(-L * 0.32, -Hh * 0.01, 0);
    body.add(tailRoot);
    let tailParent = tailRoot;
    const tailPivots = [];
    const tailSpec = [
      { len: L * 0.30, r0: Ww * 0.46, r1: Ww * 0.34, flat: 0.72 },
      { len: L * 0.28, r0: Ww * 0.34, r1: Ww * 0.18, flat: 0.60 },
      { len: L * 0.26, r0: Ww * 0.18, r1: Ww * 0.035, flat: 0.55 },
    ];
    for (let i = 0; i < tailSpec.length; i++) {
      const sp = tailSpec[i];
      const joint = new THREE.Group();
      if (i > 0) joint.position.x = -tailSpec[i - 1].len;
      tailParent.add(joint);
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(sp.r1, sp.r0, sp.len, 12, 1), skinMat);
      seg.rotation.z = Math.PI / 2;
      seg.position.x = -sp.len * 0.5;
      seg.scale.z = sp.flat;
      joint.add(seg);
      if (!silhouette) {
        for (let k = 0; k < 3; k++) {
          const f = (k + 0.5) / 3;
          const rr = sp.r0 + (sp.r1 - sp.r0) * f;
          const sc = new THREE.Mesh(coneGeo(), scuteMat);
          sc.scale.set(0.018 * L * (1 - i * 0.22), 0.060 * L * (1 - i * 0.20) * (1 - f * 0.3), 0.024 * L * (1 - i * 0.2));
          sc.position.set(-sp.len * f, rr * 0.86, 0);
          joint.add(sc);
        }
      }
      tailPivots.push({ joint, index: i });
      tailParent = joint;
    }
    anims.push((t) => {
      tailPivots.forEach(({ joint, index }) => {
        joint.rotation.y = Math.sin(t * 2.0 - index * 0.9) * (0.16 + index * 0.08);
      });
    });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.05 + 0.3) * 0.045; });
    noseX = L * 0.75;
  } else if (kind === 'angler') {
    // 아귀 — 큰 머리 + 이빨 + 유인 돌기
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.9, H: Hh, W: Ww, segments: 22, radial: 20, head: 0.40, tailW: 0.22 }), bodyMat);
    body.add(b);
    const jaw = new THREE.Mesh(bodyGeometry({ L: L * 0.4, H: Hh * 0.26, W: Ww * 0.56, segments: 12, radial: 12, head: 0.3, tailW: 0.7 }), mat(m.belly || shade(m.color, 1.2), { roughness: 0.8 }));
    jaw.position.set(L * 0.26, -Hh * 0.12, 0);
    body.add(jaw);
    anims.push((t) => { jaw.position.y = -Hh * 0.12 - Math.max(0, Math.sin(t * 0.9)) * Hh * 0.04; });
    addTeeth(L * 0.14, L * 0.40, -Hh * 0.08, 8, 0.045, 0.26);
    if (!silhouette) {
      const stalk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(L * 0.16, Hh * 0.40, 0),
        new THREE.Vector3(L * 0.26, Hh * 0.88, 0),
        new THREE.Vector3(L * 0.46, Hh * 0.78, 0),
      ]), 8, 0.012 * L, 6, false), mat(shade(m.color, 0.7)));
      body.add(stalk);
      const bulb = new THREE.Mesh(sphereLo(), new THREE.MeshStandardMaterial({
        color: 0xd8fffa, emissive: 0x9affea, emissiveIntensity: 2.2, roughness: 0.3,
      }));
      bulb.scale.setScalar(0.05 * L);
      bulb.position.set(L * 0.46, Hh * 0.78, 0);
      body.add(bulb);
      anims.push((t) => { bulb.scale.setScalar(0.045 * L + Math.sin(t * 3) * 0.006 * L); });
    }
    addDorsal('hump', -L * 0.10, 0.85);
    addPectorals(L * 0.10, -Hh * 0.2, Ww * 0.34, 0.8);
    addPelvics(-L * 0.02, -Hh * 0.44, Ww * 0.2, 0.7);
    addAnal(-L * 0.26, 0.7);
    addCaudal(m.tail || 'round', tailSize, { soft: true, scaleY: 0.9 });
    addEyes(L * 0.32, Hh * 0.20, Ww * 0.34, Math.max(0.016, 0.05 * L));
    noseX = L * 0.5;
  } else if (kind === 'long') {
    // 길쭉한 어류 (꼬치·청새치·아로와나) — 긴 몸 + 좁은 꼬리 자루
    const b = new THREE.Mesh(bodyGeometry({ L: L * 0.92, H: Hh, W: Ww, segments: 26, radial: 20, head: 0.22, tailW: 0.16, arch: 0.02, belly: 0.9 }), bodyMat);
    body.add(b);
    // 주둥이 — 몸통 앞에 겹쳐 붙인다
    const snoutLen = L * (has('bill') ? 0.4 : 0.26);
    const snout = new THREE.Mesh(bodyGeometry({ L: snoutLen, H: Hh * 0.5, W: Ww * 0.55, segments: 14, radial: 14, head: 0.36, tailW: 0.42 }), bodyMat);
    snout.position.set(L * 0.46 + snoutLen * 0.40, Hh * 0.01, 0);
    body.add(snout);
    noseX = L * 0.46 + snoutLen * 0.9;
    if (has('bill')) {
      // 창처럼 긴 주둥이 — 주둥이 끝에서 이어 붙인다
      const billLen = L * 0.30;
      const bill = new THREE.Mesh(new THREE.CylinderGeometry(L * 0.004, L * 0.018, billLen, 8), mat(shade(m.color, 0.78), { roughness: 0.4 }));
      bill.rotation.z = -Math.PI / 2;
      bill.position.set(noseX + billLen * 0.44, Hh * 0.02, 0);
      body.add(bill);
      noseX += billLen * 0.9;
    }
    if (has('teeth')) addTeeth(L * 0.26, L * 0.52, -Hh * 0.06, 8, 0.04, 0.22);
    addCaudal(m.tail || 'fork', tailSize, { scaleY: 0.95 });
    addDorsal(m.dorsal || 'small', -L * 0.06, 1.0);
    addAnal(-L * 0.30, 0.8);
    addPectorals(L * 0.16, -Hh * 0.12, Ww * 0.40, 0.85);
    addPelvics(-L * 0.02, -Hh * 0.40, Ww * 0.22, 0.7);
    addLateral(Hh * 0.02);
    addGills(L * 0.28);
    addEyes(L * 0.36, Hh * 0.14, Ww * 0.38, Math.max(0.016, Hh * 0.09));
    addMouth(L * 0.44, -Hh * 0.05, 0.7);
  } else {
    // 일반 물고기 (기본)
    const b = new THREE.Mesh(bodyGeometry({
      L: L * 0.94, H: Hh, W: Ww, segments: bodySegments, radial: bodyRadial,
      head: m.head || 0.26, tailW: m.tailW || 0.2, belly: 0.92, arch: 0.05,
    }), bodyMat);
    body.add(b);
    addCaudal(m.tail || 'fan', tailSize, { scaleY: 0.95 });
    addDorsal(m.dorsal || 'small', -L * 0.04, m.sail || 1.0);
    addAnal(-L * 0.26, 0.8);
    addPectorals(L * 0.14, -Hh * 0.10, Ww * 0.42, 0.9);
    addPelvics(-L * 0.02, -Hh * 0.40, Ww * 0.24, 0.75);
    addLateral(Hh * 0.04);
    addGills(L * 0.26);
    addEyes(L * 0.34, Hh * 0.14, Ww * 0.42, eyeR);
    addMouth(L * 0.455, -Hh * 0.05, 0.9);
    noseX = L * 0.47;
  }

  /* ── 부가 요소 (수염·뿔·발광·이빨·돛 등) ── */
  if (has('whiskers') && !silhouette) {
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(L * 0.40, -Hh * 0.02, side * Ww * 0.16),
        new THREE.Vector3(L * 0.50, -Hh * 0.10, side * Ww * 0.30),
        new THREE.Vector3(L * 0.54, -Hh * 0.22, side * Ww * 0.42),
      ]);
      const wh = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.009 * L, 5, false), mat(shade(m.color, 0.7)));
      body.add(wh);
      anims.push((t) => { wh.rotation.z = Math.sin(t * 1.6 + side) * 0.08; });
    }
  }
  if (has('bighead')) {
    // 머리를 크게 — 몸통 안쪽에 겹쳐 넣어 따로 떨어진 공처럼 보이지 않게
    const hd = new THREE.Mesh(bodyGeometry({ L: L * 0.34, H: Hh * 0.94, W: Ww * 0.92, segments: 16, radial: 18, head: 0.44, tailW: 0.66 }), bodyMat);
    hd.position.set(L * 0.20, 0, 0);
    body.add(hd);
  }
  if (has('tusk') && !silhouette) {
    const tusk = new THREE.Mesh(new THREE.CylinderGeometry(0.010 * L, 0.032 * L, 0.9 * L, 8), boneMat);
    tusk.rotation.z = -Math.PI / 2 + 0.06;
    tusk.position.set(L * 0.42 + 0.45 * L, Hh * 0.10, 0);
    body.add(tusk);
    const tip = new THREE.Mesh(coneGeo(), boneMat);
    tip.scale.set(0.032 * L, 0.1 * L, 0.032 * L);
    tip.rotation.z = -Math.PI / 2 + 0.06;
    tip.position.set(L * 0.42 + 0.9 * L, Hh * 0.14, 0);
    body.add(tip);
  }
  if (has('wingfins')) {
    for (const side of [-1, 1]) {
      const wing = shapeFin([[0, 0.04], [-0.18, 0.7], [-0.8, 0.58], [-0.66, 0.02]], finMat, { smooth: true });
      wing.scale.set(L * 0.42, Hh * 1.1, Math.max(0.5, L * 0.45));
      wing.position.set(L * 0.16, Hh * 0.08, side * Ww * 0.30);
      wing.rotation.y = side * 0.9;
      wing.rotation.z = -0.1;
      body.add(wing);
      anims.push((t) => { wing.rotation.z = -0.1 + side * Math.sin(t * 4.2) * 0.14; });
    }
  }
  if (has('spines')) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const sp = new THREE.Mesh(coneGeo(), finSoft);
        sp.scale.set(0.012 * L, 0.36 * L, 0.012 * L);
        sp.position.set(-L * 0.24 + i * L * 0.09, Hh * 0.30, side * Ww * 0.30);
        sp.rotation.x = side * 0.9;
        sp.rotation.z = -0.35 + i * 0.02;
        body.add(sp);
        anims.push((t) => { sp.rotation.z = -0.35 + i * 0.02 + Math.sin(t * 2 + i) * 0.04; });
      }
    }
  }
  if (has('horns')) {
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(coneGeo(), finSoft);
      h.scale.set(0.04 * L, 0.24 * L, 0.04 * L);
      h.position.set(L * 0.32, Hh * 0.38, side * Ww * 0.24);
      h.rotation.z = -0.45;
      h.rotation.x = side * 0.4;
      body.add(h);
    }
  }
  const sharkKind = kind === 'shark' || kind === 'hammer' || kind === 'saw' || kind === 'helico';
  if (has('teeth') && kind !== 'long' && !sharkKind && kind !== 'mosasaur') {
    addTeeth(L * 0.28, L * 0.44, -Hh * 0.14, 8, 0.04, 0.24);
  }
  if (has('megatooth') && !sharkKind) {
    // 메갈로돈 — 두툼한 삼각 이빨이 위아래로 늘어선다
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const tooth = new THREE.Mesh(coneGeo(), boneMat);
        tooth.scale.set(0.024 * L, 0.075 * L, 0.016 * L);
        tooth.rotation.z = Math.PI;
        tooth.position.set(L * (0.24 + i * 0.036), -Hh * 0.14, side * Ww * 0.26);
        body.add(tooth);
        const up = new THREE.Mesh(coneGeo(), boneMat);
        up.scale.set(0.02 * L, 0.055 * L, 0.014 * L);
        up.position.set(L * (0.26 + i * 0.036), -Hh * 0.04, side * Ww * 0.24);
        body.add(up);
      }
    }
    const gum = new THREE.Mesh(sphereLo(), mat('#c98f96', { roughness: 0.7 }));
    gum.scale.set(L * 0.15, Hh * 0.12, Ww * 0.28);
    gum.position.set(L * 0.38, -Hh * 0.10, 0);
    body.add(gum);
  }
  if (has('armor')) {
    // 둔클레오스테우스 — 뼈 판 흉갑
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(sphereLo(), mat(shade(m.belly || m.color, 0.9), { roughness: 0.35, metalness: 0.3 }));
      plate.scale.set(L * 0.30, Hh * 0.30, Ww * 0.22);
      plate.position.set(L * 0.34, Hh * 0.16, side * Ww * 0.34);
      body.add(plate);
    }
  }
  if (has('whorl')) {
    // (헬리코프리온은 체형 단계에서 만든다)
  }
  if (has('beak')) {
    const beak = new THREE.Mesh(coneGeo(), mat('#ff8f6b'));
    beak.scale.set(0.045 * L, 0.11 * L, 0.045 * L);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(noseX - L * 0.03, -Hh * 0.04, 0);
    body.add(beak);
  }
  if (has('snout')) {
    const snout = new THREE.Mesh(coneGeo(), bodyMat);
    snout.scale.set(0.032 * L, 0.13 * L, 0.032 * L);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(noseX - L * 0.02, -Hh * 0.04, 0);
    body.add(snout);
  }
  if (has('finlets')) {
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(coneGeo(), basicMat(0xffe14d));
      f.scale.set(0.014 * L, 0.05 * L, 0.008 * L);
      f.position.set(-L * (0.12 + i * 0.055), Hh * 0.30, 0);
      body.add(f);
      const b2 = new THREE.Mesh(coneGeo(), basicMat(0xffe14d));
      b2.scale.set(0.012 * L, 0.04 * L, 0.008 * L);
      b2.rotation.z = Math.PI;
      b2.position.set(-L * (0.12 + i * 0.055), -Hh * 0.28, 0);
      body.add(b2);
    }
  }
  if (has('spike')) {
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(coneGeo(), finSoft);
      s.scale.set(0.016 * L, 0.10 * L, 0.016 * L);
      s.position.set(-L * (0.1 + i * 0.1), Hh * 0.42, 0);
      s.rotation.z = 0.28;
      body.add(s);
    }
  }
  if (has('mane') && !silhouette) {
    for (let i = 0; i < 9; i++) {
      const mf = new THREE.Mesh(coneGeo(), new THREE.MeshStandardMaterial({
        color: 0xffe9a0, emissive: 0xffb020, emissiveIntensity: 0.6, roughness: 0.5,
      }));
      mf.scale.set(0.015 * L, 0.16 * L, 0.04 * L);
      mf.position.set(L * (0.22 - i * 0.065), Hh * 0.42, 0);
      mf.rotation.z = 0.55 + i * 0.11;
      body.add(mf);
      anims.push((t) => { mf.rotation.z = 0.55 + i * 0.11 + Math.sin(t * 2 - i * 0.4) * 0.12; });
    }
  }
  if (has('scar') && !silhouette && !sharkKind) {
    const sc = new THREE.Mesh(boxGeo(), basicMat(0xf2f6fa));
    sc.scale.set(0.12 * L, 0.01, 0.01);
    sc.position.set(L * 0.04, Hh * 0.24, Ww * 0.42);
    sc.rotation.z = 0.2;
    body.add(sc);
  }
  if (has('lobefin')) {
    for (const side of [-1, 1]) {
      for (const [xp, yy] of [[L * 0.10, -Hh * 0.34], [-L * 0.18, -Hh * 0.30]]) {
        const lobe = new THREE.Mesh(cylGeo(), bodyMat);
        lobe.scale.set(0.022 * L, 0.13 * L, 0.022 * L);
        lobe.position.set(xp, yy, side * Ww * 0.34);
        lobe.rotation.x = side * 0.9;
        lobe.rotation.z = 0.5;
        body.add(lobe);
        const foot = shapeFin(PECTORAL_SHAPE, finSoft);
        foot.scale.set(L * 0.07, Hh * 0.2, 1);
        foot.position.set(xp - L * 0.05, yy - Hh * 0.12, side * Ww * 0.42);
        foot.rotation.y = side * 0.8;
        body.add(foot);
        anims.push((t) => { lobe.rotation.z = 0.5 + Math.sin(t * 2.2 + xp) * 0.12; });
      }
    }
  }
  if (has('sparkle') && !silhouette) {
    const pts = [];
    let rnd = 7;
    const rand = () => { rnd = (rnd * 48271) % 2147483647; return rnd / 2147483647; };
    for (let i = 0; i < 18; i++) pts.push((rand() - 0.5) * L * 1.2, (rand() - 0.5) * Hh * 1.5, (rand() - 0.5) * Ww * 1.6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xfff3b0, size: 0.05 * L, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    body.add(stars);
    anims.push((t) => { stars.rotation.x = t * 0.5; stars.rotation.y = t * 0.35; });
  }

  /* ── 유영 애니메이션 ── */
  const phase = (def.id ? def.id.length * 0.73 : 1) % TAU;
  const swimSpeed = kind === 'ray' ? 1.4 : kind === 'croc' ? 1.5 : kind === 'kraken' || kind === 'squid' ? 1.2
    : kind === 'plesio' ? 1.1 : kind === 'mosasaur' ? 1.5 : kind === 'basilo' ? 1.9 : kind === 'perucetus' ? 0.9 : kind === 'livyatan' ? 1.2 : kind === 'ortho' ? 1.4 : 2.3;
  const heavy = kind === 'whale' || kind === 'mosasaur' || kind === 'plesio' || kind === 'dunkle' || kind === 'livyatan' || kind === 'basilo' || kind === 'krono' || kind === 'perucetus' || kind === 'ichthyo';
  group.userData.update = (t) => {
    const tt = t * swimSpeed + phase;
    for (const fn of anims) fn(tt);
    body.position.y = Math.sin(tt * 0.7) * Hh * (heavy ? 0.02 : 0.035);
    body.rotation.z = Math.sin(tt * 0.5) * (heavy ? 0.02 : 0.032);
    if (kind !== 'croc' && kind !== 'horse' && kind !== 'kraken') body.rotation.y = Math.sin(tt * 0.48 + 0.6) * 0.025;
  };
  group.userData.lengthX = L;
  group.userData.heightH = Hh * 2;
  group.userData.fishId = def.id;
  group.userData.kind = kind;
  group.userData.swimSpeed = swimSpeed;
  group.userData.eyeR = eyeR;
  // 같은 뼈대 그룹의 정적 파츠를 병합 (지느러미 등 움직이는 파츠는 그대로 둔다)
  protectAnimated(group);
  mergeRigid(group);
  return group;
}

setFishFallback((def, opts) => buildFishNew(def, opts));
export function buildFish(def, opts = {}) {
  const kind = def && def.model ? def.model.kind : 'fish';
  if (kind === 'crab') return buildFishLegacy(def, opts);
  if (kind === 'croc' || kind === 'shark' || kind === 'hammer' || kind === 'saw' || kind === 'helico') return buildFishNew(def, opts);
  const g = buildFishV2(def, opts);
  protectAnimated(g);
  mergeRigid(g);
  return g;
}

/* ────────────────────────────── 화석 모델 ────────────────────────────── */
// 화석 — 바위 판에 박힌 뼈 형태. 종류마다 다른 뼈 구조를 그린다.
export function buildFossil(def, { scale = 1 } = {}) {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: def.rock || '#6b665a', roughness: 0.95, metalness: 0.02, flatShading: true });
  const boneMat = new THREE.MeshStandardMaterial({ color: def.bone || '#ece2c8', roughness: 0.55, metalness: 0.05, emissive: 0x3a3222, emissiveIntensity: 0.25 });
  const slab = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
  slab.scale.set(1.0, 0.16, 0.72);
  slab.rotation.set(0.06, 0.2, 0.02);
  g.add(slab);
  const addBone = (geo, pos, scl, rot) => {
    const mesh = new THREE.Mesh(geo, boneMat);
    mesh.scale.set(scl[0], scl[1], scl[2]);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    g.add(mesh);
    return mesh;
  };
  const cone = () => new THREE.ConeGeometry(1, 1, 6);
  const sphere = () => new THREE.SphereGeometry(1, 10, 8);
  const cyl = () => new THREE.CylinderGeometry(1, 1, 1, 8);
  if (def.id === 'megalodon') {
    // 거대한 삼각 이빨 여러 개 + 턱 뼈 호
    for (let i = 0; i < 4; i++) {
      addBone(cone(), [-0.42 + i * 0.28, 0.14, 0.02], [0.11, 0.34 - i * 0.02, 0.05], [0, 0, 0.12 - i * 0.05]);
    }
    for (let i = 0; i < 7; i++) {
      addBone(cyl(), [-0.45 + i * 0.15, 0.04, 0.16], [0.028, 0.15, 0.028], [0.5, 0, 0.2]);
    }
  } else if (def.id === 'mosasaurus') {
    // 긴 두개골 + 이빨
    addBone(sphere(), [0, 0.12, 0], [0.34, 0.12, 0.1]);
    addBone(sphere(), [0.42, 0.10, 0], [0.22, 0.08, 0.07]);
    for (let i = 0; i < 8; i++) addBone(cone(), [0.16 + i * 0.045, 0.06, 0.05], [0.026, 0.11, 0.02], [0, 0, Math.PI]);
    for (let i = 0; i < 4; i++) addBone(cyl(), [-0.36 - i * 0.02, 0.06 + i * 0.01, 0], [0.03, 0.12, 0.03], [0, 0, 1.2]);
  } else if (def.id === 'dunkleosteus') {
    // 단단한 갑옷 판 + 턱 판
    addBone(sphere(), [-0.1, 0.14, 0], [0.34, 0.16, 0.14]);
    addBone(sphere(), [0.28, 0.12, 0], [0.2, 0.10, 0.1]);
    for (let i = 0; i < 3; i++) addBone(cyl(), [-0.2 + i * 0.16, 0.2, 0.03], [0.02, 0.24, 0.02], [0, 0, 1.1]);
    for (let i = 0; i < 5; i++) addBone(cone(), [0.18 + i * 0.035, 0.06, 0.04], [0.022, 0.07, 0.016], [0, 0, Math.PI]);
  } else if (def.id === 'plesiosaurus') {
    // 긴 목뼈 + 작은 머리 + 지느러미 뼈
    for (let i = 0; i < 9; i++) {
      addBone(cyl(), [-0.2 + i * 0.1, 0.10 + Math.sin(i * 0.5) * 0.04, 0], [0.028, 0.075, 0.028], [0, 0, 1.2]);
    }
    addBone(sphere(), [0.72, 0.14, 0], [0.12, 0.07, 0.06]);
    for (const s of [-1, 1]) {
      addBone(cyl(), [-0.04, 0.03, s * 0.14], [0.02, 0.22, 0.02], [0, 0, 0.9]);
    }
  } else if (def.id === 'livyatan') {
    // 거대한 이빨 여러 개 + 아래턱 뼈
    for (let i = 0; i < 5; i++) {
      addBone(cone(), [-0.40 + i * 0.2, 0.20, 0.04], [0.085, 0.36 - i * 0.025, 0.05], [0, 0, 0.05 - i * 0.03]);
    }
    for (let i = 0; i < 6; i++) addBone(cyl(), [-0.42 + i * 0.17, 0.06, 0.1], [0.028, 0.16, 0.028], [0.4, 0, 0.15]);
  } else if (def.id === 'basilosaurus') {
    // 길게 이어진 척추뼈 마디 + 작은 두개골
    for (let i = 0; i < 11; i++) addBone(cyl(), [-0.58 + i * 0.115, 0.11 + Math.sin(i * 0.5) * 0.025, 0], [0.032, 0.07, 0.032], [0, 0, 1.45]);
    addBone(sphere(), [0.64, 0.13, 0], [0.11, 0.06, 0.055]);
    for (let i = 0; i < 4; i++) addBone(cone(), [0.58 + i * 0.03, 0.08, 0.03], [0.018, 0.06, 0.014], [0, 0, Math.PI]);
  } else if (def.id === 'kronosaurus') {
    // 거대한 두개골 + 긴 이빨 + 앞지느러미 뼈
    addBone(sphere(), [-0.05, 0.15, 0], [0.36, 0.15, 0.12]);
    addBone(sphere(), [0.34, 0.12, 0], [0.2, 0.09, 0.08]);
    for (let i = 0; i < 7; i++) addBone(cone(), [0.10 + i * 0.06, 0.05, 0.05], [0.028, 0.13, 0.02], [0, 0, Math.PI]);
    for (const s of [-1, 1]) addBone(cyl(), [-0.1, 0.03, s * 0.15], [0.024, 0.26, 0.024], [0, 0, 0.85]);
  } else if (def.id === 'perucetus') {
    // 두툼한 갈비뼈 아치 + 굵은 척추뼈
    for (let i = 0; i < 5; i++) {
      const a = -0.8 + i * 0.4;
      addBone(cyl(), [-0.3 + i * 0.16, 0.13, 0], [0.03, 0.24, 0.03], [0, 0, a]);
    }
    addBone(sphere(), [0.46, 0.12, 0], [0.14, 0.09, 0.08]);
    for (let i = 0; i < 4; i++) addBone(cyl(), [-0.44 + i * 0.12, 0.06, 0.1], [0.034, 0.11, 0.034], [0, 0, 1.5]);
  } else if (def.id === 'cymbospondylus') {
    // 뾰족한 주둥이 두개골 + 원뿔 이빨 + 척추 마디
    addBone(sphere(), [-0.08, 0.13, 0], [0.26, 0.10, 0.075]);
    addBone(cone(), [0.36, 0.12, 0], [0.06, 0.32, 0.045], [0, 0, -Math.PI / 2]);
    for (let i = 0; i < 6; i++) addBone(cone(), [0.12 + i * 0.055, 0.07, 0.03], [0.016, 0.065, 0.012], [0, 0, Math.PI]);
    for (let i = 0; i < 5; i++) addBone(cyl(), [-0.42 + i * 0.07, 0.07, 0], [0.022, 0.06, 0.022], [0, 0, 1.45]);
  } else if (def.id === 'orthoceras') {
    // 곧은 원뿔 껍데기 마디 — 작아지는 원통을 이어 붙인다
    for (let i = 0; i < 6; i++) {
      const r = 0.11 - i * 0.015;
      addBone(new THREE.CylinderGeometry(1, 1, 1, 10), [-0.42 + i * 0.17, 0.12, 0], [r, 0.16, r], [0, 0, Math.PI / 2]);
    }
    addBone(cone(), [-0.56, 0.12, 0], [0.07, 0.16, 0.07], [0, 0, Math.PI / 2]);
    addBone(sphere(), [0.52, 0.12, 0], [0.07, 0.07, 0.07]);
  } else {
    // 헬리코프리온 — 나선 톱니
    const cx = 0.02;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 3.2;
      const r = 0.08 + (i / 22) * 0.34;
      addBone(cone(), [cx + Math.cos(a) * r * 0.55, 0.12 + Math.sin(a) * r, 0.02],
        [0.026, 0.075, 0.018], [0, 0, -a + Math.PI * 0.5]);
    }
    addBone(sphere(), [0.02, 0.12, 0], [0.09, 0.09, 0.06]);
  }
  // 뼈 주변의 흙먼지
  const dust = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), rockMat);
  dust.scale.set(0.5, 0.06, 0.4);
  dust.position.set(0.3, 0.06, 0.14);
  g.add(dust);
  g.scale.setScalar(scale);
  g.userData.fossilId = def.id;
  return g;
}

/* ────────────────────────────── 물고기 크기 ────────────────────────────── */
const REALM4_FISH_BIOMES = ['nebula', 'aurora', 'skyreef', 'starfall'];
export function fishDisplayScale(cm, def) {
  const big = !!(def && REALM4_FISH_BIOMES.includes(def.biome));   // 새 3세계 물고기는 한 체급 더 크게 보인다
  const base = Math.min(big ? 8.4 : 6.5, Math.max(0.45, (cm / 100) * 2.4 * (big ? 1.3 : 1)));
  const cap = (def.rarity === 'mythic' ? 9 : def.rarity === 'legendary' ? 7 : 5.5) * (big ? 1.3 : 1);
  return Math.min(cap, base);
}

export function fishShowcaseScale(def, cm) {
  const rar = { common: 1.0, rare: 1.08, epic: 1.2, legendary: 1.38, mythic: 1.6 }[def.rarity] || 1;
  const t = Math.max(0, Math.min(1, cm / Math.max(1, def.maxCm)));
  const big = REALM4_FISH_BIOMES.includes(def.biome) ? 1.22 : 1;
  return (1.65 + t * 1.25) * rar * big;
}

/* ────────────────────────────── 하늘 ────────────────────────────── */
export function buildSkyDome(theme = {}) {
  const geoD = new THREE.SphereGeometry(560, 40, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(theme.skyTop || '#3c82c8') },
      uMid: { value: new THREE.Color(theme.skyMid || theme.skyBottom || '#bfe3f5') },
      uBottom: { value: new THREE.Color(theme.skyBottom || '#ffe1b3') },
      uSunColor: { value: new THREE.Color(theme.sun || '#fff3c9') },
      uSunDir: { value: new THREE.Vector3(...(theme.sunDir || [-0.62, 0.42, -0.66])).normalize() },
      uHaze: { value: 0.55 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uTop, uMid, uBottom, uSunColor, uSunDir;
      uniform float uHaze;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 col;
        if (h > 0.0) {
          col = mix(uMid, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
        } else {
          col = mix(uMid, uBottom, pow(clamp(-h * 5.0, 0.0, 1.0), 0.6));
        }
        // 수평선 근처 따뜻한 안개
        float horizon = exp(-abs(h) * 9.0);
        col = mix(col, uBottom, horizon * uHaze * 0.55);
        // 태양 주변 광휘
        float sd = max(dot(vDir, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(sd, 220.0) * 0.9 + pow(sd, 12.0) * 0.16 + pow(sd, 3.0) * 0.05);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geoD, material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  dome.userData.uniforms = material.uniforms;
  return dome;
}

export function buildSun(theme = {}) {
  const g = new THREE.Group();
  const cv = makeCanvas(256, 256);
  if (!cv) return g;
  const ctx = cv.getContext('2d');
  const grd = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.10, 'rgba(255,252,235,1)');
  grd.addColorStop(0.30, theme.sun || '#ffdca0');
  grd.addColorStop(0.55, 'rgba(255,220,160,0.35)');
  grd.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(128, 128, 126, 0, TAU); ctx.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending, opacity: 0.95, fog: false,
  }));
  sprite.scale.set(220, 220, 1);
  g.add(sprite);
  g.position.set(...(theme.sunPos || [-230, 120, -420]));
  return g;
}

export function buildStars(count = 700) {
  const pts = [];
  let s = 12345;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < count; i++) {
    const a = rand() * TAU;
    const ph = Math.acos(rand() * 0.95);
    const r = 500;
    pts.push(Math.sin(ph) * Math.cos(a) * r, Math.cos(ph) * r * 0.85 + 20, Math.sin(ph) * Math.sin(a) * r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({
    color: 0xdfeaff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false, fog: false,
  }));
}

// 구름 — 부드러운 캔버스 스프라이트 여러 장
export function buildClouds(night = false) {
  const g = new THREE.Group();
  const cv = makeCanvas(256, 128);
  if (cv) {
    const ctx = cv.getContext('2d');
    const R = (() => { let a = 9; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
    for (let i = 0; i < 40; i++) {
      const x = 256 * (0.1 + R() * 0.8);
      const y = 128 * (0.42 + R() * 0.3);
      const r = 128 * (0.10 + R() * 0.18);
      const gr = ctx.createRadialGradient(x, y - r * 0.25, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,255,255,${0.34 + R() * 0.5})`);
      gr.addColorStop(0.45, 'rgba(255,255,255,0.22)');
      gr.addColorStop(0.8, 'rgba(255,255,255,0.05)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    const shade = ctx.createLinearGradient(0, 128 * 0.4, 0, 128);
    shade.addColorStop(0, 'rgba(150,175,200,0)');
    shade.addColorStop(1, 'rgba(120,150,185,0.30)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 256, 128);
    ctx.globalCompositeOperation = 'source-over';
  }
  const tex = cv ? new THREE.CanvasTexture(cv) : null;
  if (tex) {
    tex.userData.shared = true;
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, opacity: night ? 0.35 : 0.92,
    color: night ? 0x9fb4d8 : 0xffffff, fog: false,
  });
  for (let i = 0; i < 18; i++) {
    const sp = new THREE.Sprite(mat);
    const s = 70 + (i % 4) * 32;
    const a = (i / 18) * TAU + (i % 3) * 0.14;
    const r = 330 + (i % 3) * 70;
    sp.scale.set(s * 2.0, s * 0.62, 1);
    sp.position.set(Math.cos(a) * r, 128 + (i % 5) * 26, Math.sin(a) * r);
    sp.userData.drift = 0.5 + (i % 3) * 0.3;
    g.add(sp);
  }
  return g;
}

export function buildBirds(count = 7) {
  const g = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0x2b3a46, side: THREE.DoubleSide });
  for (let i = 0; i < count; i++) {
    const bird = new THREE.Group();
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(planeGeo(), material);
      wing.scale.set(1.7, 0.30, 1);
      wing.position.x = side * 0.85;
      bird.add(wing);
      bird.userData[side > 0 ? 'wingR' : 'wingL'] = wing;
    }
    bird.position.set(((i * 13) % 60) - 30, 26 + (i % 3) * 7, -50 - (i * 9) % 40);
    bird.userData.phase = i * 1.3;
    bird.userData.speed = 0.4 + (i % 3) * 0.15;
    g.add(bird);
  }
  g.userData.update = (t) => {
    for (const bird of g.children) {
      const ph = t * (1.2 + bird.userData.speed) + bird.userData.phase;
      if (bird.userData.wingL) bird.userData.wingL.rotation.z = Math.sin(ph) * 0.55;
      if (bird.userData.wingR) bird.userData.wingR.rotation.z = -Math.sin(ph) * 0.55;
      bird.position.x += Math.sin(ph * 0.15) * 0.004;
      bird.position.y += Math.cos(ph * 0.5) * 0.002;
    }
  };
  return g;
}

/* ────────────────────────────── 🦕 공룡 3D 모델 (선사시대 세계) ────────────────────────────── */
// 몸통·머리·꼬리·다리·뿔·날개·돛을 프리미티브로 조합해 종마다 뚜렷한 실루엣을 만든다.
// 로컬 +Z 쪽이 머리(진행 방향)다.
/* ────────────────────────────── 선사시대 공룡 ────────────────────────────── */
// 뼈대 경로를 따라 매끈하게 이어지는 몸통·목·꼬리 튜브.
// 꼬리·목은 여러 마디(그룹)로 나눠 각각 회전시켜 살아 있는 움직임을 만든다.
function dinoTube(points, radii, { radial = 16, seg = 26, ry = 1, capStart = false, capEnd = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5);
  const radAt = (t) => {
    const n = radii.length - 1;
    const x = Math.max(0, Math.min(1, t)) * n;
    const i = Math.min(n - 1, Math.floor(x));
    const f = x - i;
    const s = f * f * (3 - 2 * f);
    return radii[i] + (radii[i + 1] - radii[i]) * s;
  };
  const pos = [], uv = [], idx = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3();
  let prevUp = null;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPoint(t, P);
    curve.getTangent(t, T).normalize();
    if (!prevUp) {
      const ref = Math.abs(T.y) > 0.92 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      right.crossVectors(ref, T).normalize();
      up.crossVectors(T, right).normalize();
    } else {
      up.copy(prevUp).addScaledVector(T, -prevUp.dot(T));
      if (up.lengthSq() < 1e-8) up.set(0, 1, 0);
      up.normalize();
      right.crossVectors(up, T).normalize();
      up.crossVectors(T, right).normalize();
    }
    prevUp = up.clone();
    const r = Math.max(0.0015, radAt(t));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      const sa = Math.sin(a), ca = Math.cos(a);
      pos.push(
        P.x + (right.x * ca + up.x * sa * ry) * r,
        P.y + (right.y * ca + up.y * sa * ry) * r,
        P.z + (right.z * ca + up.z * sa * ry) * r,
      );
      uv.push(t, 0.5 + 0.5 * sa);
    }
  }
  const ring = radial + 1;
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ring + j, b = a + ring;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const capAt = (t, atStart) => {
    const c = pos.length / 3;
    curve.getPoint(t, P);
    pos.push(P.x, P.y, P.z);
    uv.push(t, 0.5);
    const base = atStart ? 0 : seg * ring;
    for (let j = 0; j < radial; j++) {
      if (atStart) idx.push(c, base + j, base + j + 1);
      else idx.push(c, base + j + 1, base + j);
    }
  };
  if (capStart) capAt(0, true);
  if (capEnd) capAt(1, false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 공룡 가죽 색 — 등은 짙고 배는 밝게, 종별 무늬(줄무늬·반점·갑옷 띠)와 미세한 얼룩.
const _skinCol = { base: new THREE.Color(), bel: new THREE.Color(), pat: new THREE.Color(), out: new THREE.Color() };
function paintSkin(geo, { color = '#7a9a5a', belly = '#e0f0c0', pattern = 'none', patternColor, tone = 1, flat = false } = {}) {
  const posA = geo.attributes.position, uvA = geo.attributes.uv;
  if (!posA) return geo;
  const n = posA.count;
  const arr = new Float32Array(n * 3);
  const base = _skinCol.base.set(color);
  const bel = _skinCol.bel.set(belly || color);
  const pat = _skinCol.pat.set(patternColor || shade(color, 0.75));
  const c = _skinCol.out;
  for (let i = 0; i < n; i++) {
    const u = uvA && !flat ? uvA.getX(i) : 0.5;
    const v = uvA && !flat ? uvA.getY(i) : 1;
    const x = posA.getX(i), y = posA.getY(i), z = posA.getZ(i);
    c.copy(base);
    // 등(위)은 살짝 어둡게
    const back = Math.max(0, Math.min(1, (0.66 - v) / 0.4));
    c.multiplyScalar(1 - 0.13 * back * back);
    // 배는 밝은 색으로
    const bellyK = Math.max(0, Math.min(1, (0.46 - v) / 0.32));
    if (bellyK > 0) c.lerp(bel, Math.pow(bellyK, 1.4) * 0.45);
    // 무늬
    let k = 0;
    if (pattern === 'stripes') {
      const band = Math.sin((u * 10 + 0.15) * Math.PI * 2 + Math.sin(v * 5) * 0.5);
      k = Math.pow(Math.max(0, band), 3) * (1 - bellyK) * 0.2;
    } else if (pattern === 'spots') {
      const s = Math.sin(u * 23 + Math.sin(v * 9) * 1.6) * Math.cos(v * 15 - u * 4.2);
      k = s > 0.7 ? Math.min(1, (s - 0.7) * 3.0) * (1 - bellyK) * 0.24 : 0;
    } else if (pattern === 'armor') {
      const band = Math.sin(u * 14 * Math.PI * 2);
      k = Math.pow(Math.max(0, band), 7) * 0.18;
    } else if (pattern === 'spines') {
      k = Math.pow(Math.max(0, Math.sin(u * 16 * Math.PI * 2)), 5) * 0.1;
    } else if (pattern === 'grad') {
      k = Math.max(0, 0.35 - v) * 0.5;
    }
    if (k > 0) c.lerp(pat, k);
    // 미세한 얼룩으로 인형 같은 단색을 피한다
    const hsh = Math.sin(x * 31.7 + y * 47.3 + z * 21.1) * 0.5 + 0.5;
    c.multiplyScalar((0.965 + hsh * 0.07) * tone);
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function buildDino(def = {}) {
  const m = def.model || {};
  const kind = def.dinoKind || 'raptor';
  const col = m.color || '#7a9a5a';
  const belly = m.belly || '#e0f0c0';
  const fin = m.fin || '#4a6a3a';
  const pattern = m.pattern || 'none';
  const patternColor = m.patternColor || shade(col, 0.72);
  const g = new THREE.Group();
  g.userData.def = def;
  g.userData.dinoKind = kind;

  const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  const membraneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
  const hornMat = mat('#efe6cc', { roughness: 0.42 });
  const beakMat = mat('#3b3931', { roughness: 0.38 });
  const clawMat = mat('#221f1a', { roughness: 0.4 });
  const toothMat = mat('#fbf7e6', { roughness: 0.3 });
  const eyeWMat = mat('#f8f2d9', { roughness: 0.16 });
  const pupilMat = mat('#0e0e0d', { roughness: 0.1 });
  const boneMat = mat(shade(fin, 1.05), { roughness: 0.55 });

  const paint = (geo, opts = {}) => paintSkin(geo, { color: col, belly, pattern, patternColor, ...opts });
  const piece = (parent, geo, opts = {}) => {
    paint(geo, opts);
    const mesh = new THREE.Mesh(geo, skinMat);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const tube = (parent, pts, radii, opts = {}) => piece(parent, dinoTube(pts, radii, opts), opts);
  const ball = (parent, s, p, opts = {}) => {
    const mesh = piece(parent, new THREE.SphereGeometry(1, 16, 12), opts);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.scale.set(s[0], s[1], s[2]);
    return mesh;
  };
  const _bakeColor = new THREE.Color();
  const plain = (parent, geo, matr, p, s, r) => {
    // 불투명한 단면 재질(뿔·발톱·이빨·눈 등)은 재질 색을 정점 색으로 구워 피부 재질(skinMat)에 합친다
    // → 같은 뼈대 그룹의 모든 불투명 파츠가 draw call 1개로 합쳐진다 (양면 막은 그대로 둔다)
    let g2 = geo, m2 = matr;
    if (matr !== membraneMat && matr && matr.side === THREE.FrontSide && !matr.transparent && matr.isMeshStandardMaterial) {
      g2 = geo.clone();
      const n = g2.attributes.position.count;
      const arr = new Float32Array(n * 3);
      _bakeColor.copy(matr.color || new THREE.Color(1, 1, 1));
      for (let i = 0; i < n; i++) { arr[i * 3] = _bakeColor.r; arr[i * 3 + 1] = _bakeColor.g; arr[i * 3 + 2] = _bakeColor.b; }
      g2.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      m2 = skinMat;
    }
    const mesh = new THREE.Mesh(g2, m2);
    mesh.position.set(p[0], p[1], p[2]);
    if (s) mesh.scale.set(s[0], s[1], s[2]);
    if (r) mesh.rotation.set(r[0], r[1], r[2]);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const eye = (parent, p, s = 1) => {
    const sideX = p[0] >= 0 ? 1 : -1;
    plain(parent, sphereLo(), eyeWMat, p, [0.052 * s, 0.048 * s, 0.048 * s]);
    plain(parent, sphereLo(), pupilMat, [p[0] + 0.012 * s * sideX, p[1] + 0.002, p[2] + 0.032 * s], [0.028 * s, 0.032 * s, 0.02 * s]);
  };
  // 이빨 — dir=1 아래로(위턱), dir=-1 위로(아래턱)
  const tooth = (parent, p, r, len, dir = 1) => plain(parent, coneGeo(), toothMat, p, [r, len, r], [dir === 1 ? Math.PI : 0, 0, 0]);
  const claw = (parent, p, r, len, rx = 1.9, rz = 0) => plain(parent, coneGeo(), clawMat, p, [r, len, r], [rx, 0, rz]);

  /* ── 수각류(두 발) 다리: 골반 → 허벅지 → 무릎 → 정강이 → 발목 → 발가락 ── */
  const bipedLeg = (parent, side, { hip, thigh, shin, ankle, thick, toes = 3, sickle = false, tone = 0.94 }) => {
    const hipG = new THREE.Group();
    hipG.position.set(hip[0] * side, hip[1], hip[2]);
    parent.add(hipG);
    tube(hipG, [[0, 0.08, -0.04], [0, -thigh * 0.45, thigh * 0.12], [0, -thigh, thigh * 0.26]], [thick * 1.35, thick * 1.1, thick * 0.78], { tone, ry: 0.95, radial: 12, seg: 14 });
    const kneeG = new THREE.Group();
    kneeG.position.set(0, -thigh, thigh * 0.26);
    hipG.add(kneeG);
    ball(kneeG, [thick * 0.72, thick * 0.72, thick * 0.78], [0, 0, 0], { tone });
    tube(kneeG, [[0, 0, 0], [0, -shin * 0.5, -shin * 0.07], [0, -shin, -shin * 0.16]], [thick * 0.82, thick * 0.66, thick * 0.5], { tone: tone * 0.95, radial: 12, seg: 14 });
    const ankleG = new THREE.Group();
    ankleG.position.set(0, -shin, -shin * 0.16);
    kneeG.add(ankleG);
    ball(ankleG, [thick * 0.46, thick * 0.46, thick * 0.5], [0, 0, 0], { tone: tone * 0.9 });
    tube(ankleG, [[0, 0, 0], [0, -ankle * 0.55, ankle * 0.12], [0, -ankle, ankle * 0.2]], [thick * 0.5, thick * 0.42, thick * 0.4], { tone: tone * 0.9, radial: 10, seg: 12 });
    const footG = new THREE.Group();
    footG.position.set(0, -ankle, ankle * 0.2);
    ankleG.add(footG);
    const toeLen = thick * 3.4;
    for (let i = 0; i < toes; i++) {
      const spread = toes === 3 ? (i - 1) * 0.42 : (i - (toes - 1) / 2) * 0.3;
      const tx = Math.sin(spread) * toeLen * 0.85;
      const tz = Math.cos(spread) * toeLen;
      tube(footG, [[0, 0.02, 0], [tx * 0.55, 0.012, tz * 0.55], [tx, 0.008, tz]], [thick * 0.4, thick * 0.32, thick * 0.2], { tone: tone * 0.9, radial: 8, seg: 8 });
      claw(footG, [tx * 1.06, 0.0, tz * 1.06], thick * 0.18, thick * 0.85, 1.62, spread * 0.3);
    }
    // 벨로시랩터의 낫 발톱 — 안쪽 발가락을 들어 올리고 크게 굽은 발톱
    if (sickle) {
      const sg = new THREE.Group();
      sg.position.set(-side * thick * 0.5, thick * 0.12, thick * 1.0);
      sg.rotation.x = -0.75;
      footG.add(sg);
      tube(sg, [[0, 0, 0], [0, 0.1, 0.12], [0, 0.16, 0.24]], [thick * 0.24, thick * 0.19, thick * 0.13], { tone: 0.9, radial: 8, seg: 8 });
      plain(sg, coneGeo(), clawMat, [0, 0.2, 0.3], [thick * 0.2, thick * 0.85, thick * 0.2], [1.35, 0, 0]);
    }
    return { hip: hipG, knee: kneeG, ankle: ankleG, foot: footG };
  };

  /* ── 사족보행 다리: 기둥 같은 다리 + 발바닥 + 발톱 ── */
  const quadLeg = (parent, side, { x, z, len, thick, tone = 0.94, front = false }) => {
    const hipG = new THREE.Group();
    hipG.position.set(x * side, len, z);
    parent.add(hipG);
    const bend = len * (front ? 0.04 : 0.06);
    // 허벅지 밑동이 몸통에 넓게 이어지고 아래로 가늘어지는 기둥 다리
    tube(hipG, [[0, 0.16, 0], [0, -len * 0.35, bend * 0.5], [0, -len * 0.8, bend * 0.9], [0, -len, bend * 0.5]], [thick * 1.85, thick * 1.15, thick * 0.92, thick * 0.95], { tone, radial: 14, seg: 18 });
    const footG = new THREE.Group();
    footG.position.set(0, -len, bend * 0.5);
    hipG.add(footG);
    // 둥근 발바닥 (코끼리 발처럼 살이 두툼하게)
    ball(footG, [thick * 1.15, thick * 0.5, thick * 1.5], [0, thick * 0.32, thick * 0.3], { tone: tone * 0.92 });
    ball(footG, [thick * 0.95, thick * 0.34, thick * 0.8], [0, thick * 0.18, -thick * 0.35], { tone: tone * 0.9 });
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.34;
      claw(footG, [Math.sin(a) * thick * 1.0, thick * 0.1, thick * 1.05 + Math.cos(a) * thick * 0.15], thick * 0.2, thick * 0.42, 1.62, a * 0.4);
    }
    return hipG;
  };

  /* ── 뼈대 경로를 따라 만드는 반투명 막(날개·돛·프릴 보조) ── */
  const membrane = (parent, build, opts = {}) => {
    const geo = build();
    paintSkin(geo, { color: opts.color || fin, belly: opts.belly || shade(fin, 1.18), pattern: 'none', tone: 1 });
    const mesh = new THREE.Mesh(geo, membraneMat);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /* ── 프릴·돛 같은 얇은 판 (XY 평면 → 필요하면 돌려서 쓴다) ── */
  const plate = (parent, shapeFn, { depth = 0.09, opts = {}, transform = null } = {}) => {
    const shape = shapeFn();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: depth * 0.35, bevelThickness: depth * 0.35, bevelSegments: 1, steps: 1, curveSegments: 4 });
    paintSkin(geo, { color: opts.color || shade(col, 0.9), belly: opts.belly || shade(col, 1.15), pattern: opts.pattern || 'none', tone: opts.tone || 1, flat: true });
    const mesh = new THREE.Mesh(geo, skinMat);
    mesh.castShadow = true;
    if (transform) transform(mesh);
    parent.add(mesh);
    return mesh;
  };

  /* ══════════════════ 범용 빌더 — 여러 신규 공룡이 같은 뼈대를 옵션으로 바꿔 쓴다 ══════════════════ */
  // 작은 깃털 판 (planeGeo 는 공용이라 색을 칠하면 다른 공룡 깃털까지 바뀌므로 전용 지오메트리를 쓴다)
  const featherPlane = (parent, pos, scl, rot, color) => {
    const geo = new THREE.PlaneGeometry(1, 1);
    paintSkin(geo, { color, belly: shade(color, 1.2), pattern: 'none', tone: 1 });
    const m = new THREE.Mesh(geo, membraneMat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.scale.set(scl[0], scl[1], scl[2] ?? 1);
    m.rotation.set(rot[0], rot[1] ?? 0, rot[2] ?? 0);
    m.castShadow = false;
    parent.add(m);
    return m;
  };

  /* ── 수각류(두 발) 빌더: 랩터·딜로포·알로·바리오·테리지노·오비랍토르·갈리미무스·콤프소·데이노니쿠스·유타랩터 ── */
  const theropod = (o = {}) => {
    const K = o.K || 1;
    const bulk = o.bulk || 1;
    const hipY = o.hipY ?? 1.0;
    const by = hipY + 0.08;
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, [[0, by - 0.1, -0.66], [0, by - 0.02, -0.3], [0, by + 0.03, 0.06], [0, by + 0.03, 0.4], [0, by - 0.03, 0.66]],
      [0.12, 0.26, 0.3, 0.26, 0.17].map((r, i) => r * bulk * (i === 2 ? (o.belly || 1) : 1)), { ry: o.bodyRy ?? 1.15, radial: 18, seg: 26 });
    // 목
    const nk = o.neck || {};
    const neckG = new THREE.Group();
    neckG.position.set(0, by - 0.02, 0.62);
    bodyG.add(neckG);
    const neckPts = nk.pts || [[0, 0, 0], [0, 0.1, 0.14], [0, 0.26, 0.22], [0, 0.4, 0.24]];
    tube(neckG, neckPts, (nk.rad || [0.18, 0.14, 0.115, 0.105]).map((r) => r * bulk), { ry: nk.ry ?? 1.05, radial: 14, seg: 18 });
    // 머리
    const hd = o.head || {};
    const headG = new THREE.Group();
    const lastP = neckPts[neckPts.length - 1];
    headG.position.set(0, lastP[1] + (hd.dy ?? 0.02), lastP[2] + (hd.dz ?? 0.02));
    headG.rotation.x = hd.rotX ?? -0.08;
    neckG.add(headG);
    const skPts = hd.pts || [[0, 0.02, -0.1], [0, 0.02, 0.08], [0, 0.015, 0.26], [0, -0.005, 0.42], [0, -0.03, 0.54]];
    const skRad = (hd.rad || [0.13, 0.145, 0.115, 0.075, 0.04]).map((r) => r * bulk);
    tube(headG, skPts, skRad, { ry: hd.ry ?? 0.9, radial: 14, seg: 18 });
    const jawG = new THREE.Group();
    jawG.position.set(0, hd.jawY ?? -0.06 * bulk, hd.jawZ ?? 0.0);
    headG.add(jawG);
    const jwPts = hd.jawPts || [[0, 0, 0], [0, -0.015, 0.18], [0, -0.025, 0.36], [0, -0.03, 0.5]];
    const jwRad = (hd.jawRad || [0.07, 0.058, 0.042, 0.024]).map((r) => r * bulk);
    tube(jawG, jwPts, jwRad, { ry: hd.jawRy ?? 0.66, radial: 10, seg: 14 });
    const snoutZ = skPts[skPts.length - 1][2];
    const snoutY = skPts[skPts.length - 1][1];
    // 이빨
    const teethMode = o.teeth || 'sharp';
    if (teethMode !== 'none') {
      const rows = o.teethRows || 6;
      const tR = (teethMode === 'conical' ? 0.013 : 0.011) * bulk;
      const tL = (teethMode === 'conical' ? 0.078 : 0.05) * bulk;
      const z0 = 0.1, z1 = snoutZ * 0.9;
      for (let i = 0; i < rows; i++) {
        const f = (i + 0.5) / rows;
        const z = z0 + f * (z1 - z0);
        const xw = skRad[1] * (1 - f * 0.78) * 0.82;
        const ey = (skPts[skPts.length - 2][1] - 0.055 * bulk) - f * 0.02 * bulk;
        tooth(headG, [xw, ey, z], tR, tL, 1);
        tooth(headG, [-xw, ey, z], tR, tL, 1);
        if (i < rows - 1) {
          tooth(jawG, [xw * 0.72, 0.012 * bulk + (jwPts.length > 2 ? 0.03 * bulk : 0), z + 0.03], tR * 0.85, tL * 0.78, -1);
          tooth(jawG, [-xw * 0.72, 0.012 * bulk + (jwPts.length > 2 ? 0.03 * bulk : 0), z + 0.03], tR * 0.85, tL * 0.78, -1);
        }
      }
    }
    // 부리 (오비랍토르·갈리미무스·테리지노)
    if (o.beak) {
      const bk = o.beak;
      plain(headG, coneGeo(), beakMat, [0, snoutY - 0.015 * bulk, snoutZ + bk.len * 0.42], [bk.w * bulk, bk.len, bk.w * bulk * 0.78], [Math.PI / 2 + 0.03, 0, 0]);
      const jl = jwPts[jwPts.length - 1];
      plain(jawG, coneGeo(), beakMat, [0, jl[1] + 0.005, jl[2] + bk.len * 0.36], [bk.w * bulk * 0.78, bk.len * 0.7, bk.w * bulk * 0.55], [Math.PI / 2 + 0.02, 0, 0]);
    }
    // 콧구멍
    const pz = snoutZ - 0.055;
    const px = (hd.nostrilX ?? 0.042) * bulk;
    plain(headG, sphereLo(), pupilMat, [px, snoutY - 0.008 * bulk, pz], [0.013, 0.01, 0.013]);
    plain(headG, sphereLo(), pupilMat, [-px, snoutY - 0.008 * bulk, pz], [0.013, 0.01, 0.013]);
    // 눈
    const ep = hd.eye || [0.122, 0.06, 0.15, 1.0];
    for (const side of [-1, 1]) {
      ball(headG, [0.05 * bulk, 0.036 * bulk, 0.08 * bulk], [ep[0] * side * 0.9, ep[1], ep[2] - 0.02], { tone: 0.95 });
      eye(headG, [ep[0] * side, ep[1], ep[2]], ep[3]);
    }
    // 볏
    const crestColor = o.crestColor || fin;
    const ccx = o.crestColor || fin;
    if (o.crest === 'double') {
      // 딜로포사우루스 — 주둥이 위 좌우 한 쌍의 둥근 반원 볏
      const Lc = hd.crestLen ?? 0.44, Hc = hd.crestH ?? 0.2;
      const shp = () => {
        const sh = new THREE.Shape();
        sh.moveTo(0, 0);
        sh.quadraticCurveTo(Lc * 0.22, Hc * 1.3, Lc * 0.52, Hc * 1.08);
        sh.quadraticCurveTo(Lc * 0.88, Hc * 0.92, Lc, Hc * 0.2);
        sh.lineTo(Lc, 0);
        sh.closePath();
        return sh;
      };
      for (const side of [-1, 1]) {
        const holder = new THREE.Group();
        holder.position.set(side * 0.032 * bulk, (snoutY + 0.1) * 0.82, 0.05);
        plate(holder, shp, {
          depth: 0.036,
          opts: { color: ccx, belly: shade(ccx, 1.28), pattern: 'none', tone: 1 },
          transform: (mesh) => { mesh.rotation.y = -Math.PI / 2; mesh.position.x = 0.018; },
        });
        headG.add(holder);
      }
    } else if (o.crest === 'fan') {
      // 오비랍토르 — 머리 위 높은 부채꼴 볏
      const Lc = hd.crestLen ?? 0.3, Hc = hd.crestH ?? 0.3;
      const shp = () => {
        const sh = new THREE.Shape();
        sh.moveTo(0, 0);
        sh.bezierCurveTo(Lc * 0.08, Hc, Lc * 0.66, Hc * 1.12, Lc, Hc * 0.24);
        sh.lineTo(Lc, 0);
        sh.closePath();
        return sh;
      };
      const holder = new THREE.Group();
      holder.position.set(0, 0.11 * bulk, 0.0);
      plate(holder, shp, {
        depth: 0.04,
        opts: { color: ccx, belly: shade(ccx, 1.25), pattern: 'none', tone: 1 },
        transform: (mesh) => { mesh.rotation.y = -Math.PI / 2; mesh.position.x = 0.02; },
      });
      headG.add(holder);
    } else if (o.crest === 'brow') {
      // 알로사우루스 — 눈 위 한 쌍의 볏 뿔 + 코등의 낮은 볏
      for (const side of [-1, 1]) {
        plain(headG, coneGeo(), hornMat, [ep[0] * side * 0.72, ep[1] + 0.1 * bulk, ep[2] - 0.03], [0.048 * bulk, 0.22 * bulk, 0.048 * bulk], [-0.62, 0, -side * 0.46]);
      }
      tube(headG, [[0, 0.13 * bulk, -0.04], [0, 0.135 * bulk, 0.1], [0, 0.085 * bulk, 0.26]], [0.036 * bulk, 0.03 * bulk, 0.016 * bulk], { color: shade(fin, 1.05), tone: 1.1, ry: 0.75, radial: 8, seg: 10 });
    } else if (o.crest === 'feather') {
      for (let i = 0; i < 3; i++) featherPlane(headG, [0, 0.1 * bulk - i * 0.015, -0.02 - i * 0.045], [0.06, 0.16 - i * 0.03], [-1.05, 0, 0], ccx);
    }
    // 앞발
    const ar = o.arms || {};
    const armY = ar.y ?? by + 0.02;
    const armZ = ar.z ?? 0.48;
    const armLen = ar.len ?? 1;
    const clawLen = ar.claw ?? 1;
    const nClaw = ar.claws ?? 3;
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set((ar.x ?? 0.19) * side * bulk, armY, armZ);
      bodyG.add(sh);
      sh.rotation.z = -side * (ar.spread ?? 0.25);
      tube(sh, [[0, 0, 0], [0.02 * side, -0.11 * armLen * bulk, 0.13 * armLen], [0.03 * side, -0.19 * armLen * bulk, 0.25 * armLen]], [0.055 * bulk, 0.042 * bulk, 0.03 * bulk], { tone: 0.94, radial: 9, seg: 10 });
      for (let i = 0; i < nClaw; i++) {
        const a = nClaw === 2 ? (i - 0.5) * 0.5 : (i - 1) * 0.5;
        claw(sh, [0.03 * side + Math.sin(a) * 0.03 * bulk, -0.21 * armLen * bulk + Math.cos(a) * 0.02, 0.28 * armLen + Math.cos(a) * 0.02], 0.011 * bulk * (ar.clawThick ?? 1), 0.075 * clawLen * bulk, 1.3, a * 0.5);
      }
      if (o.feathers) {
        for (let i = 0; i < 3; i++) featherPlane(sh, [0.07 * side, -0.05 - i * 0.04, 0.1 - i * 0.02], [0.13, 0.26, 1], [0.15, 0.55 * side, -0.75], ccx);
      }
    }
    // 꼬리
    const tl = o.tail || {};
    const t1L = tl.l1 ?? 0.72, t2L = tl.l2 ?? 0.68, t3L = tl.l3 ?? 0.9;
    const tail1 = new THREE.Group();
    tail1.position.set(0, by - 0.06, -0.62);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, 0.02, -t1L * 0.47], [0, 0.05, -t1L]], [0.16 * bulk, 0.13 * bulk, 0.105 * bulk], { ry: 1.15, radial: 12, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, 0.05, -t1L * 0.92);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, 0.015, -t2L * 0.5], [0, -0.01, -t2L]], [0.105 * bulk, 0.082 * bulk, 0.058 * bulk], { ry: 1.15, radial: 10, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.01, -t2L * 1.2);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.03, -t3L * 0.4], [0, -0.05, -t3L * 0.8], [0, -0.05, -t3L]], [0.058 * bulk, 0.042 * bulk, 0.022 * bulk, 0.006], { ry: 1.1, radial: 8, seg: 14 });
    if (o.feathers) {
      for (let i = 0; i < 4; i++) featherPlane(tail2, [0, 0.075 * bulk, -0.16 - i * 0.14], [0.05, 0.2, 1], [-1.25, 0, 0], ccx);
    }
    // 등줄기 돌기
    if (o.spines) {
      for (let i = 0; i < o.spines; i++) {
        const f = i / Math.max(1, o.spines - 1);
        plain(bodyG, coneGeo(), hornMat, [0, by + 0.24 * bulk - Math.abs(f - 0.5) * 0.06, 0.5 - f * 1.1], [0.024 * bulk, 0.08 * bulk, 0.024 * bulk], [-0.3, 0, 0]);
      }
    }
    // 뒷다리
    const lg = o.legs || {};
    const legL = bipedLeg(bodyG, 1, { hip: [lg.x ?? 0.26, hipY, lg.z ?? -0.14], thigh: lg.thigh ?? 0.4, shin: lg.shin ?? 0.42, ankle: lg.ankle ?? 0.2, thick: (lg.thick ?? 0.118) * bulk, toes: 3, sickle: !!o.sickle, tone: 0.95 });
    const legR = bipedLeg(bodyG, -1, { hip: [lg.x ?? 0.26, hipY, lg.z ?? -0.14], thigh: lg.thigh ?? 0.4, shin: lg.shin ?? 0.42, ankle: lg.ankle ?? 0.2, thick: (lg.thick ?? 0.118) * bulk, toes: 3, sickle: !!o.sickle, tone: 0.95 });
    const spd = o.speed ?? 6.4;
    update = (t, move = 1) => {
      const mv = Math.max(0.18, move);
      const a = t * spd * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.46 * mv;
        L.knee.rotation.x = 0.16 + Math.max(0, -s2) * 0.75 * mv;
        L.ankle.rotation.x = -s2 * 0.3 * mv - 0.1;
      });
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.035 * mv;
      bodyG.rotation.x = Math.sin(a * 2) * 0.015 * mv;
      headG.rotation.x = (hd.rotX ?? -0.08) + Math.sin(t * 1.4) * 0.05;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.9)) * 0.05;
      tail1.rotation.y = Math.sin(t * 1.9) * 0.07;
      tail2.rotation.y = Math.sin(t * 1.9 - 0.8) * 0.13;
      tail3.rotation.y = Math.sin(t * 1.9 - 1.6) * 0.2;
      tail1.rotation.x = Math.sin(t * 1.1) * 0.02;
    };
    if (K !== 1) bodyG.scale.setScalar(K);
  };

  /* ── 용각류(긴 목 사족보행) 빌더: 아파토·디플로도쿠스·아르젠티노사우루스 ── */
  const sauropod = (o) => {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, o.bodyPts, o.bodyRad, { ry: o.bodyRy ?? 0.94, radial: 20, seg: 30 });
    const neckG = new THREE.Group();
    neckG.position.set(o.neckPos[0], o.neckPos[1], o.neckPos[2]);
    bodyG.add(neckG);
    tube(neckG, o.neckPts, o.neckRad, { ry: o.neckRy ?? 1.0, radial: 16, seg: 30 });
    const headG = new THREE.Group();
    headG.position.set(o.headPos[0], o.headPos[1], o.headPos[2]);
    headG.rotation.x = o.headRotX ?? 0.1;
    neckG.add(headG);
    const h = o.head;
    tube(headG, h.pts, h.rad, { ry: h.ry ?? 0.9, radial: 14, seg: 16 });
    for (const side of [-1, 1]) {
      if (h.eye.bump) ball(headG, h.eye.bump, [h.eye.p[0] * side, h.eye.p[1], h.eye.p[2]], { tone: 0.95 });
      eye(headG, [h.eye.p[0] * side + (h.eye.dx ?? 0), h.eye.p[1] + 0.012, h.eye.p[2] + (h.eye.dz ?? 0.01)], h.eye.size ?? 0.95);
    }
    if (h.pupil) for (const side of [-1, 1]) plain(headG, sphereLo(), pupilMat, [h.pupil[0] * side, h.pupil[1], h.pupil[2]], [h.pupil[3] ?? 0.015, (h.pupil[3] ?? 0.015) * 0.75, h.pupil[3] ?? 0.015]);
    let jawG = null;
    if (h.jaw) {
      jawG = new THREE.Group();
      jawG.position.set(...(h.jaw.pos || [0, -0.09, 0.03]));
      headG.add(jawG);
      tube(jawG, h.jaw.pts, h.jaw.rad, { ry: h.jaw.ry ?? 0.64, radial: 10, seg: 12 });
      if (h.jaw.beak) plain(jawG, coneGeo(), beakMat, h.jaw.beak.p, h.jaw.beak.s, h.jaw.beak.r);
    }
    if (h.beak) plain(headG, coneGeo(), beakMat, h.beak.p, h.beak.s, h.beak.r);
    if (h.nostril) for (const side of [-1, 1]) ball(headG, [0.05, 0.035, 0.06], [0.13 * side, 0.17, 0.06], { tone: 0.96 });
    // 꼬리
    const tl = o.tail;
    const d1 = tl.d1 ?? -0.04, d2 = tl.d2 ?? -0.05, d3 = tl.d3 ?? 0;
    const tail1 = new THREE.Group();
    tail1.position.set(tl.anchor[0], tl.anchor[1], tl.anchor[2]);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, d1 * 0.5, -tl.l1 * 0.5], [0, d1, -tl.l1]], tl.r1, { ry: tl.ry ?? 0.95, radial: 12, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, d1, -tl.l1 * 0.95);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, d2 * 0.5, -tl.l2 * 0.5], [0, d2, -tl.l2]], tl.r2, { ry: tl.ry ?? 0.95, radial: 10, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, d2, -tl.l2 * 0.95);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, d3 * 0.5, -tl.l3 * 0.5], [0, d3, -tl.l3]], tl.r3, { ry: tl.ry ?? 0.95, radial: 8, seg: tl.seg3 ?? 10 });
    // 네 다리
    const lg = o.legs;
    const legFL = quadLeg(bodyG, 1, { x: lg.fx, z: lg.fz, len: lg.fLen, thick: lg.fThick, front: true, tone: lg.tone ?? 0.96 });
    const legFR = quadLeg(bodyG, -1, { x: lg.fx, z: lg.fz, len: lg.fLen, thick: lg.fThick, front: true, tone: lg.tone ?? 0.96 });
    const legBL = quadLeg(bodyG, 1, { x: lg.bx, z: lg.bz, len: lg.bLen, thick: lg.bThick, tone: lg.tone ?? 0.96 });
    const legBR = quadLeg(bodyG, -1, { x: lg.bx, z: lg.bz, len: lg.bLen, thick: lg.bThick, tone: lg.tone ?? 0.96 });
    const spd = o.speed ?? 2.2, amp = o.amp ?? 0.15;
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * spd * mv;
      legFL.rotation.x = Math.sin(a) * amp * mv;
      legBR.rotation.x = Math.sin(a) * amp * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * amp * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * amp * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.025 * mv;
      neckG.rotation.x = Math.sin(t * 0.5) * 0.03;
      neckG.rotation.z = Math.sin(t * 0.33) * 0.018;
      headG.rotation.x = (o.headRotX ?? 0.1) + Math.sin(t * 0.7) * 0.05;
      if (jawG) jawG.rotation.x = 0.02 + Math.max(0, Math.sin(t * 0.5)) * 0.04;
      tail1.rotation.y = Math.sin(t * 0.8) * 0.06;
      tail2.rotation.y = Math.sin(t * 0.8 - 0.8) * 0.1;
      tail3.rotation.y = Math.sin(t * 0.8 - 1.6) * 0.14;
    };
  };

  /* ── 각룡(프릴·뿔) 빌더: 스티라코사우루스·파키리노사우루스 ── */
  const ceratopsian = (o) => {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, o.bodyPts, o.bodyRad, { ry: o.bodyRy ?? 0.92, radial: 20, seg: 30 });
    const neckG = new THREE.Group();
    neckG.position.set(...o.neckPos);
    bodyG.add(neckG);
    tube(neckG, o.neckPts, o.neckRad, { ry: 0.98, radial: 16, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(...o.headPos);
    neckG.add(headG);
    tube(headG, o.skullPts, o.skullRad, { ry: o.skullRy ?? 0.92, radial: 16, seg: 16 });
    plain(headG, coneGeo(), beakMat, o.beakTop.p, o.beakTop.s, o.beakTop.r);
    const jawG = new THREE.Group();
    jawG.position.set(...(o.jawPos || [0, -0.19, 0.08]));
    headG.add(jawG);
    tube(jawG, o.jawPts, o.jawRad, { ry: 0.6, radial: 10, seg: 12 });
    plain(jawG, coneGeo(), beakMat, o.beakBot.p, o.beakBot.s, o.beakBot.r);
    const eb = o.eyeBoss;
    for (const side of [-1, 1]) {
      ball(headG, eb.s, [eb.p[0] * side, eb.p[1], eb.p[2]], { tone: 0.95 });
      eye(headG, [eb.e[0] * side, eb.e[1], eb.e[2]], eb.size ?? 1.0);
      plain(headG, sphereLo(), pupilMat, [o.pupil[0] * side, o.pupil[1], o.pupil[2]], [0.013, 0.01, 0.013]);
    }
    // 프릴
    const fr = o.frill;
    const frillShape = () => {
      const sh = new THREE.Shape();
      const R = fr.R;
      sh.moveTo(-R * 0.85, -0.06);
      sh.lineTo(R * 0.85, -0.06);
      for (let i = 0; i <= 30; i++) {
        const a = Math.PI * (i / 30);
        const scallop = 0.94 + 0.055 * Math.cos(a * (fr.scallop ?? 10));
        sh.lineTo(Math.cos(a) * R * 1.04, Math.sin(a) * R * scallop);
      }
      sh.closePath();
      return sh;
    };
    plate(headG, frillShape, {
      depth: fr.depth ?? 0.13,
      opts: { color: shade(col, 0.94), belly: shade(col, 1.12), tone: 1 },
      transform: (mesh) => {
        mesh.position.set(fr.pos[0], fr.pos[1], fr.pos[2]);
        mesh.rotation.set(fr.rotX ?? -0.14, 0, 0);
        mesh.scale.set(fr.scale[0], fr.scale[1], 1);
      },
    });
    // 프릴 가장자리 뿔·가시 — 프릴 중심에서 바깥으로 뻗는다
    for (const sp of (fr.spikes || [])) {
      for (let i = 0; i < sp.count; i++) {
        const a = Math.PI * (sp.from + (sp.to - sp.from) * (sp.count === 1 ? 0.5 : i / (sp.count - 1)));
        const bx = fr.pos[0] + Math.cos(a) * sp.R * fr.scale[0];
        const byy = fr.pos[1] + Math.sin(a) * sp.R * 0.93 * fr.scale[1];
        plain(headG, coneGeo(), sp.mat || hornMat, [bx, byy, fr.pos[2] + 0.02], [sp.r, sp.len, sp.r], [0, 0, a - Math.PI / 2]);
      }
    }
    // 뿔·코 위 돌기
    for (const hn of (o.horns || [])) plain(headG, coneGeo(), hn.mat || hornMat, hn.p, hn.s, hn.r);
    for (const bs of (o.bosses || [])) ball(headG, bs.s, bs.p, { tone: bs.tone ?? 1.08, color: bs.color || shade(col, 1.07) });
    // 등줄기 돌기
    const rd = o.ridge ?? 7;
    for (let i = 0; i < rd; i++) {
      const z = (o.ridgeZ ?? 0.5) - i * 0.26;
      plain(bodyG, coneGeo(), hornMat, [0, (o.ridgeY ?? 1.3) + Math.sin((i / Math.max(1, rd - 1)) * Math.PI) * 0.1, z], [0.034, 0.11, 0.034], [-0.25, 0, 0]);
    }
    // 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(...o.tailPos);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.4], [0, -0.06, -0.82]], [0.28, 0.19, 0.11], { ry: 0.9, radial: 12, seg: 14 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.06, -0.82);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.04, -0.38], [0, -0.05, -0.72]], [0.11, 0.07, 0.03], { ry: 0.9, radial: 10, seg: 12 });
    // 네 다리
    const lg = o.legs;
    const legFL = quadLeg(bodyG, 1, { x: lg.x, z: lg.fz, len: lg.len, thick: lg.fThick, front: true });
    const legFR = quadLeg(bodyG, -1, { x: lg.x, z: lg.fz, len: lg.len, thick: lg.fThick, front: true });
    const legBL = quadLeg(bodyG, 1, { x: lg.x + 0.02, z: lg.bz, len: lg.len, thick: lg.bThick });
    const legBR = quadLeg(bodyG, -1, { x: lg.x + 0.02, z: lg.bz, len: lg.len, thick: lg.bThick });
    const amp = o.amp ?? 0.24;
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.6 * mv;
      legFL.rotation.x = Math.sin(a) * amp * mv;
      legBR.rotation.x = Math.sin(a) * amp * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * amp * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * amp * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.02 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.012 * mv;
      headG.rotation.x = Math.sin(t * 0.9) * 0.035;
      jawG.rotation.x = 0.04 + Math.max(0, Math.sin(t * 0.6)) * 0.04;
      tail1.rotation.y = Math.sin(t * 1.5) * 0.09;
      tail2.rotation.y = Math.sin(t * 1.5 - 0.9) * 0.16;
    };
  };

  /* ── 오리주둥이·조각류 빌더: 에드몬토사우루스·이구아노돈 ── */
  const hadrosaur = (o) => {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, o.bodyPts, o.bodyRad, { ry: 0.92, radial: 20, seg: 30 });
    const neckG = new THREE.Group();
    neckG.position.set(...o.neckPos);
    bodyG.add(neckG);
    tube(neckG, o.neckPts, o.neckRad, { ry: 0.94, radial: 16, seg: 18 });
    const headG = new THREE.Group();
    headG.position.set(...o.headPos);
    headG.rotation.x = o.headRotX ?? 0.12;
    neckG.add(headG);
    tube(headG, o.skullPts, o.skullRad, { ry: o.skullRy ?? 0.86, radial: 14, seg: 16 });
    // 납작한 오리 주둥이
    plain(headG, sphereLo(), beakMat, o.billTop.p, o.billTop.s, o.billTop.r);
    const jawG = new THREE.Group();
    jawG.position.set(...(o.jawPos || [0, -0.11, 0.06]));
    headG.add(jawG);
    tube(jawG, o.jawPts, o.jawRad, { ry: 0.62, radial: 10, seg: 12 });
    plain(jawG, sphereLo(), beakMat, o.billBot.p, o.billBot.s, o.billBot.r);
    for (const side of [-1, 1]) {
      const eb = o.eyeBoss;
      ball(headG, eb.s, [eb.p[0] * side, eb.p[1], eb.p[2]], { tone: 0.95 });
      eye(headG, [eb.e[0] * side, eb.e[1], eb.e[2]], eb.size ?? 0.9);
      plain(headG, sphereLo(), pupilMat, [o.pupil[0] * side, o.pupil[1], o.pupil[2]], [0.012, 0.01, 0.012]);
    }
    if (o.crest === 'low') {
      // 에드몬토사우루스 — 머리 위 낮은 볏 능선
      tube(headG, [[0, 0.13, 0.08], [0, 0.24, -0.16], [0, 0.22, -0.46], [0, 0.14, -0.66]], [0.085, 0.095, 0.075, 0.04], { color: shade(fin, 1.05), belly: shade(fin, 1.25), pattern: 'none', tone: 1.05, ry: 0.85, radial: 10, seg: 16 });
    } else if (o.crest === 'fan') {
      // 이구아노돈 — 이마의 낮은 부채꼴 볏
      const shp = () => {
        const sh = new THREE.Shape();
        sh.moveTo(0, 0);
        sh.quadraticCurveTo(0.06, 0.26, 0.26, 0.2);
        sh.lineTo(0.26, 0);
        sh.closePath();
        return sh;
      };
      const holder = new THREE.Group();
      holder.position.set(0, 0.13, 0.04);
      plate(holder, shp, { depth: 0.04, opts: { color: shade(fin, 1.05), belly: shade(fin, 1.25), pattern: 'none' }, transform: (mesh) => { mesh.rotation.y = -Math.PI / 2; mesh.position.x = 0.02; } });
      headG.add(holder);
    }
    // 꼬리
    const tl = o.tail;
    const tail1 = new THREE.Group();
    tail1.position.set(...tl.anchor);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -tl.l1 * 0.5], [0, -0.06, -tl.l1]], [0.32, 0.25, 0.17], { ry: 1.18, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.06, -tl.l1 * 0.96);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -tl.l2 * 0.5], [0, -0.03, -tl.l2]], [0.17, 0.11, 0.06], { ry: 1.22, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.03, -tl.l2 * 0.96);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.01, -tl.l3 * 0.5], [0, 0, -tl.l3]], [0.06, 0.035, 0.012], { ry: 1.2, radial: 10, seg: 12 });
    for (let i = 0; i < 7; i++) {
      const z = 0.55 - i * 0.34;
      plain(bodyG, coneGeo(), hornMat, [0, (o.ridgeY ?? 1.95) + Math.sin((i / 6) * Math.PI) * 0.07, z], [0.03, 0.09, 0.03], [-0.3, 0, 0]);
    }
    // 네 다리 — 뒷다리가 길다
    const lg = o.legs;
    const legFL = quadLeg(bodyG, 1, { x: lg.fx, z: lg.fz, len: lg.fLen, thick: lg.fThick, front: true });
    const legFR = quadLeg(bodyG, -1, { x: lg.fx, z: lg.fz, len: lg.fLen, thick: lg.fThick, front: true });
    const legBL = quadLeg(bodyG, 1, { x: lg.bx, z: lg.bz, len: lg.bLen, thick: lg.bThick });
    const legBR = quadLeg(bodyG, -1, { x: lg.bx, z: lg.bz, len: lg.bLen, thick: lg.bThick });
    if (o.thumbs) {
      // 이구아노돈 — 앞다리 엄지의 뾰족한 발톱
      for (const side of [-1, 1]) plain(bodyG, coneGeo(), hornMat, [0.43 * side, 1.42, 0.94], [0.05, 0.34, 0.05], [0.5, 0, -side * 0.5]);
    }
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 2.8 * mv;
      legFL.rotation.x = Math.sin(a) * 0.22 * mv;
      legBR.rotation.x = Math.sin(a) * 0.24 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.22 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.24 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.025 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.014 * mv;
      neckG.rotation.x = Math.sin(t * 0.8) * 0.035;
      neckG.rotation.z = Math.sin(t * 0.5) * 0.02;
      headG.rotation.x = (o.headRotX ?? 0.12) + Math.sin(t * 1.0) * 0.04;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.6)) * 0.03;
      tail1.rotation.y = Math.sin(t * 1.3) * 0.07;
      tail2.rotation.y = Math.sin(t * 1.3 - 0.8) * 0.13;
      tail3.rotation.y = Math.sin(t * 1.3 - 1.6) * 0.21;
    };
  };

  let update = null;

  /* ══════════════════════════ 벨로시랩터 ══════════════════════════ */
  if (kind === 'raptor') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 몸통: 골반에서 가슴으로 — 옆으로 납작한 날렵한 체형
    tube(bodyG, [[0, 0.98, -0.66], [0, 1.05, -0.3], [0, 1.1, 0.06], [0, 1.1, 0.4], [0, 1.05, 0.66]], [0.12, 0.26, 0.29, 0.25, 0.17], { ry: 1.18, radial: 18, seg: 26 });
    // S자 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.06, 0.62);
    bodyG.add(neckG);
    tube(neckG, [[0, 0, 0], [0, 0.1, 0.14], [0, 0.26, 0.22], [0, 0.4, 0.24]], [0.18, 0.14, 0.115, 0.105], { ry: 1.06, radial: 14, seg: 16 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.42, 0.26);
    headG.rotation.x = -0.08;
    neckG.add(headG);
    // 두개골 → 뾰족한 주둥이
    tube(headG, [[0, 0.02, -0.1], [0, 0.02, 0.08], [0, 0.015, 0.26], [0, -0.005, 0.42], [0, -0.03, 0.54]], [0.13, 0.145, 0.115, 0.075, 0.04], { ry: 0.9, radial: 14, seg: 18 });
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.06, 0.0);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.015, 0.18], [0, -0.025, 0.36], [0, -0.03, 0.5]], [0.07, 0.058, 0.042, 0.024], { ry: 0.66, radial: 10, seg: 14 });
    for (let i = 0; i < 6; i++) {
      const z = 0.1 + i * 0.062;
      const x = 0.058 - i * 0.008;
      tooth(headG, [x, -0.052, z], 0.011, 0.05, 1);
      tooth(headG, [-x, -0.052, z], 0.011, 0.05, 1);
    }
    for (let i = 0; i < 5; i++) {
      const z = 0.15 + i * 0.065;
      tooth(jawG, [0.042, 0.012, z], 0.009, 0.038, -1);
      tooth(jawG, [-0.042, 0.012, z], 0.009, 0.038, -1);
    }
    // 눈두덩 + 눈
    ball(headG, [0.05, 0.036, 0.08], [0.112, 0.055, 0.13], { tone: 0.95 });
    ball(headG, [0.05, 0.036, 0.08], [-0.112, 0.055, 0.13], { tone: 0.95 });
    eye(headG, [0.122, 0.06, 0.15], 1.0);
    eye(headG, [-0.122, 0.06, 0.15], 1.0);
    plain(headG, sphereLo(), pupilMat, [0.042, -0.005, 0.49], [0.013, 0.01, 0.013]);
    plain(headG, sphereLo(), pupilMat, [-0.042, -0.005, 0.49], [0.013, 0.01, 0.013]);
    // 뒤통수 깃털 볏
    for (let i = 0; i < 3; i++) {
      const f = plain(headG, planeGeo(), membraneMat, [0, 0.11 - i * 0.015, -0.02 - i * 0.045], [0.06, 0.16 - i * 0.03, 1], [-1.05, 0, 0]);
      f.castShadow = false;
      paintSkin(f.geometry, { color: fin, belly: shade(fin, 1.2), pattern: 'none' });
    }
    // 꼬리 — 마디 세 개가 이어져 흔들린다
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.02, -0.62);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, 0.02, -0.34], [0, 0.05, -0.72]], [0.16, 0.13, 0.105], { ry: 1.15, radial: 12, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, 0.05, -0.66);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, 0.015, -0.34], [0, -0.01, -0.68]], [0.105, 0.082, 0.058], { ry: 1.15, radial: 10, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.01, -0.82);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.03, -0.36], [0, -0.05, -0.72], [0, -0.05, -0.9]], [0.058, 0.042, 0.022, 0.006], { ry: 1.1, radial: 8, seg: 14 });
    // 꼬리 깃털
    for (let i = 0; i < 4; i++) {
      const f = plain(tail2, planeGeo(), membraneMat, [0, 0.075, -0.16 - i * 0.14], [0.05, 0.2, 1], [-1.25, 0, 0]);
      f.castShadow = false;
      paintSkin(f.geometry, { color: fin, belly: shade(fin, 1.2), pattern: 'none' });
    }
    // 뒷다리 — 낫 발톱
    const legL = bipedLeg(bodyG, 1, { hip: [0.26, 1.0, -0.14], thigh: 0.4, shin: 0.42, ankle: 0.2, thick: 0.118, toes: 3, sickle: true });
    const legR = bipedLeg(bodyG, -1, { hip: [0.26, 1.0, -0.14], thigh: 0.4, shin: 0.42, ankle: 0.2, thick: 0.118, toes: 3, sickle: true });
    // 앞발 — 깃털과 발톱
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.19 * side, 1.12, 0.48);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.25;
      tube(sh, [[0, 0, 0], [0.02 * side, -0.11, 0.13], [0.03 * side, -0.19, 0.25]], [0.055, 0.042, 0.03], { tone: 0.94, radial: 9, seg: 10 });
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.5;
        claw(sh, [0.03 * side + Math.sin(a) * 0.03, -0.21 + Math.cos(a) * 0.02, 0.28 + Math.cos(a) * 0.02], 0.011, 0.075, 1.3, a * 0.5);
      }
      for (let i = 0; i < 3; i++) {
        const f = plain(sh, planeGeo(), membraneMat, [0.07 * side, -0.05 - i * 0.04, 0.1 - i * 0.02], [0.13, 0.26, 1], [0.15, 0.55 * side, -0.75]);
        f.castShadow = false;
        paintSkin(f.geometry, { color: fin, belly: shade(fin, 1.2), pattern: 'none' });
      }
    }
    update = (t, move = 1) => {
      const mv = Math.max(0.18, move);
      const a = t * 6.4 * mv;
      const legs = [legL, legR];
      legs.forEach((L, i) => {
        const s = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s * 0.46 * mv;
        L.knee.rotation.x = 0.16 + Math.max(0, -s) * 0.75 * mv;
        L.ankle.rotation.x = -s * 0.3 * mv - 0.1;
      });
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.035 * mv;
      bodyG.rotation.x = Math.sin(a * 2) * 0.015 * mv;
      headG.rotation.x = -0.08 + Math.sin(t * 1.4) * 0.05;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.9)) * 0.05;
      tail1.rotation.y = Math.sin(t * 1.9) * 0.07;
      tail2.rotation.y = Math.sin(t * 1.9 - 0.8) * 0.13;
      tail3.rotation.y = Math.sin(t * 1.9 - 1.6) * 0.2;
      tail1.rotation.x = Math.sin(t * 1.1) * 0.02;
    };
  /* ══════════════════════════ 트리케라톱스 ══════════════════════════ */
  } else if (kind === 'trike') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 묵직한 사족보행 몸통 — 배가 통통하고 등은 완만한 곡선
    tube(bodyG, [[0, 1.14, -1.32], [0, 1.22, -0.92], [0, 1.28, -0.42], [0, 1.3, 0.06], [0, 1.28, 0.48], [0, 1.22, 0.78]], [0.18, 0.46, 0.6, 0.62, 0.5, 0.34], { ry: 0.92, radial: 20, seg: 30 });
    // 짧은 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.24, 0.74);
    bodyG.add(neckG);
    tube(neckG, [[0, 0.02, 0], [0, 0.0, 0.18], [0, -0.04, 0.34]], [0.34, 0.31, 0.28], { ry: 0.98, radial: 16, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(0, -0.04, 0.34);
    neckG.add(headG);
    // 머리 — 부리 쪽으로 좁아지는 두개골
    tube(headG, [[0, 0.04, -0.13], [0, 0.02, 0.1], [0, -0.03, 0.34], [0, -0.1, 0.52]], [0.28, 0.3, 0.23, 0.12], { ry: 0.92, radial: 16, seg: 16 });
    // 위 부리 — 앵무새처럼 앞으로 굽은 뿔질 부리
    plain(headG, coneGeo(), beakMat, [0, -0.12, 0.58], [0.1, 0.3, 0.075], [1.7, 0, 0]);
    // 아래턱·아래 부리
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.19, 0.08);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.02, 0.2], [0, -0.03, 0.36]], [0.12, 0.09, 0.05], { ry: 0.6, radial: 10, seg: 12 });
    plain(jawG, coneGeo(), beakMat, [0, -0.02, 0.4], [0.062, 0.18, 0.045], [1.62, 0, 0]);
    // 눈 위 긴 뿔 두 개 + 코 위 작은 뿔
    for (const side of [-1, 1]) {
      ball(headG, [0.07, 0.055, 0.085], [0.15 * side, 0.15, 0.18], { tone: 0.95 });
      plain(headG, coneGeo(), hornMat, [0.19 * side, 0.42, 0.36], [0.088, 1.05, 0.088], [0.6, 0, -0.3 * side]);
      eye(headG, [0.21 * side, 0.16, 0.24], 1.05);
    }
    plain(headG, coneGeo(), hornMat, [0, 0.02, 0.5], [0.05, 0.22, 0.05], [1.3, 0, 0]);
    plain(headG, sphereLo(), pupilMat, [0.046, -0.07, 0.54], [0.013, 0.01, 0.013]);
    plain(headG, sphereLo(), pupilMat, [-0.046, -0.07, 0.54], [0.013, 0.01, 0.013]);
    // 목방패(프릴) — 머리 뒤로 넓게 펼쳐지는 부채꼴
    const frillShape = () => {
      const sh = new THREE.Shape();
      const R = 0.74;
      sh.moveTo(-R * 0.85, -0.06);
      sh.lineTo(R * 0.85, -0.06);
      for (let i = 0; i <= 30; i++) {
        const a = Math.PI * (i / 30);
        const scallop = 0.94 + 0.055 * Math.cos(a * 10);
        sh.lineTo(Math.cos(a) * R * 1.04, Math.sin(a) * R * scallop);
      }
      sh.closePath();
      return sh;
    };
    plate(headG, frillShape, {
      depth: 0.13,
      opts: { color: shade(col, 0.94), belly: shade(col, 1.12), tone: 1 },
      transform: (mesh) => {
        mesh.position.set(0, 0.2, -0.16);
        mesh.rotation.set(-0.14, 0, 0);
        mesh.scale.set(1.28, 1.12, 1);
      },
    });
    // 프릴 가장자리의 작은 뿔들
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (0.12 + 0.76 * (i / 8));
      const R = 0.72;
      const fx = Math.cos(a) * R * 1.02;
      const fy = Math.sin(a) * R * 0.9 + 0.1;
      plain(headG, coneGeo(), hornMat, [fx, fy, -0.16], [0.028, 0.11, 0.028], [-0.14 + Math.PI / 2, 0, 0]);
    }
    // 등줄기 돌기
    for (let i = 0; i < 7; i++) {
      const z = 0.5 - i * 0.26;
      plain(bodyG, coneGeo(), hornMat, [0, 1.3 + Math.sin((i / 6) * Math.PI) * 0.1, z], [0.034, 0.11, 0.034], [-0.25, 0, 0]);
    }
    // 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.2, -1.26);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.4], [0, -0.06, -0.82]], [0.28, 0.19, 0.11], { ry: 0.9, radial: 12, seg: 14 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.06, -0.82);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.04, -0.38], [0, -0.05, -0.72]], [0.11, 0.07, 0.03], { ry: 0.9, radial: 10, seg: 12 });
    // 네 다리
    const legFL = quadLeg(bodyG, 1, { x: 0.46, z: 0.5, len: 1.22, thick: 0.21, front: true });
    const legFR = quadLeg(bodyG, -1, { x: 0.46, z: 0.5, len: 1.22, thick: 0.21, front: true });
    const legBL = quadLeg(bodyG, 1, { x: 0.48, z: -0.85, len: 1.22, thick: 0.23 });
    const legBR = quadLeg(bodyG, -1, { x: 0.48, z: -0.85, len: 1.22, thick: 0.23 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.6 * mv;
      legFL.rotation.x = Math.sin(a) * 0.24 * mv;
      legBR.rotation.x = Math.sin(a) * 0.24 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.24 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.24 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.02 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.012 * mv;
      headG.rotation.x = Math.sin(t * 0.9) * 0.035;
      jawG.rotation.x = 0.04 + Math.max(0, Math.sin(t * 0.6)) * 0.04;
      tail1.rotation.y = Math.sin(t * 1.5) * 0.09;
      tail2.rotation.y = Math.sin(t * 1.5 - 0.9) * 0.16;
    };
  /* ══════════════════════════ 프테라노돈 ══════════════════════════ */
  } else if (kind === 'ptero') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 가늘고 짧은 몸통 (날아다니므로 발은 땅에 닿지 않는다)
    tube(bodyG, [[0, 1.44, -0.58], [0, 1.5, -0.28], [0, 1.54, 0.02], [0, 1.56, 0.32], [0, 1.54, 0.54]], [0.05, 0.15, 0.19, 0.17, 0.12], { ry: 0.98, radial: 16, seg: 20 });
    // 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.56, 0.5);
    bodyG.add(neckG);
    tube(neckG, [[0, 0, 0], [0, 0.1, 0.1], [0, 0.2, 0.18], [0, 0.26, 0.22]], [0.13, 0.115, 0.1, 0.095], { ry: 1, radial: 12, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.28, 0.24);
    headG.rotation.x = -0.06;
    neckG.add(headG);
    // 두개골 — 부리 쪽으로 길게 이어진다
    tube(headG, [[0, 0.01, -0.12], [0, 0.02, 0.04], [0, 0.0, 0.18]], [0.09, 0.105, 0.075], { ry: 0.92, radial: 12, seg: 14 });
    // 뒤로 길게 뻗은 뾰족한 볏 (얇은 칼날)
    plain(headG, coneGeo(), mat(shade(fin, 1.18), { roughness: 0.6 }), [0, 0.13, -0.3], [0.026, 0.86, 0.22], [-Math.PI / 2 + 0.4, 0, 0]);
    // 길고 뾰족한 부리 (위·아래)
    plain(headG, coneGeo(), beakMat, [0, -0.015, 0.52], [0.06, 0.9, 0.055], [Math.PI / 2 + 0.03, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.06, 0.1);
    headG.add(jawG);
    plain(jawG, coneGeo(), beakMat, [0, -0.01, 0.36], [0.05, 0.66, 0.038], [Math.PI / 2 + 0.015, 0, 0]);
    eye(headG, [0.068, 0.07, 0.1], 0.85);
    eye(headG, [-0.068, 0.07, 0.1], 0.85);
    plain(headG, sphereLo(), pupilMat, [0.024, 0.0, 0.31], [0.012, 0.009, 0.012]);
    plain(headG, sphereLo(), pupilMat, [-0.024, 0.0, 0.31], [0.012, 0.009, 0.012]);
    // 짧은 꼬리
    const tail = new THREE.Group();
    tail.position.set(0, 1.44, -0.56);
    bodyG.add(tail);
    tube(tail, [[0, 0, 0], [0, 0.02, -0.24], [0, 0.03, -0.46]], [0.075, 0.05, 0.02], { ry: 0.95, radial: 8, seg: 10 });
    // 날개 — 어깨에서 뻗는 뼈 + 가죽 막
    const wings = [];
    const span = 2.35;
    // 날개 폭에 따른 앞뒤 폭 — 밑동은 넓고 끝은 뾰족하게
    const CH = [[0, 0.3], [0.12, 0.54], [0.3, 0.78], [0.5, 0.84], [0.68, 0.68], [0.84, 0.42], [0.94, 0.2], [1, 0.04]];
    const chord = (u) => {
      for (let i = 1; i < CH.length; i++) {
        if (u <= CH[i][0]) {
          const [u0, c0] = CH[i - 1];
          const [u1, c1] = CH[i];
          const f = (u - u0) / Math.max(1e-6, u1 - u0);
          const k = f * f * (3 - 2 * f);
          return c0 + (c1 - c0) * k;
        }
      }
      return CH[CH.length - 1][1];
    };
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(0.14 * side, 1.6, 0.12);
      bodyG.add(wing);
      const membraneGeo = () => {
        const N = 14, M = 4;
        const pos = [], uv = [], idx = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const x = span * u;
          const zLead = 0.26 - 0.1 * u * u - 0.05 * u;
          const c = chord(u);
          for (let j = 0; j <= M; j++) {
            const v = j / M;
            const z = zLead - c * v;
            const y = 0.03 * Math.sin(u * Math.PI) - 0.06 * Math.sin(v * Math.PI) * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.8);
            pos.push(x * side, y, z);
            uv.push(u, 1 - v * 0.85);
          }
        }
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < M; j++) {
            const a = i * (M + 1) + j, b = a + M + 1;
            if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
            else idx.push(a, a + 1, b, b, a + 1, b + 1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        return geo;
      };
      membrane(wing, membraneGeo, { color: fin, belly: shade(fin, 1.16) });
      // 날개 뼈: 상완 → 전완 → 날개손가락 (막 안쪽에 자리한다)
      const bone1 = [[0, 0, 0.2], [span * 0.26 * side, 0.015, 0.16], [span * 0.48 * side, 0.03, 0.1]];
      const bone2 = [[span * 0.48 * side, 0.03, 0.1], [span * 0.74 * side, 0.02, 0.02], [span * 0.98 * side, 0.005, -0.06]];
      for (const seg of [bone1, bone2]) {
        const mesh = new THREE.Mesh(dinoTube(seg, [0.05, 0.036, 0.024], { radial: 8, seg: 8, ry: 0.9 }), boneMat);
        mesh.castShadow = true;
        wing.add(mesh);
      }
      // 손가락 뼈 — 막을 받치는 얇은 살 (막 끝보다 짧게)
      for (let f = 0; f < 3; f++) {
        const u0 = 0.3 + f * 0.2;
        const geo = dinoTube([
          [span * u0 * side, 0.01, 0.08],
          [span * (u0 + 0.2) * side, 0.006, -0.18 - f * 0.05],
          [span * (u0 + 0.33) * side, 0.002, -0.32 - f * 0.07],
        ], [0.024, 0.015, 0.007], { radial: 6, seg: 6, ry: 0.9 });
        const mesh = new THREE.Mesh(geo, boneMat);
        mesh.castShadow = true;
        wing.add(mesh);
      }
      ball(wing, [0.11, 0.1, 0.12], [0, 0, 0.12], { tone: 0.96 });
      tube(wing, [[0, 0, 0.1], [0.24 * side, 0.01, 0.05], [0.5 * side, 0.02, 0.02]], [0.11, 0.07, 0.045], { tone: 0.96, radial: 10, seg: 10 });
      wings.push({ group: wing, side });
    }
    // 뒷다리 — 가늘고 발톱 있는 발
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.15 * side, 1.42, -0.28);
      bodyG.add(hip);
      tube(hip, [[0, 0, 0], [0.02 * side, -0.18, 0.04], [0.03 * side, -0.34, 0.08]], [0.055, 0.04, 0.032], { tone: 0.94, radial: 8, seg: 10 });
      const foot = new THREE.Group();
      foot.position.set(0.03 * side, -0.34, 0.08);
      hip.add(foot);
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.5;
        claw(foot, [Math.sin(a) * 0.04, -0.01, 0.06 + Math.cos(a) * 0.03], 0.012, 0.08, 1.6, a * 0.4);
      }
    }
    update = (t, move = 1) => {
      const flap = 0.5 + 0.5 * Math.sin(t * 1.9);
      for (const w of wings) {
        w.group.rotation.z = w.side * (0.03 + flap * 0.26);
        w.group.rotation.x = Math.sin(t * 1.9 + 0.4) * 0.06;
      }
      bodyG.position.y = Math.sin(t * 1.9) * 0.05;
      bodyG.rotation.z = Math.sin(t * 0.95) * 0.05;
      headG.rotation.x = -0.06 + Math.sin(t * 0.8) * 0.04;
      tail.rotation.y = Math.sin(t * 1.3) * 0.12;
    };
  /* ══════════════════════════ 브라키오사우루스 ══════════════════════════ */
  } else if (kind === 'brachio') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 어깨가 골반보다 높은 경사진 등
    tube(bodyG, [[0, 2.22, -1.66], [0, 2.4, -1.14], [0, 2.58, -0.4], [0, 2.74, 0.4], [0, 2.8, 0.88], [0, 2.78, 1.14]], [0.3, 0.7, 0.92, 0.9, 0.74, 0.54], { ry: 0.96, radial: 20, seg: 30 });
    // 아주 길고 우아한 목 — 밑동이 어깨에 이어지고 S자로 하늘을 향한다
    const neckG = new THREE.Group();
    neckG.position.set(0, 2.76, 0.98);
    bodyG.add(neckG);
    ball(neckG, [0.56, 0.5, 0.6], [0, 0.02, -0.04], { tone: 0.98 });
    tube(neckG, [[0, -0.14, -0.06], [0, 0.44, 0.04], [0, 1.08, 0.24], [0, 1.72, 0.44], [0, 2.3, 0.56], [0, 2.74, 0.62], [0, 2.96, 0.66]], [0.5, 0.44, 0.37, 0.31, 0.26, 0.22, 0.2], { ry: 1.02, radial: 16, seg: 34 });
    const headG = new THREE.Group();
    headG.position.set(0, 3.02, 0.7);
    headG.rotation.x = 0.16;
    neckG.add(headG);
    // 작은 머리 + 둥근 이마 볏
    tube(headG, [[0, 0.02, -0.16], [0, 0.05, 0.02], [0, 0.03, 0.18], [0, -0.01, 0.3]], [0.16, 0.185, 0.15, 0.105], { ry: 0.96, radial: 14, seg: 14 });
    ball(headG, [0.145, 0.11, 0.16], [0, 0.14, -0.02], { tone: 0.97 });
    tube(headG, [[0, -0.05, 0.02], [0, -0.08, 0.16], [0, -0.09, 0.28]], [0.095, 0.08, 0.052], { ry: 0.7, radial: 10, seg: 10 });
    for (const side of [-1, 1]) {
      ball(headG, [0.05, 0.045, 0.055], [0.13 * side, 0.08, 0.08], { tone: 0.95 });
      eye(headG, [0.145 * side, 0.09, 0.1], 0.95);
    }
    plain(headG, sphereLo(), pupilMat, [0.045, -0.01, 0.33], [0.016, 0.012, 0.016]);
    plain(headG, sphereLo(), pupilMat, [-0.045, -0.01, 0.33], [0.016, 0.012, 0.016]);
    // 꼬리 — 균형을 잡는 긴 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 2.32, -1.6);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.08, -0.56], [0, -0.2, -1.1]], [0.32, 0.23, 0.15], { ry: 0.95, radial: 12, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.2, -1.1);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.12, -0.56], [0, -0.24, -1.08]], [0.15, 0.09, 0.04], { ry: 0.95, radial: 10, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.24, -1.08);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.1, -0.42], [0, -0.16, -0.78]], [0.04, 0.024, 0.006], { ry: 0.95, radial: 8, seg: 10 });
    // 기둥 같은 네 다리 — 앞다리가 더 길다
    const legFL = quadLeg(bodyG, 1, { x: 0.5, z: 0.7, len: 2.82, thick: 0.27, front: true, tone: 0.96 });
    const legFR = quadLeg(bodyG, -1, { x: 0.5, z: 0.7, len: 2.82, thick: 0.27, front: true, tone: 0.96 });
    const legBL = quadLeg(bodyG, 1, { x: 0.48, z: -1.16, len: 2.3, thick: 0.29 });
    const legBR = quadLeg(bodyG, -1, { x: 0.48, z: -1.16, len: 2.3, thick: 0.29 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 2.2 * mv;
      legFL.rotation.x = Math.sin(a) * 0.15 * mv;
      legBR.rotation.x = Math.sin(a) * 0.15 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.15 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.15 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.025 * mv;
      neckG.rotation.x = Math.sin(t * 0.5) * 0.03;
      neckG.rotation.z = Math.sin(t * 0.33) * 0.018;
      headG.rotation.x = 0.16 + Math.sin(t * 0.7) * 0.05;
      tail1.rotation.y = Math.sin(t * 0.8) * 0.06;
      tail2.rotation.y = Math.sin(t * 0.8 - 0.8) * 0.1;
      tail3.rotation.y = Math.sin(t * 0.8 - 1.6) * 0.14;
    };
  /* ══════════════════════════ 티라노사우루스 ══════════════════════════ */
  } else if (kind === 'trex') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 육중한 몸통 — 골반이 가장 두껍고 가슴으로 완만하게 좁아진다
    tube(bodyG, [[0, 2.02, -1.0], [0, 2.14, -0.62], [0, 2.2, -0.18], [0, 2.18, 0.26], [0, 2.12, 0.62], [0, 2.04, 0.88]], [0.26, 0.56, 0.7, 0.68, 0.56, 0.42], { ry: 1.0, radial: 20, seg: 28 });
    // 굵은 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 2.1, 0.82);
    bodyG.add(neckG);
    ball(neckG, [0.5, 0.46, 0.5], [0, -0.02, -0.02], { tone: 0.98 });
    tube(neckG, [[0, -0.1, -0.04], [0, 0.14, 0.16], [0, 0.32, 0.3], [0, 0.46, 0.42]], [0.44, 0.37, 0.32, 0.29], { ry: 1.05, radial: 16, seg: 16 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.54, 0.46);
    headG.rotation.x = -0.12;
    neckG.add(headG);
    // 크고 각진 두개골 — 이빨이 박힌 긴 주둥이
    tube(headG, [[0, 0.02, -0.16], [0, 0.05, 0.1], [0, 0.03, 0.36], [0, -0.02, 0.6], [0, -0.07, 0.78]], [0.22, 0.31, 0.3, 0.23, 0.15], { ry: 0.95, radial: 16, seg: 20 });
    // 눈두덩·광대 뼈
    ball(headG, [0.11, 0.085, 0.18], [0.23, 0.12, 0.18], { tone: 0.94 });
    ball(headG, [0.11, 0.085, 0.18], [-0.23, 0.12, 0.18], { tone: 0.94 });
    eye(headG, [0.27, 0.1, 0.24], 1.05);
    eye(headG, [-0.27, 0.1, 0.24], 1.05);
    // 아래턱 — 크게 벌어진다
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.18, 0.06);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.03, 0.28], [0, -0.02, 0.56], [0, 0.01, 0.8]], [0.18, 0.16, 0.13, 0.085], { ry: 0.72, radial: 12, seg: 18 });
    // 이빨 — 위·아래가 서로 물리도록
    for (let i = 0; i < 9; i++) {
      const z = 0.16 + i * 0.075;
      const x = 0.19 - i * 0.012;
      tooth(headG, [x, -0.16, z], 0.019, 0.09, 1);
      tooth(headG, [-x, -0.16, z], 0.019, 0.09, 1);
    }
    for (let i = 0; i < 8; i++) {
      const z = 0.24 + i * 0.075;
      const x = 0.14 - i * 0.009;
      tooth(jawG, [x, 0.03, z], 0.016, 0.065, -1);
      tooth(jawG, [-x, 0.03, z], 0.016, 0.065, -1);
    }
    plain(headG, sphereLo(), pupilMat, [0.058, -0.075, 0.7], [0.02, 0.014, 0.02]);
    plain(headG, sphereLo(), pupilMat, [-0.058, -0.075, 0.7], [0.02, 0.014, 0.02]);
    // 등줄기 돌기
    for (let i = 0; i < 6; i++) {
      const z = 0.18 - i * 0.2;
      plain(bodyG, coneGeo(), hornMat, [0, 2.2 - i * 0.006, z], [0.028, 0.09 - i * 0.008, 0.028], [-0.3, 0, 0]);
    }
    // 작은 두 앞발 (발가락 두 개)
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.34 * side, 1.98, 0.64);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.3;
      tube(sh, [[0, 0, 0], [0.02 * side, -0.13, 0.1], [0.03 * side, -0.22, 0.16]], [0.085, 0.058, 0.044], { tone: 0.93, radial: 9, seg: 12 });
      claw(sh, [0.03 * side - 0.03, -0.25, 0.2], 0.018, 0.1, 1.5, -0.25);
      claw(sh, [0.03 * side + 0.03, -0.25, 0.2], 0.018, 0.1, 1.5, 0.25);
    }
    // 굵은 뒷다리 — 허벅지·정강이·발목·세 발가락
    const legL = bipedLeg(bodyG, 1, { hip: [0.34, 2.12, -0.26], thigh: 0.92, shin: 0.82, ankle: 0.4, thick: 0.26, toes: 3, tone: 0.96 });
    const legR = bipedLeg(bodyG, -1, { hip: [0.34, 2.12, -0.26], thigh: 0.92, shin: 0.82, ankle: 0.4, thick: 0.26, toes: 3, tone: 0.96 });
    // 묵직한 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 2.08, -0.96);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.5], [0, -0.04, -1.02]], [0.46, 0.37, 0.28], { ry: 1.02, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.04, -0.96);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.03, -0.54], [0, -0.05, -1.06]], [0.27, 0.19, 0.1], { ry: 1.02, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.05, -1.0);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.03, -0.46], [0, -0.04, -0.88]], [0.1, 0.055, 0.016], { ry: 1.02, radial: 10, seg: 12 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.9 * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.32 * mv;
        L.knee.rotation.x = 0.2 + Math.max(0, -s2) * 0.5 * mv;
        L.ankle.rotation.x = -s2 * 0.2 * mv - 0.12;
      });
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.04 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.018 * mv;
      neckG.rotation.x = Math.sin(t * 0.8) * 0.03;
      headG.rotation.x = -0.12 + Math.sin(t * 1.1) * 0.035;
      jawG.rotation.x = 0.04 + Math.max(0, Math.sin(t * 0.55)) * 0.09;
      tail1.rotation.y = Math.sin(t * 1.2) * 0.05;
      tail2.rotation.y = Math.sin(t * 1.2 - 0.7) * 0.1;
      tail3.rotation.y = Math.sin(t * 1.2 - 1.4) * 0.16;
    };
  /* ══════════════════════════ 스피노사우루스 ══════════════════════════ */
  } else if (kind === 'spino') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 길고 낮은 몸통
    tube(bodyG, [[0, 1.74, -1.06], [0, 1.84, -0.6], [0, 1.88, -0.1], [0, 1.86, 0.38], [0, 1.8, 0.78], [0, 1.74, 1.0]], [0.22, 0.48, 0.58, 0.54, 0.44, 0.34], { ry: 0.96, radial: 20, seg: 28 });
    // 길게 앞으로 뻗은 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.78, 0.94);
    bodyG.add(neckG);
    ball(neckG, [0.4, 0.36, 0.4], [0, -0.02, -0.02], { tone: 0.98 });
    tube(neckG, [[0, -0.08, -0.02], [0, 0.05, 0.2], [0, 0.12, 0.4], [0, 0.16, 0.58]], [0.36, 0.29, 0.245, 0.22], { ry: 0.98, radial: 14, seg: 16 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.18, 0.6);
    headG.rotation.x = -0.04;
    neckG.add(headG);
    // 악어처럼 길고 좁은 주둥이 — 끝이 둥글게 부푼다
    tube(headG, [[0, 0.03, -0.1], [0, 0.02, 0.14], [0, 0.0, 0.44], [0, -0.01, 0.74], [0, 0.0, 1.0], [0, 0.03, 1.14]], [0.16, 0.17, 0.13, 0.11, 0.105, 0.095], { ry: 0.74, radial: 14, seg: 24 });
    ball(headG, [0.105, 0.08, 0.1], [0, 0.05, 1.15], { tone: 1.02 });
    // 눈두덩 + 눈 (머리 위쪽)
    for (const side of [-1, 1]) {
      ball(headG, [0.055, 0.05, 0.1], [0.12 * side, 0.115, 0.06], { tone: 0.95 });
      eye(headG, [0.14 * side, 0.135, 0.1], 0.9);
    }
    // 작은 볏
    ball(headG, [0.06, 0.07, 0.16], [0, 0.16, -0.02], { tone: 1.03 });
    plain(headG, sphereLo(), pupilMat, [0.048, 0.075, 1.19], [0.016, 0.012, 0.016]);
    plain(headG, sphereLo(), pupilMat, [-0.048, 0.075, 1.19], [0.016, 0.012, 0.016]);
    // 아래턱
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.075, 0.02);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.01, 0.32], [0, -0.005, 0.66], [0, 0.01, 0.98], [0, 0.025, 1.12]], [0.13, 0.11, 0.09, 0.08, 0.072], { ry: 0.6, radial: 12, seg: 20 });
    // 서로 맞물리는 원뿔 이빨
    for (let i = 0; i < 10; i++) {
      const z = 0.18 + i * 0.09;
      const x = 0.095 - i * 0.004;
      tooth(headG, [x, -0.08, z], 0.011, 0.062, 1);
      tooth(headG, [-x, -0.08, z], 0.011, 0.062, 1);
    }
    for (let i = 0; i < 9; i++) {
      const z = 0.24 + i * 0.092;
      tooth(jawG, [0.075, 0.05, z], 0.01, 0.052, -1);
      tooth(jawG, [-0.075, 0.05, z], 0.01, 0.052, -1);
    }
    // 등 위 거대한 돛 — 등 곡선을 따라 붙고, 신경배돌기(가시)가 살을 받친다
    const sailG = new THREE.Group();
    bodyG.add(sailG);
    const sailZ0 = 1.02, sailZ1 = -1.24;
    const sailBase = (t) => 2.5 - 0.5 * Math.pow(Math.abs(t * 2 - 1), 1.8);
    const sailTop = (t) => 0.1 + 1.08 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.94 + 0.03))), 0.62);
    // 가시 끝이 살짝 솟은 물결 — 밋밋한 반원 대신 신경배돌기 실루엣
    const sailWave = (t) => 0.05 * Math.cos(t * 13 * Math.PI * 2) * Math.sin(Math.PI * t);
    const sailShape = () => {
      const sh = new THREE.Shape();
      const N = 28;
      sh.moveTo(sailZ0, sailBase(0) - 0.06);
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const z = sailZ0 + (sailZ1 - sailZ0) * t;
        sh.lineTo(z, sailBase(t) + sailTop(t) + sailWave(t));
      }
      for (let i = N; i >= 0; i--) {
        const t = i / N;
        const z = sailZ0 + (sailZ1 - sailZ0) * t;
        sh.lineTo(z, sailBase(t) - 0.06);
      }
      sh.closePath();
      return sh;
    };
    plate(sailG, sailShape, {
      depth: 0.1,
      opts: { color: shade(fin, 1.04), belly: shade(fin, 0.9), tone: 1 },
      transform: (mesh) => {
        mesh.rotation.y = -Math.PI / 2;
        mesh.position.set(0.045, 0, 0);
      },
    });
    // 돛을 받치는 가시 뼈대
    for (let i = 0; i <= 13; i++) {
      const t = i / 13;
      const z = sailZ0 + (sailZ1 - sailZ0) * t;
      if (sailTop(t) < 0.24) continue;
      const h = sailTop(t) + 0.06 + sailWave(t);
      for (const sx of [-0.034, 0.034]) {
        plain(sailG, coneGeo(), boneMat, [sx, sailBase(t) + h * 0.5 - 0.03, z], [0.021, h, 0.026], [0, 0, 0]);
      }
    }
    // 꼬리 — 노처럼 길고 납작
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.78, -1.0);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.04, -0.56], [0, -0.1, -1.12]], [0.36, 0.28, 0.2], { ry: 1.25, radial: 12, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.1, -1.06);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.06, -0.58], [0, -0.1, -1.16]], [0.2, 0.14, 0.08], { ry: 1.3, radial: 10, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.1, -1.1);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.04, -0.5], [0, -0.07, -0.96]], [0.08, 0.045, 0.012], { ry: 1.3, radial: 8, seg: 12 });
    // 굵은 앞발 — 큰 발톱
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.3 * side, 1.74, 0.76);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.22;
      tube(sh, [[0, 0, 0], [0.02 * side, -0.18, 0.12], [0.03 * side, -0.32, 0.2]], [0.125, 0.092, 0.062], { tone: 0.94, radial: 10, seg: 12 });
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.4;
        claw(sh, [0.03 * side + Math.sin(a) * 0.05, -0.36 + Math.cos(a) * 0.01, 0.24 + Math.cos(a) * 0.03], 0.021, 0.15, 1.45, a * 0.5);
      }
    }
    // 뒷다리
    const legL = bipedLeg(bodyG, 1, { hip: [0.3, 1.82, -0.3], thigh: 0.8, shin: 0.72, ankle: 0.32, thick: 0.22, toes: 3, tone: 0.96 });
    const legR = bipedLeg(bodyG, -1, { hip: [0.3, 1.82, -0.3], thigh: 0.8, shin: 0.72, ankle: 0.32, thick: 0.22, toes: 3, tone: 0.96 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.6 * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.3 * mv;
        L.knee.rotation.x = 0.18 + Math.max(0, -s2) * 0.46 * mv;
        L.ankle.rotation.x = -s2 * 0.18 * mv - 0.1;
      });
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.03 * mv;
      neckG.rotation.x = Math.sin(t * 0.7) * 0.03;
      headG.rotation.x = -0.04 + Math.sin(t * 0.9) * 0.04;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.5)) * 0.07;
      tail1.rotation.y = Math.sin(t * 1.6) * 0.05;
      tail2.rotation.y = Math.sin(t * 1.6 - 0.7) * 0.11;
      tail3.rotation.y = Math.sin(t * 1.6 - 1.4) * 0.18;
      sailG.rotation.z = Math.sin(t * 0.9) * 0.008;
    };
  /* ══════════════════════════ 스테고사우루스 ══════════════════════════ */
  } else if (kind === 'stego') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 높이 솟은 등을 가진 묵직한 사족보행 몸통 — 골반이 가장 높고 어깨로 내려간다
    tube(bodyG, [[0, 1.42, -1.9], [0, 1.64, -1.25], [0, 1.82, -0.45], [0, 1.86, 0.3], [0, 1.72, 0.9], [0, 1.5, 1.3]], [0.2, 0.56, 0.78, 0.72, 0.52, 0.3], { ry: 0.92, radial: 20, seg: 30 });
    // 낮게 드리운 목 — 작은 머리가 땅 가까이를 향한다
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.46, 1.24);
    bodyG.add(neckG);
    tube(neckG, [[0, 0, -0.04], [0, -0.12, 0.26], [0, -0.3, 0.52], [0, -0.46, 0.72]], [0.3, 0.24, 0.19, 0.16], { ry: 0.92, radial: 14, seg: 16 });
    const headG = new THREE.Group();
    headG.position.set(0, -0.48, 0.76);
    headG.rotation.x = 0.14;
    neckG.add(headG);
    // 작고 가느다란 두개골 + 뿔질 부리
    tube(headG, [[0, 0.02, -0.12], [0, 0.03, 0.06], [0, 0.01, 0.24], [0, -0.03, 0.42]], [0.15, 0.175, 0.135, 0.08], { ry: 0.85, radial: 14, seg: 16 });
    plain(headG, coneGeo(), beakMat, [0, -0.04, 0.46], [0.055, 0.17, 0.05], [1.72, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.08, 0.02);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.015, 0.16], [0, -0.02, 0.3]], [0.1, 0.075, 0.04], { ry: 0.62, radial: 10, seg: 12 });
    plain(jawG, coneGeo(), beakMat, [0, -0.015, 0.32], [0.04, 0.12, 0.035], [1.66, 0, 0]);
    for (const side of [-1, 1]) {
      ball(headG, [0.05, 0.04, 0.075], [0.13 * side, 0.07, 0.12], { tone: 0.95 });
      eye(headG, [0.14 * side, 0.075, 0.14], 0.85);
      // 볼의 작은 뿔
      plain(headG, coneGeo(), hornMat, [0.13 * side, -0.01, 0.02], [0.03, 0.09, 0.03], [0.4, 0, -side * 1.1]);
    }
    plain(headG, sphereLo(), pupilMat, [0.04, -0.02, 0.4], [0.013, 0.01, 0.013]);
    plain(headG, sphereLo(), pupilMat, [-0.04, -0.02, 0.4], [0.013, 0.01, 0.013]);
    // 등 꼭대기 높이 — 골판을 등 곡선을 따라 꽂기 위한 표 (z → y)
    const backProf = [[-2.2, 1.2], [-1.9, 1.61], [-1.25, 2.2], [-0.45, 2.6], [0.3, 2.58], [0.9, 2.24], [1.3, 1.8], [1.85, 1.02], [2.12, 0.62]];
    const backTop = (z) => {
      if (z <= backProf[0][0]) return backProf[0][1];
      for (let i = 1; i < backProf.length; i++) {
        if (z <= backProf[i][0]) {
          const a = backProf[i - 1], b = backProf[i];
          const f = (z - a[0]) / (b[0] - a[0]);
          return a[1] + (b[1] - a[1]) * f;
        }
      }
      return backProf[backProf.length - 1][1];
    };
    // 다이아몬드형 골판 — 밑동은 좁고 가운데가 넓다가 뾰족한 꼭대기로 모인다
    const plateShape = (w, h) => () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(w * 0.52, h * 0.24);
      sh.lineTo(w * 0.42, h * 0.62);
      sh.lineTo(0, h);
      sh.lineTo(-w * 0.42, h * 0.62);
      sh.lineTo(-w * 0.52, h * 0.24);
      sh.closePath();
      return sh;
    };
    // 등 양쪽에 한 줄씩, 앞뒤로 엇갈려 꽂힌 두 줄의 골판
    for (let i = 0; i < 9; i++) {
      const f = i / 8;
      const z = 1.02 - f * 2.72;
      const bell = Math.sin(Math.PI * (0.1 + 0.8 * f));
      const h = 0.34 + bell * 0.8;
      const w = 0.34 + bell * 0.36;
      for (const side of [-1, 1]) {
        const zz = z + side * 0.15;
        const holder = new THREE.Group();
        holder.position.set(0.14 * side, backTop(zz) - 0.06, zz);
        holder.rotation.z = side * 0.17;
        plate(holder, plateShape(w, h), {
          depth: 0.06,
          opts: {
            color: i % 2 ? shade(patternColor, 0.98) : shade(col, 1.12),
            belly: i % 2 ? shade(patternColor, 1.28) : shade(col, 1.32),
            pattern: 'none', tone: 1,
          },
          transform: (mesh) => { mesh.rotation.y = -Math.PI / 2; mesh.position.x = 0.03; },
        });
        bodyG.add(holder);
      }
    }
    // 꼬리 — 골판이 작아지며 이어지고 끝에 네 개의 가시(사고믹)가 선다
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.56, -1.82);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.5], [0, -0.05, -0.98]], [0.34, 0.26, 0.17], { ry: 0.92, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.05, -0.94);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.42], [0, -0.02, -0.84]], [0.17, 0.12, 0.075], { ry: 0.95, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.02, -0.82);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, 0.02, -0.34], [0, 0.05, -0.62]], [0.075, 0.05, 0.022], { ry: 0.95, radial: 10, seg: 12 });
    // 꼬리 골판 (작은 두 쌍)
    for (const [tp, zz, w, h] of [[tail1, -0.5, 0.24, 0.36], [tail2, -0.32, 0.18, 0.26]]) {
      for (const side of [-1, 1]) {
        const holder = new THREE.Group();
        holder.position.set(0.07 * side, (tp === tail1 ? 0.2 : 0.1), zz + side * 0.06);
        holder.rotation.z = side * 0.2;
        plate(holder, plateShape(w, h), {
          depth: 0.05,
          opts: { color: shade(patternColor, 1.0), belly: shade(patternColor, 1.26), pattern: 'none', tone: 1 },
          transform: (mesh) => { mesh.rotation.y = -Math.PI / 2; mesh.position.x = 0.025; },
        });
        tp.add(holder);
      }
    }
    // 꼬리 끝 네 개의 가시 — 두 쌍이 뒤·밖으로 뻗는다
    for (const side of [-1, 1]) {
      plain(tail2, coneGeo(), hornMat, [0.12 * side, 0.04, -0.7], [0.062, 0.78, 0.062], [-1.9, 0, -side * 0.5]);
      plain(tail3, coneGeo(), hornMat, [0.065 * side, 0.03, -0.42], [0.05, 0.64, 0.05], [-1.92, 0, -side * 0.52]);
    }
    // 네 다리 — 뒷다리가 앞다리보다 길다
    const legFL = quadLeg(bodyG, 1, { x: 0.5, z: 0.62, len: 1.3, thick: 0.22, front: true });
    const legFR = quadLeg(bodyG, -1, { x: 0.5, z: 0.62, len: 1.3, thick: 0.22, front: true });
    const legBL = quadLeg(bodyG, 1, { x: 0.52, z: -1.05, len: 1.42, thick: 0.26 });
    const legBR = quadLeg(bodyG, -1, { x: 0.52, z: -1.05, len: 1.42, thick: 0.26 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 2.4 * mv;
      legFL.rotation.x = Math.sin(a) * 0.18 * mv;
      legBR.rotation.x = Math.sin(a) * 0.18 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.18 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.18 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.02 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.012 * mv;
      neckG.rotation.x = Math.sin(t * 0.7) * 0.03;
      headG.rotation.x = 0.14 + Math.sin(t * 0.9) * 0.04;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.5)) * 0.04;
      tail1.rotation.y = Math.sin(t * 1.15) * 0.07;
      tail2.rotation.y = Math.sin(t * 1.15 - 0.8) * 0.12;
      tail3.rotation.y = Math.sin(t * 1.15 - 1.5) * 0.2;
    };
  /* ══════════════════════════ 안킬로사우루스 ══════════════════════════ */
  } else if (kind === 'anky') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 바닥 가까이 낮게 깔린 넓고 둥근 몸통 — 등이 돔처럼 부풀었다
    tube(bodyG, [[0, 0.88, -1.6], [0, 1.04, -1.0], [0, 1.14, -0.35], [0, 1.14, 0.28], [0, 1.04, 0.8], [0, 0.9, 1.08]], [0.22, 0.62, 0.82, 0.8, 0.6, 0.36], { ry: 0.62, radial: 20, seg: 30 });
    // 몸 표면 높이 근사 — 등 위 골편(갑옷)과 옆가시를 돔 곡면에 맞춰 앉힌다
    const prof = [[-1.6, 0.88, 0.22], [-1.0, 1.04, 0.62], [-0.35, 1.14, 0.82], [0.28, 1.14, 0.8], [0.8, 1.04, 0.6], [1.08, 0.9, 0.36]];
    const profAt = (z) => {
      if (z <= prof[0][0]) return { y: prof[0][1], r: prof[0][2] };
      for (let i = 1; i < prof.length; i++) {
        if (z <= prof[i][0]) {
          const a = prof[i - 1], b = prof[i];
          const f = (z - a[0]) / (b[0] - a[0]);
          return { y: a[1] + (b[1] - a[1]) * f, r: a[2] + (b[2] - a[2]) * f };
        }
      }
      const l = prof[prof.length - 1];
      return { y: l[1], r: l[2] };
    };
    const armorMat = mat(shade(fin, 1.18), { roughness: 0.68, metalness: 0.05 });
    const armorDark = mat(shade(fin, 0.95), { roughness: 0.72, metalness: 0.05 });
    // 등 갑옷 — 뼈 골편을 여러 줄로 촘촘히 박아 돔을 덮는다
    const scuteRows = [0.84, 0.52, 0.18, -0.16, -0.5, -0.84, -1.18, -1.48];
    scuteRows.forEach((z, ri) => {
      const { y: yc, r } = profAt(z);
      // 등 중앙 줄 — 가장 큰 골편
      plain(bodyG, sphereLo(), armorMat, [0, yc + r * 0.62 + 0.015, z], [0.15, 0.07, 0.19]);
      // 좌우 줄 — 몸 폭에 맞춰 곡면 위에 올린다
      const xr = r > 0.58 ? [-0.58, -0.24, 0.24, 0.58] : (r > 0.4 ? [-0.3, 0.3] : []);
      for (const fx of xr) {
        const x = fx * (r / 0.8);
        const k = Math.max(0, 1 - (x / Math.max(0.2, r)) ** 2);
        const y = yc + r * 0.62 * Math.sqrt(k);
        const sc = 0.11 + 0.075 * Math.sqrt(k);
        plain(bodyG, sphereLo(), ((ri + Math.round(fx * 10)) & 1) ? armorDark : armorMat, [x, y, z], [sc * 1.12, sc * 0.66, sc * 1.32]);
      }
      // 옆구리 가시 — 몸 가장자리에서 밖으로 뻗는다
      if (r > 0.45) {
        for (const side of [-1, 1]) {
          plain(bodyG, coneGeo(), hornMat, [r * 0.96 * side, yc + 0.02, z], [0.05, 0.34, 0.05], [1.75, 0, -side * 1.75]);
        }
      }
    });
    // 어깨 위로 솟은 큰 가시 한 쌍
    for (const side of [-1, 1]) {
      plain(bodyG, coneGeo(), hornMat, [0.6 * side, 1.32, 0.35], [0.06, 0.44, 0.06], [1.6, 0, -side * 0.95]);
    }
    // 짧은 목 + 납작하고 넓은 머리
    const neckG = new THREE.Group();
    neckG.position.set(0, 0.88, 1.02);
    bodyG.add(neckG);
    tube(neckG, [[0, 0.02, -0.04], [0, -0.04, 0.18], [0, -0.1, 0.32]], [0.3, 0.27, 0.22], { ry: 0.72, radial: 14, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(0, -0.1, 0.34);
    headG.rotation.x = 0.06;
    neckG.add(headG);
    tube(headG, [[0, 0.02, -0.14], [0, 0.02, 0.08], [0, 0.0, 0.26], [0, -0.04, 0.42]], [0.22, 0.25, 0.2, 0.1], { ry: 0.66, radial: 16, seg: 16 });
    plain(headG, coneGeo(), beakMat, [0, -0.06, 0.45], [0.07, 0.17, 0.055], [1.7, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.1, 0.02);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.015, 0.16], [0, -0.02, 0.3]], [0.11, 0.08, 0.04], { ry: 0.6, radial: 10, seg: 12 });
    plain(jawG, coneGeo(), beakMat, [0, -0.015, 0.31], [0.045, 0.11, 0.035], [1.66, 0, 0]);
    for (const side of [-1, 1]) {
      ball(headG, [0.055, 0.04, 0.075], [0.16 * side, 0.085, 0.08], { tone: 0.94 });
      eye(headG, [0.175 * side, 0.085, 0.1], 0.8);
      // 뒤통수 옆으로 솟은 뿔
      ball(headG, [0.075, 0.065, 0.085], [0.21 * side, 0.01, -0.03], { tone: 0.95 });
      plain(headG, coneGeo(), hornMat, [0.25 * side, 0.0, -0.05], [0.055, 0.26, 0.055], [-0.25, 0, -side * 1.5]);
    }
    plain(headG, sphereLo(), pupilMat, [0.04, -0.02, 0.4], [0.013, 0.01, 0.013]);
    plain(headG, sphereLo(), pupilMat, [-0.04, -0.02, 0.4], [0.013, 0.01, 0.013]);
    // 꼬리 — 뻣뻣하게 뻗다가 끝이 뼈 곤봉으로 뭉친다
    const tail1 = new THREE.Group();
    tail1.position.set(0, 0.9, -1.54);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.5], [0, -0.04, -0.98]], [0.32, 0.24, 0.19], { ry: 0.72, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.04, -0.94);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.45], [0, -0.02, -0.86]], [0.19, 0.15, 0.13], { ry: 0.78, radial: 12, seg: 14 });
    // 꼬리 곤봉 — 살이 부풀고 뼈 골편이 박힌 두툼한 끝
    const clubG = new THREE.Group();
    clubG.position.set(0, -0.02, -1.06);
    tail2.add(clubG);
    ball(clubG, [0.36, 0.25, 0.4], [0, 0, 0], { tone: 1.04 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      plain(clubG, sphereLo(), hornMat, [0.2 * sx, 0.12 * sy, 0.02], [0.17, 0.12, 0.2]);
    }
    plain(clubG, sphereLo(), hornMat, [0, 0.18, -0.04], [0.2, 0.1, 0.24]);
    plain(clubG, sphereLo(), hornMat, [0, -0.15, -0.04], [0.18, 0.09, 0.22]);
    plain(clubG, sphereLo(), hornMat, [0, 0, -0.3], [0.16, 0.14, 0.14]);
    // 짧고 굵은 네 다리
    const legFL = quadLeg(bodyG, 1, { x: 0.56, z: 0.62, len: 1.0, thick: 0.26, front: true });
    const legFR = quadLeg(bodyG, -1, { x: 0.56, z: 0.62, len: 1.0, thick: 0.26, front: true });
    const legBL = quadLeg(bodyG, 1, { x: 0.58, z: -0.95, len: 1.0, thick: 0.29 });
    const legBR = quadLeg(bodyG, -1, { x: 0.58, z: -0.95, len: 1.0, thick: 0.29 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 2.7 * mv;
      legFL.rotation.x = Math.sin(a) * 0.2 * mv;
      legBR.rotation.x = Math.sin(a) * 0.2 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.2 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.2 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.018 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.016 * mv;
      neckG.rotation.x = Math.sin(t * 0.8) * 0.03;
      headG.rotation.x = 0.06 + Math.sin(t * 1.0) * 0.035;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.5)) * 0.035;
      tail1.rotation.y = Math.sin(t * 1.0) * 0.05;
      tail2.rotation.y = Math.sin(t * 1.0 - 0.7) * 0.1;
      clubG.rotation.z = Math.sin(t * 1.0 - 1.2) * 0.12;
    };
  /* ══════════════════════════ 파라사우롤로푸스 ══════════════════════════ */
  } else if (kind === 'para') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 균형 잡힌 하드로사우루스 몸통 — 엉덩이가 높고 가슴이 낮게 앞으로 기운다
    tube(bodyG, [[0, 1.52, -1.9], [0, 1.74, -1.25], [0, 1.9, -0.5], [0, 1.94, 0.2], [0, 1.84, 0.74], [0, 1.68, 1.04]], [0.2, 0.5, 0.68, 0.64, 0.48, 0.34], { ry: 0.92, radial: 20, seg: 30 });
    // 길게 솟아오른 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.72, 0.98);
    bodyG.add(neckG);
    tube(neckG, [[0, -0.04, -0.04], [0, 0.14, 0.22], [0, 0.36, 0.44], [0, 0.6, 0.58], [0, 0.84, 0.66]], [0.33, 0.27, 0.22, 0.18, 0.15], { ry: 0.94, radial: 16, seg: 18 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.88, 0.68);
    headG.rotation.x = 0.12;
    neckG.add(headG);
    // 두개골 — 앞으로 길게 뻗은 오리 부리
    tube(headG, [[0, 0.02, -0.16], [0, 0.03, 0.06], [0, 0.0, 0.26], [0, -0.05, 0.42]], [0.15, 0.175, 0.13, 0.085], { ry: 0.86, radial: 14, seg: 16 });
    // 납작한 오리 주둥이 (위·아래)
    plain(headG, sphereLo(), beakMat, [0, -0.075, 0.44], [0.125, 0.038, 0.2], [0.18, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.11, 0.06);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.01, 0.18], [0, -0.015, 0.34]], [0.1, 0.075, 0.045], { ry: 0.62, radial: 10, seg: 12 });
    plain(jawG, sphereLo(), beakMat, [0, -0.005, 0.36], [0.1, 0.03, 0.16], [0.12, 0, 0]);
    // 눈 — 머리 옆면 위쪽
    for (const side of [-1, 1]) {
      ball(headG, [0.05, 0.04, 0.075], [0.135 * side, 0.075, 0.08], { tone: 0.95 });
      eye(headG, [0.145 * side, 0.08, 0.1], 0.9);
    }
    plain(headG, sphereLo(), pupilMat, [0.042, -0.02, 0.42], [0.012, 0.01, 0.012]);
    plain(headG, sphereLo(), pupilMat, [-0.042, -0.02, 0.42], [0.012, 0.01, 0.012]);
    // 이마에서 시작해 뒤로 완만하게 굽는 관 모양 볏 — 종을 알아보는 선명한 색
    tube(headG, [[0, 0.13, 0.02], [0, 0.3, -0.28], [0, 0.44, -0.7], [0, 0.5, -1.12], [0, 0.48, -1.34]], [0.115, 0.1, 0.082, 0.06, 0.042], { color: shade(fin, 1.08), belly: shade(patternColor, 1.5), pattern: 'none', ry: 1.05, radial: 12, seg: 22 });
    // 볏 끝 부푼 관구
    ball(headG, [0.058, 0.058, 0.062], [0, 0.478, -1.36], { color: shade(patternColor, 1.55), tone: 1.05 });
    // 꼬리 — 길고 납작한 하드로사우루스 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.6, -1.84);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.56], [0, -0.06, -1.1]], [0.32, 0.25, 0.17], { ry: 1.18, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.06, -1.06);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.52], [0, -0.03, -1.0]], [0.17, 0.11, 0.06], { ry: 1.22, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.03, -0.96);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.01, -0.46], [0, 0, -0.86]], [0.06, 0.035, 0.012], { ry: 1.2, radial: 10, seg: 12 });
    // 등줄기 작은 돌기
    for (let i = 0; i < 7; i++) {
      const z = 0.55 - i * 0.34;
      plain(bodyG, coneGeo(), hornMat, [0, 1.95 + Math.sin((i / 6) * Math.PI) * 0.07, z], [0.03, 0.09, 0.03], [-0.3, 0, 0]);
    }
    // 네 다리 — 뒷다리가 앞다리보다 길고 굵다
    const legFL = quadLeg(bodyG, 1, { x: 0.44, z: 0.66, len: 1.26, thick: 0.18, front: true });
    const legFR = quadLeg(bodyG, -1, { x: 0.44, z: 0.66, len: 1.26, thick: 0.18, front: true });
    const legBL = quadLeg(bodyG, 1, { x: 0.48, z: -0.95, len: 1.66, thick: 0.25 });
    const legBR = quadLeg(bodyG, -1, { x: 0.48, z: -0.95, len: 1.66, thick: 0.25 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 2.9 * mv;
      legFL.rotation.x = Math.sin(a) * 0.22 * mv;
      legBR.rotation.x = Math.sin(a) * 0.24 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.22 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.24 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.025 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.014 * mv;
      neckG.rotation.x = Math.sin(t * 0.8) * 0.035;
      neckG.rotation.z = Math.sin(t * 0.5) * 0.02;
      headG.rotation.x = 0.12 + Math.sin(t * 1.0) * 0.04;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.6)) * 0.03;
      tail1.rotation.y = Math.sin(t * 1.3) * 0.07;
      tail2.rotation.y = Math.sin(t * 1.3 - 0.8) * 0.13;
      tail3.rotation.y = Math.sin(t * 1.3 - 1.6) * 0.21;
    };
  /* ══════════════════════════ 카르노타우루스 ══════════════════════════ */
  } else if (kind === 'carno') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 깊고 날렵한 가슴을 가진 두 발 육식 공룡 몸통
    tube(bodyG, [[0, 1.52, -1.6], [0, 1.64, -0.95], [0, 1.72, -0.3], [0, 1.7, 0.32], [0, 1.6, 0.76]], [0.16, 0.38, 0.5, 0.45, 0.32], { ry: 0.9, radial: 18, seg: 26 });
    // 짧고 굵은 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.62, 0.7);
    bodyG.add(neckG);
    tube(neckG, [[0, -0.02, -0.04], [0, 0.1, 0.14], [0, 0.2, 0.3], [0, 0.26, 0.4]], [0.3, 0.25, 0.21, 0.19], { ry: 0.92, radial: 14, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.27, 0.42);
    headG.rotation.x = -0.04;
    neckG.add(headG);
    // 깊게 내려온 두개골 — 주둥이가 짧고 뭉툭하다
    tube(headG, [[0, 0.03, -0.16], [0, 0.05, 0.06], [0, 0.02, 0.28], [0, -0.03, 0.46], [0, -0.07, 0.56]], [0.19, 0.23, 0.2, 0.14, 0.085], { ry: 0.82, radial: 16, seg: 18 });
    // 눈 위 짧은 뿔 한 쌍 — 위·뒤·밖으로
    for (const side of [-1, 1]) {
      ball(headG, [0.085, 0.06, 0.12], [0.16 * side, 0.17, 0.14], { tone: 0.95 });
      plain(headG, coneGeo(), hornMat, [0.17 * side, 0.33, 0.1], [0.05, 0.36, 0.05], [-0.55, 0, -side * 0.38]);
      eye(headG, [0.2 * side, 0.15, 0.2], 0.95);
    }
    // 아래턱 — 두툼하고 짧다
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.16, 0.04);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.02, 0.2], [0, -0.02, 0.38], [0, 0.0, 0.52]], [0.15, 0.125, 0.095, 0.06], { ry: 0.7, radial: 12, seg: 16 });
    for (let i = 0; i < 7; i++) {
      const z = 0.14 + i * 0.06;
      const x = 0.145 - i * 0.012;
      tooth(headG, [x, -0.11, z], 0.016, 0.075, 1);
      tooth(headG, [-x, -0.11, z], 0.016, 0.075, 1);
    }
    for (let i = 0; i < 6; i++) {
      const z = 0.18 + i * 0.06;
      tooth(jawG, [0.1 - i * 0.008, 0.03, z], 0.012, 0.052, -1);
      tooth(jawG, [-(0.1 - i * 0.008), 0.03, z], 0.012, 0.052, -1);
    }
    plain(headG, sphereLo(), pupilMat, [0.05, -0.05, 0.54], [0.016, 0.012, 0.016]);
    plain(headG, sphereLo(), pupilMat, [-0.05, -0.05, 0.54], [0.016, 0.012, 0.016]);
    // 등줄기를 따라 난 작은 뼈 돌기
    for (let i = 0; i < 8; i++) {
      const z = 0.55 - i * 0.24;
      plain(bodyG, coneGeo(), hornMat, [0, 1.7 + Math.sin((i / 7) * Math.PI) * 0.12, z], [0.03, 0.085, 0.03], [-0.35, 0, 0]);
    }
    // 아주 작은 앞발 — 뭉툭한 발가락
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.3 * side, 1.56, 0.62);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.3;
      tube(sh, [[0, 0, 0], [0.015 * side, -0.1, 0.08], [0.025 * side, -0.17, 0.13]], [0.07, 0.05, 0.038], { tone: 0.93, radial: 9, seg: 10 });
      claw(sh, [0.03 * side - 0.025, -0.2, 0.16], 0.014, 0.07, 1.5, -0.2);
      claw(sh, [0.03 * side + 0.025, -0.2, 0.16], 0.014, 0.07, 1.5, 0.2);
    }
    // 날랜 뒷다리
    const legL = bipedLeg(bodyG, 1, { hip: [0.3, 1.62, -0.24], thigh: 0.72, shin: 0.64, ankle: 0.3, thick: 0.2, toes: 3, tone: 0.96 });
    const legR = bipedLeg(bodyG, -1, { hip: [0.3, 1.62, -0.24], thigh: 0.72, shin: 0.64, ankle: 0.3, thick: 0.2, toes: 3, tone: 0.96 });
    // 길고 근육질인 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.56, -1.52);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.01, -0.52], [0, -0.03, -1.02]], [0.3, 0.22, 0.15], { ry: 0.94, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.03, -0.98);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.48], [0, -0.03, -0.94]], [0.15, 0.1, 0.06], { ry: 0.94, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.03, -0.9);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.02, -0.46], [0, -0.02, -0.86]], [0.06, 0.035, 0.012], { ry: 0.94, radial: 10, seg: 12 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 5.0 * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.4 * mv;
        L.knee.rotation.x = 0.2 + Math.max(0, -s2) * 0.58 * mv;
        L.ankle.rotation.x = -s2 * 0.24 * mv - 0.1;
      });
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.035 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.015 * mv;
      neckG.rotation.x = Math.sin(t * 0.9) * 0.03;
      headG.rotation.x = -0.04 + Math.sin(t * 1.2) * 0.04;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.7)) * 0.08;
      tail1.rotation.y = Math.sin(t * 1.5) * 0.06;
      tail2.rotation.y = Math.sin(t * 1.5 - 0.7) * 0.12;
      tail3.rotation.y = Math.sin(t * 1.5 - 1.4) * 0.2;
    };
  /* ══════════════════════════ 케찰코아틀루스 ══════════════════════════ */
  } else if (kind === 'quetzal') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 작고 가벼운 몸통 (하늘을 나므로 발이 땅에 닿지 않는다)
    tube(bodyG, [[0, 1.82, -0.62], [0, 1.88, -0.3], [0, 1.94, 0.02], [0, 1.96, 0.32], [0, 1.94, 0.52]], [0.06, 0.16, 0.2, 0.18, 0.14], { ry: 0.98, radial: 16, seg: 20 });
    // 아주 긴 목 — 사다리처럼 곧게 뻗어 오른다
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.96, 0.48);
    bodyG.add(neckG);
    tube(neckG, [[0, 0, 0], [0, 0.18, 0.09], [0, 0.38, 0.16], [0, 0.58, 0.22], [0, 0.76, 0.3]], [0.16, 0.14, 0.12, 0.105, 0.095], { ry: 1, radial: 12, seg: 18 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.8, 0.32);
    headG.rotation.x = 0.05;
    neckG.add(headG);
    // 두개골 — 길고 뾰족한 창 같은 부리로 이어진다
    tube(headG, [[0, 0.02, -0.16], [0, 0.03, 0.02], [0, 0.01, 0.18]], [0.085, 0.11, 0.085], { ry: 0.9, radial: 12, seg: 14 });
    // 뒤로 길게 뻗은 칼날 볏
    plain(headG, coneGeo(), mat(shade(fin, 1.2), { roughness: 0.6 }), [0, 0.14, -0.36], [0.03, 0.9, 0.22], [-Math.PI / 2 + 0.32, 0, 0]);
    // 이 없는 긴 부리 (위·아래)
    plain(headG, coneGeo(), beakMat, [0, -0.01, 0.78], [0.07, 1.12, 0.06], [Math.PI / 2 + 0.03, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.07, 0.1);
    headG.add(jawG);
    plain(jawG, coneGeo(), beakMat, [0, -0.01, 0.56], [0.058, 0.88, 0.042], [Math.PI / 2 + 0.015, 0, 0]);
    for (const side of [-1, 1]) {
      ball(headG, [0.05, 0.04, 0.07], [0.075 * side, 0.075, 0.06], { tone: 0.95 });
      eye(headG, [0.085 * side, 0.085, 0.08], 0.8);
    }
    plain(headG, sphereLo(), pupilMat, [0.022, -0.005, 0.28], [0.012, 0.009, 0.012]);
    plain(headG, sphereLo(), pupilMat, [-0.022, -0.005, 0.28], [0.012, 0.009, 0.012]);
    // 짧은 꼬리
    const tail = new THREE.Group();
    tail.position.set(0, 1.82, -0.6);
    bodyG.add(tail);
    tube(tail, [[0, 0, 0], [0, 0.01, -0.22], [0, 0.02, -0.42]], [0.075, 0.05, 0.02], { ry: 0.95, radial: 8, seg: 10 });
    // 날개 — 초대형 익룡다운 넓은 가죽 막. 어깨에서 뻗는 뼈와 손가락 뼈가 막을 펼친다
    const wings = [];
    const span = 2.95;
    // 날개 폭에 따른 앞뒤 폭 — 프테라노돈보다 넓고 둥글다
    const CH = [[0, 0.34], [0.1, 0.62], [0.28, 0.92], [0.48, 1.0], [0.66, 0.9], [0.82, 0.62], [0.93, 0.3], [1, 0.05]];
    const chord = (u) => {
      for (let i = 1; i < CH.length; i++) {
        if (u <= CH[i][0]) {
          const [u0, c0] = CH[i - 1];
          const [u1, c1] = CH[i];
          const f = (u - u0) / Math.max(1e-6, u1 - u0);
          const k = f * f * (3 - 2 * f);
          return c0 + (c1 - c0) * k;
        }
      }
      return CH[CH.length - 1][1];
    };
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(0.15 * side, 2.0, 0.12);
      bodyG.add(wing);
      const membraneGeo = () => {
        const N = 16, M = 4;
        const pos = [], uv = [], idx = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const x = span * u;
          const zLead = 0.32 - 0.14 * u * u - 0.07 * u;
          const c = chord(u);
          for (let j = 0; j <= M; j++) {
            const v = j / M;
            const z = zLead - c * v;
            const y = 0.04 * Math.sin(u * Math.PI) - 0.07 * Math.sin(v * Math.PI) * Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.8);
            pos.push(x * side, y, z);
            uv.push(u, 1 - v * 0.85);
          }
        }
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < M; j++) {
            const a = i * (M + 1) + j, b = a + M + 1;
            if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
            else idx.push(a, a + 1, b, b, a + 1, b + 1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        return geo;
      };
      membrane(wing, membraneGeo, { color: fin, belly: shade(fin, 1.2) });
      // 날개 뼈: 상완 → 전완 → 날개손가락
      const bone1 = [[0, 0, 0.24], [span * 0.26 * side, 0.02, 0.18], [span * 0.48 * side, 0.035, 0.1]];
      const bone2 = [[span * 0.48 * side, 0.035, 0.1], [span * 0.74 * side, 0.02, 0.0], [span * 0.98 * side, 0.005, -0.08]];
      for (const seg of [bone1, bone2]) {
        const mesh = new THREE.Mesh(dinoTube(seg, [0.06, 0.042, 0.028], { radial: 8, seg: 8, ry: 0.9 }), boneMat);
        mesh.castShadow = true;
        wing.add(mesh);
      }
      // 손가락 뼈 — 막을 받치는 얇은 살
      for (let f = 0; f < 3; f++) {
        const u0 = 0.28 + f * 0.2;
        const geo = dinoTube([
          [span * u0 * side, 0.012, 0.1],
          [span * (u0 + 0.21) * side, 0.008, -0.22 - f * 0.05],
          [span * (u0 + 0.34) * side, 0.002, -0.4 - f * 0.07],
        ], [0.028, 0.018, 0.008], { radial: 6, seg: 6, ry: 0.9 });
        const mesh = new THREE.Mesh(geo, boneMat);
        mesh.castShadow = true;
        wing.add(mesh);
      }
      ball(wing, [0.12, 0.11, 0.13], [0, 0, 0.14], { tone: 0.96 });
      tube(wing, [[0, 0, 0.12], [0.28 * side, 0.012, 0.06], [0.58 * side, 0.024, 0.02]], [0.125, 0.08, 0.05], { tone: 0.96, radial: 10, seg: 10 });
      wings.push({ group: wing, side });
    }
    // 뒷다리 — 가늘고 작은 발
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.15 * side, 1.8, -0.3);
      bodyG.add(hip);
      tube(hip, [[0, 0, 0], [0.02 * side, -0.2, 0.04], [0.03 * side, -0.4, 0.08]], [0.06, 0.045, 0.035], { tone: 0.94, radial: 8, seg: 10 });
      const foot = new THREE.Group();
      foot.position.set(0.03 * side, -0.4, 0.08);
      hip.add(foot);
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.5;
        claw(foot, [Math.sin(a) * 0.04, -0.01, 0.07 + Math.cos(a) * 0.03], 0.013, 0.085, 1.6, a * 0.4);
      }
    }
    update = (t, move = 1) => {
      // 느리게 크게 퍼덕이는 날갯짓
      const flap = 0.5 + 0.5 * Math.sin(t * 1.4);
      for (const w of wings) {
        w.group.rotation.z = w.side * (0.04 + flap * 0.3);
        w.group.rotation.x = Math.sin(t * 1.4 + 0.4) * 0.07;
      }
      bodyG.position.y = Math.sin(t * 1.4) * 0.06;
      bodyG.rotation.z = Math.sin(t * 0.7) * 0.05;
      neckG.rotation.x = Math.sin(t * 0.6) * 0.035;
      headG.rotation.x = 0.05 + Math.sin(t * 0.75) * 0.04;
      tail.rotation.y = Math.sin(t * 1.2) * 0.12;
    };
  /* ══════════════════════════ 콤프소그나투스 ══════════════════════════ */
  } else if (kind === 'compy') {
    theropod({
      K: 0.55, bulk: 0.82, hipY: 0.95,
      legs: { thigh: 0.38, shin: 0.44, ankle: 0.2, thick: 0.1, x: 0.2 },
      neck: { pts: [[0, 0, 0], [0, 0.08, 0.12], [0, 0.2, 0.2], [0, 0.3, 0.26]], rad: [0.14, 0.11, 0.09, 0.085] },
      head: { pts: [[0, 0.02, -0.1], [0, 0.02, 0.06], [0, 0.015, 0.2], [0, -0.005, 0.32], [0, -0.025, 0.42]], rad: [0.12, 0.13, 0.1, 0.06, 0.03], eye: [0.11, 0.06, 0.12, 1.05], jawPts: [[0, 0, 0], [0, -0.012, 0.14], [0, -0.02, 0.28], [0, -0.025, 0.38]], jawRad: [0.06, 0.05, 0.035, 0.02] },
      teeth: 'sharp', teethRows: 5, arms: { len: 0.9, claw: 0.9 }, tail: { l1: 0.8, l2: 0.8, l3: 1.1 }, speed: 8.5,
    });
  /* ══════════════════════════ 데이노니쿠스 ══════════════════════════ */
  } else if (kind === 'deino') {
    theropod({ K: 0.85, bulk: 0.96, crest: 'feather', feathers: true, sickle: true, speed: 7.0 });
  /* ══════════════════════════ 유타랩터 ══════════════════════════ */
  } else if (kind === 'utah') {
    theropod({
      K: 1.16, bulk: 1.14, crest: 'feather', feathers: true, sickle: true, speed: 6.7,
      head: { pts: [[0, 0.02, -0.11], [0, 0.02, 0.08], [0, 0.015, 0.28], [0, -0.005, 0.46], [0, -0.03, 0.6]], rad: [0.135, 0.15, 0.12, 0.08, 0.042], eye: [0.128, 0.06, 0.16, 1.0], jawPts: [[0, 0, 0], [0, -0.015, 0.2], [0, -0.025, 0.4], [0, -0.03, 0.56]], jawRad: [0.075, 0.062, 0.045, 0.026] },
      arms: { len: 1.05, claw: 1.5 },
    });
  /* ══════════════════════════ 딜로포사우루스 ══════════════════════════ */
  } else if (kind === 'dilo') {
    theropod({
      K: 1.1, bulk: 1.0, crest: 'double', crestColor: patternColor, speed: 6.6, teeth: 'sharp', teethRows: 6,
      head: { pts: [[0, 0.02, -0.1], [0, 0.02, 0.08], [0, 0.015, 0.28], [0, -0.005, 0.46], [0, -0.03, 0.6]], rad: [0.12, 0.135, 0.1, 0.065, 0.035], eye: [0.115, 0.06, 0.16, 1.0], jawPts: [[0, 0, 0], [0, -0.015, 0.2], [0, -0.025, 0.4], [0, -0.03, 0.56]], jawRad: [0.065, 0.052, 0.038, 0.02], crestLen: 0.5, crestH: 0.19 },
      arms: { len: 1.05, claw: 1.3 },
    });
  /* ══════════════════════════ 오비랍토르 ══════════════════════════ */
  } else if (kind === 'oviraptor') {
    theropod({
      K: 0.9, bulk: 0.95, crest: 'fan', crestColor: patternColor, feathers: true, speed: 6.8, teeth: 'none',
      head: { pts: [[0, 0.02, -0.1], [0, 0.03, 0.04], [0, 0.02, 0.16], [0, -0.01, 0.26]], rad: [0.12, 0.14, 0.11, 0.07], rotX: -0.02, eye: [0.12, 0.07, 0.1, 1.05], jawY: -0.06, jawPts: [[0, 0, 0], [0, -0.015, 0.1], [0, -0.02, 0.2], [0, -0.015, 0.28]], jawRad: [0.07, 0.06, 0.045, 0.03], crestLen: 0.3, crestH: 0.3 },
      beak: { len: 0.15, w: 0.06 }, arms: { len: 1.15, claw: 1.5 },
    });
  /* ══════════════════════════ 갈리미무스 ══════════════════════════ */
  } else if (kind === 'galli') {
    theropod({
      K: 1.15, bulk: 0.8, hipY: 0.98, belly: 1.05,
      legs: { thigh: 0.48, shin: 0.52, ankle: 0.24, thick: 0.105, x: 0.24 },
      neck: { pts: [[0, 0, 0], [0, 0.16, 0.12], [0, 0.36, 0.2], [0, 0.56, 0.24], [0, 0.7, 0.26]], rad: [0.15, 0.11, 0.09, 0.08, 0.075], ry: 1.1 },
      head: { pts: [[0, 0.02, -0.09], [0, 0.02, 0.04], [0, 0.01, 0.16], [0, -0.01, 0.26], [0, -0.03, 0.32]], rad: [0.1, 0.105, 0.085, 0.06, 0.035], eye: [0.095, 0.055, 0.08, 1.0], jawPts: [[0, 0, 0], [0, -0.01, 0.1], [0, -0.012, 0.2], [0, -0.01, 0.26]], jawRad: [0.05, 0.04, 0.03, 0.018] },
      beak: { len: 0.13, w: 0.05 }, teeth: 'none', arms: { len: 1.3, claw: 1.0 }, tail: { l1: 0.72, l2: 0.7, l3: 1.0 }, speed: 8.0,
    });
  /* ══════════════════════════ 알로사우루스 ══════════════════════════ */
  } else if (kind === 'allo') {
    theropod({
      K: 1.55, bulk: 1.32, crest: 'brow', speed: 5.6, spines: 6, teeth: 'sharp', teethRows: 7,
      head: { pts: [[0, 0.02, -0.12], [0, 0.03, 0.08], [0, 0.02, 0.3], [0, -0.01, 0.5], [0, -0.05, 0.66]], rad: [0.14, 0.155, 0.125, 0.085, 0.05], ry: 0.86, eye: [0.125, 0.065, 0.16, 1.0], jawY: -0.075, jawPts: [[0, 0, 0], [0, -0.02, 0.2], [0, -0.03, 0.4], [0, -0.035, 0.58]], jawRad: [0.075, 0.06, 0.045, 0.026] },
      arms: { len: 1.25, claw: 1.8, z: 0.52 }, legs: { thick: 0.14, thigh: 0.44, shin: 0.46, ankle: 0.22, x: 0.28 }, tail: { l1: 0.8, l2: 0.78, l3: 1.0 },
    });
  /* ══════════════════════════ 바리오닉스 ══════════════════════════ */
  } else if (kind === 'baryo') {
    theropod({
      K: 1.4, bulk: 1.1, speed: 6.0, teeth: 'conical', teethRows: 9,
      head: { pts: [[0, 0.02, -0.12], [0, 0.02, 0.1], [0, 0.0, 0.3], [0, -0.02, 0.5], [0, -0.03, 0.72], [0, -0.01, 0.9]], rad: [0.13, 0.14, 0.11, 0.09, 0.08, 0.065], ry: 0.78, eye: [0.12, 0.07, 0.14, 0.95], jawY: -0.065, jawPts: [[0, 0, 0], [0, -0.01, 0.22], [0, -0.015, 0.46], [0, -0.01, 0.68], [0, 0, 0.82]], jawRad: [0.075, 0.065, 0.055, 0.045, 0.03], jawRy: 0.6 },
      arms: { len: 1.1, claw: 2.8, x: 0.22 }, tail: { l1: 0.8, l2: 0.8, l3: 1.05 },
    });
  /* ══════════════════════════ 테리지노사우루스 ══════════════════════════ */
  } else if (kind === 'therizino') {
    theropod({
      K: 1.55, bulk: 1.45, hipY: 0.96, belly: 1.45, bodyRy: 1.28, crest: 'feather', feathers: true, speed: 4.2, teeth: 'none',
      neck: { pts: [[0, 0, 0], [0, 0.16, 0.12], [0, 0.36, 0.2], [0, 0.54, 0.26], [0, 0.68, 0.3], [0, 0.78, 0.32]], rad: [0.16, 0.125, 0.105, 0.095, 0.085, 0.08], ry: 1.0 },
      head: { pts: [[0, 0.02, -0.08], [0, 0.02, 0.05], [0, 0.01, 0.15], [0, -0.01, 0.24]], rad: [0.09, 0.1, 0.08, 0.05], eye: [0.09, 0.05, 0.08, 1.0], jawPts: [[0, 0, 0], [0, -0.01, 0.09], [0, -0.012, 0.17], [0, -0.01, 0.22]], jawRad: [0.05, 0.04, 0.03, 0.02] },
      beak: { len: 0.1, w: 0.045 }, arms: { len: 1.5, claw: 4.6, x: 0.26, z: 0.5, spread: 0.2 }, legs: { thick: 0.14, thigh: 0.44, shin: 0.44, ankle: 0.22, x: 0.3 }, tail: { l1: 0.7, l2: 0.62, l3: 0.8 },
    });
  /* ══════════════════════════ 아파토사우루스 ══════════════════════════ */
  } else if (kind === 'apato') {
    sauropod({
      bodyPts: [[0, 1.95, -1.9], [0, 2.1, -1.25], [0, 2.22, -0.5], [0, 2.26, 0.25], [0, 2.18, 0.75], [0, 2.04, 1.02]],
      bodyRad: [0.26, 0.66, 0.88, 0.86, 0.66, 0.48],
      neckPos: [0, 2.08, 0.96],
      neckPts: [[0, -0.1, -0.06], [0, 0.3, 0.06], [0, 0.74, 0.24], [0, 1.18, 0.4], [0, 1.56, 0.5], [0, 1.86, 0.52]],
      neckRad: [0.48, 0.42, 0.36, 0.3, 0.25, 0.21],
      headPos: [0, 1.9, 0.54], headRotX: 0.12,
      head: { pts: [[0, 0.02, -0.16], [0, 0.04, 0.02], [0, 0.03, 0.16], [0, -0.01, 0.28]], rad: [0.16, 0.19, 0.16, 0.1], eye: { bump: [0.05, 0.045, 0.06], p: [0.13, 0.085, 0.08], size: 0.9 }, pupil: [0.05, -0.02, 0.32, 0.014], nostril: true,
        jaw: { pos: [0, -0.08, 0.02], pts: [[0, 0, 0], [0, -0.02, 0.12], [0, -0.03, 0.24]], rad: [0.1, 0.085, 0.05] } },
      tail: { anchor: [0, 1.9, -1.86], l1: 1.15, l2: 1.0, l3: 0.95, d1: -0.06, d2: -0.04, d3: 0.02, r1: [0.32, 0.24, 0.16], r2: [0.16, 0.11, 0.06], r3: [0.06, 0.035, 0.012] },
      legs: { fx: 0.5, fz: 0.66, fLen: 2.18, fThick: 0.26, bx: 0.52, bz: -1.05, bLen: 2.34, bThick: 0.28 },
      speed: 1.9, amp: 0.14,
    });
  /* ══════════════════════════ 디플로도쿠스 ══════════════════════════ */
  } else if (kind === 'diplo') {
    sauropod({
      bodyPts: [[0, 1.86, -2.0], [0, 2.0, -1.35], [0, 2.1, -0.55], [0, 2.14, 0.3], [0, 2.06, 0.8], [0, 1.94, 1.02]],
      bodyRad: [0.24, 0.6, 0.8, 0.76, 0.58, 0.4],
      neckPos: [0, 1.96, 0.98],
      neckPts: [[0, -0.06, -0.06], [0, 0.08, 0.4], [0, 0.26, 0.85], [0, 0.46, 1.28], [0, 0.66, 1.66], [0, 0.82, 1.98]],
      neckRad: [0.42, 0.36, 0.3, 0.25, 0.2, 0.17],
      headPos: [0, 0.86, 2.0], headRotX: 0.06,
      head: { pts: [[0, 0.02, -0.14], [0, 0.03, 0.04], [0, 0.02, 0.2], [0, -0.01, 0.34]], rad: [0.13, 0.15, 0.115, 0.06], eye: { bump: [0.04, 0.035, 0.05], p: [0.11, 0.075, 0.07], size: 0.85 }, pupil: [0.032, -0.01, 0.38, 0.012], nostril: true,
        jaw: { pos: [0, -0.07, 0.02], pts: [[0, 0, 0], [0, -0.015, 0.14], [0, -0.02, 0.28]], rad: [0.075, 0.06, 0.03], ry: 0.6 } },
      tail: { anchor: [0, 1.8, -1.96], l1: 1.3, l2: 1.3, l3: 1.7, d1: -0.05, d2: -0.02, d3: 0.0, r1: [0.3, 0.22, 0.15], r2: [0.15, 0.1, 0.055], r3: [0.055, 0.032, 0.016, 0.006], seg3: 18 },
      legs: { fx: 0.46, fz: 0.7, fLen: 2.1, fThick: 0.23, bx: 0.5, bz: -1.08, bLen: 2.1, bThick: 0.27 },
      speed: 2.0, amp: 0.14,
    });
  /* ══════════════════════════ 아르젠티노사우루스 ══════════════════════════ */
  } else if (kind === 'argentino') {
    sauropod({
      bodyPts: [[0, 2.5, -2.1], [0, 2.7, -1.4], [0, 2.86, -0.55], [0, 2.9, 0.3], [0, 2.8, 0.86], [0, 2.64, 1.14]],
      bodyRad: [0.3, 0.76, 1.0, 0.98, 0.76, 0.54],
      neckPos: [0, 2.66, 1.08],
      neckPts: [[0, -0.1, -0.06], [0, 0.34, 0.1], [0, 0.78, 0.32], [0, 1.2, 0.52], [0, 1.54, 0.64], [0, 1.76, 0.68]],
      neckRad: [0.52, 0.45, 0.38, 0.31, 0.26, 0.22],
      headPos: [0, 1.8, 0.7], headRotX: 0.12,
      head: { pts: [[0, 0.02, -0.17], [0, 0.04, 0.02], [0, 0.03, 0.18], [0, -0.01, 0.3]], rad: [0.17, 0.2, 0.17, 0.11], eye: { bump: [0.05, 0.045, 0.06], p: [0.14, 0.09, 0.09], size: 0.9 }, pupil: [0.05, -0.02, 0.34, 0.015], nostril: true,
        jaw: { pos: [0, -0.085, 0.02], pts: [[0, 0, 0], [0, -0.02, 0.14], [0, -0.03, 0.26]], rad: [0.105, 0.09, 0.055] } },
      tail: { anchor: [0, 2.46, -2.06], l1: 1.2, l2: 1.05, l3: 0.95, d1: -0.06, d2: -0.04, d3: 0.02, r1: [0.36, 0.28, 0.19], r2: [0.19, 0.13, 0.07], r3: [0.07, 0.04, 0.012] },
      legs: { fx: 0.56, fz: 0.72, fLen: 2.85, fThick: 0.32, bx: 0.58, bz: -1.15, bLen: 2.85, bThick: 0.36 },
      speed: 1.7, amp: 0.13,
    });
  /* ══════════════════════════ 스티라코사우루스 ══════════════════════════ */
  } else if (kind === 'styraco') {
    ceratopsian({
      bodyPts: [[0, 1.2, -1.4], [0, 1.28, -0.95], [0, 1.34, -0.43], [0, 1.36, 0.06], [0, 1.34, 0.5], [0, 1.28, 0.8]],
      bodyRad: [0.18, 0.48, 0.62, 0.64, 0.52, 0.36],
      neckPos: [0, 1.3, 0.76], neckPts: [[0, 0.02, 0], [0, 0, 0.18], [0, -0.04, 0.34]], neckRad: [0.35, 0.32, 0.29],
      headPos: [0, -0.04, 0.34],
      skullPts: [[0, 0.04, -0.13], [0, 0.02, 0.1], [0, -0.03, 0.34], [0, -0.1, 0.52]], skullRad: [0.28, 0.3, 0.23, 0.12],
      beakTop: { p: [0, -0.12, 0.58], s: [0.1, 0.3, 0.075], r: [1.7, 0, 0] },
      jawPos: [0, -0.19, 0.08], jawPts: [[0, 0, 0], [0, -0.02, 0.2], [0, -0.03, 0.36]], jawRad: [0.12, 0.09, 0.05], beakBot: { p: [0, -0.02, 0.4], s: [0.062, 0.18, 0.045], r: [1.62, 0, 0] },
      eyeBoss: { s: [0.07, 0.055, 0.085], p: [0.15, 0.15, 0.18], e: [0.21, 0.16, 0.24], size: 1.05 }, pupil: [0.046, -0.07, 0.54],
      frill: { R: 0.72, pos: [0, 0.2, -0.16], rotX: -0.14, depth: 0.13, scale: [1.25, 1.1], scallop: 10, spikes: [{ from: 0.07, to: 0.93, count: 7, R: 0.72, len: 0.66, r: 0.062 }] },
      horns: [
        { p: [0, 0.05, 0.52], s: [0.08, 0.55, 0.08], r: [1.35, 0, 0] },
        { p: [0.16, 0.27, 0.3], s: [0.042, 0.26, 0.042], r: [-0.3, 0, -0.22] },
        { p: [-0.16, 0.27, 0.3], s: [0.042, 0.26, 0.042], r: [-0.3, 0, 0.22] },
      ],
      ridge: 7, ridgeY: 1.36, ridgeZ: 0.52, tailPos: [0, 1.26, -1.34],
      legs: { x: 0.48, fz: 0.52, len: 1.28, fThick: 0.22, bz: -0.88, bThick: 0.24 },
    });
  /* ══════════════════════════ 파키리노사우루스 ══════════════════════════ */
  } else if (kind === 'pachyrhino') {
    ceratopsian({
      bodyPts: [[0, 1.14, -1.32], [0, 1.22, -0.92], [0, 1.28, -0.42], [0, 1.3, 0.06], [0, 1.28, 0.48], [0, 1.22, 0.78]],
      bodyRad: [0.18, 0.46, 0.6, 0.62, 0.5, 0.34],
      neckPos: [0, 1.24, 0.74], neckPts: [[0, 0.02, 0], [0, 0, 0.18], [0, -0.04, 0.34]], neckRad: [0.34, 0.31, 0.28],
      headPos: [0, -0.04, 0.34],
      skullPts: [[0, 0.04, -0.13], [0, 0.02, 0.1], [0, -0.03, 0.34], [0, -0.1, 0.52]], skullRad: [0.28, 0.3, 0.23, 0.12],
      beakTop: { p: [0, -0.12, 0.58], s: [0.1, 0.28, 0.075], r: [1.7, 0, 0] },
      jawPos: [0, -0.19, 0.08], jawPts: [[0, 0, 0], [0, -0.02, 0.2], [0, -0.03, 0.36]], jawRad: [0.12, 0.09, 0.05], beakBot: { p: [0, -0.02, 0.4], s: [0.062, 0.17, 0.045], r: [1.62, 0, 0] },
      eyeBoss: { s: [0.07, 0.055, 0.085], p: [0.15, 0.15, 0.18], e: [0.21, 0.16, 0.24], size: 1.05 }, pupil: [0.046, -0.07, 0.54],
      frill: { R: 0.78, pos: [0, 0.2, -0.16], rotX: -0.14, depth: 0.13, scale: [1.3, 1.06], scallop: 10,
        spikes: [
          { from: 0.14, to: 0.86, count: 8, R: 0.78, len: 0.2, r: 0.045 },
          { from: 0.06, to: 0.94, count: 2, R: 0.78, len: 0.44, r: 0.06 },
        ] },
      // 뿔 대신 두개골 위의 두툼한 뼈 융기
      bosses: [
        { s: [0.21, 0.13, 0.24], p: [0, 0.15, 0.44], tone: 1.1 },
        { s: [0.15, 0.11, 0.17], p: [0.16, 0.22, 0.17], tone: 1.08 },
        { s: [0.15, 0.11, 0.17], p: [-0.16, 0.22, 0.17], tone: 1.08 },
      ],
      ridge: 7, ridgeY: 1.3, ridgeZ: 0.5, tailPos: [0, 1.2, -1.26],
      legs: { x: 0.46, fz: 0.5, len: 1.22, fThick: 0.21, bz: -0.85, bThick: 0.23 },
    });
  /* ══════════════════════════ 에드몬토사우루스 ══════════════════════════ */
  } else if (kind === 'edmonto') {
    hadrosaur({
      bodyPts: [[0, 1.52, -1.9], [0, 1.74, -1.25], [0, 1.9, -0.5], [0, 1.94, 0.2], [0, 1.84, 0.74], [0, 1.68, 1.04]],
      bodyRad: [0.2, 0.5, 0.68, 0.64, 0.48, 0.34],
      neckPos: [0, 1.72, 0.98], neckPts: [[0, -0.04, -0.04], [0, 0.14, 0.22], [0, 0.36, 0.44], [0, 0.6, 0.58], [0, 0.84, 0.66]], neckRad: [0.33, 0.27, 0.22, 0.18, 0.15],
      headPos: [0, 0.88, 0.68], headRotX: 0.12,
      skullPts: [[0, 0.02, -0.16], [0, 0.03, 0.06], [0, 0.0, 0.26], [0, -0.05, 0.42]], skullRad: [0.15, 0.175, 0.13, 0.085],
      billTop: { p: [0, -0.075, 0.44], s: [0.13, 0.04, 0.21], r: [0.18, 0, 0] },
      jawPos: [0, -0.11, 0.06], jawPts: [[0, 0, 0], [0, -0.01, 0.18], [0, -0.015, 0.34]], jawRad: [0.1, 0.075, 0.045], billBot: { p: [0, -0.005, 0.36], s: [0.1, 0.03, 0.17], r: [0.12, 0, 0] },
      eyeBoss: { s: [0.05, 0.04, 0.075], p: [0.135, 0.075, 0.08], e: [0.145, 0.08, 0.1], size: 0.9 }, pupil: [0.042, -0.02, 0.42],
      crest: 'low',
      tail: { anchor: [0, 1.6, -1.84], l1: 1.1, l2: 1.0, l3: 0.86 },
      ridgeY: 1.95,
      legs: { fx: 0.44, fz: 0.66, fLen: 1.26, fThick: 0.18, bx: 0.48, bz: -0.95, bLen: 1.66, bThick: 0.25 },
    });
  /* ══════════════════════════ 이구아노돈 ══════════════════════════ */
  } else if (kind === 'iguanodon') {
    hadrosaur({
      bodyPts: [[0, 1.55, -1.85], [0, 1.78, -1.22], [0, 1.94, -0.5], [0, 1.98, 0.2], [0, 1.88, 0.74], [0, 1.72, 1.04]],
      bodyRad: [0.22, 0.54, 0.72, 0.68, 0.5, 0.36],
      neckPos: [0, 1.76, 0.98], neckPts: [[0, -0.04, -0.04], [0, 0.12, 0.2], [0, 0.3, 0.4], [0, 0.5, 0.54], [0, 0.68, 0.62]], neckRad: [0.34, 0.28, 0.23, 0.19, 0.16],
      headPos: [0, 0.72, 0.66], headRotX: 0.1,
      skullPts: [[0, 0.02, -0.16], [0, 0.03, 0.06], [0, 0.0, 0.26], [0, -0.06, 0.4]], skullRad: [0.16, 0.185, 0.135, 0.08],
      billTop: { p: [0, -0.085, 0.43], s: [0.115, 0.042, 0.19], r: [0.2, 0, 0] },
      jawPos: [0, -0.12, 0.06], jawPts: [[0, 0, 0], [0, -0.01, 0.18], [0, -0.015, 0.34]], jawRad: [0.105, 0.08, 0.045], billBot: { p: [0, -0.005, 0.36], s: [0.09, 0.032, 0.155], r: [0.14, 0, 0] },
      eyeBoss: { s: [0.05, 0.04, 0.075], p: [0.14, 0.075, 0.08], e: [0.15, 0.08, 0.1], size: 0.9 }, pupil: [0.042, -0.025, 0.4],
      crest: 'fan', thumbs: true,
      tail: { anchor: [0, 1.64, -1.8], l1: 1.1, l2: 1.0, l3: 0.86 },
      ridgeY: 2.0,
      legs: { fx: 0.46, fz: 0.66, fLen: 1.28, fThick: 0.2, bx: 0.5, bz: -0.95, bLen: 1.7, bThick: 0.27 },
    });

  /* ══════════════════════════ 켄트로사우루스 ══════════════════════════ */
  } else if (kind === 'kentro') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, [[0, 1.02, -1.5], [0, 1.18, -1.0], [0, 1.3, -0.4], [0, 1.34, 0.25], [0, 1.24, 0.72], [0, 1.08, 1.02]], [0.16, 0.4, 0.54, 0.5, 0.38, 0.24], { ry: 0.92, radial: 18, seg: 26 });
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.04, 0.98);
    bodyG.add(neckG);
    tube(neckG, [[0, 0, -0.04], [0, -0.08, 0.2], [0, -0.2, 0.4], [0, -0.3, 0.54]], [0.23, 0.18, 0.145, 0.12], { ry: 0.92, radial: 14, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(0, -0.32, 0.58);
    headG.rotation.x = 0.14;
    neckG.add(headG);
    tube(headG, [[0, 0.02, -0.1], [0, 0.02, 0.05], [0, 0.0, 0.18], [0, -0.03, 0.31]], [0.12, 0.14, 0.11, 0.065], { ry: 0.85, radial: 12, seg: 14 });
    plain(headG, coneGeo(), beakMat, [0, -0.04, 0.34], [0.045, 0.13, 0.04], [1.72, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.065, 0.02);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.012, 0.13], [0, -0.015, 0.24]], [0.08, 0.06, 0.032], { ry: 0.62, radial: 10, seg: 10 });
    for (const side of [-1, 1]) {
      ball(headG, [0.04, 0.032, 0.06], [0.1 * side, 0.055, 0.09], { tone: 0.95 });
      eye(headG, [0.11 * side, 0.06, 0.11], 0.8);
    }
    plain(headG, sphereLo(), pupilMat, [0.032, -0.015, 0.3], [0.01, 0.008, 0.01]);
    plain(headG, sphereLo(), pupilMat, [-0.032, -0.015, 0.3], [0.01, 0.008, 0.01]);
    // 등 꼭대기 표
    const backProf = [[-1.8, 0.86], [-1.5, 1.16], [-1.0, 1.56], [-0.4, 1.82], [0.25, 1.83], [0.72, 1.6], [1.02, 1.3], [1.52, 0.72]];
    const backTop = (z) => {
      if (z <= backProf[0][0]) return backProf[0][1];
      for (let i = 1; i < backProf.length; i++) {
        if (z <= backProf[i][0]) {
          const a = backProf[i - 1], b = backProf[i];
          const f = (z - a[0]) / (b[0] - a[0]);
          return a[1] + (b[1] - a[1]) * f;
        }
      }
      return backProf[backProf.length - 1][1];
    };
    // 작고 뾰족한 골판 두 줄
    const plateShape = (w, h) => () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(w * 0.5, h * 0.3);
      sh.lineTo(w * 0.2, h * 0.72);
      sh.lineTo(0, h);
      sh.lineTo(-w * 0.2, h * 0.72);
      sh.lineTo(-w * 0.5, h * 0.3);
      sh.closePath();
      return sh;
    };
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      const z = 0.72 - f * 2.0;
      const bell = Math.sin(Math.PI * (0.12 + 0.76 * f));
      const h = 0.22 + bell * 0.42;
      const w = 0.24 + bell * 0.2;
      for (const side of [-1, 1]) {
        const zz = z + side * 0.11;
        const holder = new THREE.Group();
        holder.position.set(0.1 * side, backTop(zz) - 0.05, zz);
        holder.rotation.z = side * 0.16;
        plate(holder, plateShape(w, h), {
          depth: 0.045,
          opts: { color: i % 2 ? shade(patternColor, 0.98) : shade(col, 1.12), belly: i % 2 ? shade(patternColor, 1.28) : shade(col, 1.32), pattern: 'none', tone: 1 },
          transform: (mesh) => { mesh.rotation.y = -Math.PI / 2; mesh.position.x = 0.022; },
        });
        bodyG.add(holder);
      }
    }
    // 어깨 위로 길게 솟은 가시 한 쌍 — 켄트로사우루스의 상징
    for (const side of [-1, 1]) {
      plain(bodyG, coneGeo(), hornMat, [0.36 * side, 1.3, 0.46], [0.062, 0.88, 0.062], [-0.35, 0, -side * 0.75]);
      plain(bodyG, coneGeo(), hornMat, [0.42 * side, 1.12, 0.08], [0.05, 0.56, 0.05], [-0.3, 0, -side * 1.1]);
    }
    // 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.1, -1.44);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.44], [0, -0.04, -0.86]], [0.26, 0.19, 0.13], { ry: 0.92, radial: 12, seg: 14 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.04, -0.82);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.4], [0, -0.02, -0.78]], [0.13, 0.09, 0.05], { ry: 0.95, radial: 10, seg: 12 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.02, -0.74);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, 0.02, -0.34], [0, 0.04, -0.62]], [0.05, 0.034, 0.014], { ry: 0.95, radial: 8, seg: 12 });
    // 꼬리를 따라 길게 뻗은 가시들
    for (const side of [-1, 1]) {
      plain(tail1, coneGeo(), hornMat, [0.06 * side, 0.14, -0.5], [0.05, 0.56, 0.05], [-0.85, 0, -side * 0.22]);
      plain(tail2, coneGeo(), hornMat, [0.05 * side, 0.08, -0.34], [0.042, 0.48, 0.042], [-0.95, 0, -side * 0.22]);
      plain(tail3, coneGeo(), hornMat, [0.03 * side, 0.035, -0.3], [0.034, 0.42, 0.034], [-1.0, 0, -side * 0.2]);
    }
    plain(tail2, coneGeo(), hornMat, [0, 0.1, -0.6], [0.036, 0.4, 0.036], [-1.05, 0, 0]);
    // 네 다리
    const legFL = quadLeg(bodyG, 1, { x: 0.34, z: 0.52, len: 0.95, thick: 0.17, front: true });
    const legFR = quadLeg(bodyG, -1, { x: 0.34, z: 0.52, len: 0.95, thick: 0.17, front: true });
    const legBL = quadLeg(bodyG, 1, { x: 0.36, z: -0.82, len: 1.05, thick: 0.2 });
    const legBR = quadLeg(bodyG, -1, { x: 0.36, z: -0.82, len: 1.05, thick: 0.2 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.4 * mv;
      legFL.rotation.x = Math.sin(a) * 0.22 * mv;
      legBR.rotation.x = Math.sin(a) * 0.22 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.22 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.22 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.02 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.012 * mv;
      neckG.rotation.x = Math.sin(t * 0.8) * 0.03;
      headG.rotation.x = 0.14 + Math.sin(t * 1.0) * 0.04;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.5)) * 0.04;
      tail1.rotation.y = Math.sin(t * 1.4) * 0.07;
      tail2.rotation.y = Math.sin(t * 1.4 - 0.8) * 0.12;
      tail3.rotation.y = Math.sin(t * 1.4 - 1.5) * 0.2;
    };
  /* ══════════════════════════ 유오플로케팔루스 ══════════════════════════ */
  } else if (kind === 'euoplo') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, [[0, 0.9, -1.5], [0, 1.04, -0.95], [0, 1.14, -0.33], [0, 1.14, 0.27], [0, 1.04, 0.76], [0, 0.9, 1.02]], [0.2, 0.58, 0.78, 0.76, 0.58, 0.34], { ry: 0.64, radial: 20, seg: 30 });
    // 등 표면 높이 근사
    const prof = [[-1.5, 0.9, 0.2], [-0.95, 1.04, 0.58], [-0.33, 1.14, 0.78], [0.27, 1.14, 0.76], [0.76, 1.04, 0.58], [1.02, 0.9, 0.34]];
    const profAt = (z) => {
      if (z <= prof[0][0]) return { y: prof[0][1], r: prof[0][2] };
      for (let i = 1; i < prof.length; i++) {
        if (z <= prof[i][0]) {
          const a = prof[i - 1], b = prof[i];
          const f = (z - a[0]) / (b[0] - a[0]);
          return { y: a[1] + (b[1] - a[1]) * f, r: a[2] + (b[2] - a[2]) * f };
        }
      }
      const l = prof[prof.length - 1];
      return { y: l[1], r: l[2] };
    };
    const armorMat = mat(shade(fin, 1.2), { roughness: 0.66, metalness: 0.06 });
    const armorDark = mat(shade(fin, 0.94), { roughness: 0.72, metalness: 0.05 });
    // 매끈하게 이어지는 띠 모양 등 갑옷 — 줄마다 판이 넓게 덮는다
    const scuteRows = [0.8, 0.5, 0.2, -0.1, -0.4, -0.7, -1.0, -1.32];
    scuteRows.forEach((z, ri) => {
      const { y: yc, r } = profAt(z);
      plain(bodyG, sphereLo(), armorMat, [0, yc + r * 0.63 + 0.02, z], [0.2, 0.075, 0.2]);
      const xr = r > 0.58 ? [-0.56, -0.2, 0.2, 0.56] : (r > 0.4 ? [-0.28, 0.28] : []);
      for (const fx of xr) {
        const x = fx * (r / 0.78);
        const k = Math.max(0, 1 - (x / Math.max(0.2, r)) ** 2);
        const y = yc + r * 0.63 * Math.sqrt(k);
        const sc = 0.12 + 0.075 * Math.sqrt(k);
        plain(bodyG, sphereLo(), ((ri + Math.round(fx * 10)) & 1) ? armorDark : armorMat, [x, y, z], [sc * 1.2, sc * 0.6, sc * 1.34]);
      }
      // 뒤쪽 옆구리의 작은 뿔
      if (r > 0.5 && z < -0.3) {
        for (const side of [-1, 1]) plain(bodyG, coneGeo(), hornMat, [r * 0.95 * side, yc + 0.02, z], [0.045, 0.24, 0.045], [1.5, 0, -side * 1.55]);
      }
    });
    // 목·어깨 뒤를 덮는 띠 갑옷
    for (const side of [-1, 1]) plain(bodyG, coneGeo(), hornMat, [0.54 * side, 1.3, 0.4], [0.06, 0.36, 0.06], [1.6, 0, -side * 1.15]);
    // 짧은 목 + 납작한 머리
    const neckG = new THREE.Group();
    neckG.position.set(0, 0.88, 1.0);
    bodyG.add(neckG);
    tube(neckG, [[0, 0.02, -0.04], [0, -0.04, 0.16], [0, -0.1, 0.3]], [0.3, 0.26, 0.22], { ry: 0.72, radial: 14, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(0, -0.1, 0.32);
    headG.rotation.x = 0.06;
    neckG.add(headG);
    tube(headG, [[0, 0.02, -0.14], [0, 0.02, 0.08], [0, 0.0, 0.25], [0, -0.04, 0.4]], [0.22, 0.25, 0.2, 0.1], { ry: 0.68, radial: 16, seg: 16 });
    plain(headG, coneGeo(), beakMat, [0, -0.06, 0.43], [0.07, 0.17, 0.055], [1.7, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.095, 0.02);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.015, 0.15], [0, -0.02, 0.28]], [0.11, 0.08, 0.04], { ry: 0.6, radial: 10, seg: 12 });
    plain(jawG, coneGeo(), beakMat, [0, -0.015, 0.29], [0.045, 0.11, 0.035], [1.66, 0, 0]);
    for (const side of [-1, 1]) {
      ball(headG, [0.055, 0.04, 0.075], [0.16 * side, 0.085, 0.08], { tone: 0.94 });
      eye(headG, [0.175 * side, 0.085, 0.1], 0.8);
      // 갑옷이 눈꺼풀까지 덮은 뿔 뚜껑
      plain(headG, sphereLo(), hornMat, [0.175 * side, 0.115, 0.09], [0.08, 0.05, 0.095]);
      // 뒤통수 뿔
      plain(headG, coneGeo(), hornMat, [0.24 * side, 0.0, -0.05], [0.055, 0.24, 0.055], [-0.25, 0, -side * 1.5]);
    }
    plain(headG, sphereLo(), pupilMat, [0.04, -0.02, 0.38], [0.013, 0.01, 0.013]);
    plain(headG, sphereLo(), pupilMat, [-0.04, -0.02, 0.38], [0.013, 0.01, 0.013]);
    // 꼬리와 큰 곤봉
    const tail1 = new THREE.Group();
    tail1.position.set(0, 0.9, -1.44);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.44], [0, -0.04, -0.86]], [0.3, 0.23, 0.19], { ry: 0.74, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.04, -0.82);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.4], [0, -0.02, -0.78]], [0.19, 0.16, 0.15], { ry: 0.82, radial: 12, seg: 14 });
    const clubG = new THREE.Group();
    clubG.position.set(0, -0.02, -1.02);
    tail2.add(clubG);
    ball(clubG, [0.44, 0.3, 0.5], [0, 0, 0], { tone: 1.05 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      plain(clubG, sphereLo(), hornMat, [0.24 * sx, 0.15 * sy, 0.02], [0.2, 0.14, 0.24]);
    }
    plain(clubG, sphereLo(), hornMat, [0, 0.22, -0.04], [0.24, 0.12, 0.3]);
    plain(clubG, sphereLo(), hornMat, [0, -0.18, -0.04], [0.22, 0.1, 0.28]);
    plain(clubG, sphereLo(), hornMat, [0, 0, -0.38], [0.2, 0.17, 0.17]);
    // 짧고 굵은 네 다리
    const legFL = quadLeg(bodyG, 1, { x: 0.54, z: 0.6, len: 0.98, thick: 0.25, front: true });
    const legFR = quadLeg(bodyG, -1, { x: 0.54, z: 0.6, len: 0.98, thick: 0.25, front: true });
    const legBL = quadLeg(bodyG, 1, { x: 0.56, z: -0.92, len: 0.98, thick: 0.28 });
    const legBR = quadLeg(bodyG, -1, { x: 0.56, z: -0.92, len: 0.98, thick: 0.28 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 2.6 * mv;
      legFL.rotation.x = Math.sin(a) * 0.2 * mv;
      legBR.rotation.x = Math.sin(a) * 0.2 * mv;
      legFR.rotation.x = Math.sin(a + Math.PI) * 0.2 * mv;
      legBL.rotation.x = Math.sin(a + Math.PI) * 0.2 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.018 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.016 * mv;
      neckG.rotation.x = Math.sin(t * 0.8) * 0.03;
      headG.rotation.x = 0.06 + Math.sin(t * 1.0) * 0.035;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.5)) * 0.035;
      tail1.rotation.y = Math.sin(t * 1.0) * 0.05;
      tail2.rotation.y = Math.sin(t * 1.0 - 0.7) * 0.1;
      clubG.rotation.z = Math.sin(t * 1.0 - 1.2) * 0.12;
    };
  /* ══════════════════════════ 파키케팔로사우루스 ══════════════════════════ */
  } else if (kind === 'pachy') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, [[0, 1.26, -1.32], [0, 1.38, -0.78], [0, 1.46, -0.2], [0, 1.44, 0.3], [0, 1.34, 0.66]], [0.14, 0.3, 0.38, 0.34, 0.24], { ry: 0.98, radial: 18, seg: 26 });
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.36, 0.62);
    bodyG.add(neckG);
    tube(neckG, [[0, -0.02, -0.04], [0, 0.06, 0.1], [0, 0.12, 0.22]], [0.2, 0.175, 0.16], { ry: 1.02, radial: 14, seg: 14 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.14, 0.25);
    headG.rotation.x = -0.06;
    neckG.add(headG);
    // 짧은 주둥이와 뿔질 부리
    tube(headG, [[0, -0.01, -0.1], [0, 0.0, 0.04], [0, -0.03, 0.19], [0, -0.07, 0.3]], [0.13, 0.16, 0.11, 0.06], { ry: 0.86, radial: 14, seg: 16 });
    plain(headG, coneGeo(), beakMat, [0, -0.08, 0.34], [0.05, 0.15, 0.042], [1.72, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.13, 0.02);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.01, 0.14], [0, -0.01, 0.26]], [0.085, 0.065, 0.035], { ry: 0.62, radial: 10, seg: 12 });
    plain(jawG, coneGeo(), beakMat, [0, -0.01, 0.28], [0.035, 0.1, 0.03], [1.66, 0, 0]);
    // 두꺼운 돔형 두개골 — 머리 꼭대기가 돌처럼 부풀었다
    ball(headG, [0.205, 0.185, 0.215], [0, 0.2, -0.02], { color: shade(col, 1.06), belly: shade(col, 1.3), pattern: 'none', tone: 1.08 });
    // 돔 둘레의 뼈 돌기 — 뒤쪽 반원을 따라 박힌다
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.02 + 0.96 * (i / 10));
      plain(headG, coneGeo(), hornMat, [Math.cos(a) * 0.2, 0.2 + Math.sin(a) * 0.182, -0.05], [0.038, 0.1, 0.038], [0, 0, a - Math.PI / 2]);
      if (i % 2 === 0) plain(headG, sphereLo(), hornMat, [Math.cos(a) * 0.19, 0.2 + Math.sin(a) * 0.15, 0.06], [0.035, 0.035, 0.05]);
    }
    // 코등의 작은 뿔 돌기
    for (let i = 0; i < 3; i++) plain(headG, coneGeo(), hornMat, [(i - 1) * 0.07, 0.13 - (i % 2) * 0.02, 0.14 + i * 0.05], [0.028, 0.07, 0.028], [-0.2, 0, 0]);
    for (const side of [-1, 1]) {
      ball(headG, [0.05, 0.04, 0.07], [0.13 * side, 0.07, 0.08], { tone: 0.95 });
      eye(headG, [0.145 * side, 0.075, 0.1], 0.9);
      // 볼의 뿔
      plain(headG, coneGeo(), hornMat, [0.15 * side, 0.0, 0.04], [0.035, 0.14, 0.035], [0.5, 0, -side * 1.35]);
    }
    plain(headG, sphereLo(), pupilMat, [0.04, -0.04, 0.32], [0.012, 0.01, 0.012]);
    plain(headG, sphereLo(), pupilMat, [-0.04, -0.04, 0.32], [0.012, 0.01, 0.012]);
    // 등줄기 작은 돌기
    for (let i = 0; i < 7; i++) {
      const z = 0.5 - i * 0.26;
      plain(bodyG, coneGeo(), hornMat, [0, 1.46 + Math.sin((i / 6) * Math.PI) * 0.1, z], [0.03, 0.09, 0.03], [-0.25, 0, 0]);
    }
    // 작은 앞발
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.27 * side, 1.34, 0.52);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.28;
      tube(sh, [[0, 0, 0], [0.015 * side, -0.11, 0.09], [0.025 * side, -0.19, 0.15]], [0.06, 0.044, 0.032], { tone: 0.93, radial: 9, seg: 10 });
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.42;
        claw(sh, [0.03 * side + Math.sin(a) * 0.03, -0.21, 0.18], 0.013, 0.07, 1.45, a * 0.5);
      }
    }
    // 뒷다리
    const legL = bipedLeg(bodyG, 1, { hip: [0.26, 1.36, -0.18], thigh: 0.58, shin: 0.56, ankle: 0.26, thick: 0.17, toes: 3, tone: 0.96 });
    const legR = bipedLeg(bodyG, -1, { hip: [0.26, 1.36, -0.18], thigh: 0.58, shin: 0.56, ankle: 0.26, thick: 0.17, toes: 3, tone: 0.96 });
    // 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 1.3, -1.26);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.01, -0.44], [0, -0.03, -0.86]], [0.24, 0.17, 0.11], { ry: 1.05, radial: 12, seg: 14 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.03, -0.82);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.4], [0, -0.02, -0.76]], [0.11, 0.07, 0.035], { ry: 1.05, radial: 10, seg: 12 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.02, -0.72);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.01, -0.4], [0, -0.01, -0.72]], [0.035, 0.022, 0.008], { ry: 1.05, radial: 8, seg: 12 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 5.0 * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.42 * mv;
        L.knee.rotation.x = 0.18 + Math.max(0, -s2) * 0.6 * mv;
        L.ankle.rotation.x = -s2 * 0.26 * mv - 0.1;
      });
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.035 * mv;
      bodyG.rotation.x = Math.sin(a * 2) * 0.015 * mv;
      neckG.rotation.x = Math.sin(t * 0.9) * 0.035;
      headG.rotation.x = -0.06 + Math.sin(t * 1.3) * 0.06;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 0.6)) * 0.04;
      tail1.rotation.y = Math.sin(t * 1.6) * 0.07;
      tail2.rotation.y = Math.sin(t * 1.6 - 0.8) * 0.13;
      tail3.rotation.y = Math.sin(t * 1.6 - 1.6) * 0.2;
    };
  /* ══════════════════════════ 디모르포돈 ══════════════════════════ */
  } else if (kind === 'dimorpho') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    tube(bodyG, [[0, 1.56, -0.42], [0, 1.6, -0.2], [0, 1.64, 0.0], [0, 1.66, 0.24], [0, 1.64, 0.4]], [0.04, 0.11, 0.14, 0.13, 0.09], { ry: 0.98, radial: 14, seg: 18 });
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.66, 0.38);
    bodyG.add(neckG);
    tube(neckG, [[0, 0, 0], [0, 0.06, 0.08], [0, 0.12, 0.14]], [0.09, 0.08, 0.075], { ry: 1, radial: 12, seg: 12 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.14, 0.16);
    headG.rotation.x = -0.04;
    neckG.add(headG);
    // 큼직하고 깊은 두개골 — 디모르포돈 특유의 큰 머리
    tube(headG, [[0, 0.03, -0.12], [0, 0.04, 0.02], [0, 0.02, 0.16]], [0.11, 0.15, 0.1], { ry: 0.95, radial: 12, seg: 14 });
    // 뒤로 솟은 볏
    plain(headG, coneGeo(), mat(shade(fin, 1.15), { roughness: 0.6 }), [0, 0.14, -0.16], [0.03, 0.34, 0.09], [-Math.PI / 2 + 0.55, 0, 0]);
    // 앞으로 길게 뻗은 주둥이와 앞쪽의 큰 이빨
    plain(headG, coneGeo(), beakMat, [0, -0.01, 0.3], [0.06, 0.36, 0.05], [Math.PI / 2 + 0.05, 0, 0]);
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.055, 0.06);
    headG.add(jawG);
    plain(jawG, coneGeo(), beakMat, [0, -0.01, 0.2], [0.05, 0.3, 0.04], [Math.PI / 2 + 0.02, 0, 0]);
    for (let i = 0; i < 5; i++) {
      const z = 0.12 + i * 0.06, x = 0.055 - i * 0.008;
      tooth(headG, [x, -0.055, z], 0.011, 0.055, 1);
      tooth(headG, [-x, -0.055, z], 0.011, 0.055, 1);
      if (i < 4) {
        tooth(jawG, [x * 0.8, 0.03, z + 0.03], 0.009, 0.042, -1);
        tooth(jawG, [-x * 0.8, 0.03, z + 0.03], 0.009, 0.042, -1);
      }
    }
    for (const side of [-1, 1]) {
      ball(headG, [0.055, 0.04, 0.07], [0.075 * side, 0.09, 0.04], { tone: 0.95 });
      eye(headG, [0.085 * side, 0.09, 0.06], 0.85);
    }
    // 긴 뻣뻣한 꼬리 — 끝에 마름모꼴 꼬리깃이 달린다
    const tail = new THREE.Group();
    tail.position.set(0, 1.56, -0.4);
    bodyG.add(tail);
    tube(tail, [[0, 0, 0], [0, 0.01, -0.34], [0, 0.02, -0.7], [0, 0.02, -1.05]], [0.06, 0.042, 0.03, 0.016], { ry: 0.95, radial: 8, seg: 18 });
    const tailVane = new THREE.Group();
    tailVane.position.set(0, 0.02, -1.0);
    tail.add(tailVane);
    const vaneGeo = new THREE.PlaneGeometry(1, 1);
    paintSkin(vaneGeo, { color: fin, belly: shade(fin, 1.2), pattern: 'none' });
    const vane = new THREE.Mesh(vaneGeo, membraneMat);
    vane.position.set(0, 0, -0.15);
    vane.scale.set(0.24, 0.32, 1);
    vane.rotation.y = Math.PI / 2;
    vane.castShadow = false;
    tailVane.add(vane);
    // 날개 — 작은 익룡의 가죽 막 날개
    const wings = [];
    const span = 0.98;
    const CH = [[0, 0.16], [0.14, 0.3], [0.34, 0.44], [0.54, 0.46], [0.72, 0.36], [0.86, 0.22], [1, 0.04]];
    const chord = (u) => {
      for (let i = 1; i < CH.length; i++) {
        if (u <= CH[i][0]) {
          const [u0, c0] = CH[i - 1];
          const [u1, c1] = CH[i];
          const f = (u - u0) / Math.max(1e-6, u1 - u0);
          const k = f * f * (3 - 2 * f);
          return c0 + (c1 - c0) * k;
        }
      }
      return CH[CH.length - 1][1];
    };
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(0.1 * side, 1.68, 0.06);
      bodyG.add(wing);
      const membraneGeo = () => {
        const N = 12, M = 4;
        const pos = [], uv = [], idx = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const x = span * u;
          const zLead = 0.14 - 0.06 * u * u - 0.03 * u;
          const c = chord(u);
          for (let j = 0; j <= M; j++) {
            const v = j / M;
            const z = zLead - c * v;
            const y = 0.02 * Math.sin(u * Math.PI) - 0.03 * Math.sin(v * Math.PI) * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.8);
            pos.push(x * side, y, z);
            uv.push(u, 1 - v * 0.85);
          }
        }
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < M; j++) {
            const a = i * (M + 1) + j, b = a + M + 1;
            if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
            else idx.push(a, a + 1, b, b, a + 1, b + 1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        return geo;
      };
      membrane(wing, membraneGeo, { color: fin, belly: shade(fin, 1.18) });
      for (const seg of [
        [[0, 0, 0.1], [span * 0.26 * side, 0.01, 0.08], [span * 0.48 * side, 0.015, 0.05]],
        [[span * 0.48 * side, 0.015, 0.05], [span * 0.74 * side, 0.01, 0.0], [span * 0.98 * side, 0.004, -0.03]],
      ]) {
        const mesh = new THREE.Mesh(dinoTube(seg, [0.022, 0.016, 0.011], { radial: 6, seg: 6, ry: 0.9 }), boneMat);
        mesh.castShadow = true;
        wing.add(mesh);
      }
      for (let f = 0; f < 2; f++) {
        const u0 = 0.32 + f * 0.28;
        const geo = dinoTube([
          [span * u0 * side, 0.006, 0.04],
          [span * (u0 + 0.22) * side, 0.003, -0.1 - f * 0.03],
          [span * (u0 + 0.36) * side, 0.001, -0.18 - f * 0.04],
        ], [0.011, 0.007, 0.003], { radial: 5, seg: 5, ry: 0.9 });
        const mesh = new THREE.Mesh(geo, boneMat);
        mesh.castShadow = true;
        wing.add(mesh);
      }
      ball(wing, [0.055, 0.05, 0.06], [0, 0, 0.06], { tone: 0.96 });
      tube(wing, [[0, 0, 0.05], [0.12 * side, 0.006, 0.03], [0.26 * side, 0.012, 0.0]], [0.06, 0.038, 0.024], { tone: 0.96, radial: 8, seg: 8 });
      wings.push({ group: wing, side });
    }
    // 가느다란 뒷다리
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.1 * side, 1.54, -0.22);
      bodyG.add(hip);
      tube(hip, [[0, 0, 0], [0.015 * side, -0.12, 0.03], [0.02 * side, -0.24, 0.06]], [0.036, 0.026, 0.02], { tone: 0.94, radial: 8, seg: 8 });
      const foot = new THREE.Group();
      foot.position.set(0.02 * side, -0.24, 0.06);
      hip.add(foot);
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.5;
        claw(foot, [Math.sin(a) * 0.025, -0.005, 0.04 + Math.cos(a) * 0.02], 0.008, 0.05, 1.6, a * 0.4);
      }
    }
    update = (t, move = 1) => {
      const flap = 0.5 + 0.5 * Math.sin(t * 3.4);
      for (const w of wings) {
        w.group.rotation.z = w.side * (0.04 + flap * 0.42);
        w.group.rotation.x = Math.sin(t * 3.4 + 0.4) * 0.08;
      }
      bodyG.position.y = Math.sin(t * 3.4) * 0.035;
      bodyG.rotation.z = Math.sin(t * 1.7) * 0.05;
      headG.rotation.x = -0.04 + Math.sin(t * 1.5) * 0.05;
      jawG.rotation.x = 0.03 + Math.max(0, Math.sin(t * 1.2)) * 0.06;
      tail.rotation.y = Math.sin(t * 2.0) * 0.14;
      tail.rotation.x = Math.sin(t * 1.4) * 0.05;
    };
  /* ══════════════════════════ 디-렉스 (Distortus rex) ══════════════════════════ */
  } else if (kind === 'd_rex') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 뒤틀려 부풀어 오른 거대한 상체 — 어깨와 등이 혹처럼 솟았다
    tube(bodyG, [[0, 2.28, -1.7], [0, 2.5, -1.1], [0, 2.64, -0.4], [0, 2.62, 0.35], [0, 2.5, 0.9], [0, 2.36, 1.2]], [0.3, 0.68, 0.88, 0.86, 0.7, 0.52], { ry: 1.06, radial: 20, seg: 28 });
    // 등·어깨의 비정상적인 혹
    ball(bodyG, [0.52, 0.42, 0.5], [0.1, 3.12, 0.5], { tone: 0.94 });
    ball(bodyG, [0.42, 0.36, 0.44], [-0.18, 3.02, -0.15], { tone: 0.9 });
    ball(bodyG, [0.34, 0.3, 0.36], [0.24, 2.86, -0.85], { tone: 0.92 });
    // 굵은 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 2.36, 1.08);
    bodyG.add(neckG);
    ball(neckG, [0.54, 0.5, 0.54], [0, -0.02, -0.02], { tone: 0.96 });
    tube(neckG, [[0, -0.08, -0.04], [0, 0.12, 0.2], [0, 0.26, 0.36], [0, 0.36, 0.46]], [0.5, 0.44, 0.4, 0.36], { ry: 1.04, radial: 16, seg: 16 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.42, 0.48);
    headG.rotation.x = -0.1;
    neckG.add(headG);
    // 주둥이 — 길고 무거운 턱
    tube(headG, [[0, 0.02, -0.14], [0, 0.04, 0.14], [0, 0.0, 0.42], [0, -0.06, 0.66], [0, -0.12, 0.82]], [0.3, 0.34, 0.29, 0.23, 0.15], { ry: 0.95, radial: 16, seg: 20 });
    // 둥글게 부풀어 오른 기형 두개골 — 좌우 비대칭 혹이 두개골을 덮는다
    ball(headG, [0.44, 0.42, 0.5], [0, 0.26, -0.06], { tone: 1.03 });
    ball(headG, [0.24, 0.2, 0.28], [0.26, 0.34, 0.14], { tone: 1.06 });
    ball(headG, [0.2, 0.17, 0.24], [-0.28, 0.28, -0.02], { tone: 0.95 });
    ball(headG, [0.16, 0.13, 0.18], [0.06, 0.52, -0.22], { tone: 1.0 });
    ball(headG, [0.13, 0.11, 0.16], [-0.1, 0.44, 0.18], { tone: 1.05 });
    for (const side of [-1, 1]) {
      ball(headG, [0.1, 0.085, 0.16], [0.27 * side, 0.1, 0.25], { tone: 0.93 });
      eye(headG, [0.31 * side, 0.1, 0.3], 1.0);
    }
    // 아래턱
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.24, 0.08);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.03, 0.28], [0, -0.02, 0.58], [0, 0.02, 0.84]], [0.22, 0.19, 0.15, 0.1], { ry: 0.72, radial: 12, seg: 18 });
    for (let i = 0; i < 10; i++) {
      const z = 0.16 + i * 0.072;
      const x = 0.22 - i * 0.014;
      tooth(headG, [x, -0.2, z], 0.022, 0.11, 1);
      tooth(headG, [-x, -0.2, z], 0.022, 0.11, 1);
    }
    for (let i = 0; i < 9; i++) {
      const z = 0.24 + i * 0.072;
      const x = 0.165 - i * 0.011;
      tooth(jawG, [x, 0.04, z], 0.018, 0.08, -1);
      tooth(jawG, [-x, 0.04, z], 0.018, 0.08, -1);
    }
    plain(headG, sphereLo(), pupilMat, [0.055, -0.09, 0.78], [0.02, 0.014, 0.02]);
    plain(headG, sphereLo(), pupilMat, [-0.055, -0.09, 0.78], [0.02, 0.014, 0.02]);
    // 거대하고 묵직한 앞발 — 두 갈래로 굽은 커다란 발톱
    const arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.6 * side, 2.42, 0.88);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.34;
      ball(sh, [0.26, 0.24, 0.26], [0, 0, 0], { tone: 0.95 });
      tube(sh, [[0, 0, 0], [0.05 * side, -0.24, 0.16], [0.08 * side, -0.46, 0.3], [0.08 * side, -0.66, 0.4]], [0.19, 0.14, 0.11, 0.085], { tone: 0.94, radial: 12, seg: 14 });
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.46;
        claw(sh, [0.08 * side + Math.sin(a) * 0.1, -0.76, 0.44 + Math.cos(a) * 0.05], 0.032, 0.26, 1.35, a * 0.6);
      }
      arms.push({ g: sh, side });
    }
    // 굵은 뒷다리
    const legL = bipedLeg(bodyG, 1, { hip: [0.44, 2.5, -0.4], thigh: 1.05, shin: 0.9, ankle: 0.44, thick: 0.32, toes: 3, tone: 0.95 });
    const legR = bipedLeg(bodyG, -1, { hip: [0.44, 2.5, -0.4], thigh: 1.05, shin: 0.9, ankle: 0.44, thick: 0.32, toes: 3, tone: 0.95 });
    // 길고 무거운 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 2.4, -1.6);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.56], [0, -0.05, -1.1]], [0.52, 0.4, 0.28], { ry: 1.0, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.05, -1.06);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.56], [0, -0.04, -1.06]], [0.28, 0.18, 0.09], { ry: 1.0, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.04, -1.02);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.02, -0.5], [0, -0.02, -0.9]], [0.09, 0.05, 0.015], { ry: 1.0, radial: 10, seg: 12 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.4 * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.32 * mv;
        L.knee.rotation.x = 0.2 + Math.max(0, -s2) * 0.5 * mv;
        L.ankle.rotation.x = -s2 * 0.2 * mv - 0.12;
      });
      for (const A of arms) {
        A.g.rotation.x = Math.sin(a + (A.side > 0 ? 0 : Math.PI)) * 0.12 * mv + Math.sin(t * 1.1 + A.side) * 0.05;
      }
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.05 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.022 * mv;
      neckG.rotation.x = Math.sin(t * 0.7) * 0.04;
      headG.rotation.x = -0.1 + Math.sin(t * 0.95) * 0.05;
      jawG.rotation.x = 0.05 + Math.max(0, Math.sin(t * 0.5)) * 0.1;
      tail1.rotation.y = Math.sin(t * 1.1) * 0.05;
      tail2.rotation.y = Math.sin(t * 1.1 - 0.7) * 0.1;
      tail3.rotation.y = Math.sin(t * 1.1 - 1.4) * 0.16;
    };
  /* ══════════════════════════ 인도미누스 렉스 ══════════════════════════ */
  } else if (kind === 'indominus') {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 창백한 백색·은회색의 거대한 몸통
    tube(bodyG, [[0, 2.2, -1.75], [0, 2.38, -1.1], [0, 2.5, -0.4], [0, 2.48, 0.32], [0, 2.34, 0.86], [0, 2.2, 1.14]], [0.26, 0.6, 0.78, 0.74, 0.56, 0.42], { ry: 0.96, radial: 20, seg: 28 });
    // 목·등·꼬리를 따라 솟은 하얀 깃털/가시 돌기
    const quillMat = mat(shade(fin, 1.28), { roughness: 0.72 });
    const quillDark = mat(shade(fin, 0.95), { roughness: 0.7 });
    const neckG = new THREE.Group();
    neckG.position.set(0, 2.24, 1.06);
    bodyG.add(neckG);
    ball(neckG, [0.48, 0.44, 0.48], [0, -0.02, -0.02], { tone: 1.0 });
    tube(neckG, [[0, -0.1, -0.04], [0, 0.12, 0.2], [0, 0.28, 0.44], [0, 0.4, 0.62]], [0.44, 0.36, 0.31, 0.27], { ry: 1.0, radial: 16, seg: 16 });
    // 목 위 표면을 따라 난 깃털 돌기 — 목 중심선 바깥(위쪽)에 세워야 보인다
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      const ny = 0.34 + f * 0.42, nz = 0.12 + f * 0.42;
      plain(neckG, coneGeo(), i % 2 ? quillMat : quillDark, [0, ny, nz], [0.07, 0.3 + i * 0.035, 0.07], [-0.7 - i * 0.06, 0, 0.08]);
      plain(neckG, coneGeo(), i % 2 ? quillDark : quillMat, [0.26, ny - 0.14, nz], [0.045, 0.2 + i * 0.025, 0.045], [-0.7 - i * 0.06, 0, -0.5]);
      plain(neckG, coneGeo(), i % 2 ? quillMat : quillDark, [-0.26, ny - 0.14, nz], [0.045, 0.2 + i * 0.025, 0.045], [-0.7 - i * 0.06, 0, 0.5]);
    }
    // 등을 따라 난 깃털 돌기 — 몸통 윗면 높이에 맞춰 세운다
    for (let i = 0; i < 7; i++) {
      const f = i / 6;
      const topY = 3.08 + Math.sin(f * Math.PI) * 0.22;
      plain(bodyG, coneGeo(), i % 2 ? quillMat : quillDark, [0, topY, 0.78 - f * 1.72], [0.07, 0.36 + Math.sin(f * Math.PI) * 0.14, 0.07], [-0.95, 0, 0]);
      if (i < 6) {
        plain(bodyG, coneGeo(), quillDark, [0.3, topY - 0.18, 0.74 - f * 1.72], [0.048, 0.24, 0.048], [-1.0, 0, -0.42]);
        plain(bodyG, coneGeo(), quillMat, [-0.3, topY - 0.18, 0.74 - f * 1.72], [0.048, 0.24, 0.048], [-1.0, 0, 0.42]);
      }
    }
    const headG = new THREE.Group();
    headG.position.set(0, 0.46, 0.66);
    headG.rotation.x = -0.1;
    neckG.add(headG);
    // 길고 날카로운 두개골
    tube(headG, [[0, 0.02, -0.2], [0, 0.05, 0.08], [0, 0.03, 0.4], [0, -0.03, 0.7], [0, -0.09, 0.94]], [0.22, 0.3, 0.27, 0.2, 0.13], { ry: 0.84, radial: 16, seg: 22 });
    // 눈 위 뼈 융기 + 붉은 눈
    const redEyeMat = new THREE.MeshStandardMaterial({ color: 0xd82020, emissive: 0x8a0a0a, emissiveIntensity: 0.95, roughness: 0.28 });
    for (const side of [-1, 1]) {
      ball(headG, [0.09, 0.075, 0.18], [0.2 * side, 0.14, 0.22], { tone: 0.9 });
      ball(headG, [0.065, 0.05, 0.13], [0.16 * side, 0.115, 0.56], { tone: 0.95 });
      // 붉은 홍채 + 세로 동공
      plain(headG, sphereLo(), redEyeMat, [0.245 * side, 0.13, 0.27], [0.042, 0.042, 0.032]);
      plain(headG, sphereLo(), pupilMat, [0.255 * side, 0.13, 0.298], [0.012, 0.036, 0.014]);
    }
    // 톱니처럼 삐죽 드러난 이빨
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.19, 0.04);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.03, 0.3], [0, -0.02, 0.62], [0, 0.01, 0.9]], [0.17, 0.15, 0.115, 0.08], { ry: 0.7, radial: 12, seg: 18 });
    for (let i = 0; i < 11; i++) {
      const z = 0.14 + i * 0.074;
      const x = 0.19 - i * 0.011;
      const tl = i % 3 === 0 ? 0.115 : 0.075;
      tooth(headG, [x, -0.155, z], 0.019, tl, 1);
      tooth(headG, [-x, -0.155, z], 0.019, tl, 1);
    }
    for (let i = 0; i < 10; i++) {
      const z = 0.22 + i * 0.072;
      const x = 0.135 - i * 0.008;
      tooth(jawG, [x, 0.035, z], 0.015, i % 3 === 1 ? 0.085 : 0.055, -1);
      tooth(jawG, [-x, 0.035, z], 0.015, i % 3 === 1 ? 0.085 : 0.055, -1);
    }
    plain(headG, sphereLo(), pupilMat, [0.05, -0.065, 0.86], [0.017, 0.013, 0.017]);
    plain(headG, sphereLo(), pupilMat, [-0.05, -0.065, 0.86], [0.017, 0.013, 0.017]);
    // 기다랗고 날카로운 네 발가락 앞발톱
    const arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.42 * side, 2.16, 0.86);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.26;
      tube(sh, [[0, 0, 0], [0.03 * side, -0.2, 0.14], [0.05 * side, -0.38, 0.3]], [0.11, 0.08, 0.06], { tone: 0.94, radial: 10, seg: 12 });
      for (let i = 0; i < 4; i++) {
        const a = (i - 1.5) * 0.36;
        claw(sh, [0.05 * side + Math.sin(a) * 0.06, -0.44, 0.36 + Math.cos(a) * 0.04], 0.017, 0.2, 1.4, a * 0.55);
      }
      arms.push({ g: sh, side });
    }
    // 굵은 뒷다리
    const legL = bipedLeg(bodyG, 1, { hip: [0.4, 2.34, -0.38], thigh: 0.98, shin: 0.86, ankle: 0.4, thick: 0.27, toes: 3, tone: 0.97 });
    const legR = bipedLeg(bodyG, -1, { hip: [0.4, 2.34, -0.38], thigh: 0.98, shin: 0.86, ankle: 0.4, thick: 0.27, toes: 3, tone: 0.97 });
    // 긴 꼬리 — 꼬리 위로도 깃털이 솟는다
    const tail1 = new THREE.Group();
    tail1.position.set(0, 2.3, -1.66);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.56], [0, -0.05, -1.1]], [0.46, 0.35, 0.25], { ry: 1.0, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.05, -1.06);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.56], [0, -0.04, -1.06]], [0.25, 0.17, 0.09], { ry: 1.0, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.04, -1.02);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.02, -0.5], [0, -0.02, -0.92]], [0.09, 0.05, 0.015], { ry: 1.0, radial: 10, seg: 12 });
    for (let i = 0; i < 6; i++) {
      plain(tail1, coneGeo(), i % 2 ? quillMat : quillDark, [0, 0.5 - i * 0.045, -0.12 - i * 0.16], [0.055, 0.28 - i * 0.025, 0.055], [-1.0, 0, 0]);
    }
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.8 * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.34 * mv;
        L.knee.rotation.x = 0.2 + Math.max(0, -s2) * 0.52 * mv;
        L.ankle.rotation.x = -s2 * 0.21 * mv - 0.12;
      });
      for (const A of arms) A.g.rotation.x = Math.sin(a + (A.side > 0 ? Math.PI : 0)) * 0.14 * mv;
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.04 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.018 * mv;
      neckG.rotation.x = Math.sin(t * 0.8) * 0.03;
      headG.rotation.x = -0.1 + Math.sin(t * 1.05) * 0.04;
      jawG.rotation.x = 0.04 + Math.max(0, Math.sin(t * 0.55)) * 0.09;
      tail1.rotation.y = Math.sin(t * 1.2) * 0.05;
      tail2.rotation.y = Math.sin(t * 1.2 - 0.7) * 0.1;
      tail3.rotation.y = Math.sin(t * 1.2 - 1.4) * 0.16;
    };

  /* ══════════════════════════ 기가노토사우루스 ══════════════════════════ */
  } else {
    const bodyG = new THREE.Group();
    g.add(bodyG);
    // 티라노보다 길고 낮게 뻗은 초대형 수각류 몸통
    tube(bodyG, [[0, 2.08, -1.78], [0, 2.24, -1.12], [0, 2.34, -0.4], [0, 2.32, 0.32], [0, 2.2, 0.84], [0, 2.08, 1.12]], [0.24, 0.56, 0.72, 0.68, 0.52, 0.38], { ry: 0.94, radial: 20, seg: 28 });
    // 굵은 목
    const neckG = new THREE.Group();
    neckG.position.set(0, 2.12, 1.04);
    bodyG.add(neckG);
    ball(neckG, [0.44, 0.4, 0.44], [0, -0.02, -0.02], { tone: 0.98 });
    tube(neckG, [[0, -0.08, -0.04], [0, 0.1, 0.2], [0, 0.24, 0.42], [0, 0.34, 0.6]], [0.4, 0.33, 0.29, 0.26], { ry: 1.02, radial: 16, seg: 16 });
    const headG = new THREE.Group();
    headG.position.set(0, 0.4, 0.64);
    headG.rotation.x = -0.08;
    neckG.add(headG);
    // 길고 좁은 두개골 — 티라노보다 주둥이가 길고 눈두덩이 거칠다
    tube(headG, [[0, 0.02, -0.18], [0, 0.04, 0.08], [0, 0.02, 0.38], [0, -0.03, 0.66], [0, -0.08, 0.9]], [0.2, 0.28, 0.25, 0.19, 0.12], { ry: 0.82, radial: 16, seg: 22 });
    // 눈두덩·코등 뼈 융기
    for (const side of [-1, 1]) {
      ball(headG, [0.085, 0.07, 0.17], [0.2 * side, 0.13, 0.2], { tone: 0.94 });
      ball(headG, [0.06, 0.045, 0.12], [0.16 * side, 0.11, 0.52], { tone: 0.96 });
      eye(headG, [0.235 * side, 0.11, 0.26], 0.95);
    }
    // 아래턱
    const jawG = new THREE.Group();
    jawG.position.set(0, -0.17, 0.04);
    headG.add(jawG);
    tube(jawG, [[0, 0, 0], [0, -0.03, 0.3], [0, -0.02, 0.62], [0, 0.01, 0.9]], [0.16, 0.14, 0.11, 0.075], { ry: 0.7, radial: 12, seg: 18 });
    // 서로 맞물리는 날카로운 이빨
    for (let i = 0; i < 9; i++) {
      const z = 0.16 + i * 0.082;
      const x = 0.17 - i * 0.011;
      tooth(headG, [x, -0.15, z], 0.017, 0.085, 1);
      tooth(headG, [-x, -0.15, z], 0.017, 0.085, 1);
    }
    for (let i = 0; i < 8; i++) {
      const z = 0.24 + i * 0.082;
      const x = 0.125 - i * 0.008;
      tooth(jawG, [x, 0.03, z], 0.014, 0.06, -1);
      tooth(jawG, [-x, 0.03, z], 0.014, 0.06, -1);
    }
    plain(headG, sphereLo(), pupilMat, [0.048, -0.06, 0.82], [0.016, 0.012, 0.016]);
    plain(headG, sphereLo(), pupilMat, [-0.048, -0.06, 0.82], [0.016, 0.012, 0.016]);
    // 등줄기 돌기
    for (let i = 0; i < 7; i++) {
      const z = 0.66 - i * 0.28;
      plain(bodyG, coneGeo(), hornMat, [0, 2.34 + Math.sin((i / 6) * Math.PI) * 0.1, z], [0.032, 0.11, 0.032], [-0.3, 0, 0]);
    }
    // 티라노보다 긴 세 발가락 앞발
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.35 * side, 2.02, 0.8);
      bodyG.add(sh);
      sh.rotation.z = -side * 0.28;
      tube(sh, [[0, 0, 0], [0.02 * side, -0.16, 0.12], [0.03 * side, -0.28, 0.22]], [0.09, 0.062, 0.045], { tone: 0.93, radial: 9, seg: 12 });
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.42;
        claw(sh, [0.03 * side + Math.sin(a) * 0.045, -0.32, 0.27 + Math.cos(a) * 0.03], 0.017, 0.12, 1.45, a * 0.5);
      }
    }
    // 굵은 뒷다리
    const legL = bipedLeg(bodyG, 1, { hip: [0.38, 2.28, -0.42], thigh: 1.0, shin: 0.9, ankle: 0.42, thick: 0.27, toes: 3, tone: 0.96 });
    const legR = bipedLeg(bodyG, -1, { hip: [0.38, 2.28, -0.42], thigh: 1.0, shin: 0.9, ankle: 0.42, thick: 0.27, toes: 3, tone: 0.96 });
    // 길고 두툼한 꼬리
    const tail1 = new THREE.Group();
    tail1.position.set(0, 2.16, -1.68);
    bodyG.add(tail1);
    tube(tail1, [[0, 0, 0], [0, -0.02, -0.56], [0, -0.05, -1.1]], [0.44, 0.34, 0.25], { ry: 1.0, radial: 14, seg: 16 });
    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.05, -1.06);
    tail1.add(tail2);
    tube(tail2, [[0, 0, 0], [0, -0.02, -0.56], [0, -0.04, -1.08]], [0.25, 0.17, 0.09], { ry: 1.0, radial: 12, seg: 14 });
    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.04, -1.04);
    tail2.add(tail3);
    tube(tail3, [[0, 0, 0], [0, -0.02, -0.5], [0, -0.02, -0.92]], [0.09, 0.05, 0.015], { ry: 1.0, radial: 10, seg: 12 });
    update = (t, move = 1) => {
      const mv = Math.max(0.16, move);
      const a = t * 3.8 * mv;
      [legL, legR].forEach((L, i) => {
        const s2 = Math.sin(a + (i ? Math.PI : 0));
        L.hip.rotation.x = s2 * 0.34 * mv;
        L.knee.rotation.x = 0.2 + Math.max(0, -s2) * 0.52 * mv;
        L.ankle.rotation.x = -s2 * 0.21 * mv - 0.12;
      });
      bodyG.position.y = Math.abs(Math.sin(a)) * 0.04 * mv;
      bodyG.rotation.z = Math.sin(a) * 0.018 * mv;
      neckG.rotation.x = Math.sin(t * 0.75) * 0.03;
      headG.rotation.x = -0.08 + Math.sin(t * 1.0) * 0.035;
      jawG.rotation.x = 0.04 + Math.max(0, Math.sin(t * 0.5)) * 0.09;
      tail1.rotation.y = Math.sin(t * 1.15) * 0.05;
      tail2.rotation.y = Math.sin(t * 1.15 - 0.7) * 0.1;
      tail3.rotation.y = Math.sin(t * 1.15 - 1.4) * 0.16;
    };
  }
  if (update) {
    g.userData.update = update;
    g.userData.resetPose = () => update(0, 0.2);
    // 서 있는 기본 자세에서 발이 정확히 지면(y=0)에 닿도록 모델을 맞춘다
    update(0, 0.2);
    g.updateMatrixWorld(true);
    const bb0 = new THREE.Box3().setFromObject(g);
    if (Number.isFinite(bb0.min.y) && Math.abs(bb0.min.y) > 0.003) {
      const dy = -bb0.min.y;
      // 몸통 그룹에 배율이 걸려 있으면(범용 수각류 빌더) 배율만큼 나눠서 옮긴다
      for (const c of g.children) {
        const sy = c.scale && c.scale.y ? c.scale.y : 1;
        for (const cc of c.children) cc.position.y += dy / sy;
      }
    }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // 같은 뼈대 그룹(다리·목·꼬리·몸통) 안의 정적 파츠를 같은 재질끼리 병합 — 공룡 한 마리 70여 메시 → 20여 메시로
  protectAnimated(g, [[0.9, 1], [2.3, 0.4], [4.1, 0.8]]);
  mergeRigid(g);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/* ────────────────────────────── 들기 연출용 모델 (공룡 포함) ────────────────────────────── */
// 공룡 정의인지 — 덫으로 잡는 공룡 6종은 biome 'dino' · dinoKind 를 가진다.
export function isDinoDef(def) {
  return !!(def && (def.biome === 'dino' || def.dinoKind));
}

// 손에 드는 모델 — 물고기는 buildFish 그대로, 공룡은 buildDino 를 손에 들어오는 크기로 정규화해 돌려준다.
// 결과는 최대 크기(가장 긴 변)가 1 이고 중심이 원점이다. 네 발·두 발 공룡은 머리가 +X(물고기와 같은 방향 규칙),
// 프테라노돈은 날개를 화면에 펼쳐 보이도록 머리가 +Z 를 향한 채 둔다.
export function buildHeldCreature(def, opts = {}) {
  if (!isDinoDef(def)) return buildFish(def, opts);
  const inner = buildDino(def);
  const flyer = def.dinoKind === 'ptero' || def.dinoKind === 'quetzal' || def.dinoKind === 'dimorpho';
  inner.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(inner);
  const size = bb.getSize(new THREE.Vector3());
  const center = bb.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const k = 1 / maxDim;
  inner.position.set(-center.x, -center.y, -center.z);
  const orient = new THREE.Group();
  orient.add(inner);
  if (!flyer) orient.rotation.y = Math.PI / 2;   // 머리 +Z → +X
  orient.scale.setScalar(k);
  const wrap = new THREE.Group();
  wrap.add(orient);
  // 정규화 뒤 축별 크기 — 들고 있는 손 간격(폭)과 크기 조절에 쓴다
  const nsize = flyer
    ? { x: size.x * k, y: size.y * k, z: size.z * k }
    : { x: size.z * k, y: size.y * k, z: size.x * k };
  const walkAnim = inner.userData.update;
  wrap.userData = {
    kind: 'dino',
    dino: true,
    dinoKind: def.dinoKind,
    fishId: def.id,
    size: nsize,
    lengthX: nsize.x,
    heightH: nsize.y,
    // 들려서 발버둥치는 정도로만 걷기·날갯짓을 돌린다
    update: (t) => { if (walkAnim) walkAnim(t, flyer ? 1 : 0.3); },
  };
  return wrap;
}
