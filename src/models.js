// 🎣 낚시의 섬 — 3D 물고기 모델·하늘·구름
// 외부 모델 파일 없이 매끈한 몸통(BufferGeometry)·지느러미·캔버스 텍스처로 만든다.
// 모든 어종은 등·가슴·배·뒷·꼬리지느러미를 갖추고, 스스로 유영 애니메이션을 돌린다.
import * as THREE from '../vendor/three.module.js';
import { maxAnisotropy } from './textures.js';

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
export function buildFish(def, { silhouette = false, hiRes = false } = {}) {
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
  return group;
}

/* ────────────────────────────── 물고기 크기 ────────────────────────────── */
export function fishDisplayScale(cm, def) {
  const base = Math.min(6.5, Math.max(0.45, (cm / 100) * 2.4));
  const cap = def.rarity === 'mythic' ? 9 : def.rarity === 'legendary' ? 7 : 5.5;
  return Math.min(cap, base);
}

export function fishShowcaseScale(def, cm) {
  const rar = { common: 1.0, rare: 1.08, epic: 1.2, legendary: 1.38, mythic: 1.6 }[def.rarity] || 1;
  const t = Math.max(0, Math.min(1, cm / Math.max(1, def.maxCm)));
  return (1.65 + t * 1.25) * rar;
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
