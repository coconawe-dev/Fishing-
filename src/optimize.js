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
