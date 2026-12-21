// 🐟 물고기 3D 모델 V2 — 실제 생물의 실루엣·지느러미·눈·입·무늬를 절차적으로 재현
// models.js 의 buildFishNew(상어·악어·꽃게) 옆에서 일반 어류·연체류·가오리·용·고래·선사시대 수중생물을 맡는다.
import * as THREE from '../vendor/three.module.js';
import { patternTexture, mat, basicMat, shade } from './models.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerpN = (a, b, t) => a + (b - a) * t;

let _fallback = null;
export function setFishFallback(fn) { _fallback = fn; }

/* ────────────────────────────── 공용 지오메트리 ────────────────────────────── */
const vGeoCache = new Map();
function vgeo(key, make) {
  if (!vGeoCache.has(key)) {
    const g = make();
    g.userData.shared = true;
    vGeoCache.set(key, g);
  }
  return vGeoCache.get(key);
}
const sSphere = () => vgeo('sSphere', () => new THREE.SphereGeometry(1, 18, 12));
const sSphereLo = () => vgeo('sSphereLo', () => new THREE.SphereGeometry(1, 10, 8));
const sCyl = () => vgeo('sCyl', () => new THREE.CylinderGeometry(1, 1, 1, 10));
const sCone = () => vgeo('sCone', () => new THREE.ConeGeometry(1, 1, 10));
const sCone4 = () => vgeo('sCone4', () => new THREE.ConeGeometry(1, 1, 4));

const V3 = (x, y, z = 0) => new THREE.Vector3(x, y, z);

