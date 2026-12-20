// 🎣 1인칭 낚싯대·손·낚싯줄 연출
import * as THREE from '../vendor/three.module.js';
import { mat, basicMat } from './models.js';

// 등급(rod 번호)별 기본 색 — rod1~rod22
const ROD_COLORS = ['#8a6a44', '#2f6d86', '#8a5a2f', '#2f8fab', '#3b5a6b', '#c9a227', '#8fb4c6', '#3a4fa0', '#ffc72c', '#f4f0ff', '#b07a3a', '#e8e2d0',
  '#c9a24a', '#8f6b3a', '#d678b8', '#8a0f1e', '#d84a12', '#3a7fd8', '#4a3aa8', '#1e3050', '#d8c08a', '#f0e6ff'];
const ROD_ACCENTS = ['#b08a5c', '#8fc0d8', '#a87a3c', '#7fd0ec', '#7f9ab0', '#ffe07a', '#d7ecf7', '#8fa8ff', '#ffd75e', '#ffffff', '#ffb84a', '#a8f0ff',
  '#ffe9a8', '#ffb56a', '#9fe8ff', '#ff5a6a', '#ffb03a', '#ffe066', '#b8a0ff', '#7fe8ff', '#fff2c0', '#ff9cf0'];
const REEL_COLORS = ['#7a8288', '#8fa0a8', '#9a7f4a', '#8a4a6a', '#3f5a6b', '#d4b12a', '#9fc8e0', '#c7b3ff'];
const LINE_COLORS = ['#e8f6ff', '#dff0ff', '#cfe8ff', '#bfe0ff', '#a8d4ff', '#ffe9a0', '#f2e4b8', '#e8dcff'];
export const FLOAT_COLORS = ['#ff5a4a', '#ff8a3c', '#4fd6c0', '#4f9fff', '#b06bff', '#ffd34d', '#ff6bd6', '#f4f0ff'];
export const MAX_PART_TIER = 22;

// 확장 낚싯대(rod13~rod22)는 등급 색과 별개로 저마다의 색·광택·초리끝 발광을 가진다.
export const ROD_STYLES = {
  rod13: { color: '#c9a24a', accent: '#ffe9a8', metalness: 0.80, roughness: 0.22, glow: 0.55, orb: 1.50, orbGlow: 0.85 }, // 왕실 화석 탐사대
  rod14: { color: '#8f6b3a', accent: '#ffb56a', metalness: 0.55, roughness: 0.34, glow: 0.45, orb: 1.35, orbGlow: 0.80 }, // 선사시대 태고대
  rod15: { color: '#d678b8', accent: '#9fe8ff', metalness: 0.68, roughness: 0.20, glow: 0.75, orb: 1.55, orbGlow: 0.95 }, // 환상의 오로라대
  rod16: { color: '#8a0f1e', accent: '#ff5a6a', metalness: 0.78, roughness: 0.18, glow: 0.92, orb: 1.80, orbGlow: 1.10 }, // 핏물 혈홍 작살대
  rod17: { color: '#d84a12', accent: '#ffb03a', metalness: 0.72, roughness: 0.24, glow: 1.00, orb: 1.90, orbGlow: 1.15 }, // 용암심장 내열대
  rod18: { color: '#3a7fd8', accent: '#ffe066', metalness: 0.86, roughness: 0.16, glow: 0.98, orb: 2.00, orbGlow: 1.15 }, // 전설강 성운대
  rod19: { color: '#4a3aa8', accent: '#b8a0ff', metalness: 0.90, roughness: 0.14, glow: 1.06, orb: 2.10, orbGlow: 1.20 }, // 성운의 초월대
  rod20: { color: '#1e3050', accent: '#7fe8ff', metalness: 0.95, roughness: 0.10, glow: 1.16, orb: 2.20, orbGlow: 1.25 }, // 차원의 지배자대
  rod21: { color: '#d8c08a', accent: '#fff2c0', metalness: 0.88, roughness: 0.16, glow: 1.05, orb: 2.25, orbGlow: 1.25 }, // 시공 화석 발굴함
  rod22: { color: '#f0e6ff', accent: '#ff9cf0', metalness: 0.98, roughness: 0.08, glow: 1.32, orb: 2.45, orbGlow: 1.40 }, // 창세의 궁극대
};

export function tierOf(id, fallback = 1) {
  const m = /(\d+)$/.exec(id || '');
  return m ? Math.max(1, Math.min(MAX_PART_TIER, Number(m[1]))) : fallback;
}

