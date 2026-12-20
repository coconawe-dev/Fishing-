// 🐟 1인칭 '물고기 들기' 연출 — 장갑 낀 두 손으로 물고기를 들고, 살아 있는 듯 파닥인다.
// 공룡 6종을 들 때는 물고기 폴백(가오리·악어·플레시오)이 아니라 그 공룡의 3D 모델을 손에 들어오게 줄여 든다.
import * as THREE from '../vendor/three.module.js';
import { buildHeldCreature, isDinoDef } from './models.js';
import { isFlyerDino, BIOMES } from './config.js';

const GLOVE_COLOR = 0x2c4a55;
const SKIN_COLOR = 0xc79a6b;
const SLEEVE_COLOR = 0x2f6d86;

function makeHand({ side = 1 } = {}) {
  const g = new THREE.Group();
  const glove = new THREE.MeshStandardMaterial({ color: GLOVE_COLOR, roughness: 0.75, metalness: 0.04 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN_COLOR, roughness: 0.82 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: SLEEVE_COLOR, roughness: 0.92 });

  // 손바닥 — 물고기 배를 받치는 모양
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), glove);
  palm.scale.set(1.35, 0.85, 1.7);
  palm.rotation.z = -side * 0.3;
  g.add(palm);

  // 물고기 옆을 감싸는 손가락 4개 (손등이 화면 쪽으로)
  for (let i = 0; i < 4; i++) {
    const len = 0.088 - Math.abs(i - 1.5) * 0.009;
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.014, len, 6), glove);
    f.position.set(side * (0.022 - i * 0.005), 0.05 + i * 0.002, -0.04 + i * 0.027);
    f.rotation.set(-0.62 + i * 0.07, 0, side * 0.6);
    g.add(f);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 6, 5), skin);
    tip.position.copy(f.position).add(new THREE.Vector3(side * 0.034, len * 0.48, -0.008));
    g.add(tip);
  }
  // 엄지 — 반대쪽에서 감싼다
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.075, 6), glove);
  thumb.position.set(-side * 0.052, 0.028, 0.034);
  thumb.rotation.set(0.4, 0, -side * 1.15);
  g.add(thumb);

  // 손목·팔뚝 (화면 아래로 빠진다)
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.18, 8), glove);
  wrist.position.set(0, -0.12, 0.06);
  wrist.rotation.set(0.34, 0, 0);
  g.add(wrist);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.085, 0.34, 8), sleeveMat);
  sleeve.position.set(side * 0.024, -0.32, 0.15);
  sleeve.rotation.set(0.32, 0, side * 0.10);
  g.add(sleeve);
  return g;
}

export class FishHoldView {
  constructor(camera) {
    this.camera = camera;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.basePos = new THREE.Vector3(0.02, -0.26, -1.25);
    this.group.position.copy(this.basePos);
    this.group.rotation.set(0.03, 0, 0);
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
    this.kind = 'fish';
    this.baseYaw = Math.PI;
    this.basePitch = 0;
    this.baseRoll = -0.08;
    this.baseLift = -0.01;
    this.t = 0;
    this.visible = false;
    this.setHolds(0.16);
  }

