// 🏝️ 낚시의 섬 — 건물·수조·차량·보트·부두·마을 3D 모델
import * as THREE from '../vendor/three.module.js';
import { mat, basicMat, buildFish } from './models.js';
import { FISH, PREHISTORIC_TANK } from './config.js';
import { mergeStatic } from './optimize.js';
import {
  woodTexture, shingleTexture, stoneTexture, plasterTexture, metalTexture,
  foamTexture, glowTexture, causticTexture, barkTexture, labelTexture, maxAnisotropy,
} from './textures.js';

const TAU = Math.PI * 2;

/* ────────────────────────────── 공용 헬퍼 ────────────────────────────── */
function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...extra });
}
function withMap(map, color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    map: map || null, color: map ? (color || 0xffffff) : (color || 0xffffff),
    roughness: 0.75, metalness: 0.0, ...extra,
  });
}
function mergeParts(items) {
  const pos = [], nor = [], uv = [];
  for (const it of items) {
    const g = it.geo.index ? it.geo.toNonIndexed() : it.geo;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0);
      uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return cv;
}
function stripeTexture(a = '#f4ecd8', b = '#2f7f8f', n = 8) {
  const cv = makeCanvas(256, 128);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? b : a;
    ctx.fillRect((i / n) * 256, 0, 256 / n + 1, 128);
  }
  // 천 주름
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < n; i++) {
    const g = ctx.createLinearGradient((i / n) * 256, 0, ((i + 1) / n) * 256, 0);
    g.addColorStop(0, '#000'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect((i / n) * 256, 0, 256 / n, 128);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/* ────────────────────────────── 간판 ────────────────────────────── */
export function makeSignTexture(title, sub = '', { bg = '#f7f0dc', fg = '#2a2418', border = '#8a6a44', accent = '#2f6d86' } = {}) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 220;
  const ctx = cv.getContext('2d');
  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  ctx.fillStyle = bg;
  roundRect(6, 6, 628, 208, 26); ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 10; ctx.stroke();
  ctx.fillStyle = accent;
  roundRect(170, 198, 300, 8, 4); ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = '800 82px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
  ctx.fillText(title, 320, 104);
  if (sub) {
    ctx.fillStyle = '#5a5040';
    ctx.font = '600 36px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(sub, 320, 178);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = false;
  return tex;
}

function signPlane(title, sub, width, height, opts = {}) {
  const tex = makeSignTexture(title, sub, opts);
  if (!tex) return new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.30,
    }),
  );
  return mesh;
}

// 위로 높이 올린 상점 간판 + 받침 기둥 + 은은한 조명
function highSign(shop, { W, H, D, big }) {
  const g = new THREE.Group();
  const signW = big ? 9.6 : 7.6;
  const signH = big ? 3.0 : 2.4;
  const roofTop = 0.4 + H + (big ? 2.6 : 1.9) * 0.9;
  const signY = roofTop + signH * 0.5 + 0.55;
  const board = signPlane(shop.name, shop.desc, signW, signH, {
    bg: big ? '#eafcff' : '#f8f0da', accent: big ? '#1f7f9f' : '#2f8f7a',
  });
  board.position.set(0, signY, 0.25);
  g.add(board);
  // 뒷면에도 같은 간판 (어느 쪽에서 와도 보이게)
  const boardBack = signPlane(shop.name, shop.desc, signW, signH, {
    bg: big ? '#eafcff' : '#f8f0da', accent: big ? '#1f7f9f' : '#2f8f7a',
  });
  boardBack.position.set(0, signY, -0.25);
  boardBack.rotation.y = Math.PI;
  g.add(boardBack);

  // 뒤판 (목재 테두리)
  const back = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.5, signH + 0.4, 0.16), withMap(woodTexture({ base: '#7a5636', planks: 2 }), 0xd8c9a8));
  back.position.set(0, signY, 0);
  g.add(back);
  // 기둥
  const postMat = withMap(woodTexture({ base: '#6b4a2a', planks: 2 }), 0xffffff);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, signY - (0.4 + H) + 1.0, 6), postMat);
    post.position.set(side * signW * 0.36, (0.4 + H + signY) / 2 - 0.3, 0.06);
    g.add(post);
  }
  // 간판 조명
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffc367, emissiveIntensity: 2.0, roughness: 0.3 });
  for (const side of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lampMat);
    l.position.set(side * (signW * 0.5 + 0.15), signY - signH * 0.42, 0.5);
    g.add(l);
  }
  // 빛무리 스프라이트
  const glowTex = glowTexture();
  if (glowTex) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffd9a0, transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    spr.scale.set(signW * 1.6, signH * 2.1, 1);
    spr.position.set(0, signY, 0.3);
    g.add(spr);
  }
  return g;
}

// 1인칭 시점에서 내려다볼 때 보이는 내 몸 (가슴·다리·발만)
export function buildFirstPersonBody({ shirt = '#2f6d86', pants = '#37414d', shoe = '#4a3a2a' } = {}) {
  const g = new THREE.Group();
  const shirtMat = std(shirt, { roughness: 0.9 });
  const pantsMat = std(pants, { roughness: 0.95 });
  const shoeMat = std(shoe, { roughness: 0.9 });
  // 가슴 · 배
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.52, 12), shirtMat);
  chest.position.set(0, -0.44, -0.22);
  chest.rotation.x = -0.12;
  g.add(chest);
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.28, 12), pantsMat);
  belly.position.set(0, -0.78, -0.22);
  g.add(belly);
  const legs = [];
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.62, 9), pantsMat);
    thigh.position.set(side * 0.13, -1.18, -0.22);
    g.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.5, 8), pantsMat);
    shin.position.set(side * 0.13, -1.63, -0.26);
    g.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.3), shoeMat);
    foot.position.set(side * 0.13, -1.88, -0.36);
    g.add(foot);
    legs.push(thigh);
  }
  g.userData.legs = legs;
  g.userData.chest = chest;
  return g;
}

/* ────────────────────────────── 캐릭터 ────────────────────────────── */
// 걷기·앉기 자세를 잡을 수 있도록 팔다리를 관절 그룹으로 만든다.
export function buildAvatar({ skin = '#e8c9a0', shirt = '#2f6d86', pants = '#3a3f4a', hat = null, apron = false, seated = false } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const legMat = std(pants, { roughness: 0.9 });
  const bootMat = std('#4a3a2a');
  const shirtMat = std(shirt, { roughness: 0.85 });
  const skinMat = std(skin, { roughness: 0.8 });
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, 0.72, 0);
    body.add(hip);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.62, 8), legMat);
    leg.position.y = -0.31;
    hip.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), bootMat);
    boot.position.set(0, -0.66, 0.05);
    hip.add(boot);
    legs.push(hip);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.72, 12), shirtMat);
  torso.position.y = 1.08;
  body.add(torso);
  if (apron) {
    const ap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.06), std('#e8e0cc', { roughness: 0.95 }));
    ap.position.set(0, 1.0, 0.24);
    body.add(ap);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.05), std('#c9bda0'));
    tie.position.set(0, 1.26, 0.23);
    body.add(tie);
  }
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.30, 1.38, 0);
    body.add(shoulder);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.66, 7), shirtMat);
    arm.position.y = -0.33;
    shoulder.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), skinMat);
    hand.position.y = -0.70;
    shoulder.add(hand);
    shoulder.rotation.z = side * 0.16;
    arms.push(shoulder);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), skinMat);
  head.position.y = 1.62;
  body.add(head);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 6), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.62, 0.23);
  body.add(nose);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), basicMat(0x20242a));
    eye.position.set(side * 0.075, 1.68, 0.20);
    body.add(eye);
  }
  if (hat) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16), std(hat, { roughness: 0.9 }));
    brim.position.y = 1.82;
    body.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.23, 0.18, 12), std(hat, { roughness: 0.9 }));
    top.position.y = 1.90;
    body.add(top);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.235, 0.05, 12), std('#5a3a22'));
    band.position.y = 1.845;
    body.add(band);
  }
  g.userData.body = body;
  g.userData.legs = legs;
  g.userData.arms = arms;
  g.userData.head = head;
  g.userData.torso = torso;
  if (seated) poseAvatar(g, 0, { seated: true });
  return g;
}

// 아바타 자세 — 걷기/뛰기/앉기/낚시/물고기 들기
export function poseAvatar(avatar, t, { walk = 0, run = false, seated = false, fishing = false, hold = false, casting = false } = {}) {
  const u = avatar.userData || {};
  const legs = u.legs || [];
  const arms = u.arms || [];
  const body = u.body || avatar;
  if (!legs.length && !arms.length) return;
  if (seated) {
    body.position.y = -0.42;
    body.rotation.x = 0.06;
    if (legs[0]) legs[0].rotation.x = -1.35;
    if (legs[1]) legs[1].rotation.x = -1.35;
    if (arms[0]) { arms[0].rotation.x = -0.5; arms[0].rotation.z = -0.1; }
    if (arms[1]) { arms[1].rotation.x = -0.5; arms[1].rotation.z = 0.1; }
    return;
  }
  body.position.y = 0;
  body.rotation.x = 0;
  const sp = run ? 10 : 6.4;
  const amp = walk > 0.05 ? (run ? 0.85 : 0.5) * Math.min(1, walk) : 0;
  const swing = Math.sin(t * sp) * amp;
  if (legs[0]) legs[0].rotation.x = swing;
  if (legs[1]) legs[1].rotation.x = -swing;
  if (arms[0]) arms[0].rotation.x = -swing * 0.75;
  if (arms[1]) arms[1].rotation.x = swing * 0.75;
  if (arms[0]) arms[0].rotation.z = -0.16;
  if (arms[1]) arms[1].rotation.z = 0.16;
  body.position.y = Math.abs(Math.sin(t * sp)) * 0.03 * (amp > 0 ? 1 : 0);
  if (fishing) {
    // 낚싯대를 든 자세 (오른팔을 앞으로)
    if (arms[1]) { arms[1].rotation.x = casting ? -1.5 : -1.15; arms[1].rotation.z = 0.32; }
    if (arms[0]) { arms[0].rotation.x = casting ? -0.9 : -0.55; arms[0].rotation.z = -0.2; }
  }
  if (hold) {
    if (arms[0]) { arms[0].rotation.x = -1.25; arms[0].rotation.z = -0.42; }
    if (arms[1]) { arms[1].rotation.x = -1.25; arms[1].rotation.z = 0.42; }
  }
}

// 손에 드는 낚싯대 소품 (원격 플레이어·3인칭용)
export function buildRodProp({ length = 2.4, color = '#2f6d86' } = {}) {
  const g = new THREE.Group();
  const rodMat = std(color, { roughness: 0.5, metalness: 0.2 });
  const blank = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.045, length, 6), rodMat);
  blank.rotation.z = -1.2;
  blank.position.set(0.55, 0.25, 0);
  g.add(blank);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.34, 8), std('#2a2622'));
  grip.rotation.z = -1.2;
  grip.position.set(0.03, -0.05, 0);
  g.add(grip);
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 10), std('#c9ced3', { metalness: 0.6, roughness: 0.3 }));
  reel.rotation.x = Math.PI / 2;
  reel.position.set(0.16, 0.06, 0);
  g.add(reel);
  return g;
}

export function buildNameTag(text, color = '#ffffff') {
  if (typeof document === 'undefined') return new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 72;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(10,20,26,0.72)';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(4, 8, 248, 56, 16) : ctx.rect(4, 8, 248, 56);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = '700 34px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text).slice(0, 10), 128, 37);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(1.9, 0.53, 1);
  sprite.position.y = 2.15;
  return sprite;
}

/* ────────────────────────────── 상점 건물 ────────────────────────────── */
const SHOP_STYLE = {
  market: { wall: '#c9a05a', roof: '#7a3f2f', accent: '#2f8f7a', trim: '#e8dcc0' },
  rodshop: { wall: '#b6c2cc', roof: '#2f4a6b', accent: '#2f6d86', trim: '#eef4f8' },
  baitshop: { wall: '#cbb98f', roof: '#5a6b3f', accent: '#8a5a2f', trim: '#f2ead6' },
  feedshop: { wall: '#c7b48a', roof: '#6b4f3a', accent: '#7a5a2f', trim: '#efe6d0' },
  boatshop: { wall: '#a8bcc4', roof: '#274a5c', accent: '#1f7f9f', trim: '#eaf4f8' },
  aquarium: { wall: '#9fc4cf', roof: '#1f4a5c', accent: '#1f7f9f', trim: '#eafcff' },
  fossil: { wall: '#b9a98c', roof: '#4a3f33', accent: '#8a6a3a', trim: '#f0e8d4' },
  prehistoric: { wall: '#8fa8a4', roof: '#22303a', accent: '#3f8f7f', trim: '#e8fff8' },
};