// 1인칭·3인칭 낚싯대의 색·재질·발광 스타일 (새 로드는 전용 스타일, 기존 로드는 등급 규칙)
export function rodStyleOf(rodId) {
  const st = ROD_STYLES[rodId];
  if (st) return { ...st, orbVisible: true };
  const t = tierOf(rodId);
  return {
    color: ROD_COLORS[t - 1] || ROD_COLORS[0],
    accent: ROD_ACCENTS[t - 1] || ROD_ACCENTS[0],
    metalness: t >= 9 ? 0.92 : t >= 7 ? 0.72 : t >= 5 ? 0.55 : 0.25,
    roughness: t >= 9 ? 0.14 : t >= 7 ? 0.21 : t >= 5 ? 0.28 : 0.45,
    glow: t >= 9 ? 0.95 : t >= 7 ? 0.5 : t >= 5 ? 0.14 : 0,
    orb: t >= 12 ? 1.9 : t >= 11 ? 1.75 : t >= 10 ? 1.7 : t >= 9 ? 1.4 : t >= 8 ? 1.15 : 1,
    orbGlow: 0.85,
    orbVisible: t >= 7,
  };
}

export function rodColorOf(rodId) {
  return rodStyleOf(rodId).color;
}

export class RodView {
  constructor(camera, { isMobile = false } = {}) {
    this.camera = camera;
    this.isMobile = isMobile;
    this.group = new THREE.Group();
    this.group.visible = false;
    // 화면 오른쪽 아래에서 물고기 쪽으로 뻗는 각도
    this.group.position.set(0.28, -0.42, -0.62);
    this.group.rotation.set(0.62, 0.02, -0.08);
    this.group.scale.setScalar(0.86);
    camera.add(this.group);

    this.pivot = new THREE.Group();
    this.group.add(this.pivot);

    this.rodMat = new THREE.MeshStandardMaterial({ color: ROD_COLORS[0], roughness: 0.45, metalness: 0.25 });
    this.reelMat = new THREE.MeshStandardMaterial({ color: REEL_COLORS[0], roughness: 0.3, metalness: 0.7 });
    this.lineMat = new THREE.MeshStandardMaterial({ color: LINE_COLORS[0], roughness: 0.4, metalness: 0.1 });
    const cork = new THREE.MeshStandardMaterial({ color: 0xb08a5c, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.6, metalness: 0.3 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xc79a6b, roughness: 0.8 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x2c4a55, roughness: 0.75 });

    // 손잡이
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.26, 10), cork);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0, -0.10);
    this.pivot.add(grip);
    // 릴 시트
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.09, 8), dark);
    seat.rotation.x = Math.PI / 2;
    seat.position.set(0, 0, -0.27);
    this.pivot.add(seat);

    // 릴
    this.reel = new THREE.Group();
    this.reel.position.set(0, -0.055, -0.26);
    const reelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.032, 14), this.reelMat);
    reelBody.rotation.z = Math.PI / 2;
    this.reel.add(reelBody);
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 0.8, roughness: 0.25 }));
    spool.rotation.z = Math.PI / 2;
    spool.position.x = 0.002;
    this.reel.add(spool);
    this.reelHandle = new THREE.Group();
    this.reelHandle.position.set(0.024, 0, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.075, 0.012), dark);
    arm.position.y = 0.03;
    this.reelHandle.add(arm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), dark);
    knob.position.set(0, 0.062, 0.012);
    this.reelHandle.add(knob);
    this.reel.add(this.reelHandle);
    this.pivot.add(this.reel);

    // 로드 1~3단 (휘어짐을 위해 피벗으로 연결)
    const sec1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.62, 8), this.rodMat);
    sec1.rotation.x = Math.PI / 2;
    sec1.position.set(0, 0.012, -0.62);
    this.pivot.add(sec1);
    this.sec2 = new THREE.Group();
    this.sec2.position.set(0, 0.012, -0.93);
    this.pivot.add(this.sec2);
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, 0.58, 8), this.rodMat);
    s2.rotation.x = Math.PI / 2;
    s2.position.set(0, 0, -0.29);
    this.sec2.add(s2);
    this.sec3 = new THREE.Group();
    this.sec3.position.set(0, 0, -0.58);
    this.sec2.add(this.sec3);
    const s3 = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.008, 0.62, 6), this.rodMat);
    s3.rotation.x = Math.PI / 2;
    s3.position.set(0, 0, -0.31);
    this.sec3.add(s3);
    // 가이드 링
    const guideMat = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, metalness: 0.85, roughness: 0.2 });
    for (const [sec, zs] of [[this.sec2, [-0.12, -0.4]], [this.sec3, [-0.1, -0.32, -0.52]]]) {
      for (const z of zs) {
        const g = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0035, 5, 10), guideMat);
        g.position.set(0, 0.014, z);
        g.rotation.y = Math.PI / 2;
        sec.add(g);
      }
    }
    this.tip = new THREE.Object3D();
    this.tip.position.set(0, 0, -0.64);
    this.sec3.add(this.tip);

    // 등급 장식 밴드 + 초리끝 발광 (상위 등급일수록 빛난다)
    this.accentMat = new THREE.MeshStandardMaterial({ color: 0xd4b12a, metalness: 0.9, roughness: 0.2, emissive: 0xd4b12a, emissiveIntensity: 0 });
    for (const [parent, z, r, y] of [[this.pivot, -0.40, 0.0195, 0.012], [this.pivot, -0.52, 0.0175, 0.012], [this.sec2, -0.10, 0.0135, 0], [this.sec3, -0.20, 0.0072, 0]]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0038, 5, 12), this.accentMat);
      band.position.set(0, y, z);
      band.rotation.y = Math.PI / 2;
      parent.add(band);
    }
    this.tipOrbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.25, metalness: 0.2 });
    this.tipOrb = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), this.tipOrbMat);
    this.tipOrb.position.set(0, 0, -0.655);
    this.tipOrb.visible = false;
    this.sec3.add(this.tipOrb);

    // 손 (그립을 쥔 오른손 · 장갑)
    this.hand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 8), glove);
    palm.scale.set(1.1, 0.95, 1.35);
    palm.position.set(0.004, -0.022, -0.10);
    this.hand.add(palm);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.052, 5), glove);
      f.rotation.x = Math.PI / 2;
      f.position.set(0.026, -0.006, -0.075 - i * 0.020);
      this.hand.add(f);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 5, 4), skin);
      tip.position.set(0.026, -0.006, -0.101 - i * 0.020);
      this.hand.add(tip);
    }
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.010, 0.05, 5), glove);
    thumb.rotation.set(0.3, 0, 1.1);
    thumb.position.set(-0.028, 0.006, -0.10);
    this.hand.add(thumb);
    // 팔뚝 (화면 아래로 빠지게)
    const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.042, 0.28, 8), glove);
    armMesh.rotation.set(Math.PI / 2 - 0.30, 0, 0.26);
    armMesh.position.set(0.05, -0.13, 0.08);
    this.hand.add(armMesh);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x2f6d86, roughness: 0.9 }));
    sleeve.rotation.set(Math.PI / 2 - 0.22, 0, 0.20);
    sleeve.position.set(0.075, -0.25, 0.14);
    this.hand.add(sleeve);
    this.pivot.add(this.hand);

    this.basePos = this.group.position.clone();
    this.baseRot = this.group.rotation.clone();
    this.castAnim = 0;
    this.prevPhase = null;
    this.reelSpin = 0;
    this.bend = 0;
    this.tipGlowBase = 0.85;
    this.setEquipped({ rod: 'rod1', reel: 'reel1', line: 'line1', float: 'float1' });
  }

  setEquipped(eq = {}) {
    const rodId = eq.rod || 'rod1';
    const rt = tierOf(rodId);
    const lt = tierOf(eq.reel);
    const style = rodStyleOf(rodId);
    this.rodTier = rt;
    this.rodMat.color.set(style.color);
    this.reelMat.color.set(REEL_COLORS[lt - 1]);
    this.lineMat.color.set(LINE_COLORS[tierOf(eq.line) - 1]);
    this.rodMat.metalness = style.metalness;
    this.rodMat.roughness = style.roughness;
    this.reelMat.metalness = lt >= 7 ? 0.9 : 0.7;
    this.reelMat.roughness = lt >= 7 ? 0.12 : 0.3;
    const accent = style.accent;
    this.accentMat.color.set(accent);
    this.accentMat.emissive.set(accent);
    this.accentMat.emissiveIntensity = style.glow;
    this.tipOrb.visible = style.orbVisible;
    this.tipOrbMat.color.set(accent);
    this.tipOrbMat.emissive.set(accent);
    this.tipOrb.scale.setScalar(style.orb);
    this.tipGlowBase = style.orbGlow;
    this.floatTier = tierOf(eq.float);
  }

  setVisible(on) {
    this.group.visible = !!on;
    if (on && this.camera && this.camera.parent === null) {
      // 카메라가 씬에 붙지 않으면 자식이 렌더되지 않는다
    }
  }

  tipWorld(out = new THREE.Vector3()) {
    this.tip.getWorldPosition(out);
    return out;
  }

  update(dt, t, state = {}) {
    const { phase = null, power = 0, tension = 0, reelOn = false, mode = 'foot', moving = false, holding = false } = state;
    const visible = mode === 'fishing' && !holding;
    this.group.visible = visible;
    if (!visible) return;

    // 캐스팅 스윙
    if (phase !== this.prevPhase) {
      if (phase === 'cast') this.castAnim = 1;
      this.prevPhase = phase;
    }
    this.castAnim = Math.max(0, this.castAnim - dt * 2.4);
    const castEase = this.castAnim * this.castAnim;

    // 기본 자세 + 숨쉬기 + 걸음 흔들림
    const breathe = Math.sin(t * 1.6) * 0.008;
    const sway = Math.sin(t * 0.9) * 0.012;
    let rx = this.baseRot.x + breathe + sway;
    let ry = this.baseRot.y + Math.sin(t * 0.7) * 0.01;
    let rz = this.baseRot.z + Math.cos(t * 1.1) * 0.008;
    let px = this.basePos.x;
    let py = this.basePos.y + Math.sin(t * 1.3) * 0.006;
    let pz = this.basePos.z;
    if (moving) {
      px += Math.sin(t * 8) * 0.006;
      py += Math.cos(t * 16) * 0.008;
    }

    if (phase === 'charge') {
      // 뒤로 젖히며 힘 모으기
      rx += -0.10 - power * 0.30;
      rz += power * 0.05;
      pz += power * 0.06;
    } else if (phase === 'cast') {
      // 앞으로 채찍처럼
      rx += 0.34 * castEase - 0.12;
      pz -= 0.16 * castEase;
      py -= 0.02 * castEase;
    } else if (phase === 'fight') {
      // 장력에 따른 휘어짐 + 릴 손잡이 회전
      this.bend += ((reelOn ? 0.6 + tension * 0.9 : 0.25 + tension * 0.5) - this.bend) * Math.min(1, dt * 6);
      rx += 0.02 + this.bend * 0.05;
      if (reelOn) this.reelSpin += dt * 9;
    } else {
      this.bend += (0 - this.bend) * Math.min(1, dt * 5);
    }

    this.group.position.set(px, py, pz);
    this.group.rotation.set(rx, ry, rz);
    this.sec2.rotation.x = -this.bend * 0.16;
    this.sec3.rotation.x = -this.bend * 0.30;
    this.sec2.rotation.z = Math.sin(t * 2.1) * 0.006;
    this.reelHandle.rotation.x = this.reelSpin;
    // 상위 등급 초리끝 발광 숨쉬기
    if (this.tipOrb.visible) this.tipOrbMat.emissiveIntensity = this.tipGlowBase + Math.sin(t * 3.2) * 0.35;
    // 캐스팅 중 릴 스풀 살짝 회전
    if (phase === 'wait' || phase === 'bite') this.reelSpin += dt * 0.4;

    // 손가락 미세 움직임
    this.hand.position.y = Math.sin(t * 1.4) * 0.002;
  }
}

