// 🎣 낚시 게임 — 3D 모델 (물고기 25종 + 낚시터 소품)
// 외부 모델 파일 없이 기본 도형·캔버스 텍스처로 만든다.
import * as THREE from '../vendor/three.module.js';

const TAU = Math.PI * 2;

/* ────────────────────────────── 공용 재질/지오메트리 ────────────────────────────── */
const geoCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) {
    const g = make();
    g.userData.shared = true;   // 낚시터를 바꿔도 절대 dispose 하지 않는다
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

/* ────────────────────────────── 물고기 무늬 텍스처 ────────────────────────────── */
const texCache = new Map();
export function patternTexture(m) {
  const key = [m.color, m.belly, m.pattern, m.patternColor, m.glow || 0].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const W = 256, H = 128;
  const cv = (typeof document !== 'undefined' && document.createElement)
    ? document.createElement('canvas')
    : null;
  if (!cv) return null;
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = m.color;
  ctx.fillRect(0, 0, W, H);

  // 등 → 배 그라데이션 (v: 위가 등)
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(m.color, 0.82));
  g.addColorStop(0.45, m.color);
  g.addColorStop(0.78, m.belly || shade(m.color, 1.3));
  g.addColorStop(1, shade(m.belly || m.color, 1.08));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const pc = m.patternColor || '#ffffff';
  const pattern = m.pattern || 'none';
  ctx.save();
  if (pattern === 'stripes') {
    ctx.strokeStyle = pc; ctx.globalAlpha = 0.85;
    for (let i = 0; i < 7; i++) {
      const x = W * (i / 7) + 10;
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(x, H * 0.12); ctx.lineTo(x + 6, H * 0.88); ctx.stroke();
    }
  } else if (pattern === 'bands') {
    ctx.fillStyle = pc; ctx.globalAlpha = 0.95;
    for (const u of [0.12, 0.42, 0.72]) {
      ctx.fillRect(W * u, H * 0.06, W * 0.09, H * 0.9);
    }
  } else if (pattern === 'spots') {
    ctx.fillStyle = pc; ctx.globalAlpha = 0.8;
    let rnd = 1;
    const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
    for (let i = 0; i < 46; i++) {
      const x = rand() * W, y = rand() * H, r = 3 + rand() * 7;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  } else if (pattern === 'scales') {
    ctx.strokeStyle = pc; ctx.globalAlpha = 0.6; ctx.lineWidth = 2;
    for (let y = 0; y < H; y += 14) {
      for (let x = (y / 14) % 2 ? 0 : 10; x < W; x += 20) {
        ctx.beginPath(); ctx.arc(x, y, 11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
    }
  } else if (pattern === 'grad') {
    ctx.fillStyle = pc; ctx.globalAlpha = 0.45;
    ctx.fillRect(0, 0, W, H * 0.42);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;   // 캐시된 텍스처는 dispose 금지
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 2;
  texCache.set(key, tex);
  return tex;
}

function shade(hex, k) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * k)));
  return `#${c.getHexString()}`;
}

/* ────────────────────────────── 지느러미 헬퍼 ────────────────────────────── */
// 평면 삼각/다각형 지느러미 (양면)
function finMesh(points, material) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 6);
  const m = new THREE.Mesh(g, material);
  m.castShadow = false;
  return m;
}

function tailShape(kind, size = 1) {
  const s = size;
  switch (kind) {
    case 'fork':
      return [[0, 0], [-0.3 * s, 0.26 * s], [-0.22 * s, 0.02 * s], [-0.22 * s, -0.02 * s], [-0.3 * s, -0.26 * s]];
    case 'crescent':
      return [[0, 0], [-0.34 * s, 0.32 * s], [-0.24 * s, 0.05 * s], [-0.24 * s, -0.05 * s], [-0.34 * s, -0.32 * s]];
    case 'round':
      return [[0, 0.02], [-0.12 * s, 0.24 * s], [-0.3 * s, 0.26 * s], [-0.4 * s, 0.0], [-0.3 * s, -0.26 * s], [-0.12 * s, -0.24 * s], [0, -0.02]];
    case 'sail':
      return [[0, 0], [-0.16 * s, 0.3 * s], [-0.42 * s, 0.5 * s], [-0.6 * s, 0.28 * s], [-0.52 * s, 0.0], [-0.6 * s, -0.28 * s], [-0.42 * s, -0.5 * s], [-0.16 * s, -0.3 * s]];
    case 'none':
      return null;
    case 'fan':
    default:
      return [[0, 0.02], [-0.16 * s, 0.3 * s], [-0.34 * s, 0.34 * s], [-0.3 * s, 0.0], [-0.34 * s, -0.34 * s], [-0.16 * s, -0.3 * s], [0, -0.02]];
  }
}

