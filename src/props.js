// 🏝️ 낚시의 섬 — 건물·차량·보트·부두·캐릭터 3D 모델
import * as THREE from '../vendor/three.module.js';
import { mat, basicMat, buildFish } from './models.js';
import { FISH } from './config.js';

const TAU = Math.PI * 2;

export function makeSignTexture(title, sub = '', { bg = '#f7f0dc', fg = '#2a2418', border = '#8a6a44', accent = '#2f6d86' } = {}) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 220;
  const ctx = cv.getContext('2d');
  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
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
  roundRect(28, 150, 584, 12, 6); ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = '800 84px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
  ctx.fillText(title, 320, 108);
  if (sub) {
    ctx.fillStyle = '#5a5040';
    ctx.font = '600 38px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(sub, 320, 192);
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
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }),
  );
  return mesh;
}

/* ────────────────────────────── 캐릭터 ────────────────────────────── */
export function buildAvatar({ skin = '#e8c9a0', shirt = '#2f6d86', pants = '#3a3f4a', hat = null, apron = false } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const legMat = mat(pants, { roughness: 0.9 });
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.72, 8), legMat);
    leg.position.set(side * 0.14, 0.36, 0);
    body.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.72, 10), mat(shirt, { roughness: 0.85 }));
  torso.position.y = 1.08;
  body.add(torso);
  if (apron) {
    const ap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.06), mat('#e8e0cc', { roughness: 0.95 }));
    ap.position.set(0, 1.0, 0.24);
    body.add(ap);
  }
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.7, 7), mat(shirt, { roughness: 0.85 }));
    arm.position.set(side * 0.32, 1.12, 0);
    arm.rotation.z = side * 0.22;
    body.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mat(skin));
    hand.position.set(side * 0.4, 0.8, 0);
    body.add(hand);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), mat(skin, { roughness: 0.8 }));
  head.position.y = 1.62;
  body.add(head);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 6), mat(skin));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.62, 0.23);
  body.add(nose);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), basicMat(0x20242a));
    eye.position.set(side * 0.075, 1.68, 0.2);
    body.add(eye);
  }
  if (hat) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 14), mat(hat, { roughness: 0.9 }));
    brim.position.y = 1.82;
    body.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.18, 12), mat(hat, { roughness: 0.9 }));
    top.position.y = 1.9;
    body.add(top);
  }
  g.userData.body = body;
  return g;
}

export function buildNameTag(text, color = '#ffffff') {
  if (typeof document === 'undefined') return new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 72;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(10,20,26,0.7)';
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
  market: { wall: '#c9a05a', roof: '#7a3f2f', accent: '#2f8f7a' },
  rodshop: { wall: '#b6c2cc', roof: '#2f4a6b', accent: '#2f6d86' },
  baitshop: { wall: '#cbb98f', roof: '#5a6b3f', accent: '#8a5a2f' },
  feedshop: { wall: '#c7b48a', roof: '#6b4f3a', accent: '#7a5a2f' },
  boatshop: { wall: '#a8bcc4', roof: '#274a5c', accent: '#1f7f9f' },
  aquarium: { wall: '#9fc4cf', roof: '#1f4a5c', accent: '#1f7f9f' },
};