/* ────────────────────────────── 지느러미 텍스처(부채살 + 투명 물갈퀴) ────────────────────────────── */
const finTexCache = new Map();
function finTexture2(color, accent = null) {
  const key = color + '|' + (accent || '');
  if (finTexCache.has(key)) return finTexCache.get(key);
  const W = 128, H = 128;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const base = new THREE.Color(color);
  const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.42);
  const dark = base.clone().multiplyScalar(0.62);
  const acc = accent ? new THREE.Color(accent) : null;
  // v=0(밑동, 캔버스 아래) → v=1(끝, 캔버스 위) : 끝으로 갈수록 맑아진다
  const g = ctx.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0.0, `rgba(${Math.round(dark.r * 255)},${Math.round(dark.g * 255)},${Math.round(dark.b * 255)},0.98)`);
  g.addColorStop(0.30, `rgba(${Math.round(base.r * 255)},${Math.round(base.g * 255)},${Math.round(base.b * 255)},0.94)`);
  g.addColorStop(0.72, `rgba(${Math.round(light.r * 255)},${Math.round(light.g * 255)},${Math.round(light.b * 255)},0.78)`);
  g.addColorStop(1.0, `rgba(${Math.round(light.r * 255)},${Math.round(light.g * 255)},${Math.round(light.b * 255)},0.52)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 부채살 — 밑동 가운데에서 끝 쪽으로 퍼지는 가는 살대
  const nR = 13;
  for (let i = 0; i < nR; i++) {
    const xTop = ((i + 0.5) / nR) * W;
    const xBot = W * 0.5 + (xTop - W * 0.5) * 0.30;
    const lg = ctx.createLinearGradient(0, H, 0, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.22)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0.30)');
    lg.addColorStop(1, 'rgba(255,255,255,0.14)');
    ctx.strokeStyle = lg;
    ctx.lineWidth = i % 2 ? 1.1 : 1.7;
    ctx.beginPath();
    ctx.moveTo(xBot, H);
    ctx.quadraticCurveTo(xBot + (xTop - xBot) * 0.35, H * 0.55, xTop, 0);
    ctx.stroke();
  }
  if (acc) {
    // 끝부분 띠 장식
    const eg = ctx.createLinearGradient(0, 0, 0, H * 0.22);
    eg.addColorStop(0, `rgba(${Math.round(acc.r * 255)},${Math.round(acc.g * 255)},${Math.round(acc.b * 255)},0.85)`);
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, 0, W, H * 0.22);
  }
  // 밑동 어두운 띠
  const bg = ctx.createLinearGradient(0, H, 0, H * 0.82);
  bg.addColorStop(0, 'rgba(0,0,0,0.34)');
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, H * 0.82, W, H * 0.18);

  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  finTexCache.set(key, tex);
  return tex;
}

/* ────────────────────────────── 부드러운 지느러미 판 ────────────────────────────── */
// points: 윤곽 점 목록. radial: 'up' | 'down' | 'left' — 밑동(v=0)에서 끝(v=1) 방향
function finGeom(points, { thickness = 0.012, smooth = true, corners = [], radial = 'up', curveSegments = 4 } = {}) {
  const shape = new THREE.Shape();
  const cs = corners && corners.length ? new Set(corners) : null;
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i];
    if (smooth && i < points.length - 1 && !(cs && cs.has(i))) {
      const [nx, ny] = points[i + 1];
      if (cs && cs.has(i + 1)) shape.quadraticCurveTo(x, y, nx, ny);
      else shape.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    } else shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments });
  g.translate(0, 0, -thickness / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const dx = Math.max(1e-6, maxX - minX), dy = Math.max(1e-6, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const u = (x - minX) / dx;
    let v;
    if (radial === 'down') v = (maxY - y) / dy;
    else if (radial === 'left') v = (maxX - x) / dx;
    else v = (y - minY) / dy;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return g;
}

// 정규화 지느러미 윤곽 ── 꼬리: 밑동 (0.x, ±) → -X 로 뻗는다
const V2_TAILS = {
  fan: [[0.12, 0.20], [-0.12, 0.54], [-0.48, 0.88], [-0.88, 0.78], [-1.02, 0.38], [-1.04, 0.0], [-1.02, -0.38], [-0.88, -0.78], [-0.48, -0.88], [-0.12, -0.54], [0.12, -0.20]],
  fork: [[0.12, 0.18], [-0.10, 0.50], [-0.46, 0.94], [-0.86, 1.08], [-0.56, 0.56], [-0.32, 0.20], [-0.25, 0.0], [-0.32, -0.20], [-0.56, -0.56], [-0.86, -1.08], [-0.46, -0.94], [-0.10, -0.50], [0.12, -0.18]],
  crescent: [[0.12, 0.16], [-0.06, 0.38], [-0.44, 0.94], [-0.98, 1.26], [-0.72, 0.72], [-0.38, 0.28], [-0.20, 0.0], [-0.38, -0.28], [-0.72, -0.72], [-0.98, -1.26], [-0.44, -0.94], [-0.06, -0.38], [0.12, -0.16]],
  round: [[0.12, 0.20], [-0.14, 0.58], [-0.56, 0.90], [-0.92, 0.62], [-1.02, 0.0], [-0.92, -0.62], [-0.56, -0.90], [-0.14, -0.58], [0.12, -0.20]],
  sail: [[0.12, 0.22], [-0.08, 0.68], [-0.40, 1.02], [-0.82, 1.14], [-1.12, 0.74], [-1.18, 0.0], [-1.12, -0.74], [-0.82, -1.14], [-0.40, -1.02], [-0.08, -0.68], [0.12, -0.22]],
  spear: [[0.12, 0.16], [-0.20, 0.42], [-0.68, 0.82], [-1.02, 1.12], [-0.66, 0.55], [-0.42, 0.16], [-0.42, -0.16], [-0.66, -0.55], [-1.02, -1.12], [-0.68, -0.82], [-0.20, -0.42], [0.12, -0.16]],
  // 철갑상어·상어형 비대칭 꼬리 — 윗엽이 길다
  hetero: [[0.10, 0.14], [-0.16, 0.44], [-0.58, 1.14], [-1.04, 1.30], [-0.74, 0.68], [-0.40, 0.22], [-0.30, 0.0], [-0.42, -0.22], [-0.66, -0.62], [-0.40, -0.42], [-0.12, -0.22], [0.10, -0.14]],
  // 베타·금붕어처럼 길게 흐르는 꼬리 (가운데가 살짝 갈라진 베일 모양)
  flow: [[0.12, 0.16], [-0.02, 0.52], [-0.26, 0.90], [-0.64, 1.10], [-1.0, 0.94], [-1.16, 0.62], [-0.98, 0.40], [-0.66, 0.26], [-0.42, 0.06], [-0.42, -0.06], [-0.66, -0.26], [-0.98, -0.40], [-1.16, -0.62], [-1.0, -0.94], [-0.64, -1.10], [-0.26, -0.90], [-0.02, -0.52], [0.12, -0.16]],
  none: null,
};
// 등지느러미: 밑동 y=0(+아래로 살짝 묻힘), 위로 솟는다
const V2_DORSAL = {
  small: [[0.16, -0.22], [0.15, 0.06], [0.04, 0.50], [-0.20, 0.76], [-0.52, 0.64], [-0.82, 0.22], [-0.92, -0.22]],
  large: [[0.18, -0.24], [0.16, 0.08], [0.06, 0.66], [-0.18, 1.02], [-0.48, 0.94], [-0.78, 0.50], [-0.96, -0.24]],
  sail: [[0.20, -0.26], [0.18, 0.10], [0.10, 0.78], [-0.10, 1.14], [-0.44, 1.14], [-0.74, 0.82], [-0.94, 0.26], [-1.0, -0.26]],
  shark: [[0.14, -0.22], [0.10, 0.10], [-0.08, 0.86], [-0.26, 1.06], [-0.30, 0.50], [-0.50, 0.10], [-0.52, -0.22]],
  ridge: [[0.10, -0.20], [0.08, 0.20], [-0.20, 0.44], [-0.70, 0.30], [-0.94, -0.20]],
  hump: [[0.14, -0.22], [0.10, 0.20], [-0.10, 0.62], [-0.40, 0.52], [-0.62, 0.16], [-0.66, -0.22]],
  long: [[0.16, -0.22], [0.14, 0.16], [0.0, 0.62], [-0.86, 0.62], [-1.0, 0.16], [-0.96, -0.22]],
  ribbon: [[0.14, -0.20], [0.14, 0.30], [-0.05, 0.70], [-0.50, 0.92], [-0.86, 0.66], [-1.0, 0.12], [-0.96, -0.20]],
  ray: [[0.10, -0.20], [0.02, 0.36], [-0.24, 0.72], [-0.50, 0.42], [-0.56, -0.20]],
  none: null,
};
const V2_PECT = [[0.10, 0.22], [0.0, 0.42], [-0.35, 0.44], [-0.80, 0.24], [-1.02, -0.08], [-0.62, -0.22], [-0.18, -0.26], [0.08, -0.10]];
const V2_PECT_WING = [[0.10, 0.14], [0.02, 0.46], [-0.30, 0.86], [-0.72, 1.0], [-1.02, 0.72], [-0.86, 0.24], [-0.42, -0.06], [0.04, -0.14]];
const V2_PELV = [[0.10, 0.10], [-0.12, 0.0], [-0.56, -0.36], [-0.96, -0.44], [-0.82, -0.08], [-0.36, 0.16], [0.04, 0.14]];

/* ────────────────────────────── 몸통 로프트 ────────────────────────────── */
function bodyMetrics(o) {
  const L = o.L, H = o.H, W = o.W;
  const x0 = o.x0 ?? -0.465 * L, x1 = o.x1 ?? 0.485 * L;
  const peak = o.peak ?? 0.60, ped = o.ped ?? 0.14;
  const backPow = o.backPow ?? 1.25, nosePow = o.nosePow ?? 2.05, noseExp = o.noseExp ?? 0.58;
  const belly = o.belly ?? 0.94, back = o.back ?? 1.02;
  const girth = (t) => {
    if (t <= 0) return ped;
    if (t >= 1) return 0;
    if (t < peak) {
      const s = t / peak;
      return ped + (1 - ped) * Math.pow(Math.sin(s * Math.PI * 0.5), backPow);
    }
    const u = (t - peak) / (1 - peak);
    return Math.pow(Math.max(0, 1 - Math.pow(u, nosePow)), noseExp);
  };
  const m = {
    L, H, W, x0, x1, peak, ped, belly, back, girth,
    xAt: (t) => x0 + (x1 - x0) * t,
    tAt: (x) => clamp01((x - x0) / (x1 - x0)),
  };
  m.top = (x) => H * 0.5 * girth(m.tAt(x)) * back;
  m.bot = (x) => -H * 0.5 * girth(m.tAt(x)) * belly;
  m.halfW = (x) => W * 0.5 * girth(m.tAt(x));
  m.zAt = (x, y) => {
    const t = m.tAt(x), g = girth(t);
    const ry = H * 0.5 * g * (y >= 0 ? back : belly);
    if (ry <= 1e-6) return 0;
    const q = 1 - (y * y) / (ry * ry);
    return W * 0.5 * g * Math.sqrt(Math.max(0, q));
  };
  return m;
}

function loftGeom(m, { rings = 30, radial = 20, tEnd = 0.996 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const t = (i / rings) * tEnd;
    const x = m.xAt(t), g = m.girth(t);
    const ry = m.H * 0.5 * g, rz = m.W * 0.5 * g;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU, sy = Math.sin(a), sz = Math.cos(a);
      const y = sy >= 0 ? sy * ry * m.back : sy * ry * m.belly;
      pos.push(x, y, sz * rz);
      uv.push(t, 0.004 + (sy + 1) * 0.5 * 0.992);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const nose = pos.length / 3; pos.push(m.x1, 0, 0); uv.push(1, 0.5);
  const tail = nose + 1; pos.push(m.x0 - m.L * 0.006, 0, 0); uv.push(0, 0.5);
  const last = rings * (radial + 1);
  for (let j = 0; j < radial; j++) { idx.push(last + j, nose, last + j + 1); idx.push(tail, j, j + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ────────────────────────────── 곡선을 따라가는 몸통·팔·꼬리 ────────────────────────────── */
// curve(THREE.Curve)를 따라 타원 단면을 쓸어 올린 BufferGeometry.
// s: 0(꼬리/밑동) → 1(머리/끝). ryFn·rzFn: 그 지점의 위아래·좌우 반지름.
function curveTubeGeom(curve, { segs = 24, radial = 14, ryFn, rzFn, up = [0, 1, 0], capStart = false, capEnd = false, vShift = 0 } = {}) {
  const pos = [], uv = [], idx = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(...up), B = new THREE.Vector3();
  const rFnZ = rzFn || ryFn;
  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    curve.getPointAt(s, P);
    curve.getTangentAt(s, T);
    N.copy(U).addScaledVector(T, -U.dot(T));
    if (N.lengthSq() < 1e-6) N.set(0, 1, 0);
    N.normalize();
    B.crossVectors(T, N).normalize();
    const ry = Math.max(0, ryFn(s)), rz = Math.max(0, rFnZ(s));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(P.x + N.x * ca * ry + B.x * sa * rz, P.y + N.y * ca * ry + B.y * sa * rz, P.z + N.z * ca * ry + B.z * sa * rz);
      uv.push(s, clamp01(0.004 + ((ca + 1) * 0.5 + vShift) * 0.992));
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const addCap = (ring, s, dirSign) => {
    curve.getPointAt(s, P); curve.getTangentAt(s, T);
    const c = pos.length / 3;
    pos.push(P.x + T.x * dirSign * 0.001, P.y + T.y * dirSign * 0.001, P.z + T.z * dirSign * 0.001);
    uv.push(s, 0.5);
    for (let j = 0; j < radial; j++) {
      const a = ring + j, b = ring + j + 1;
      idx.push(c, dirSign > 0 ? a : b, dirSign > 0 ? b : a);
    }
  };
  if (capStart) addCap(0, 0, -1);
  if (capEnd) addCap(segs * (radial + 1), 1, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function curveFrom(pts) {
  return new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] || 0)), false, 'catmullrom', 0.5);
}

// 곡선을 따라가는 띠 지느러미 (장어 등의 융합 지느러미·등 능선) — base·tip 오프셋은 법선(N) 방향 거리
function ribbonFinGeom(curve, { s0 = 0.1, s1 = 0.98, segs = 26, baseAt, tipAt, up = [0, 1, 0] } = {}) {
  const pos = [], uv = [], idx = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(...up);
  for (let i = 0; i <= segs; i++) {
    const s = s0 + (s1 - s0) * (i / segs);
    curve.getPointAt(s, P); curve.getTangentAt(s, T);
    N.copy(U).addScaledVector(T, -U.dot(T));
    if (N.lengthSq() < 1e-6) N.set(0, 1, 0);
    N.normalize();
    const b = baseAt(s), tp = tipAt(s);
    pos.push(P.x + N.x * b, P.y + N.y * b, P.z + N.z * b);
    pos.push(P.x + N.x * tp, P.y + N.y * tp, P.z + N.z * tp);
    uv.push(s, 0, s, 1);
    if (i < segs) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 곡선 위 프레임: { P, T(접선), N(위쪽 법선) }
function curveFrame(curve, s) {
  const P = curve.getPointAt(s), T = curve.getTangentAt(s);
  const N = new THREE.Vector3(0, 1, 0).addScaledVector(T, -T.y);
  if (N.lengthSq() < 1e-6) N.set(0, 1, 0);
  N.normalize();
  return { P, T, N };
}

/* ────────────────────────────── 공용 부품: 눈·입·아가미·옆줄·수염 ────────────────────────────── */
function makeCtx(def, opts) {
  const m = def.model || {};
  const kind = m.kind || 'fish';
  const L = m.len || 1, Hh = m.height || 0.35, Ww = m.width || 0.26;
  const tailSize = m.tailSize || 1, glow = m.glow || 0;
  const { silhouette = false, hiRes = false } = opts;
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const anims = [];
  const has = (name) => (m.extras || []).includes(name);

  const bodyTex = silhouette ? null : patternTexture(m, { hi: hiRes });
  const bodyMat = silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.5, depthWrite: false })
    : new THREE.MeshStandardMaterial({
      map: bodyTex, color: bodyTex ? 0xffffff : m.color, roughness: 0.36, metalness: 0.12,
      emissive: new THREE.Color(m.color), emissiveIntensity: glow * 0.45, envMapIntensity: 0.75,
      flatShading: false,
    });
  const finBase = m.fin || m.color;
  const finTex = silhouette ? null : finTexture2(finBase);
  const makeFinMat = (opacityK = 1) => silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({
      map: finTex, color: finTex ? 0xffffff : finBase, roughness: 0.48, metalness: 0.04,
      transparent: true, opacity: 0.98 * opacityK, side: THREE.DoubleSide, depthWrite: false,
      emissive: new THREE.Color(finBase), emissiveIntensity: glow * 0.35, envMapIntensity: 0.5,
    });
  const finMat = makeFinMat(1);
  const finSoft = makeFinMat(0.88);
  const boneMat = silhouette ? bodyMat : basicMat(0xf3ecd8);
  const mouthMat = silhouette ? bodyMat : mat(shade(m.color, 0.30), { roughness: 0.9 });
  const glintMat = silhouette ? bodyMat : basicMat(0xffffff);
  const eyeDarkMat = silhouette ? bodyMat : basicMat(0x0a0d11);
  const col = new THREE.Color(m.color);
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  const irisHex = m.iris || (hsl.l > 0.52 ? '#cfd8de' : (has('teeth') ? '#e2b64a' : '#d6b25e'));
  const irisMat = silhouette ? bodyMat : new THREE.MeshStandardMaterial({ color: irisHex, roughness: 0.22, metalness: 0.35, emissive: new THREE.Color(irisHex), emissiveIntensity: 0.16 });
  const socketMat = silhouette ? bodyMat : mat(shade(m.color, 0.46), { roughness: 0.82 });
  const lineMat = silhouette ? bodyMat : basicMat(shade(m.color, 0.52));

  const ctx = {
    def, id: def.id, m, kind, L, Hh, Ww, tailSize, glow, silhouette, has,
    group, body, anims, bodyMat, finMat, finSoft, finBase, boneMat, mouthMat, glintMat, eyeDarkMat, irisMat, socketMat, lineMat,
    mm: null,
    // 눈 한쪽만 (가자미·망치머리 등 비대칭 배치용). zSigned 부호가 옆면 방향
    addSingleEye(x, y, zSigned, r, opts = {}) {
      if (silhouette) return;
      const side = zSigned < 0 ? -1 : 1;
      const z = Math.abs(zSigned) - r * 0.22;
      const sock = new THREE.Mesh(sSphereLo(), socketMat);
      sock.scale.set(r * 1.34, r * 1.34, r * 0.86);
      sock.position.set(x, y, side * (z - r * 0.10));
      body.add(sock);
      const iris = new THREE.Mesh(sSphereLo(), opts.irisMat || irisMat);
      iris.scale.set(r, r, r * 0.84);
      iris.position.set(x, y, side * z);
      body.add(iris);
      const pupil = new THREE.Mesh(sSphereLo(), eyeDarkMat);
      pupil.scale.set(r * (opts.pupil || 0.58), r * (opts.pupil || 0.58), r * 0.44);
      pupil.position.set(x + r * 0.14, y + r * 0.02, side * (z + r * 0.52));
      body.add(pupil);
      const gl = new THREE.Mesh(sSphereLo(), glintMat);
      gl.scale.setScalar(r * 0.17);
      gl.position.set(x + r * 0.32, y + r * 0.36, side * (z + r * 0.82));
      body.add(gl);
    },
    // 눈 — 눈동자·홍채·각막 반짝임·눈두덩. zEye: 중심에서 눈 중심까지의 거리(양수)
    addEye(x, y, zEye, r, opts = {}) {
      if (silhouette) return;
      const z = zEye - r * 0.22;
      for (const side of [-1, 1]) {
        const sock = new THREE.Mesh(sSphereLo(), socketMat);
        sock.scale.set(r * 1.34, r * 1.34, r * 0.86);
        sock.position.set(x, y, side * (z - r * 0.10));
        body.add(sock);
        const iris = new THREE.Mesh(sSphereLo(), opts.irisMat || irisMat);
        iris.scale.set(r, r, r * 0.84);
        iris.position.set(x, y, side * z);
        body.add(iris);
        const pupil = new THREE.Mesh(sSphereLo(), eyeDarkMat);
        pupil.scale.set(r * (opts.pupil || 0.58), r * (opts.pupil || 0.58), r * 0.44);
        pupil.position.set(x + r * 0.14, y + r * 0.02, side * (z + r * 0.52));
        body.add(pupil);
        const gl = new THREE.Mesh(sSphereLo(), glintMat);
        gl.scale.setScalar(r * 0.17);
        gl.position.set(x + r * 0.32, y + r * 0.36, side * (z + r * 0.82));
        body.add(gl);
      }
    },
    // 몸통 표면을 따라가는 가는 관 (입술선·아가미·옆줄·주름)
    surfaceTube(pts, radius, material, { closed = false } = {}) {
      const curve = new THREE.CatmullRomCurve3(pts, closed);
      const g = new THREE.TubeGeometry(curve, Math.max(8, pts.length * 3), radius, 5, closed);
      const mesh = new THREE.Mesh(g, material);
      body.add(mesh);
      return mesh;
    },
    // 옆면(±Z)을 따라 표면에 붙는 선 그리기 — fn(f) → {x, y}
    sideLine(fn, n, radius, material, lift = 0.0012) {
      const mm = ctx.mm;
      for (const side of [-1, 1]) {
        const pts = [];
        for (let k = 0; k <= n; k++) {
          const p = fn(k / n);
          const z = (p.z != null ? p.z : (mm ? mm.zAt(p.x, p.y) : 0)) + lift * ctx.L;
          pts.push(new THREE.Vector3(p.x, p.y, side * z));
        }
        ctx.surfaceTube(pts, radius, material);
      }
    },
    // 몸통에 붙는 지느러미 메시
    fin(points, material, o = {}) {
      const mesh = new THREE.Mesh(finGeom(points, o), material);
      (o.parent || body).add(mesh);
      return mesh;
    },
    // 수염(바벨) — points[0]을 밑동으로 회전 그룹에 담아 흔들리게 한다
    barbel(points, r0, r1, material, opts = {}) {
      if (silhouette) return null;
      const base = points[0];
      const rel = points.map((p) => [p[0] - base[0], p[1] - base[1], (p[2] || 0) - (base[2] || 0)]);
      const curve = curveFrom(rel);
      const g = curveTubeGeom(curve, {
        segs: opts.segs ?? 12, radial: 6, up: opts.up || [0, 0, 1],
        ryFn: (s) => lerpN(r0, r1, Math.pow(s, opts.pow ?? 0.85)),
        rzFn: (s) => lerpN(r0, r1, Math.pow(s, opts.pow ?? 0.85)) * (opts.flat ?? 0.9),
        capEnd: true,
      });
      const pivot = new THREE.Group();
      pivot.position.set(base[0], base[1], base[2] || 0);
      pivot.add(new THREE.Mesh(g, material || bodyMat));
      body.add(pivot);
      if (opts.anim !== false) {
        const ph = opts.phase ?? (base[2] || 0) * 9;
        anims.push((tt) => {
          pivot.rotation.z = Math.sin(tt * (opts.speed ?? 1.7) + ph) * (opts.sway ?? 0.07);
          pivot.rotation.y = Math.cos(tt * (opts.speed ?? 1.7) * 0.7 + ph) * (opts.sway ?? 0.07) * 0.6;
        });
      }
      return pivot;
    },
  };
  return ctx;
}

// 눈 위치 기본값 (일반 어류)
function defaultEyePos(mm, L, Hh, r) {
  const x = mm.x1 - L * 0.145;
  const y = Hh * 0.11;
  return { x, y, z: mm.zAt(x, y) + 0.004 * L + r * 0.02 };
}

/* ────────────────────────────── 일반 물고기 (kind 'fish') ────────────────────────────── */
function buildFishKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const ratio = Hh / Math.max(1e-3, L);
  const cat = id === 'catfish' || id === 'kingcat';
  const deep = ratio > 0.47 && !cat;
  const slender = ratio < 0.30;
  const mm = bodyMetrics({
    L: L * 0.985, H: Hh, W: Ww, x0: -0.465 * L, x1: 0.488 * L,
    peak: cat ? 0.66 : deep ? 0.595 : 0.615,
    ped: slender ? 0.11 : deep ? 0.15 : 0.14,
    backPow: cat ? 1.08 : deep ? 1.0 : slender ? 1.36 : 1.2,
    nosePow: cat ? 1.7 : deep ? 1.85 : 2.05,
    noseExp: deep ? 0.52 : 0.6,
    belly: cat ? 0.86 : deep ? 0.97 : 0.92,
    back: cat ? 1.03 : 1.04,
  });
  ctx.mm = mm;
  const bodyMesh = new THREE.Mesh(loftGeom(mm, { rings: 30, radial: 22 }), bodyMat);
  body.add(bodyMesh);

  // 나폴레옹 — 이마가 불룩한 큰 머리
  if (has('bighead') && !cat) {
    const hump = new THREE.Mesh(sSphere(), bodyMat);
    hump.scale.set(L * 0.10, Hh * 0.30, Ww * 0.38);
    hump.position.set(L * 0.285, mm.top(L * 0.285) * 0.80, 0);
    body.add(hump);
  }

  /* ── 지느러미 ── */
  const flow = id === 'goldfish' || id === 'betta' || has('sparkle') && (id === 'cherrykoi' || id === 'blossomdragon');
  const tailK = flow ? 'flow' : (V2_TAILS[m.tail] ? m.tail : 'fan');
  const tScale = Math.min(ctx.tailSize, flow ? 1.72 : 1.5);
  const tSx = L * (flow ? 0.21 * Math.min(1.5, ctx.tailSize) : Math.min(0.25, 0.205 * tScale));
  const tSy = Hh * (deep ? 0.60 : 0.52) * tScale * (flow ? 1.0 : 1);
  const tail = ctx.fin(V2_TAILS[tailK], flow ? finSoft : finMat, {
    thickness: Math.max(0.009, L * 0.010), radial: 'left',
    corners: (tailK === 'fan' || tailK === 'round' || flow) ? [] : [3, 9],
  });
  tail.scale.set(tSx, tSy, 1);
  tail.position.set(mm.x0 + L * 0.012, 0, 0);
  anims.push((tt) => { tail.rotation.y = Math.sin(tt * 2.5 + 0.4) * (flow ? 0.24 : 0.34); });

  // 등지느러미
  const dorsalKind = m.dorsal === 'none' ? null : (V2_DORSAL[m.dorsal] ? m.dorsal : 'small');
  if (dorsalKind) {
    const dims = {
      small: [L * 0.21, Hh * 0.78, -0.01 * L],
      large: [L * 0.27, Hh * 0.96, -0.035 * L],
      sail: [L * (id === 'betta' ? 0.34 : 0.32), Hh * (id === 'betta' ? 0.98 : 1.0), id === 'betta' ? -0.065 * L : -0.02 * L],
      shark: [L * 0.19, Hh * 0.9, 0.0],
      ridge: [L * 0.3, Hh * 0.5, -0.02 * L],
      hump: [L * 0.22, Hh * 0.7, -0.02 * L],
      ribbon: [L * 0.38, Hh * 0.62, -0.10 * L],
    }[dorsalKind] || [L * 0.21, Hh * 0.78, -0.01 * L];
    const [sx, sy, cx] = dims;
    const dm = ctx.fin(V2_DORSAL[dorsalKind], id === 'betta' ? finSoft : finMat, {
      thickness: Math.max(0.010, L * 0.012), radial: 'up', corners: dorsalKind === 'shark' ? [3] : [],
    });
    dm.scale.set(sx, sy, 1);
    const yb = Math.min(mm.top(cx + 0.16 * sx), mm.top(cx), mm.top(cx - 0.9 * sx));
    dm.position.set(cx, yb + sy * 0.03, 0);
    anims.push((tt) => { dm.rotation.z = Math.sin(tt * 1.9 + 0.5) * 0.03; });
  }

  // 뒷지느러미
  {
    const aSx = L * (id === 'betta' ? 0.26 : deep ? 0.20 : 0.17), aSy = Hh * (id === 'betta' ? 0.72 : deep ? 0.48 : 0.40);
    const cx = id === 'betta' ? -0.155 * L : -0.205 * L;
    const am = ctx.fin(id === 'betta' || id === 'goldfish' ? V2_DORSAL.sail : V2_DORSAL.hump, id === 'betta' ? finSoft : finMat, {
      thickness: Math.max(0.009, L * 0.010), radial: 'up',
    });
    am.scale.set(aSx, -aSy, 1);
    const yb = Math.max(mm.bot(cx + 0.12 * aSx), mm.bot(cx), mm.bot(cx - 0.6 * aSx));
    am.position.set(cx, yb - aSy * 0.03, 0);
    anims.push((tt) => { am.rotation.z = Math.sin(tt * 2.1 + 1.1) * 0.04; });
  }

  // 가슴지느러미 (좌우 한 쌍)
  const pectWing = has('wingfins');
  {
    const size = pectWing ? 2.6 : (id === 'lionfish' ? 1.5 : (deep ? 1.1 : 1.05));
    const px = 0.15 * L, py = -0.09 * Hh;
    const pz = mm.zAt(px, py) - 0.008 * L;
    for (const side of [-1, 1]) {
      const pm = ctx.fin(pectWing ? V2_PECT_WING : V2_PECT, pectWing ? finSoft : finMat, {
        thickness: Math.max(0.008, L * 0.009), radial: 'left',
      });
      pm.scale.set(L * 0.17 * size, Hh * 0.60 * size, 1);
      pm.position.set(px, py, side * pz);
      const baseY = side * (pectWing ? 1.05 : 0.68);
      pm.rotation.y = baseY;
      pm.rotation.z = pectWing ? 0 : 0.16;
      pm.rotation.x = side * -0.10;
      body.add(pm);
      const sp = pectWing ? 3.2 : 2.6, amp = pectWing ? 0.20 : 0.18;
      anims.push((tt) => { pm.rotation.y = baseY + Math.sin(tt * sp + side * 1.1) * amp; });
    }
  }

  // 배지느러미
  {
    const px = 0.03 * L, py = mm.bot(px) + 0.012 * Hh;
    const size = deep ? 0.95 : 0.8;
    for (const side of [-1, 1]) {
      const pv = ctx.fin(V2_PELV, finSoft, { thickness: Math.max(0.007, L * 0.008), radial: 'left' });
      pv.scale.set(L * 0.115 * size, Hh * 0.34 * size, 1);
      pv.position.set(px, py, side * Ww * 0.20);
      pv.rotation.y = side * 0.26;
      body.add(pv);
      anims.push((tt) => { pv.rotation.z = Math.sin(tt * 2.4 + side) * 0.07; });
    }
  }

  /* ── 지느러미 끝 장식·특수 부속 ── */
  // 가랑지느러미(연어·송어·피라냐 등)
  const adiposeIds = ['eun', 'smelt', 'trout', 'salmon', 'piranha', 'galaxysalmon', 'crystaltrout', 'rainbowtrout', 'aurorasalmon', 'sabertoothsalmon'];
  if (adiposeIds.includes(id)) {
    const ax = -0.25 * L;
    const ad = ctx.fin([[0.2, -0.24], [0.06, 0.30], [-0.22, 0.52], [-0.44, 0.2], [-0.2, -0.24]], finSoft, { thickness: 0.007, radial: 'up' });
    ad.scale.set(L * 0.085, Hh * 0.30, 1);
    ad.position.set(ax, mm.top(ax) + 0.01 * Hh, 0);
    body.add(ad);
  }
  // 토낏과(참치·은하연어) — 등·배 뒤쪽의 작은 미늘지느러미
  if (has('finlets')) {
    const matF = ctx.silhouette ? finMat : mat('#ffe14d', { roughness: 0.5 });
    for (let i = 0; i < 5; i++) {
      const x = -0.20 * L - i * 0.045 * L;
      if (mm.top(x) <= 0.001) continue;
      const dt = ctx.fin([[0.3, -0.2], [0.0, 0.75], [-0.5, -0.2]], matF, { thickness: 0.007, radial: 'up' });
      dt.scale.set(L * 0.032, Hh * 0.22, 1);
      dt.position.set(x, mm.top(x) - 0.01 * Hh, 0);
      dt.rotation.z = 0.35;
      body.add(dt);
      const db = ctx.fin([[0.3, -0.2], [0.0, 0.75], [-0.5, -0.2]], matF, { thickness: 0.007, radial: 'up' });
      db.scale.set(L * 0.028, -Hh * 0.18, 1);
      db.position.set(x, mm.bot(x) + 0.01 * Hh, 0);
      db.rotation.z = -0.35;
      body.add(db);
    }
  }
  // 라이언피쉬 — 길게 뻗은 등 가시 + 넓은 가슴지느러미
  if (id === 'lionfish') {
    for (let i = 0; i < 9; i++) {
      const f = i / 8;
      const x = lerpN(0.07 * L, -0.20 * L, f);
      const len = Hh * lerpN(1.35, 0.95, f);
      const sp = new THREE.Mesh(sCone(), finMat);
      sp.scale.set(0.02 * L, len, 0.02 * L);
      sp.position.set(x - Math.sin(0.42) * len * 0.5, mm.top(x) + Math.cos(0.42) * len * 0.5, 0);
      sp.rotation.z = 0.42;
      body.add(sp);
      const tipDot = new THREE.Mesh(sSphereLo(), finMat);
      tipDot.scale.setScalar(0.028 * L);
      tipDot.position.set(x - Math.sin(0.42) * len, mm.top(x) + Math.cos(0.42) * len, 0);
      body.add(tipDot);
      anims.push((tt) => { sp.rotation.z = 0.42 + Math.sin(tt * 2.0 + i * 0.5) * 0.05; });
    }
  }
  // 블루탱·파랑돔 — 꼬리 자루의 칼날 가시
  if (has('spike') && id !== 'lionfish') {
    const sx = mm.x0 + 0.085 * L;
    for (const side of [-1, 1]) {
      const sc = new THREE.Mesh(sCone(), finMat);
      sc.scale.set(0.010 * L, 0.055 * L, 0.010 * L);
      sc.rotation.z = Math.PI / 2 + 0.15;
      sc.position.set(sx - 0.02 * L, 0.0, side * (mm.halfW(sx) * 0.9));
      body.add(sc);
    }
  }
  // 날치 — 펼친 날개지느러미에 더해 배지느러미도 날개처럼
  if (pectWing) {
    for (const side of [-1, 1]) {
      const w = ctx.fin(V2_PECT_WING, finSoft, { thickness: 0.007, radial: 'left' });
      w.scale.set(L * 0.22, Hh * 0.9, 1);
      w.position.set(0.015 * L, mm.bot(0.015 * L) + 0.02 * Hh, side * Ww * 0.22);
      w.rotation.y = side * 0.95;
      w.rotation.z = 0.25;
      body.add(w);
      anims.push((tt) => { w.rotation.y = side * (0.95 + Math.sin(tt * 3.2 + side) * 0.12); });
    }
  }
  // 실러캔스 — 살 있는 엽상 지느러미 + 세 갈래 꼬리
  if (has('lobefin')) {
    for (const side of [-1, 1]) {
      for (const [xp, sc] of [[0.14 * L, 1.0], [-0.12 * L, 0.85]]) {
        const grp = new THREE.Group();
        grp.position.set(xp, -Hh * 0.20, side * Ww * 0.34);
        const stalk = new THREE.Mesh(sSphereLo(), bodyMat);
        stalk.scale.set(0.085 * L * sc, 0.055 * L * sc, 0.03 * L * sc);
        stalk.position.set(-0.05 * L * sc, -0.03 * L * sc, 0);
        stalk.rotation.z = 0.5;
        grp.add(stalk);
        const finP = new THREE.Mesh(finGeom(V2_PECT, { thickness: 0.008, radial: 'left' }), finSoft);
        finP.scale.set(L * 0.10 * sc, Hh * 0.32 * sc, 1);
        finP.position.set(-0.10 * L * sc, -0.06 * L * sc, 0);
        finP.rotation.z = 0.55;
        grp.add(finP);
        body.add(grp);
        anims.push((tt) => { grp.rotation.z = Math.sin(tt * 2.1 + xp * 9 + side) * 0.22; });
      }
    }
  }

  /* ── 머리: 아가미·옆줄·눈·입·수염 ── */
  const eyeR = Math.max(0.011 * L, Math.min(0.045 * L, Hh * 0.085)) * (m.eyes || 1) * (cat ? 0.62 : 1);
  const ep = defaultEyePos(mm, L, Hh, eyeR);
  const eyeY = cat ? Hh * 0.16 : ep.y;
  ctx.addEye(ep.x, eyeY, mm.zAt(ep.x, eyeY), eyeR);

  // 아가미 덮개(주새개골) — 머리 뒤쪽을 감싸는 곡선
  {
    const xg = mm.x1 - 0.285 * L;
    const rTop = mm.top(xg) * 0.68, rBot = mm.bot(xg) * 0.68;
    ctx.sideLine((f) => {
      const y = lerpN(rTop, rBot, f);
      const x = xg - Math.sin(f * Math.PI) * 0.035 * L + 0.012 * L * (f - 0.5);
      return { x, y };
    }, 6, Math.max(0.0022 * L, 0.0028), ctx.lineMat);
  }
  // 옆줄
  if (!cat) {
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.31 * L, mm.x0 + 0.10 * L, f);
      return { x, y: Hh * 0.06 + Math.sin(f * Math.PI) * Hh * 0.03 };
    }, 7, Math.max(0.0012 * L, 0.0016), ctx.lineMat, 0.0008);
  }
  // 콧구멍
  if (!ctx.silhouette) {
    const nx = mm.x1 - 0.075 * L, ny = Hh * 0.16;
    for (const side of [-1, 1]) {
      const ns = new THREE.Mesh(sSphereLo(), ctx.lineMat);
      ns.scale.set(0.010 * L, 0.006 * L, 0.006 * L);
      ns.position.set(nx, ny, side * (mm.zAt(nx, ny) + 0.001 * L));
      body.add(ns);
    }
  }

  // 입 — 기본은 입술선, 이빨이 있으면 벌린 입
  const teeth = has('teeth');
  if (teeth) {
    // 어두운 입 안
    if (!ctx.silhouette) {
      const cav = new THREE.Mesh(sSphereLo(), ctx.mouthMat);
      cav.scale.set(0.045 * L, 0.085 * Hh, Ww * 0.34);
      cav.position.set(mm.x1 - 0.045 * L, -0.10 * Hh, 0);
      body.add(cav);
    }
    const sabertooth = id === 'sabertoothsalmon';
    const nT = 7;
    for (const side of [-1, 1]) {
      for (let i = 0; i < nT; i++) {
        const f = i / (nT - 1);
        const x = lerpN(mm.x1 - 0.005 * L, mm.x1 - 0.105 * L, f);
        const z = side * lerpN(Ww * 0.07, Ww * 0.24, f);
        const isFang = sabertooth && i < 2;
        const h = (isFang ? 0.085 : (id === 'snakehead' ? 0.03 : 0.045)) * L * lerpN(1.0, 0.7, f);
        const up = new THREE.Mesh(sCone4(), ctx.boneMat);
        up.scale.set(0.010 * L, h, 0.008 * L);
        up.rotation.z = Math.PI;
        up.position.set(x, -0.055 * Hh - h * 0.42, z);
        body.add(up);
        const lo = new THREE.Mesh(sCone4(), ctx.boneMat);
        const h2 = (isFang ? 0.07 : (id === 'snakehead' ? 0.024 : 0.036)) * L * lerpN(1.0, 0.7, f);
        lo.scale.set(0.009 * L, h2, 0.007 * L);
        lo.position.set(x - 0.004 * L, -0.145 * Hh + h2 * 0.42, z * 0.92);
        body.add(lo);
      }
    }
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.005 * L, mm.x1 - 0.11 * L, f);
      return { x, y: -0.045 * Hh - Math.sin(f * Math.PI) * 0.02 * Hh };
    }, 4, Math.max(0.0022 * L, 0.0028), ctx.mouthMat);
  } else if (has('beak')) {
    // 앵무고기 — 이가 융합된 부리
    const beakMat = ctx.silhouette ? bodyMat : mat(shade(m.belly || '#eaf4f6', 0.96), { roughness: 0.45, metalness: 0.1 });
    const ub = ctx.fin([[0.16, -0.2], [0.20, 0.12], [0.08, 0.42], [-0.34, 0.34], [-0.20, -0.2]], beakMat, { thickness: 0.03 * L, radial: 'left' });
    ub.position.set(mm.x1 - 0.055 * L, -0.03 * Hh, 0);
    ub.scale.set(L * 0.115, Hh * 0.30, 1);
    body.add(ub);
    const lb = ctx.fin([[0.10, 0.2], [0.14, -0.08], [0.02, -0.40], [-0.34, -0.24], [-0.16, 0.2]], beakMat, { thickness: 0.026 * L, radial: 'left' });
    lb.position.set(mm.x1 - 0.060 * L, -0.125 * Hh, 0);
    lb.scale.set(L * 0.095, Hh * 0.24, 1);
    body.add(lb);
    anims.push((tt) => { lb.rotation.z = Math.sin(tt * 1.5) * 0.05 - 0.03; });
  } else if (has('snout')) {
    // 나비고기 — 길게 뻗은 주둥이
    const tip = mm.x1 + 0.09 * L;
    const curve = curveFrom([[mm.x1 - 0.05 * L, -0.04 * Hh, 0], [mm.x1 + 0.02 * L, -0.08 * Hh, 0], [tip, -0.14 * Hh, 0]]);
    const sn = new THREE.Mesh(curveTubeGeom(curve, {
      segs: 8, radial: 12,
      ryFn: (s) => Hh * 0.16 * (1 - 0.62 * s), rzFn: (s) => Ww * 0.22 * (1 - 0.6 * s), capEnd: true,
    }), bodyMat);
    body.add(sn);
    ctx.sideLine((f) => {
      const x = lerpN(tip, mm.x1 - 0.16 * L, f * 0.8);
      const y = -0.14 * Hh - Math.sin(f * Math.PI * 0.5) * 0.07 * Hh - f * 0.02 * Hh;
      return { x, y };
    }, 4, Math.max(0.002 * L, 0.0024), ctx.mouthMat);
  } else if (cat) {
    // 메기 — 넓고 둥근 입
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.02 * L, mm.x1 - 0.19 * L, f);
      return { x, y: -0.06 * Hh - Math.sin(f * Math.PI) * 0.05 * Hh + f * 0.06 * Hh };
    }, 5, Math.max(0.0026 * L, 0.0032), ctx.mouthMat);
  } else {
    // 기본 입술선 — 주둥이 끝에서 뒤·아래로 살짝 휘는 선
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.004 * L, mm.x1 - 0.125 * L, f);
      const y = lerpN(-0.035 * Hh, -0.115 * Hh, f) + Math.sin(f * Math.PI) * 0.018 * Hh;
      return { x, y };
    }, 4, Math.max(0.0024 * L, 0.003), ctx.mouthMat);
  }

  /* ── 수염 ── */
  const barbelMat = ctx.silhouette ? bodyMat : mat(shade(m.color, 0.72), { roughness: 0.6 });
  if (has('whiskers')) {
    if (cat) {
      for (const side of [-1, 1]) {
        ctx.barbel([
          [mm.x1 - 0.095 * L, -0.06 * Hh, side * Ww * 0.30],
          [mm.x1 + 0.00 * L, -0.16 * Hh, side * Ww * 0.62],
          [mm.x1 - 0.10 * L, -0.36 * Hh, side * Ww * 0.95],
          [mm.x1 - 0.30 * L, -0.44 * Hh, side * Ww * 1.00],
        ], 0.014 * L, 0.0025 * L, barbelMat, { sway: 0.10, speed: 1.5, phase: side });
        ctx.barbel([
          [mm.x1 - 0.15 * L, -0.22 * Hh, side * Ww * 0.24],
          [mm.x1 - 0.06 * L, -0.44 * Hh, side * Ww * 0.40],
          [mm.x1 - 0.20 * L, -0.62 * Hh, side * Ww * 0.52],
        ], 0.010 * L, 0.0022 * L, barbelMat, { sway: 0.10, speed: 1.8, phase: side + 1.3 });
      }
    } else if (id === 'arowana' || id === 'galaxyarowana') {
      for (const side of [-1, 1]) {
        ctx.barbel([
          [mm.x1 - 0.07 * L, -0.16 * Hh, side * Ww * 0.22],
          [mm.x1 + 0.03 * L, -0.10 * Hh, side * Ww * 0.26],
          [mm.x1 + 0.11 * L, 0.06 * Hh, side * Ww * 0.24],
        ], 0.010 * L, 0.002 * L, barbelMat, { sway: 0.09, speed: 1.9, phase: side });
      }
    } else {
      // 잉어·붕어 등 — 입꼬리의 짧은 수염
      for (const side of [-1, 1]) {
        ctx.barbel([
          [mm.x1 - 0.115 * L, -0.10 * Hh, side * Ww * 0.24],
          [mm.x1 - 0.07 * L, -0.17 * Hh, side * Ww * 0.32],
          [mm.x1 - 0.065 * L, -0.27 * Hh, side * Ww * 0.34],
        ], 0.008 * L, 0.002 * L, barbelMat, { sway: 0.08, speed: 1.8, phase: side });
      }
    }
  }

  ctx.swimSpeed = 2.25;
  ctx.heavy = false;
  ctx.noseX = mm.x1 + 0.02 * L;
}

/* ────────────────────────────── 길쭉한 어류 (kind 'long') ────────────────────────────── */
function buildLongKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const sturgeon = id.includes('sturgeon');
  const billfish = has('bill') && !sturgeon;
  const pike = id === 'pike';
  const arowana = id === 'arowana' || id === 'galaxyarowana';
  const lungfish = id === 'ancientlungfish';
  const mm = bodyMetrics({
    L: L * 0.96, H: Hh, W: Ww, x0: -0.465 * L, x1: sturgeon ? 0.50 * L : 0.475 * L,
    peak: 0.585, ped: lungfish ? 0.30 : 0.10,
    backPow: 1.32, nosePow: sturgeon ? 1.45 : 2.0, noseExp: sturgeon ? 0.78 : 0.62,
    belly: 0.93, back: 1.03,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 32, radial: 22 }), bodyMat));

  // 꼬리
  const tailK = billfish ? 'crescent' : sturgeon ? 'hetero' : (V2_TAILS[m.tail] ? m.tail : 'fork');
  const tS = Math.min(ctx.tailSize, 1.4);
  const tail = ctx.fin(V2_TAILS[tailK], tailK === 'crescent' || tailK === 'hetero' ? finMat : finSoft, {
    thickness: Math.max(0.010, L * 0.011), radial: 'left', corners: [3, 9],
  });
  tail.scale.set(L * (tailK === 'crescent' ? 0.21 : 0.18) * tS, Hh * (tailK === 'crescent' ? 0.78 : 0.72) * tS, 1);
  tail.position.set(mm.x0 + L * 0.012, 0, 0);
  anims.push((tt) => { tail.rotation.y = Math.sin(tt * 2.5 + 0.4) * 0.34; });

  // 등지느러미
  const dKind = m.dorsal && V2_DORSAL[m.dorsal] ? m.dorsal : 'small';
  {
    let sx = L * 0.17, sy = Hh * 0.72, cx = -0.02 * L, matD = finMat, kindD = dKind;
    if (billfish) {
      if (id === 'sailfish') { kindD = 'sail'; sx = L * 0.46; sy = Hh * 1.75; cx = 0.02 * L; }
      else { kindD = 'sail'; sx = L * 0.34; sy = Hh * 1.05; cx = 0.0; }
    } else if (arowana) { kindD = 'ribbon'; sx = L * 0.42; sy = Hh * 0.62; cx = -0.14 * L; }
    else if (pike) { sx = L * 0.18; sy = Hh * 0.78; cx = -0.26 * L; }
    else if (sturgeon) { kindD = 'shark'; sx = L * 0.15; sy = Hh * 0.72; cx = -0.24 * L; }
    else if (lungfish) { kindD = 'ribbon'; sx = L * 0.40; sy = Hh * 0.48; cx = -0.16 * L; }
    const dm = ctx.fin(V2_DORSAL[kindD], matD, { thickness: Math.max(0.010, L * 0.012), radial: 'up', corners: kindD === 'shark' ? [3] : [] });
    dm.scale.set(sx, sy, 1);
    const yb = Math.min(mm.top(cx + 0.15 * sx), mm.top(cx), mm.top(cx - 0.85 * sx));
    dm.position.set(cx, yb + sy * 0.03, 0);
    anims.push((tt) => { dm.rotation.z = Math.sin(tt * 1.9 + 0.5) * 0.03; });
  }
  // 뒷지느러미
  {
    let sx = L * 0.15, sy = Hh * 0.52, cx = -0.26 * L, kindD = 'hump';
    if (arowana) { sx = L * 0.40; sy = Hh * 0.55; cx = -0.16 * L; kindD = 'ribbon'; }
    else if (pike) { sx = L * 0.17; sy = Hh * 0.62; cx = -0.28 * L; kindD = 'small'; }
    else if (billfish) { sx = L * 0.10; sy = Hh * 0.40; cx = -0.24 * L; kindD = 'small'; }
    else if (lungfish) { sx = L * 0.34; sy = Hh * 0.40; cx = -0.20 * L; }
    const am = ctx.fin(V2_DORSAL[kindD], finSoft, { thickness: Math.max(0.009, L * 0.010), radial: 'up' });
    am.scale.set(sx, -sy, 1);
    const yb = Math.max(mm.bot(cx + 0.12 * sx), mm.bot(cx), mm.bot(cx - 0.7 * sx));
    am.position.set(cx, yb - sy * 0.03, 0);
    anims.push((tt) => { am.rotation.z = Math.sin(tt * 2.1 + 1.1) * 0.04; });
  }
  // 가슴지느러미
  {
    const px = 0.15 * L, py = -0.10 * Hh;
    const pz = mm.zAt(px, py) - 0.006 * L;
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT, finSoft, { thickness: Math.max(0.008, L * 0.008), radial: 'left' });
      const sc = billfish ? 1.1 : 0.85;
      pm.scale.set(L * 0.14 * sc, Hh * 0.52 * sc, 1);
      pm.position.set(px, py, side * pz);
      pm.rotation.y = side * 0.52;
      pm.rotation.z = 0.15;
      body.add(pm);
      anims.push((tt) => { pm.rotation.y = side * 0.52 + Math.sin(tt * 2.6 + side * 1.1) * 0.16; });
    }
  }
  // 배지느러미
  {
    const px = billfish ? 0.10 * L : 0.0;
    const py = mm.bot(px) + 0.012 * Hh;
    for (const side of [-1, 1]) {
      const pv = ctx.fin(V2_PELV, finSoft, { thickness: Math.max(0.007, L * 0.008), radial: 'left' });
      const sc = billfish ? 1.55 : 0.75;
      pv.scale.set(L * 0.11 * sc, Hh * 0.34 * sc, 1);
      pv.position.set(px, py, side * Ww * 0.20);
      pv.rotation.y = side * 0.24;
      body.add(pv);
      anims.push((tt) => { pv.rotation.z = Math.sin(tt * 2.4 + side) * 0.07; });
    }
  }

  /* ── 주둥이·특수 구조 ── */
  let eyeX = mm.x1 - 0.14 * L;
  if (billfish) {
    // 창처럼 긴 주둥이(로스트럼)
    const billLen = L * 0.34;
    const bx = mm.x1 - 0.03 * L;
    const curve = curveFrom([[bx, -0.02 * Hh, 0], [bx + billLen * 0.5, -0.01 * Hh, 0], [bx + billLen, 0.0, 0]]);
    const bill = new THREE.Mesh(curveTubeGeom(curve, {
      segs: 10, radial: 10,
      ryFn: (s) => Hh * 0.16 * (1 - 0.82 * s), rzFn: (s) => Ww * 0.26 * (1 - 0.86 * s), capEnd: true,
    }), bodyMat);
    body.add(bill);
    ctx.sideLine((f) => {
      const x = lerpN(bx + billLen, mm.x1 - 0.16 * L, f);
      return { x, y: -0.035 * Hh - Math.sin(Math.min(1, f * 3) * Math.PI * 0.5) * 0.02 * Hh + f * 0.02 * Hh };
    }, 4, Math.max(0.0022 * L, 0.0026), ctx.mouthMat);
    ctx.noseX = bx + billLen;
  } else if (sturgeon) {
    // 철갑상어 — 위로 살짝 들린 뾰족한 주둥이 + 아래로 늘어진 4개의 수염 + 골판 3줄
    const curve = curveFrom([[mm.x1 - 0.08 * L, 0, 0], [mm.x1 + 0.03 * L, 0.015 * Hh, 0], [mm.x1 + 0.11 * L, 0.06 * Hh, 0]]);
    const sn = new THREE.Mesh(curveTubeGeom(curve, {
      segs: 8, radial: 14,
      ryFn: (s) => Hh * 0.42 * (1 - 0.78 * s), rzFn: (s) => Ww * 0.46 * (1 - 0.72 * s), capEnd: true,
    }), bodyMat);
    body.add(sn);
    const barbMat = ctx.silhouette ? bodyMat : mat(shade(m.color, 0.72), { roughness: 0.6 });
    for (const side of [-1, 1]) {
      for (const dx of [0.0, 0.035]) {
        ctx.barbel([
          [mm.x1 + 0.03 * L - dx * L, -0.12 * Hh, side * Ww * 0.14],
          [mm.x1 + 0.04 * L - dx * L, -0.26 * Hh, side * Ww * 0.22],
          [mm.x1 + 0.02 * L - dx * L, -0.36 * Hh, side * Ww * 0.24],
        ], 0.008 * L, 0.002 * L, barbMat, { sway: 0.08, speed: 1.6, phase: side + dx * 30 });
      }
    }
    // 골판 — 등 한 줄, 옆 두 줄
    if (!ctx.silhouette) {
      const plateMat = mat(shade(m.belly || m.color, 0.92), { roughness: 0.4, metalness: 0.25 });
      for (let i = 0; i < 11; i++) {
        const f = i / 10;
        const x = lerpN(mm.x1 - 0.16 * L, mm.x0 + 0.10 * L, f);
        if (mm.top(x) < 0.01 * Hh) continue;
        const sc = lerpN(1.0, 0.55, f);
        const topP = new THREE.Mesh(sCone4(), plateMat);
        topP.scale.set(0.032 * L * sc, 0.075 * Hh * sc, 0.016 * L * sc);
        topP.position.set(x, mm.top(x) - 0.01 * Hh, 0);
        topP.rotation.z = -0.15;
        body.add(topP);
        for (const side of [-1, 1]) {
          const sdP = new THREE.Mesh(sCone4(), plateMat);
          sdP.scale.set(0.032 * L * sc, 0.070 * Hh * sc, 0.014 * L * sc);
          sdP.position.set(x, Hh * 0.05, side * mm.halfW(x) * 0.96);
          sdP.rotation.x = side * (Math.PI / 2 - 0.15);
          body.add(sdP);
        }
      }
      ctx.sideLine((f) => {
        const x = lerpN(mm.x1 - 0.14 * L, mm.x1 - 0.28 * L, f);
        return { x, y: -0.12 * Hh - Math.sin(f * Math.PI) * 0.03 * Hh };
      }, 4, Math.max(0.0024 * L, 0.003), ctx.mouthMat);
    }
    ctx.noseX = mm.x1 + 0.11 * L;
  } else if (pike) {
    // 강꼬치 — 오리주둥이처럼 납작하게 뻗은 입 + 이빨
    const curve = curveFrom([[mm.x1 - 0.06 * L, 0, 0], [mm.x1 + 0.05 * L, -0.01 * Hh, 0], [mm.x1 + 0.10 * L, -0.03 * Hh, 0]]);
    const sn = new THREE.Mesh(curveTubeGeom(curve, {
      segs: 8, radial: 12,
      ryFn: (s) => Hh * 0.30 * (1 - 0.52 * s), rzFn: (s) => Ww * 0.52 * (1 - 0.40 * s), capEnd: true,
    }), bodyMat);
    body.add(sn);
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 + 0.09 * L, mm.x1 - 0.22 * L, f);
      return { x, y: -0.06 * Hh - Math.sin(f * Math.PI * 0.8) * 0.05 * Hh };
    }, 5, Math.max(0.0024 * L, 0.003), ctx.mouthMat);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = lerpN(mm.x1 + 0.06 * L, mm.x1 - 0.02 * L, i / 4);
        const t = new THREE.Mesh(sCone4(), ctx.boneMat);
        t.scale.set(0.008 * L, 0.04 * L, 0.006 * L);
        t.rotation.z = Math.PI;
        t.position.set(x, -0.10 * Hh, side * Ww * 0.22);
        body.add(t);
      }
    }
    ctx.noseX = mm.x1 + 0.10 * L;
  } else if (lungfish) {
    // 고대폐어 — 뱀장어처럼 이어지는 꼬리지느러미
    const t2 = ctx.fin(V2_TAILS.spear, finSoft, { thickness: 0.009, radial: 'left' });
    t2.scale.set(L * 0.10, Hh * 0.42, 1);
    t2.position.set(mm.x0 - L * 0.005, 0, 0);
    body.add(t2);
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.01 * L, mm.x1 - 0.14 * L, f);
      return { x, y: -0.04 * Hh - Math.sin(f * Math.PI) * 0.03 * Hh };
    }, 4, Math.max(0.0024 * L, 0.003), ctx.mouthMat);
    const barbMat = ctx.silhouette ? bodyMat : mat(shade(m.color, 0.72), { roughness: 0.6 });
    for (const side of [-1, 1]) {
      ctx.barbel([
        [mm.x1 - 0.07 * L, -0.14 * Hh, side * Ww * 0.24],
        [mm.x1 - 0.01 * L, -0.24 * Hh, side * Ww * 0.40],
        [mm.x1 - 0.04 * L, -0.36 * Hh, side * Ww * 0.46],
      ], 0.008 * L, 0.002 * L, barbMat, { sway: 0.09, speed: 1.7, phase: side });
    }
    ctx.noseX = mm.x1;
  } else {
    // 아로와나 등
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.004 * L, mm.x1 - 0.15 * L, f);
      return { x, y: lerpN(0.02 * Hh, -0.10 * Hh, f) + Math.sin(f * Math.PI) * 0.03 * Hh };
    }, 5, Math.max(0.0026 * L, 0.0032), ctx.mouthMat);
    ctx.noseX = mm.x1;
  }

  // 눈
  if (sturgeon) eyeX = mm.x1 - 0.20 * L;
  else if (pike) eyeX = mm.x1 - 0.17 * L;
  else if (arowana) eyeX = mm.x1 - 0.115 * L;
  const eyeR = Math.max(0.012 * L, Math.min(0.042 * L, Hh * 0.10)) * (m.eyes || 1) * (sturgeon ? 0.72 : 1);
  const eyeY = Hh * 0.12;
  ctx.addEye(eyeX, eyeY, mm.zAt(eyeX, eyeY), eyeR);

  // 아가미 덮개
  {
    const xg = sturgeon ? mm.x1 - 0.27 * L : eyeX - 0.07 * L;
    const rTop = mm.top(xg) * 0.68, rBot = mm.bot(xg) * 0.68;
    ctx.sideLine((f) => {
      const y = lerpN(rTop, rBot, f);
      const x = xg - Math.sin(f * Math.PI) * 0.035 * L + 0.01 * L * (f - 0.5);
      return { x, y };
    }, 6, Math.max(0.0022 * L, 0.0028), ctx.lineMat);
  }
  // 옆줄
  ctx.sideLine((f) => {
    const x = lerpN(mm.x1 - 0.34 * L, mm.x0 + 0.10 * L, f);
    return { x, y: Hh * 0.07 + Math.sin(f * Math.PI) * Hh * 0.02 };
  }, 7, Math.max(0.0012 * L, 0.0016), ctx.lineMat, 0.0008);

  ctx.swimSpeed = 2.0;
  ctx.heavy = false;
}

/* ────────────────────────────── 장어류 (kind 'eel') ────────────────────────────── */
function buildEelKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const loach = id === 'loach';
  const TH = loach ? Hh * 1.0 : Hh * 1.15, TW = loach ? Ww * 1.0 : Ww * 1.1;
  const pts = [];
  const nC = 7;
  for (let i = 0; i < nC; i++) {
    const s = i / (nC - 1);
    const x = lerpN(-0.47 * L, 0.45 * L, s);
    const y = Math.sin(s * Math.PI * 2.4 + 0.4) * Hh * (loach ? 0.10 : 0.22);
    pts.push([x, y, 0]);
  }
  const curve = curveFrom(pts);
  const girth = loach
    ? (s) => (s < 0.16 ? 0.10 + 0.82 * Math.pow(s / 0.16, 0.7) : s < 0.82 ? 1.0 : 1.0 - 0.42 * Math.pow((s - 0.82) / 0.18, 1.4))
    : (s) => {
      if (s < 0.24) return 0.04 + 0.95 * Math.pow(Math.sin((s / 0.24) * Math.PI * 0.5), 0.72);
      if (s < 0.80) return 0.99 + 0.03 * Math.sin(((s - 0.24) / 0.56) * Math.PI);
      const k = (s - 0.80) / 0.20;
      return 1.02 - 0.60 * Math.pow(k, 1.5);
    };
  const ryF = (s) => TH * 0.5 * girth(s) * (loach ? 1.0 : 1.04);
  const rzF = (s) => TW * 0.5 * girth(s);
  const bodyMesh = new THREE.Mesh(curveTubeGeom(curve, { segs: 40, radial: 16, ryFn: ryF, rzFn: rzF, capStart: true, capEnd: true }), bodyMat);
  body.add(bodyMesh);

  // 등·뒷지느러미 — 꼬리까지 이어지는 융합 지느러미
  if (!loach) {
    const dFin = new THREE.Mesh(ribbonFinGeom(curve, {
      s0: 0.36, s1: 0.99, segs: 32,
      baseAt: (s) => ryF(s) * 0.88,
      tipAt: (s) => ryF(s) + TH * (0.16 + 0.26 * Math.sin(Math.min(1, (s - 0.36) / 0.64) * Math.PI)) * (1 - 0.62 * Math.max(0, (s - 0.86) / 0.13)),
    }), finMat);
    body.add(dFin);
    const aFin = new THREE.Mesh(ribbonFinGeom(curve, {
      s0: 0.46, s1: 0.99, segs: 28,
      baseAt: (s) => -ryF(s) * 0.88,
      tipAt: (s) => -(ryF(s) + TH * (0.12 + 0.20 * Math.sin(Math.min(1, (s - 0.46) / 0.54) * Math.PI)) * (1 - 0.58 * Math.max(0, (s - 0.86) / 0.13))),
    }), finSoft);
    body.add(aFin);
  } else {
    // 미꾸라지 — 짧은 등지느러미 하나
    const fr = curveFrame(curve, 0.52);
    const dm = ctx.fin(V2_DORSAL.small, finSoft, { thickness: 0.008, radial: 'up' });
    dm.scale.set(L * 0.11, TH * 0.68, 1);
    dm.position.set(fr.P.x, fr.P.y + ryF(0.52) * 0.50, 0);
    body.add(dm);
  }
  // 가슴지느러미
  {
    const fr = curveFrame(curve, 0.80);
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT, finSoft, { thickness: 0.007, radial: 'left' });
      const sc = loach ? 0.5 : 0.62;
      pm.scale.set(L * (loach ? 0.07 : 0.09), TH * 0.62 * sc * 2, 1);
      pm.position.set(fr.P.x - 0.01 * L, fr.P.y - ryF(0.80) * 0.25, side * rzF(0.80) * 0.86);
      pm.rotation.y = side * 0.55;
      pm.rotation.z = 0.2;
      body.add(pm);
      anims.push((tt) => { pm.rotation.y = side * 0.55 + Math.sin(tt * 2.7 + side) * 0.16; });
    }
  }
  // 머리 끝(주둥이) — 작은 입선·눈·콧구멍
  const headS = 0.93;
  const hp = curveFrame(curve, headS);
  const headX = hp.P.x;
  const eyeR = Math.max(0.010 * L, TH * 0.13);
  {
    const ex = headX - 0.025 * L, ey = hp.P.y + ryF(headS) * 0.36;
    ctx.addEye(ex, ey, rzF(headS) * 0.80, eyeR);
    ctx.sideLine((f) => {
      const x = lerpN(curveFrame(curve, 1).P.x - 0.005 * L, headX - 0.075 * L, f);
      const y = hp.P.y - ryF(1) * 0.22 - Math.sin(f * Math.PI * 0.9) * TH * 0.08;
      return { x, y };
    }, 4, Math.max(0.0022 * L, 0.0028), ctx.mouthMat);
    // 아가미 구멍
    const gx = headX - 0.085 * L, gy = hp.P.y - ryF(0.86) * 0.15;
    for (const side of [-1, 1]) {
      const g = new THREE.Mesh(sSphereLo(), ctx.lineMat);
      g.scale.set(0.012 * L, TH * 0.20, 0.006 * L);
      g.position.set(gx, gy, side * rzF(0.86) * 0.92);
      body.add(g);
    }
  }
  if (loach) {
    // 미꾸라지 수염 5쌍
    const barbMat = ctx.silhouette ? bodyMat : mat(shade(m.color, 0.7), { roughness: 0.6 });
    const tipP = curveFrame(curve, 1).P;
    for (const side of [-1, 1]) {
      ctx.barbel([
        [tipP.x - 0.02 * L, tipP.y - TH * 0.12, side * TW * 0.18],
        [tipP.x + 0.03 * L, tipP.y - TH * 0.26, side * TW * 0.30],
        [tipP.x + 0.045 * L, tipP.y - TH * 0.44, side * TW * 0.36],
      ], 0.007 * L, 0.0018 * L, barbMat, { sway: 0.10, speed: 1.9, phase: side });
      ctx.barbel([
        [tipP.x - 0.035 * L, tipP.y - TH * 0.26, side * TW * 0.22],
        [tipP.x + 0.01 * L, tipP.y - TH * 0.40, side * TW * 0.36],
        [tipP.x + 0.00 * L, tipP.y - TH * 0.56, side * TW * 0.44],
      ], 0.006 * L, 0.0016 * L, barbMat, { sway: 0.10, speed: 2.1, phase: side + 1 });
      ctx.barbel([
        [tipP.x - 0.05 * L, tipP.y - TH * 0.34, side * TW * 0.16],
        [tipP.x - 0.02 * L, tipP.y - TH * 0.46, side * TW * 0.24],
      ], 0.005 * L, 0.0015 * L, barbMat, { sway: 0.08, speed: 2.0, phase: side + 2 });
    }
    // 꼬리 둥글게
    const tEnd = curveFrame(curve, 1);
    const tail = ctx.fin(V2_TAILS.round, finSoft, { thickness: 0.008, radial: 'left' });
    tail.scale.set(L * 0.06, TH * 0.9, 1);
    tail.position.set(curveFrame(curve, 0.0).P.x + 0.01 * L, curveFrame(curve, 0.0).P.y, 0);
    body.add(tail);
    anims.push((tt) => { tail.rotation.y = Math.sin(tt * 3.0 + 0.3) * 0.3; });
  }

  anims.push((tt) => { body.rotation.y = Math.sin(tt * 3.0) * 0.06; });
  ctx.swimSpeed = loach ? 2.6 : 2.1;
  ctx.heavy = false;
  ctx.noDefaultAnim = true;
  ctx.noseX = curveFrame(curve, 1).P.x;
}

/* ────────────────────────────── 가오리·가자미 (kind 'ray') ────────────────────────────── */
function rayDiscGeom({ L, W, H, xRear, xFront, edgePow = 0.72, sweep = 0.14, thickness = 1 }) {
  const N = 20, M = 14, cols = 2 * M + 1;
  const halfW = W * 0.5;
  const wShape = (t) => {
    if (t <= 0 || t >= 1) return 0;
    const p = 0.58;
    if (t < p) return Math.pow(Math.sin((t / p) * Math.PI * 0.5), 1.16);
    const u = (t - p) / (1 - p);
    return Math.pow(Math.max(0, 1 - Math.pow(u, 2.2)), 0.52);
  };
  const girthT = (t) => Math.pow(Math.max(0, Math.sin(Math.PI * clamp01(t))), 0.55);
  const sample = (t, s) => {
    const ws = wShape(t);
    const shift = -sweep * L * Math.pow(Math.abs(s), 1.5) * (0.35 + 0.65 * t);
    const x = lerpN(xRear, xFront, t) + shift;
    const z = s * halfW * ws;
    const h = H * 0.5 * thickness * girthT(t) * Math.pow(Math.max(0, 1 - s * s), 0.68);
    return { x, z, h };
  };
  const pos = [], uv = [], idx = [], wgt = [], pha = [];
  const pushLayer = (sign, vBase, vSpan) => {
    const start = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      for (let j = 0; j < cols; j++) {
        const s = -1 + 2 * (j / (cols - 1));
        const q = sample(t, s);
        pos.push(q.x, sign * q.h, q.z);
        uv.push(0.04 + 0.92 * t, vBase + vSpan * Math.abs(s));
        wgt.push(Math.pow(Math.abs(s), 1.5) * (0.08 + 0.92 * Math.abs(Math.sin(Math.PI * Math.pow(Math.max(t, 1e-4), 0.84)))));
        pha.push(Math.abs(s) * 2.7 + t * 1.2);
      }
    }
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = start + i * cols + j, b = start + (i + 1) * cols + j, c = a + 1, d = b + 1;
        if (sign > 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
  };
  pushLayer(1, 0.97, -0.55);
  pushLayer(-1, 0.16, -0.12);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData = { wgt, pha, base: new Float32Array(pos) };
  return { g, sample, girthT };
}

function buildRayKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const flounder = id === 'flounder';
  const manta = id === 'manta';
  const xRear = flounder ? -0.42 * L : -0.30 * L;
  const xFront = flounder ? 0.46 * L : 0.48 * L;
  const disc = rayDiscGeom({
    L, W: Ww * (flounder ? 1 : (manta ? 0.94 : 0.88)), H: Hh, xRear, xFront,
    edgePow: flounder ? 0.60 : (manta ? 0.52 : 0.74),
    sweep: flounder ? 0.0 : (manta ? 0.09 : 0.13),
    thickness: flounder ? 1.5 : (manta ? 0.98 : 1.12),
  });
  const discMesh = new THREE.Mesh(disc.g, bodyMat);
  discMesh.userData.noMerge = true;
  body.add(discMesh);
  // 가자미 — 몸 가장자리를 두르는 지느러미 띠
  if (flounder) {
    const fr = rayDiscGeom({ L, W: Ww * 1.10, H: Hh * 1.1, xRear: xRear - 0.02 * L, xFront: xFront + 0.02 * L, edgePow: 1.25, sweep: 0, thickness: 0.35 });
    const fringe = new THREE.Mesh(fr.g, finMat);
    fringe.position.y = -0.012 * L;
    body.add(fringe);
  }
  // 지느러미 날갯짓 — 꼭짓점을 직접 흔든다
  const posAttr = disc.g.attributes.position;
  const { base: baseArr, wgt, pha } = disc.g.userData;
  const amp = flounder ? Hh * 0.10 : Hh * (manta ? 1.05 : 0.92);
  ctx.onUpdate = (tt) => {
    for (let i = 0; i < wgt.length; i++) {
      posAttr.array[i * 3 + 1] = baseArr[i * 3 + 1] + Math.sin(tt * 1.9 - pha[i]) * amp * wgt[i];
    }
    posAttr.needsUpdate = true;
    disc.g.computeVertexNormals();
    body.position.y = Math.sin(tt * 0.62) * Hh * 0.06;
    body.rotation.x = Math.sin(tt * 0.8) * 0.035;
  };

  // 꼬리
  if (flounder) {
    const tail = ctx.fin(V2_TAILS.fan, finSoft, { thickness: 0.010, radial: 'left' });
    tail.scale.set(L * 0.17, L * 0.17, 1);
    tail.position.set(xRear + L * 0.035, 0, 0);
    anims.push((tt) => { tail.rotation.y = Math.sin(tt * 2.4) * 0.30; });
  } else {
    const tailLen = L * (manta ? 0.40 : 0.56);
    const r0 = Math.max(0.018 * L, Ww * 0.035), r1 = 0.0025 * L;
    const tailPivot = new THREE.Group();
    tailPivot.position.set(xRear + 0.02 * L, 0, 0);
    body.add(tailPivot);
    const tCurve = curveFrom([[0, 0, 0], [-tailLen * 0.32, 0.012 * L, 0], [-tailLen * 0.68, 0.035 * L, 0], [-tailLen, 0.075 * L, 0]]);
    const tm = new THREE.Mesh(curveTubeGeom(tCurve, {
      segs: 18, radial: 8,
      ryFn: (s) => lerpN(r0, r1, Math.pow(s, 0.8)), rzFn: (s) => lerpN(r0, r1, Math.pow(s, 0.8)), capEnd: true,
    }), bodyMat);
    tailPivot.add(tm);
    anims.push((tt) => { tailPivot.rotation.y = Math.sin(tt * 1.6 + 0.3) * 0.24; });
    // 꼬리 가시
    if (has('tailwhip') && !ctx.silhouette) {
      const sting = new THREE.Mesh(sCone(), mat('#e8dcc0', { roughness: 0.5 }));
      sting.scale.set(0.018 * L, 0.10 * L, 0.012 * L);
      sting.rotation.z = 0.85;
      sting.position.set(-tailLen * 0.32, 0.035 * L, 0);
      tailPivot.add(sting);
      // 꼬리 자루 작은 등지느러미
      const df = ctx.fin(V2_DORSAL.hump, finSoft, { thickness: 0.007, radial: 'up' });
      df.scale.set(L * 0.09, Hh * 0.55, 1);
      df.position.set(xRear + 0.03 * L, Hh * 0.06, 0);
      body.add(df);
    }
  }
  // 만타가오리 머리 앞쪽의 두 뿔(세팔릭 로브)
  if (manta) {
    for (const side of [-1, 1]) {
      const cv = curveFrom([
        [xFront - 0.06 * L, -0.01 * L, side * Ww * 0.135],
        [xFront + 0.05 * L, -0.025 * L, side * Ww * 0.155],
        [xFront + 0.15 * L, -0.05 * L, side * Ww * 0.165],
      ]);
      const lobe = new THREE.Mesh(curveTubeGeom(cv, {
        segs: 8, radial: 10,
        ryFn: (s) => Hh * 0.94 * (1 - 0.68 * s), rzFn: (s) => Hh * 0.34 * (1 - 0.60 * s), capEnd: true,
      }), bodyMat);
      body.add(lobe);
    }
  }

  // 눈 — 등쪽 앞머리에 좌우 한 쌍
  const eyeR = flounder ? Math.max(0.014 * L, Hh * 0.11) : Math.max(0.011 * L, Math.min(0.034 * L, Hh * 0.15));
  if (flounder) {
    const ex1 = xFront - 0.15 * L, ez1 = Ww * 0.040;
    const ex2 = xFront - 0.205 * L, ez2 = -Ww * 0.012;
    const q1 = disc.sample((ex1 - xRear) / (xFront - xRear), ez1 / (Ww * 0.5));
    const q2 = disc.sample((ex2 - xRear) / (xFront - xRear), ez2 / (Ww * 0.5));
    ctx.addSingleEye(ex1, q1.h + eyeR * 0.25, q1.z, eyeR);
    ctx.addSingleEye(ex2, q2.h + eyeR * 0.25, -Math.abs(q2.z) * 0.1 + 0.0, eyeR * 0.9);
  } else {
    const et = manta ? 0.80 : (id === 'ray' || id === 'skate' ? 0.72 : 0.68);
    const ex = lerpN(xRear, xFront, et);
    const ez = Ww * (manta ? 0.125 : 0.062);
    const sFrac = manta ? 0.24 : 0.14;
    const q = disc.sample(et, sFrac);
    const ey = q.h + eyeR * 0.14;
    ctx.addEye(ex, ey, ez, eyeR);
    // 물구멍(분출공)
    if (!ctx.silhouette) {
      for (const side of [-1, 1]) {
        const sx = ex - 0.065 * L;
        const q2 = disc.sample((sx - xRear) / (xFront - xRear), sFrac * 1.05);
        const sp = new THREE.Mesh(sSphereLo(), ctx.lineMat);
        sp.scale.set(0.020 * L, 0.005 * L, 0.014 * L);
        sp.position.set(sx, q2.h + 0.002 * L, side * Math.abs(q2.z));
        body.add(sp);
      }
    }
  }
  // 입 — 배쪽(가자미는 눈 있는 윗면) 앞쪽의 짧은 가로선
  if (!ctx.silhouette) {
    const mp = [];
    for (let k = 0; k <= 6; k++) {
      const u = -1 + (2 * k) / 6;
      const x = xFront - 0.075 * L - 0.025 * L * u * u;
      const z = u * Ww * (flounder ? 0.06 : 0.085);
      const q = disc.sample((x - xRear) / (xFront - xRear), z / (Ww * 0.5));
      mp.push(new THREE.Vector3(x, flounder ? q.h + 0.002 * L : -q.h * 0.82 - 0.002 * L, z));
    }
    ctx.surfaceTube(mp, Math.max(0.0024 * L, 0.003), ctx.mouthMat);
  }
  // 아가미 틈 — 배쪽에 나란한 짧은 홈 5줄
  if (!ctx.silhouette && !flounder) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = xFront - 0.185 * L - i * 0.026 * L;
        const t = (x - xRear) / (xFront - xRear);
        const zIn = side * Ww * 0.075, zOut = side * Ww * 0.125;
        const q1 = disc.sample(t, zIn / (Ww * 0.5)), q2 = disc.sample(t - 0.02, zOut / (Ww * 0.5));
        if (Math.abs(q1.z) < 1e-4) continue;
        const g = new THREE.Mesh(sSphereLo(), ctx.lineMat);
        g.scale.set(0.012 * L, 0.006 * L, 0.028 * L);
        g.position.set((x + x - 0.012 * L) * 0.5, Math.min(q1.h, q2.h) * -0.82 - 0.001 * L, side * Ww * 0.10);
        body.add(g);
      }
    }
  }
  ctx.swimSpeed = flounder ? 1.6 : 1.75;
  ctx.noDefaultAnim = true;
  ctx.noseX = xFront;
}

/* ────────────────────────────── 산호 거북 (fish kind · id turtle) ────────────────────────────── */
function buildTurtleKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims } = ctx;
  const darkMat = ctx.silhouette ? bodyMat : mat(shade(m.color, 0.62), { roughness: 0.55 });
  const bellyMat = ctx.silhouette ? bodyMat : mat(m.belly || '#e6edd4', { roughness: 0.6 });
  // 등껍질(갑) — 돔형 + 배쪽 판
  const shell = new THREE.Mesh(sSphere(), bodyMat);
  shell.scale.set(L * 0.34, Hh * 0.42, Ww * 0.40);
  shell.position.set(-0.04 * L, Hh * 0.06, 0);
  body.add(shell);
  const plast = new THREE.Mesh(sSphere(), bellyMat);
  plast.scale.set(L * 0.32, Hh * 0.10, Ww * 0.36);
  plast.position.set(-0.04 * L, -Hh * 0.10, 0);
  body.add(plast);
  // 갑 가장자리 띠
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 6, 28), darkMat);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(L * 0.34, Ww * 0.40, Hh * 0.5);
  rim.position.set(-0.04 * L, -Hh * 0.02, 0);
  body.add(rim);
  // 목 + 머리
  const neckCurve = curveFrom([[0.22 * L, 0, 0], [0.33 * L, Hh * 0.03, 0], [0.42 * L, Hh * 0.02, 0]]);
  const head = new THREE.Mesh(curveTubeGeom(neckCurve, {
    segs: 10, radial: 14,
    ryFn: (s) => Hh * (0.26 - 0.04 * s), rzFn: (s) => Ww * (0.22 - 0.07 * s), capEnd: true, capStart: true,
  }), bodyMat);
  body.add(head);
  // 부리 입
  const beakC = curveFrom([[0.42 * L, Hh * 0.02, 0], [0.47 * L, Hh * 0.0, 0], [0.49 * L, -Hh * 0.04, 0]]);
  const beak = new THREE.Mesh(curveTubeGeom(beakC, {
    segs: 6, radial: 10,
    ryFn: (s) => Hh * 0.15 * (1 - 0.5 * s), rzFn: (s) => Ww * 0.12 * (1 - 0.55 * s), capEnd: true,
  }), ctx.silhouette ? bodyMat : mat('#d8d2b8', { roughness: 0.5 }));
  body.add(beak);
  const eyeR = Math.max(0.014 * L, Hh * 0.085);
  ctx.addEye(0.395 * L, Hh * 0.10, Ww * 0.15, eyeR);
  // 앞·뒤 물갈퀴 발
  const FLIP = [[0.10, 0.12], [-0.08, 0.46], [-0.52, 0.78], [-1.02, 0.72], [-0.96, 0.30], [-0.50, -0.12], [0.02, -0.16]];
  for (const side of [-1, 1]) {
    const fm = ctx.fin(FLIP, bodyMat, { thickness: 0.012 * L, radial: 'left' });
    fm.scale.set(L * 0.36, Hh * 0.88, 1);
    fm.position.set(0.19 * L, -Hh * 0.14, side * Ww * 0.30);
    fm.rotation.y = side * 1.05;
    fm.rotation.z = 0.30;
    fm.rotation.x = side * -0.10;
    body.add(fm);
    anims.push((tt) => {
      fm.rotation.z = 0.30 + Math.sin(tt * 1.5 + side * 0.4) * 0.22;
      fm.rotation.y = side * (1.05 + Math.sin(tt * 1.5 + side * 0.4 + 0.8) * 0.14);
    });
    const bm = ctx.fin(FLIP, bodyMat, { thickness: 0.010 * L, radial: 'left' });
    bm.scale.set(L * 0.20, Hh * 0.46, 1);
    bm.position.set(-0.28 * L, -Hh * 0.14, side * Ww * 0.22);
    bm.rotation.y = side * 1.15;
    bm.rotation.z = 0.42;
    body.add(bm);
    anims.push((tt) => { bm.rotation.z = 0.42 + Math.sin(tt * 1.5 + side * 0.4 + 1.3) * 0.14; });
  }
  // 짧은 꼬리
  const tail = new THREE.Mesh(sCone(), bodyMat);
  tail.scale.set(Hh * 0.10, L * 0.14, Hh * 0.10);
  tail.rotation.z = Math.PI / 2;
  tail.position.set(-0.40 * L, -Hh * 0.04, 0);
  body.add(tail);
  ctx.swimSpeed = 1.45;
  ctx.heavy = true;
  ctx.noseX = 0.49 * L;
}

/* ────────────────────────────── 아귀 (kind 'angler') ────────────────────────────── */
function buildAnglerKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const mm = bodyMetrics({
    L: L * 0.98, H: Hh, W: Ww, x0: -0.44 * L, x1: 0.485 * L,
    peak: 0.665, ped: 0.20, backPow: 0.95, nosePow: 1.55, noseExp: 0.64, belly: 1.0, back: 1.05,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 28, radial: 22 }), bodyMat));
  // 꼬리·등·뒷·가슴·배지느러미
  const tail = ctx.fin(V2_TAILS[m.tail] ? V2_TAILS[m.tail] : V2_TAILS.round, finSoft, { thickness: Math.max(0.009, L * 0.011), radial: 'left' });
  tail.scale.set(L * 0.20 * Math.min(1.4, ctx.tailSize), Hh * 0.62 * Math.min(1.4, ctx.tailSize), 1);
  tail.position.set(mm.x0 + L * 0.015, 0, 0);
  anims.push((tt) => { tail.rotation.y = Math.sin(tt * 2.3 + 0.4) * 0.32; });
  {
    const dm = ctx.fin(V2_DORSAL.hump, finMat, { thickness: 0.010 * L, radial: 'up' });
    dm.scale.set(L * 0.20, Hh * 0.62, 1);
    dm.position.set(-0.16 * L, mm.top(-0.16 * L) + 0.01 * Hh, 0);
    body.add(dm);
    const am = ctx.fin(V2_DORSAL.hump, finSoft, { thickness: 0.009 * L, radial: 'up' });
    am.scale.set(L * 0.16, -Hh * 0.46, 1);
    am.position.set(-0.18 * L, mm.bot(-0.18 * L) - 0.01 * Hh, 0);
    body.add(am);
  }
  for (const side of [-1, 1]) {
    const pm = ctx.fin(V2_PECT, finSoft, { thickness: 0.009 * L, radial: 'left' });
    pm.scale.set(L * 0.16, Hh * 0.44, 1);
    pm.position.set(0.16 * L, -0.26 * Hh, side * (mm.zAt(0.16 * L, -0.26 * Hh) - 0.01 * L));
    pm.rotation.y = side * 0.72;
    body.add(pm);
    anims.push((tt) => { pm.rotation.y = side * 0.72 + Math.sin(tt * 2.5 + side) * 0.16; });
    const pv = ctx.fin(V2_PELV, finSoft, { thickness: 0.008 * L, radial: 'left' });
    pv.scale.set(L * 0.10, Hh * 0.28, 1);
    pv.position.set(0.02 * L, mm.bot(0.02 * L), side * Ww * 0.20);
    body.add(pv);
  }
  // 벌린 입 — 어두운 입속 + 바늘 같은 이빨
  if (!ctx.silhouette) {
    const cav = new THREE.Mesh(sSphere(), ctx.mouthMat);
    cav.scale.set(L * 0.10, Hh * 0.155, Ww * 0.36);
    cav.position.set(mm.x1 - 0.125 * L, -0.13 * Hh, 0);
    body.add(cav);
    // 입술선
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.005 * L, mm.x1 - 0.26 * L, f);
      return { x, y: 0.02 * Hh - Math.sin(f * Math.PI * 0.62) * 0.22 * Hh };
    }, 6, Math.max(0.0028 * L, 0.0034), ctx.mouthMat);
    ctx.sideLine((f) => {
      const x = lerpN(mm.x1 - 0.01 * L, mm.x1 - 0.25 * L, f);
      return { x, y: -0.14 * Hh - Math.sin(f * Math.PI * 0.62) * 0.22 * Hh - f * 0.04 * Hh };
    }, 6, Math.max(0.0028 * L, 0.0034), ctx.mouthMat);
    const nT = 8;
    for (const side of [-1, 1]) {
      for (let i = 0; i < nT; i++) {
        const f = i / (nT - 1);
        const x = lerpN(mm.x1 - 0.03 * L, mm.x1 - 0.24 * L, f);
        const z = side * lerpN(Ww * 0.16, Ww * 0.34, f);
        const hUp = L * lerpN(0.115, 0.06, f);
        const up = new THREE.Mesh(sCone4(), ctx.boneMat);
        up.scale.set(0.011 * L, hUp, 0.008 * L);
        up.rotation.z = Math.PI - 0.25;
        up.position.set(x - 0.012 * L, lerpN(0.0, -0.22, f) * Hh - hUp * 0.42, z);
        body.add(up);
        const hLo = L * lerpN(0.08, 0.045, f);
        const lo = new THREE.Mesh(sCone4(), ctx.boneMat);
        lo.scale.set(0.010 * L, hLo, 0.007 * L);
        lo.rotation.z = 0.25;
        lo.position.set(x - 0.016 * L, lerpN(-0.14, -0.34, f) * Hh + hLo * 0.42, z * 0.92);
        body.add(lo);
      }
    }
  }
  // 눈 — 작고 머리 위쪽
  const eyeR = Math.max(0.012 * L, Hh * 0.062);
  ctx.addEye(0.30 * L, 0.15 * Hh, mm.zAt(0.30 * L, 0.15 * Hh), eyeR);
  // 유인 돌기(발광 미끼) 또는 등 가시
  if (has('lure') && !ctx.silhouette) {
    const stalkPts = [
      new THREE.Vector3(0.18 * L, mm.top(0.18 * L) * 0.94, 0),
      new THREE.Vector3(0.22 * L, Hh * 0.72, 0),
      new THREE.Vector3(0.34 * L, Hh * 0.86, 0),
      new THREE.Vector3(0.44 * L, Hh * 0.74, 0),
    ];
    const stalk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stalkPts), 12, 0.012 * L, 6, false), mat(shade(m.color, 0.72)));
    body.add(stalk);
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xd8fffa, emissive: 0x8affea, emissiveIntensity: 2.4, roughness: 0.3 });
    const bulb = new THREE.Mesh(sSphereLo(), bulbMat);
    bulb.scale.setScalar(0.05 * L);
    bulb.position.copy(stalkPts[3]);
    body.add(bulb);
    anims.push((tt) => { bulb.scale.setScalar(0.045 * L + Math.sin(tt * 3) * 0.008 * L); });
  }
  if (has('spines')) {
    for (let i = 0; i < 7; i++) {
      const x = 0.12 * L - i * 0.07 * L;
      const sp = new THREE.Mesh(sCone(), finMat);
      sp.scale.set(0.012 * L, 0.16 * L, 0.012 * L);
      sp.position.set(x, mm.top(x) + 0.05 * L, 0);
      sp.rotation.z = 0.5;
      body.add(sp);
    }
  }
  ctx.swimSpeed = 1.55;
  ctx.heavy = true;
  ctx.noseX = mm.x1;
}

/* ────────────────────────────── 블롭피쉬 (kind 'blob') ────────────────────────────── */
function buildBlobKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims } = ctx;
  const mm = bodyMetrics({
    L: L * 0.98, H: Hh, W: Ww, x0: -0.43 * L, x1: 0.47 * L,
    peak: 0.66, ped: 0.16, backPow: 0.85, nosePow: 1.5, noseExp: 0.68, belly: 1.06, back: 1.0,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 28, radial: 22 }), bodyMat));
  // 축 처진 입
  if (!ctx.silhouette) {
    const mp = [];
    for (let k = 0; k <= 8; k++) {
      const u = -1 + (2 * k) / 8;
      const x = mm.x1 - 0.085 * L - 0.045 * L * u * u;
      const y = -0.17 * Hh - 0.11 * Hh * u * u;
      mp.push(new THREE.Vector3(x, y, u * Ww * 0.26));
    }
    ctx.surfaceTube(mp, Math.max(0.006 * L, 0.012 * Hh), ctx.mouthMat);
    // 늘어진 입술 주름
    const lp = mp.map((p) => new THREE.Vector3(p.x - 0.015 * L, p.y - 0.04 * Hh, p.z * 1.04));
    ctx.surfaceTube(lp, Math.max(0.003 * L, 0.006 * Hh), ctx.lineMat);
  }
  const eyeR = Math.max(0.013 * L, Hh * 0.055);
  const ex = 0.335 * L, ey = 0.12 * Hh;
  ctx.addEye(ex, ey, mm.zAt(ex, ey), eyeR);
  // 지느러미 — 축 늘어진 작은 지느러미들
  const tail = ctx.fin(V2_TAILS.round, finSoft, { thickness: 0.011 * L, radial: 'left' });
  tail.scale.set(L * 0.15, Hh * 0.52, 1);
  tail.position.set(mm.x0 + L * 0.015, 0, 0);
  anims.push((tt) => { tail.rotation.y = Math.sin(tt * 1.8) * 0.26; });
  const dm = ctx.fin(V2_DORSAL.hump, finSoft, { thickness: 0.009 * L, radial: 'up' });
  dm.scale.set(L * 0.16, Hh * 0.42, 1);
  dm.position.set(-0.10 * L, mm.top(-0.10 * L), 0);
  body.add(dm);
  for (const side of [-1, 1]) {
    const pm = ctx.fin(V2_PECT, finSoft, { thickness: 0.009 * L, radial: 'left' });
    pm.scale.set(L * 0.15, Hh * 0.44, 1);
    pm.position.set(0.14 * L, -0.20 * Hh, side * (mm.zAt(0.14 * L, -0.20 * Hh) - 0.01 * L));
    pm.rotation.y = side * 0.62;
    pm.rotation.z = 0.35;
    body.add(pm);
    anims.push((tt) => { pm.rotation.y = side * 0.62 + Math.sin(tt * 2.0 + side) * 0.16; });
    const pv = ctx.fin(V2_PELV, finSoft, { thickness: 0.008 * L, radial: 'left' });
    pv.scale.set(L * 0.11, Hh * 0.26, 1);
    pv.position.set(0.03 * L, mm.bot(0.03 * L), side * Ww * 0.22);
    body.add(pv);
  }
  // 젤리처럼 출렁이는 몸
  const wob = (tt) => {
    body.scale.set(1 - Math.sin(tt * 0.9) * 0.018, 1 + Math.sin(tt * 0.9) * 0.032, 1 + Math.sin(tt * 0.7 + 1) * 0.02);
  };
  anims.push(wob);
  ctx.swimSpeed = 1.25;
  ctx.heavy = true;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.6) * Hh * 0.05; body.rotation.z = Math.sin(tt * 0.45) * 0.03; };
  ctx.noseX = mm.x1;
}

/* ────────────────────────────── 해마 (kind 'horse') ────────────────────────────── */
function profileFn(keys) {
  return (s) => {
    if (s <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (s <= keys[i][0]) {
        const [s0, v0] = keys[i - 1], [s1, v1] = keys[i];
        const f = (s - s0) / Math.max(1e-6, s1 - s0);
        return v0 + (v1 - v0) * (f * f * (3 - 2 * f));
      }
    }
    return keys[keys.length - 1][1];
  };
}

function buildSeahorseKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims } = ctx;
  const S = Math.max(L, Hh) * 0.98;
  const P = (x, y, z = 0) => [x * S, y * S, z * S];
  // 몸통 — 꼬리 밑동에서 머리까지 S자
  const trunkCurve = curveFrom([P(-0.02, -0.22), P(0.07, -0.10), P(0.12, 0.05), P(0.11, 0.20), P(0.16, 0.32), P(0.235, 0.40)]);
  const gTrunk = profileFn([[0, 0.075], [0.18, 0.135], [0.42, 0.155], [0.62, 0.10], [0.82, 0.115], [1, 0.085]]);
  const trunk = new THREE.Mesh(curveTubeGeom(trunkCurve, {
    segs: 26, radial: 16,
    ryFn: (s) => S * gTrunk(s), rzFn: (s) => S * gTrunk(s) * 0.62, capEnd: true, capStart: true,
  }), bodyMat);
  body.add(trunk);
  // 말린 꼬리
  const tailCurve = curveFrom([
    P(-0.02, -0.21), P(-0.06, -0.30), P(-0.02, -0.40), P(0.06, -0.45), P(0.115, -0.39), P(0.085, -0.31), P(0.02, -0.325), P(0.005, -0.385),
  ]);
  const tail = new THREE.Mesh(curveTubeGeom(tailCurve, {
    segs: 26, radial: 10,
    ryFn: (s) => S * (0.060 * (1 - s) + 0.016), rzFn: (s) => S * (0.050 * (1 - s) + 0.014), capEnd: true,
  }), bodyMat);
  body.add(tail);
  // 얼굴 마디 + 긴 주둥이
  const head = new THREE.Mesh(sSphere(), bodyMat);
  head.scale.set(S * 0.105, S * 0.10, S * 0.078);
  head.position.set(S * 0.235, S * 0.405, 0);
  body.add(head);
  const snoutCurve = curveFrom([P(0.27, 0.405), P(0.34, 0.402), P(0.415, 0.388)]);
  const snout = new THREE.Mesh(curveTubeGeom(snoutCurve, {
    segs: 8, radial: 12,
    ryFn: (s) => S * (0.040 - 0.014 * s), rzFn: (s) => S * (0.034 - 0.012 * s), capEnd: true,
  }), bodyMat);
  body.add(snout);
  // 왕관 돌기(코로넷) + 등 가시
  const coronet = ctx.fin([[0.10, -0.1], [0.02, 0.46], [-0.16, 0.56], [-0.26, 0.16], [-0.14, -0.1]], finSoft, { thickness: 0.012 * S, radial: 'up' });
  coronet.scale.set(S * 0.17, S * 0.16, 1);
  coronet.position.set(S * 0.235, S * 0.485, 0);
  body.add(coronet);
  // 눈
  const eyeR = Math.max(0.012 * S, S * 0.036);
  ctx.addEye(S * 0.255, S * 0.425, S * 0.058, eyeR);
  // 등지느러미 — 부채처럼 빠르게 팔랑
  const dorsal = ctx.fin(V2_TAILS.fan, finSoft, { thickness: 0.008 * S, radial: 'left' });
  dorsal.scale.set(S * 0.16, S * 0.14, 1);
  dorsal.position.set(0.002 * S, S * 0.05, 0);
  body.add(dorsal);
  anims.push((tt) => { dorsal.rotation.y = Math.sin(tt * 6.5) * 0.5; });
  // 가슴지느러미 — 아가미 옆 작은 부채
  for (const side of [-1, 1]) {
    const pf = ctx.fin(V2_PECT, finSoft, { thickness: 0.006 * S, radial: 'left' });
    pf.scale.set(S * 0.08, S * 0.09, 1);
    pf.position.set(S * 0.175, S * 0.26, side * S * 0.065);
    pf.rotation.y = side * 0.5;
    body.add(pf);
    anims.push((tt) => { pf.rotation.z = Math.sin(tt * 7 + side) * 0.4; });
  }
  // 몸통 마디 고리(체절) — 가는 홈선으로만 표현한다
  if (!ctx.silhouette) {
    for (let i = 0; i < 5; i++) {
      const s = 0.22 + i * 0.125;
      const fr = curveFrame(trunkCurve, s);
      const rr = S * gTrunk(s);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 4, 14, Math.PI * 1.1), ctx.lineMat);
      ring.scale.set(rr * 0.62, rr * 1.01, rr * 0.62);
      ring.position.copy(fr.P);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), fr.T);
      ring.rotateZ(Math.PI * 0.45);
      body.add(ring);
    }
  }
  anims.push((tt) => { body.rotation.z = Math.sin(tt * 1.15) * 0.035; tail.rotation.z = Math.sin(tt * 1.6) * 0.025; });
  ctx.swimSpeed = 1.5;
  ctx.heavy = true;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.85) * S * 0.03; body.rotation.y = Math.sin(tt * 0.4) * 0.05; };
  ctx.noseX = S * 0.42;
}

/* ────────────────────────────── 새우 (kind 'shrimp') ────────────────────────────── */
function buildShrimpKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims } = ctx;
  const P = (x, y, z = 0) => [x * L, y * Hh, z * Ww];
  const curve = curveFrom([
    P(-0.43, -0.10), P(-0.30, 0.02), P(-0.14, 0.12), P(0.05, 0.12), P(0.21, 0.04), P(0.34, 0.04), P(0.40, 0.10), P(0.50, 0.20),
  ]);
  const g = profileFn([[0, 0.16], [0.10, 0.46], [0.24, 0.76], [0.44, 0.96], [0.62, 1.0], [0.76, 0.88], [0.86, 0.52], [0.94, 0.30], [1, 0.07]]);
  const ryF = (s) => Hh * 0.5 * g(s);
  const rzF = (s) => Ww * 0.5 * g(s);
  body.add(new THREE.Mesh(curveTubeGeom(curve, { segs: 30, radial: 14, ryFn: ryF, rzFn: rzF, capStart: true, capEnd: true }), bodyMat));
  // 갑각 마디 고리
  if (!ctx.silhouette) {
    for (let i = 0; i < 6; i++) {
      const s = 0.14 + i * 0.085;
      const fr = curveFrame(curve, s);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 5, 14), ctx.lineMat);
      ring.scale.set(rzF(s) * 1.01, ryF(s) * 1.01, Math.max(0.004 * L, ryF(s) * 0.14));
      ring.position.copy(fr.P);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), fr.T);
      body.add(ring);
    }
  }
  // 이마뿔(로스트룸)
  const rosCurve = curveFrom([P(0.42, 0.16), P(0.50, 0.22), P(0.60, 0.24)]);
  body.add(new THREE.Mesh(curveTubeGeom(rosCurve, {
    segs: 6, radial: 8, ryFn: (s) => Hh * 0.10 * (1 - 0.8 * s), rzFn: (s) => Ww * 0.07 * (1 - 0.8 * s), capEnd: true,
  }), finSoft));
  // 더듬이 — 길게 앞으로 휘어지는 한 쌍
  for (const side of [-1, 1]) {
    ctx.barbel([
      P(0.42, 0.14, side * 0.22), P(0.58, 0.34, side * 0.55), P(0.82, 0.44, side * 0.85), P(0.74, 0.70, side * 1.15), P(0.42, 0.84, side * 1.3),
    ], 0.010 * L, 0.0018 * L, ctx.lineMat, { sway: 0.16, speed: 2.1, phase: side, segs: 18 });
    ctx.barbel([
      P(0.43, 0.16, side * 0.14), P(0.56, 0.30, side * 0.30), P(0.70, 0.36, side * 0.42),
    ], 0.006 * L, 0.0014 * L, ctx.lineMat, { sway: 0.14, speed: 2.6, phase: side + 1 });
  }
  // 눈 — 가느다란 눈자루 위의 검은 구슬
  const eyeR = Math.max(0.014 * L, 0.036 * L);
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(sSphereLo(), bodyMat);
    stalk.scale.set(0.022 * L, 0.026 * L, 0.02 * L);
    stalk.position.set(0.335 * L, 0.17 * Hh, side * Ww * 0.24);
    body.add(stalk);
    const ball = new THREE.Mesh(sSphereLo(), ctx.eyeDarkMat);
    ball.scale.setScalar(eyeR * 0.62);
    ball.position.set(0.345 * L, 0.20 * Hh, side * Ww * 0.30);
    body.add(ball);
    const gl = new THREE.Mesh(sSphereLo(), ctx.glintMat);
    gl.scale.setScalar(eyeR * 0.16);
    gl.position.set(0.35 * L, 0.215 * Hh, side * Ww * 0.34);
    body.add(gl);
  }
  // 걷는다리 4쌍 + 헤엄다리(배다리) 4쌍
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = 0.28 * L - i * 0.075 * L;
      const y0 = -0.16 * Hh - i * 0.02 * Hh;
      ctx.barbel([
        [x, y0, side * Ww * 0.24], [x + 0.035 * L, y0 - 0.26 * Hh, side * Ww * 0.42], [x + 0.07 * L, y0 - 0.46 * Hh, side * Ww * 0.44],
      ], 0.009 * L, 0.0025 * L, finSoft, { sway: 0.22, speed: 4.2, phase: i * 0.8 + side, anim: true, segs: 8 });
    }
    for (let i = 0; i < 4; i++) {
      const x = 0.05 * L - i * 0.085 * L;
      ctx.barbel([
        [x, -Hh * 0.34, side * Ww * 0.22], [x - 0.03 * L, -Hh * 0.52, side * Ww * 0.32],
      ], 0.007 * L, 0.002 * L, finSoft, { sway: 0.28, speed: 5.0, phase: i + side, segs: 6 });
    }
  }
  // 꼬리 부채 — 가운데 미절 + 양옆 우로포드
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.42 * L, -0.10 * Hh, 0);
  body.add(tailPivot);
  for (const [ang, sc, matT] of [[0, 1.0, finMat], [0.55, 0.85, finSoft], [-0.55, 0.85, finSoft]]) {
    const blade = new THREE.Mesh(finGeom(V2_TAILS.fan, { thickness: 0.008 * L, radial: 'left' }), matT);
    blade.scale.set(L * 0.15 * sc, Hh * 0.86 * sc, 1);
    blade.rotation.z = ang;
    tailPivot.add(blade);
  }
  anims.push((tt) => { tailPivot.rotation.y = Math.sin(tt * 3.6) * 0.35; tailPivot.rotation.z = Math.sin(tt * 1.8) * 0.08; });
  anims.push((tt) => { body.rotation.z = Math.sin(tt * 2.0) * 0.03; });
  ctx.swimSpeed = 2.4;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.8) * Hh * 0.08; };
  ctx.noseX = 0.60 * L;
}

/* ────────────────────────────── 고래·범고래 (kind 'whale' / 'orca') ────────────────────────────── */
function buildWhaleKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const isOrca = ctx.kind === 'orca';
  const longFins = has('longfins');
  const mm = bodyMetrics({
    L: L * 0.97, H: Hh, W: Ww, x0: -0.455 * L, x1: 0.485 * L,
    peak: isOrca ? 0.52 : 0.43, ped: 0.095,
    backPow: 1.05, nosePow: isOrca ? 1.85 : 1.72, noseExp: 0.54,
    belly: 1.0, back: 1.02,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 34, radial: 24 }), bodyMat));

  // 꼬리지느러미(가로 플루크)
  const FLUKE = [[0.12, 0.06], [-0.18, 0.34], [-0.56, 0.66], [-1.06, 0.78], [-0.78, 0.34], [-0.52, 0.06], [-0.42, 0], [-0.52, -0.06], [-0.78, -0.34], [-1.06, -0.78], [-0.56, -0.66], [-0.18, -0.34], [0.12, -0.06]];
  {
    const fg = finGeom(FLUKE, { thickness: 0.022 * L, radial: 'left', corners: [3, 9] });
    fg.rotateX(-Math.PI / 2);
    const fluke = new THREE.Mesh(fg, finMat);
    fluke.scale.set(L * 0.235 * Math.min(1.45, ctx.tailSize), 1, Ww * 0.80 * Math.min(1.3, ctx.tailSize));
    fluke.position.set(mm.x0 + L * 0.015, 0, 0);
    body.add(fluke);
    anims.push((tt) => { fluke.rotation.z = Math.sin(tt * 1.2 - 0.6) * 0.17; });
  }
  // 등지느러미
  const dk = m.dorsal === 'none' ? null : (V2_DORSAL[m.dorsal] ? m.dorsal : 'small');
  if (dk) {
    let kD = dk, sx = L * 0.16, sy = Hh * 0.42, cx = -0.12 * L;
    if (isOrca) { kD = 'shark'; sx = L * 0.21; sy = Hh * 0.96; cx = -0.015 * L; }
    else if (dk === 'small') { kD = 'hump'; sx = L * 0.13; sy = Hh * (id === 'narwhal' ? 0.22 : 0.36); cx = -0.16 * L; }
    else if (dk === 'sail') { sx = L * 0.27; sy = Hh * 0.86; cx = -0.12 * L; }
    const dm = ctx.fin(V2_DORSAL[kD], finMat, { thickness: 0.016 * L, radial: 'up', corners: kD === 'shark' ? [3] : [] });
    dm.scale.set(sx, sy, 1);
    const yb = Math.min(mm.top(cx + 0.14 * sx), mm.top(cx), mm.top(cx - 0.8 * sx));
    dm.position.set(cx, yb + sy * 0.03, 0);
    anims.push((tt) => { dm.rotation.z = Math.sin(tt * 1.3 + 0.5) * 0.025; });
  }
  // 가슴지느러미(앞다리) — 긴 가슴지느러미 종은 유별나게 길다
  {
    const fSx = L * (longFins ? (id === 'humpback' ? 0.32 : 0.27) : 0.18) * (isOrca ? 0.85 : 1);
    const fSy = Hh * (longFins ? 0.34 : 0.23);
    const px = 0.165 * L, py = -0.24 * Hh;
    const pz = mm.zAt(px, py) - 0.01 * L;
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT, finSoft, { thickness: 0.016 * L, radial: 'left' });
      pm.scale.set(fSx, fSy, 1);
      pm.position.set(px, py, side * pz);
      pm.rotation.y = side * 0.62;
      pm.rotation.z = 0.30;
      pm.rotation.x = side * -0.12;
      body.add(pm);
      anims.push((tt) => { pm.rotation.y = side * 0.62 + Math.sin(tt * 1.15 + side * 0.8) * 0.13; });
    }
  }
  // 입 긴 선
  ctx.sideLine((f) => {
    const x = lerpN(mm.x1 - 0.012 * L, mm.x1 - 0.27 * L, f);
    return { x, y: -0.055 * Hh - Math.sin(f * Math.PI * 0.64) * 0.20 * Hh };
  }, 7, Math.max(0.003 * L, 0.004), ctx.mouthMat);
  // 분출공
  if (!ctx.silhouette) {
    const bx = mm.x1 - 0.22 * L;
    const bh = new THREE.Mesh(sSphereLo(), ctx.mouthMat);
    bh.scale.set(0.032 * L, 0.012 * Hh, 0.05 * Ww);
    bh.position.set(bx, mm.top(bx) * 0.995, 0);
    body.add(bh);
  }
  // 배쪽 세로 주름(수염고래류)
  if (!isOrca && id !== 'narwhal' && !ctx.silhouette) {
    for (const sf of [-0.78, -0.5, -0.2, 0.2, 0.5, 0.78]) {
      const pts = [];
      for (let k = 0; k <= 7; k++) {
        const x = lerpN(mm.x1 - 0.10 * L, -0.06 * L, k / 7);
        const hw = mm.halfW(x);
        if (hw < 1e-4) continue;
        const z = sf * hw * 0.95;
        const y = mm.bot(x) * Math.sqrt(Math.max(0, 1 - sf * sf * 0.9)) * 0.985;
        pts.push(V3(x, y, z));
      }
      if (pts.length > 2) ctx.surfaceTube(pts, Math.max(0.0024 * L, Ww * 0.008), ctx.lineMat);
    }
  }
  // 눈 (작게)
  const eyeR = Math.max(0.012 * L, Hh * 0.048);
  const ex = mm.x1 - 0.20 * L, ey = isOrca ? 0.06 * Hh : -0.03 * Hh;
  ctx.addEye(ex, ey, mm.zAt(ex, ey), eyeR);
  // 나팔고래 엄니 — 나선이 새겨진 긴 창
  if (has('tusk') && !ctx.silhouette) {
    const bl = L * 0.44, bx = mm.x1 - 0.06 * L, by = -0.05 * Hh;
    const tc = curveFrom([[bx, by, 0], [bx + bl * 0.5, by + 0.015 * Hh, 0], [bx + bl, by + 0.03 * Hh, 0]]);
    const rF = (s) => Ww * 0.070 * (1 - 0.86 * Math.pow(s, 0.9));
    body.add(new THREE.Mesh(curveTubeGeom(tc, { segs: 14, radial: 10, ryFn: rF, rzFn: rF, capEnd: true }), mat('#efe7d2', { roughness: 0.35, metalness: 0.22 })));
    const hp = [];
    for (let k = 0; k <= 28; k++) {
      const s = k / 28, r = rF(s) * 1.04, ang = s * Math.PI * 9;
      hp.push(V3(bx + bl * s, by + 0.02 * Hh * s + Math.sin(ang) * r, Math.cos(ang) * r));
    }
    ctx.body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), 28, 0.005 * Ww, 4, false), mat(shade(m.color, 0.62))));
  }
  // 범고래 — 흰 눈무늬·등 뒤 흰 무늬
  if (isOrca && !ctx.silhouette) {
    const pat = mat('#f2f6fa', { roughness: 0.5 });
    for (const side of [-1, 1]) {
      const px = mm.x1 - 0.25 * L, py = 0.03 * Hh;
      const patch = new THREE.Mesh(sSphere(), pat);
      patch.scale.set(L * 0.085, Hh * 0.062, Ww * 0.045);
      patch.position.set(px, py, side * (mm.zAt(px, py) * 0.94));
      patch.rotation.x = side * -0.4;
      patch.rotation.z = 0.28;
      body.add(patch);
      const sx = -0.20 * L, sy = 0.20 * Hh;
      const sad = new THREE.Mesh(sSphere(), pat);
      sad.scale.set(L * 0.095, Hh * 0.035, Ww * 0.05);
      sad.position.set(sx, sy, side * (mm.zAt(sx, sy) * 0.90));
      sad.rotation.x = side * -0.7;
      body.add(sad);
    }
  }
  ctx.swimSpeed = isOrca ? 1.55 : 1.25;
  ctx.heavy = true;
  ctx.noseX = mm.x1;
}

/* ────────────────────────────── 동아시아 용 (kind 'whale' 중 뿔·수염·갈기 종) ────────────────────────────── */
const DRAGON_SPINE = [[0.16, -0.22], [0.06, 0.46], [-0.30, 0.86], [-0.74, 0.52], [-0.80, -0.22]];
function buildDragonKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const hornMat = ctx.silhouette ? bodyMat : mat(shade(m.belly || '#e8e0c8', 0.92), { roughness: 0.45, metalness: 0.15 });
  const whiskerMat = ctx.silhouette ? bodyMat : mat(shade(m.fin || m.color, 0.85), { roughness: 0.55 });
  const goldIris = ctx.silhouette ? ctx.irisMat : new THREE.MeshStandardMaterial({ color: '#f2c443', roughness: 0.25, metalness: 0.4, emissive: new THREE.Color('#6a4a00'), emissiveIntensity: 0.5 });
  // 몸 중심선 — 꼬리에서 머리 밑동까지 완만한 S자
  const CP = [[-0.49, -0.05], [-0.40, 0.02], [-0.28, 0.08], [-0.13, 0.06], [0.02, -0.01], [0.15, -0.03], [0.26, 0.04], [0.345, 0.105], [0.41, 0.13]];
  const curve = curveFrom(CP.map(([x, y]) => [x * L, y * Hh, 0]));
  const girth = profileFn([[0, 0.03], [0.06, 0.30], [0.16, 0.66], [0.32, 0.94], [0.5, 1.0], [0.68, 0.95], [0.84, 0.84], [1, 0.72]]);
  const ryF = (s) => Hh * 0.5 * girth(s) * 1.04;
  const rzF = (s) => Ww * 0.5 * girth(s);
  body.add(new THREE.Mesh(curveTubeGeom(curve, { segs: 46, radial: 18, ryFn: ryF, rzFn: rzF, capStart: true, capEnd: true }), bodyMat));

  // 등 가시·등막 — 꼬리에서 목까지 이어지는 물결
  const sail = m.dorsal === 'sail';
  const nSp = 14;
  for (let i = 0; i < nSp; i++) {
    const s = 0.10 + (i / (nSp - 1)) * 0.82;
    const fr = curveFrame(curve, s);
    const env = Math.sin(Math.PI * Math.pow((s - 0.10) / 0.82, 0.85));
    const hgt = Hh * (sail ? (0.30 + 0.50 * env) : (0.16 + 0.36 * env));
    const len = L * (sail ? 0.125 : 0.10);
    const sp = ctx.fin(DRAGON_SPINE, finMat, { thickness: Math.max(0.009, L * 0.010), radial: 'up', smooth: true });
    sp.scale.set(len, hgt / 0.86, 1);
    sp.position.set(fr.P.x + fr.N.x * (ryF(s) * 0.78), fr.P.y + fr.N.y * (ryF(s) * 0.78), 0);
    const ang = Math.atan2(fr.T.y, fr.T.x);
    sp.rotation.z = ang;
    body.add(sp);
    anims.push((tt) => { sp.rotation.z = ang + Math.sin(tt * 1.9 - i * 0.55) * 0.055; });
  }
  // 꼬리지느러미 — 불꽃처럼 흐르는 꼬리
  {
    const f0 = curveFrame(curve, 0.0);
    const tailK = V2_TAILS[m.tail] ? m.tail : 'sail';
    const tail = ctx.fin(V2_TAILS[tailK], finSoft, { thickness: Math.max(0.012, L * 0.013), radial: 'left' });
    tail.scale.set(L * 0.27, Hh * 0.70, 1);
    tail.position.set(f0.P.x + 0.01 * L, f0.P.y, 0);
    tail.rotation.z = Math.atan2(f0.T.y, f0.T.x);
    body.add(tail);
    anims.push((tt) => { tail.rotation.y = Math.sin(tt * 1.9 + 0.4) * 0.26; });
  }
  // 가슴지느러미·배지느러미
  {
    const fp = curveFrame(curve, 0.87);
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT_WING, finSoft, { thickness: Math.max(0.010, L * 0.011), radial: 'left' });
      pm.scale.set(L * 0.23, Hh * 0.42, 1);
      pm.position.set(fp.P.x, fp.P.y - ryF(0.87) * 0.15, side * rzF(0.87) * 0.88);
      pm.rotation.y = side * 0.85;
      pm.rotation.z = 0.12;
      body.add(pm);
      anims.push((tt) => { pm.rotation.y = side * 0.85 + Math.sin(tt * 1.7 + side * 0.9) * 0.16; });
    }
    const fq = curveFrame(curve, 0.42);
    for (const side of [-1, 1]) {
      const pv = ctx.fin(V2_PELV, finSoft, { thickness: Math.max(0.008, L * 0.009), radial: 'left' });
      pv.scale.set(L * 0.115, Hh * 0.20, 1);
      pv.position.set(fq.P.x, fq.P.y - ryF(0.42) * 0.85, side * rzF(0.42) * 0.72);
      pv.rotation.y = side * 0.4;
      body.add(pv);
      anims.push((tt) => { pv.rotation.z = Math.sin(tt * 1.9 + side) * 0.08; });
    }
  }

  /* ── 머리 ── */
  const HB = curveFrame(curve, 1.0);
  const HL = L * 0.23, HH = Hh * 0.60, HW = Ww * 0.58;
  const hm = bodyMetrics({ L: HL, H: HH, W: HW, x0: -HL * 0.5, x1: HL * 0.5, peak: 0.52, ped: 0.74, backPow: 1.0, nosePow: 1.65, noseExp: 0.58, belly: 0.86, back: 1.06 });
  const PX = HB.P.x + HL * 0.34, PY = HB.P.y + HH * 0.04;
  const head = new THREE.Mesh(loftGeom(hm, { rings: 16, radial: 16 }), bodyMat);
  head.position.set(PX, PY, 0);
  head.rotation.z = 0.08;
  body.add(head);
  const hw = (x, y) => hm.zAt(x, y);
  // 눈(황금빛) + 눈두덩
  const eyeR = Math.max(0.014 * L, Hh * 0.062);
  {
    const exL = 0.06 * HL, eyL = 0.10 * HH;
    const ez = hw(exL, eyL);
    for (const side of [-1, 1]) {
      const sock = new THREE.Mesh(sSphereLo(), ctx.socketMat);
      sock.scale.set(eyeR * 1.45, eyeR * 1.45, eyeR * 0.9);
      sock.position.set(PX + exL, PY + eyL, side * ez * 0.72);
      body.add(sock);
      const iris = new THREE.Mesh(sSphereLo(), goldIris);
      iris.scale.set(eyeR, eyeR, eyeR * 0.84);
      iris.position.set(PX + exL, PY + eyL, side * (ez - eyeR * 0.18));
      body.add(iris);
      const pupil = new THREE.Mesh(sSphereLo(), ctx.eyeDarkMat);
      pupil.scale.set(eyeR * 0.34, eyeR * 0.86, eyeR * 0.44);
      pupil.position.set(PX + exL + eyeR * 0.16, PY + eyL, side * (ez - eyeR * 0.18 + eyeR * 0.5));
      body.add(pupil);
      const gl = new THREE.Mesh(sSphereLo(), ctx.glintMat);
      gl.scale.setScalar(eyeR * 0.17);
      gl.position.set(PX + exL + eyeR * 0.3, PY + eyL + eyeR * 0.36, side * (ez + eyeR * 0.6));
      body.add(gl);
    }
  }
  // 입선 + 송곳니 + 콧구멍
  {
    for (const side of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= 6; k++) {
        const f = k / 6;
        const lx = lerpN(hm.x1 - 0.01 * HL, hm.x1 - 0.30 * HL, f);
        const ly = lerpN(-0.04 * HH, -0.24 * HH, f) + Math.sin(f * Math.PI) * 0.04 * HH;
        pts.push(V3(PX + lx + ly * 0.06, PY + ly + lx * 0.08, side * (hm.zAt(lx, ly) + 0.002 * L)));
      }
      ctx.surfaceTube(pts, Math.max(0.0028 * L, 0.0036), ctx.mouthMat);
      // 송곳니
      for (let i = 0; i < 4; i++) {
        const f = i / 4;
        const lx = lerpN(hm.x1 - 0.05 * HL, hm.x1 - 0.26 * HL, f);
        const ly = lerpN(-0.05 * HH, -0.21 * HH, f);
        const z = side * hm.zAt(lx, ly) * 0.82;
        const hUp = L * 0.028 * (1 - f * 0.3);
        const up = new THREE.Mesh(sCone4(), ctx.boneMat);
        up.scale.set(0.012 * L, hUp, 0.010 * L);
        up.rotation.z = Math.PI;
        up.position.set(PX + lx, PY + ly - hUp * 0.42, z);
        body.add(up);
        const hLo = L * 0.022 * (1 - f * 0.3);
        const lo = new THREE.Mesh(sCone4(), ctx.boneMat);
        lo.scale.set(0.011 * L, hLo, 0.009 * L);
        lo.position.set(PX + lx - 0.02 * HL, PY + ly - 0.20 * HH + hLo * 0.42, z * 0.9);
        body.add(lo);
      }
    }
  }
  // 뿔 — 뒤로 휘어진 사슴뿔 모양 한 쌍
  if (has('horns')) {
    for (const side of [-1, 1]) {
      ctx.barbel([
        [PX - 0.04 * HL, PY + HH * 0.36, side * HW * 0.22],
        [PX - 0.34 * HL, PY + HH * 0.74, side * HW * 0.34],
        [PX - 0.72 * HL, PY + HH * 0.96, side * HW * 0.44],
        [PX - 1.02 * HL, PY + HH * 0.98, side * HW * 0.52],
      ], 0.030 * L, 0.005 * L, hornMat, { sway: 0.02, speed: 1.1, phase: side, segs: 14, up: [0, 0, 1] });
      ctx.barbel([
        [PX - 0.28 * HL, PY + HH * 0.68, side * HW * 0.31],
        [PX - 0.30 * HL, PY + HH * 1.04, side * HW * 0.38],
        [PX - 0.18 * HL, PY + HH * 1.22, side * HW * 0.42],
      ], 0.020 * L, 0.004 * L, hornMat, { sway: 0.02, speed: 1.3, phase: side + 1, segs: 10, up: [0, 0, 1] });
    }
  }
  // 수염 — 입가에서 길게 물결치는 한 쌍
  if (has('whiskers')) {
    for (const side of [-1, 1]) {
      ctx.barbel([
        [PX + 0.42 * HL, PY - 0.10 * HH, side * HW * 0.26],
        [PX + 0.56 * HL, PY - 0.24 * HH, side * HW * 0.58],
        [PX + 0.44 * HL, PY - 0.42 * HH, side * HW * 0.86],
        [PX + 0.18 * HL, PY - 0.44 * HH, side * HW * 1.00],
        [PX - 0.12 * HL, PY - 0.32 * HH, side * HW * 0.94],
      ], 0.014 * L, 0.0022 * L, whiskerMat, { sway: 0.13, speed: 1.45, phase: side, segs: 20, up: [0, 0, 1] });
    }
  }
  // 갈기 — 머리 뒤로 흐르는 지느러미 술
  {
    const n = has('mane') ? 4 : 2;
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const mf = ctx.fin([[0.10, -0.2], [-0.10, 0.55], [-0.65, 0.85], [-1.0, 0.35], [-0.70, -0.2]], finMat, { thickness: Math.max(0.008, L * 0.009), radial: 'up' });
        mf.scale.set(L * (0.16 + i * 0.02), Hh * (0.26 + i * 0.04), 1);
        mf.position.set(PX - 0.10 * HL, PY + HH * (-0.10 + i * 0.14), side * (HW * (0.40 + i * 0.03)));
        mf.rotation.y = side * 0.45;
        mf.rotation.z = 0.30 + i * 0.10;
        body.add(mf);
        anims.push((tt) => { mf.rotation.z = 0.30 + i * 0.10 + Math.sin(tt * 1.8 - i * 0.6) * 0.10; });
      }
    }
  }
  if (has('spikes')) {
    for (let i = 0; i < 6; i++) {
      const s = 0.20 + i * 0.10;
      const fr = curveFrame(curve, s);
      const sp = new THREE.Mesh(sCone(), finMat);
      sp.scale.set(0.014 * L, 0.10 * L, 0.014 * L);
      sp.position.set(fr.P.x - fr.N.x * ryF(s) * 0.3, fr.P.y + ryF(s) * 0.55, 0);
      sp.rotation.z = Math.atan2(fr.T.y, fr.T.x) + 1.15;
      body.add(sp);
    }
  }
  anims.push((tt) => { body.rotation.y = Math.sin(tt * 0.85) * 0.05; });
  ctx.swimSpeed = 1.35;
  ctx.heavy = true;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.6) * Hh * 0.035; body.rotation.z = Math.sin(tt * 0.5) * 0.025; };
  ctx.noseX = PX + HL * 0.5;
}

/* ────────────────────────────── 문어·크라켄 (kind 'kraken' · 핏빛문어) ────────────────────────────── */
function buildOctopusKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const big = id === 'kraken';
  const MW = Math.max(Ww, Hh * 0.72);
  const M = Math.min(Hh * 0.52, MW * 0.62);
  // 몸통(외투막) — 뒤·위에서 앞·아래 머리까지 이어지는 주머니
  const mantleCurve = curveFrom([
    [-0.44 * L, 0.05 * Hh, 0], [-0.30 * L, 0.08 * Hh, 0], [-0.14 * L, 0.02 * Hh, 0], [0.0, -0.06 * Hh, 0], [0.08 * L, -0.10 * Hh, 0],
  ]);
  const gM = profileFn([[0, 0.14], [0.12, 0.62], [0.34, 0.98], [0.58, 1.0], [0.82, 0.82], [1, 0.66]]);
  body.add(new THREE.Mesh(curveTubeGeom(mantleCurve, {
    segs: 22, radial: 18,
    ryFn: (s) => M * gM(s), rzFn: (s) => M * 0.86 * gM(s), capStart: true, capEnd: true,
  }), bodyMat));
  // 눈 — 큰 눈 + 가로동공 느낌
  const eyeR = M * 0.36;
  ctx.addEye(0.055 * L, -0.055 * Hh, M * 0.74, eyeR, { pupil: 0.50 });
  // 사이펀(깔대기)
  if (!ctx.silhouette) {
    const sip = new THREE.Mesh(sCone(), bodyMat);
    sip.scale.set(M * 0.16, M * 0.5, M * 0.16);
    sip.rotation.z = -1.05;
    sip.position.set(0.07 * L, -0.20 * Hh, 0.0);
    body.add(sip);
  }
  // 다리 8개 — 아래·앞으로 뻗았다가 뒤로 말리는 부드러운 곡선
  const nLegs = 8;
  const legLen = L * (big ? 0.62 : 0.50);
  for (let i = 0; i < nLegs; i++) {
    const ang = (-1 + (2 * i) / (nLegs - 1)) * 1.30;  // 좌우로 펼쳐지는 아래쪽 부채
    const sgn = Math.sin(ang), cs = Math.cos(ang);
    const baseX = 0.05 * L, baseY = -0.17 * Hh, baseZ = sgn * M * 0.42;
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const f = k / 6;
      const rad = M * (0.35 + 1.30 * Math.sin(f * Math.PI * 0.86));
      const x = baseX + Math.sin(f * Math.PI * 1.04) * 0.15 * L + (legLen * 0.42) * (f < 0.35 ? f * 2.4 : 1.0 - (f - 0.35) * 1.25);
      const y = baseY - Math.max(0.25, cs) * rad * 1.10 - M * 0.5 * f * f;
      const z = baseZ + sgn * rad * 0.92;
      pts.push([x, y, z]);
    }
    const rel = pts.map((p) => [p[0] - baseX, p[1] - baseY, p[2] - baseZ]);
    const lc = curveFrom(rel);
    const r0 = M * 0.21, r1 = M * 0.03;
    const armMesh = new THREE.Mesh(curveTubeGeom(lc, {
      segs: 18, radial: 10,
      ryFn: (s) => lerpN(r0, r1, Math.pow(s, 0.8)), rzFn: (s) => lerpN(r0, r1, Math.pow(s, 0.8)) * 0.92, capEnd: true,
    }), bodyMat);
    const pivot = new THREE.Group();
    pivot.position.set(baseX, baseY, baseZ);
    pivot.add(armMesh);
    body.add(pivot);
    anims.push((tt) => {
      pivot.rotation.z = Math.sin(tt * 1.5 + i * 0.8) * 0.10;
      pivot.rotation.x = Math.cos(tt * 1.25 + i * 0.55) * 0.085;
    });
  }
  // 덤보문어 — 외투막 위의 귀 같은 지느러미 한 쌍
  if (has('ears')) {
    for (const side of [-1, 1]) {
      const ear = ctx.fin([[0.10, -0.1], [0.0, 0.55], [-0.42, 0.92], [-0.95, 0.62], [-0.72, 0.10], [-0.2, -0.2]], finSoft, { thickness: Math.max(0.010, L * 0.012), radial: 'up' });
      ear.scale.set(M * 1.0, M * 0.82, 1);
      ear.position.set(-0.20 * L, 0.08 * Hh + M * 0.28, side * M * 0.52);
      ear.rotation.y = side * 0.72;
      ear.rotation.z = 0.15;
      body.add(ear);
      anims.push((tt) => { ear.rotation.z = 0.15 + Math.sin(tt * 2.6 + side) * 0.22; });
    }
  }
  // 크라켄 — 등에 돋은 가시
  if (big && has('eyes')) {
    for (let i = 0; i < 5; i++) {
      const s = 0.25 + i * 0.12;
      const fr = curveFrame(mantleCurve, s);
      const sp = new THREE.Mesh(sCone(), finMat);
      sp.scale.set(M * 0.10, M * 0.42, M * 0.10);
      sp.position.set(fr.P.x, fr.P.y + M * gM(s) * 0.82, 0);
      sp.rotation.z = -0.45;
      body.add(sp);
    }
  }
  anims.push((tt) => {
    const k = 1 + Math.sin(tt * 1.1) * 0.035;
    body.scale.set(1, k, k);
  });
  ctx.swimSpeed = 1.25;
  ctx.heavy = true;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.7) * Hh * 0.05; body.rotation.z = Math.sin(tt * 0.5) * 0.04; };
  ctx.noseX = 0.2 * L;
}

/* ────────────────────────────── 오징어·대왕오징어 (kind 'squid') ────────────────────────────── */
function buildSquidKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims } = ctx;
  const giant = id === 'giantsquid';
  // 외투막 — 꽁무니(뒤)에서 머리 쪽으로 여는 원뿔형 몸통
  const mantleCurve = curveFrom([
    [-0.46 * L, 0.07 * Hh, 0], [-0.30 * L, 0.04 * Hh, 0], [-0.12 * L, 0.0, 0], [0.04 * L, -0.02 * Hh, 0], [0.13 * L, -0.02 * Hh, 0],
  ]);
  const g = profileFn([[0, 0.05], [0.08, 0.34], [0.26, 0.76], [0.52, 1.0], [0.78, 0.97], [1, 0.88]]);
  const ryF = (s) => Hh * 0.5 * g(s) * 0.96;
  const rzF = (s) => Ww * 0.5 * g(s) * 1.0;
  body.add(new THREE.Mesh(curveTubeGeom(mantleCurve, { segs: 26, radial: 18, ryFn: ryF, rzFn: rzF, capStart: true, capEnd: true }), bodyMat));
  // 꼬리 양옆 삼각·마름모 지느러미(살짝 기울여 옆에서도 보이게)
  {
    const KITE = [[0.14, 0.10], [-0.05, 0.52], [-0.48, 0.86], [-0.98, 0.56], [-0.80, 0.16], [-0.30, -0.14]];
    for (const side of [-1, 1]) {
      const fm = ctx.fin(KITE, finSoft, { thickness: Math.max(0.008, L * 0.009), radial: 'left' });
      fm.scale.set(L * 0.27, Ww * (giant ? 0.95 : 0.82), 1);
      fm.position.set(-0.20 * L, 0.02 * Hh, side * Ww * 0.22);
      fm.rotation.x = side * -0.50;
      fm.rotation.y = side * 0.30;
      fm.rotation.z = 0.08;
      body.add(fm);
      anims.push((tt) => { fm.rotation.z = 0.08 + Math.sin(tt * 2.2 + side) * 0.12; });
    }
  }
  // 머리 + 큰 눈
  const head = new THREE.Mesh(sSphere(), bodyMat);
  head.scale.set(Hh * 0.36, Hh * 0.36, Ww * 0.44);
  head.position.set(0.185 * L, -0.02 * Hh, 0);
  body.add(head);
  const eyeR = Math.max(0.016 * L, Hh * (giant ? 0.24 : 0.21));
  ctx.addEye(0.195 * L, 0.02 * Hh, Ww * 0.40, eyeR, { pupil: 0.52 });
  // 여덟 팔 + 두 긴 촉수
  const armBaseX = 0.25 * L, armBaseY = -0.03 * Hh;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.3;
    const ay = Math.cos(a), az = Math.sin(a);
    const len = L * (giant ? 0.30 : 0.24);
    const base = [armBaseX, armBaseY + ay * Hh * 0.15, az * Ww * 0.20];
    const pts = [
      base,
      [base[0] + len * 0.40, base[1] + ay * Hh * 0.16, base[2] + az * Ww * 0.24],
      [base[0] + len * 0.80, base[1] + ay * Hh * 0.22 - Hh * 0.04, base[2] + az * Ww * 0.32],
      [base[0] + len * 1.05, base[1] + ay * Hh * 0.14 - Hh * 0.10, base[2] + az * Ww * 0.30],
    ];
    ctx.barbel(pts, Hh * 0.085, Hh * 0.016, bodyMat, { sway: 0.10, speed: 1.9, phase: i * 0.8, segs: 10, up: [0, 1, 0], anim: true });
  }
  for (const side of [-1, 1]) {
    const tlen = L * (giant ? 0.72 : 0.50);
    const base = [armBaseX - 0.01 * L, armBaseY - Hh * 0.14, side * Ww * 0.14];
    const pts = [
      base,
      [base[0] + tlen * 0.30, base[1] - Hh * 0.06, base[2] + side * Ww * 0.14],
      [base[0] + tlen * 0.62, base[1] - Hh * 0.10, base[2] + side * Ww * 0.20],
      [base[0] + tlen * 0.88, base[1] - Hh * 0.04, base[2] + side * Ww * 0.16],
      [base[0] + tlen * 1.02, base[1] + Hh * 0.04, base[2] + side * Ww * 0.10],
    ];
    const piv = ctx.barbel(pts, Hh * 0.065, Hh * 0.018, bodyMat, { sway: 0.12, speed: 1.5, phase: side, segs: 16, up: [0, 1, 0], anim: true });
    // 끝의 촉수창(클럽)
    if (!ctx.silhouette) {
      const club = new THREE.Mesh(sSphereLo(), bodyMat);
      const rel = [pts[4][0] - base[0], pts[4][1] - base[1], pts[4][2] - base[2]];
      club.scale.set(Hh * 0.16, Hh * 0.07, Hh * 0.07);
      club.position.set(rel[0] - Hh * 0.04, rel[1], rel[2]);
      piv.add(club);
    }
  }
  // 물을 뿜는 깔대기
  if (!ctx.silhouette) {
    const fun = new THREE.Mesh(sCone(), bodyMat);
    fun.scale.set(Hh * 0.10, Hh * 0.30, Hh * 0.10);
    fun.rotation.z = Math.PI / 2;
    fun.position.set(0.13 * L, -Hh * 0.22, 0);
    body.add(fun);
  }
  ctx.swimSpeed = 1.7;
  ctx.heavy = true;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.75) * Hh * 0.04; body.rotation.z = Math.sin(tt * 0.4) * 0.03; };
  ctx.noseX = 0.40 * L;
}

/* ────────────────────────────── 선사시대 수중생물 ────────────────────────────── */
function paddleFinPair(ctx, { x, y, z, sx, sy, baseY = 0.85, zRot = 0.12, speed = 1.5, amp = 0.17, phase = 0, shape = V2_PECT }) {
  const { body, finSoft, anims, L, Hh } = ctx;
  for (const side of [-1, 1]) {
    const pm = ctx.fin(shape, finSoft, { thickness: Math.max(0.010, L * 0.011), radial: 'left' });
    pm.scale.set(sx, sy, 1);
    pm.position.set(x, y, side * z);
    pm.rotation.y = side * baseY;
    pm.rotation.z = zRot;
    pm.rotation.x = side * -0.08;
    ctx.body.add(pm);
    anims.push((tt) => {
      pm.rotation.z = zRot + Math.sin(tt * speed + phase + side * 0.5) * amp * 0.8;
      pm.rotation.y = side * (baseY + Math.sin(tt * speed + phase + side * 0.5 + 0.7) * amp * 0.6);
    });
  }
}

function buildMosasaurKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  // 꼬리 끝에서 긴 주둥이 끝까지 이어지는 한 줄기 몸
  const curve = curveFrom([
    [-0.47 * L, 0.0, 0], [-0.30 * L, 0.015 * Hh, 0], [-0.10 * L, 0.02 * Hh, 0],
    [0.10 * L, 0.0, 0], [0.24 * L, -0.01 * Hh, 0], [0.38 * L, -0.03 * Hh, 0], [0.49 * L, -0.055 * Hh, 0], [0.54 * L, -0.065 * Hh, 0],
  ]);
  const g = profileFn([[0, 0.03], [0.06, 0.22], [0.16, 0.55], [0.30, 0.86], [0.46, 1.0], [0.60, 1.0], [0.72, 0.92], [0.80, 0.66], [0.90, 0.50], [0.96, 0.40], [1, 0.20]]);
  const ryF = (s) => Hh * 0.5 * g(s) * 1.02;
  const rzF = (s) => Ww * 0.5 * g(s) * (s > 0.74 ? 1.14 : 1.0);
  body.add(new THREE.Mesh(curveTubeGeom(curve, { segs: 40, radial: 18, ryFn: ryF, rzFn: rzF, capStart: true, capEnd: true }), bodyMat));
  // 입선 + 두 줄 이빨
  if (!ctx.silhouette) {
    for (const side of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= 6; k++) {
        const s = lerpN(0.985, 0.72, k / 6);
        const fr = curveFrame(curve, s);
        pts.push(V3(fr.P.x, fr.P.y - ryF(s) * 0.34, side * (rzF(s) * 0.94 + 0.002 * L)));
      }
      ctx.surfaceTube(pts, Math.max(0.0028 * L, 0.0034), ctx.mouthMat);
      for (let i = 0; i < 9; i++) {
        const s = lerpN(0.962, 0.735, i / 8);
        const fr = curveFrame(curve, s);
        const zz = rzF(s) * 0.86;
        const h = L * lerpN(0.028, 0.040, i / 8);
        const up = new THREE.Mesh(sCone4(), ctx.boneMat);
        up.scale.set(0.010 * L, h, 0.008 * L);
        up.rotation.z = Math.PI;
        up.position.set(fr.P.x, fr.P.y - ryF(s) * 0.34 - h * 0.42, side * zz);
        body.add(up);
        const lo = new THREE.Mesh(sCone4(), ctx.boneMat);
        lo.scale.set(0.009 * L, h * 0.8, 0.007 * L);
        lo.position.set(fr.P.x - 0.006 * L, fr.P.y - ryF(s) * 0.86 + h * 0.42, side * zz * 0.92);
        body.add(lo);
      }
    }
  }
  // 눈
  const eyeR = Math.max(0.013 * L, Hh * 0.10) * (m.eyes || 1);
  {
    const fr = curveFrame(curve, 0.86);
    ctx.addEye(fr.P.x, fr.P.y + ryF(0.86) * 0.34, rzF(0.86) * 0.86, eyeR);
  }
  // 아가미 덮개
  ctx.sideLine((f) => {
    const fr = curveFrame(curve, 0.74);
    return { x: fr.P.x - 0.03 * L - Math.sin(f * Math.PI) * 0.025 * L, y: fr.P.y + lerpN(ryF(0.74) * 0.72, -ryF(0.74) * 0.70, f), z: rzF(0.74) * 0.96 };
  }, 5, Math.max(0.0022 * L, 0.0028), ctx.lineMat);
  // 네 개의 노 지느러미
  for (const [sF, sc, ph] of [[0.62, 1.0, 0], [0.40, 0.80, 0.6]]) {
    const fr = curveFrame(curve, sF);
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT, finSoft, { thickness: Math.max(0.010, L * 0.011), radial: 'left' });
      pm.scale.set(L * 0.17 * sc, Hh * 0.60 * sc, 1);
      pm.position.set(fr.P.x, fr.P.y - ryF(sF) * 0.30, side * rzF(sF) * 0.86);
      pm.rotation.y = side * 0.70;
      pm.rotation.z = 0.16;
      body.add(pm);
      anims.push((tt) => {
        pm.rotation.z = 0.16 + Math.sin(tt * 1.5 + ph + side * 0.5) * 0.15;
        pm.rotation.y = side * (0.70 + Math.sin(tt * 1.5 + ph + side * 0.5 + 0.7) * 0.10);
      });
    }
  }
  // 꼬리지느러미 + 등·배 작은 능선
  {
    const f0 = curveFrame(curve, 0.0);
    const tail = ctx.fin(V2_TAILS.crescent, finMat, { thickness: Math.max(0.010, L * 0.012), radial: 'left', corners: [3, 9] });
    tail.scale.set(L * 0.16, Hh * 0.95 * Math.min(1.3, ctx.tailSize), 1);
    tail.position.set(f0.P.x + 0.01 * L, 0, 0);
    body.add(tail);
    anims.push((tt) => { tail.rotation.y = Math.sin(tt * 2.2 + 0.4) * 0.34; });
    for (const [s0, up] of [[0.58, 1], [0.34, -1]]) {
      for (let k = 0; k < 4; k++) {
        const s = s0 - k * 0.065;
        const fr = curveFrame(curve, s);
        const sp = ctx.fin(DRAGON_SPINE, finSoft, { thickness: 0.009 * L, radial: 'up' });
        sp.scale.set(L * 0.075, (up > 0 ? 1 : -1) * Hh * 0.24, 1);
        sp.position.set(fr.P.x, fr.P.y + (up > 0 ? ryF(s) * 0.80 : -ryF(s) * 0.80), 0);
        sp.rotation.z = Math.atan2(fr.T.y, fr.T.x);
        body.add(sp);
      }
    }
  }
  ctx.swimSpeed = 1.65;
  ctx.heavy = true;
  ctx.noseX = 0.54 * L;
}

function buildPlesioKind(ctx) {
  const { id, m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const shortNeck = id === 'kronosaurus';
  const CP = shortNeck
    ? [[-0.47, 0.0], [-0.34, 0.01], [-0.20, 0.03], [-0.02, 0.05], [0.14, 0.06], [0.24, 0.10], [0.31, 0.12]]
    : [[-0.47, 0.0], [-0.34, 0.01], [-0.20, 0.03], [-0.02, 0.05], [0.14, 0.06], [0.26, 0.11], [0.38, 0.17], [0.50, 0.21]];
  const curve = curveFrom(CP.map(([x, y]) => [x * L, y * Hh, 0]));
  const g = shortNeck
    ? profileFn([[0, 0.04], [0.08, 0.28], [0.25, 0.80], [0.45, 1.0], [0.62, 1.0], [0.76, 0.86], [0.9, 0.72], [1, 0.60]])
    : profileFn([[0, 0.04], [0.08, 0.26], [0.24, 0.80], [0.40, 1.0], [0.55, 1.0], [0.66, 0.74], [0.78, 0.46], [0.90, 0.40], [1, 0.36]]);
  const ryF = (s) => Hh * 0.5 * g(s) * 1.02;
  const rzF = (s) => Ww * 0.5 * g(s);
  body.add(new THREE.Mesh(curveTubeGeom(curve, { segs: 40, radial: 18, ryFn: ryF, rzFn: rzF, capStart: true }), bodyMat));
  // 머리
  const HB = curveFrame(curve, 1.0);
  const HL = L * (shortNeck ? 0.30 : 0.18), HH = Hh * (shortNeck ? 0.62 : 0.46), HW = Ww * (shortNeck ? 0.66 : 0.52);
  const hm = bodyMetrics({ L: HL, H: HH, W: HW, x0: -HL * 0.5, x1: HL * 0.5, peak: 0.52, ped: 0.74, backPow: 1.0, nosePow: 1.5, noseExp: 0.68, belly: 0.86, back: 1.05 });
  const hx = HB.P.x + HL * 0.30, hy = HB.P.y + HH * 0.02;
  const tilt = shortNeck ? 0.03 : 0.08;
  const head = new THREE.Mesh(loftGeom(hm, { rings: 14, radial: 16 }), bodyMat);
  head.position.set(hx, hy, 0);
  head.rotation.z = tilt;
  body.add(head);
  // 눈
  const eyeR = Math.max(0.013 * L, HH * 0.17) * (m.eyes || 1) * 0.6;
  const exL = HL * 0.08, eyL = HH * 0.13;
  ctx.addEye(hx + exL * Math.cos(tilt) - eyL * Math.sin(tilt), hy + exL * Math.sin(tilt) + eyL * Math.cos(tilt), hm.zAt(exL, eyL) * 0.94, eyeR);
  // 입선 + 이빨
  if (!ctx.silhouette) {
    for (const side of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= 5; k++) {
        const f = k / 5;
        const lx = lerpN(hm.x1 - 0.02 * HL, hm.x1 - 0.38 * HL, f);
        const ly = lerpN(-0.06 * HH, -0.22 * HH, f) + Math.sin(f * Math.PI) * 0.03 * HH;
        const wx = hx + lx * Math.cos(tilt) - ly * Math.sin(tilt), wy = hy + lx * Math.sin(tilt) + ly * Math.cos(tilt);
        pts.push(V3(wx, wy, side * (hm.zAt(lx, ly) + 0.002 * L)));
      }
      ctx.surfaceTube(pts, Math.max(0.0024 * L, 0.003), ctx.mouthMat);
      const nT = shortNeck ? 6 : 4;
      for (let i = 0; i < nT; i++) {
        const f = i / Math.max(1, nT - 1);
        const lx = lerpN(hm.x1 - 0.07 * HL, hm.x1 - 0.43 * HL, f);
        const ly = lerpN(-0.06 * HH, -0.24 * HH, f);
        const h = L * (shortNeck ? 0.040 : 0.026) * (1 - f * 0.3);
        const wx = hx + lx * Math.cos(tilt) - ly * Math.sin(tilt), wy = hy + lx * Math.sin(tilt) + ly * Math.cos(tilt);
        const up = new THREE.Mesh(sCone4(), ctx.boneMat);
        up.scale.set(0.011 * L, h, 0.009 * L);
        up.rotation.z = Math.PI + tilt;
        up.position.set(wx, wy - h * 0.42, side * hm.zAt(lx, ly) * 0.8);
        body.add(up);
      }
    }
  }
  // 네 개의 큰 노 지느러미
  for (const [sF, sc, ph, syK] of [[0.60, 1.0, 0, 0.78], [0.30, 0.82, 0.6, 0.62]]) {
    const fr = curveFrame(curve, sF);
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT_WING, finSoft, { thickness: Math.max(0.010, L * 0.011), radial: 'left' });
      pm.scale.set(L * 0.26 * sc, Hh * syK * sc, 1);
      pm.position.set(fr.P.x, fr.P.y - ryF(sF) * 0.22, side * rzF(sF) * 0.86);
      pm.rotation.y = side * 0.60;
      pm.rotation.z = 0.22;
      body.add(pm);
      anims.push((tt) => {
        pm.rotation.z = 0.22 + Math.sin(tt * 1.15 + ph + side * 0.5) * 0.16;
        pm.rotation.y = side * 0.60 + Math.sin(tt * 1.15 + ph + side * 0.5 + 0.7) * 0.12;
      });
    }
  }
  // 짧은 꼬리지느러미
  {
    const f0 = curveFrame(curve, 0.0);
    const fin = ctx.fin(V2_TAILS.fan, finSoft, { thickness: 0.009 * L, radial: 'left' });
    fin.scale.set(L * 0.10, Hh * 0.40, 1);
    fin.position.set(f0.P.x + 0.015 * L, 0, 0);
    body.add(fin);
    anims.push((tt) => { fin.rotation.y = Math.sin(tt * 1.8) * 0.3; });
  }
  ctx.swimSpeed = 1.25;
  ctx.heavy = true;
  ctx.noseX = hx + HL * 0.5;
}

function buildDunkleKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const mm = bodyMetrics({
    L: L * 0.9, H: Hh, W: Ww, x0: -0.42 * L, x1: 0.30 * L,
    peak: 0.56, ped: 0.17, backPow: 1.15, nosePow: 1.85, noseExp: 0.62, belly: 0.94, back: 1.04,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 28, radial: 22 }), bodyMat));
  // 머리 갑옷 — 뼈 판이 덮은 커다란 머리
  const plateMat = ctx.silhouette ? bodyMat : mat(shade(m.color, 1.45), { roughness: 0.4, metalness: 0.28 });
  const hL = L * 0.36, hx0 = 0.12 * L;
  const hm = bodyMetrics({ L: hL, H: Hh * 1.04, W: Ww * 1.04, x0: -hL * 0.5, x1: hL * 0.5, peak: 0.5, ped: 0.82, backPow: 1.0, nosePow: 1.75, noseExp: 0.56, belly: 0.88, back: 1.05 });
  const hcx = hx0 + hL * 0.46;
  const head = new THREE.Mesh(loftGeom(hm, { rings: 16, radial: 18 }), plateMat);
  head.position.set(hcx, 0.02 * Hh, 0);
  body.add(head);
  // 갑옷 판 경계선
  if (!ctx.silhouette) {
    for (let i = 0; i < 4; i++) {
      const lx = -hL * 0.32 + i * hL * 0.16;
      for (const side of [-1, 1]) {
        const pts = [];
        for (let k = 0; k <= 4; k++) {
          const f = k / 4;
          const y = lerpN(hm.top(lx) * 0.86, hm.bot(lx) * 0.60, f);
          pts.push(V3(hcx + lx + (f - 0.5) * 0.02 * L, y, side * (hm.zAt(lx, y) + 0.0015 * L)));
        }
        ctx.surfaceTube(pts, Math.max(0.0024 * L, 0.003), ctx.lineMat);
      }
    }
  }
  // 뼈 가위턱 — 위·아래 날카로운 판
  if (!ctx.silhouette) {
    const shears = [
      { y: -0.03 * Hh, d: -1, s: 1.0 },
      { y: -0.20 * Hh, d: 1, s: 0.86 },
    ];
    for (const sh of shears) {
      const bl = ctx.fin([[0.2, 0.28], [-0.2, 0.10], [-0.72, -0.26], [-0.42, 0.16], [-0.2, 0.42]], mat(shade(m.belly || '#d8dcc8', 0.80), { roughness: 0.3, metalness: 0.35 }), { thickness: 0.02 * L, radial: 'left', smooth: false });
      bl.scale.set(L * 0.14, Hh * 0.32, 1);
      if (sh.d < 0) bl.scale.y = -Hh * 0.32;
      bl.position.set(hcx + hL * 0.54, sh.y, 0);
      bl.rotation.y = sh.d > 0 ? 0 : 0;
      body.add(bl);
    }
    ctx.sideLine((f) => {
      const x = lerpN(hcx + hL * 0.5, hcx - hL * 0.34, f);
      return { x, y: -0.12 * Hh - Math.sin(f * Math.PI * 0.7) * 0.04 * Hh };
    }, 4, Math.max(0.0026 * L, 0.0032), ctx.mouthMat);
  }
  // 등 갑옷 마디
  if (!ctx.silhouette) {
    for (let i = 0; i < 6; i++) {
      const x = 0.10 * L - i * 0.08 * L;
      if (mm.top(x) < 0.01 * Hh) continue;
      const pl = new THREE.Mesh(sSphereLo(), plateMat);
      pl.scale.set(0.035 * L, 0.05 * Hh, 0.018 * L);
      pl.position.set(x, mm.top(x) - 0.008 * Hh, 0);
      body.add(pl);
    }
  }
  // 눈
  const eyeR = Math.max(0.013 * L, Hh * 0.07) * (m.eyes || 1) * 0.9;
  ctx.addEye(hcx + hL * 0.14, 0.16 * Hh, hm.zAt(hL * 0.14, 0.16 * Hh) * 0.96 + hcx - hcx, eyeR);
  // 지느러미들
  {
    const tail = ctx.fin(V2_TAILS.crescent, finMat, { thickness: 0.012 * L, radial: 'left', corners: [3, 9] });
    tail.scale.set(L * 0.20 * Math.min(1.3, ctx.tailSize), Hh * 0.80 * Math.min(1.3, ctx.tailSize), 1);
    tail.position.set(mm.x0 + 0.012 * L, 0, 0);
    body.add(tail);
    anims.push((tt) => { tail.rotation.y = Math.sin(tt * 2.2 + 0.4) * 0.32; });
    const dm = ctx.fin(V2_DORSAL.hump, finMat, { thickness: 0.011 * L, radial: 'up' });
    dm.scale.set(L * 0.22, Hh * 0.62, 1);
    dm.position.set(-0.06 * L, mm.top(-0.06 * L) + 0.01 * Hh, 0);
    body.add(dm);
    const am = ctx.fin(V2_DORSAL.hump, finSoft, { thickness: 0.010 * L, radial: 'up' });
    am.scale.set(L * 0.16, -Hh * 0.40, 1);
    am.position.set(-0.16 * L, mm.bot(-0.16 * L) - 0.01 * Hh, 0);
    body.add(am);
    const px = 0.10 * L, py = -0.20 * Hh;
    paddleFinPair(ctx, { x: px, y: py, z: mm.zAt(px, py) - 0.01 * L, sx: L * 0.20, sy: Hh * 0.50, baseY: 0.68, zRot: 0.18, speed: 2.2 });
    const vx = -0.10 * L, vy = -0.34 * Hh;
    paddleFinPair(ctx, { x: vx, y: vy, z: mm.zAt(vx, vy) * 0.8, sx: L * 0.10, sy: Hh * 0.28, baseY: 0.45, zRot: 0.2, speed: 2.0, phase: 0.4, shape: V2_PELV });
  }
  ctx.swimSpeed = 1.9;
  ctx.heavy = true;
  ctx.noseX = hcx + hL * 0.5;
}

function buildLivyatanKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const mm = bodyMetrics({
    L: L * 0.96, H: Hh, W: Ww, x0: -0.455 * L, x1: 0.485 * L,
    peak: 0.42, ped: 0.10, backPow: 1.08, nosePow: 1.30, noseExp: 0.50, belly: 1.0, back: 1.04,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 34, radial: 22 }), bodyMat));
  // 거대한 사각 이마(향유기관)
  const fore = new THREE.Mesh(sSphere(), bodyMat);
  fore.scale.set(L * 0.23, Hh * 0.42, Ww * 0.46);
  fore.position.set(0.30 * L, 0.10 * Hh, 0);
  body.add(fore);
  // 가느다란 아래턱 + 어른 팔만 한 이빨
  const jawCurve = curveFrom([[0.02 * L, -0.30 * Hh, 0], [0.24 * L, -0.34 * Hh, 0], [0.44 * L, -0.30 * Hh, 0], [0.52 * L, -0.26 * Hh, 0]]);
  body.add(new THREE.Mesh(curveTubeGeom(jawCurve, {
    segs: 14, radial: 12,
    ryFn: (s) => Hh * lerpN(0.11, 0.055, s), rzFn: (s) => Ww * lerpN(0.17, 0.085, s), capStart: true, capEnd: true,
  }), ctx.silhouette ? bodyMat : mat(m.belly || '#e8eef2', { roughness: 0.55 })));
  if (!ctx.silhouette) {
    const toothMat = mat('#eef0e0', { roughness: 0.35, metalness: 0.1 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const f = i / 6;
        const x = lerpN(0.10 * L, 0.48 * L, f);
        const h = L * lerpN(0.060, 0.085, Math.sin(f * Math.PI));
        const t = new THREE.Mesh(sCone4(), toothMat);
        t.scale.set(0.020 * L, h, 0.016 * L);
        t.position.set(x, -0.30 * Hh + h * 0.42, side * Ww * lerpN(0.09, 0.05, f));
        t.rotation.z = 0.10;
        body.add(t);
      }
    }
  }
  // 입선
  ctx.sideLine((f) => {
    const x = lerpN(mm.x1 - 0.01 * L, mm.x1 - 0.27 * L, f);
    return { x, y: -0.07 * Hh - Math.sin(f * Math.PI * 0.62) * 0.17 * Hh };
  }, 6, Math.max(0.003 * L, 0.004), ctx.mouthMat);
  // 눈 (작게)
  const eyeR = Math.max(0.012 * L, Hh * 0.05);
  ctx.addEye(0.27 * L, -0.06 * Hh, mm.zAt(0.27 * L, -0.06 * Hh) + 0.02 * Ww, eyeR);
  // 가슴지느러미·꼬리지느러미·작은 등
  {
    const px = 0.16 * L, py = -0.26 * Hh;
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT, finSoft, { thickness: 0.016 * L, radial: 'left' });
      pm.scale.set(L * 0.20, Hh * 0.24, 1);
      pm.position.set(px, py, side * (mm.zAt(px, py) - 0.01 * L));
      pm.rotation.y = side * 0.62;
      pm.rotation.z = 0.30;
      body.add(pm);
      anims.push((tt) => { pm.rotation.y = side * 0.62 + Math.sin(tt * 1.2 + side) * 0.12; });
    }
    const FLUKE = [[0.12, 0.06], [-0.18, 0.34], [-0.56, 0.66], [-1.06, 0.78], [-0.78, 0.34], [-0.52, 0.06], [-0.42, 0], [-0.52, -0.06], [-0.78, -0.34], [-1.06, -0.78], [-0.56, -0.66], [-0.18, -0.34], [0.12, -0.06]];
    const fg = finGeom(FLUKE, { thickness: 0.022 * L, radial: 'left', corners: [3, 9] });
    fg.rotateX(-Math.PI / 2);
    const fluke = new THREE.Mesh(fg, finMat);
    fluke.scale.set(L * 0.23, 1, Ww * 0.78);
    fluke.position.set(mm.x0 + 0.015 * L, 0, 0);
    body.add(fluke);
    anims.push((tt) => { fluke.rotation.z = Math.sin(tt * 1.15 - 0.6) * 0.16; });
    const dm = ctx.fin(V2_DORSAL.hump, finMat, { thickness: 0.014 * L, radial: 'up' });
    dm.scale.set(L * 0.14, Hh * 0.28, 1);
    dm.position.set(-0.12 * L, mm.top(-0.12 * L) + 0.01 * Hh, 0);
    body.add(dm);
  }
  if (has('scar') && !ctx.silhouette) {
    for (const [dx, len] of [[0, 0.09], [0.05, 0.06]]) {
      const pts = [];
      for (let k = 0; k <= 3; k++) {
        const f = k / 3;
        const x = 0.10 * L - dx * L - f * len * L, y = 0.16 * Hh + f * 0.06 * Hh;
        pts.push(V3(x, y, mm.zAt(x, y) + 0.002 * L));
      }
      ctx.surfaceTube(pts, Math.max(0.0026 * L, 0.0034), ctx.lineMat);
    }
  }
  ctx.swimSpeed = 1.15;
  ctx.heavy = true;
  ctx.noseX = mm.x1 + 0.03 * L;
}

function buildBasiloKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const mm = bodyMetrics({
    L: L * 0.94, H: Hh, W: Ww, x0: -0.46 * L, x1: 0.36 * L,
    peak: 0.58, ped: 0.10, backPow: 1.25, nosePow: 1.9, noseExp: 0.56, belly: 0.95, back: 1.04,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 34, radial: 20 }), bodyMat));
  // 작은 머리 + 이빨
  const snCurve = curveFrom([[0.28 * L, 0.0, 0], [0.40 * L, -0.01 * Hh, 0], [0.49 * L, -0.02 * Hh, 0]]);
  body.add(new THREE.Mesh(curveTubeGeom(snCurve, {
    segs: 10, radial: 14,
    ryFn: (s) => Hh * lerpN(0.62, 0.24, Math.pow(s, 0.8)), rzFn: (s) => Ww * lerpN(0.60, 0.22, Math.pow(s, 0.8)), capEnd: true,
  }), bodyMat));
  if (!ctx.silhouette) {
    ctx.sideLine((f) => {
      const x = lerpN(0.485 * L, 0.28 * L, f);
      return { x, y: -0.04 * Hh - Math.sin(f * Math.PI * 0.75) * 0.12 * Hh };
    }, 5, Math.max(0.0026 * L, 0.0032), ctx.mouthMat);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const f = i / 5;
        const x = lerpN(0.45 * L, 0.25 * L, f);
        const h = L * 0.030 * (1 - f * 0.25);
        const t = new THREE.Mesh(sCone4(), ctx.boneMat);
        t.scale.set(0.010 * L, h, 0.008 * L);
        t.rotation.z = Math.PI;
        t.position.set(x, -0.04 * Hh - h * 0.42, side * Ww * lerpN(0.14, 0.26, f));
        body.add(t);
      }
    }
  }
  const eyeR = Math.max(0.012 * L, Hh * 0.11) * (m.eyes || 1);
  ctx.addEye(0.35 * L, 0.10 * Hh, Ww * 0.42, eyeR);
  // 작은 가슴지느러미·등지느러미·가로 꼬리
  {
    const px = 0.22 * L, py = -0.18 * Hh;
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT, finSoft, { thickness: 0.012 * L, radial: 'left' });
      pm.scale.set(L * 0.11, Hh * 0.34, 1);
      pm.position.set(px, py, side * (mm.zAt(px, py) - 0.008 * L));
      pm.rotation.y = side * 0.62;
      pm.rotation.z = 0.3;
      body.add(pm);
      anims.push((tt) => { pm.rotation.y = side * 0.62 + Math.sin(tt * 1.3 + side) * 0.12; });
    }
    const dm = ctx.fin(V2_DORSAL.hump, finMat, { thickness: 0.011 * L, radial: 'up' });
    dm.scale.set(L * 0.10, Hh * 0.30, 1);
    dm.position.set(-0.10 * L, mm.top(-0.10 * L) + 0.005 * Hh, 0);
    body.add(dm);
    const FLUKE = [[0.12, 0.06], [-0.18, 0.34], [-0.56, 0.66], [-1.06, 0.78], [-0.78, 0.34], [-0.52, 0.06], [-0.42, 0], [-0.52, -0.06], [-0.78, -0.34], [-1.06, -0.78], [-0.56, -0.66], [-0.18, -0.34], [0.12, -0.06]];
    const fg = finGeom(FLUKE, { thickness: 0.016 * L, radial: 'left', corners: [3, 9] });
    fg.rotateX(-Math.PI / 2);
    const fluke = new THREE.Mesh(fg, finMat);
    fluke.scale.set(L * 0.17, 1, Ww * 0.62);
    fluke.position.set(mm.x0 + 0.015 * L, 0, 0);
    body.add(fluke);
    anims.push((tt) => { fluke.rotation.z = Math.sin(tt * 1.6 - 0.6) * 0.22; });
  }
  anims.push((tt) => { body.rotation.y = Math.sin(tt * 1.5) * 0.045; });
  ctx.swimSpeed = 1.6;
  ctx.heavy = true;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.65) * Hh * 0.04; body.rotation.z = Math.sin(tt * 0.5) * 0.03; };
  ctx.noseX = 0.50 * L;
}

function buildPerucetusKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const mm = bodyMetrics({
    L: L * 0.98, H: Hh, W: Ww, x0: -0.44 * L, x1: 0.46 * L,
    peak: 0.46, ped: 0.12, backPow: 1.15, nosePow: 1.55, noseExp: 0.56, belly: 1.0, back: 1.02,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 34, radial: 24 }), bodyMat));
  // 작은 머리·주둥이
  const sn = curveFrom([[0.32 * L, -0.06 * Hh, 0], [0.44 * L, -0.09 * Hh, 0], [0.51 * L, -0.11 * Hh, 0]]);
  body.add(new THREE.Mesh(curveTubeGeom(sn, {
    segs: 10, radial: 14,
    ryFn: (s) => Hh * lerpN(0.32, 0.16, s), rzFn: (s) => Ww * lerpN(0.34, 0.18, s), capEnd: true,
  }), bodyMat));
  ctx.sideLine((f) => {
    const x = lerpN(0.50 * L, 0.30 * L, f);
    return { x, y: -0.13 * Hh - Math.sin(f * Math.PI * 0.7) * 0.09 * Hh };
  }, 5, Math.max(0.003 * L, 0.004), ctx.mouthMat);
  const eyeR = Math.max(0.010 * L, Hh * 0.035) * (m.eyes || 1) / 0.45 * 0.45;
  ctx.addEye(0.375 * L, -0.02 * Hh, Ww * 0.30, eyeR);
  // 아주 작은 가슴지느러미·꼬리지느러미 (등지느러미 없음)
  {
    const px = 0.22 * L, py = -0.30 * Hh;
    for (const side of [-1, 1]) {
      const pm = ctx.fin(V2_PECT, finSoft, { thickness: 0.014 * L, radial: 'left' });
      pm.scale.set(L * 0.12, Hh * 0.13, 1);
      pm.position.set(px, py, side * (mm.zAt(px, py) - 0.01 * L));
      pm.rotation.y = side * 0.6;
      pm.rotation.z = 0.35;
      body.add(pm);
      anims.push((tt) => { pm.rotation.y = side * 0.6 + Math.sin(tt * 1.0 + side) * 0.12; });
    }
    const FLUKE = [[0.12, 0.06], [-0.18, 0.34], [-0.56, 0.66], [-1.06, 0.78], [-0.78, 0.34], [-0.52, 0.06], [-0.42, 0], [-0.52, -0.06], [-0.78, -0.34], [-1.06, -0.78], [-0.56, -0.66], [-0.18, -0.34], [0.12, -0.06]];
    const fg = finGeom(FLUKE, { thickness: 0.022 * L, radial: 'left', corners: [3, 9] });
    fg.rotateX(-Math.PI / 2);
    const fluke = new THREE.Mesh(fg, finMat);
    fluke.scale.set(L * 0.16, 1, Ww * 0.42);
    fluke.position.set(mm.x0 + 0.015 * L, 0, 0);
    body.add(fluke);
    anims.push((tt) => { fluke.rotation.z = Math.sin(tt * 1.0 - 0.6) * 0.14; });
  }
  ctx.swimSpeed = 1.0;
  ctx.heavy = true;
  ctx.noseX = 0.51 * L;
}

function buildIchthyoKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  const mm = bodyMetrics({
    L: L * 0.86, H: Hh, W: Ww, x0: -0.455 * L, x1: 0.30 * L,
    peak: 0.60, ped: 0.10, backPow: 1.3, nosePow: 1.9, noseExp: 0.60, belly: 0.94, back: 1.04,
  });
  ctx.mm = mm;
  body.add(new THREE.Mesh(loftGeom(mm, { rings: 30, radial: 20 }), bodyMat));
  // 길고 뾰족한 주둥이
  const sn = curveFrom([[0.24 * L, 0.0, 0], [0.38 * L, 0.0, 0], [0.51 * L, 0.0, 0]]);
  body.add(new THREE.Mesh(curveTubeGeom(sn, {
    segs: 12, radial: 12,
    ryFn: (s) => Hh * lerpN(0.46, 0.06, Math.pow(s, 0.8)), rzFn: (s) => Ww * lerpN(0.46, 0.06, Math.pow(s, 0.8)), capEnd: true,
  }), bodyMat));
  if (!ctx.silhouette) {
    ctx.sideLine((f) => {
      const x = lerpN(0.50 * L, 0.22 * L, f);
      return { x, y: -0.05 * Hh - Math.sin(f * Math.PI * 0.7) * 0.08 * Hh };
    }, 5, Math.max(0.0024 * L, 0.003), ctx.mouthMat);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const f = i / 7;
        const x = lerpN(0.46 * L, 0.20 * L, f);
        const h = L * 0.016 * (1 - f * 0.3);
        const t = new THREE.Mesh(sCone4(), ctx.boneMat);
        t.scale.set(0.008 * L, h, 0.006 * L);
        t.rotation.z = Math.PI;
        t.position.set(x, -0.05 * Hh - h * 0.42, side * Ww * lerpN(0.08, 0.24, f));
        body.add(t);
      }
    }
  }
  // 큰 눈
  const eyeR = Math.max(0.014 * L, Hh * 0.20) * (m.eyes || 1) * 0.95;
  const ex = 0.22 * L, ey = 0.10 * Hh;
  ctx.addEye(ex, ey, mm.zAt(ex, ey) * 0.94, eyeR);
  // 등지느러미·꼬리·네 지느러미
  {
    const dm = ctx.fin(V2_DORSAL[m.dorsal] || V2_DORSAL.shark, finMat, { thickness: 0.012 * L, radial: 'up', corners: [3] });
    dm.scale.set(L * 0.20, Hh * 0.78, 1);
    dm.position.set(-0.02 * L, mm.top(-0.02 * L) + 0.01 * Hh, 0);
    body.add(dm);
    const am = ctx.fin(V2_DORSAL.hump, finSoft, { thickness: 0.009 * L, radial: 'up' });
    am.scale.set(L * 0.10, -Hh * 0.34, 1);
    am.position.set(-0.24 * L, mm.bot(-0.24 * L) - 0.005 * Hh, 0);
    body.add(am);
    const tail = ctx.fin(V2_TAILS.crescent, finMat, { thickness: 0.012 * L, radial: 'left', corners: [3, 9] });
    tail.scale.set(L * 0.19 * Math.min(1.3, ctx.tailSize), Hh * 0.92 * Math.min(1.3, ctx.tailSize), 1);
    tail.position.set(mm.x0 + 0.01 * L, 0, 0);
    body.add(tail);
    anims.push((tt) => { tail.rotation.y = Math.sin(tt * 2.4 + 0.4) * 0.34; });
    const px = 0.14 * L, py = -0.18 * Hh;
    paddleFinPair(ctx, { x: px, y: py, z: mm.zAt(px, py) * 0.94, sx: L * 0.14, sy: Hh * 0.44, baseY: 0.68, zRot: 0.2, speed: 2.4 });
    const rx = -0.12 * L, ry = -0.16 * Hh;
    paddleFinPair(ctx, { x: rx, y: ry, z: mm.zAt(rx, ry) * 0.94, sx: L * 0.10, sy: Hh * 0.34, baseY: 0.68, zRot: 0.22, speed: 2.4, phase: 0.5 });
  }
  ctx.swimSpeed = 2.1;
  ctx.heavy = true;
  ctx.noseX = 0.52 * L;
}

function buildOrthoKind(ctx) {
  const { m, L, Hh, Ww, body, bodyMat, finMat, finSoft, anims, has } = ctx;
  // 곧은 원뿔 껍데기 — 뒤 꼭지에서 앞 입구까지
  const shellCurve = curveFrom([[-0.47 * L, 0, 0], [-0.20 * L, 0, 0], [0.08 * L, 0, 0], [0.32 * L, 0, 0]]);
  const rF = (s) => Ww * 0.5 * (0.05 + 0.84 * Math.pow(s, 0.86));
  body.add(new THREE.Mesh(curveTubeGeom(shellCurve, {
    segs: 28, radial: 20, ryFn: (s) => rF(s) * (Hh / Ww), rzFn: rF, capStart: true,
  }), bodyMat));
  // 껍데기 마디 주름
  if (!ctx.silhouette) {
    for (let i = 0; i < 9; i++) {
      const s = 0.14 + i * 0.095;
      const fr = curveFrame(shellCurve, s);
      const rr = rF(s);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.10, 5, 20), ctx.lineMat);
      ring.scale.set(rr * 1.0, rr * (Hh / Ww) * 1.0, Math.max(0.006 * L, rr * 0.20));
      ring.position.copy(fr.P);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), fr.T);
      body.add(ring);
    }
  }
  // 머리 + 눈
  const head = new THREE.Mesh(sSphere(), bodyMat);
  head.scale.set(L * 0.07, Hh * 0.34, Ww * 0.34);
  head.position.set(0.36 * L, 0, 0);
  body.add(head);
  const eyeR = Math.max(0.013 * L, Hh * 0.16) * (m.eyes || 1) * 0.6;
  ctx.addEye(0.37 * L, 0.06 * Hh, Ww * 0.26, eyeR);
  // 열 개의 짧은 촉수 — 앞으로 뻗어 아래로 말린다
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.2;
    const ay = Math.cos(a), az = Math.sin(a);
    const base = [0.40 * L, ay * Hh * 0.18, az * Ww * 0.20];
    const len = L * 0.16;
    const pts = [
      base,
      [base[0] + len * 0.5, base[1] + ay * Hh * 0.10, base[2] + az * Ww * 0.12],
      [base[0] + len * 0.9, base[1] + ay * Hh * 0.14 - Hh * 0.06, base[2] + az * Ww * 0.16],
      [base[0] + len * 1.15, base[1] + ay * Hh * 0.06 - Hh * 0.14, base[2] + az * Ww * 0.14],
    ];
    ctx.barbel(pts, Hh * 0.055, Hh * 0.012, bodyMat, { sway: 0.10, speed: 1.8, phase: i * 0.6, segs: 8, up: [0, 1, 0], anim: true });
  }
  // 깔대기
  if (!ctx.silhouette) {
    const fun = new THREE.Mesh(sCone(), bodyMat);
    fun.scale.set(Hh * 0.09, Hh * 0.26, Hh * 0.09);
    fun.rotation.z = -1.9;
    fun.position.set(0.34 * L, -Hh * 0.24, 0);
    body.add(fun);
  }
  ctx.swimSpeed = 1.35;
  ctx.heavy = true;
  ctx.noDefaultAnim = true;
  ctx.onUpdate = (tt) => { body.position.y = Math.sin(tt * 0.65) * Hh * 0.04; body.rotation.z = Math.sin(tt * 0.5) * 0.03; };
  ctx.noseX = 0.55 * L;
}

/* ────────────────────────────── 빌더 등록 ────────────────────────────── */
const DRAGON_IDS = new Set(['lakerdragon', 'waterfalldragon', 'swampking', 'coraldragon', 'leviathan', 'dragonking', 'infernoleviathan', 'legenddragonfish', 'blossomdragon', 'crystaldragon', 'waterfallserpent', 'canyonwyrm', 'nebulaserpent', 'auroraserpent', 'auroradragon', 'skyreefdragon', 'galacticleviathan']);
const KIND_BUILDERS = {
  fish: (ctx) => (ctx.id === 'turtle' ? buildTurtleKind(ctx) : buildFishKind(ctx)),
  long: buildLongKind,
  eel: buildEelKind,
  ray: buildRayKind,
  angler: buildAnglerKind,
  blob: buildBlobKind,
  horse: buildSeahorseKind,
  shrimp: buildShrimpKind,
  whale: (ctx) => (DRAGON_IDS.has(ctx.id) ? buildDragonKind(ctx) : buildWhaleKind(ctx)),
  orca: buildWhaleKind,
  kraken: buildOctopusKind,
  squid: (ctx) => (ctx.id === 'crimsonoctopus' ? buildOctopusKind(ctx) : buildSquidKind(ctx)),
  mosasaur: buildMosasaurKind,
  plesio: buildPlesioKind,
  krono: buildPlesioKind,
  dunkle: buildDunkleKind,
  livyatan: buildLivyatanKind,
  basilo: buildBasiloKind,
  perucetus: buildPerucetusKind,
  ichthyo: buildIchthyoKind,
  ortho: buildOrthoKind,
};
const NO_V2 = new Set(['croc', 'shark', 'hammer', 'saw', 'helico', 'crab']);

export function buildFishV2(def, opts = {}) {
  const m = def.model || {};
  const kind = m.kind || 'fish';
  const builder = KIND_BUILDERS[kind];
  if (NO_V2.has(kind) || !builder) return _fallback(def, opts);

  const ctx = makeCtx(def, opts);
  const { group, body, anims, L, Hh, silhouette } = ctx;
  builder(ctx);

  const phase = (def.id ? def.id.length * 0.73 : 1) % TAU;
  const swimSpeed = ctx.swimSpeed || 2.2;
  const heavy = !!ctx.heavy;
  group.userData.update = (t) => {
    const tt = t * swimSpeed + phase;
    for (const fn of anims) fn(tt);
    if (ctx.onUpdate) ctx.onUpdate(tt, t);
    if (!ctx.noDefaultAnim) {
      body.position.y = Math.sin(tt * 0.7) * Hh * (heavy ? 0.02 : 0.032);
      body.rotation.z = Math.sin(tt * 0.5) * (heavy ? 0.02 : 0.03);
      if (!heavy) body.rotation.y = Math.sin(tt * 0.46 + 0.6) * 0.024;
    }
  };
  group.userData.lengthX = L;
  group.userData.heightH = Hh * 2;
  group.userData.fishId = def.id;
  group.userData.kind = kind;
  group.userData.swimSpeed = swimSpeed;
  group.userData.eyeR = Math.max(0.011 * L, Math.min(0.045 * L, Hh * 0.085));
  // 같은 뼈대 그룹의 정적 파츠 병합 + 애니메이션 파츠 보호 (models.js 에서 주입)
  if (ctx.finish) ctx.finish(group);
  return group;
}

// __APPEND_POINT__