// 뱀형 몸통 — 매끄러운 하나의 메시 (겹친 구체 대신)
function serpentGeometry(L, H, W, { rings = 18, radial = 16, head = 0.8 } = {}) {
  const pos = [], uv = [], idx = [];
  const prof = (t) => (t < head
    ? 0.06 + 0.94 * Math.pow(Math.max(0, t) / head, 0.7)
    : 1 - 0.26 * Math.pow((t - head) / Math.max(1e-4, 1 - head), 1.7));
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const x = (t - 0.5) * L;
    const f = prof(t);
    const ry = H * 0.5 * f;
    const rz = W * 0.5 * f;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      pos.push(x, Math.sin(a) * ry, Math.cos(a) * rz);
      uv.push(j / radial, (1 - Math.sin(a)) * 0.5);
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

/* ────────────────────────────── 물고기 본체 ────────────────────────────── */
export function buildFish(def, { silhouette = false } = {}) {
  const m = def.model || {};
  const group = new THREE.Group();
  const anims = [];
  const glow = m.glow || 0;
  let customEyes = false;

  const bodyTex = silhouette ? null : patternTexture(m);
  const bodyMat = silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.5, depthWrite: false })
    : new THREE.MeshStandardMaterial({
      map: bodyTex,
      color: bodyTex ? 0xffffff : m.color,
      roughness: 0.48,
      metalness: 0.06,
      emissive: new THREE.Color(m.color),
      emissiveIntensity: glow * 0.55,
    });
  const finMat = silhouette
    ? new THREE.MeshBasicMaterial({ color: 0x0b2733, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({
      color: m.fin || m.color,
      roughness: 0.5,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(m.fin || m.color),
      emissiveIntensity: glow * 0.35,
    });

  const kind = m.kind || 'fish';
  const L = m.len || 1;
  const Hh = m.height || 0.35;
  const Ww = m.width || 0.26;
  const tailSize = m.tailSize || 1;

  const body = new THREE.Group();
  group.add(body);

  let noseX = L * 0.5;

  if (kind === 'ray') {
    // 가오리 — 납작한 마름모 몸 + 날개
    const b = new THREE.Mesh(sphereGeo(), bodyMat);
    b.scale.set(L * 0.55, Hh * 0.45, Ww * 0.55);
    body.add(b);
    for (const side of [-1, 1]) {
      const wing = finMesh([[0, 0], [-L * 0.2, side * Ww * 0.55], [-L * 0.45, side * Ww * 0.42], [-L * 0.5, side * Ww * 0.05]], finMat);
      wing.rotation.x = -Math.PI / 2;
      wing.position.set(L * 0.12, 0.02, 0);
      wing.userData.side = side;
      body.add(wing);
      anims.push((t) => { wing.rotation.z = side * Math.sin(t * 1.8) * 0.28; });
    }
    const tail = finMesh([[0, 0.05], [-L * 0.9, 0.03], [-L * 0.9, -0.03], [0, -0.05]], finMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.x = -L * 0.4;
    body.add(tail);
    noseX = L * 0.5;
  } else if (kind === 'eel') {
    // 장어 — 매끄러운 긴 몸통
    const mesh = new THREE.Mesh(serpentGeometry(L, Hh, Ww, { rings: 20, head: 0.88 }), bodyMat);
    body.add(mesh);
    const tail = finMesh(tailShape('fan', 0.55), finMat);
    tail.position.set(-L * 0.5, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 3.4 - 1.2) * 0.5; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 3.4) * 0.07; });
  } else if (kind === 'whale') {
    // 리바이어던/용왕 — 매끄러운 뱀형 거대 몸통
    const mesh = new THREE.Mesh(serpentGeometry(L, Hh, Ww, { rings: 22, radial: 18, head: 0.78 }), bodyMat);
    body.add(mesh);
    // 턱
    const jaw = new THREE.Mesh(sphereGeo(), bodyMat);
    jaw.scale.set(L * 0.11, Hh * 0.24, Ww * 0.42);
    jaw.position.set(L * 0.36, -Hh * 0.26, 0);
    body.add(jaw);
    // 옆면 눈
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(sphereLo(), silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0xfff6d0));
      w.scale.setScalar(Math.max(0.03, Hh * 0.11));
      w.position.set(L * 0.4, Hh * 0.16, side * Ww * 0.44);
      body.add(w);
      const p = new THREE.Mesh(sphereLo(), silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0x101418));
      p.scale.setScalar(Math.max(0.016, Hh * 0.06));
      p.position.set(L * 0.405, Hh * 0.17, side * (Ww * 0.44 + 0.012));
      body.add(p);
    }
    customEyes = true;
    const tail = finMesh(tailShape(m.tail || 'sail', tailSize), finMat);
    tail.position.set(-L * 0.52, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 1.9 - 1.4) * 0.42; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.9) * 0.05; });
    } else if (kind === 'kraken') {
    // 크라켄/문어 — 둥근 머리 + 8개 다리
    const head = new THREE.Mesh(sphereGeo(), bodyMat);
    head.scale.set(L * 0.34, Hh * 0.62, Ww * 0.54);
    head.position.set(L * 0.06, Hh * 0.55, 0);
    body.add(head);
    const mantle = new THREE.Mesh(sphereGeo(), bodyMat);
    mantle.scale.set(L * 0.24, Hh * 0.5, Ww * 0.4);
    mantle.position.set(L * 0.04, Hh * 1.05, 0);
    body.add(mantle);
    const tip = new THREE.Mesh(coneGeo(), finMat);
    tip.scale.set(Ww * 0.28, Hh * 0.3, Ww * 0.28);
    tip.position.set(L * 0.03, Hh * 1.5, 0);
    body.add(tip);
    const legs = m.legs || 8;
    const legScale = m.legScale || 1;
    for (let i = 0; i < legs; i++) {
      const a = (i / legs) * TAU;
      const leg = new THREE.Group();
      leg.rotation.order = 'YXZ';
      leg.position.set(L * 0.08, Hh * 0.12, 0);
      let parent = leg;
      let r = 0.075 * L;
      for (let s = 0; s < 6; s++) {
        const joint = new THREE.Group();
        joint.position.y = -0.115 * L * legScale;
        const piece = new THREE.Mesh(cylGeo(), bodyMat);
        piece.scale.set(r * (1 - s * 0.11), 0.21 * L * legScale, r * (1 - s * 0.11));
        joint.add(piece);
        parent.add(joint);
        parent = joint;
        const sway = 0.16;
        anims.push((t) => {
          joint.rotation.z = Math.sin(t * 2.1 + i * 0.8 + s * 0.7) * sway;
          joint.rotation.x = Math.cos(t * 1.7 + i * 0.5 + s * 0.5) * sway * 0.7;
        });
      }
      leg.rotation.y = a;
      leg.rotation.x = 0.5 + (i % 3) * 0.12;
      body.add(leg);
    }
    const eyeMat = silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0xffe08a);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), eyeMat);
      eye.scale.setScalar(0.085 * L);
      eye.position.set(L * 0.16, Hh * 0.66, side * Ww * 0.5);
      body.add(eye);
      const pupil = new THREE.Mesh(sphereLo(), silhouette ? eyeMat : basicMat(0x1a0d18));
      pupil.scale.setScalar(0.04 * L);
      pupil.position.set(L * 0.19, Hh * 0.66, side * (Ww * 0.5 + 0.03));
      body.add(pupil);
    }
    customEyes = true;
    noseX = L * 0.45;
  } else if (kind === 'horse') {
    // 해마 — S자 몸 + 말린 꼬리 + 주둥이
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(L * 0.18, Hh * 0.55, 0),
      new THREE.Vector3(L * 0.05, Hh * 0.25, 0),
      new THREE.Vector3(L * 0.1, -Hh * 0.02, 0),
      new THREE.Vector3(L * 0.02, -Hh * 0.35, 0),
      new THREE.Vector3(-L * 0.16, -Hh * 0.5, 0),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, Hh * 0.2, 8, false), bodyMat);
    body.add(tube);
    const head = new THREE.Mesh(sphereGeo(), bodyMat);
    head.scale.set(L * 0.16, Hh * 0.2, Ww * 0.7);
    head.position.set(L * 0.2, Hh * 0.55, 0);
    body.add(head);
    const snout = new THREE.Mesh(cylGeo(), bodyMat);
    snout.scale.set(Hh * 0.07, L * 0.22, Hh * 0.07);
    snout.rotation.z = Math.PI / 2;
    snout.position.set(L * 0.36, Hh * 0.52, 0);
    body.add(snout);
    const crown = new THREE.Mesh(coneGeo(), finMat);
    crown.scale.set(Hh * 0.1, Hh * 0.26, Hh * 0.1);
    crown.position.set(L * 0.16, Hh * 0.74, 0);
    body.add(crown);
    const curl = new THREE.Mesh(new THREE.TorusGeometry(Hh * 0.14, Hh * 0.045, 6, 12, Math.PI * 1.4), bodyMat);
    curl.position.set(-L * 0.16, -Hh * 0.48, 0);
    curl.rotation.z = 0.6;
    body.add(curl);
    const dorsal = finMesh([[0, 0], [-0.12, 0.1], [-0.2, 0], [-0.1, -0.06]], finMat);
    dorsal.position.set(-L * 0.07, -Hh * 0.12, Ww * 0.1);
    body.add(dorsal);
    anims.push((t) => { body.position.y = Math.sin(t * 2.2) * 0.015; });
    noseX = L * 0.45;
  } else if (kind === 'crab') {
    // 꽃게 — 둥근 갑각 + 집게발 + 옆으로 걷는 다리
    const shell = new THREE.Mesh(sphereGeo(), bodyMat);
    shell.scale.set(L * 0.6, Hh * 0.45, Ww * 0.5);
    shell.position.y = Hh * 0.18;
    body.add(shell);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Group();
        leg.position.set(side * L * 0.42, 0, -Ww * 0.28 + i * Ww * 0.19);
        leg.rotation.z = side * (0.85 + i * 0.05);
        for (let seg = 0; seg < 2; seg++) {
          const piece = new THREE.Mesh(cylGeo(), bodyMat);
          piece.scale.set(0.035 * L, 0.32 * L, 0.035 * L);
          piece.position.y = -0.16 * L;
          leg.add(piece);
          const next = new THREE.Group();
          next.position.y = -0.3 * L;
          next.rotation.z = side * -0.6;
          leg.add(next);
          if (seg === 0) {
            const lower = new THREE.Mesh(cylGeo(), bodyMat);
            lower.scale.set(0.03 * L, 0.3 * L, 0.03 * L);
            lower.position.y = -0.15 * L;
            next.add(lower);
          }
        }
        body.add(leg);
        anims.push((t) => { leg.rotation.x = Math.sin(t * 3 + i) * 0.12; });
      }
      const claw = new THREE.Group();
      claw.position.set(side * L * 0.4, Hh * 0.1, Ww * 0.42);
      const arm = new THREE.Mesh(cylGeo(), bodyMat);
      arm.scale.set(0.05 * L, 0.3 * L, 0.05 * L);
      arm.rotation.z = side * 0.7;
      arm.position.set(side * 0.1 * L, 0.08 * L, 0);
      claw.add(arm);
      const pincer = new THREE.Mesh(sphereGeo(), bodyMat);
      pincer.scale.set(0.16 * L, 0.12 * L, 0.1 * L);
      pincer.position.set(side * 0.24 * L, 0.18 * L, 0.04 * L);
      claw.add(pincer);
      const pincer2 = new THREE.Mesh(coneGeo(), finMat);
      pincer2.scale.set(0.06 * L, 0.2 * L, 0.06 * L);
      pincer2.rotation.z = -Math.PI / 2;
      pincer2.position.set(side * 0.38 * L, 0.2 * L, 0.04 * L);
      claw.add(pincer2);
      body.add(claw);
      anims.push((t) => { claw.rotation.y = Math.sin(t * 1.7 + side) * 0.2; });
      const stalk = new THREE.Mesh(cylGeo(), bodyMat);
      stalk.scale.set(0.02 * L, 0.16 * L, 0.02 * L);
      stalk.position.set(side * 0.16 * L, Hh * 0.5, Ww * 0.2);
      body.add(stalk);
      const eye = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      eye.scale.setScalar(0.05 * L);
      eye.position.set(side * 0.16 * L, Hh * 0.62, Ww * 0.2);
      body.add(eye);
    }
    customEyes = true;
    noseX = L * 0.55;
  } else if (kind === 'shrimp') {
    // 새우 — 마디진 몸 + 긴 더듬이 + 부채꼬리
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(sphereGeo(), bodyMat);
      const k = 1 - i * 0.12;
      seg.scale.set(L * 0.12 * k, Hh * 0.5 * k, Ww * 0.5 * k);
      seg.position.set(L * (0.34 - i * 0.13), -Hh * 0.05 - i * 0.02, 0);
      body.add(seg);
    }
    const head = new THREE.Mesh(sphereGeo(), bodyMat);
    head.scale.set(L * 0.2, Hh * 0.62, Ww * 0.6);
    head.position.set(L * 0.34, Hh * 0.02, 0);
    body.add(head);
    const rostrum = new THREE.Mesh(coneGeo(), finMat);
    rostrum.scale.set(0.04 * L, 0.28 * L, 0.04 * L);
    rostrum.rotation.z = -Math.PI / 2;
    rostrum.position.set(L * 0.55, Hh * 0.14, 0);
    body.add(rostrum);
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(cylGeo(), finMat);
      ant.scale.set(0.012 * L, 0.9 * L, 0.012 * L);
      ant.rotation.z = Math.PI / 2 - 0.25;
      ant.rotation.x = side * 0.35;
      ant.position.set(L * 0.5, Hh * 0.2, side * Ww * 0.14);
      body.add(ant);
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Mesh(cylGeo(), finMat);
        leg.scale.set(0.01 * L, 0.2 * L, 0.01 * L);
        leg.position.set(L * (0.28 - i * 0.1), -Hh * 0.45, side * Ww * 0.3);
        leg.rotation.x = side * 0.5;
        body.add(leg);
      }
    }
    const tail = finMesh([[0, 0.04], [-0.28, 0.12], [-0.36, 0.02], [-0.28, -0.1], [0, -0.04]], finMat);
    tail.position.set(-L * 0.44, -Hh * 0.12, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 4) * 0.35; });
    anims.push((t) => { body.rotation.z = Math.sin(t * 2.2) * 0.05; });
    customEyes = true;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      eye.scale.setScalar(0.035 * L);
      eye.position.set(L * 0.4, Hh * 0.3, side * Ww * 0.3);
      body.add(eye);
    }
    noseX = L * 0.58;
  } else if (kind === 'squid') {
    // 오징어 — 원뿔 몸통 + 8짧은 다리 + 2긴 촉수
    const mantle = new THREE.Mesh(coneGeo(), bodyMat);
    mantle.scale.set(Ww * 0.42, L * 0.7, Hh * 0.42);
    mantle.rotation.z = Math.PI / 2;
    mantle.position.set(-L * 0.18, 0, 0);
    body.add(mantle);
    const fin = finMesh([[0, 0.05], [-0.36, 0.3], [-0.5, 0], [-0.36, -0.3], [0, -0.05]], finMat);
    fin.position.set(-L * 0.5, 0, 0);
    body.add(fin);
    const head = new THREE.Mesh(sphereGeo(), bodyMat);
    head.scale.set(L * 0.2, Hh * 0.55, Ww * 0.55);
    head.position.set(L * 0.22, 0, 0);
    body.add(head);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const arm = new THREE.Mesh(cylGeo(), bodyMat);
      arm.scale.set(0.03 * L, 0.45 * L, 0.03 * L);
      arm.rotation.z = Math.PI / 2 + 0.15;
      arm.rotation.x = Math.cos(a) * 0.4;
      arm.rotation.y = Math.sin(a) * 0.4;
      arm.position.set(L * 0.5, -Hh * 0.05 + Math.cos(a) * Ww * 0.2, Math.sin(a) * Ww * 0.3);
      body.add(arm);
      anims.push((t) => { arm.rotation.y = Math.sin(t * 2.2 + i) * 0.25; });
    }
    for (const side of [-1, 1]) {
      const tent = new THREE.Mesh(cylGeo(), bodyMat);
      tent.scale.set(0.025 * L, 1.3 * L, 0.025 * L);
      tent.rotation.z = Math.PI / 2;
      tent.rotation.x = side * 0.3;
      tent.position.set(L * 0.95, -Hh * 0.1, side * Ww * 0.18);
      body.add(tent);
      const club = new THREE.Mesh(sphereLo(), finMat);
      club.scale.set(0.05 * L, 0.05 * L, 0.05 * L);
      club.position.set(L * 1.6, -Hh * 0.1, side * Ww * 0.25);
      body.add(club);
      anims.push((t) => { tent.rotation.x = side * 0.3 + Math.sin(t * 1.4) * 0.12; });
    }
    customEyes = true;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), basicMat(0xffe08a));
      eye.scale.setScalar(0.07 * L);
      eye.position.set(L * 0.26, Hh * 0.1, side * Ww * 0.42);
      body.add(eye);
      const pupil = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      pupil.scale.setScalar(0.035 * L);
      pupil.position.set(L * 0.28, Hh * 0.1, side * (Ww * 0.45 + 0.01));
      body.add(pupil);
    }
    noseX = L * 0.4;
  } else if (kind === 'blob') {
    // 블롭피쉬 — 젤리처럼 푹 꺼진 얼굴과 큰 코
    const blob = new THREE.Mesh(sphereGeo(), bodyMat);
    blob.scale.set(L * 0.5, Hh * 0.55, Ww * 0.6);
    body.add(blob);
    const nose = new THREE.Mesh(sphereGeo(), bodyMat);
    nose.scale.set(L * 0.14, Hh * 0.18, Ww * 0.16);
    nose.position.set(L * 0.44, -Hh * 0.02, 0);
    body.add(nose);
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(L * 0.13, 0.02 * L, 5, 12, Math.PI), finMat);
    mouth.position.set(L * 0.4, -Hh * 0.25, 0);
    mouth.rotation.z = Math.PI;
    body.add(mouth);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), basicMat(0xf7fbff));
      eye.scale.setScalar(0.06 * L);
      eye.position.set(L * 0.3, Hh * 0.18, side * Ww * 0.3);
      body.add(eye);
      const p = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      p.scale.setScalar(0.03 * L);
      p.position.set(L * 0.32, Hh * 0.18, side * (Ww * 0.33 + 0.01));
      body.add(p);
    }
    const tail = finMesh(tailShape('round', 0.8), finMat);
    tail.position.set(-L * 0.46, 0, 0);
    body.add(tail);
    anims.push((t) => { body.position.y = Math.sin(t * 1.4) * 0.02; });
    customEyes = true;
    noseX = L * 0.52;
  } else if (kind === 'croc') {
    // 악어 — 긴 주둥이, 등돌기, 네 다리, 긴 꼬리
    const torso = new THREE.Mesh(sphereGeo(), bodyMat);
    torso.scale.set(L * 0.42, Hh * 0.5, Ww * 0.55);
    torso.position.set(-L * 0.05, 0, 0);
    body.add(torso);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(L * 0.5, Hh * 0.28, Ww * 0.5), bodyMat);
    snout.position.set(L * 0.42, -Hh * 0.02, 0);
    body.add(snout);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(L * 0.46, Hh * 0.16, Ww * 0.46), mat(m.belly || '#c8cfa8'));
    jaw.position.set(L * 0.4, -Hh * 0.2, 0);
    body.add(jaw);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const tooth = new THREE.Mesh(coneGeo(), basicMat(0xf7f4e8));
        tooth.scale.set(0.012 * L, 0.07 * L, 0.012 * L);
        tooth.rotation.z = Math.PI;
        tooth.position.set(L * (0.25 + i * 0.07), -Hh * 0.13, side * Ww * 0.3);
        body.add(tooth);
      }
    }
    // 등돌기
    for (let i = 0; i < 7; i++) {
      const ridge = new THREE.Mesh(coneGeo(), finMat);
      ridge.scale.set(0.03 * L, 0.1 * L, 0.03 * L);
      ridge.position.set(-L * 0.3 + i * L * 0.1, Hh * 0.5, 0);
      body.add(ridge);
    }
    // 다리
    for (const side of [-1, 1]) {
      for (const zf of [0.28, -0.32]) {
        const leg = new THREE.Mesh(cylGeo(), bodyMat);
        leg.scale.set(0.045 * L, 0.34 * L, 0.045 * L);
        leg.position.set(L * zf, -Hh * 0.5, side * Ww * 0.55);
        leg.rotation.x = side * 0.5;
        body.add(leg);
        const foot = new THREE.Mesh(sphereLo(), finMat);
        foot.scale.set(0.07 * L, 0.03 * L, 0.09 * L);
        foot.position.set(L * zf, -Hh * 0.68, side * (Ww * 0.55 + 0.05));
        body.add(foot);
      }
    }
    // 꼬리
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-L * 0.4, 0, 0),
      new THREE.Vector3(-L * 0.62, -Hh * 0.1, 0.05),
      new THREE.Vector3(-L * 0.82, -Hh * 0.05, 0.12),
      new THREE.Vector3(-L * 0.98, 0, 0.2),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, Ww * 0.18, 7, false), bodyMat);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 2.4) * 0.22; });
    customEyes = true;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), basicMat(0xffd34d));
      eye.scale.setScalar(0.06 * L);
      eye.position.set(L * 0.2, Hh * 0.32, side * Ww * 0.3);
      body.add(eye);
      const p = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      p.scale.setScalar(0.028 * L);
      p.position.set(L * 0.21, Hh * 0.34, side * (Ww * 0.33 + 0.01));
      body.add(p);
    }
    noseX = L * 0.68;
  } else if (kind === 'hammer') {
    // 망치상어 — T자 머리
    const b = new THREE.Mesh(sphereGeo(), bodyMat);
    b.scale.set(L * 0.5, Hh * 0.5, Ww * 0.5);
    body.add(b);
    const snout = new THREE.Mesh(coneGeo(), bodyMat);
    snout.scale.set(Ww * 0.2, L * 0.14, Ww * 0.16);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(L * 0.52, 0, 0);
    body.add(snout);
    const head = new THREE.Mesh(new THREE.BoxGeometry(L * 0.16, Hh * 0.32, Ww * 2.1), bodyMat);
    head.position.set(L * 0.54, Hh * 0.06, 0);
    body.add(head);
    const tail = finMesh(tailShape('crescent', tailSize), finMat);
    tail.position.set(-L * 0.47, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 2.4) * 0.42; });
    customEyes = true;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), basicMat(0xf7fbff));
      eye.scale.setScalar(0.07 * L);
      eye.position.set(L * 0.56, Hh * 0.1, side * Ww * 1.0);
      body.add(eye);
      const p = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      p.scale.setScalar(0.035 * L);
      p.position.set(L * 0.58, Hh * 0.1, side * (Ww * 1.02 + 0.01));
      body.add(p);
    }
    noseX = L * 0.62;
  } else if (kind === 'saw') {
    // 톱상어 — 톱니 주둥이
    const b = new THREE.Mesh(sphereGeo(), bodyMat);
    b.scale.set(L * 0.45, Hh * 0.5, Ww * 0.5);
    body.add(b);
    const rostrum = new THREE.Mesh(new THREE.BoxGeometry(L * 0.7, Hh * 0.14, Ww * 0.16), bodyMat);
    rostrum.position.set(L * 0.72, 0, 0);
    body.add(rostrum);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const tooth = new THREE.Mesh(coneGeo(), finMat);
        tooth.scale.set(0.012 * L, 0.06 * L, 0.012 * L);
        tooth.rotation.z = side > 0 ? Math.PI : 0;
        tooth.rotation.x = Math.PI / 2;
        tooth.position.set(L * (0.45 + i * 0.08), 0, side * Ww * 0.13);
        body.add(tooth);
      }
    }
    for (const side of [-1, 1]) {
      const wing = finMesh([[0, 0], [-L * 0.18, side * Ww * 0.5], [-L * 0.4, side * Ww * 0.35], [-L * 0.45, 0]], finMat);
      wing.rotation.x = -Math.PI / 2;
      wing.position.set(L * 0.1, -Hh * 0.1, 0);
      body.add(wing);
      anims.push((t) => { wing.rotation.z = side * Math.sin(t * 1.6) * 0.15; });
    }
    const tail = finMesh(tailShape('crescent', tailSize), finMat);
    tail.position.set(-L * 0.45, 0, 0);
    body.add(tail);
    customEyes = true;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), basicMat(0xf7fbff));
      eye.scale.setScalar(0.05 * L);
      eye.position.set(L * 0.3, Hh * 0.3, side * Ww * 0.3);
      body.add(eye);
      const p = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      p.scale.setScalar(0.025 * L);
      p.position.set(L * 0.31, Hh * 0.3, side * (Ww * 0.33 + 0.01));
      body.add(p);
    }
    noseX = L * 1.05;
  } else if (kind === 'orca') {
    // 범고래 — 흰 배와 눈 반점
    const mesh = new THREE.Mesh(serpentGeometry(L, Hh, Ww, { rings: 20, radial: 16, head: 0.8 }), bodyMat);
    body.add(mesh);
    const belly = new THREE.Mesh(sphereGeo(), mat(m.belly || '#ffffff'));
    belly.scale.set(L * 0.42, Hh * 0.3, Ww * 0.4);
    belly.position.set(L * 0.05, -Hh * 0.24, 0);
    body.add(belly);
    for (const side of [-1, 1]) {
      const patch = new THREE.Mesh(sphereLo(), mat(m.belly || '#ffffff'));
      patch.scale.set(L * 0.08, Hh * 0.07, Ww * 0.14);
      patch.position.set(L * 0.34, Hh * 0.24, side * Ww * 0.42);
      body.add(patch);
    }
    const dorsal = new THREE.Mesh(coneGeo(), mat(m.color || '#1a2028'));
    dorsal.scale.set(0.06 * L, Hh * 0.9, 0.04 * L);
    dorsal.position.set(-L * 0.02, Hh * 0.55, 0);
    dorsal.rotation.z = 0.2;
    body.add(dorsal);
    const tail = finMesh(tailShape('sail', tailSize), finMat);
    tail.position.set(-L * 0.5, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 1.9 - 1.4) * 0.4; });
    anims.push((t) => { body.rotation.y = Math.sin(t * 1.9) * 0.04; });
    customEyes = true;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereLo(), basicMat(0xf7fbff));
      eye.scale.setScalar(0.05 * L);
      eye.position.set(L * 0.4, Hh * 0.16, side * Ww * 0.42);
      body.add(eye);
      const p = new THREE.Mesh(sphereLo(), basicMat(0x101418));
      p.scale.setScalar(0.025 * L);
      p.position.set(L * 0.41, Hh * 0.17, side * (Ww * 0.44 + 0.01));
      body.add(p);
    }
    noseX = L * 0.5;
  } else if (kind === 'shark' || kind === 'long' || kind === 'angler') {
    // 상어/청새치/아귀 — 유선형 몸통 + 꼬리
    const b = new THREE.Mesh(sphereGeo(), bodyMat);
    b.scale.set(L * 0.5, Hh * 0.5, Ww * 0.5);
    body.add(b);
    if (kind === 'angler') {
      b.scale.set(L * 0.44, Hh * 0.55, Ww * 0.52);
      const jaw = new THREE.Mesh(sphereGeo(), bodyMat);
      jaw.scale.set(L * 0.22, Hh * 0.3, Ww * 0.42);
      jaw.position.set(L * 0.3, -Hh * 0.12, 0);
      body.add(jaw);
    }
    if (kind === 'shark') {
      const snout = new THREE.Mesh(coneGeo(), bodyMat);
      snout.scale.set(Ww * 0.26, L * 0.16, Ww * 0.2);
      snout.rotation.z = -Math.PI / 2;
      snout.position.set(L * 0.52, -Hh * 0.06, 0);
      body.add(snout);
    }
    if (kind === 'long') {
      const bill = new THREE.Mesh(cylGeo(), mat(shade(m.color, 0.75)));
      bill.scale.set(0.035 * L, L * 0.38, 0.035 * L);
      bill.rotation.z = Math.PI / 2;
      bill.position.set(L * 0.78, Hh * 0.06, 0);
      body.add(bill);
      noseX = L * 0.96;
    }
    const tail = finMesh(tailShape(m.tail || 'crescent', tailSize), finMat);
    tail.position.set(-L * 0.47, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 2.4) * 0.42; });
  } else {
    // 일반 물고기
    const b = new THREE.Mesh(sphereGeo(), bodyMat);
    b.scale.set(L * 0.5, Hh * 0.5, Ww * 0.5);
    body.add(b);
    const tail = finMesh(tailShape(m.tail || 'fan', tailSize), finMat);
    tail.position.set(-L * 0.46, 0, 0);
    body.add(tail);
    anims.push((t) => { tail.rotation.y = Math.sin(t * 3.1) * 0.38; });
    // 몸통 흔들림
    anims.push((t) => { body.rotation.y = Math.sin(t * 3.1 - 0.6) * 0.05; });
  }

  /* ── 등지느러미 ── */
  const dorsal = m.dorsal || 'small';
  if (dorsal !== 'none') {
    let pts;
    if (dorsal === 'shark') pts = [[0.12, 0], [-0.06, 0.34], [-0.14, 0.02]];
    else if (dorsal === 'sail') pts = [[0.2, 0], [-0.02, 0.46], [-0.3, 0.3], [-0.34, 0]];
    else if (dorsal === 'large') pts = [[0.16, 0], [-0.02, 0.26], [-0.28, 0.2], [-0.3, 0]];
    else pts = [[0.1, 0], [-0.02, 0.16], [-0.18, 0.12], [-0.2, 0]];
    const d = finMesh(pts, finMat);
    d.position.set(0, Hh * 0.44, 0);
    body.add(d);
  }
  /* ── 가슴지느러미 ── */
  for (const side of [-1, 1]) {
    const p = finMesh([[0, 0.07], [-0.16, 0.02], [-0.1, -0.07], [0.02, -0.06]], finMat);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = side * 0.55;
    p.position.set(L * 0.14, -Hh * 0.12, side * Ww * 0.38);
    body.add(p);
    anims.push((t) => { p.rotation.y = Math.sin(t * 3 + side) * 0.16; });
  }

  /* ── 눈 ── */
  const eyeWhite = silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0xf7fbff);
  const eyeBlack = silhouette ? new THREE.MeshBasicMaterial({ color: 0x0b2733 }) : basicMat(0x14181c);
  if (!customEyes) {
    const eyeZ = kind === 'ray' ? Ww * 0.12 : Ww * 0.42;
    const eyeX = kind === 'ray' ? L * 0.36 : L * 0.34;
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(sphereLo(), eyeWhite);
      w.scale.setScalar(Math.max(0.028, Hh * 0.075));
      w.position.set(eyeX, Hh * 0.16, side * eyeZ);
      body.add(w);
      const p = new THREE.Mesh(sphereLo(), eyeBlack);
      p.scale.setScalar(Math.max(0.017, Hh * 0.045));
      p.position.set(eyeX + L * 0.015, Hh * 0.17, side * (eyeZ + 0.012));
      body.add(p);
    }
  }

  /* ── 부가 요소 ── */
  const extras = m.extras || [];
  if (extras.includes('whiskers')) {
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(L * 0.44, -Hh * 0.02, side * Ww * 0.12),
        new THREE.Vector3(L * 0.56, -Hh * 0.1, side * Ww * 0.3),
        new THREE.Vector3(L * 0.6, -Hh * 0.24, side * Ww * 0.42),
      ]);
      const wh = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.012 * L, 4, false), finMat);
      body.add(wh);
      anims.push((t) => { wh.rotation.z = Math.sin(t * 1.6 + side) * 0.08; });
    }
  }
  if (extras.includes('bighead')) {
    const hd = new THREE.Mesh(sphereGeo(), bodyMat);
    hd.scale.set(L * 0.24, Hh * 0.62, Ww * 0.62);
    hd.position.set(L * 0.3, Hh * 0.06, 0);
    body.add(hd);
  }
  if (extras.includes('ears')) {
    for (const side of [-1, 1]) {
      const ear = finMesh([[0, 0], [-0.2, 0.42], [-0.5, 0.5], [-0.4, 0.08]], finMat);
      ear.position.set(L * 0.02, Hh * 1.0, side * Ww * 0.4);
      ear.rotation.y = side * 0.6;
      body.add(ear);
      anims.push((t) => { ear.rotation.z = Math.sin(t * 2.4 + side) * 0.24; });
    }
  }
  if (extras.includes('tusk')) {
    const tusk = new THREE.Mesh(cylGeo(), basicMat(0xf2ead8));
    tusk.scale.set(0.035 * L, 1.1 * L, 0.035 * L);
    tusk.rotation.z = -Math.PI / 2 + 0.15;
    tusk.position.set(L * 0.72, Hh * 0.12, 0);
    body.add(tusk);
    const tip = new THREE.Mesh(coneGeo(), basicMat(0xf2ead8));
    tip.scale.set(0.035 * L, 0.12 * L, 0.035 * L);
    tip.rotation.z = -Math.PI / 2 + 0.15;
    tip.position.set(L * 1.28, Hh * 0.22, 0);
    body.add(tip);
  }
  if (extras.includes('longfins')) {
    for (const side of [-1, 1]) {
      const fin = finMesh([[0, 0.06], [-0.5, 0.35], [-1.1, 0.12], [-0.9, -0.05], [-0.3, -0.1]], finMat);
      fin.position.set(L * 0.16, -Hh * 0.16, side * Ww * 0.42);
      fin.rotation.x = -Math.PI / 2;
      fin.rotation.z = side * 0.5;
      body.add(fin);
      anims.push((t) => { fin.rotation.y = side * Math.sin(t * 1.3) * 0.1; });
    }
  }
  if (extras.includes('wingfins')) {
    for (const side of [-1, 1]) {
      const wing = finMesh([[0, 0.04], [-0.18, 0.62], [-0.75, 0.5], [-0.62, 0.02]], finMat);
      wing.position.set(L * 0.18, Hh * 0.02, side * Ww * 0.3);
      wing.rotation.x = -Math.PI / 2;
      wing.rotation.z = side * 1.15;
      body.add(wing);
      anims.push((t) => { wing.rotation.z = side * (1.15 + Math.sin(t * 5) * 0.15); });
    }
  }
  if (extras.includes('spines')) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(coneGeo(), finMat);
        sp.scale.set(0.014 * L, 0.42 * L, 0.014 * L);
        sp.position.set(-L * 0.28 + i * L * 0.12, Hh * 0.3, side * Ww * 0.36);
        sp.rotation.x = side * 1.0;
        sp.rotation.z = -0.3;
        body.add(sp);
      }
    }
  }
  if (extras.includes('horns')) {
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(coneGeo(), finMat);
      h.scale.set(0.05 * L, 0.26 * L, 0.05 * L);
      h.position.set(L * 0.36, Hh * 0.4, side * Ww * 0.26);
      h.rotation.z = -0.5;
      h.rotation.x = side * 0.45;
      body.add(h);
    }
  }
  if (extras.includes('lure') && !silhouette) {
    const stalk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(L * 0.22, Hh * 0.45, 0),
      new THREE.Vector3(L * 0.34, Hh * 0.95, 0),
      new THREE.Vector3(L * 0.5, Hh * 0.85, 0),
    ]), 8, 0.012, 5, false), mat('#2a2135'));
    body.add(stalk);
    const bulb = new THREE.Mesh(sphereLo(), basicMat(0xaaffee));
    bulb.scale.setScalar(0.055 * L);
    bulb.position.set(L * 0.5, Hh * 0.85, 0);
    body.add(bulb);
    anims.push((t) => { bulb.scale.setScalar(0.05 * L + Math.sin(t * 3) * 0.006 * L); });
  }
  if (extras.includes('teeth') && !silhouette) {
    for (let i = 0; i < 7; i++) {
      const tooth = new THREE.Mesh(coneGeo(), basicMat(0xfffbe8));
      tooth.scale.set(0.014 * L, 0.05 * L, 0.014 * L);
      tooth.position.set(L * (0.3 + i * 0.028), -Hh * 0.16, Ww * 0.3 * (i % 2 ? 1 : -1));
      tooth.rotation.z = Math.PI;
      body.add(tooth);
    }
  }
  if (extras.includes('beak')) {
    const beak = new THREE.Mesh(coneGeo(), mat('#ff8f6b'));
    beak.scale.set(0.05 * L, 0.1 * L, 0.05 * L);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(L * 0.5, -Hh * 0.04, 0);
    body.add(beak);
  }
  if (extras.includes('snout')) {
    const snout = new THREE.Mesh(coneGeo(), bodyMat);
    snout.scale.set(0.04 * L, 0.14 * L, 0.04 * L);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(L * 0.54, -Hh * 0.06, 0);
    body.add(snout);
  }
  if (extras.includes('bill') && kind !== 'long') {
    const bill = new THREE.Mesh(cylGeo(), mat(shade(m.color, 0.7)));
    bill.scale.set(0.03 * L, L * 0.3, 0.03 * L);
    bill.rotation.z = Math.PI / 2;
    bill.position.set(L * 0.72, 0, 0);
    body.add(bill);
  }
  if (extras.includes('finlets')) {
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(coneGeo(), basicMat(0xffe14d));
      f.scale.set(0.02 * L, 0.05 * L, 0.01 * L);
      f.position.set(-L * (0.2 + i * 0.05), Hh * 0.12, 0);
      body.add(f);
    }
  }
  if (extras.includes('spike')) {
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(coneGeo(), finMat);
      s.scale.set(0.02 * L, 0.1 * L, 0.02 * L);
      s.position.set(-L * (0.1 + i * 0.1), Hh * 0.48, 0);
      s.rotation.z = 0.3;
      body.add(s);
    }
  }
  if (extras.includes('mane') && !silhouette) {
    for (let i = 0; i < 9; i++) {
      const mf = new THREE.Mesh(coneGeo(), new THREE.MeshStandardMaterial({
        color: 0xffe9a0, emissive: 0xffb020, emissiveIntensity: 0.6, roughness: 0.5,
      }));
      mf.scale.set(0.02 * L, 0.2 * L, 0.06 * L);
      mf.position.set(L * (0.28 - i * 0.075), Hh * 0.44, 0);
      mf.rotation.z = 0.6 + i * 0.12;
      body.add(mf);
      anims.push((t) => { mf.rotation.z = 0.6 + i * 0.12 + Math.sin(t * 2 - i * 0.4) * 0.12; });
    }
  }
  if (extras.includes('gill') && !silhouette) {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Mesh(boxGeo(), mat(shade(m.color, 0.65)));
      g.scale.set(0.012 * L, Hh * 0.3, 0.005 * L);
      g.position.set(L * (0.18 - i * 0.035), -Hh * 0.02, Ww * 0.49);
      body.add(g);
      const g2 = g.clone();
      g2.position.z = -Ww * 0.49;
      body.add(g2);
    }
  }
  if (extras.includes('scar') && !silhouette) {
    const sc = new THREE.Mesh(boxGeo(), basicMat(0xf2f6fa));
    sc.scale.set(0.14 * L, 0.012, 0.012);
    sc.position.set(L * 0.02, Hh * 0.26, Ww * 0.3);
    body.add(sc);
  }
  if (extras.includes('tailwhip') && kind === 'ray') {
    // 쥐가오리 꼬리 (이미 tail) — 생략
  }
  if (extras.includes('sparkle') && !silhouette) {
    const pts = [];
    let rnd = 7;
    const rand = () => { rnd = (rnd * 48271) % 2147483647; return rnd / 2147483647; };
    for (let i = 0; i < 18; i++) {
      pts.push((rand() - 0.5) * L * 1.3, (rand() - 0.5) * Hh * 1.6, (rand() - 0.5) * Ww * 1.6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xfff3b0, size: 0.05 * L, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    body.add(stars);
    anims.push((t) => { stars.rotation.x = t * 0.5; stars.rotation.y = t * 0.35; });
  }

  // 실루엣/발光是 조금 더 부풀려 보이게
  group.userData.update = (t) => { for (const fn of anims) fn(t); };
  group.userData.lengthX = L;
  group.userData.heightH = Hh * 2;
  group.userData.fishId = def.id;

  return group;
}

/* ────────────────────────────── 물고기 크기 맞추기 ────────────────────────────── */
// cm 를 실제 크기(유닛)로 — 1유닛 ≈ 0.4m 로 눈에 보이게 압축
export function fishDisplayScale(cm, def) {
  const base = Math.min(6.5, Math.max(0.45, (cm / 100) * 2.4));
  const cap = def.rarity === 'mythic' ? 9 : def.rarity === 'legendary' ? 7 : 5.5;
  return Math.min(cap, base);
}

// 포획 연출용 — 화면에서 멋지게 보이도록 크기를 정규화한다
export function fishShowcaseScale(def, cm) {
  const rar = { common: 1.0, rare: 1.08, epic: 1.2, legendary: 1.38, mythic: 1.6 }[def.rarity] || 1;
  const t = Math.max(0, Math.min(1, cm / Math.max(1, def.maxCm)));
  return (1.85 + t * 1.45) * rar;
}

/* ────────────────────────────── 소품: 부두 ────────────────────────────── */
export function buildPier() {
  const g = new THREE.Group();
  const wood = mat('#8a6a44', { roughness: 0.9 });
  const woodDark = mat('#6b4f31', { roughness: 0.95 });
  const plankW = 3.2, plankD = 0.42;
  for (let i = 0; i < 16; i++) {
    const p = new THREE.Mesh(boxGeo(), i % 3 === 2 ? woodDark : wood);
    p.scale.set(plankW, 0.12, plankD);
    p.position.set((i % 2 ? 0.03 : -0.03), 0, 4.4 - i * 0.46);
    p.receiveShadow = true;
    g.add(p);
  }
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(boxGeo(), woodDark);
    beam.scale.set(0.18, 0.22, 7.6);
    beam.position.set(side * (plankW / 2 - 0.16), -0.16, 0.9);
    g.add(beam);
    for (let i = 0; i < 6; i++) {
      const post = new THREE.Mesh(cylGeo(), woodDark);
      post.scale.set(0.13, 2.6, 0.13);
      post.position.set(side * (plankW / 2 - 0.2), -1.25, 4.0 - i * 1.5);
      g.add(post);
      // 기둥에 붙은 조개/이끼
      const moss = new THREE.Mesh(sphereLo(), mat('#4c6b45', { roughness: 1 }));
      moss.scale.set(0.16, 0.1, 0.16);
      moss.position.set(side * (plankW / 2 - 0.2), -0.55 - (i % 3) * 0.25, 4.0 - i * 1.5);
      g.add(moss);
    }
  }
  // 난간
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(boxGeo(), wood);
    rail.scale.set(0.09, 0.09, 7.4);
    rail.position.set(side * (plankW / 2 - 0.05), 1.0, 0.9);
    g.add(rail);
    for (let i = 0; i < 4; i++) {
      const post = new THREE.Mesh(cylGeo(), wood);
      post.scale.set(0.06, 1.0, 0.06);
      post.position.set(side * (plankW / 2 - 0.05), 0.5, 4.0 - i * 2.1);
      g.add(post);
    }
  }
  // 끝의 등불 기둥
  const pole = new THREE.Mesh(cylGeo(), woodDark);
  pole.scale.set(0.08, 2.4, 0.08);
  pole.position.set(1.25, 0.95, -2.15);
  g.add(pole);
  const lamp = new THREE.Mesh(sphereLo(), new THREE.MeshStandardMaterial({
    color: 0xffdca0, emissive: 0xffb347, emissiveIntensity: 1.6, roughness: 0.4,
  }));
  lamp.scale.setScalar(0.17);
  lamp.position.set(1.25, 2.2, -2.15);
  g.add(lamp);
  const lampLight = new THREE.PointLight(0xffbf70, 6, 9, 2);
  lampLight.position.copy(lamp.position);
  g.add(lampLight);
  // 양동이·미끼통·의자
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.34, 12, 1, true), mat('#9fb7c4', { side: THREE.DoubleSide }));
  bucket.position.set(-1.05, 0.2, 2.6);
  g.add(bucket);
  const box = new THREE.Mesh(boxGeo(), mat('#3f6d8c'));
  box.scale.set(0.5, 0.26, 0.34);
  box.position.set(-1.0, 0.19, 3.4);
  g.add(box);
  const stool = new THREE.Mesh(cylGeo(), mat('#b0563f'));
  stool.scale.set(0.26, 0.42, 0.26);
  stool.position.set(-2.2, 0.21, 3.0);
  g.add(stool);
  return g;
}

