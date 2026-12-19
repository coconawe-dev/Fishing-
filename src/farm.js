// 🦖 선사시대 공룡 농장 (3세계 · 1세계 공용) — 울타리 방목장·간판·여물통·방목 중인 공룡
// 두 세계의 농장이 같은 save.dinoFarm 목록을 공유한다. 멀리 있거나 시야 밖이면 렌더링·업데이트를 건너뛴다.
import * as THREE from '../vendor/three.module.js';
import { DINOSAUR_BY_ID, isFlyerDino } from './config.js';
import { buildDino } from './models.js';
import { buildSignpost } from './props.js';
import { mergeStatic, collapseStatic } from './optimize.js';

export const FARM_FENCE_R = 44;          // 울타리 반지름 — 34종이 여유롭게 뛰놀 넓이
export const FARM_DINO_CULL = 135;       // 이 거리(플레이어 기준)보다 먼 공룡은 그리지 않는다
export const FARM_GROUP_CULL = 200;      // 농장 전체가 이보다 멀면 통째로 숨긴다
export const FARM_LOD_DIST = 48;         // 이보다 먼 공룡은 정적 1~2 draw call LOD로 그린다 (모양·삼각형은 그대로)

export function buildDinoFarm({ name = 'dinoFarm', x, z, fenceR = FARM_FENCE_R, heightAt, shadows = true }) {
  const FK = { x, z };
  const group = new THREE.Group();
  group.name = name;

  /* ── 울타리 — 기둥 52개 + 가로 난간 두 줄, 동쪽(+x) 입구는 비워 둔다 ── */
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.85 });
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'dinoFarm';
  const colliders = [];
  const POSTS = 52;
  const GATE_A = 0.14;
  for (let i = 0; i < POSTS; i++) {
    const a = (i / POSTS) * Math.PI * 2;
    if (Math.abs(a < Math.PI ? a : a - Math.PI * 2) < GATE_A) continue;
    const px = FK.x + Math.cos(a) * fenceR, pz = FK.z + Math.sin(a) * fenceR;
    const gy = heightAt(px, pz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 2.6, 6), fenceMat);
    post.position.set(px, gy + 1.3, pz);
    post.castShadow = shadows; fenceGroup.add(post);
    colliders.push({ x: px, z: pz, r: 0.75 });
    const a2 = ((i + 1) / POSTS) * Math.PI * 2;
    if (!(Math.abs(a2 < Math.PI ? a2 : a2 - Math.PI * 2) < GATE_A)) {
      const qx = FK.x + Math.cos(a2) * fenceR, qz = FK.z + Math.sin(a2) * fenceR;
      const mx = (px + qx) / 2, mz = (pz + qz) / 2, len = Math.hypot(qx - px, qz - pz);
      const ang = Math.atan2(-(qz - pz), qx - px);
      for (const ry of [1.05, 1.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.12, 0.15, 0.1), fenceMat);
        rail.position.set(mx, gy + ry, mz);
        rail.rotation.y = ang;
        rail.castShadow = shadows; fenceGroup.add(rail);
      }
    }
  }
  // 입구 기둥(기둥 머리 장식)
  for (const s of [-1, 1]) {
    const a = s * GATE_A;
    const px = FK.x + Math.cos(a) * fenceR, pz = FK.z + Math.sin(a) * fenceR;
    const gy = heightAt(px, pz);
    const big = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 3.4, 6), fenceMat);
    big.position.set(px, gy + 1.7, pz); big.castShadow = shadows; fenceGroup.add(big);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xc88a3a }));
    cap.position.set(px, gy + 3.6, pz); fenceGroup.add(cap);
  }
  // 간판 — 입구 동쪽(+x)에서 오는 길 손님이 글씨를 읽는다
  const signX = FK.x + fenceR + 3.2, signZ = FK.z + 11;
  const farmSign = buildSignpost('공룡 농장', '덫으로 잡은 공룡을 방목하는 울타리 목장', '🦖');
  farmSign.position.set(signX, heightAt(signX, signZ) + 0.02, signZ);
  farmSign.rotation.y = 1.15;
  fenceGroup.add(farmSign);
  // 여물통·건초 더미·물통
  const troughMat = new THREE.MeshStandardMaterial({ color: 0x9a7a4a, roughness: 0.85 });
  const trough = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 1.3), troughMat);
  trough.position.set(FK.x + 10, heightAt(FK.x + 10, FK.z - 6) + 0.35, FK.z - 6); trough.castShadow = shadows; fenceGroup.add(trough);
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xe0c060, roughness: 0.9 });
  for (const [hx, hz, hr] of [[FK.x + 4.5, FK.z - 10, 1.15], [FK.x + 1.5, FK.z - 11.5, 0.8], [FK.x - 18, FK.z + 15, 1.0], [FK.x - 26, FK.z - 12, 0.9]]) {
    const hay = new THREE.Mesh(new THREE.ConeGeometry(hr, hr * 1.5, 8), hayMat);
    hay.position.set(hx, heightAt(hx, hz) + hr * 0.7, hz); hay.castShadow = shadows; fenceGroup.add(hay);
  }
  const waterTrough = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 1.4), new THREE.MeshStandardMaterial({ color: 0x5a8a9a, roughness: 0.3, metalness: 0.2 }));
  waterTrough.position.set(FK.x - 12, heightAt(FK.x - 12, FK.z + 7) + 0.25, FK.z + 7); fenceGroup.add(waterTrough);
  colliders.push({ x: FK.x + 10, z: FK.z - 6, r: 2.0 }, { x: FK.x - 12, z: FK.z + 7, r: 1.7 });
  const farmLight = new THREE.PointLight(0xffe0a0, 1.4, 90, 1.6);
  farmLight.position.set(FK.x + 2, heightAt(FK.x, FK.z) + 5, FK.z);
  fenceGroup.add(farmLight);
  // 울타리·간판·여물통은 정적 → 재질별로 병합해 draw call을 줄인다
  mergeStatic(fenceGroup);
  group.add(fenceGroup);

  /* ── 방목 중인 공룡 ── */
  const farmGroup = new THREE.Group();
  farmGroup.name = 'farmDinos';
  group.add(farmGroup);
  const farmDinos = new Map();
  let farmSeq = 0, farmLastT = 0, farmFeedUntil = -1;
  const FEED_PT = { x: FK.x + 10, z: FK.z - 6 };

  const api = {
    group, fenceGroup, farmGroup, farmDinos, farmPoint: FEED_PT, colliders, farmLight,
    center: FK, fenceR,
    _list: [], _dirty: false, _built: false,
    // lazy: 아직 한 번도 모델을 만들지 않았을 때는 가까이 왔을 때만 만든다 (부팅·세계 전환 부담↓)
    syncFarm(list = [], { lazy = false } = {}) {
      api._list = list;
      if (lazy && !api._built) { api._dirty = true; return; }
      api._apply(list);
    },
    _apply(list = []) {
      const sig = list.map((it) => `${it.id}:${Math.round(it.cm)}:${Math.round(it.kg)}`).join('|');
      if (api._farmSig === sig) { api._dirty = false; return; }
      api._built = true; api._dirty = false;
      api._farmSig = sig;
      for (const d of farmDinos.values()) {
        farmGroup.remove(d.group);
        // 모델 지오메트리는 모델마다 따로 만들어지므로 제거 시 정리한다
        d.group.traverse((o) => { if (o.isMesh && o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose(); });
        if (d.lod) {
          farmGroup.remove(d.lod);
          d.lod.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
        }
      }
      farmDinos.clear();
      list.forEach((it, i) => {
        const def = DINOSAUR_BY_ID[it.id];
        if (!def) return;
        const model = buildDino(def);
        const sc = (def.scale || 1) * 1.15;
        model.scale.setScalar(sc);
        // 황금각으로 넓어진 울타리 안에 고르게 펼쳐 놓는다 — 34종이 한곳에 몰리지 않게
        const a = i * 2.399963 + 0.5;
        const rad = Math.min(fenceR - 8, 6 + Math.sqrt(i + 0.4) * 5.4);
        const dx = FK.x + Math.cos(a) * rad, dz = FK.z + Math.sin(a) * rad;
        model.position.set(dx, heightAt(dx, dz) + 0.05, dz);
        model.rotation.y = a + Math.PI;
        farmGroup.add(model);
        const flying = isFlyerDino(def);
        farmDinos.set('f' + (++farmSeq), {
          id: 'f' + farmSeq, def, group: model, x: dx, z: dz, hx: dx, hz: dz,
          tx: dx + (Math.random() - 0.5) * 8, tz: dz + (Math.random() - 0.5) * 8,
          speed: flying ? 3.2 : (def.dinoKind === 'brachio' ? 0.7 : 1.4 + (i % 3) * 0.35), phase: i * 1.7, flying, eating: 0,
          lod: null,
        });
      });
    },
    triggerFarmFeed(t = farmLastT) { farmFeedUntil = t + 14; },
    update(t, dt, playerPos = null) {
      farmLastT = t;
      // 거리 컬링 — 농장이 멀면 통째로, 조금 가까워지면 공룡별로 숨긴다
      const dCenter = playerPos ? Math.hypot(playerPos.x - FK.x, playerPos.z - FK.z) : 0;
      if (playerPos && dCenter > FARM_GROUP_CULL + fenceR) {
        if (farmGroup.visible) farmGroup.visible = false;
        return;
      }
      // 가까이 오면 아직 안 만든(또는 바뀐) 공룡 모델을 만든다
      if (api._dirty && playerPos && dCenter < FARM_GROUP_CULL + fenceR) api._apply(api._list);
      if (!farmGroup.visible) farmGroup.visible = true;
      farmLight.intensity = 1.25 + Math.sin(t * 1.3) * 0.2;
      const feeding = t < farmFeedUntil;
      for (const d of farmDinos.values()) {
        let pd = 0;
        if (playerPos) {
          pd = Math.hypot(d.group.position.x - playerPos.x, d.group.position.z - playerPos.z);
          const near = pd < FARM_DINO_CULL;
          if (!near) {
            if (d.group.visible) d.group.visible = false;
            if (d.lod && d.lod.visible) d.lod.visible = false;
            continue;
          }
        }
        let gx, gz;
        if (feeding) {
          const idx = (d.phase * 10) % 5;
          gx = FEED_PT.x - 2.5 + idx; gz = FEED_PT.z + ((idx % 2) ? 2.2 : -2.2);
        } else { gx = d.tx; gz = d.tz; }
        const dx = gx - d.group.position.x, dz = gz - d.group.position.z;
        const gd = Math.hypot(dx, dz) || 1;
        if (feeding && gd < 2.0) {
          d.eating = 1;
          d.group.rotation.x = 0.18 + Math.sin(t * 5 + d.phase) * 0.1;
        } else {
          d.eating = 0;
          d.group.rotation.x = 0;
          const sp = d.speed * (feeding ? 1.6 : 0.7);
          const step = Math.min(gd, sp * dt);
          d.group.position.x += (dx / gd) * step;
          d.group.position.z += (dz / gd) * step;
          d.group.rotation.y = Math.atan2(dx, dz);
          if (!feeding && gd < 0.7) {
            const a = Math.random() * Math.PI * 2, rad = Math.random() * (fenceR - 6);
            d.tx = FK.x + Math.cos(a) * rad; d.tz = FK.z + Math.sin(a) * rad;
          }
        }
        // 울타리 밖으로 나가지 않게 안쪽으로 제한
        const ex = d.group.position.x - FK.x, ez = d.group.position.z - FK.z;
        const er = Math.hypot(ex, ez);
        if (er > fenceR - 3) {
          d.group.position.x = FK.x + (ex / er) * (fenceR - 3);
          d.group.position.z = FK.z + (ez / er) * (fenceR - 3);
        }
        const gy = heightAt(d.group.position.x, d.group.position.z);
        d.group.position.y = (d.flying ? gy + 3.2 + Math.sin(t * 1.6 + d.phase) * 0.5 : gy + 0.05 + Math.abs(Math.sin(t * (d.speed * 2.4) + d.phase)) * 0.07);
        // 원거리 LOD — 멀리 선 공룡은 지금 자세를 굳힌 정적 메시 1~2개로 그려 draw call·그림자 부담을 줄인다
        const useLod = !!playerPos && pd >= FARM_LOD_DIST;
        if (useLod) {
          if (!d.lod) { d.lod = collapseStatic(d.group); farmGroup.add(d.lod); }
          d.lod.position.copy(d.group.position);
          d.lod.rotation.copy(d.group.rotation);
          d.lod.visible = true;
          d.group.visible = false;
        } else {
          if (d.lod) d.lod.visible = false;
          d.group.visible = true;
          if (d.group.userData.update) d.group.userData.update(t, d.eating ? 0.32 : (feeding ? 1.15 : 0.8));
        }
      }
    },
  };
  return api;
}