export function buildShop(shop) {
  const g = new THREE.Group();
  const st = SHOP_STYLE[shop.id] || SHOP_STYLE.market;
  const big = shop.id === 'aquarium';
  const W = big ? 13 : 9, D = big ? 9 : 6.4, H = big ? 4.6 : 3.1;

  // 기단
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 0.4, D + 1.2), mat('#8a8272', { roughness: 1 }));
  base.position.y = 0.2;
  base.receiveShadow = true;
  g.add(base);

  // 벽
  const walls = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mat(st.wall, { roughness: 0.9 }));
  walls.position.y = 0.4 + H / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // 지붕 (4각 피라미드)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.78, big ? 2.6 : 1.9, 4), mat(st.roof, { roughness: 0.9, flatShading: true }));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.4 + H + (big ? 1.3 : 0.95);
  roof.castShadow = true;
  g.add(roof);

  // 처마
  const eave = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.18, D + 1.4), mat(st.roof, { roughness: 0.9 }));
  eave.position.y = 0.4 + H;
  g.add(eave);

  // 문
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 0.16), mat('#4a3a28', { roughness: 0.85 }));
  door.position.set(0, 0.4 + 1.15, D / 2 + 0.02);
  g.add(door);
  const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.08), mat(st.accent, { roughness: 0.8 }));
  doorTrim.position.set(0, 0.4 + 1.3, D / 2 - 0.05);
  g.add(doorTrim);

  // 창문
  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.1), new THREE.MeshStandardMaterial({
      color: 0xbfe8ff, emissive: 0x8fd0ff, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.1,
    }));
    win.position.set(side * (W / 2 - 2.0), 0.4 + 1.9, D / 2 + 0.03);
    g.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.3, 0.06), mat('#f2ecdc', { roughness: 0.9 }));
    frame.position.set(side * (W / 2 - 2.0), 0.4 + 1.9, D / 2 - 0.01);
    g.add(frame);
  }

  // 차양
  if (!big) {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(W - 1.2, 0.12, 2.2), mat(st.accent, { roughness: 0.85 }));
    awning.position.set(0, 0.4 + H - 0.4, D / 2 + 1.1);
    awning.rotation.x = -0.12;
    g.add(awning);
    for (let i = 0; i < 5; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry((W - 1.4) / 5 - 0.12, 0.02, 2.1), mat('#f6f0e2', { roughness: 0.9 }));
      stripe.position.set(-(W - 1.4) / 2 + (i + 0.5) * ((W - 1.4) / 5), 0.4 + H - 0.34, D / 2 + 1.1);
      stripe.rotation.x = -0.12;
      g.add(stripe);
    }
  }

  // 간판
  const sign = signPlane(shop.name, shop.desc, big ? 8.4 : 6.4, big ? 2.9 : 2.2);
  sign.position.set(0, 0.4 + H + (big ? 1.0 : 0.25), D / 2 + 0.12);
  g.add(sign);

  // 상점별 소품
  if (shop.kind === 'market') {
    const table = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 1.4), mat('#8a6a44', { roughness: 0.9 }));
    table.position.set(3.2, 0.85, D / 2 + 1.6);
    g.add(table);
    for (let i = 0; i < 4; i++) {
      const fish = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat(i % 2 ? '#9fb7c4' : '#c9a05a', { roughness: 0.5 }));
      fish.scale.set(1.6, 0.55, 0.5);
      fish.position.set(2.1 + i * 0.75, 1.38, D / 2 + 1.6);
      fish.rotation.y = 0.4;
      g.add(fish);
    }
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(2.2, 0.9, 10), mat('#e05a4a', { roughness: 0.9 }));
    umbrella.position.set(3.2, 3.1, D / 2 + 1.6);
    g.add(umbrella);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), mat('#d8d2c0'));
    pole.position.set(3.2, 1.9, D / 2 + 1.6);
    g.add(pole);
  } else if (shop.kind === 'parts') {
    for (let i = 0; i < 4; i++) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 3.4, 6), mat(i % 2 ? '#2f6d86' : '#8a5a2f'));
      rod.position.set(-3.6 + i * 0.5, 2.0, D / 2 + 0.5);
      rod.rotation.z = 0.16 + i * 0.02;
      g.add(rod);
    }
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.0), mat('#8a6a44'));
    crate.position.set(3.4, 0.85, D / 2 + 1.0);
    g.add(crate);
  } else if (shop.kind === 'bait') {
    for (let i = 0; i < 3; i++) {
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.55, 12), mat(i % 2 ? '#2f8f7a' : '#3f6d8c'));
      bucket.position.set(-2.8 + i * 0.9, 0.67, D / 2 + 1.0);
      g.add(bucket);
    }
  } else if (shop.kind === 'feed') {
    for (let i = 0; i < 3; i++) {
      const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.95, 9), mat('#c9b884'));
      sack.position.set(-2.6 + i * 0.95, 0.88, D / 2 + 1.0);
      g.add(sack);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 5, 8), mat('#8a7a4f'));
      tie.rotation.x = Math.PI / 2;
      tie.position.set(-2.6 + i * 0.95, 1.35, D / 2 + 1.0);
      g.add(tie);
    }
  } else if (shop.kind === 'boat') {
    for (const side of [-1, 1]) {
      const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mat(side > 0 ? '#e05a4a' : '#f6f0e2'));
      buoy.position.set(side * 4.4, 0.55, D / 2 + 1.2);
      g.add(buoy);
    }
    const anchor = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 6, 12), mat('#4a4f55'));
    anchor.position.set(0, 1.2, D / 2 + 0.1);
    g.add(anchor);
  } else if (shop.kind === 'aquarium') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.3, 8, 18, Math.PI), mat('#1f7f9f', { roughness: 0.7 }));
    arch.position.set(0, 0.5, D / 2 + 0.2);
    g.add(arch);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), new THREE.MeshStandardMaterial({
      color: 0xbfe8ff, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.1,
    }));
    bowl.position.set(-4.4, 1.4, D / 2 + 1.2);
    g.add(bowl);
  }

  // 점원
  if (shop.kind !== 'aquarium') {
    const npc = buildAvatar({
      shirt: st.accent, apron: true, hat: shop.kind === 'market' ? '#e0d2a8' : null,
    });
    npc.position.set(shop.kind === 'market' ? 2.4 : -2.2, 0.4, D / 2 + 2.2);
    npc.rotation.y = Math.PI;
    npc.scale.setScalar(0.95);
    g.add(npc);
    g.userData.npc = npc;
  }

  // 따뜻한 등불
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xffe0a0, emissive: 0xffc060, emissiveIntensity: 1.8, roughness: 0.4,
  }));
  lamp.position.set(big ? 0 : -W / 2 + 1.0, 0.4 + H - 0.2, D / 2 + 0.2);
  g.add(lamp);
  const light = new THREE.PointLight(0xffc070, 12, 16, 2);
  light.position.set(0, 2.6, D / 2 + 2.2);
  g.add(light);

  g.userData.entrance = new THREE.Vector3(0, 0, D / 2 + 3.2);
  return g;
}