export function buildShop(shop) {
  const g = new THREE.Group();
  const st = SHOP_STYLE[shop.id] || SHOP_STYLE.market;
  const big = shop.id === 'aquarium' || shop.id === 'prehistoric';
  const W = big ? 13 : 9, D = big ? 9 : 6.4, H = big ? 4.6 : 3.1;

  // 기단 (돌)
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.5, D + 1.4),
    withMap(stoneTexture({ base: '#8f8a7c' }), 0xffffff, { roughness: 0.95 }));
  base.position.y = 0.25;
  base.receiveShadow = true;
  g.add(base);

  // 벽 (회벽/판벽)
  const wallMap = plasterTexture(st.wall);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(W, H, D),
    withMap(wallMap, 0xffffff, { roughness: 0.9 }));
  walls.position.y = 0.5 + H / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // 하단 판벽 띠
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.9, D + 0.1),
    withMap(woodTexture({ base: '#7a5636', planks: 8, vertical: false }), 0xffffff));
  skirt.position.y = 0.95;
  g.add(skirt);

  // 모서리 기둥
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, H + 0.1, 0.2),
      withMap(woodTexture({ base: '#6b4a2a', planks: 2, vertical: true }), 0xffffff));
    post.position.set(sx * W / 2, 0.5 + H / 2, sz * D / 2);
    g.add(post);
  }

  // 지붕 (기와)
  const roofTex = shingleTexture(st.roof);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.80, big ? 2.8 : 2.0, 4),
    withMap(roofTex, 0xffffff, { roughness: 0.95, flatShading: false }));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.5 + H + (big ? 1.4 : 1.0);
  roof.castShadow = true;
  g.add(roof);
  // 용마루
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(Math.max(W, D) * 0.52, 0.16, 0.16), std(st.roof));
  ridge.position.y = 0.5 + H + (big ? 2.9 : 2.05);
  g.add(ridge);

  // 처마
  const eaveTex = woodTexture({ base: '#6b4a2a', planks: 3 });
  const eave = new THREE.Mesh(new THREE.BoxGeometry(W + 1.5, 0.2, D + 1.5), withMap(eaveTex, 0xffffff));
  eave.position.y = 0.5 + H;
  g.add(eave);

  // 문
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 0.14),
    withMap(woodTexture({ base: '#5a3f28', planks: 3, vertical: true }), 0xffffff));
  door.position.set(0, 0.5 + 1.15, D / 2 + 0.02);
  g.add(door);
  const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.1), std(st.accent, { roughness: 0.8 }));
  doorTrim.position.set(0, 0.5 + 1.3, D / 2 - 0.04);
  g.add(doorTrim);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), std('#d8b56a', { metalness: 0.6, roughness: 0.35 }));
  knob.position.set(0.62, 0.5 + 1.05, D / 2 + 0.10);
  g.add(knob);

  // 창문 + 따뜻한 실내 불빛
  const winGlass = new THREE.MeshStandardMaterial({
    color: 0xffe9b8, emissive: 0xffc776, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.15,
  });
  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.08), winGlass);
    win.position.set(side * (W / 2 - 2.1), 0.5 + 1.95, D / 2 + 0.03);
    g.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 0.06), std(st.trim, { roughness: 0.85 }));
    frame.position.set(side * (W / 2 - 2.1), 0.5 + 1.95, D / 2 - 0.01);
    g.add(frame);
    // 창살
    for (const k of [-0.4, 0, 0.4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.2, 0.03), std(st.trim));
      bar.position.set(side * (W / 2 - 2.1) + k, 0.5 + 1.95, D / 2 + 0.08);
      g.add(bar);
    }
    // 창턱 화분
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.22, 8), std('#b06a4a'));
    pot.position.set(side * (W / 2 - 2.1), 0.5 + 1.26, D / 2 + 0.12);
    g.add(pot);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), basicMat(side > 0 ? '#ffd34d' : '#ff8f9f'));
    fl.position.set(side * (W / 2 - 2.1), 0.5 + 1.44, D / 2 + 0.12);
    g.add(fl);
  }

  // 차양 (줄무늬 천)
  if (!big) {
    const awningTex = stripeTexture('#f6f0e2', st.accent, 9);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(W - 1.0, 0.10, 2.4),
      awningTex ? new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.92, side: THREE.DoubleSide }) : std(st.accent));
    awning.position.set(0, 0.5 + H - 0.5, D / 2 + 1.2);
    awning.rotation.x = -0.14;
    g.add(awning);
    // 차양 기둥
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.0, 6), std('#d8d2c0'));
      p.position.set(side * (W / 2 - 0.9), 0.5 + H - 1.5, D / 2 + 2.3);
      g.add(p);
    }
  }

  // 높이 올린 간판
  g.add(highSign(shop, { W, H, D, big }));

  // 문 옆 작은 메뉴판
  const board = signPlane(shop.name, '', 2.4, 0.9, { bg: '#f2e6c8', accent: st.accent });
  board.position.set(-W / 2 + 1.0, 0.5 + 2.4, D / 2 + 0.12);
  g.add(board);

  // 상점별 진열 소품
  if (shop.kind === 'market') {
    // 어시장 진열대
    const table = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 1.5),
      withMap(woodTexture({ base: '#8a6a44', planks: 4 }), 0xffffff));
    table.position.set(3.4, 0.85, D / 2 + 1.7);
    g.add(table);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 1.25), std('#e8f6ff', { roughness: 0.25, metalness: 0.05 }));
    ice.position.set(3.4, 1.33, D / 2 + 1.7);
    g.add(ice);
    const fishColors = ['#9fb7c4', '#c9a05a', '#8fa8b8', '#b08a4f'];
    for (let i = 0; i < 5; i++) {
      const fish = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), std(fishColors[i % 4], { roughness: 0.35, metalness: 0.2 }));
      fish.scale.set(1.7, 0.5, 0.55);
      fish.position.set(2.1 + i * 0.62, 1.45, D / 2 + 1.7);
      fish.rotation.y = 0.35 + i * 0.1;
      g.add(fish);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 4), std(fishColors[i % 4]));
      tail.rotation.z = Math.PI / 2;
      tail.position.set(2.02 + i * 0.62, 1.45, D / 2 + 1.7);
      g.add(tail);
    }
    // 파라솔
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(2.3, 0.9, 12), std('#e05a4a', { roughness: 0.9 }));
    umbrella.position.set(3.4, 3.2, D / 2 + 1.7);
    g.add(umbrella);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), std('#d8d2c0'));
    pole.position.set(3.4, 1.95, D / 2 + 1.7);
    g.add(pole);
    // 나무 상자
    for (let i = 0; i < 2; i++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.8),
        withMap(woodTexture({ base: '#a07848', planks: 3 }), 0xffffff));
      crate.position.set(-3.6 + i * 1.0, 0.72, D / 2 + 1.5);
      crate.rotation.y = 0.3 + i * 0.4;
      g.add(crate);
    }
  } else if (shop.kind === 'parts') {
    // 낚싯대 진열 걸이
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.12), std('#5a4a33'));
    rack.position.set(-2.6, 2.9, D / 2 + 0.35);
    g.add(rack);
    for (let i = 0; i < 5; i++) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.045, 3.4, 6), std(i % 2 ? '#2f6d86' : '#8a5a2f'));
      rod.position.set(-3.8 + i * 0.5, 2.0, D / 2 + 0.5);
      rod.rotation.z = 0.14 + i * 0.015;
      g.add(rod);
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.16, 8), std('#c9ced3', { metalness: 0.5, roughness: 0.35 }));
      reel.rotation.x = Math.PI / 2;
      reel.position.set(-3.8 + i * 0.45, 1.25, D / 2 + 0.55);
      g.add(reel);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 1.1),
      withMap(woodTexture({ base: '#8a6a44', planks: 3 }), 0xffffff));
    crate.position.set(3.6, 0.9, D / 2 + 1.1);
    g.add(crate);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.9, 12),
      withMap(woodTexture({ base: '#7a5636', planks: 6, vertical: true }), 0xffffff));
    barrel.position.set(2.4, 0.85, D / 2 + 1.4);
    g.add(barrel);
  } else if (shop.kind === 'bait') {
    for (let i = 0; i < 3; i++) {
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.30, 0.55, 12, 1, true),
        new THREE.MeshStandardMaterial({ color: i % 2 ? '#2f8f7a' : '#3f6d8c', roughness: 0.6, side: THREE.DoubleSide }));
      bucket.position.set(-2.9 + i * 0.9, 0.72, D / 2 + 1.1);
      g.add(bucket);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 12), std('#5fb8c8', { roughness: 0.1, metalness: 0.1 }));
      water.position.set(-2.9 + i * 0.9, 0.95, D / 2 + 1.1);
      g.add(water);
    }
    // 미끼 안내판
    const b2 = signPlane('오늘의 미끼', '지렁이 · 새우 · 루어', 2.6, 1.0, { bg: '#f2e6c8', accent: '#2f8f7a' });
    b2.position.set(2.8, 1.6, D / 2 + 1.2);
    b2.rotation.y = -0.3;
    g.add(b2);
  } else if (shop.kind === 'feed') {
    for (let i = 0; i < 3; i++) {
      const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.95, 10), withMap(null, '#c9b884', { roughness: 0.95 }));
      sack.position.set(-2.7 + i * 0.98, 0.93, D / 2 + 1.1);
      g.add(sack);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 5, 8), std('#8a7a4f'));
      tie.rotation.x = Math.PI / 2;
      tie.position.set(-2.7 + i * 0.98, 1.40, D / 2 + 1.1);
      g.add(tie);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), basicMat('#e8dcb8'));
      label.position.set(-2.7 + i * 0.98, 0.98, D / 2 + 1.55);
      g.add(label);
    }
    // 건초더미
    const hay = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), withMap(null, '#d8c078', { roughness: 1 }));
    hay.scale.y = 0.7;
    hay.position.set(3.2, 0.95, D / 2 + 1.3);
    g.add(hay);
  } else if (shop.kind === 'boat') {
    for (const side of [-1, 1]) {
      const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 9), std(side > 0 ? '#e05a4a' : '#f6f0e2', { roughness: 0.7 }));
      buoy.position.set(side * 4.4, 0.58, D / 2 + 1.2);
      g.add(buoy);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.16, 12), std('#f6f0e2'));
      band.position.set(side * 4.4, 0.58, D / 2 + 1.2);
      g.add(band);
    }
    const anchor = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 6, 14, Math.PI * 1.4), std('#4a4f55', { metalness: 0.6, roughness: 0.4 }));
    anchor.position.set(0, 1.3, D / 2 + 0.15);
    anchor.rotation.z = 0.4;
    g.add(anchor);
    // 로프 코일
    for (let i = 0; i < 3; i++) {
      const rope = new THREE.Mesh(new THREE.TorusGeometry(0.35 - i * 0.06, 0.05, 5, 10), std('#d8c9a0'));
      rope.rotation.x = Math.PI / 2;
      rope.position.set(3.4, 0.6 + i * 0.07, D / 2 + 1.8);
      g.add(rope);
    }
  } else if (shop.kind === 'fossil') {
    // 화석 교환소 — 전시대 위의 화석과 뼈 조형물
    const pedMat = withMap(stoneTexture({ base: '#8a8478' }), 0xffffff, { roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.2), pedMat);
      ped.position.set(-3.4 + i * 3.4, 0.95, D / 2 + 1.9);
      g.add(ped);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 1.4), std('#5a5348', { roughness: 0.8 }));
      cap.position.set(-3.4 + i * 3.4, 1.44, D / 2 + 1.9);
      g.add(cap);
      // 화석 조각 (뼈)
      const bone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 6), std('#efe6cf', { roughness: 0.55 }));
      bone.position.set(-3.4 + i * 3.4, 1.78, D / 2 + 1.9);
      bone.rotation.z = 0.2 - i * 0.2;
      g.add(bone);
      const bone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 7), std('#efe6cf', { roughness: 0.55 }));
      bone2.position.set(-3.4 + i * 3.4 + 0.22, 1.7, D / 2 + 1.9);
      bone2.rotation.z = 0.7 + i * 0.2;
      g.add(bone2);
    }
    const info = signPlane('화석 10개 → 부활', '같은 화석을 모아 오세요', 3.8, 1.0, { bg: '#f4ecd8', accent: '#8a6a3a' });
    info.position.set(2.6, 2.4, D / 2 + 1.5);
    info.rotation.y = -0.32;
    g.add(info);
  } else if (shop.kind === 'prehistoric') {
    // 선사시대 수조 입구 — 거대한 뼈 아치와 안내판
    const archMat = std('#e8e0c8', { roughness: 0.7 });
    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 6, 16, Math.PI), archMat);
      rib.position.set(side * 1.4, 1.0, D / 2 + 1.6);
      rib.rotation.z = side * 0.12;
      g.add(rib);
    }
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), archMat);
    skull.scale.set(1.3, 0.8, 1.1);
    skull.position.set(0, 3.4, D / 2 + 1.6);
    g.add(skull);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), basicMat(0x1a1a1a));
      eye.position.set(side * 0.3, 3.5, D / 2 + 2.2);
      g.add(eye);
    }
    const info = signPlane('선사 시대관', '부활시킨 거대 동물의 수조', 4.2, 1.1, { bg: '#e8fff8', accent: '#3f8f7f' });
    info.position.set(0, 2.1, D / 2 + 1.9);
    g.add(info);
  } else if (shop.kind === 'aquarium') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.28, 8, 20, Math.PI), std('#1f7f9f', { roughness: 0.55, metalness: 0.2 }));
    arch.position.set(0, 0.55, D / 2 + 0.2);
    g.add(arch);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 12), new THREE.MeshStandardMaterial({
      color: 0xbfe8ff, transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.2,
    }));
    bowl.position.set(-4.6, 1.45, D / 2 + 1.2);
    g.add(bowl);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.9, 8), std('#6f7a80'));
    post.position.set(-4.6, 0.9, D / 2 + 1.2);
    g.add(post);
    // 입구 안내
    const info = signPlane('실내 수조', '잡은 물고기를 넣어 보세요', 3.6, 1.0, { bg: '#e8fbff', accent: '#1f7f9f' });
    info.position.set(4.2, 2.2, D / 2 + 1.3);
    info.rotation.y = -0.35;
    g.add(info);
  }

  // 점원
  if (shop.kind !== 'aquarium' && shop.kind !== 'prehistoric') {
    const npc = buildAvatar({
      shirt: st.accent, apron: true, hat: shop.kind === 'market' ? '#e0d2a8' : null,
    });
    npc.position.set(shop.kind === 'market' ? 2.4 : -2.2, 0.5, D / 2 + 2.2);
    npc.rotation.y = Math.PI;
    npc.scale.setScalar(0.95);
    g.add(npc);
    g.userData.npc = npc;
  }

  // 따뜻한 등불 (점광원 1개)
  const lampX = big ? 0 : -W / 2 + 1.0;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xffe0a0, emissive: 0xffc060, emissiveIntensity: 2.0, roughness: 0.4,
  }));
  lamp.position.set(lampX, 0.5 + H - 0.2, D / 2 + 0.2);
  g.add(lamp);
  const light = new THREE.PointLight(0xffc070, 14, 18, 2);
  light.position.set(0, 2.8, D / 2 + 2.4);
  g.add(light);

  g.userData.entrance = new THREE.Vector3(0, 0, D / 2 + 3.2);
  mergeStatic(g);
  return g;
}

