// ⚡ 정적 메시 병합 — 그리기 호출(draw call)을 크게 줄인다 (모바일 프레임 유지)
import * as THREE from '../vendor/three.module.js';

function materialKey(m) {
  if (!m) return 'none';
  return [
    m.type,
    m.color ? m.color.getHexString() : '',
    m.map ? m.map.uuid : '',
    m.roughness, m.metalness,
    m.side, m.flatShading ? 1 : 0,
    m.emissive ? m.emissive.getHexString() : '',
    m.emissiveIntensity,
    m.vertexColors ? 1 : 0,
    m.alphaTest,
    m.envMapIntensity,
  ].join('|');
}

function mergeGeoList(list) {
  const pos = [], nor = [], uv = [], col = [];
  let hasColor = false;
  for (const g of list) if (g.attributes.color) hasColor = true;
  for (const g of list) {
    const src = g.index ? g.toNonIndexed() : g;
    const p = src.attributes.position, n = src.attributes.normal, u = src.attributes.uv, c = src.attributes.color;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0);
      uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      if (hasColor) col.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1);
    }
    if (src !== g) src.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (hasColor) out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/* ────────────────────────────── 본체 리깅 병합 ────────────────────────────── */
// 애니메이션 업데이트를 몇 번 돌려 보고 "자세가 바뀌는 오브젝트"를 찾아 noMerge 로 표시한다.
// (지느러미·다리·꼬리처럼 회전하는 메시/그룹은 합치지 않고, 같은 뼈대 그룹 안의 정적 파츠만 합친다)
export function protectAnimated(root, samples = [[0.9], [2.3], [4.1]]) {
  const upd = root && root.userData && root.userData.update;
  if (typeof upd !== 'function') return 0;
  const objs = [];
  const snap = [];
  root.traverse((o) => {
    objs.push(o);
    snap.push([
      o.position.x, o.position.y, o.position.z,
      o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w,
      o.scale.x, o.scale.y, o.scale.z,
    ]);
  });
  const changed = new Set();
  for (const args of samples) {
    try { upd(...args); } catch (e) { /* noop */ }
    objs.forEach((o, i) => {
      const s = snap[i];
      const EPS = 1e-7;
      if (Math.abs(o.position.x - s[0]) > EPS || Math.abs(o.position.y - s[1]) > EPS || Math.abs(o.position.z - s[2]) > EPS
        || Math.abs(o.quaternion.x - s[3]) > EPS || Math.abs(o.quaternion.y - s[4]) > EPS || Math.abs(o.quaternion.z - s[5]) > EPS || Math.abs(o.quaternion.w - s[6]) > EPS
        || Math.abs(o.scale.x - s[7]) > EPS || Math.abs(o.scale.y - s[8]) > EPS || Math.abs(o.scale.z - s[9]) > EPS) {
        changed.add(o);
      }
    });
  }
  // 처음 자세로 정확히 되돌린다
  objs.forEach((o, i) => {
    const s = snap[i];
    o.position.set(s[0], s[1], s[2]);
    o.quaternion.set(s[3], s[4], s[5], s[6]);
    o.scale.set(s[7], s[8], s[9]);
  });
  for (const o of changed) { if (!o.userData) o.userData = {}; o.userData.noMerge = true; }
  return changed.size;
}

function _triCount(g) {
  const p = g.getAttribute && g.getAttribute('position');
  if (!p) return 0;
  return g.index ? g.index.count / 3 : p.count / 3;
}

