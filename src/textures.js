// 🎨 낚시의 섬 — 절차적 캔버스 텍스처 모음
// 외부 이미지 없이 나뭇결·기와·아스팔트·모래·물거품·구름 등을 만든다.
// DOM 이 없는 테스트 환경에서는 전부 null 을 돌려주고, 재질은 단색으로 떨어진다.
import * as THREE from '../vendor/three.module.js';

const cache = new Map();

// 그리기는 논리 좌표(0..w)로 하되 실제 픽셀은 SS배로 그린다 → 512px 텍스처가 1024px 로 선명해진다.
const SS = 2;
let MAX_ANISO = 8;

// 렌더러의 최대 이방성 필터링을 알려 준다 (main.js 부팅 시 1회).
export function setMaxAnisotropy(v) {
  const n = Number.isFinite(v) ? Math.floor(v) : 8;
  MAX_ANISO = Math.max(1, Math.min(16, n || 8));
  return MAX_ANISO;
}
export function maxAnisotropy() { return MAX_ANISO; }

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const cv = document.createElement('canvas');
  cv.width = w * SS; cv.height = h * SS;
  const ctx = cv.getContext('2d');
  if (ctx && ctx.setTransform) ctx.setTransform(SS, 0, 0, SS, 0, 0);
  return cv;
}

function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finish(cv, { repeat = [1, 1], srgb = true, aniso = 0, key = '' } = {}) {
  if (!cv) return null;
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;              // 캐시 텍스처는 dispose 하지 않는다
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  // 0(기본)이면 기기 최대 이방성(최대 16) → 비스듬한 지면·도로도 뭉개지지 않는다
  tex.anisotropy = aniso > 0 ? Math.min(MAX_ANISO, aniso) : MAX_ANISO;
  tex.needsUpdate = true;
  if (key) tex.name = key;
  return tex;
}

function shades(hex) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const at = (l) => {
    const cc = new THREE.Color();
    cc.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, l)));
    return '#' + cc.getHexString();
  };
  return { at, l: hsl.l, h: hsl.h, s: hsl.s };
}