/* ────────────────────────────── 아쿠아리움 수조 ────────────────────────────── */
export function buildAquariumTank() {
  const group = new THREE.Group();
  const W = 15, H = 5.2, D = 7;
  const stoneMat = withMap(stoneTexture({ base: '#7f8a90' }), 0xffffff, { roughness: 0.95 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 1.0, D + 2), stoneMat);
  base.position.y = 0.5;
  group.add(base);
  const platform = new THREE.Mesh(new THREE.BoxGeometry(W + 3.2, 0.2, D + 3.2), stoneMat);
  platform.position.y = 0.1;
  group.add(platform);

  // 수조 물 — 투명하고 맑게 (물고기 색이 그대로 보이게)
  const water = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshStandardMaterial({
    color: 0xbfefff, transparent: true, opacity: 0.05, roughness: 0.04, metalness: 0.0,
    side: THREE.FrontSide, depthWrite: false,
  }));
  water.position.y = 1.0 + H / 2;
  group.add(water);

  // 유리 (앞·뒤·옆) — 반사 줄무늬
  const glassTex = (() => {
    const cv = makeCanvas(256, 256);
    if (!cv) return null;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.025 + i * 0.008})`;
      ctx.lineWidth = 8 + i * 5;
      ctx.beginPath();
      ctx.moveTo(-40 + i * 46, 256);
      ctx.lineTo(60 + i * 46, 0);
      ctx.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.userData.shared = true;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(16, maxAnisotropy());
    return t;
  })();
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xf4fdff, transparent: true, opacity: 0.03, roughness: 0.03, metalness: 0.06,
    side: THREE.DoubleSide, map: glassTex, emissive: 0x0a2838, emissiveIntensity: 0.02,
    envMapIntensity: 0.6, depthWrite: false,
  });
  const glassFront = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.08), glassMat);
  glassFront.position.set(0, 1.0 + H / 2, D / 2);
  group.add(glassFront);
  const glassBack = glassFront.clone();
  glassBack.position.z = -D / 2;
  group.add(glassBack);
  for (const side of [-1, 1]) {
    const glassSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, H, D), glassMat);
    glassSide.position.set(side * W / 2, 1.0 + H / 2, 0);
    group.add(glassSide);
  }

  // 철제 프레임
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3c4a52, roughness: 0.45, metalness: 0.55, map: metalTexture('#6b7a84') });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, H + 1.2, 0.3), frameMat);
    post.position.set(sx * W / 2, 1.0 + (H + 1.2) / 2 - 0.6, sz * D / 2);
    group.add(post);
  }
  for (const sy of [0, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.3, 0.3), frameMat);
    beam.position.set(0, 1.0 + sy * H, D / 2);
    group.add(beam);
    const beamB = beam.clone();
    beamB.position.z = -D / 2;
    group.add(beamB);
    const beamL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, D + 0.5), frameMat);
    beamL.position.set(-W / 2, 1.0 + sy * H, 0);
    group.add(beamL);
    const beamR = beamL.clone();
    beamR.position.x = W / 2;
    group.add(beamR);
  }

  // 수조 안쪽 배경 (물빛 벽) — 유리 뒤로 풍경이 비치지 않게
  const backCv = makeCanvas(512, 256);
  let backMesh = null;
  if (backCv) {
    const ctx = backCv.getContext('2d');
    const g0 = ctx.createLinearGradient(0, 0, 0, 256);
    g0.addColorStop(0, '#5fd2e6');
    g0.addColorStop(0.45, '#35a8c4');
    g0.addColorStop(1, '#1b7495');
    ctx.fillStyle = g0;
    ctx.fillRect(0, 0, 512, 256);
    // 물빛 줄무늬
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(220,255,255,${0.05 + Math.random() * 0.09})`;
      ctx.lineWidth = 4 + Math.random() * 14;
      ctx.beginPath();
      const x0 = Math.random() * 512;
      ctx.moveTo(x0, 0);
      ctx.quadraticCurveTo(x0 + 30, 128, x0 + 10, 256);
      ctx.stroke();
    }
    // 모래 바닥
    ctx.fillStyle = 'rgba(214,196,150,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, 210 + Math.sin(x * 0.02) * 12);
    ctx.lineTo(512, 256);
    ctx.closePath(); ctx.fill();
    // 실루엣 산호
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `hsla(${330 + Math.random() * 80}, 60%, 45%, 0.35)`;
      const x = Math.random() * 512, h = 20 + Math.random() * 50;
      ctx.beginPath();
      ctx.moveTo(x, 215);
      ctx.quadraticCurveTo(x + 8, 215 - h * 0.6, x + 4, 215 - h);
      ctx.quadraticCurveTo(x - 8, 215 - h * 0.5, x - 10, 215);
      ctx.closePath(); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(backCv);
    tex.userData.shared = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(16, maxAnisotropy());
    backMesh = new THREE.Mesh(new THREE.PlaneGeometry(W + 3.5, H + 2.0),
      new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide }));
    backMesh.position.set(0, 1.0 + H / 2 - 0.2, -D / 2 + 0.02);
    group.add(backMesh);
    // 옆벽·바닥은 불투명하게 (수조 안이 물로 차 보이도록) — 너무 어둡지 않게
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x24718c, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
      sideWall.rotation.y = Math.PI / 2;
      sideWall.position.set(side * W / 2, 1.0 + H / 2, 0);
      group.add(sideWall);
    }
    const bottomMat = new THREE.MeshStandardMaterial({ color: 0x2f7f96, roughness: 1, side: THREE.DoubleSide });
    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(W, D), bottomMat);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(0, 1.02, 0);
    group.add(bottom);
  }

  // 수조 안 바닥: 모래 + 바위 + 산호 + 해초
  const sand = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.6, D - 0.2),
    withMap(stoneTexture({ base: '#d8c9a0' }), 0xffffff, { roughness: 1 }));
  sand.position.y = 1.2;
  group.add(sand);
  const rockMat = withMap(stoneTexture({ base: '#7a6a55' }), 0xffffff);
  for (let i = 0; i < 7; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + (i % 3) * 0.35, 0), rockMat);
    rock.position.set(-5.4 + i * 1.8, 1.55, -1.8 + (i % 3) * 1.5);
    rock.rotation.set(i * 0.4, i * 0.8, 0);
    group.add(rock);
  }
  // 산호
  const coralColors = [0xff7a6a, 0xffb347, 0xc78aff, 0x4fd6c0, 0xff5f9e];
  for (let i = 0; i < 9; i++) {
    const cl = new THREE.Group();
    const c = coralColors[i % coralColors.length];
    for (let b = 0; b < 4; b++) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.6 + (b % 3) * 0.3, 5), std(c, { roughness: 0.7 }));
      br.position.set(Math.cos(b * 1.7) * 0.18, 0.3 + (b % 3) * 0.12, Math.sin(b * 1.7) * 0.18);
      br.rotation.z = Math.cos(b * 1.7) * 0.4;
      br.rotation.x = Math.sin(b * 1.7) * 0.4;
      cl.add(br);
    }
    cl.position.set(-6 + i * 1.5, 1.45, -2.2 + (i % 2) * 1.2);
    cl.scale.setScalar(0.8 + (i % 3) * 0.2);
    group.add(cl);
  }
  const weedMat = new THREE.MeshStandardMaterial({ color: 0x2f8f5a, roughness: 0.85, side: THREE.DoubleSide });
  const weedShape = new THREE.Shape();
  weedShape.moveTo(-0.10, 0);
  weedShape.quadraticCurveTo(-0.18, 1.0, -0.02, 2.2);
  weedShape.quadraticCurveTo(0.14, 1.1, 0.10, 0);
  weedShape.closePath();
  const weedGeo = new THREE.ShapeGeometry(weedShape, 12);
  const weeds = [];
  for (let i = 0; i < 13; i++) {
    const weed = new THREE.Mesh(weedGeo, weedMat);
    weed.position.set(-6.2 + i * 1.06, 1.45, -2.6 + (i % 2) * 0.7);
    weed.rotation.y = i * 0.7;
    weed.scale.set(1, 0.7 + (i % 3) * 0.22, 1);
    weed.userData.noMerge = true;
    group.add(weed);
    weeds.push(weed);
  }

  // 보물상자
  const chest = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.7), withMap(woodTexture({ base: '#6b4a2a', planks: 3 }), 0xffffff));
  box.position.y = 0.3;
  chest.add(box);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.0, 10, 1, false, 0, Math.PI), withMap(woodTexture({ base: '#5a3320', planks: 3 }), 0xffffff));
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.62;
  chest.add(lid);
  const gold = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), std('#ffd34d', { metalness: 0.7, roughness: 0.25, emissive: 0x553300, emissiveIntensity: 0.4 }));
  gold.scale.y = 0.5;
  gold.position.set(-0.2, 0.56, 0);
  chest.add(gold);
  chest.position.set(5.4, 1.42, -1.8);
  chest.rotation.y = -0.5;
  group.add(chest);

  // 수조 바닥 물빛 (caustics)
  const caustic = causticTexture();
  let causticMesh = null;
  if (caustic) {
    causticMesh = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.3, D - 0.3), new THREE.MeshBasicMaterial({
      map: caustic, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    causticMesh.rotation.x = -Math.PI / 2;
    causticMesh.position.y = 1.52;
    group.add(causticMesh);
  }
  // 수면
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, D - 0.1), new THREE.MeshStandardMaterial({
    color: 0xbff4ff, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.2,
    emissive: 0x2f7f8f, emissiveIntensity: 0.25, side: THREE.DoubleSide, depthWrite: false,
  }));
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 1.0 + H - 0.1;
  group.add(surface);

  // 상단 덮개·조명 갓 (열린 위로 하늘이 보이지 않게)
  const tankLid = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.22, D + 0.8),
    new THREE.MeshStandardMaterial({ color: 0x26343c, roughness: 0.6, metalness: 0.4 }));
  tankLid.position.set(0, 1.0 + H + 0.12, 0);
  group.add(tankLid);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(W - 1.0, 0.08, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff6ff, emissiveIntensity: 3.4, roughness: 0.2 }));
  strip.position.set(0, 1.0 + H - 0.05, D / 2 - 0.9);
  group.add(strip);

  // 먹이 스탠드
  const stand = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.2), withMap(woodTexture({ base: '#8a6a44', planks: 4 }), 0xffffff));
  stand.position.set(0, 0.62, D / 2 + 2.5);
  group.add(stand);
  // 네온 간판
  const neon = signPlane('아쿠아리움', '잡은 물고기를 수조에', 5.0, 1.3, { bg: '#07222c', accent: '#3fe0d0', fg: '#e8ffff' });
  neon.position.set(0, 6.4, D / 2 + 0.05);
  group.add(neon);
  const neonGlow = glowTexture();
  if (neonGlow) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: neonGlow, color: 0x3fe0d0, transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    spr.scale.set(8, 3.2, 1);
    spr.position.set(0, 6.4, D / 2 + 0.3);
    group.add(spr);
  }

  // 내부 물고기 그룹 (플레이어가 넣은 물고기만)
  const inner = new THREE.Group();
  inner.userData.noMerge = true;
  inner.position.set(0, 2.2, 0);
  group.add(inner);

  // 기포 (Points 한 덩어리)
  const bubbleCount = 90;
  const bpos = new Float32Array(bubbleCount * 3);
  const bspd = new Float32Array(bubbleCount);
  for (let i = 0; i < bubbleCount; i++) {
    bpos[i * 3] = (Math.random() - 0.5) * (W - 1.5);
    bpos[i * 3 + 1] = 1.1 + Math.random() * H;
    bpos[i * 3 + 2] = (Math.random() - 0.5) * (D - 1.5);
    bspd[i] = 0.25 + Math.random() * 0.5;
  }
  const bgeo = new THREE.BufferGeometry();
  bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  const bubbleTex = glowTexture();
  const bubbles = new THREE.Points(bgeo, new THREE.PointsMaterial({
    color: 0xdfffff, size: 0.09, transparent: true, opacity: 0.65, map: bubbleTex,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  group.add(bubbles);

  // 레벨이 오르면 수조 환경도 풍성해진다 (산호·바위 장식 추가)
  const levelDeco = [];
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Group();
    d.userData.noMerge = true;
    const c = coralColors[i % coralColors.length];
    for (let b = 0; b < 5; b++) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.8 + (b % 3) * 0.4, 5), std(c, { roughness: 0.7 }));
      br.position.set(Math.cos(b * 1.9) * 0.3, 0.4 + (b % 3) * 0.16, Math.sin(b * 1.9) * 0.3);
      br.rotation.z = Math.cos(b * 1.9) * 0.45;
      br.rotation.x = Math.sin(b * 1.9) * 0.45;
      d.add(br);
    }
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), rockMat);
    st.position.set(0.4, 0.1, -0.2);
    d.add(st);
    d.position.set(-5.4 + i * 3.6, 1.45, -2.4 + (i % 2) * 0.9);
    d.visible = false;
    group.add(d);
    levelDeco.push(d);
  }

  const innerLight = new THREE.PointLight(0xd6f7ff, 150, 24, 2);
  innerLight.position.set(0, 3.5, 1.6);
  group.add(innerLight);
  const topLight = new THREE.PointLight(0xfff6e2, 45, 16, 2);
  topLight.position.set(0, 5.7, 0.8);
  group.add(topLight);
  mergeStatic(group);   // 수조 건물(틀·덮개·의자 등)을 재질별로 병합 — 물고기(inner)·레벨 장식·수면은 제외

  return {
    group, inner,
    setLevel(level = 1) {
      levelDeco.forEach((d, i) => { d.visible = i < Math.max(0, Math.min(4, level - 1)); });
      innerLight.intensity = 130 + level * 14;
    },
    update(dt, t) {
      const arr = bgeo.attributes.position.array;
      for (let i = 0; i < bubbleCount; i++) {
        arr[i * 3 + 1] += dt * bspd[i];
        arr[i * 3] += Math.sin(t * 1.6 + i) * dt * 0.06;
        if (arr[i * 3 + 1] > 1.2 + H) {
          arr[i * 3 + 1] = 1.05;
          arr[i * 3] = (Math.random() - 0.5) * (W - 1.5);
          arr[i * 3 + 2] = (Math.random() - 0.5) * (D - 1.5);
        }
      }
      bgeo.attributes.position.needsUpdate = true;
      if (causticMesh && causticMesh.material.map) {
        causticMesh.material.map.offset.x = (t * 0.02) % 1;
        causticMesh.material.map.offset.y = (t * 0.013) % 1;
      }
      for (let i = 0; i < weeds.length; i++) {
        weeds[i].rotation.z = Math.sin(t * 1.2 + i * 0.7) * 0.14;
      }
      // 수면 일렁임
      surface.position.y = 1.0 + H - 0.1 + Math.sin(t * 1.3) * 0.02;
      if (inner.userData.update) inner.userData.update(t);
    },
  };
}

