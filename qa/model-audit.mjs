// 🔎 3D 모델 전수 점검 — 몸통과 이어지지 않은(떨어져 나간) 파츠 탐지
// 실행: node qa/model-audit.mjs
import * as THREE from '../vendor/three.module.js';
import * as CFG from '../src/config.js';
import { buildFish } from '../src/models.js';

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