/* ────────────────────────────── 소품: 배 ────────────────────────────── */
// 플레이어가 뱃머리를 바라보고 서는 작은 낚싯배 (앞 = -Z)
export function buildBoat(night = false, ghost = false) {
  const g = new THREE.Group();
  const hullColor = ghost ? '#3b3654' : night ? '#24384c' : '#2f6d86';
  const trimColor = ghost ? '#6a5fa0' : night ? '#1d3a52' : '#1f7f9f';
  const deckColor = ghost ? '#4a4368' : night ? '#5d4c39' : '#b98a5c';

  // 바닥
  const floor = new THREE.Mesh(boxGeo(), mat(hullColor, { roughness: 0.7 }));
  floor.scale.set(3.0, 0.18, 6.2);
  floor.position.set(0, 0.12, 0.2);
  g.add(floor);
  // 갑판
  const deck = new THREE.Mesh(boxGeo(), mat(deckColor, { roughness: 0.92 }));
  deck.scale.set(2.8, 0.1, 5.9);
  deck.position.set(0, 0.26, 0.2);
  g.add(deck);
  // 뱃전
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(boxGeo(), mat(hullColor, { roughness: 0.7 }));
    wall.scale.set(0.16, 0.62, 6.0);
    wall.position.set(side * 1.48, 0.52, 0.2);
    g.add(wall);
    const rail = new THREE.Mesh(boxGeo(), mat(trimColor, { roughness: 0.6 }));
    rail.scale.set(0.2, 0.09, 6.1);
    rail.position.set(side * 1.48, 0.86, 0.2);
    g.add(rail);
  }
  // 뱃머리(앞) — V자로 모이는 두 판
  for (const side of [-1, 1]) {
    const bow = new THREE.Mesh(boxGeo(), mat(hullColor, { roughness: 0.7 }));
    bow.scale.set(1.32, 0.62, 0.14);
    bow.position.set(side * 0.72, 0.55, -3.02);
    bow.rotation.y = side * 0.7;
    g.add(bow);
    const bowRail = new THREE.Mesh(boxGeo(), mat(trimColor, { roughness: 0.6 }));
    bowRail.scale.set(1.36, 0.08, 0.18);
    bowRail.position.set(side * 0.72, 0.88, -3.02);
    bowRail.rotation.y = side * 0.7;
    g.add(bowRail);
  }
  // 뒤쪽 트랜섬
  const stern = new THREE.Mesh(boxGeo(), mat(hullColor, { roughness: 0.7 }));
  stern.scale.set(3.0, 0.7, 0.16);
  stern.position.set(0, 0.5, 3.2);
  g.add(stern);
  // 조타대 (왼쪽 뒤)
  const consoleBox = new THREE.Mesh(boxGeo(), mat(ghost ? '#3a3450' : '#224a63'));
  consoleBox.scale.set(0.62, 0.72, 0.5);
  consoleBox.position.set(-1.15, 0.7, 2.75);
  g.add(consoleBox);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 14), mat('#d8dee6', { metalness: 0.7, roughness: 0.3 }));
  wheel.position.set(-1.15, 0.92, 2.47);
  wheel.rotation.y = 0.25;
  g.add(wheel);
  // 좌석 (오른쪽 뒤)
  const seat = new THREE.Mesh(boxGeo(), mat(ghost ? '#4a4368' : '#8a5a3a'));
  seat.scale.set(0.7, 0.14, 0.6);
  seat.position.set(1.0, 0.62, 2.55);
  g.add(seat);
  const back = new THREE.Mesh(boxGeo(), mat(ghost ? '#4a4368' : '#8a5a3a'));
  back.scale.set(0.7, 0.5, 0.12);
  back.position.set(1.0, 0.9, 2.85);
  g.add(back);
  // 낚싯대 거치대
  const holder = new THREE.Mesh(cylGeo(), mat('#4a4f5a', { metalness: 0.4 }));
  holder.scale.set(0.05, 0.5, 0.05);
  holder.position.set(1.25, 0.82, 0.6);
  g.add(holder);
  // 등불 (밤/심연)
  if (night || ghost) {
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(cylGeo(), mat('#6b4f31'));
      p.scale.set(0.05, 1.5, 0.05);
      p.position.set(side * 1.42, 1.35, -2.5);
      g.add(p);
      const lamp = new THREE.Mesh(sphereLo(), new THREE.MeshStandardMaterial({
        color: ghost ? 0xc9b8ff : 0xffd79a, emissive: ghost ? 0x8a63ff : 0xffab4a, emissiveIntensity: 2.4, roughness: 0.4,
      }));
      lamp.scale.setScalar(0.15);
      lamp.position.set(side * 1.42, 2.1, -2.5);
      g.add(lamp);
      const l = new THREE.PointLight(ghost ? 0x9a7bff : 0xffb066, 9, 14, 2);
      l.position.copy(lamp.position);
      g.add(l);
    }
  }
  // 작은 양동이
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.26, 10, 1, true), mat('#9fb7c4', { side: THREE.DoubleSide }));
  bucket.position.set(-1.2, 0.42, 1.2);
  g.add(bucket);
  return g;
}

