// 💦 파티클·물보라·항적·배기·먼지·발광 입자
import * as THREE from '../vendor/three.module.js';
import { foamTexture, glowTexture, sparkleTexture } from './textures.js';

const _v = new THREE.Vector3();

function makeInst(width, height) {
  const geo = new THREE.PlaneGeometry(width, height);
  return geo;
}

export class VFX {
  constructor(scene, { isMobile = false } = {}) {
    this.scene = scene;
    this.isMobile = isMobile;
    this.time = 0;

    /* 물방울 (3D 구) — 하늘로 튀는 물보라 */
    const dropMax = isMobile ? 90 : 160;
    const dropGeo = new THREE.SphereGeometry(0.055, 5, 4);
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0xe8fbff, emissive: 0x7fd8ea, emissiveIntensity: 0.35,
      roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.85,
    });
    this.drops = new THREE.InstancedMesh(dropGeo, dropMat, dropMax);
    this.drops.frustumCulled = false;
    this.drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dropState = [];
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < dropMax; i++) {
      this.drops.setMatrixAt(i, hide);
      this.dropState.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 1 });
    }
    this.drops.instanceMatrix.needsUpdate = true;
    scene.add(this.drops);

    /* 포말 (평면 빌보드) */
    const puffMax = isMobile ? 60 : 110;
    const puffGeo = makeInst(1.4, 1.4);
    const foam = foamTexture();
    const puffMat = new THREE.MeshBasicMaterial({
      map: foam, transparent: true, opacity: 0.7, depthWrite: false, color: 0xeafcff,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.puffs = new THREE.InstancedMesh(puffGeo, puffMat, puffMax);
    this.puffs.frustumCulled = false;
    this.puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.puffState = [];
    for (let i = 0; i < puffMax; i++) {
      this.puffs.setMatrixAt(i, hide);
      this.puffState.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 1, grow: 1, rot: Math.random() * 6.28 });
    }
    this.puffs.instanceMatrix.needsUpdate = true;
    scene.add(this.puffs);

    /* 물결 링 */
    const ringMax = 26;
    const ringGeo = new THREE.RingGeometry(0.55, 0.72, 22);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rings = new THREE.InstancedMesh(ringGeo, ringMat, ringMax);
    this.rings.frustumCulled = false;
    this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ringState = [];
    for (let i = 0; i < ringMax; i++) {
      this.rings.setMatrixAt(i, hide);
      this.ringState.push({ life: 0, max: 1, pos: new THREE.Vector3(), size: 1, grow: 4 });
    }
    this.rings.instanceMatrix.needsUpdate = true;
    scene.add(this.rings);

    /* 항적 (배 뒤 물거품) */
    const wakeMax = isMobile ? 70 : 120;
    const wakeGeo = makeInst(1, 1);
    wakeGeo.rotateX(-Math.PI / 2);
    const wakeMat = new THREE.MeshBasicMaterial({
      map: foam, transparent: true, opacity: 0.55, depthWrite: false, color: 0xf2feff,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.wake = new THREE.InstancedMesh(wakeGeo, wakeMat, wakeMax);
    this.wake.frustumCulled = false;
    this.wake.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.wakeState = [];
    for (let i = 0; i < wakeMax; i++) {
      this.wake.setMatrixAt(i, hide);
      this.wakeState.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 1, rot: 0 });
    }
    this.wake.instanceMatrix.needsUpdate = true;
    scene.add(this.wake);

    /* 연기·먼지 */
    const smokeMax = isMobile ? 40 : 70;
    const smokeGeo = makeInst(1, 1);
    const glow = glowTexture();
    this.smokeMat = new THREE.MeshBasicMaterial({
      map: glow, transparent: true, opacity: 0.30, depthWrite: false, color: 0xd8d2c4,
      blending: THREE.NormalBlending,
    });
    this.smoke = new THREE.InstancedMesh(smokeGeo, this.smokeMat, smokeMax);
    this.smoke.frustumCulled = false;
    this.smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.smokeState = [];
    for (let i = 0; i < smokeMax; i++) {
      this.smoke.setMatrixAt(i, hide);
      this.smokeState.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 1, grow: 2 });
    }
    this.smoke.instanceMatrix.needsUpdate = true;
    scene.add(this.smoke);

    /* 심해 발광 플랑크톤 */
    const plankCount = isMobile ? 90 : 160;
    const ppos = new Float32Array(plankCount * 3);
    for (let i = 0; i < plankCount; i++) {
      ppos[i * 3] = (Math.random() - 0.5) * 60;
      ppos[i * 3 + 1] = -0.2 - Math.random() * 8;
      ppos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
    this.plankton = new THREE.Points(pgeo, new THREE.PointsMaterial({
      color: 0x7fe8ff, size: 0.13, transparent: true, opacity: 0, map: glow,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.plankton.frustumCulled = false;
    scene.add(this.plankton);
    this.planktonCount = plankCount;

    /* 늪 반딧불 */
    const flyCount = isMobile ? 50 : 90;
    const fpos = new Float32Array(flyCount * 3);
    for (let i = 0; i < flyCount; i++) {
      fpos[i * 3] = (Math.random() - 0.5) * 40;
      fpos[i * 3 + 1] = 0.6 + Math.random() * 3.5;
      fpos[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    this.fireflies = new THREE.Points(fgeo, new THREE.PointsMaterial({
      color: 0xffe9a0, size: 0.16, transparent: true, opacity: 0, map: glow,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.fireflies.frustumCulled = false;
    scene.add(this.fireflies);
    this.flyCount = flyCount;

    this._hide = hide;
    this._dummy = new THREE.Object3D();
    this._wakeTimer = 0;
    this._exhaustTimer = 0;
    this._dustTimer = 0;
    this.level = { deep: 0, swamp: 0 };
  }

  /* ── 물보라 ── */
  splash(x, y, z, { power = 1, color = null } = {}) {
    const n = Math.round(8 + power * (this.isMobile ? 14 : 22));
    for (let i = 0; i < n; i++) {
      const s = this.dropState.find((d) => d.life <= 0);
      if (!s) break;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 1.9) * power;
      s.max = 0.55 + Math.random() * 0.7;
      s.life = s.max;
      s.pos.set(x + Math.cos(a) * 0.2, y + 0.02, z + Math.sin(a) * 0.2);
      s.vel.set(Math.cos(a) * sp * 0.6, 1.4 + Math.random() * 2.6 * power, Math.sin(a) * sp * 0.6);
      s.size = 0.5 + Math.random() * 1.1 * power;
    }
    this.ring(x, y, z, 0.5 + power * 0.9);
    for (let i = 0; i < Math.round(2 + power * 4); i++) {
      const p = this.puffState.find((d) => d.life <= 0);
      if (!p) break;
      p.max = 0.5 + Math.random() * 0.55;
      p.life = p.max;
      p.pos.set(x + (Math.random() - 0.5) * 0.9, y + 0.03, z + (Math.random() - 0.5) * 0.9);
      p.vel.set((Math.random() - 0.5) * 0.6, 0.12 + Math.random() * 0.25, (Math.random() - 0.5) * 0.6);
      p.size = 0.7 + Math.random() * 0.7 * power;
      p.grow = 1.7 + Math.random() * 1.6;
      p.rot = Math.random() * 6.28;
    }
  }

  ring(x, y, z, size = 1) {
    const r = this.ringState.find((d) => d.life <= 0);
    if (!r) return;
    r.max = 1.25;
    r.life = r.max;
    r.pos.set(x, y + 0.03, z);
    r.size = size;
    r.grow = 3.4 + Math.random() * 2.2;
  }

  /* ── 배 항적·물보라 ── */
  boatWake(stern, bow, speed, t) {
    this._wakeTimer += this._lastDt || 0.016;
    const sp = Math.abs(speed);
    if (sp > 0.6 && this._wakeTimer > 0.075) {
      this._wakeTimer = 0;
      const p = this.wakeState.find((d) => d.life <= 0);
      if (p) {
        const a = Math.random() * Math.PI * 2;
        p.max = 1.5 + Math.random() * 1.3;
        p.life = p.max;
        p.pos.set(stern.x + (Math.random() - 0.5) * 1.4, 0.06, stern.z + (Math.random() - 0.5) * 1.4);
        p.vel.set((Math.random() - 0.5) * 0.5 - Math.sin(stern.yaw) * 0, 0, (Math.random() - 0.5) * 0.5);
        p.size = 0.9 + Math.min(2.2, sp * 0.16);
        p.rot = Math.random() * 6.28;
      }
      if (sp > 5 && Math.random() < 0.7) {
        this.splashAtBow(bow, Math.min(1.4, sp / 12));
      }
    }
    // 보우 스프레이용 링
  }

  splashAtBow(bow, power) {
    const n = this.isMobile ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const s = this.dropState.find((d) => d.life <= 0);
      if (!s) break;
      s.max = 0.5 + Math.random() * 0.4;
      s.life = s.max;
      s.pos.set(bow.x + (Math.random() - 0.5) * 1.2, 0.15, bow.z + (Math.random() - 0.5) * 1.2);
      s.vel.set((Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 1.4 * power, (Math.random() - 0.5) * 1.4);
      s.size = 0.4 + Math.random() * 0.6;
    }
  }

  /* ── 차 배기·먼지 ── */
  carFx(exhaust, speed, onLand, dt) {
    this._exhaustTimer += dt;
    if (this._exhaustTimer > 0.09) {
      this._exhaustTimer = 0;
      const p = this.smokeState.find((d) => d.life <= 0);
      if (p) {
        p.max = 0.8 + Math.random() * 0.5;
        p.life = p.max;
        p.pos.set(exhaust.x + (Math.random() - 0.5) * 0.12, exhaust.y + 0.1, exhaust.z);
        p.vel.set((Math.random() - 0.5) * 0.2, 0.45 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2);
        p.size = 0.22 + Math.random() * 0.2;
        p.grow = 2.4;
      }
    }
    if (onLand && Math.abs(speed) > 3) {
      this._dustTimer += dt;
      if (this._dustTimer > 0.12) {
        this._dustTimer = 0;
        const p = this.smokeState.find((d) => d.life <= 0);
        if (p) {
          p.max = 0.7 + Math.random() * 0.6;
          p.life = p.max;
          p.pos.set(exhaust.x + (Math.random() - 0.5) * 1.4, 0.12, exhaust.z + (Math.random() - 0.5) * 1.4);
          p.vel.set((Math.random() - 0.5) * 0.5, 0.25 + Math.random() * 0.25, (Math.random() - 0.5) * 0.5);
          p.size = 0.35 + Math.random() * 0.35;
          p.grow = 2.2;
        }
      }
    }
  }

  /* ── 발광 입자 (심해 플랑크톤 · 늪 반딧불) ── */
  setAmbient(key, playerPos, camPos) {
    const deepTarget = key === 'deep' ? 1 : (key === 'offshore' ? 0.25 : 0);
    const swampTarget = key === 'swamp' ? 1 : 0;
    this.level.deep += (deepTarget - this.level.deep) * 0.05;
    this.level.swamp += (swampTarget - this.level.swamp) * 0.05;
    this.plankton.material.opacity = this.level.deep * 0.8;
    this.fireflies.material.opacity = this.level.swamp * 0.9;
    const pos = playerPos || camPos;
    if (!pos) return;
    this.plankton.position.set(pos.x, 0, pos.z);
    this.fireflies.position.set(pos.x, 0, pos.z);
  }

  update(dt, t) {
    this._lastDt = dt;
    const d = this._dummy;
    this.time = t;
    // 물방울
    for (let i = 0; i < this.dropState.length; i++) {
      const s = this.dropState[i];
      if (s.life > 0) {
        s.life -= dt;
        s.vel.y -= 12.5 * dt;
        s.pos.addScaledVector(s.vel, dt);
        const k = Math.max(0, s.life / s.max);
        const sc = s.size * (0.4 + k * 0.7);
        d.position.copy(s.pos);
        d.scale.setScalar(sc);
        d.rotation.set(t + i, t * 0.7 + i, 0);
        d.updateMatrix();
        this.drops.setMatrixAt(i, d.matrix);
      } else {
        this.drops.setMatrixAt(i, this._hide);
      }
    }
    this.drops.instanceMatrix.needsUpdate = true;
    // 포말
    for (let i = 0; i < this.puffState.length; i++) {
      const s = this.puffState[i];
      if (s.life > 0) {
        s.life -= dt;
        s.pos.addScaledVector(s.vel, dt);
        const k = Math.max(0, s.life / s.max);
        const sc = s.size * (0.7 + (1 - k) * s.grow);
        d.position.copy(s.pos);
        d.scale.setScalar(sc);
        d.rotation.set(-Math.PI / 2, 0, s.rot);
        d.updateMatrix();
        this.puffs.setMatrixAt(i, d.matrix);
      } else this.puffs.setMatrixAt(i, this._hide);
    }
    this.puffs.instanceMatrix.needsUpdate = true;
    // 링
    for (let i = 0; i < this.ringState.length; i++) {
      const s = this.ringState[i];
      if (s.life > 0) {
        s.life -= dt;
        const k = Math.max(0, s.life / s.max);
        const sc = s.size * (1 + (1 - k) * s.grow);
        d.position.copy(s.pos);
        d.scale.setScalar(sc);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        this.rings.setMatrixAt(i, d.matrix);
      } else this.rings.setMatrixAt(i, this._hide);
    }
    this.rings.instanceMatrix.needsUpdate = true;
    // 항적
    for (let i = 0; i < this.wakeState.length; i++) {
      const s = this.wakeState[i];
      if (s.life > 0) {
        s.life -= dt;
        s.pos.addScaledVector(s.vel, dt);
        const k = Math.max(0, s.life / s.max);
        const sc = s.size * (1 + (1 - k) * 2.2);
        d.position.copy(s.pos);
        d.scale.set(sc, 1, sc);
        d.rotation.set(0, s.rot, 0);
        d.updateMatrix();
        this.wake.setMatrixAt(i, d.matrix);
      } else this.wake.setMatrixAt(i, this._hide);
    }
    this.wake.instanceMatrix.needsUpdate = true;
    // 연기
    for (let i = 0; i < this.smokeState.length; i++) {
      const s = this.smokeState[i];
      if (s.life > 0) {
        s.life -= dt;
        s.pos.addScaledVector(s.vel, dt);
        s.vel.multiplyScalar(1 - dt * 1.2);
        const k = Math.max(0, s.life / s.max);
        const sc = s.size * (1 + (1 - k) * s.grow);
        d.position.copy(s.pos);
        d.scale.setScalar(sc);
        d.updateMatrix();
        this.smoke.setMatrixAt(i, d.matrix);
      } else this.smoke.setMatrixAt(i, this._hide);
    }
    this.smoke.instanceMatrix.needsUpdate = true;
    // 발광 입자 흔들림
    const pp = this.plankton.geometry.attributes.position;
    for (let i = 0; i < this.planktonCount; i++) {
      pp.array[i * 3 + 1] += dt * 0.12 * (0.4 + (i % 5) * 0.12);
      if (pp.array[i * 3 + 1] > 0) pp.array[i * 3 + 1] = -1 - Math.random() * 8;
    }
    pp.needsUpdate = true;
    const ff = this.fireflies.geometry.attributes.position;
    for (let i = 0; i < this.flyCount; i++) {
      ff.array[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.25;
      ff.array[i * 3 + 1] += Math.cos(t * 0.9 + i * 0.7) * dt * 0.18;
      ff.array[i * 3 + 2] += Math.cos(t * 0.5 + i * 1.3) * dt * 0.25;
    }
    ff.needsUpdate = true;
  }
}