/* ────────────────────────────── 아쿠아리움 수조 ────────────────────────────── */
export function buildAquariumTank() {
  const group = new THREE.Group();
  const W = 15, H = 5.2, D = 7;
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 1.0, D + 2), mat('#6f7a80', { roughness: 0.95 }));
  base.position.y = 0.5;
  group.add(base);
  const platform = new THREE.Mesh(new THREE.BoxGeometry(W + 3, 0.2, D + 3), mat('#9a9486', { roughness: 1 }));
  platform.position.y = 0.1;
  group.add(platform);

  // 수조 물
  const water = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshStandardMaterial({
    color: 0x2f8f9f, transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0.05,
  }));
  water.position.y = 1.0 + H / 2;
  group.add(water);

  // 유리벽
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xcfefff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide,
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
  const frameMat = mat('#3c4a52', { roughness: 0.5, metalness: 0.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, H + 1.0, 0.28), frameMat);
    post.position.set(sx * W / 2, 1.0 + (H + 1.0) / 2 - 0.5, sz * D / 2);
    group.add(post);
  }
  for (const sy of [0, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.28, 0.28), frameMat);
    beam.position.set(0, 1.0 + sy * H, D / 2);
    group.add(beam);
    const beamB = beam.clone();
    beamB.position.z = -D / 2;
    group.add(beamB);
  }

  // 수조 안 바닥: 모래 + 바위 + 해초
  const sand = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.5, D - 0.2), mat('#d8c9a0', { roughness: 1 }));
  sand.position.y = 1.15;
  group.add(sand);
  const rockMat = mat('#7a6a55', { roughness: 1 });
  for (let i = 0; i < 6; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + (i % 3) * 0.3, 0), rockMat);
    rock.position.set(-5 + i * 2, 1.35, -1.6 + (i % 3) * 1.4);
    group.add(rock);
  }
  const weedMat = new THREE.MeshStandardMaterial({ color: 0x2f8f5f, roughness: 0.9, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const weed = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 2.2 + (i % 3) * 0.6), weedMat);
    weed.position.set(-6 + i * 1.4, 2.2, -2.4 + (i % 2) * 0.6);
    weed.rotation.y = i * 0.7;
    group.add(weed);
  }

  // 먹이 스탠드
  const stand = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.2), mat('#8a6a44'));
  stand.position.set(0, 0.6, D / 2 + 2.4);
  group.add(stand);
  const sign = signPlane('아쿠아리움', '잡은 물고기를 수조에', 4.2, 1.1, { bg: '#e8fbff', accent: '#1f7f9f' });
  sign.position.set(0, 5.6, D / 2 + 0.15);
  group.add(sign);

  // 내부 물고기 그룹
  const inner = new THREE.Group();
  inner.position.set(0, 2.1, 0);
  group.add(inner);

  // 수조 분위기용 작은 물고기 (플레이어가 넣은 물고기와 별개)
  const decor = [];
  const decorIds = ['clown', 'bluetang', 'butterfly', 'tropical', 'seahorse'];
  decorIds.forEach((id, i) => {
    const def = FISH.find((f) => f.id === id);
    if (!def) return;
    const g = buildFish(def);
    g.scale.setScalar(0.55 + (i % 3) * 0.09);
    g.userData.swim = { r: 1.4 + i * 0.5, y: 0.1 + (i % 3) * 0.75, phase: i * 1.4, speed: 0.5 + i * 0.08 };
    inner.add(g);
    decor.push(g);
  });

  // 기포
  const bubbleGeo = new THREE.SphereGeometry(0.05, 6, 4);
  const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xdfffff, transparent: true, opacity: 0.55 });
  const bubbles = [];
  for (let i = 0; i < 26; i++) {
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    b.position.set((Math.random() - 0.5) * 12, Math.random() * 4, (Math.random() - 0.5) * 5);
    group.add(b);
    bubbles.push(b);
  }

  const innerLight = new THREE.PointLight(0x9fe8ff, 26, 22, 2);
  innerLight.position.set(0, 4.0, D / 2 + 2);
  group.add(innerLight);

  return {
    group, inner,
    update(dt, t) {
      for (const b of bubbles) {
        b.position.y += dt * (0.35 + (b.position.x % 1) * 0.4);
        if (b.position.y > 5.4) {
          b.position.y = 0.9;
          b.position.x = (Math.random() - 0.5) * 12;
          b.position.z = (Math.random() - 0.5) * 5;
        }
      }
      for (const d of decor) {
        const s = d.userData.swim;
        d.position.set(Math.cos(t * s.speed + s.phase) * s.r, s.y + Math.sin(t * 0.9 + s.phase) * 0.12, Math.sin(t * s.speed + s.phase) * (s.r * 0.5));
        d.rotation.y = -t * s.speed + s.phase + Math.PI / 2;
      }
      if (inner.userData.update) inner.userData.update(t);
    },
  };
}