/* ────────────────────────────── 선사시대 수조 (초대형 전시관) ────────────────────────────── */
export function buildPrehistoricTank() {
  const group = new THREE.Group();
  const W = PREHISTORIC_TANK.width;      // 44
  const H = PREHISTORIC_TANK.height;     // 18
  const D = PREHISTORIC_TANK.depth;      // 30
  const stoneMat = withMap(stoneTexture({ base: '#6f7a78' }), 0xffffff, { roughness: 0.95 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 6, 3.4, D + 6), stoneMat);
  base.position.y = 1.7;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);
  // 계단
  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(14 - i * 0.6, 0.42, 1.5), stoneMat);
    step.position.set(0, 0.21 + i * 0.42, D / 2 + 6.4 - i * 1.5);
    group.add(step);
  }
  const floorY = 3.4;

  // 물
  const water = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshStandardMaterial({
    color: 0x7fd8e8, transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0.0,
    side: THREE.FrontSide, depthWrite: false,
  }));
  water.position.y = floorY + H / 2;
  group.add(water);

  // 유리 앞면 (거대한 파노라마 창)
  const glass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, H - 0.6, 0.16), new THREE.MeshStandardMaterial({
    color: 0xdffaff, transparent: true, opacity: 0.04, roughness: 0.04, metalness: 0.1,
    side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.9,
  }));
  glass.position.set(0, floorY + H / 2, D / 2);
  group.add(glass);

  // 철골 프레임
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2f3d44, roughness: 0.45, metalness: 0.6, map: metalTexture('#6b7a84') });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, H + 1.8, 0.9), frameMat);
      post.position.set(sx * W / 2, floorY + (H + 1.8) / 2 - 0.9, sz * D / 2);
      post.castShadow = true;
      group.add(post);
    }
  }
  for (let i = 1; i < 5; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, H, 0.5), frameMat);
    post.position.set(-W / 2 + (W / 5) * i, floorY + H / 2, D / 2);
    group.add(post);
  }
  for (const y of [0, H / 2, H]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.45, 0.5), frameMat);
    beam.position.set(0, floorY + y, D / 2);
    group.add(beam);
    const beamB = beam.clone();
    beamB.position.z = -D / 2;
    group.add(beamB);
  }

  // 수조 안쪽 배경 — 심해 빛
  const backCv = makeCanvas(1024, 512);
  if (backCv) {
    const ctx = backCv.getContext('2d');
    const g0 = ctx.createLinearGradient(0, 0, 0, 512);
    g0.addColorStop(0, '#1f7f96');
    g0.addColorStop(0.4, '#12556f');
    g0.addColorStop(1, '#07293c');
    ctx.fillStyle = g0;
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = `rgba(190,245,255,${0.03 + Math.random() * 0.06})`;
      ctx.lineWidth = 8 + Math.random() * 26;
      const x0 = Math.random() * 1024;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.quadraticCurveTo(x0 + 60, 256, x0 + 20, 512);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(backCv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.FrontSide }));
    back.position.set(0, floorY + H / 2, -D / 2 + 0.2);
    group.add(back);
  }
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f4356, roughness: 0.95, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
    w.rotation.y = Math.PI / 2;
    w.position.set(side * W / 2, floorY + H / 2, 0);
    group.add(w);
  }
  const bottom = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x2a6070, roughness: 1, side: THREE.DoubleSide }));
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = floorY + 0.05;
  group.add(bottom);
  // 모래 바닥
  const sand = new THREE.Mesh(new THREE.BoxGeometry(W - 0.6, 1.2, D - 0.6),
    withMap(stoneTexture({ base: '#c9b48a' }), 0xffffff, { roughness: 1 }));
  sand.position.y = floorY + 0.3;
  group.add(sand);
  // 거대한 바위·해초
  const rockMat = withMap(stoneTexture({ base: '#5f5a4a' }), 0xffffff);
  for (let i = 0; i < 9; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2 + (i % 3) * 1.4, 0), rockMat);
    rock.position.set(-W / 2 + 4 + i * 5, floorY + 1.6, -D / 2 + 4 + (i % 3) * 6);
    rock.rotation.set(i * 0.4, i * 0.9, 0.1);
    group.add(rock);
  }
  const weedMat = new THREE.MeshStandardMaterial({ color: 0x2f8f6a, roughness: 0.85, side: THREE.DoubleSide });
  const weeds = [];
  for (let i = 0; i < 16; i++) {
    const weed = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 8 + (i % 4) * 3), weedMat);
    weed.position.set(-W / 2 + 3 + i * 2.6, floorY + 4 + (i % 3), -D / 2 + 3 + (i % 5) * 3.4);
    weed.rotation.y = i * 0.8;
    weed.userData.noMerge = true;
    group.add(weed);
    weeds.push(weed);
  }
  // 기포
  const bubbleCount = 160;
  const bpos = new Float32Array(bubbleCount * 3);
  const bspd = new Float32Array(bubbleCount);
  for (let i = 0; i < bubbleCount; i++) {
    bpos[i * 3] = (Math.random() - 0.5) * (W - 4);
    bpos[i * 3 + 1] = floorY + 1 + Math.random() * H;
    bpos[i * 3 + 2] = (Math.random() - 0.5) * (D - 4);
    bspd[i] = 0.4 + Math.random() * 0.9;
  }
  const bgeo = new THREE.BufferGeometry();
  bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  const bubbleTex = glowTexture();
  const bubbles = new THREE.Points(bgeo, new THREE.PointsMaterial({
    color: 0xdfffff, size: 0.34, transparent: true, opacity: 0.6, map: bubbleTex,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  group.add(bubbles);
  // 물빛
  const caustic = causticTexture();
  let causticMesh = null;
  if (caustic) {
    causticMesh = new THREE.Mesh(new THREE.PlaneGeometry(W - 2, D - 2), new THREE.MeshBasicMaterial({
      map: caustic, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    causticMesh.rotation.x = -Math.PI / 2;
    causticMesh.position.y = floorY + 1.3;
    group.add(causticMesh);
  }
  // 수면
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, D - 0.4), new THREE.MeshStandardMaterial({
    color: 0xbff4ff, transparent: true, opacity: 0.26, roughness: 0.06, metalness: 0.2,
    emissive: 0x2f8f9f, emissiveIntensity: 0.3, side: THREE.DoubleSide, depthWrite: false,
  }));
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = floorY + H - 0.3;
  group.add(surface);

  // 지붕 + 조명
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 3, 1.0, D + 3), new THREE.MeshStandardMaterial({ color: 0x24323a, roughness: 0.6, metalness: 0.4 }));
  roof.position.y = floorY + H + 0.9;
  roof.castShadow = true;
  group.add(roof);
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff6ff, emissiveIntensity: 2.6, roughness: 0.2 });
  for (let i = 0; i < 5; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(W - 4, 0.16, 1.2), stripMat);
    strip.position.set(0, floorY + H - 0.25, -D / 2 + 3 + i * 6);
    group.add(strip);
  }

  // 큰 양면 간판 (지붕 위)
  const signTex = makeSignTexture('선사시대 수조', '부활시킨 거대 동물의 전시관', { bg: '#0d2a33', fg: '#e8fff8', border: '#3f8f7f', accent: '#5fe0c0' });
  if (signTex) {
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.4), new THREE.MeshStandardMaterial({
        map: signTex, roughness: 0.7, side: THREE.DoubleSide,
        emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.45,
      }));
      board.position.set(0, floorY + H + 2.9, side * 0.35);
      board.rotation.y = side > 0 ? 0 : Math.PI;
      group.add(board);
    }
    const boardBack = new THREE.Mesh(new THREE.BoxGeometry(27, 7.2, 0.5), new THREE.MeshStandardMaterial({ color: 0x16323a, roughness: 0.7 }));
    boardBack.position.set(0, floorY + H + 2.9, 0);
    group.add(boardBack);
    const glow = glowTexture();
    if (glow) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x5fe0c0, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
      spr.scale.set(34, 12, 1);
      spr.position.set(0, floorY + H + 2.9, 0.8);
      group.add(spr);
    }
  }
  // 간판 기둥
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2f3d44, roughness: 0.5, metalness: 0.5 });
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 3.4, 8), postMat);
    p.position.set(side * 10, floorY + H + 1.6, 0);
    group.add(p);
  }

  // 조명
  const lightA = new THREE.PointLight(0xd6f7ff, 240, 90, 2);
  lightA.position.set(0, floorY + H * 0.8, D * 0.18);
  group.add(lightA);
  const lightB = new THREE.PointLight(0xfff6e2, 130, 70, 2);
  lightB.position.set(-W * 0.25, floorY + H * 0.9, 0);
  group.add(lightB);

  // 수조 안 물고기 그룹 (플레이어가 넣은 동물만)
  const inner = new THREE.Group();
  inner.userData.noMerge = true;
  inner.position.set(0, floorY + 1.2, 0);
  group.add(inner);
  mergeStatic(group);   // 전시관 건물(틀·지붕·기둥 등)을 재질별로 병합 — 동물(inner)·수면·해초는 제외

  return {
    group, inner, size: { W, H, D, floorY },
    update(dt, t) {
      const arr = bgeo.attributes.position.array;
      for (let i = 0; i < bubbleCount; i++) {
        arr[i * 3 + 1] += dt * bspd[i];
        arr[i * 3] += Math.sin(t * 1.4 + i) * dt * 0.16;
        if (arr[i * 3 + 1] > floorY + H - 0.4) {
          arr[i * 3 + 1] = floorY + 0.6;
          arr[i * 3] = (Math.random() - 0.5) * (W - 4);
          arr[i * 3 + 2] = (Math.random() - 0.5) * (D - 4);
        }
      }
      bgeo.attributes.position.needsUpdate = true;
      if (causticMesh && causticMesh.material.map) {
        causticMesh.material.map.offset.x = (t * 0.015) % 1;
        causticMesh.material.map.offset.y = (t * 0.01) % 1;
      }
      for (let i = 0; i < weeds.length; i++) weeds[i].rotation.z = Math.sin(t * 0.9 + i * 0.6) * 0.12;
      surface.position.y = floorY + H - 0.3 + Math.sin(t * 1.1) * 0.05;
      if (inner.userData.update) inner.userData.update(t);
    },
  };
}