  setHolds(spread) {
    this.left.position.set(-spread, -0.085, 0.045);
    this.right.position.set(spread, -0.085, 0.045);
    this.left.rotation.set(0.06, 0, -0.16);
    this.right.rotation.set(0.06, 0, 0.16);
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
    // 손에 쥔 크기: 화면을 가리지 않으면서 색·무늬가 또렷하게 보이는 정도
    let s = 0.4 + t * 0.2;
    if (def.maxCm <= 40) s = 0.42 + t * 0.18;    // 작은 어종도 손에 꽉 차게
    if (this.big) s = 0.5 + t * 0.35;            // 대어는 두 손 가득 묵직하게
    // 새 3세계(천공의 성운) 물고기는 1·2세계보다 한 체급 더 크고 웅장하게 들린다 (화면을 가리지 않는 범위)
    const realm4 = !!(def.biome && BIOMES[def.biome] && BIOMES[def.biome].realm === 'realm4');
    if (realm4 && !isDinoDef(def)) s = Math.min(0.96, s * 1.24 + 0.035);

    const dino = isDinoDef(def);
    const flyer = isFlyerDino(def);
    const g = buildHeldCreature(def, { hiRes: true });
    // 꽃게는 옆모습보다 등을 보이게 들고, 두 손에 들어오게 조금 작게 잡는다
    this.kind = dino ? 'dino' : ((def.model && def.model.kind) || 'fish');
    let spread;
    if (dino) {
      // 공룡은 최대 크기 1 로 정규화된 모델 — 거대한 종도 두 손 위 미니어처처럼 작게 든다
      s = 0.48 + t * 0.18;
      if (flyer) s *= 1.18;   // 날개를 편 익룡은 두 손 위에서 날개폭이 살짝 크게 보이도록
      else s *= 0.9 + Math.min(0.16, Math.max(0, ((def.scale || 1.5) - 1.25) * 0.14));
      this.baseYaw = flyer ? -0.42 : Math.PI;   // 네·두 발 공룡은 옆모습(머리 왼쪽), 익룡은 날개를 펼친 정면
      this.basePitch = 0;
      this.baseRoll = flyer ? 0.04 : -0.05;
      const bodyW = (g.userData.size ? g.userData.size.z : 0.25) * s;
      spread = flyer ? 0.10 : Math.min(0.24, Math.max(0.10, 0.085 + bodyW * 0.5));
    } else if (this.kind === 'crab') {
      s *= 0.70;
      this.baseYaw = -Math.PI * 0.36;
      this.basePitch = 0;
      this.baseRoll = 0;
      spread = 0.11 + Math.min(0.14, t * 0.14) + (this.big ? 0.05 : 0);
    } else {
      this.baseYaw = Math.PI;
      this.basePitch = 0;
      this.baseRoll = -0.08;
      spread = 0.11 + Math.min(0.14, t * 0.14) + (this.big ? 0.05 : 0);
    }
    g.scale.setScalar(s);
    // 옆면이 보이게, 머리는 왼쪽으로 살짝 위로
    g.rotation.set(this.basePitch, this.baseYaw, this.baseRoll);
    // 꽃게는 갑각 윗면이 보이도록 손목을 살짝 기울인다
    this.fishPivot.rotation.x = this.kind === 'crab' ? 0.40 : (dino ? 0.06 : 0);
    this.fishPivot.add(g);
    this.fish = g;
    this.flap = this.kind === 'crab' ? 0.35 : (dino ? 0.30 : (this.big ? 0.62 : 1));
    // 꽃게는 납작해서 화면 아래로 가라앉는다 → 들고 있는 위치를 조금 올린다
    this.baseLift = this.kind === 'crab' ? 0.30 : (dino ? -0.02 : (this.big ? 0.0 : -0.01));

    this.setHolds(spread);
    this.fishPivot.position.set(0, this.baseLift, 0);
    this.group.position.copy(this.basePos);
    this.hands.scale.setScalar(this.big ? 1.12 : 1);

    this.t = 0;
    this.visible = true;
    this.group.visible = true;
    return g;
  }

  hide() {
    if (this.fish) {
      // 재질과 들기용 고해상도 텍스처만 정리한다 (공유 지오메트리·기본 텍스처는 남겨 둔다)
      this.fish.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          for (const k of ['map', 'emissiveMap']) {
            const tx = m[k];
            if (tx && tx.userData && tx.userData.ephemeral) tx.dispose();
          }
          if (m.dispose && !(m.userData && m.userData.shared)) m.dispose();
        }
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
    // 몸통·꼬리 파닥임 + 손이 살짝 오르내림 (꽃게는 몸을 휘지 않고 집게·다리만 움직인다)
    this.fish.rotation.z = (this.baseRoll ?? -0.08) + Math.sin(p * 7.4) * 0.05 * k + Math.sin(p * 1.7) * 0.018;
    this.fish.rotation.x = (this.basePitch ?? 0) + Math.sin(p * 2.1) * 0.03 * k;
    this.fish.rotation.y = (this.baseYaw ?? Math.PI) + Math.sin(p * 3.1) * 0.05 * k;
    this.fishPivot.position.y = (this.baseLift ?? (this.big ? 0.0 : -0.01)) + Math.sin(p * 2.0) * (this.big ? 0.01 : 0.016);
    this.group.position.y = this.basePos.y + Math.sin(p * 1.6) * (this.big ? 0.004 : 0.008);
    this.group.rotation.x = 0.03 + Math.sin(p * 1.1) * 0.007;
    this.hands.position.y = Math.sin(p * 1.9 + 0.6) * 0.004;
    // 지느러미·꼬리 스스로 움직임
    if (this.fish.userData.update) this.fish.userData.update(t);
  }
}