/* ────────────────────────────── 소품: 호수 배경 ────────────────────────────── */
function pineTree(h = 4) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(cylGeo(), mat('#5a3f28', { roughness: 1 }));
  trunk.scale.set(0.18, h * 0.4, 0.18);
  trunk.position.y = h * 0.2;
  g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(coneGeo(), mat(i % 2 ? '#2f5a3c' : '#376747', { roughness: 1 }));
    cone.scale.set(h * (0.34 - i * 0.08), h * 0.4, h * (0.34 - i * 0.08));
    cone.position.y = h * (0.42 + i * 0.22);
    g.add(cone);
  }
  return g;
}

export function buildLakeScenery() {
  const g = new THREE.Group();
  // 물가 모래/흙
  const shore = new THREE.Mesh(new THREE.CircleGeometry(70, 32, 0, TAU), mat('#6f7b52', { roughness: 1 }));
  shore.rotation.x = -Math.PI / 2;
  shore.position.set(0, -1.4, 8);
  g.add(shore);
  // 언덕
  for (let i = 0; i < 9; i++) {
    const a = -0.4 + i * 0.32;
    const r = 60 + (i % 3) * 18;
    const hill = new THREE.Mesh(sphereLo(), mat(i % 2 ? '#3f6b46' : '#4d7a4f', { roughness: 1 }));
    hill.scale.set(26 + (i % 4) * 8, 14 + (i % 3) * 6, 24);
    hill.position.set(Math.sin(a) * r, -6, -Math.cos(a) * r - 40);
    g.add(hill);
  }
  // 소나무 숲
  for (let i = 0; i < 26; i++) {
    const a = -0.9 + (i / 25) * 1.9;
    const r = 34 + ((i * 37) % 26);
    const t = pineTree(3.4 + ((i * 13) % 9) * 0.42);
    t.position.set(Math.sin(a) * r, -1.1, -Math.cos(a) * r - 16);
    g.add(t);
  }
  // 갈대
  for (let i = 0; i < 40; i++) {
    const side = i % 2 ? 1 : -1;
    const reed = new THREE.Mesh(cylGeo(), mat('#7d8a4a', { roughness: 1 }));
    reed.scale.set(0.02, 1.2 + (i % 5) * 0.2, 0.02);
    reed.position.set(side * (5 + (i % 7) * 0.5), -0.4, 2 - (i % 9) * 0.9);
    reed.rotation.z = (i % 3 - 1) * 0.1;
    g.add(reed);
  }
  // 수련잎
  for (let i = 0; i < 14; i++) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.5 + (i % 3) * 0.2, 14, 0.4, TAU - 0.4), mat('#3f7a45', { side: THREE.DoubleSide, roughness: 0.9 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set((i % 2 ? 1 : -1) * (3.5 + (i * 7) % 12), -0.62, -6 - (i * 11) % 26);
    g.add(pad);
    if (i % 4 === 0) {
      const flower = new THREE.Mesh(sphereLo(), mat('#ff9fc0', { emissive: 0x551133, emissiveIntensity: 0.2 }));
      flower.scale.set(0.16, 0.12, 0.16);
      flower.position.copy(pad.position).setY(-0.55);
      g.add(flower);
    }
  }
  // 오두막
  const hut = new THREE.Group();
  const body = new THREE.Mesh(boxGeo(), mat('#7b5636'));
  body.scale.set(4, 2.6, 3.4);
  hut.add(body);
  const roof = new THREE.Mesh(coneGeo(), mat('#5c3f2a'));
  roof.scale.set(3.4, 1.8, 3.4);
  roof.position.y = 2.0;
  roof.scale.set(3.2, 1.6, 3.2);
  hut.add(roof);
  hut.position.set(-15, 0.9, -22);
  hut.rotation.y = 0.35;
  g.add(hut);
  // 물 위 오두막 기둥
  for (const ox of [-1.5, 1.5]) {
    for (const oz of [-1.2, 1.2]) {
      const stilt = new THREE.Mesh(cylGeo(), mat('#4b3722', { roughness: 1 }));
      stilt.scale.set(0.12, 2.6, 0.12);
      stilt.position.set(-15 + ox * Math.cos(0.35) + oz * Math.sin(0.35), -0.35, -22 - ox * Math.sin(0.35) + oz * Math.cos(0.35));
      g.add(stilt);
    }
  }
  return g;
}