/* ────────────────────────────── 자동차 ────────────────────────────── */
export function buildCar(id = 'pickup') {
  const g = new THREE.Group();
  const bodyColor = '#c1502e';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor, roughness: 0.42, metalness: 0.35, map: metalTexture('#d8a08c'),
    envMapIntensity: 0.8,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.85, metalness: 0.2 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.22, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd8f0, transparent: true, opacity: 0.45, roughness: 0.06, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.95, metalness: 0.0 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe6a8, emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff6a5a, emissive: 0xff3a2a, emissiveIntensity: 1.2, roughness: 0.3 });

  // 차체
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.62, 4.2), bodyMat);
  body.position.y = 0.78;
  body.castShadow = true;
  g.add(body);
  // 하부 프레임
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.28, 4.1), darkMat);
  frame.position.y = 0.46;
  g.add(frame);
  // 보닛
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.30, 1.5), bodyMat);
  hood.position.set(0, 1.16, 1.28);
  hood.rotation.x = -0.035;
  g.add(hood);
  // 펜더 (둥근 휀더)
  for (const side of [-1, 1]) {
    for (const z of [1.42, -1.32]) {
      const fender = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.14, 6, 12, Math.PI), bodyMat);
      fender.rotation.y = Math.PI / 2;
      fender.rotation.z = Math.PI;
      fender.position.set(side * 0.98, 0.62, z);
      fender.scale.set(0.7, 1, 1.15);
      g.add(fender);
    }
  }
  // 캐빈 (앞유리 경사)
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.78, 1.55), bodyMat);
  cabin.position.set(0, 1.55, 0.30);
  g.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.1, 1.62), bodyMat);
  roof.position.set(0, 1.96, 0.30);
  g.add(roof);
  // 앞유리 (경사)
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 0.08), glassMat);
  windshield.position.set(0, 1.62, 1.10);
  windshield.rotation.x = -0.42;
  g.add(windshield);
  // 옆유리
  for (const side of [-1, 1]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 1.2), glassMat);
    sideWin.position.set(side * 0.93, 1.64, 0.32);
    g.add(sideWin);
    // 창틀
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.10), bodyMat);
    pillar.position.set(side * 0.93, 1.6, -0.36);
    g.add(pillar);
    // 사이드미러
    const mirArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), darkMat);
    mirArm.position.set(side * 1.06, 1.72, 0.92);
    g.add(mirArm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.14), chromeMat);
    mirror.position.set(side * 1.16, 1.74, 0.92);
    g.add(mirror);
  }
  // 뒷유리
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.06), glassMat);
  rearWin.position.set(0, 1.66, -0.48);
  g.add(rearWin);
  // 짐칸 (나무 판자)
  const bedMap = woodTexture({ base: '#8a6a44', planks: 6 });
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.12, 1.72), withMap(bedMap, 0xffffff));
  bed.position.set(0, 1.10, -1.32);
  g.add(bed);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 1.72), bodyMat);
    rail.position.set(side * 0.94, 1.32, -1.32);
    g.add(rail);
  }
  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.44, 0.10), bodyMat);
  tailgate.position.set(0, 1.32, -2.20);
  g.add(tailgate);
  // 예비 타이어
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 14), tireMat);
  spare.rotation.z = Math.PI / 2;
  spare.position.set(0, 1.36, -1.5);
  g.add(spare);
  // 롤바
  const rollBar = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.05, 5, 12, Math.PI), chromeMat);
  rollBar.rotation.y = Math.PI / 2;
  rollBar.position.set(0, 1.22, -0.6);
  g.add(rollBar);

  // 범퍼
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.2, 0.22), chromeMat);
  bumper.position.set(0, 0.52, 2.16);
  g.add(bumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.18, 0.2), chromeMat);
  rearBumper.position.set(0, 0.52, -2.16);
  g.add(rearBumper);
  // 그릴
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.08), darkMat);
  grille.position.set(0, 0.94, 2.12);
  g.add(grille);
  for (let i = 0; i < 5; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.03, 0.03), chromeMat);
    slat.position.set(0, 0.82 + i * 0.065, 2.16);
    g.add(slat);
  }
  // 헤드라이트
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 14), chromeMat);
    ring.position.set(side * 0.68, 1.02, 2.14);
    g.add(ring);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.16, 14), lightMat);
    lens.position.set(side * 0.68, 1.02, 2.15);
    g.add(lens);
    // 테일라이트
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.06), tailMat);
    tail.position.set(side * 0.78, 0.96, -2.15);
    g.add(tail);
  }
  // 번호판
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), basicMat(0xf2f4e8));
  plate.position.set(0, 0.56, 2.29);
  g.add(plate);
  // 배기관
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.72, 0.42, -2.18);
  g.add(exhaust);
  const exhaustTip = new THREE.Object3D();
  exhaustTip.position.set(0.72, 0.42, -2.36);
  g.add(exhaustTip);

  // 바퀴 (타이어 + 휠 + 스포크)
  const wheels = [];
  const frontWheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.34, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const treadGeo = new THREE.TorusGeometry(0.44, 0.055, 4, 20);
  const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.36, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.37, 0.07, 0.42);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    wheel.add(tire);
    for (const off of [-0.17, 0.17]) {
      const tread = new THREE.Mesh(treadGeo, tireMat);
      tread.rotation.y = Math.PI / 2;
      tread.position.x = off;
      wheel.add(tread);
    }
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    wheel.add(rim);
    for (let k = 0; k < 4; k++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.x = (k / 4) * Math.PI;
      wheel.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8), darkMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);
    wheel.position.set(sx * 1.02, 0.44, sz * 1.42);
    wheel.rotation.y = 0;
    mergeStatic(wheel);
    g.add(wheel);
    wheels.push(wheel);
    if (sz > 0) frontWheels.push(wheel);
    // 흙받이
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.32), darkMat);
    flap.position.set(sx * 1.0, 0.30, sz * 1.42 - 0.34);
    g.add(flap);
  }

  g.userData.wheels = wheels;
  g.userData.frontWheels = frontWheels;
  g.userData.exhaust = exhaustTip;
  g.userData.brakeLights = tailMat;
  g.userData.kind = 'car';
  return g;
}

