// 🏝️ 자동차·보트 운전 — 지형/물/건물 충돌과 승하차 지점
import * as THREE from '../vendor/three.module.js';
import { groundHeightAt, heightAt, waterDepth, WORLD_SIZE } from './world.js';

const HALF = WORLD_SIZE / 2;

export class Vehicle {
  constructor({ kind, id, def, model, x = 0, z = 0, yaw = 0 }) {
    this.kind = kind;              // 'car' | 'boat'
    this.id = id;
    this.def = def;
    this.model = model;
    this.pos = new THREE.Vector3(x, 0, z);
    this.yaw = yaw;
    this.speed = 0;
    this.steer = 0;
    this.t = 0;
    this.pos.y = kind === 'boat' ? 0.5 : groundHeightAt(x, z);
    this.syncModel();
  }

  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  maxSpeed() { return this.def.speed || 18; }

  canMoveTo(x, z) {
    if (Math.abs(x) > HALF - 12 || Math.abs(z) > HALF - 12) return false;
    if (this.kind === 'boat') return heightAt(x, z) < -0.45;
    return groundHeightAt(x, z) > -0.35;
  }

  update(dt, input = {}, colliders = []) {
    dt = Math.min(0.1, Math.max(0, dt));
    this.t += dt;
    const throttle = Math.max(-1, Math.min(1, input.throttle || 0));
    const steer = Math.max(-1, Math.min(1, input.steer || 0));
    const max = this.maxSpeed();
    const accel = this.def.accel || 8;

    if (this.kind === 'car') {
      if (throttle > 0.02) {
        this.speed += accel * throttle * dt;
      } else if (throttle < -0.02) {
        if (this.speed > 0.4) this.speed -= Math.min(this.speed, 26 * dt);
        else this.speed -= accel * 0.55 * -throttle * dt;
      } else {
        this.speed -= this.speed * Math.min(1, 1.1 * dt);
        if (Math.abs(this.speed) < 0.05) this.speed = 0;
      }
      this.speed = Math.max(-max * 0.35, Math.min(max, this.speed));
      const grip = Math.min(1, Math.abs(this.speed) / 3);
      // 추적 카메라 기준: +steer(오른쪽)는 화면 오른쪽, 즉 월드 -X 쪽으로 회전해야 한다
      this.yaw -= steer * 1.55 * grip * dt * Math.sign(this.speed || 1);
    } else {
      // 보트는 관성이 크다
      if (throttle > 0.02) this.speed += accel * throttle * dt;
      else if (throttle < -0.02) this.speed += accel * 0.45 * throttle * dt;
      else this.speed -= this.speed * Math.min(1, 0.55 * dt);
      this.speed = Math.max(-max * 0.3, Math.min(max, this.speed));
      const grip = Math.min(1, Math.abs(this.speed) / 4.5);
      // 차와 같은 부호 규칙(오른쪽 조향 = 화면 오른쪽 회전)
      this.yaw -= steer * 0.95 * grip * dt * Math.sign(this.speed || 1);
    }

    if (Math.abs(this.speed) > 0.01) {
      const nx = this.pos.x + Math.sin(this.yaw) * this.speed * dt;
      const nz = this.pos.z + Math.cos(this.yaw) * this.speed * dt;
      let blocked = !this.canMoveTo(nx, nz);
      if (!blocked) {
        for (const c of colliders) {
          if (this.kind === 'boat') continue;
          // 내가 타고 있는 차의 주차 충돌체는 무시
          if (Math.hypot(this.pos.x - c.x, this.pos.z - c.z) < 4.5) continue;
          const r = (c.r || 1) + 1.6;
          if (Math.hypot(nx - c.x, nz - c.z) < r) { blocked = true; break; }
        }
      }
      if (blocked) {
        this.speed *= -0.18;
        if (Math.abs(this.speed) < 0.4) this.speed = 0;
      } else {
        this.pos.x = nx; this.pos.z = nz;
      }
    }

    this.pos.y = this.kind === 'boat'
      ? 0.5 + Math.sin(this.t * 1.5) * 0.05
      : groundHeightAt(this.pos.x, this.pos.z);
    this.syncModel();
  }

  syncModel() {
    if (!this.model) return;
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.yaw;
    if (this.kind === 'boat') {
      const sp = Math.abs(this.speed);
      this.model.rotation.z = Math.sin(this.t * 0.9) * (0.025 + Math.min(0.03, sp * 0.002)) + this.steer * Math.min(0.10, sp * 0.01);
      this.model.rotation.x = Math.sin(this.t * 1.2 + 1) * 0.012 - Math.min(0.05, sp * 0.004);
      const flag = this.model.userData.flag;
      if (flag) flag.rotation.y = Math.sin(this.t * 3) * 0.25;
    } else {
      const wheels = this.model.userData.wheels || [];
      for (const w of wheels) w.rotation.x += this.speed * 0.035;
      const front = this.model.userData.frontWheels || [];
      for (const w of front) w.rotation.y = -this.steer * 0.48;
    }
  }

  // 내릴 자리 (왼쪽, 막히면 오른쪽, 그래도 막히면 뒤)
  exitPoint(colliders = []) {
    const cands = [
      [this.pos.x - Math.cos(this.yaw) * 2.4, this.pos.z + Math.sin(this.yaw) * 2.4],
      [this.pos.x + Math.cos(this.yaw) * 2.4, this.pos.z - Math.sin(this.yaw) * 2.4],
      [this.pos.x - Math.sin(this.yaw) * 3.0, this.pos.z - Math.cos(this.yaw) * 3.0],
    ];
    for (const [x, z] of cands) {
      const g = groundHeightAt(x, z);
      if (g > -1.0) {
        let ok = true;
        for (const c of colliders) {
          if (Math.hypot(x - c.x, z - c.z) < (c.r || 1) + 0.5) { ok = false; break; }
        }
        if (ok) return { x, z };
      }
    }
    return { x: this.pos.x + 2, z: this.pos.z + 2 };
  }

  speedKmh() { return Math.abs(this.speed) * 3.6; }
}

export function makeVehicle(kind, def, model, x, z, yaw) {
  return new Vehicle({ kind, id: def.id, def, model, x, z, yaw });
}