/* ────────────────────────────── 소품: 산호초 ────────────────────────────── */
export function buildReefScenery() {
  const g = new THREE.Group();
  const sand = new THREE.Mesh(new THREE.CircleGeometry(80, 40), mat('#e8d6a8', { roughness: 1 }));
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = -2.2;
  g.add(sand);
  // 모래 언덕
  for (let i = 0; i < 10; i++) {
    const dune = new THREE.Mesh(sphereLo(), mat('#dfc89a', { roughness: 1 }));
    dune.scale.set(10 + i * 2, 1.4 + (i % 3) * 0.6, 8 + i);
    dune.position.set((i % 2 ? 1 : -1) * (12 + i * 4), -2.4, -14 - i * 5);
    g.add(dune);
  }
  const coralColors = ['#ff7a8a', '#ff9f4a', '#b06bff', '#ffd166', '#4fd1c5', '#ff5f9e'];
  for (let i = 0; i < 34; i++) {
    const cluster = new THREE.Group();
    const color = coralColors[i % coralColors.length];
    const kind = i % 4;
    if (kind === 0) {
      // 가지 산호
      for (let b = 0; b < 4; b++) {
        const branch = new THREE.Mesh(cylGeo(), mat(color, { roughness: 0.8 }));
        const h = 0.8 + (b % 3) * 0.45;
        branch.scale.set(0.08, h, 0.08);
        branch.position.set(Math.cos(b * 1.7) * 0.25, h / 2, Math.sin(b * 1.7) * 0.25);
        branch.rotation.z = Math.cos(b * 1.7) * 0.3;
        branch.rotation.x = Math.sin(b * 1.7) * 0.3;
        cluster.add(branch);
      }
    } else if (kind === 1) {
      // 뇌산호
      const brain = new THREE.Mesh(sphereLo(), mat(color, { roughness: 1 }));
      brain.scale.set(0.7, 0.5, 0.7);
      brain.position.y = 0.25;
      cluster.add(brain);
    } else if (kind === 2) {
      // 부채 산호
      const fan = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16, 0, Math.PI), mat(color, { side: THREE.DoubleSide, roughness: 0.85 }));
      fan.position.y = 0.7;
      cluster.add(fan);
    } else {
      // 관 산호
      for (let t = 0; t < 3; t++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.9, 8, 1, true), mat(color, { side: THREE.DoubleSide }));
        tube.position.set((t - 1) * 0.28, 0.45, 0);
        cluster.add(tube);
      }
    }
    const a = i * 2.39;
    const r = 8 + (i % 7) * 4.2;
    cluster.position.set(Math.sin(a) * r, -2.1, -Math.cos(a) * r - 8);
    cluster.rotation.y = a;
    cluster.scale.setScalar(0.9 + (i % 5) * 0.25);
    g.add(cluster);
  }
  // 해초
  for (let i = 0; i < 26; i++) {
    const weed = new THREE.Mesh(cylGeo(), mat(i % 2 ? '#3f8f5f' : '#2f7a52', { roughness: 1 }));
    const h = 1.4 + (i % 4) * 0.5;
    weed.scale.set(0.05, h, 0.05);
    weed.position.set((i % 2 ? 1 : -1) * (6 + (i * 5) % 20), -1.55, -10 - (i * 7) % 24);
    weed.rotation.z = ((i % 3) - 1) * 0.18;
    g.add(weed);
  }
  // 야자섬
  const island = new THREE.Mesh(sphereLo(), mat('#e2cf9c', { roughness: 1 }));
  island.scale.set(16, 3.2, 14);
  island.position.set(-30, -2.2, -34);
  g.add(island);
  for (let p = 0; p < 5; p++) {
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(cylGeo(), mat('#8a6a44'));
    trunk.scale.set(0.16, 4.4, 0.16);
    trunk.position.y = 2.2;
    trunk.rotation.z = 0.12;
    palm.add(trunk);
    for (let l = 0; l < 6; l++) {
      const leaf = new THREE.Mesh(coneGeo(), mat('#2f7a45', { roughness: 1 }));
      leaf.scale.set(0.24, 2.4, 0.05);
      leaf.position.set(0, 4.4, 0);
      leaf.rotation.z = Math.PI / 2 - 0.35;
      leaf.rotation.y = (l / 6) * TAU;
      leaf.position.x = Math.cos((l / 6) * TAU) * 1.0;
      leaf.position.z = Math.sin((l / 6) * TAU) * 1.0;
      palm.add(leaf);
    }
    palm.position.set(-34 + p * 2.4, 0.4, -32 + (p % 3) * 2);
    g.add(palm);
  }
  // 바위
  for (let i = 0; i < 8; i++) {
    const rock = new THREE.Mesh(sphereLo(), mat('#7d8a92', { roughness: 1 }));
    rock.scale.set(1.4 + (i % 3), 0.9, 1.2 + (i % 4) * 0.3);
    rock.position.set((i % 2 ? 1 : -1) * (10 + i * 3.5), -1.9, -12 - i * 3);
    g.add(rock);
  }
  return g;
}

