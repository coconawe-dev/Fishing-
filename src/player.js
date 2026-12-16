// 🏝️ 1인칭 플레이어 — 걷기·달리기·점프·시점, 지형/건물/물 충돌
import * as THREE from '../vendor/three.module.js';
import { groundHeightAt, heightAt, WORLD_SIZE } from './world.js';

const HALF = WORLD_SIZE / 2;
export const PLAYER_RADIUS = 0.42;

export class Player {
  constructor({ x = 0, z = 0, yaw = 0 } = {}) {
    this.pos = new THREE.Vector3(x, groundHeightAt(x, z), z);
    this.yaw = yaw;
    this.pitch = -0.04;
    this.vy = 0;
    this.onGround = true;
    this.eyeHeight = 1.68;
    this.camY = this.pos.y + this.eyeHeight;
    this.bobPhase = 0;
    this.bobAmp = 0;
    this.moving = false;
    this.running = false;
    this.speedNow = 0;
    this.walkSpeed = 4.6;
    this.runSpeed = 8.4;
  }

  teleport(x, z, yaw = this.yaw) {
    this.pos.set(x, groundHeightAt(x, z), z);
    this.yaw = yaw;
    this.vy = 0;
    this.onGround = true;
    this.camY = this.pos.y + this.eyeHeight;
    this.bobPhase = 0;
    this.bobAmp = 0;
  }

  eyePos() {
    return new THREE.Vector3(this.pos.x, this.camY, this.pos.z);
  }

  forward() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  canStandAt(x, z, colliders = []) {
    if (Math.abs(x) > HALF - 20 || Math.abs(z) > HALF - 20) return false;
    const g = groundHeightAt(x, z);
    if (g < -1.25) return false;   // 깊은 물에는 걸어 들어갈 수 없다
    for (const c of colliders) {
      if (c.hw != null && c.hd != null) {
        // 회전한 사각형 충돌체 (수조·큰 건물)
        const dx = x - c.x, dz = z - c.z;
        const cos = Math.cos(c.rot || 0), sin = Math.sin(c.rot || 0);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) < c.hw + PLAYER_RADIUS && Math.abs(lz) < c.hd + PLAYER_RADIUS) return false;
        continue;
      }
      if (Math.hypot(x - c.x, z - c.z) < (c.r || 1) + PLAYER_RADIUS) return false;
    }
    return true;
  }

  update(dt, input, colliders = []) {
    dt = Math.min(0.1, Math.max(0, dt));
    // 시점
    const lookX = input.lookX || 0;
    const lookY = input.lookY || 0;
    this.yaw -= lookX * 0.0026;
    this.pitch -= lookY * 0.0024;
    this.pitch = Math.max(-1.3, Math.min(1.25, this.pitch));

    // 이동
    let mx = input.moveX || 0;
    let my = input.moveY || 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const moving = Math.hypot(mx, my) > 0.06;
    this.moving = moving;
    this.running = !!input.run && moving;
    const speed = this.running ? this.runSpeed : this.walkSpeed;

    const fwd = this.forward();
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const vx = (fwd.x * my + right.x * mx) * speed;
    const vz = (fwd.z * my + right.z * mx) * speed;
    this.speedNow = Math.hypot(vx, vz);

    if (moving) {
      const nx = this.pos.x + vx * dt;
      const nz = this.pos.z + vz * dt;
      if (this.canStandAt(nx, nz, colliders)) {
        this.pos.x = nx; this.pos.z = nz;
      } else if (this.canStandAt(nx, this.pos.z, colliders)) {
        this.pos.x = nx;
      } else if (this.canStandAt(this.pos.x, nz, colliders)) {
        this.pos.z = nz;
      } else {
        this.speedNow = 0;
      }
    } else {
      this.speedNow = 0;
    }

    // 수직: 점프·중력·계단
    const ground = groundHeightAt(this.pos.x, this.pos.z);
    if (input.jump && this.onGround) {
      this.vy = 6.2;
      this.onGround = false;
      input.jump = false;
    }
    if (!this.onGround) {
      this.vy -= 18.5 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= ground) {
        this.pos.y = ground;
        this.vy = 0;
        this.onGround = true;
      }
    } else {
      // 경사면을 부드럽게 따라간다
      this.pos.y += (ground - this.pos.y) * Math.min(1, dt * 16);
      if (Math.abs(ground - this.pos.y) > 0.02 && this.vy <= 0) this.pos.y = ground;
    }

    // 카메라 높이·걸음 흔들림
    const targetY = this.pos.y + this.eyeHeight;
    this.camY += (targetY - this.camY) * Math.min(1, dt * 14);
    const wantBob = moving && this.onGround ? (this.running ? 1 : 0.55) : 0;
    this.bobAmp += (wantBob - this.bobAmp) * Math.min(1, dt * 8);
    this.bobPhase += dt * (this.running ? 12 : 8) * (moving ? 1 : 0);
  }

  applyCamera(camera) {
    const bob = Math.sin(this.bobPhase) * 0.035 * this.bobAmp;
    camera.position.set(this.pos.x, this.camY + bob, this.pos.z);
    camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bobPhase * 0.5) * 0.006 * this.bobAmp, 'YXZ');
  }

  // 물가에 서 있는지 (낚시 가능 반경)
  nearWater(radius = 14) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = this.pos.x + Math.cos(a) * radius;
      const z = this.pos.z + Math.sin(a) * radius;
      if (heightAt(x, z) < -0.3) return true;
    }
    return heightAt(this.pos.x, this.pos.z) < -0.3;
  }

  serialize() {
    return { x: +this.pos.x.toFixed(2), y: +this.pos.y.toFixed(2), z: +this.pos.z.toFixed(2), yaw: +this.yaw.toFixed(3), pitch: +this.pitch.toFixed(3) };
  }
}