/* ────────────────────────────── 지형 ────────────────────────────── */
// 지형 위에 곱해지는 밝기 디테일 (풀·흙 얼룩)
export function groundDetail() {
  if (cache.has('ground')) return cache.get('ground');
  const cv = makeCanvas(512, 512);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(77);
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 512, 512);
  // 큰 얼룩
  for (let i = 0; i < 90; i++) {
    const x = R() * 512, y = R() * 512, r = 20 + R() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = 190 + R() * 55;
    g.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    g.addColorStop(1, 'rgba(216,216,216,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 잔풀결
  for (let i = 0; i < 5200; i++) {
    const x = R() * 512, y = R() * 512;
    const v = 150 + R() * 105;
    ctx.strokeStyle = `rgba(${v},${v},${v},${0.14 + R() * 0.3})`;
    ctx.lineWidth = 1 + R() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (R() - 0.5) * 4, y - 2 - R() * 5);
    ctx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    const x = R() * 512, y = R() * 512, r = 1 + R() * 2.4;
    ctx.fillStyle = `rgba(${120 + R() * 60},${120 + R() * 60},${110 + R() * 50},${R() * 0.25})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 고해상도용 잔풀·모래 결 (화면 가까이서도 뭉개지지 않게)
  for (let i = 0; i < 11000; i++) {
    const x = R() * 512, y = R() * 512;
    const v = 155 + R() * 95;
    ctx.strokeStyle = `rgba(${v},${v},${v},${0.10 + R() * 0.20})`;
    ctx.lineWidth = 0.4 + R() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (R() - 0.5) * 2.6, y - 0.8 - R() * 3.2);
    ctx.stroke();
  }
  for (let i = 0; i < 4200; i++) {
    const x = R() * 512, y = R() * 512;
    const v = 120 + R() * 120;
    ctx.fillStyle = `rgba(${v},${v},${v - 6},${0.06 + R() * 0.16})`;
    ctx.fillRect(x, y, 0.6 + R() * 1.1, 0.6 + R() * 1.1);
  }
  const tex = finish(cv, { repeat: [70, 70], srgb: true, key: 'ground' });
  cache.set('ground', tex);
  return tex;
}

export function sandDetail() {
  if (cache.has('sand')) return cache.get('sand');
  const cv = makeCanvas(512, 512);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(31);
  ctx.fillStyle = '#dedad0';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5600; i++) {
    const x = R() * 512, y = R() * 512, r = 0.6 + R() * 1.8;
    const v = R() > 0.5 ? 255 : 150;
    ctx.fillStyle = `rgba(${v},${v - 6},${v - 18},${0.12 + R() * 0.35})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 고운 모래알 (고해상도용)
  for (let i = 0; i < 9000; i++) {
    const x = R() * 512, y = R() * 512, r = 0.25 + R() * 0.8;
    const v = R() > 0.45 ? 255 : 140;
    ctx.fillStyle = `rgba(${v},${v - 5},${v - 14},${0.10 + R() * 0.28})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 물결 자국
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + R() * 0.1})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const y0 = R() * 512;
    for (let x = 0; x <= 512; x += 12) {
      const y = y0 + Math.sin(x * 0.035 + i) * 6;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = finish(cv, { repeat: [40, 40], key: 'sand' });
  cache.set('sand', tex);
  return tex;
}

// 차도: 아스팔트 + 중앙 점선 + 가장자리 실선 (u=폭, v=길이)
export function asphaltTexture() {
  if (cache.has('asphalt')) return cache.get('asphalt');
  const W = 256, H = 512;
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(2026);
  ctx.fillStyle = '#4a4c52';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) {
    const x = R() * W, y = R() * H, r = 0.4 + R() * 1.1;
    const v = 50 + R() * 52;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.25 + R() * 0.45})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 아스팔트 골재 알갱이 (고해상도용 — 가까이서도 도로가 부드럽게 뭉개지지 않는다)
  for (let i = 0; i < 9000; i++) {
    const x = R() * W, y = R() * H, r = 0.25 + R() * 0.8;
    const v = 46 + R() * 66;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 7},${0.3 + R() * 0.5})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 패인 자국
  for (let i = 0; i < 30; i++) {
    ctx.strokeStyle = `rgba(28,30,34,${0.2 + R() * 0.3})`;
    ctx.lineWidth = 1 + R() * 2;
    ctx.beginPath();
    const x = R() * W, y = R() * H;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (R() - 0.5) * 40, y + (R() - 0.5) * 40);
    ctx.stroke();
  }
  // 가장자리선
  ctx.fillStyle = 'rgba(232,226,204,0.72)';
  ctx.fillRect(W * 0.055, 0, 4, H);
  ctx.fillRect(W * 0.945 - 4, 0, 4, H);
  // 중앙 점선 (타일당 2개)
  ctx.fillStyle = 'rgba(240,226,150,0.8)';
  ctx.fillRect(W / 2 - 3, H * 0.06, 6, H * 0.30);
  ctx.fillRect(W / 2 - 3, H * 0.56, 6, H * 0.30);
  const tex = finish(cv, { repeat: [1, 1], key: 'asphalt' });
  cache.set('asphalt', tex);
  return tex;
}

/* ────────────────────────────── 목재·석재·기와 ────────────────────────────── */
export function woodTexture({ base = '#9a7146', dark = '#6b4a2a', planks = 6, vertical = false, nails = true, seed = 5 } = {}) {
  const key = `wood:${base}:${dark}:${planks}:${vertical}:${nails}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const S = 512;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  const sh = shades(base);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  const pw = S / planks;
  for (let p = 0; p < planks; p++) {
    ctx.save();
    ctx.translate(vertical ? p * pw : 0, vertical ? 0 : p * pw);
    if (vertical) ctx.rotate(0);
    // 판 색 얼룩
    ctx.fillStyle = sh.at(sh.l + (R() - 0.5) * 0.1);
    if (vertical) ctx.fillRect(0, 0, pw, S); else ctx.fillRect(0, 0, S, pw);
    // 나뭇결
    const n = 26;
    for (let i = 0; i < n; i++) {
      const off = (i / n) * pw + (R() - 0.5) * 3;
      ctx.strokeStyle = `rgba(60,36,18,${0.06 + R() * 0.14})`;
      ctx.lineWidth = 0.7 + R() * 1.3;
      ctx.beginPath();
      if (vertical) {
        let x = off;
        for (let y = 0; y <= S; y += 18) {
          x = off + Math.sin(y * 0.03 + i) * 2.2;
          if (y === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      } else {
        let y = off;
        for (let x = 0; x <= S; x += 18) {
          y = off + Math.sin(x * 0.03 + i) * 2.2;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }
    // 옹이
    for (let k = 0; k < 2; k++) {
      const kx = vertical ? pw * (0.2 + R() * 0.6) : R() * S;
      const ky = vertical ? R() * S : pw * (0.2 + R() * 0.6);
      ctx.strokeStyle = `rgba(58,34,16,0.3)`;
      for (let r = 2; r < 9; r += 2.4) {
        ctx.beginPath(); ctx.ellipse(kx, ky, r * 1.5, r, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // 이음새
    ctx.fillStyle = 'rgba(38,24,12,0.55)';
    if (vertical) ctx.fillRect(p * pw, 0, 2, S); else ctx.fillRect(0, p * pw, S, 2);
    ctx.fillStyle = 'rgba(255,235,200,0.10)';
    if (vertical) ctx.fillRect(p * pw + 2, 0, 2, S); else ctx.fillRect(0, p * pw + 2, S, 2);
    if (nails) {
      ctx.fillStyle = 'rgba(40,44,48,0.7)';
      for (const t of [0.15, 0.85]) {
        const nx = vertical ? p * pw + pw * 0.5 : S * t;
        const ny = vertical ? S * t : p * pw + pw * 0.5;
        ctx.beginPath(); ctx.arc(nx, ny, 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(200,205,210,0.35)';
        ctx.beginPath(); ctx.arc(nx - 0.7, ny - 0.7, 1.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(40,44,48,0.7)';
      }
    }
    ctx.restore();
  }
  // 전체 그을린 얼룩
  for (let i = 0; i < 24; i++) {
    const x = R() * S, y = R() * S, r = 10 + R() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(40,26,12,0.14)');
    g.addColorStop(1, 'rgba(40,26,12,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 고운 결 (고해상도용)
  for (let i = 0; i < 2600; i++) {
    const x = R() * S, y = R() * S;
    ctx.strokeStyle = `rgba(52,32,16,${0.04 + R() * 0.10})`;
    ctx.lineWidth = 0.4 + R() * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 6 + R() * 16, y + (R() - 0.5) * 1.2);
    ctx.stroke();
  }
  const tex = finish(cv, { repeat: [1, 1], key });
  cache.set(key, tex);
  return tex;
}

export function shingleTexture(color = '#7a3f2f', seed = 9) {
  const key = `shingle:${color}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const S = 512;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  const sh = shades(color);
  ctx.fillStyle = sh.at(sh.l * 0.72);
  ctx.fillRect(0, 0, S, S);
  const rows = 10, cols = 10;
  const rh = S / rows, cw = S / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + (r % 2 ? cw / 2 : 0);
      const y = r * rh;
      const l = sh.l + (R() - 0.5) * 0.13;
      ctx.fillStyle = sh.at(l);
      ctx.beginPath();
      ctx.moveTo(x + 1, y + rh - 1);
      ctx.lineTo(x + 1, y + rh * 0.22);
      ctx.quadraticCurveTo(x + cw / 2, y, x + cw - 1, y + rh * 0.22);
      ctx.lineTo(x + cw - 1, y + rh - 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // 하이라이트
      ctx.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.07})`;
      ctx.fillRect(x + 2, y + rh * 0.26, cw - 4, 2);
      // 이끼 얼룩
      if (R() > 0.86) {
        ctx.fillStyle = `rgba(90,110,60,${0.12 + R() * 0.2})`;
        ctx.beginPath(); ctx.arc(x + cw * 0.5, y + rh * 0.7, cw * 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  const tex = finish(cv, { repeat: [1, 1], key });
  cache.set(key, tex);
  return tex;
}

export function stoneTexture({ base = '#9a9486', seed = 12 } = {}) {
  const key = `stone:${base}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const S = 512;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  const sh = shades(base);
  ctx.fillStyle = sh.at(sh.l * 0.55);
  ctx.fillRect(0, 0, S, S);
  // 불규칙 판석
  const cells = 5;
  const cs = S / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const jx = (R() - 0.5) * 8, jy = (R() - 0.5) * 8;
      const px = x * cs + 3 + jx, py = y * cs + 3 + jy;
      const w = cs - 6 + (R() - 0.5) * 6, h = cs - 6 + (R() - 0.5) * 6;
      ctx.fillStyle = sh.at(sh.l + (R() - 0.5) * 0.18);
      ctx.beginPath();
      ctx.moveTo(px + w * 0.1, py);
      ctx.lineTo(px + w, py + h * 0.08);
      ctx.lineTo(px + w * 0.94, py + h);
      ctx.lineTo(px, py + h * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,30,28,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,250,${0.04 + R() * 0.08})`;
      ctx.fillRect(px + w * 0.15, py + h * 0.12, w * 0.6, 2);
      // 자갈 점
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(${R() > 0.5 ? 230 : 60},${R() > 0.5 ? 228 : 58},${210},${R() * 0.16})`;
        ctx.beginPath();
        ctx.arc(px + R() * w, py + R() * h, 1 + R() * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = finish(cv, { repeat: [1, 1], key });
  cache.set(key, tex);
  return tex;
}

export function plasterTexture(color = '#c9a05a', seed = 3) {
  const key = `plaster:${color}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const S = 256;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  const sh = shades(color);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = R() * S, y = R() * S, r = 0.7 + R() * 2.2;
    const l = sh.l + (R() - 0.5) * 0.12;
    ctx.fillStyle = sh.at(l);
    ctx.globalAlpha = 0.25 + R() * 0.4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 밑단 물얼룩
  const g = ctx.createLinearGradient(0, S * 0.55, 0, S);
  g.addColorStop(0, 'rgba(60,50,30,0)');
  g.addColorStop(1, 'rgba(60,50,30,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = finish(cv, { repeat: [1, 1], key });
  cache.set(key, tex);
  return tex;
}

export function metalTexture(color = '#c9ced3', seed = 4) {
  const key = `metal:${color}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const S = 256;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  const sh = shades(color);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {
    const y = R() * S;
    ctx.strokeStyle = `rgba(${R() > 0.5 ? 255 : 40},${R() > 0.5 ? 255 : 44},${R() > 0.5 ? 255 : 50},${R() * 0.10})`;
    ctx.lineWidth = 0.6 + R();
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + (R() - 0.5) * 2); ctx.stroke();
  }
  // 녹·때
  for (let i = 0; i < 12; i++) {
    const x = R() * S, y = R() * S, r = 4 + R() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${90 + R() * 40},${50 + R() * 30},${28},0.22)`);
    g.addColorStop(1, 'rgba(90,50,28,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = finish(cv, { repeat: [1, 1], key });
  cache.set(key, tex);
  return tex;
}

export function barkTexture(color = '#6d4f32') {
  const key = `bark:${color}`;
  if (cache.has(key)) return cache.get(key);
  const S = 256;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(6);
  const sh = shades(color);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 240; i++) {
    const x = R() * S;
    ctx.strokeStyle = sh.at(sh.l * (0.55 + R() * 0.5));
    ctx.lineWidth = 1 + R() * 3;
    ctx.beginPath();
    let cx = x;
    for (let y = 0; y <= S; y += 16) {
      cx = x + Math.sin(y * 0.05 + i) * 4;
      if (y === 0) ctx.moveTo(cx, y); else ctx.lineTo(cx, y);
    }
    ctx.stroke();
  }
  const tex = finish(cv, { repeat: [2, 2], key });
  cache.set(key, tex);
  return tex;
}

/* ────────────────────────────── 물·빛 ────────────────────────────── */
export function foamTexture(seed = 1) {
  if (cache.has('foam')) return cache.get('foam');
  const S = 128;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 42; i++) {
    const a = R() * Math.PI * 2, d = R() * S * 0.34;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const r = 4 + R() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.30 + R() * 0.5})`);
    g.addColorStop(0.6, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 거품 알갱이
  for (let i = 0; i < 90; i++) {
    const a = R() * Math.PI * 2, d = R() * S * 0.4;
    ctx.strokeStyle = `rgba(255,255,255,${0.3 + R() * 0.5})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 1.5 + R() * 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key: 'foam' });
  cache.set('foam', tex);
  return tex;
}

export function glowTexture(seed = 2) {
  if (cache.has('glow')) return cache.get('glow');
  const S = 128;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key: 'glow' });
  cache.set('glow', tex);
  return tex;
}

export function sparkleTexture() {
  if (cache.has('sparkle')) return cache.get('sparkle');
  const S = 128;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const c = S / 2;
  // 4갈래 별
  const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(c, c, c * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  for (const [dx, dy, w] of [[1, 0, 4], [0, 1, 4], [0.7, 0.7, 2], [0.7, -0.7, 2]]) {
    const grad = ctx.createLinearGradient(c - dx * c, c - dy * c, c + dx * c, c + dy * c);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(c - dx * c * 0.9, c - dy * c * 0.9); ctx.lineTo(c + dx * c * 0.9, c + dy * c * 0.9); ctx.stroke();
  }
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key: 'sparkle' });
  cache.set('sparkle', tex);
  return tex;
}

export function cloudTexture(seed = 8) {
  const key = `cloud:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const W = 256, H = 128;
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  ctx.clearRect(0, 0, W, H);
  for (let i = 0; i < 34; i++) {
    const x = W * (0.12 + R() * 0.76);
    const y = H * (0.4 + R() * 0.34);
    const r = H * (0.16 + R() * 0.3);
    const g = ctx.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.30 + R() * 0.35})`);
    g.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 아래쪽 그늘
  const g2 = ctx.createLinearGradient(0, H * 0.45, 0, H);
  g2.addColorStop(0, 'rgba(180,200,220,0.06)');
  g2.addColorStop(1, 'rgba(140,165,190,0.22)');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key });
  cache.set(key, tex);
  return tex;
}

export function causticTexture(seed = 11) {
  if (cache.has('caustic')) return cache.get('caustic');
  const S = 256;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  ctx.clearRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x0 = R() * S, y0 = R() * S;
    const amp = 10 + R() * 26, freq = 0.02 + R() * 0.03, ph = R() * 6;
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + R() * 0.12})`;
    ctx.lineWidth = 2 + R() * 9;
    ctx.beginPath();
    for (let x = 0; x <= S; x += 6) {
      const y = y0 + Math.sin(x * freq + ph) * amp;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = R() * S, y = R() * S, r = 18 + R() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.10 + R() * 0.14})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = finish(cv, { repeat: [2, 2], aniso: 2, key: 'caustic' });
  cache.set('caustic', tex);
  return tex;
}

// 물 위 잔물결 법선 (물 셰이더 보조용 — 지금은 수식 노멀을 쓰지만 디테일 텍스처로도 활용)
export function rippleTexture() {
  if (cache.has('ripple')) return cache.get('ripple');
  const S = 256;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(21);
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, S, S);
  const P = cv.width;                       // 실제 픽셀 (getImageData 는 변환을 무시한다)
  const img = ctx.getImageData(0, 0, P, P);
  const d = img.data;
  for (let y = 0; y < P; y++) {
    for (let x = 0; x < P; x++) {
      const i = (y * P + x) * 4;
      const nx = Math.sin(x * 0.11 + y * 0.03) * 0.5 + Math.sin(x * 0.05 - y * 0.09) * 0.5;
      const ny = Math.cos(x * 0.04 + y * 0.12) * 0.5 + Math.cos(x * 0.08 + y * 0.06) * 0.5;
      d[i] = 128 + nx * 40;
      d[i + 1] = 128 + ny * 40;
      d[i + 2] = 250;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${R() * 0.10})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(R() * S, R() * S, 2 + R() * 12, 0, Math.PI * 2); ctx.stroke();
  }
  const tex = finish(cv, { repeat: [3, 3], srgb: false, aniso: 2, key: 'ripple' });
  cache.set('ripple', tex);
  return tex;
}

/* ────────────────────────────── 식생 ────────────────────────────── */
export function grassBladeTexture() {
  if (cache.has('grassBlade')) return cache.get('grassBlade');
  const W = 128, H = 128;
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(41);
  ctx.clearRect(0, 0, W, H);
  for (let i = 0; i < 44; i++) {
    const x = 8 + R() * (W - 16);
    const h = H * (0.45 + R() * 0.5);
    const bend = (R() - 0.5) * 26;
    const g = ctx.createLinearGradient(x, H, x, H - h);
    const l1 = 0.30 + R() * 0.10, l2 = 0.44 + R() * 0.14;
    g.addColorStop(0, `hsl(${92 + R() * 18}, ${26 + R() * 14}%, ${l1 * 100}%)`);
    g.addColorStop(1, `hsl(${84 + R() * 22}, ${32 + R() * 16}%, ${l2 * 100}%)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 2.0, H);
    ctx.quadraticCurveTo(x + bend * 0.4, H - h * 0.55, x + bend, H - h);
    ctx.quadraticCurveTo(x + bend * 0.4 + 1.9, H - h * 0.55, x + 1.9, H);
    ctx.closePath(); ctx.fill();
  }
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key: 'grassBlade' });
  cache.set('grassBlade', tex);
  return tex;
}