function _mergeMeshBucket(meshes, material, bakeColors = null) {
  let totalV = 0, totalI = 0, hasUv = false, hasCol = !!material.vertexColors;
  for (const m of meshes) {
    const g = m.geometry;
    const p = g.getAttribute('position');
    if (!p) return null;
    if (g.getAttribute('uv')) hasUv = true;
    totalV += p.count;
    totalI += g.index ? g.index.count : p.count;
  }
  const pos = new Float32Array(totalV * 3);
  const nor = new Float32Array(totalV * 3);
  const uvOut = hasUv ? new Float32Array(totalV * 2) : null;
  const colOut = hasCol ? new Float32Array(totalV * 3) : null;
  const idxArr = totalV > 65535 ? new Uint32Array(totalI) : new Uint16Array(totalI);
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let vo = 0, io = 0;
  for (const m of meshes) {
    m.updateMatrix();
    nm.getNormalMatrix(m.matrix);
    const g = m.geometry;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    const c = g.getAttribute('color');
    const idx = g.index;
    for (let i = 0; i < p.count; i++) {
      const vi = vo + i;
      v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m.matrix);
      pos[vi * 3] = v.x; pos[vi * 3 + 1] = v.y; pos[vi * 3 + 2] = v.z;
      if (n) v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm);
      else v.set(0, 1, 0);
      if (v.lengthSq() > 1e-12) v.normalize();
      nor[vi * 3] = v.x; nor[vi * 3 + 1] = v.y; nor[vi * 3 + 2] = v.z;
      if (uvOut) { uvOut[vi * 2] = u ? u.getX(i) : 0; uvOut[vi * 2 + 1] = u ? u.getY(i) : 0; }
      if (colOut) {
        const bc = bakeColors ? bakeColors.get(m) : null;
        if (bc) { colOut[vi * 3] = bc.r; colOut[vi * 3 + 1] = bc.g; colOut[vi * 3 + 2] = bc.b; }
        else if (c) { colOut[vi * 3] = c.getX(i); colOut[vi * 3 + 1] = c.getY(i); colOut[vi * 3 + 2] = c.getZ(i); }
        else { colOut[vi * 3] = 1; colOut[vi * 3 + 1] = 1; colOut[vi * 3 + 2] = 1; }
      }
    }
    if (idx) { for (let i = 0; i < idx.count; i++) idxArr[io++] = idx.getX(i) + vo; }
    else { for (let i = 0; i < p.count; i++) idxArr[io++] = vo + i; }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (uvOut) out.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
  if (colOut) out.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
  out.setIndex(new THREE.BufferAttribute(idxArr, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// 단색 불투명 재질을 정점 색으로 구워 하나로 합칠 때 쓰는 공용 재질
const _stdVC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 });
const _basicVC = new THREE.MeshBasicMaterial({ vertexColors: true });
_stdVC.userData = { shared: true };
_basicVC.userData = { shared: true };

function _unifyKind(m) {
  if (!m || m.vertexColors || m.map || m.transparent || m.side !== THREE.FrontSide) return null;
  if (m.alphaMap || m.alphaTest || m.normalMap || m.roughnessMap || m.metalnessMap || m.aoMap) return null;
  if (m.isMeshStandardMaterial) {
    if (m.flatShading) return null;
    if (m.emissive && (m.emissive.r > 0.001 || m.emissive.g > 0.001 || m.emissive.b > 0.001)) return null;
    return 'std';
  }
  if (m.isMeshBasicMaterial) return 'basic';
  return null;
}

// 리깅된 모델(물고기·상어·공룡)용: 같은 뼈대 그룹의 정적 자식 메시를 같은 재질끼리 하나로 합친다.
// - 그룹 자체의 변환(다리 회전 등)은 그대로 두므로 애니메이션이 유지된다.
// - noMerge 로 표시된 메시(애니메이션 대상), 투명 재질, InstancedMesh, Points, Sprite 는 합치지 않는다.
// - unify=true 면 단색 불투명 재질(눈·이빨·아가미·입 등)을 정점 색으로 구워 종류별로 하나로 모은다.
// - 공유 지오메트리(userData.shared)는 건드리지 않는다.
export function mergeRigid(root, { includeTransparent = false, unify = true } = {}) {
  if (!root || !root.traverse) return 0;
  let saved = 0;
  const visit = (node) => {
    // 자식 그룹을 먼저 처리한 뒤 이 노드의 직접 메시 자식을 합친다
    const kids = node.children.slice();
    for (const c of kids) if (!c.isMesh) visit(c);
    const buckets = new Map();
    const bakeColors = new Map();
    const addToBucket = (key, mat, mesh) => {
      let b = buckets.get(key);
      if (!b) { b = { mat, list: [], bake: false }; buckets.set(key, b); }
      b.list.push(mesh);
    };
    for (const c of kids) {
      if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh) continue;
      if (c.children && c.children.length) continue;
      if (c.userData && c.userData.noMerge) continue;
      if (Array.isArray(c.material) || !c.material) continue;
      const m = c.material;
      if (!includeTransparent && m.transparent) continue;
      if (m.isShaderMaterial) continue;
      if (c.geometry && c.geometry.morphAttributes && Object.keys(c.geometry.morphAttributes).length) continue;
      if (!c.geometry || !c.geometry.getAttribute || !c.geometry.getAttribute('position')) continue;
      if (_triCount(c.geometry) <= 0) continue;
      const uk = unify ? _unifyKind(m) : null;
      if (uk === 'std') {
        addToBucket('u:std', _stdVC, c); bakeColors.set(c, m.color);
      } else if (uk === 'basic') {
        addToBucket('u:basic', _basicVC, c); bakeColors.set(c, m.color);
      } else {
        addToBucket(m.uuid, m, c);
      }
    }
    for (const b of buckets.values()) {
      if (b.list.length < 2) continue;
      const list = b.list;
      const geo = _mergeMeshBucket(list, b.mat, bakeColors);
      if (!geo) continue;
      const merged = new THREE.Mesh(geo, b.mat);
      merged.castShadow = list.some((m) => m.castShadow);
      merged.receiveShadow = list.some((m) => m.receiveShadow);
      merged.name = (node.name || 'merged') + '-merged';
      for (const m of list) {
        if (m.parent) m.parent.remove(m);
        if (m.geometry && !(m.geometry.userData && m.geometry.userData.shared)) {
          try { m.geometry.dispose(); } catch (e) { /* noop */ }
        }
      }
      node.add(merged);
      saved += list.length - 1;
    }
  };
  visit(root);
  return saved;
}