/* ────────────────────────────── 자동차 ────────────────────────────── */
export function buildCar(id = 'pickup') {
  const g = new THREE.Group();
  const bodyMat = mat('#c1502e', { roughness: 0.55, metalness: 0.15 });
  const darkMat = mat('#2f343a', { roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd8f0, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 4.3), bodyMat);
  body.position.y = 0.72;
  body.castShadow = true;
  g.add(body);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 1.4), bodyMat);
  hood.position.set(0, 1.14, 1.35);
  g.add(hood);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 2.1), bodyMat);
  cabin.position.set(0, 1.42, -0.3);
  g.add(cabin);

  const win = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 1.9), glassMat);
  win.position.set(0, 1.46, -0.3);
  g.add(win);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 1.5), darkMat);
  bed.position.set(0, 1.12, -1.5);
  g.add(bed);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 1.5), bodyMat);
    rail.position.set(side * 0.9, 1.3, -1.5);
    g.add(rail);
  }

  // 범퍼·헤드라이트
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.2, 0.2), darkMat);
  bumper.position.set(0, 0.55, 2.2);
  g.add(bumper);
  for (const side of [-1, 1]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({
      color: 0xfff3c0, emissive: 0xffe08a, emissiveIntensity: 1.6, roughness: 0.2,
    }));
    light.scale.set(1, 0.7, 0.5);
    light.position.set(side * 0.66, 0.86, 2.19);
    g.add(light);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.08), new THREE.MeshStandardMaterial({
      color: 0xff6a5a, emissive: 0xff3a2a, emissiveIntensity: 1.2,
    }));
    tail.position.set(side * 0.7, 0.86, -2.18);
    g.add(tail);
  }

  // 바퀴
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(sx * 0.98, 0.42, sz * 1.42);
    g.add(w);
    wheels.push(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 8), mat('#c9ced3', { metalness: 0.5, roughness: 0.4 }));
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(w.position);
    g.add(hub);
  }
  g.userData.wheels = wheels;
  g.userData.kind = 'car';
  return g;
}