/* ────────────────────────────── 보트 ────────────────────────────── */
function hullGeometry(L, W, H) {
  // 뱃머리로 갈수록 뾰족해지고 뒤는 넓은 V자 선체
  const stations = 16;
  const pos = [], idx = [], uv = [];
  const ring = 8;
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;                 // 0 = 뒤, 1 = 앞
    const z = (t - 0.5) * L;
    const narrow = 1 - Math.pow(Math.max(0, (t - 0.42) / 0.58), 1.9);
    const hw = (W / 2) * Math.max(0.05, narrow * (0.84 + 0.16 * Math.sin(t * Math.PI)));
    const sheer = H * 0.42 + t * H * 0.42;  // 앞쪽이 살짝 들린다
    const keel = -H * 0.52;
    const gunwale = sheer + 0.05;
    const pts = [
      [0, keel, 0],
      [-hw * 0.55, keel + H * 0.34, 0],
      [-hw * 0.92, keel + H * 0.72, 0],
      [-hw, gunwale, 0],
      [0, gunwale + 0.03, 0],
      [hw, gunwale, 0],
      [hw * 0.92, keel + H * 0.72, 0],
      [hw * 0.55, keel + H * 0.34, 0],
    ];
    for (let k = 0; k < ring; k++) {
      pos.push(pts[k][0], pts[k][1], z);
      uv.push(k / ring, t);
    }
  }
  for (let i = 0; i < stations; i++) {
    for (let k = 0; k < ring; k++) {
      const a = i * ring + k, b = a + ring;
      const a2 = i * ring + ((k + 1) % ring), b2 = b + ((k + 1) % ring);
      idx.push(a, b, a2, a2, b, b2);
    }
  }
  const base = stations * ring;
  for (let k = 1; k < ring - 1; k++) idx.push(base, base + k, base + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildBoatModel(id = 'rowboat') {
  const g = new THREE.Group();
  const conf = {
    rowboat: { W: 2.7, L: 5.4, hull: '#b98a5c', deck: '#c9a06a', cabin: false, trim: '#7a5636' },
    fisher: { W: 3.5, L: 8.4, hull: '#2f6d86', deck: '#c9a06a', cabin: true, trim: '#eaf4f8' },
    yacht: { W: 4.4, L: 12.5, hull: '#f2f6f8', deck: '#d8c9a0', cabin: true, trim: '#2f4a5a' },
  }[id] || { W: 2.7, L: 5.4, hull: '#b98a5c', deck: '#c9a06a', cabin: false, trim: '#7a5636' };
  const { W, L } = conf;
  const hullMat = new THREE.MeshStandardMaterial({
    color: conf.hull, roughness: 0.4, metalness: 0.2, map: metalTexture(conf.hull), envMapIntensity: 0.8,
  });
  const deckMap = woodTexture({ base: conf.deck, planks: 7 });
  const deckMat = withMap(deckMap, 0xffffff, { roughness: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: conf.trim, roughness: 0.4, metalness: 0.4 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fa, roughness: 0.45, metalness: 0.1 });

  const hull = new THREE.Mesh(hullGeometry(L, W, 1.05), hullMat);
  hull.position.y = 0.62;
  g.add(hull);
  // 물에 닿는 부분의 흰 물보라 띠
  const stripe = new THREE.Mesh(hullGeometry(L * 0.98, W * 1.02, 1.05), new THREE.MeshStandardMaterial({
    color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0.2, metalness: 0.4, side: THREE.DoubleSide,
  }));
  stripe.position.y = 0.55;
  stripe.scale.y = 0.32;
  g.add(stripe);

  // 갑판
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.10, L * 0.86), deckMat);
  deck.position.set(0, 0.98, 0);
  g.add(deck);
  // 갑판 가장자리
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, L * 0.88), trimMat);
    rail.position.set(side * W * 0.42, 1.05, 0);
    g.add(rail);
  }

  // 조타대
  const console1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.8, 0.55), trimMat);
  console1.position.set(-W * 0.26, 1.36, L * 0.22);
  g.add(console1);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 6, 16), new THREE.MeshStandardMaterial({ color: 0xe8eef4, metalness: 0.8, roughness: 0.25 }));
  wheel.position.set(-W * 0.26, 1.64, L * 0.22 + 0.30);
  wheel.rotation.x = 0.3;
  g.add(wheel);
  // 좌석
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.6), withMap(woodTexture({ base: '#8a5a3a', planks: 3 }), 0xffffff));
  seat.position.set(W * 0.22, 1.12, L * 0.18);
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.12), withMap(woodTexture({ base: '#8a5a3a', planks: 3 }), 0xffffff));
  back.position.set(W * 0.22, 1.38, L * 0.18 + 0.26);
  g.add(back);

  if (conf.cabin) {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.8, 1.55, L * 0.32), whiteMat);
    cabin.position.set(0, 1.75, -L * 0.18);
    g.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.7, 0.7, L * 0.3), new THREE.MeshStandardMaterial({
      color: 0x8fd0e8, transparent: true, opacity: 0.45, roughness: 0.06, metalness: 0.3,
    }));
    glass.position.set(0, 1.95, -L * 0.18);
    g.add(glass);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.14, L * 0.35), trimMat);
    roof.position.set(0, 2.55, -L * 0.18);
    g.add(roof);
    // 난간
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, L * 0.34, 5), trimMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * (W / 2 - 0.2), 2.35, -L * 0.18);
      g.add(rail);
      for (let i = 0; i < 3; i++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 5), trimMat);
        post.position.set(side * (W / 2 - 0.2), 2.12, -L * 0.18 + (i - 1) * L * 0.11);
        g.add(post);
      }
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 5), trimMat);
    antenna.position.set(0.5, 3.3, -L * 0.18);
    g.add(antenna);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.12), whiteMat);
    radar.position.set(0.5, 4.0, -L * 0.18);
    g.add(radar);
    // 깃발
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0xe05a4a, side: THREE.DoubleSide }));
    flag.position.set(-0.5, 3.5, -L * 0.18);
    flag.userData.noMerge = true;
    g.add(flag);
    g.userData.flag = flag;
  }
  if (id === 'rowboat') {
    for (const z of [-1.3, 0.4]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.1, 0.42), deckMat);
      bench.position.set(0, 1.02, z);
      g.add(bench);
    }
    for (const side of [-1, 1]) {
      const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.6, 6), withMap(woodTexture({ base: '#a07848', planks: 2 }), 0xffffff));
      oar.rotation.z = Math.PI / 2;
      oar.rotation.y = side * 0.35;
      oar.position.set(side * 0.75, 1.06, 0.55);
      g.add(oar);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.18), withMap(woodTexture({ base: '#a07848', planks: 2 }), 0xffffff));
      blade.position.set(side * 1.9, 1.02, 0.4);
      g.add(blade);
    }
  } else {
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.55), new THREE.MeshStandardMaterial({ color: 0x2e343a, roughness: 0.5, metalness: 0.4 }));
    motor.position.set(0, 1.2, -L / 2 - 0.05);
    g.add(motor);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), trimMat);
    shaft.position.set(0, 0.7, -L / 2 - 0.1);
    g.add(shaft);
  }
  // 낚싯대 거치대
  for (const side of [-1, 1]) {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.5, 6), trimMat);
    holder.rotation.x = 0.3;
    holder.position.set(side * W * 0.38, 1.2, L * 0.05);
    g.add(holder);
  }
  // 구명튜브
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.10, 8, 16), new THREE.MeshStandardMaterial({ color: 0xff6b5a, roughness: 0.7 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-W * 0.34, 1.02, -L * 0.32);
  g.add(ring);
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.101, 4, 6, 0.25), whiteMat);
    band.rotation.x = Math.PI / 2;
    band.rotation.z = (i / 4) * TAU;
    band.position.copy(ring.position);
    g.add(band);
  }
  // 닻줄
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 5, 12), std('#d8c9a0'));
  rope.position.set(W / 2 - 0.4, 0.98, L / 2 - 0.9);
  rope.rotation.x = Math.PI / 2;
  g.add(rope);

  // 항적·물보라 기준점
  const wake = new THREE.Object3D();
  wake.position.set(0, 0.1, -L / 2 - 0.2);
  g.add(wake);
  const bow = new THREE.Object3D();
  bow.position.set(0, 0.3, L / 2 + 0.2);
  g.add(bow);
  const lantern = new THREE.Object3D();
  lantern.position.set(0, 3.0, -L * 0.18);
  g.add(lantern);

  mergeStatic(g);
  g.userData.kind = 'boat';
  g.userData.id = id;
  g.userData.wake = wake;
  g.userData.bow = bow;
  return g;
}

/* ────────────────────────────── 부두 ────────────────────────────── */
export function buildDock(len = 24, width = 4, id = '') {
  const g = new THREE.Group();
  const plankMap = woodTexture({ base: '#8a6a44', planks: 5 });
  const wood = withMap(plankMap, 0xffffff, { roughness: 0.92 });
  const woodDark = withMap(woodTexture({ base: '#6b4f31', planks: 4 }), 0xffffff, { roughness: 0.95 });
  const count = Math.max(4, Math.round(len / 2.2));
  for (let i = 0; i < count; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 1.9), i % 3 === 2 ? woodDark : wood);
    plank.position.set(0, 0.2, -0.6 - i * 2.0);
    plank.receiveShadow = true;
    g.add(plank);
  }
  const foamTex = foamTexture();
  const foamSpots = [];
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, len), woodDark);
    beam.position.set(side * (width / 2 - 0.14), 0.06, -len / 2);
    g.add(beam);
    for (let i = 0; i < count; i += 2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 7), woodDark);
      post.position.set(side * (width / 2 - 0.16), -1.0, -0.6 - i * 2.0);
      g.add(post);
      foamSpots.push({ x: side * (width / 2 - 0.16), z: -0.6 - i * 2.0, s: 1.0 + (i % 3) * 0.25 });
      // 밧줄 감기
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 4, 8), std('#c9b884'));
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(side * (width / 2 - 0.16), 0.55, -0.6 - i * 2.0);
      g.add(wrap);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len - 1), wood);
    rail.position.set(side * (width / 2 - 0.06), 0.98, -len / 2);
    g.add(rail);
    for (let i = 1; i < count; i += 2) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6), wood);
      rp.position.set(side * (width / 2 - 0.06), 0.6, -0.6 - i * 2.0);
      g.add(rp);
    }
  }
  // 포말 링 (인스턴스)
  if (foamTex && foamSpots.length) {
    const ringGeo = new THREE.PlaneGeometry(1.5, 1.5);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      map: foamTex, transparent: true, opacity: 0.42, depthWrite: false,
      blending: THREE.AdditiveBlending, color: 0xeafcff,
    });
    const mesh = new THREE.InstancedMesh(ringGeo, ringMat, foamSpots.length);
    const d = new THREE.Object3D();
    foamSpots.forEach((s, i) => {
      d.position.set(s.x, 0.06, s.z);
      d.scale.setScalar(s.s);
      d.rotation.set(0, i * 1.7, 0);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    g.add(mesh);
  }

  // 끝 등불
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.8, 6), woodDark);
  pole.position.set(width / 2 - 0.3, 1.5, -len + 1);
  g.add(pole);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xffe0a0, emissive: 0xffb347, emissiveIntensity: 2.2, roughness: 0.4,
  }));
  lamp.position.set(width / 2 - 0.3, 2.9, -len + 1);
  g.add(lamp);
  const light = new THREE.PointLight(0xffbf70, 8, 12, 2);
  light.position.copy(lamp.position);
  g.add(light);
  // 낚시 의자·양동이·미끼통
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.42, 10), withMap(woodTexture({ base: '#b0563f', planks: 3 }), 0xffffff));
  stool.position.set(-width / 2 + 0.8, 0.45, -len * 0.55);
  g.add(stool);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.34, 10), std('#9fb7c4', { metalness: 0.3, roughness: 0.5 }));
  bucket.position.set(-width / 2 + 1.3, 0.42, -len * 0.55 + 0.8);
  g.add(bucket);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.34), withMap(woodTexture({ base: '#3f6d8c', planks: 2 }), 0xffffff));
  box.position.set(-width / 2 + 1.9, 0.36, -len * 0.55 + 0.3);
  g.add(box);
  // 세워 둔 낚싯대
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 2.6, 5), std('#3f5a6b'));
  rod.position.set(width / 2 - 0.42, 1.5, -len * 0.35);
  rod.rotation.z = 0.12;
  g.add(rod);
  // 표지판
  if (id) {
    const names = { lake: '잔잔한 호수', river: '흐르는 강', swamp: '안개 늪', coral: '산호초 바다', harbor: '보트 선착장' };
    const sign = signPlane(names[id] || '부두', id === 'harbor' ? '배를 타고 바다로' : '낚시터', 2.8, 0.95, { bg: '#f2e6c8', accent: '#2f6f8a' });
    sign.position.set(-width / 2 - 0.25, 1.95, 1.1);
    sign.rotation.y = 0.42;
    g.add(sign);
  }
  mergeStatic(g);
  return g;
}

/* ────────────────────────────── 표지판·가로등 ────────────────────────────── */
export function buildSignpost(text, sub, icon = '') {
  const g = new THREE.Group();
  const wood = withMap(woodTexture({ base: '#7a5a38', planks: 2 }), 0xffffff, { roughness: 0.95 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3.2, 7), wood);
  post.position.y = 1.6;
  g.add(post);
  // 화살표 판
  const shape = new THREE.Shape();
  const w = 3.6, h = 1.45;
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2 - 0.5, -h / 2);
  shape.lineTo(w / 2, 0);
  shape.lineTo(w / 2 - 0.5, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const boardTex = labelTexture(text, sub, { bg: 'rgba(246,236,208,0.98)', fg: '#2a2418', accent: '#5a6b3f', icon, w: 640, h: 240 });
  const board = new THREE.Mesh(new THREE.ShapeGeometry(shape, 4),
    boardTex ? new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: boardTex, emissiveIntensity: 0.2 })
      : std('#f2e6c8'));
  board.position.y = 2.85;
  g.add(board);
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.55, 1.4, 0.08), wood);
  back.position.set(0, 2.85, -0.05);
  g.add(back);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.4, 4), wood);
  cap.position.y = 3.6;
  cap.rotation.y = Math.PI / 4;
  g.add(cap);
  mergeStatic(g);
  return g;
}