// 멀리 있는 리깅 모델용 저부하 LOD — 지금 자세 그대로 모든 메시를 재질별로 하나로 구워 낸다.
// (예: 34마리 공룡 농장에서 멀리 선 공룡은 다리·꼬리 애니메이션이 보이지 않으므로
//  한 마리에 1~2번의 draw call만 쓰는 정적 메시로 바꾼다. 삼각형·모양은 그대로다.)
export function collapseStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.isShaderMaterial) return;
    if (!o.geometry || !o.geometry.getAttribute || !o.geometry.getAttribute('position')) return;
    let b = buckets.get(m.uuid);
    if (!b) { b = { mat: m, list: [] }; buckets.set(m.uuid, b); }
    b.list.push(o);
  });
  const out = new THREE.Group();
  out.name = (root.name || 'model') + '-lod';
  const local = new THREE.Matrix4();
  for (const b of buckets.values()) {
    const tmp = [];
    for (const o of b.list) {
      local.multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry.clone();
      g.applyMatrix4(local);
      const mesh = new THREE.Mesh(g, b.mat);
      mesh.castShadow = o.castShadow; mesh.receiveShadow = o.receiveShadow;
      tmp.push(mesh);
    }
    const geo = _mergeMeshBucket(tmp, b.mat);
    for (const t of tmp) t.geometry.dispose();
    const merged = new THREE.Mesh(geo, b.mat);
    merged.castShadow = b.list.some((o) => o.castShadow);
    merged.receiveShadow = b.list.some((o) => o.receiveShadow);
    out.add(merged);
  }
  return out;
}

// 그룹 안의 정적 메시를 같은 재질끼리 하나로 합친다.
// noMerge 표시된 메시, 투명 메시, InstancedMesh, Points, Sprite, Light 는 그대로 둔다.
export function mergeStatic(root) {
  if (!root) return 0;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const collected = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (o.userData && o.userData.noMerge) return;
    // 애니메이션 그룹(수조 물고기 등)은 통째로 건너뛴다
    for (let p = o.parent; p && p !== root; p = p.parent) {
      if (p.userData && p.userData.noMerge) return;
    }
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent) return;
    if (o.geometry && o.geometry.isBufferGeometry) {
      const key = materialKey(m);
      let b = buckets.get(key);
      if (!b) { b = { mat: m, geos: [], cast: false, receive: false }; buckets.set(key, b); }
      const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry.clone();
      g.applyMatrix4(local);
      b.geos.push(g);
      b.cast = b.cast || o.castShadow;
      b.receive = b.receive || o.receiveShadow;
      collected.push(o);
    }
  });
  if (collected.length < 2) return 0;
  let saved = 0;
  for (const [key, b] of buckets) {
    if (b.geos.length < 2) {
      // 하나뿐이면 원래 메시를 그대로 둔다
      for (const g of b.geos) g.dispose();
      continue;
    }
    const mesh = new THREE.Mesh(mergeGeoList(b.geos), b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
    b.merged = mesh;
    saved += b.geos.length - 1;
  }
  // 실제로 합쳐진 재질의 원본 메시만 제거
  for (const o of collected) {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const b = buckets.get(materialKey(m));
    if (b && b.merged && o.parent) {
      o.parent.remove(o);
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    }
  }
  return saved;
}