export function leafTexture(color = '#3f7f46', seed = 15) {
  const key = `leaf:${color}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const W = 128, H = 256;
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(seed);
  ctx.clearRect(0, 0, W, H);
  const sh = shades(color);
  // 깃털 모양 잎
  ctx.fillStyle = sh.at(sh.l * 0.9);
  ctx.beginPath();
  ctx.moveTo(W / 2, 6);
  for (let s = 0; s < 2; s++) {
    const side = s ? 1 : -1;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const y = 10 + t * (H - 20);
      const w = Math.sin(t * Math.PI) * W * 0.44;
      ctx.lineTo(W / 2 + side * w * (0.85 + (i % 2 ? 0.1 : 0)), y);
    }
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = sh.at(sh.l * 1.25);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2, 8); ctx.lineTo(W / 2, H - 8); ctx.stroke();
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const y = 10 + t * (H - 20);
    const w = Math.sin(t * Math.PI) * W * 0.42;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = `rgba(20,50,20,${0.15 + R() * 0.2})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(W / 2, y); ctx.lineTo(W / 2 + side * w, y + 6); ctx.stroke();
    }
  }
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key });
  cache.set(key, tex);
  return tex;
}

export function reedTexture() {
  if (cache.has('reed')) return cache.get('reed');
  const W = 128, H = 128;
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(55);
  ctx.clearRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    const x = 10 + R() * (W - 20);
    const h = H * (0.6 + R() * 0.38);
    const bend = (R() - 0.5) * 22;
    ctx.strokeStyle = `hsl(${62 + R() * 26}, ${34 + R() * 20}%, ${38 + R() * 22}%)`;
    ctx.lineWidth = 1.6 + R() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + bend * 0.3, H - h * 0.6, x + bend, H - h);
    ctx.stroke();
    if (R() > 0.62) {
      ctx.fillStyle = `hsl(${28 + R() * 20}, ${40 + R() * 20}%, ${26 + R() * 14}%)`;
      ctx.beginPath();
      ctx.ellipse(x + bend, H - h + 6, 2.6, 10 + R() * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key: 'reed' });
  cache.set('reed', tex);
  return tex;
}

