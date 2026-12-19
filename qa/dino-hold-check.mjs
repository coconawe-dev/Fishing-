// 🦖 공룡 들기 점검 — 34종 모두 1인칭 손에 해당 공룡 3D 모델이 들리는지 (실제 Chromium/WebGL2)
// 실행: node qa/dino-hold-check.mjs
// 확인: hold.show(def) 모델 종류 · 크기 · 가방에서 '들기' 버튼 · 다른 사람(3인칭)에게 보이는 들기 모델 · 콘솔 오류 0
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const port = 8957;
const OUT = `/workspace/render-local/dino-hold${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 200)); });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };

await p.goto(`http://127.0.0.1:${port}/index.html?quality=low&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 180000 });
await p.waitForTimeout(700);
check(errs.length === 0, `부팅 콘솔 오류 0 (${errs.length})`);

// 1) 1인칭 들기 — 34종 전부 hold.show(def, cm) 로 실제 들어 보기
const held = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  const out = [];
  for (const d of C.DINOSAURS) {
    const g = f.hold.show(d, Math.round(d.maxCm * 0.8));
    let meshes = 0, vcol = 0;
    g.traverse((o) => { if (o.isMesh) { meshes++; if (o.material && o.material.vertexColors) vcol++; } });
    const sz = g.userData.size || { x: 0, y: 0, z: 0 };
    const s = g.scale.x;
    out.push({
      id: d.id, kind: f.hold.kind, modelKind: g.userData.kind, dinoKind: g.userData.dinoKind,
      meshes, vcol, holding: f.hold.holding,
      maxDim: Math.max(sz.x, sz.y, sz.z) * s, fishFallback: !!g.userData.swimSpeed,
      anim: typeof g.userData.update === 'function',
    });
    f.hold.hide();
  }
  return out;
});
const badHold = held.filter((h) => h.kind !== 'dino' || h.modelKind !== 'dino' || h.meshes < 20 || h.vcol < 5 || h.fishFallback || !h.holding || !h.anim || h.maxDim < 0.35 || h.maxDim > 0.95);
check(held.length === 34, `공룡 ${held.length}종 들기 확인`);
check(badHold.length === 0, `34종 모두 해당 공룡 모델(물고기 폴백 아님)·두 손 크기 ${badHold.slice(0, 4).map((x) => x.id).join(',')}`);
console.log('[hold]', JSON.stringify(held.map((h) => `${h.id}:${h.dinoKind}:${h.meshes}:${h.maxDim.toFixed(2)}`)));

// 2) 가방에서 '들기' 버튼과 같은 경로 — 잡은 공룡을 가방에서 들어 올린다
const bag = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  const out = [];
  for (const id of ['tyrannosaurus', 'stegosaurus', 'pteranodon', 'd_rex', 'indominus_rex']) {
    f.forceCatch(id, Math.round(C.DINOSAUR_BY_ID[id].maxCm * 0.9));
    const idx = f.save.bag.length - 1;
    f.holdBag(idx);
    const g = f.hold.fish;
    out.push({ id, bagIdx: idx, kind: f.hold.kind, dinoKind: g && g.userData.dinoKind, holding: f.hold.holding, name: f.hold.def && f.hold.def.name });
    f.putAway();
  }
  return out;
});
check(bag.every((x) => x.kind === 'dino' && x.holding && x.dinoKind), `가방에서 공룡 들기 ${bag.map((x) => `${x.id}→${x.name}`).join(', ')}`);

// 3) 다른 사람에게 보이는 들기 모델(멀티 3인칭) + 내 3인칭 아바타 손
const peer = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  const waitHeld = async (r, id) => {
    for (let k = 0; k < 300; k++) {
      await new Promise((res) => setTimeout(res, 100));
      if (r.holdShown === id && r.heldGroup.children[0]) break;
    }
  };
  f.debugPeer('친구', f.player.pos.x + 4, f.player.pos.z + 4, 'foot', { hold: 'stegosaurus' });
  const r = f.remotes.get('TESTPEER');
  await waitHeld(r, 'stegosaurus');
  const hg = r && r.heldGroup.children[0];
  const out1 = hg ? { kind: hg.userData.kind, dinoKind: hg.userData.dinoKind, visible: r.heldGroup.visible } : null;
  f.debugPeer('친구', f.player.pos.x + 4, f.player.pos.z + 4, 'foot', { hold: 'indominus_rex' });
  await waitHeld(r, 'indominus_rex');
  const hg2 = r && r.heldGroup.children[0];
  const out2 = hg2 ? { kind: hg2.userData.kind, dinoKind: hg2.userData.dinoKind } : null;
  // 내 3인칭
  f.setViewMode('tp');
  f.forceCatch('d_rex', 1500);
  f.holdBag(f.save.bag.length - 1);
  await new Promise((r3) => setTimeout(r3, 1500));
  const av = f.avatar;
  let mine = null;
  av.traverse((o) => { if (!mine && o.userData && o.userData.kind === 'dino') mine = o.userData.dinoKind; });
  const af = f.debugFish('quetzalcoatlus');
  const dbg = af;
  f.putAway();
  f.setViewMode('fp');
  return { out1, out2, mine, dbg };
});
check(peer.out1 && peer.out1.kind === 'dino' && peer.out1.dinoKind === 'stego' && peer.out1.visible, '멀티 3인칭 — 다른 사람이 든 스테고사우루스가 공룡 모델로 보임');
check(peer.out2 && peer.out2.kind === 'dino' && peer.out2.dinoKind === 'indominus', '멀티 3인칭 — 인도미누스 렉스 들기 모델');
check(peer.mine === 'd_rex', `내 3인칭 아바타 손의 디-렉스 (${peer.mine})`);

// 4) 실제 화면 렌더 (검수용 → render-local 에만 저장, 보고서엔 첨부하지 않음)
for (const id of ['tyrannosaurus', 'quetzalcoatlus', 'd_rex', 'indominus_rex']) {
  await p.evaluate(async (id) => {
    const C = await import('/src/config.js');
    window.fishing.hold.show(C.DINOSAUR_BY_ID[id], Math.round(C.DINOSAUR_BY_ID[id].maxCm * 0.8));
  }, id);
  await p.waitForTimeout(350);
  try { await p.screenshot({ path: `${OUT}/hold-${id}.png`, timeout: 90000 }); } catch (e) { console.log('shot skip', id, e.message.slice(0, 60)); }
}
console.log('[shots]', OUT);

check(errs.length === 0, `실행 중 콘솔·런타임 오류 0 (${errs.length}) ${errs.slice(0, 3).join(' | ')}`);
console.log(fail === 0 ? '✅ 공룡 들기 점검 통과' : `❌ ${fail} FAIL`);
await b.close();
srv.kill();
process.exit(fail === 0 ? 0 : 1);