/* ────────────────────────────── 보트 ────────────────────────────── */
export function buildBoatModel(id = 'rowboat') {
  const g = new THREE.Group();
  const conf = {
    rowboat: { W: 2.6, L: 5.2, hull: '#b98a5c', deck: '#c9a06a', cabin: false },
    fisher: { W: 3.4, L: 8.2, hull: '#2f6d86', deck: '#c9a06a', cabin: true },
    yacht: { W: 4.2, L: 12, hull: '#f2f6f8', deck: '#d8c9a0', cabin: true },
  }[id] || { W: 2.6, L: 5.2, hull: '#b98a5c', deck: '#c9a06a', cabin: false };
  const { W, L } = conf;
  const hullMat = mat(conf.hull, { roughness: 0.6, metalness: 0.1 });
  const deckMat = mat(conf.deck, { roughness: 0.9 });
  const trimMat = mat('#2f4a5a', { roughness: 0.6 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, L), hullMat);
  floor.position.y = 0.15;
  g.add(floor);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.08, L - 0.3), deckMat);
  deck.position.y = 0.34;
  g.add(deck);

  // 뱃전
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, L), hullMat);
    wall.position.set(side * (W / 2), 0.55, 0);
    g.add(wall);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, L - 0.1), trimMat);
    rail.position.set(side * (W / 2), 0.9, 0);
    g.add(rail);
  }
  // 뱃머리 (앞 = +Z)
  const bow = new THREE.Mesh(new THREE.ConeGeometry(W / 2, 1.8, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.42);
  bow.position.set(0, 0.45, L / 2 + 0.55);
  g.add(bow);
  const stern = new THREE.Mesh(new THREE.BoxGeometry(W, 0.62, 0.2), hullMat);
  stern.position.set(0, 0.55, -L / 2);
  g.add(stern);

  if (conf.cabin) {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.7, 1.5, L * 0.32), mat('#eef4f6', { roughness: 0.6 }));
    cabin.position.set(0, 1.15, -L * 0.18);
    g.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.6, 0.7, L * 0.3), new THREE.MeshStandardMaterial({
      color: 0x8fd0e8, transparent: true, opacity: 0.55, roughness: 0.1,
    }));
    glass.position.set(0, 1.35, -L * 0.18);
    g.add(glass);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.12, L * 0.34), trimMat);
    roof.position.set(0, 1.95, -L * 0.18);
    g.add(roof);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 5), trimMat);
    antenna.position.set(0.5, 2.6, -L * 0.18);
    g.add(antenna);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.12), mat('#d8dde3'));
    radar.position.set(0.5, 3.2, -L * 0.18);
    g.add(radar);
  }
  if (id === 'rowboat') {
    for (const z of [-1.2, 0.4]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.1, 0.4), deckMat);
      bench.position.set(0, 0.62, z);
      g.add(bench);
    }
    for (const side of [-1, 1]) {
      const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), mat('#8a6a44'));
      oar.rotation.z = Math.PI / 2;
      oar.rotation.y = side * 0.4;
      oar.position.set(side * 0.7, 0.72, 0.6);
      g.add(oar);
    }
  }
  if (id !== 'rowboat') {
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.5), mat('#3a4046'));
    motor.position.set(0, 0.7, -L / 2 - 0.1);
    g.add(motor);
  }
  // 닻줄
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 5, 10), mat('#d8c9a0'));
  rope.position.set(W / 2 - 0.4, 0.68, L / 2 - 0.9);
  rope.rotation.x = Math.PI / 2;
  g.add(rope);

  g.userData.kind = 'boat';
  g.userData.id = id;
  return g;
}