/* ────────────────────────────── 소품: 밤바다 ────────────────────────────── */
export function buildNightSeascape() {
  const g = new THREE.Group();
  // 등대
  const lh = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.8, 12, 12), mat('#e8eef5', { roughness: 0.8 }));
  tower.position.y = 6;
  lh.add(tower);
  for (let i = 0; i < 3; i++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.35 - i * 0.16, 1.5 - i * 0.16, 1.1, 12), mat('#d1462f', { roughness: 0.8 }));
    band.position.y = 2.2 + i * 3.4;
    lh.add(band);
  }
  const top = new THREE.Mesh(cylGeo(), mat('#2b3540'));
  top.scale.set(1.1, 0.6, 1.1);
  top.position.y = 12.2;
  lh.add(top);
  const beam = new THREE.Mesh(sphereLo(), new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xffe066, emissiveIntensity: 3 }));
  beam.scale.setScalar(0.8);
  beam.position.y = 13.0;
  lh.add(beam);
  const light = new THREE.PointLight(0xfff0a0, 30, 50, 2);
  light.position.set(0, 13, 0);
  lh.add(light);
  lh.position.set(-46, -1.5, -78);
  g.add(lh);
  // 작은 섬/암초
  for (let i = 0; i < 5; i++) {
    const rock = new THREE.Mesh(sphereLo(), mat('#243244', { roughness: 1 }));
    rock.scale.set(6 + i * 2, 3 + (i % 2) * 2, 5 + i);
    rock.position.set((i % 2 ? 1 : -1) * (35 + i * 12), -2.2, -60 - i * 14);
    g.add(rock);
  }
  // 부표
  for (let i = 0; i < 3; i++) {
    const buoy = new THREE.Mesh(sphereLo(), new THREE.MeshStandardMaterial({ color: 0xff7a4a, emissive: 0xff4400, emissiveIntensity: 0.9 }));
    buoy.scale.setScalar(0.32);
    buoy.position.set(-8 + i * 9, -0.3, -16 - i * 7);
    g.add(buoy);
  }
  return g;
}