/* 낚싯줄: 베지어(처짐) 곡선으로 24개 점 갱신 */
export function makeLine(segments = 26, color = 0xeaf8ff) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((segments + 1) * 3), 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0.85, depthWrite: false,
  }));
  line.frustumCulled = false;
  line.userData.segments = segments;
  return line;
}

export function updateLine(line, from, to, { sag = 1, wobble = 0, tension = 0 } = {}) {
  if (!line) return;
  const seg = line.userData.segments || 26;
  const arr = line.geometry.attributes.position.array;
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const sagAmt = Math.max(0.05, sag * Math.min(2.2, dist * 0.10)) * (1 - Math.min(0.85, tension));
  const sideX = -dz / (dist || 1), sideZ = dx / (dist || 1);
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const k = Math.sin(Math.PI * u);
    const wob = Math.sin(u * 9 - performance.now() * 0.004) * wobble * k * 0.25;
    arr[i * 3] = from.x + dx * u + sideX * wob;
    arr[i * 3 + 1] = from.y + dy * u - sagAmt * k;
    arr[i * 3 + 2] = from.z + dz * u + sideZ * wob;
  }
  line.geometry.attributes.position.needsUpdate = true;
  line.geometry.computeBoundingSphere();
}

/* 찌 (장착한 찌 색 반영) */
export function buildBobberView(floatId = 'float1') {
  const tier = tierOf(floatId);
  const color = FLOAT_COLORS[tier - 1];
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({
    color, roughness: 0.35, metalness: 0.15, emissive: color, emissiveIntensity: tier >= 5 ? 0.9 : 0.25,
  }));
  top.scale.y = 0.85;
  g.add(top);
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf7f2e0, roughness: 0.5 }));
  bottom.scale.y = 0.85;
  bottom.position.y = -0.10;
  g.add(bottom);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 5), new THREE.MeshStandardMaterial({
    color: tier >= 5 ? 0xfff2a0 : 0xffd34d, emissive: 0xffd34d, emissiveIntensity: tier >= 5 ? 1.6 : 0.5,
  }));
  stick.position.y = 0.20;
  g.add(stick);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
  band.position.y = 0.05;
  g.add(band);
  g.userData.tier = tier;
  return g;
}