/* ────────────────────────────── 부두 ────────────────────────────── */
export function buildDock(len = 24, width = 4) {
  const g = new THREE.Group();
  const wood = mat('#8a6a44', { roughness: 0.92 });
  const woodDark = mat('#6b4f31', { roughness: 0.95 });
  const count = Math.max(4, Math.round(len / 2.2));
  for (let i = 0; i < count; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 1.9), i % 3 === 2 ? woodDark : wood);
    plank.position.set(0, 0.2, -0.6 - i * 2.0);
    plank.receiveShadow = true;
    g.add(plank);
  }
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, len), woodDark);
    beam.position.set(side * (width / 2 - 0.14), 0.06, -len / 2);
    g.add(beam);
    for (let i = 0; i < count; i += 2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 7), woodDark);
      post.position.set(side * (width / 2 - 0.16), -1.0, -0.6 - i * 2.0);
      g.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len - 1), wood);
    rail.position.set(side * (width / 2 - 0.06), 0.95, -len / 2);
    g.add(rail);
    for (let i = 1; i < count; i += 2) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), wood);
      rp.position.set(side * (width / 2 - 0.06), 0.6, -0.6 - i * 2.0);
      g.add(rp);
    }
  }
  // 끝 등불
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), woodDark);
  pole.position.set(width / 2 - 0.3, 1.4, -len + 1);
  g.add(pole);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshStandardMaterial({
    color: 0xffe0a0, emissive: 0xffb347, emissiveIntensity: 1.8, roughness: 0.4,
  }));
  lamp.position.set(width / 2 - 0.3, 2.7, -len + 1);
  g.add(lamp);
  const light = new THREE.PointLight(0xffbf70, 6, 10, 2);
  light.position.copy(lamp.position);
  g.add(light);
  // 낚시 의자·양동이
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.42, 10), mat('#b0563f'));
  stool.position.set(-width / 2 + 0.8, 0.45, -len * 0.55);
  g.add(stool);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.34, 10), mat('#9fb7c4'));
  bucket.position.set(-width / 2 + 1.3, 0.42, -len * 0.55 + 0.8);
  g.add(bucket);
  return g;
}

/* ────────────────────────────── 표지판·가로등 ────────────────────────────── */
export function buildSignpost(text, sub) {
  const g = new THREE.Group();
  const wood = mat('#7a5a38', { roughness: 0.95 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.0, 7), wood);
  post.position.y = 1.5;
  g.add(post);
  const board = signPlane(text, sub, 3.4, 1.35, { bg: '#f2e6c8', accent: '#5a6b3f' });
  board.position.y = 2.7;
  g.add(board);
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.45, 0.08), wood);
  back.position.set(0, 2.7, -0.04);
  g.add(back);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.4, 4), wood);
  cap.position.y = 3.35;
  cap.rotation.y = Math.PI / 4;
  g.add(cap);
  return g;
}