/* ────────────────────────────── 소품: 심연 ────────────────────────────── */
export function buildAbyssScenery() {
  const g = new THREE.Group();
  // 거대한 갈비뼈 아치
  for (let k = 0; k < 2; k++) {
    const arch = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const t = (i / 6) * Math.PI;
      const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 5.5, 4, 8), mat('#8a86a8', { roughness: 0.9 }));
      bone.position.set(Math.cos(t) * 9, Math.sin(t) * 7, 0);
      bone.rotation.z = t - Math.PI / 2;
      arch.add(bone);
    }
    arch.position.set(k ? 22 : -26, -3, -54 - k * 18);
    arch.rotation.y = k ? -0.4 : 0.35;
    g.add(arch);
  }
  // 떠다니는 바위
  for (let i = 0; i < 9; i++) {
    const rock = new THREE.Mesh(sphereLo(), mat('#241a3a', { roughness: 1 }));
    rock.scale.set(2 + (i % 4), 1.6 + (i % 3) * 0.8, 2 + (i % 5) * 0.4);
    rock.position.set((i % 2 ? 1 : -1) * (18 + i * 5), 4 + (i % 4) * 3, -40 - i * 9);
    rock.rotation.set(i, i * 0.7, 0);
    g.add(rock);
  }
  // 심연의 균열 발광
  const rift = new THREE.Mesh(new THREE.RingGeometry(16, 46, 48, 1), new THREE.MeshBasicMaterial({
    color: 0x8a4bff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  rift.rotation.x = -Math.PI / 2;
  rift.position.set(0, -1.0, -60);
  g.add(rift);
  const core = new THREE.Mesh(sphereLo(), new THREE.MeshBasicMaterial({ color: 0xc9a2ff, transparent: true, opacity: 0.35 }));
  core.scale.set(9, 2.2, 9);
  core.position.set(0, -1.4, -62);
  g.add(core);
  // 결정 기둥
  for (let i = 0; i < 10; i++) {
    const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.7 + (i % 3) * 0.4, 5 + (i % 4) * 2.2, 6), new THREE.MeshStandardMaterial({
      color: 0x6f4bbf, emissive: 0x5a2fb0, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.9,
    }));
    crystal.position.set((i % 2 ? 1 : -1) * (12 + i * 3.5), 0.4, -25 - i * 6);
    crystal.rotation.z = ((i % 3) - 1) * 0.2;
    g.add(crystal);
  }
  return g;
}