export function buildLamp() {  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 4.2, 7), new THREE.MeshStandardMaterial({ color: 0x36444c, roughness: 0.5, metalness: 0.4 }));
  pole.position.y = 2.1;
  g.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.3, 8), std('#5a6468'));
  base.position.y = 0.15;
  g.add(base);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0x36444c, metalness: 0.4, roughness: 0.5 }));
  arm.position.set(0.42, 4.15, 0);
  g.add(arm);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.19, 0.55, 6), new THREE.MeshStandardMaterial({
    color: 0xffe0a0, emissive: 0xffc060, emissiveIntensity: 1.9, roughness: 0.35,
  }));
  lantern.position.set(0.85, 3.9, 0);
  g.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.24, 6), std('#36444c'));
  cap.position.set(0.85, 4.24, 0);
  g.add(cap);
  const glow = glowTexture();
  if (glow) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xffcf8a, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    spr.scale.set(2.4, 2.4, 1);
    spr.position.set(0.85, 3.9, 0);
    g.add(spr);
  }
  const light = new THREE.PointLight(0xffc070, 10, 16, 2);
  light.position.set(0.85, 3.8, 0);
  g.add(light);
  mergeStatic(g);
  return g;
}

/* ────────────────────────────── 마을 소품·광장 ────────────────────────────── */
export function buildVillageProps(groundY = 0, { isMobile = false } = {}) {
  const g = new THREE.Group();
  g.position.y = groundY;

  // 광장 돌바닥
  const plazaTex = stoneTexture({ base: '#a8a294' });
  if (plazaTex) plazaTex.repeat.set(26, 26);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(27, 48), withMap(plazaTex, 0xffffff, { roughness: 0.95 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(42, 0.04, 34);
  plaza.receiveShadow = true;
  g.add(plaza);
  const plazaRim = new THREE.Mesh(new THREE.RingGeometry(26.6, 27.6, 48), withMap(stoneTexture({ base: '#7f7a6c' }), 0xffffff, { roughness: 0.95 }));
  plazaRim.rotation.x = -Math.PI / 2;
  plazaRim.position.set(42, 0.05, 34);
  g.add(plazaRim);

  // 샵으로 이어지는 돌길
  const pathTex = stoneTexture({ base: '#9a9486' });
  if (pathTex) pathTex.repeat.set(2, 6);
  const pathMat = withMap(pathTex, 0xffffff, { roughness: 0.95 });
  const paths = [
    [42, 34, 12, 22, 0.5], [42, 34, 66, 26, 0.9], [42, 34, 24, 76, 2.2],
    [42, 34, -16, 50, 1.9], [42, 34, 112, 58, 0.35], [42, 34, 166, 330, 0.15],
  ];
  for (const [x1, z1, x2, z2, rot] of paths) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(4.2, len), pathMat);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = -Math.atan2(dx, dz);
    p.position.set((x1 + x2) / 2, 0.045, (z1 + z2) / 2);
    g.add(p);
  }

  // 광장 분수
  const fx = 44, fz = 28;
  const stone = withMap(stoneTexture({ base: '#b0aa9c' }), 0xffffff, { roughness: 0.9 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.6, 0.8, 20), stone);
  basin.position.set(fx, 0.4, fz);
  basin.castShadow = true;
  g.add(basin);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.95, 0.12, 20), new THREE.MeshStandardMaterial({
    color: 0x3fb8c8, transparent: true, opacity: 0.72, roughness: 0.06, metalness: 0.15,
    emissive: 0x0a3a44, emissiveIntensity: 0.2,
  }));
  water.position.set(fx, 0.74, fz);
  g.add(water);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, 2.0, 12), stone);
  pillar.position.set(fx, 1.7, fz);
  g.add(pillar);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.6, 0.32, 16), stone);
  bowl.position.set(fx, 2.8, fz);
  g.add(bowl);
  const bowlWater = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.06, 16), new THREE.MeshStandardMaterial({
    color: 0x5fd8e0, transparent: true, opacity: 0.75, roughness: 0.05,
  }));
  bowlWater.position.set(fx, 2.97, fz);
  g.add(bowlWater);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshStandardMaterial({
    color: 0x9ff0f8, emissive: 0x3f9fb0, emissiveIntensity: 0.8, roughness: 0.15, metalness: 0.3,
  }));
  top.position.set(fx, 3.25, fz);
  g.add(top);
  // 물줄기 (Points)
  const jetCount = isMobile ? 40 : 70;
  const jpos = new Float32Array(jetCount * 3);
  const jv = [];
  for (let i = 0; i < jetCount; i++) {
    jpos[i * 3] = fx + (Math.random() - 0.5) * 0.3;
    jpos[i * 3 + 1] = 3.2 + Math.random() * 0.4;
    jpos[i * 3 + 2] = fz + (Math.random() - 0.5) * 0.3;
    jv.push({ vy: 1.4 + Math.random() * 1.2, vx: (Math.random() - 0.5) * 0.9, vz: (Math.random() - 0.5) * 0.9 });
  }
  const jgeo = new THREE.BufferGeometry();
  jgeo.setAttribute('position', new THREE.BufferAttribute(jpos, 3));
  const jtex = glowTexture();
  const jets = new THREE.Points(jgeo, new THREE.PointsMaterial({
    color: 0xdffcff, size: 0.10, transparent: true, opacity: 0.8, map: jtex,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  g.add(jets);

  // 상자·통
  const crateMat = withMap(woodTexture({ base: '#8a6a44', planks: 3 }), 0xffffff, { roughness: 1 });
  const cratePos = [[22, 18], [24, 20], [60, 44], [8, 78], [90, 40], [70, 60], [30, 74], [52, 50]];
  for (const [x, z] of cratePos) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 0.9), crateMat);
    b.position.set(x, 0.45, z);
    b.rotation.y = x * 0.3;
    b.castShadow = true;
    g.add(b);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8), crateMat);
    b2.position.set(x + 0.7, 0.35, z + 0.5);
    b2.rotation.y = z * 0.2;
    g.add(b2);
  }
  // 통
  for (const [x, z] of [[28, 22], [58, 30], [14, 58], [76, 52]]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.95, 12), withMap(woodTexture({ base: '#7a5636', planks: 6, vertical: true }), 0xffffff));
    barrel.position.set(x, 0.48, z);
    g.add(barrel);
    for (const y of [0.2, 0.76]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 4, 12), std('#4a4f55', { metalness: 0.6, roughness: 0.4 }));
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(x, y, z);
      g.add(hoop);
    }
  }
  // 벤치
  for (const [x, z, r] of [[34, 44, 0.3], [54, 36, -0.6], [26, 52, 1.1], [60, 18, 2.0]]) {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.62), crateMat);
    seat.position.y = 0.5;
    bench.add(seat);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.55), std('#4f4133'));
      leg.position.set(side * 0.85, 0.25, 0);
      bench.add(leg);
    }
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.1), crateMat);
    backrest.position.set(0, 0.85, -0.28);
    bench.add(backrest);
    bench.position.set(x, 0, z);
    bench.rotation.y = r;
    g.add(bench);
  }
  // 화단·화분
  const flowerColors = [0xff6b8a, 0xffd34d, 0xff9f4a, 0xc78aff];
  for (let i = 0; i < 14; i++) {
    const x = 42 + Math.cos(i * 0.9) * 15, z = 34 + Math.sin(i * 0.9) * 11;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.42, 8), std('#b06a4a'));
    pot.position.set(x, 0.21, z);
    g.add(pot);
    for (let j = 0; j < 4; j++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), basicMat(flowerColors[(i + j) % 4]));
      fl.position.set(x + Math.cos(j * 1.9) * 0.17, 0.58 + (j % 2) * 0.08, z + Math.sin(j * 1.9) * 0.17);
      g.add(fl);
    }
  }

  // 마을 표지 (크게)
  const welcome = signPlane('낚시의 섬', '환영합니다, 낚시꾼님', 7.0, 2.3, { bg: '#efe3c4', accent: '#2f8f7a' });
  welcome.position.set(30, 3.6, 98);
  welcome.rotation.y = Math.PI;
  g.add(welcome);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.6, 7), withMap(woodTexture({ base: '#7a5a38', planks: 2 }), 0xffffff));
    p.position.set(30 + side * 3.2, 1.8, 98);
    g.add(p);
  }

  // 시장 가판대
  const stall = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 1.2), crateMat);
  counter.position.y = 0.75;
  stall.add(counter);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.3, 6), std('#d8d2c0'));
    leg.position.set(side * 1.5, 1.55, 0.5);
    stall.add(leg);
  }
  const awningTex = stripeTexture('#f6f0e2', '#e05a4a', 7);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.08, 2.0),
    awningTex ? new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.9, side: THREE.DoubleSide }) : std('#e05a4a'));
  awning.position.set(0, 2.55, 0.3);
  awning.rotation.x = -0.18;
  stall.add(awning);
  stall.position.set(22, 0, 30);
  stall.rotation.y = 0.5;
  g.add(stall);

  // 가로등 사이 전구 줄
  const bulbPos = [];
  const lineMat = new THREE.LineBasicMaterial({ color: 0x2a2f33, transparent: true, opacity: 0.6 });
  const pairs = [
    [[20, 30], [52, 20]], [[52, 20], [86, 52]], [[20, 30], [10, 72]], [[10, 72], [-10, 44]],
  ];
  for (const [[x1, z1], [x2, z2]] of pairs) {
    const pts = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const sag = Math.sin(t * Math.PI) * 1.6;
      pts.push(new THREE.Vector3(x1 + (x2 - x1) * t, 3.9 - sag, z1 + (z2 - z1) * t));
      if (i > 0 && i < n && i % 2 === 0) bulbPos.push([x1 + (x2 - x1) * t, 3.9 - sag - 0.1, z1 + (z2 - z1) * t]);
    }
    const lg = new THREE.BufferGeometry().setFromPoints(pts);
    g.add(new THREE.Line(lg, lineMat));
  }
  const bulbGeo = new THREE.SphereGeometry(0.075, 6, 5);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffcf7a, emissiveIntensity: 2.2, roughness: 0.3 });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, Math.max(1, bulbPos.length));
  const bd = new THREE.Object3D();
  bulbPos.forEach((p, i) => { bd.position.set(p[0], p[1], p[2]); bd.updateMatrix(); bulbs.setMatrixAt(i, bd.matrix); });
  bulbs.instanceMatrix.needsUpdate = true;
  bulbs.frustumCulled = false;
  g.add(bulbs);

  // 물뿌리개·낚싯대 소품
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.3, 8), std('#2f8f7a', { metalness: 0.3, roughness: 0.5 }));
  can.position.set(64, 0.15, 34);
  g.add(can);

  mergeStatic(g);

  g.userData.update = (t) => {
    // 분수 물줄기
    const arr = jgeo.attributes.position.array;
    for (let i = 0; i < jetCount; i++) {
      const v = jv[i];
      arr[i * 3] += v.vx * 0.016;
      arr[i * 3 + 1] += v.vy * 0.016 - 1.2 * 0.016;
      arr[i * 3 + 2] += v.vz * 0.016;
      v.vy -= 4.4 * 0.016;
      if (arr[i * 3 + 1] < 0.75) {
        arr[i * 3] = fx + (Math.random() - 0.5) * 0.3;
        arr[i * 3 + 1] = 3.2 + Math.random() * 0.3;
        arr[i * 3 + 2] = fz + (Math.random() - 0.5) * 0.3;
        v.vy = 1.4 + Math.random() * 1.2;
        v.vx = (Math.random() - 0.5) * 0.9;
        v.vz = (Math.random() - 0.5) * 0.9;
      }
    }
    jgeo.attributes.position.needsUpdate = true;
    water.position.y = 0.74 + Math.sin(t * 1.6) * 0.008;
    bowlWater.position.y = 2.97 + Math.sin(t * 2.1) * 0.006;
  };
  return g;
}

// props 내부에서 지형 높이 없이도 쓸 수 있게 (마을은 평평한 pad 위)
function height0() { return 0; }