export function buildLamp() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.0, 7), mat('#3c4a52', { roughness: 0.6 }));
  pole.position.y = 2.0;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), mat('#3c4a52'));
  arm.position.set(0.4, 4.0, 0);
  g.add(arm);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.5, 6), new THREE.MeshStandardMaterial({
    color: 0xffe0a0, emissive: 0xffc060, emissiveIntensity: 1.4, roughness: 0.4,
  }));
  lantern.position.set(0.8, 3.75, 0);
  g.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 6), mat('#3c4a52'));
  cap.position.set(0.8, 4.1, 0);
  g.add(cap);
  const light = new THREE.PointLight(0xffc070, 8, 14, 2);
  light.position.set(0.8, 3.7, 0);
  g.add(light);
  return g;
}

/* ────────────────────────────── 마을 소품 ────────────────────────────── */
export function buildVillageProps(groundY = 0) {
  const g = new THREE.Group();
  g.position.y = groundY;
  // 광장 분수
  const fx = 44, fz = 28;
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.7, 16), mat('#a8a294', { roughness: 0.9 }));
  basin.position.set(fx, 0.35, fz);
  g.add(basin);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.1, 16), new THREE.MeshStandardMaterial({
    color: 0x4fb8c8, transparent: true, opacity: 0.75, roughness: 0.15,
  }));
  water.position.set(fx, 0.68, fz);
  g.add(water);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.2, 10), mat('#b8b2a4'));
  pillar.position.set(fx, 1.6, fz);
  g.add(pillar);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.6, 0.35, 12), mat('#a8a294'));
  bowl.position.set(fx, 2.7, fz);
  g.add(bowl);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({
    color: 0x8fd8e8, emissive: 0x3f9fb0, emissiveIntensity: 0.4, roughness: 0.2,
  }));
  top.position.set(fx, 3.0, fz);
  g.add(top);

  // 상자·통
  const crate = mat('#8a6a44', { roughness: 1 });
  const cratePos = [[22, 18], [24, 20], [60, 44], [8, 78], [90, 40], [70, 60]];
  for (const [x, z] of cratePos) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 0.9), crate);
    b.position.set(x, 0.45, z);
    b.rotation.y = x * 0.3;
    g.add(b);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8), crate);
    b2.position.set(x + 0.7, 0.35, z + 0.5);
    b2.rotation.y = z * 0.2;
    g.add(b2);
  }
  // 벤치
  for (const [x, z, r] of [[36, 40, 0.3], [54, 34, -0.6], [20, 52, 1.1]]) {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.6), crate);
    seat.position.y = 0.5;
    bench.add(seat);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.55), mat('#5a4a33'));
      leg.position.set(side * 0.85, 0.25, 0);
      bench.add(leg);
    }
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.1), crate);
    backrest.position.set(0, 0.85, -0.28);
    bench.add(backrest);
    bench.position.set(x, 0, z);
    bench.rotation.y = r;
    g.add(bench);
  }
  // 화단
  const flowerColors = [0xff6b8a, 0xffd34d, 0xff9f4a, 0xc78aff];
  for (let i = 0; i < 12; i++) {
    const x = 40 + Math.cos(i * 0.9) * 14, z = 30 + Math.sin(i * 0.9) * 10;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.4, 8), mat('#b06a4a'));
    pot.position.set(x, 0.2 + height0(x, z), z);
    g.add(pot);
    for (let j = 0; j < 3; j++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), basicMat(flowerColors[(i + j) % 4]));
      fl.position.set(x + Math.cos(j * 2.1) * 0.15, 0.55 + height0(x, z), z + Math.sin(j * 2.1) * 0.15);
      g.add(fl);
    }
  }
  // 마을 표지
  const welcome = signPlane('낚시의 섬', '환영합니다, 낚시꾼님', 6.2, 2.1, { bg: '#e8dcc0', accent: '#2f8f7a' });
  welcome.position.set(30, 3.4, 98);
  welcome.rotation.y = Math.PI;
  g.add(welcome);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.4, 7), crate);
    p.position.set(30 + side * 2.9, 1.7, 98);
    g.add(p);
  }
  return g;
}

// props 내부에서 지형 높이 없이도 쓸 수 있게 (마을은 평평한 pad 위)
function height0(x, z) {
  // world.js 의 heightAt 을 쓰면 순환 import 가 되므로, 마을 pad 높이 상수를 사용
  return 0;
}
