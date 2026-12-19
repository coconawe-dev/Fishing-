// 🔎 3D 모델 전수 점검 — 몸통과 이어지지 않은(떨어져 나간) 파츠 탐지
// 실행: node qa/model-audit.mjs
import * as THREE from '../vendor/three.module.js';
import * as CFG from '../src/config.js';
import { buildFish, buildDino } from '../src/models.js';

const list = CFG.SPECIES || CFG.FISH;

function boxes(g) {
  const out = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh) return;
    const box = new THREE.Box3().setFromObject(o);
    if (!Number.isFinite(box.min.x) || !Number.isFinite(box.max.x)) return;
    const s = box.getSize(new THREE.Vector3());
    out.push({ o, box, vol: Math.max(1e-9, s.x * s.y * s.z) });
  });
  return out;
}
const touch = (a, b, eps) => {
  const A = a.box.clone().expandByScalar(eps);
  return A.intersectsBox(b.box);
};

let bad = [];
for (const def of list) {
  const g = buildFish(def);
  const parts = boxes(g);
  if (!parts.length) { console.log(`${def.id}: 메시 없음`); continue; }
  const L = def.model.len || 1;
  const eps = Math.max(0.006, 0.012 * L);
  // 가장 큰 메시에서 시작해 닿아 있는 파츠를 따라간다
  const start = parts.reduce((a, b) => (b.vol > a.vol ? b : a), parts[0]);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.pop();
    for (const p of parts) {
      if (seen.has(p)) continue;
      if (touch(cur, p, eps)) { seen.add(p); queue.push(p); }
    }
  }
  const orphans = parts.filter((p) => !seen.has(p));
  // 지느러미 살점이 얇아 살짝 떠 보이는 경우는 제외: 몸통 상자에서 0.06L 이내면 붙은 것으로 처리
  const real = orphans.filter((p) => {
    const c = p.box.getCenter(new THREE.Vector3());
    const near = parts.filter((q) => q !== p && seen.has(q));
    let best = Infinity;
    for (const q of near) {
      const B = q.box.clone().expandByScalar(eps * 2.2);
      if (B.intersectsBox(p.box)) return false;
      const qc = q.box.getCenter(new THREE.Vector3());
      best = Math.min(best, Math.hypot(c.x - qc.x, c.y - qc.y, c.z - qc.z) - q.box.getSize(new THREE.Vector3()).length() / 2);
    }
    p.gap = best;
    return true;
  });
  if (real.length) {
    console.log(`\n■ ${def.name} (${def.id}) kind=${def.model.kind} parts=${parts.length}`);
    for (const p of real) {
      const c = p.box.getCenter(new THREE.Vector3());
      console.log(`   떨어짐 ${p.o.geometry.type} center=(${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)}) 간격≈${(p.gap || 0).toFixed(3)}`);
    }
    bad.push(def.id);
  }
  // NaN 검사
  let nan = false;
  g.traverse((o) => {
    if (!o.isMesh || nan) return;
    const pa = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    if (!pa) return;
    for (let i = 0; i < pa.count; i++) {
      if (!Number.isFinite(pa.getX(i)) || !Number.isFinite(pa.getY(i)) || !Number.isFinite(pa.getZ(i))) { nan = true; break; }
    }
  });
  if (nan) { console.log(`   NaN 정점: ${def.id}`); bad.push(def.id + ':nan'); }
}
console.log(`\n총 ${list.length}종 중 몸통과 떨어진 파츠가 있는 종 ${bad.length}개: ${bad.join(', ')}`);

/* ── 공룡 전 종: NaN 0 · 멀리 떨어진 파츠 0 · 발이 땅에 닿는지 ── */
let dinoBad = [];
for (const def of CFG.DINOSAURS) {
  const g = buildDino(def);
  if (g.userData.update) g.userData.update(0, 0.2);
  g.updateMatrixWorld(true);
  let nan = false;
  const meshes = [];
  const center = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  const reach = Math.max(size.x, size.z) * 0.75 + 0.2;
  g.traverse((o) => {
    if (!o.isMesh) return;
    meshes.push(o);
    const pa = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    if (!pa) return;
    for (let i = 0; i < pa.count; i++) {
      if (!Number.isFinite(pa.getX(i)) || !Number.isFinite(pa.getY(i)) || !Number.isFinite(pa.getZ(i))) { nan = true; break; }
    }
    const b = new THREE.Box3().setFromObject(o);
    const c = b.getCenter(new THREE.Vector3());
    if (Math.hypot(c.x - center.x, c.z - center.z) > reach) dinoBad.push(`${def.id}:${o.geometry.type} 떨어짐`);
  });
  if (nan) dinoBad.push(`${def.id}:NaN`);
  const grounded = !CFG.isFlyerDino(def);
  const minY = new THREE.Box3().setFromObject(g).min.y;
  if (grounded && (minY < -0.02 || minY > 0.06)) dinoBad.push(`${def.id}:발 y=${minY.toFixed(3)}`);
  console.log(`· ${def.name}(${def.dinoKind}) 파츠 ${meshes.length}개 · 크기 ${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)} · 발 y=${minY.toFixed(2)}${nan ? ' · NaN!' : ''}`);
}
console.log(`공룡 ${CFG.DINOSAURS.length}종 점검: 문제 ${dinoBad.length}개 ${dinoBad.length ? dinoBad.join(', ') : '(이탈 0 · NaN 0 · 접지 정상)'}`);