/* ────────────────────────────── 2세계 포탈 ────────────────────────────── */
// 빛나는 차원문 + 양면 간판 + 룬 조각이 떠 있는 돌문.
// mode: 'island' (1세계 → 2세계) | 'realm2' (2세계 → 1세계)
export function buildPortalGate({ mode = 'island', active = false, frontText = null, backText = null } = {}) {
  const g = new THREE.Group();
  const isReturn = mode === 'realm2';
  const stone = std(isReturn ? '#3a3a52' : '#4a4a46', { roughness: 0.82, metalness: 0.12, flatShading: true });
  const trim = new THREE.MeshStandardMaterial({
    color: isReturn ? 0x5a7ad8 : 0x8a6ad8,
    roughness: 0.28, metalness: 0.7,
    emissive: new THREE.Color(isReturn ? 0x2a5ad8 : 0x6a2ad8),
    emissiveIntensity: 0.8,
  });

  // 발판
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 0.5, 18), stone);
  base.position.y = 0.22;
  base.receiveShadow = true;
  g.add(base);
  const stepRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.12, 6, 28), trim);
  stepRing.rotation.x = Math.PI / 2;
  stepRing.position.y = 0.5;
  g.add(stepRing);

  // 기둥 2개 + 상인방
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.4, 1.5), stone);
    pillar.position.set(s * 3.5, 3.9, 0);
    pillar.rotation.z = s * 0.02;
    pillar.castShadow = true;
    g.add(pillar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 2.0), stone);
    cap.position.set(s * 3.5, 7.5, 0);
    g.add(cap);
    // 기둥 룬
    for (let i = 0; i < 4; i++) {
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.06), trim);
      rune.position.set(s * 2.98, 2.2 + i * 1.35, 0.02);
      g.add(rune);
      const rune2 = rune.clone();
      rune2.position.z = -0.02;
      g.add(rune2);
    }
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.1, 1.6), stone);
  lintel.position.y = 7.95;
  lintel.castShadow = true;
  g.add(lintel);
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 1.7), trim);
  keystone.position.y = 8.1;
  g.add(keystone);

  // 차원문 판 (양면)
  const portalMat = new THREE.MeshBasicMaterial({
    color: isReturn ? 0x7fd8ff : 0xb388ff,
    transparent: true,
    opacity: active ? 0.5 : 0.16,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 6.9, 1, 1), portalMat);
  veil.position.set(0, 4.3, 0);
  g.add(veil);
  const veilTex = glowTexture ? glowTexture(isReturn ? '#9fe8ff' : '#c8a4ff') : null;
  if (veilTex) {
    const swirlMat = new THREE.MeshBasicMaterial({
      map: veilTex, color: 0xffffff, transparent: true, opacity: active ? 0.42 : 0.1,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const swirl = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 6.2), swirlMat);
    swirl.position.set(0, 4.3, 0.02);
    g.add(swirl);
    g.userData.swirl = swirl;
  }
  // 빛 고리
  const ringMat = new THREE.MeshBasicMaterial({
    color: isReturn ? 0x7fd8ff : 0xc8a4ff, transparent: true, opacity: active ? 0.9 : 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.16, 8, 40), ringMat);
  ring.position.set(0, 4.3, 0.05);
  g.add(ring);

  // 떠 있는 룬 조각
  const shardMat = new THREE.MeshStandardMaterial({
    color: isReturn ? 0x9fd8ff : 0xd8b8ff, roughness: 0.2, metalness: 0.6,
    emissive: new THREE.Color(isReturn ? 0x3a9ad8 : 0x8a4ad8), emissiveIntensity: 1.2,
  });
  const shards = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.12), shardMat);
    sh.position.set(Math.cos(a) * 4.1, 4.3 + Math.sin(i * 1.7) * 1.4, Math.sin(a) * 4.1);
    sh.rotation.set(i * 0.4, a, i * 0.3);
    g.add(sh);
    shards.push(sh);
  }

  // 양면 간판 (앞: 이 세계 안내 / 뒤: 반대편 안내)
  const frontT = frontText || (isReturn
    ? { text: '1세계 귀환', sub: '걸어 들어가면 섬 마을로 돌아갑니다', icon: '🏝️' }
    : { text: '2세계 포탈', sub: '차원 부품 3개를 모으면 열린다', icon: '🌀' });
  const backT = backText || (isReturn
    ? { text: '2세계', sub: '용암 · 핏물호수 · 전설의강', icon: '🌋' }
    : { text: '1세계', sub: '섬 마을 · 낚시의 섬', icon: '🏘️' });
  const makeSign = (t, z, ry) => {
    const tex = labelTexture ? labelTexture(t.text, t.sub, {
      bg: 'rgba(12,14,28,0.94)', fg: '#eef8ff', accent: isReturn ? '#7fd8ff' : '#c8a4ff', icon: t.icon, w: 640, h: 220,
    }) : null;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.5),
      tex ? new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.6, metalness: 0.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55,
        side: THREE.DoubleSide,
      }) : std('#e8f4ff'),
    );
    m.position.set(0, 2.5, z);
    m.rotation.y = ry;
    return m;
  };
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.5, 8), stone);
  signPost.position.set(0, 8.8, 0);
  g.add(signPost);
  g.add(makeSign(frontT, 0.55, 0));
  g.add(makeSign(backT, -0.55, Math.PI));

  // 표지 불빛
  const lamp = new THREE.PointLight(isReturn ? 0x7fd8ff : 0xb388ff, active ? 2.4 : 0.5, 26, 2);
  lamp.position.set(0, 4.6, 0);
  g.add(lamp);

  g.userData.kind = 'portal';
  g.userData.mode = mode;
  g.userData.active = !!active;
  g.userData.setActive = (on) => {
    g.userData.active = !!on;
    portalMat.opacity = on ? 0.5 : 0.16;
    ringMat.opacity = on ? 0.9 : 0.3;
    lamp.intensity = on ? 2.4 : 0.5;
    shardMat.emissiveIntensity = on ? 1.2 : 0.35;
    trim.emissiveIntensity = on ? 0.85 : 0.3;
  };
  g.userData.setActive(active);
  g.userData.update = (t) => {
    const on = g.userData.active;
    if (g.userData.swirl) {
      g.userData.swirl.rotation.z = t * (on ? 0.55 : 0.12);
      g.userData.swirl.material.opacity = on ? 0.34 + Math.sin(t * 2.2) * 0.1 : 0.08;
    }
    ring.rotation.z = t * (on ? 0.9 : 0.2);
    lamp.intensity = (on ? 2.2 : 0.45) + Math.sin(t * 2.4) * (on ? 0.35 : 0.1);
    for (let i = 0; i < shards.length; i++) {
      const sh = shards[i];
      const a = (i / shards.length) * Math.PI * 2 + t * (on ? 0.5 : 0.12);
      sh.position.x = Math.cos(a) * 4.1;
      sh.position.z = Math.sin(a) * 4.1;
      sh.position.y = 4.3 + Math.sin(t * 1.4 + i) * 1.2;
      sh.rotation.y += 0.01;
    }
  };
  return g;
}

// 낚시로 건진 포탈 부품 3D 연출 (차원핵 · 차원 뼈대 · 차원 룬)
export function buildPortalPart(partId = 'core') {
  const g = new THREE.Group();
  const colors = {
    core: 0x7fe8ff, frame: 0xffd45e, rune: 0xff8ae0,
    stardust: 0xffe88a, comet: 0xff9a5a, prism: 0x7fe8ff, feather: 0xa8d8ff, bell: 0xc8a4ff,
    key: 0xffd45e, lens: 0x7fffd8, petal: 0xff9ad8, crown: 0xffcf6a, galaxy: 0x9f8aff,
  };
  const c = colors[partId] || 0x7fe8ff;
  const glowMat = new THREE.MeshStandardMaterial({
    color: c, roughness: 0.22, metalness: 0.65, emissive: new THREE.Color(c), emissiveIntensity: 1.5,
  });
  const NEW_PARTS = ['stardust', 'comet', 'prism', 'feather', 'bell', 'key', 'lens', 'petal', 'crown', 'galaxy'];
  if (NEW_PARTS.includes(partId)) {
    const add = (geo, x = 0, y = 0, z = 0, m = glowMat) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    const thin = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15, emissive: new THREE.Color(c), emissiveIntensity: 0.5 });
    if (partId === 'stardust') {
      for (const [x, y, z, s] of [[0, 0.05, 0, 0.16], [0.2, -0.08, 0.08, 0.11], [-0.18, -0.1, -0.06, 0.1], [0.02, 0.24, -0.06, 0.08]]) add(new THREE.OctahedronGeometry(s, 0), x, y, z);
    } else if (partId === 'comet') {
      const head = add(new THREE.IcosahedronGeometry(0.18, 1), 0.08, 0.14, 0);
      const tail = add(new THREE.ConeGeometry(0.15, 0.6, 8), -0.16, -0.18, 0, thin); tail.rotation.z = Math.PI / 4;
    } else if (partId === 'prism') {
      add(new THREE.CylinderGeometry(0.32, 0.32, 0.3, 3), 0, 0, 0);
      add(new THREE.OctahedronGeometry(0.2, 0), 0, 0, 0.22, thin);
    } else if (partId === 'feather') {
      const f = add(new THREE.ConeGeometry(0.12, 0.72, 4), 0, 0.02, 0); f.scale.z = 0.22; f.rotation.z = 0.35;
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.75, 5), 0.02, -0.02, 0, thin).rotation.z = 0.35;
    } else if (partId === 'bell') {
      add(new THREE.ConeGeometry(0.28, 0.42, 12, 1, true), 0, 0.06, 0).material.side = THREE.DoubleSide;
      add(new THREE.SphereGeometry(0.07, 10, 8), 0, -0.22, 0, thin);
      add(new THREE.TorusGeometry(0.07, 0.025, 6, 14), 0, 0.32, 0, thin);
    } else if (partId === 'key') {
      add(new THREE.TorusGeometry(0.2, 0.06, 8, 22), 0, 0.18, 0);
      add(new THREE.BoxGeometry(0.09, 0.5, 0.09), 0, -0.16, 0);
      add(new THREE.BoxGeometry(0.2, 0.08, 0.09), 0.08, -0.36, 0, thin);
      add(new THREE.BoxGeometry(0.14, 0.07, 0.09), 0.05, -0.22, 0, thin);
    } else if (partId === 'lens') {
      add(new THREE.SphereGeometry(0.28, 16, 12), 0, 0, 0).material.transparent = true;
      g.children[0].material.opacity = 0.7;
      const r = add(new THREE.TorusGeometry(0.32, 0.05, 8, 26), 0, 0, 0, thin); r.rotation.y = Math.PI / 2;
    } else if (partId === 'petal') {
      const p = add(new THREE.SphereGeometry(0.3, 12, 10), 0, 0, 0); p.scale.set(0.55, 0.16, 1); p.rotation.z = 0.4;
    } else if (partId === 'crown') {
      add(new THREE.CylinderGeometry(0.28, 0.31, 0.14, 12, 1, true), 0, -0.12, 0).material.side = THREE.DoubleSide;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(new THREE.ConeGeometry(0.07, 0.26, 6), Math.cos(a) * 0.24, 0.1, Math.sin(a) * 0.24, i % 2 ? thin : glowMat); }
    } else if (partId === 'galaxy') {
      add(new THREE.TorusGeometry(0.32, 0.07, 8, 26), 0, 0, 0).rotation.x = Math.PI / 2;
      add(new THREE.TorusGeometry(0.2, 0.05, 8, 22), 0, 0, 0, thin).rotation.x = Math.PI / 2.4;
      add(new THREE.SphereGeometry(0.12, 12, 10), 0, 0, 0);
    }
    g.userData.spin = 1.6;
    return g;
  }
  if (partId === 'core') {
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), glowMat);
    g.add(orb);
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.42 + i * 0.1, 0.028, 6, 26),
        new THREE.MeshStandardMaterial({ color: 0xdff8ff, metalness: 0.9, roughness: 0.15, emissive: new THREE.Color(c), emissiveIntensity: 0.6 }));
      r.rotation.set(Math.PI / 2 + i * 0.6, i * 0.8, 0);
      g.add(r);
    }
  } else if (partId === 'frame') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 8, 28), glowMat);
    g.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 22),
      new THREE.MeshStandardMaterial({ color: 0xfff4c8, metalness: 0.95, roughness: 0.12 }));
    inner.rotation.y = Math.PI / 2;
    g.add(inner);
  } else {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.08), glowMat);
    g.add(slab);
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.34),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    glyph.position.z = 0.05;
    g.add(glyph);
  }
  g.userData.spin = 1.6;
  return g;
}