export function flowerTexture() {
  if (cache.has('flower')) return cache.get('flower');
  const S = 64;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.fillStyle = `rgba(255,${200 + Math.random() * 40},${120 + Math.random() * 80},0.95)`;
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 9, 5, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd75a';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  const tex = finish(cv, { repeat: [1, 1], aniso: 2, key: 'flower' });
  cache.set('flower', tex);
  return tex;
}

/* ────────────────────────────── UI 보조 ────────────────────────────── */
// 간판용 아이콘/텍스트 캔버스는 props.js 에서 만든다.
export function labelTexture(text, sub = '', {
  bg = 'rgba(16,32,42,0.92)', fg = '#f2fbff', accent = '#63d6a8', icon = '', w = 512, h = 160,
} = {}) {
  const key = `label:${text}:${sub}:${bg}:${fg}:${accent}:${icon}:${w}:${h}`;
  if (cache.has(key)) return cache.get(key);
  const cv = makeCanvas(w, h);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const r = 26;
  const rr = (x, y, ww, hh, rad) => {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + ww, y, x + ww, y + hh, rad);
    ctx.arcTo(x + ww, y + hh, x, y + hh, rad);
    ctx.arcTo(x, y + hh, x, y, rad);
    ctx.arcTo(x, y, x + ww, y, rad);
    ctx.closePath();
  };
  ctx.fillStyle = bg;
  rr(4, 4, w - 8, h - 8, r); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleSize = sub ? Math.round(h * 0.34) : Math.round(h * 0.42);
  if (icon) {
    ctx.font = `${titleSize}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.fillText(icon, w / 2, sub ? h * 0.38 : h * 0.52);
  }
  ctx.fillStyle = fg;
  ctx.font = `800 ${titleSize}px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif`;
  ctx.fillText(text, w / 2, icon ? (sub ? h * 0.66 : h * 0.76) : (sub ? h * 0.4 : h * 0.52));
  if (sub) {
    ctx.fillStyle = 'rgba(220,240,248,0.78)';
    ctx.font = `600 ${Math.round(h * 0.16)}px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText(sub, w / 2, h * 0.86);
  }
  const tex = finish(cv, { repeat: [1, 1], aniso: 4, key });
  cache.set(key, tex);
  return tex;
}