/* ────────────────────────────── 하늘/구름/별 ────────────────────────────── */
export function buildSkyDome(theme) {
  const geoD = new THREE.SphereGeometry(420, 32, 18);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(theme.skyTop) },
      uBottom: { value: new THREE.Color(theme.skyBottom) },
      uMid: { value: new THREE.Color(theme.night ? '#0b1428' : '#bfe3f5') },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform vec3 uMid;
      void main() {
        float h = clamp(vPos.y / 420.0, -1.0, 1.0);
        vec3 col;
        if (h > 0.0) {
          col = mix(uMid, uTop, pow(h, 0.62));
        } else {
          col = mix(uMid, uBottom, pow(-h, 0.5));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geoD, material);
  dome.frustumCulled = false;
  return dome;
}

export function buildSun(theme) {
  const g = new THREE.Group();
  const cv = (typeof document !== 'undefined' && document.createElement) ? document.createElement('canvas') : null;
  if (!cv) return g;
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const grd = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, theme.sun);
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(64, 64, 62, 0, TAU); ctx.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;   // 캐시된 텍스처는 dispose 금지
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95,
  }));
  sprite.scale.set(theme.night ? 60 : 90, theme.night ? 60 : 90, 1);
  g.add(sprite);
  g.position.set(...theme.sunPos);
  return g;
}

export function buildStars(count = 700) {
  const pts = [];
  let s = 12345;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < count; i++) {
    const a = rand() * TAU;
    const ph = Math.acos(rand() * 0.95);
    const r = 380;
    pts.push(Math.sin(ph) * Math.cos(a) * r, Math.cos(ph) * r * 0.85 + 20, Math.sin(ph) * Math.sin(a) * r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({
    color: 0xdfeaff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false,
  }));
  return stars;
}

export function buildClouds(night = false) {
  const g = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: night ? 0x22355a : 0xffffff, roughness: 1, transparent: true, opacity: night ? 0.32 : 0.9, flatShading: true,
  });
  for (let i = 0; i < 8; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(sphereLo(), material);
      const sc = 5 + ((i * 7 + p * 3) % 7);
      puff.scale.set(sc, sc * 0.62, sc * 0.8);
      puff.position.set(p * sc * 0.9 - puffs * 2, ((p * 13) % 5) * 0.9, ((p * 7) % 5) * 1.2);
      cloud.add(puff);
    }
    cloud.position.set(((i * 6.7) % 90) - 45 + (i % 2 ? 60 : -60), 62 + (i % 4) * 12, -170 - (i % 3) * 40);
    cloud.userData.drift = 0.5 + (i % 3) * 0.35;
    g.add(cloud);
  }
  return g;
}

/* ────────────────────────────── 새 ────────────────────────────── */
export function buildBirds(count = 4) {
  const g = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0x2b3a46, side: THREE.DoubleSide });
  for (let i = 0; i < count; i++) {
    const bird = new THREE.Group();
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(planeGeo(), material);
      wing.scale.set(1.6, 0.28, 1);
      wing.position.x = side * 0.8;
      bird.add(wing);
      bird.userData['wing' + (side > 0 ? 'R' : 'L')] = wing;
      bird.userData[side > 0 ? 'sR' : 'sL'] = side;
    }
    bird.position.set(((i * 13) % 40) - 20, 22 + (i % 3) * 6, -40 - (i * 9) % 30);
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

/* ────────────────────────────── 물고기 떼(실루엣) ────────────────────────────── */
export function buildFishSchool(spot, count = 9) {
  const g = new THREE.Group();
  const fishes = [];
  const ids = spot.fish;
  let seed = 999;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i++) {
    const id = ids[i % ids.length];
    fishes.push({ id, phase: rand() * TAU, r: 2.5 + rand() * 7, z: -6 - rand() * 16, speed: 0.15 + rand() * 0.2, y: -0.7 - rand() * 1.4 });
  }
  g.userData.fishes = fishes;
  return g;
}
