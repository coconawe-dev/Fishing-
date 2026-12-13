// 🐟 1인칭 '물고기 들기' 연출 — 장갑 낀 두 손으로 물고기를 들고, 살아 있는 듯 파닥인다.
import * as THREE from '../vendor/three.module.js';
import { buildFish } from './models.js';

const GLOVE_COLOR = 0x2c4a55;
const SKIN_COLOR = 0xc79a6b;
const SLEEVE_COLOR = 0x2f6d86;

function makeHand({ side = 1 } = {}) {
  const g = new THREE.Group();
  const glove = new THREE.MeshStandardMaterial({ color: GLOVE_COLOR, roughness: 0.78, metalness: 0.04 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN_COLOR, roughness: 0.82 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: SLEEVE_COLOR, roughness: 0.92 });

  // 손바닥 (물고기 아래를 받치는 모양)
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), glove);
  palm.scale.set(1.25, 0.75, 1.55);
  palm.rotation.z = -side * 0.25;
  g.add(palm);

  // 물고기 옆을 감싸는 손가락 4개
  for (let i = 0; i < 4; i++) {
    const len = 0.075 - Math.abs(i - 1.5) * 0.008;
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, len, 6), glove);
    f.position.set(side * (0.018 - i * 0.004), 0.035 + i * 0.002, -0.032 + i * 0.022);
    f.rotation.set(-0.55 + i * 0.06, 0, side * 0.55);
    g.add(f);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 6, 5), skin);
    tip.position.copy(f.position).add(new THREE.Vector3(side * 0.028, len * 0.42, -0.006));
    g.add(tip);
  }
  // 엄지 (반대쪽에서 감싼다)
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.062, 6), glove);
  thumb.position.set(-side * 0.042, 0.018, 0.02);
  thumb.rotation.set(0.35, 0, -side * 1.15);
  g.add(thumb);

  // 손목·팔뚝 (화면 아래로 빠진다)
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.16, 8), glove);
  wrist.position.set(0, -0.10, 0.05);
  wrist.rotation.set(0.32, 0, 0);
  g.add(wrist);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.28, 8), sleeveMat);
  sleeve.position.set(side * 0.02, -0.26, 0.12);
  sleeve.rotation.set(0.30, 0, side * 0.10);
  g.add(sleeve);
  return g;
}

export class FishHoldView {
  constructor(camera) {
    this.camera = camera;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.basePos = new THREE.Vector3(0, -0.30, -1.05);
    this.group.position.copy(this.basePos);
    this.group.rotation.set(0.04, 0, 0);
    camera.add(this.group);

    this.hands = new THREE.Group();
    this.left = makeHand({ side: -1 });
    this.right = makeHand({ side: 1 });
    this.hands.add(this.left, this.right);
    this.group.add(this.hands);

    this.fishPivot = new THREE.Group();
    this.group.add(this.fishPivot);

    this.fish = null;
    this.def = null;
    this.cm = 0;
    this.big = false;
    this.flap = 1;
    this.t = 0;
    this.visible = false;
    this.setHolds(0.2);
  }

  setHolds(spread) {
    this.left.position.set(-spread, -0.055, 0.05);
    this.right.position.set(spread, -0.055, 0.05);
    this.left.rotation.set(0.05, 0, -0.12);
    this.right.rotation.set(0.05, 0, 0.12);
  }

  get holding() { return this.visible; }

  /** @param {object} def 물고기 정의 @param {number} cm 길이 */
  show(def, cm) {
    this.hide();
    if (!def) return null;
    this.def = def;
    this.cm = cm || 0;
    const t = Math.min(1, this.cm / Math.max(1, def.maxCm));
    this.big = def.maxCm >= 100;
    // 작은 어종도 손에 또렷하게, 대어는 두 손 가득 묵직하게
    let s = 0.52 + t * 0.3;
    if (def.maxCm <= 40) s = 0.64 + t * 0.22;
    if (this.big) s = 0.58 + t * 0.46;

    const g = buildFish(def);
    g.scale.setScalar(s);
    // 옆면이 보이게, 머리는 왼쪽으로
    g.rotation.y = Math.PI;
    this.fishPivot.add(g);
    this.fish = g;
    this.flap = this.big ? 0.62 : 1;

    const spread = 0.17 + Math.min(0.16, t * 0.18) + (this.big ? 0.05 : 0);
    this.setHolds(spread);
    this.fishPivot.position.set(0, this.big ? 0.02 : 0.0, 0);
    this.group.position.copy(this.basePos);
    this.group.position.y += this.big ? -0.02 : 0;

    this.t = 0;
    this.visible = true;
    this.group.visible = true;
    return g;
  }

  hide() {
    if (this.fish) {
      // 재질만 정리한다 (지오메트리·텍스처는 공유 캐시라 남겨 둔다)
      this.fish.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if (m && m.dispose && !m.userData?.shared) m.dispose();
      });
      this.fishPivot.remove(this.fish);
      this.fish = null;
    }
    this.visible = false;
    this.group.visible = false;
  }

  update(dt, t) {
    if (!this.visible || !this.fish) return;
    this.t += dt;
    const p = this.t;
    const k = this.flap;
    // 물고기 몸통·꼬리 파닥임 + 손이 살짝 오르내림
    this.fish.rotation.z = -0.10 + Math.sin(p * 7.4) * 0.055 * k + Math.sin(p * 1.7) * 0.02;
    this.fish.rotation.x = Math.sin(p * 2.1) * 0.035 * k;
    this.fish.rotation.y = Math.PI + Math.sin(p * 3.1) * 0.06 * k;
    this.fishPivot.position.y = Math.sin(p * 2.0) * (this.big ? 0.012 : 0.02);
    this.group.position.y = this.basePos.y + Math.sin(p * 1.6) * (this.big ? 0.005 : 0.009);
    this.group.rotation.x = 0.04 + Math.sin(p * 1.1) * 0.008;
    this.hands.position.y = Math.sin(p * 1.9 + 0.6) * 0.004;
    // 지느러미·꼬리 스스로 움직임
    if (this.fish.userData.update) this.fish.userData.update(t);
  }
}