/* ────────────────────────────── 환경 반사 (하늘) ────────────────────────────── */
export function skyEnvironmentTexture({
  top = '#3f86c9', mid = '#bfe3f5', bottom = '#e8dfc8', sun = '#fff3c9', sunU = 0.3, sunV = 0.32,
} = {}) {
  const key = `env:${top}:${mid}:${bottom}:${sun}:${sunU}:${sunV}`;
  if (cache.has(key)) return cache.get(key);
  const W = 512, H = 256;
  const cv = makeCanvas(W, H);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(0.42, mid);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 태양 광휘
  const sx = W * sunU, sy = H * sunV;
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.34);
  sg.addColorStop(0, 'rgba(255,255,255,1)');
  sg.addColorStop(0.12, sun);
  sg.addColorStop(0.45, 'rgba(255,236,190,0.28)');
  sg.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(sx, sy, H * 0.34, 0, Math.PI * 2); ctx.fill();
  // 구름 띠
  for (let i = 0; i < 26; i++) {
    const x = (i * 97) % W, y = H * (0.24 + (i % 5) * 0.05), r = 28 + (i % 4) * 18;
    const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, 'rgba(255,255,255,0.28)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  cache.set(key, tex);
  return tex;
}

// 2세계 바닥 — 검은 현무암 + 식은 용암 균열 + 화산재 반점
export function basaltDetail() {
  if (cache.has('basalt')) return cache.get('basalt');
  const cv = makeCanvas(512, 512);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  const R = rng(913);
  ctx.fillStyle = '#cfc6c8';
  ctx.fillRect(0, 0, 512, 512);
  // 화산재 얼룩
  for (let i = 0; i < 120; i++) {
    const x = R() * 512, y = R() * 512, r = 14 + R() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = 150 + R() * 80;
    g.addColorStop(0, `rgba(${v},${v - 6},${v - 2},0.30)`);
    g.addColorStop(1, 'rgba(207,198,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 자갈·기공
  for (let i = 0; i < 2400; i++) {
    const x = R() * 512, y = R() * 512, r = 0.7 + R() * 2.6;
    const dark = R() < 0.6;
    ctx.fillStyle = dark ? `rgba(70,62,66,${0.10 + R() * 0.22})` : `rgba(255,246,240,${0.06 + R() * 0.14})`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.6 + R() * 0.7), R() * 3, 0, Math.PI * 2); ctx.fill();
  }
  // 식은 용암 균열 (가는 검붉은 선)
  for (let k = 0; k < 26; k++) {
    let x = R() * 512, y = R() * 512;
    ctx.strokeStyle = `rgba(${60 + R() * 40},${20 + R() * 20},${18 + R() * 14},${0.35 + R() * 0.35})`;
    ctx.lineWidth = 0.8 + R() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const seg = 3 + Math.floor(R() * 5);
    for (let s = 0; s < seg; s++) {
      x += (R() - 0.5) * 90; y += (R() - 0.5) * 90;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = finish(cv, { repeat: [46, 46], srgb: true, key: 'basalt' });
  cache.set('basalt', tex);
  return tex;
}
