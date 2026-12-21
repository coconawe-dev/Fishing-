// 🌌 새 3세계(천공의 성운) · 포탈 부품 10종 · 공룡 탑승(2m 이상) 점검 (실제 Chromium/WebGL2)
// 실행: PLAYWRIGHT_BROWSERS_PATH=/workspace/.headless/browsers LD_LIBRARY_PATH=... node qa/realm4-check.mjs
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const port = 8947;
const OUT = `/workspace/render-local/realm4${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 300)); });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };
const shot = async (name) => { try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); } catch (e) { console.log('shot fail', name, e.message.split('\n')[0]); } };
const wait = (ms) => p.waitForTimeout(ms);

await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 180000 });
await wait(1200);
console.log('boot errors:', await p.evaluate(() => window.fishing.errors));

// 1) 3세계 포탈 부품 10종 · 해금 · UI
const unlock = await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const C = await import('/src/config.js');
  const f = window.fishing;
  const out = { before: S.portal4OwnedCount(f.save), parts: C.PORTAL4_PARTS.length, need: C.PORTAL4_NEED, drop: C.PORTAL4_DROP };
  out.blockedGo = f.goRealm('realm4');
  for (const id of ['core', 'frame', 'rune']) S.addPortalPart(f.save, id, 1);
  const r = [];
  for (const part of C.PORTAL4_PARTS) { const res = S.addPortal4Part(f.save, part.id, 2); r.push(!!(res.ok && res.count >= 1)); }
  out.allAdded = r.every(Boolean);
  out.unlocked = S.portal4Unlocked(f.save);
  out.owned = S.portal4OwnedCount(f.save);
  f.world.setPortalActive(true);
  return out;
});
console.log('[unlock]', JSON.stringify(unlock));
check(unlock.parts === 10 && unlock.need === 10, '3세계 포탈 부품 10종');
check(unlock.drop.base <= 0.06 && unlock.drop.base >= 0.05 && unlock.drop.max <= 0.18 && unlock.drop.max >= 0.16, `별빛 부품 상향된 확률 (기본 ${(unlock.drop.base * 100).toFixed(1)}% · 상한 ${(unlock.drop.max * 100).toFixed(1)}%)`);
check(unlock.blockedGo === false && unlock.before === 0, '부품 없이는 3세계 입장 불가');
check(unlock.allAdded && unlock.unlocked && unlock.owned === 10, '별빛 부품 10종 완성 → 3세계 포탈 개방');

// 2) 2세계의 3세계 포탈 앞에서 상호작용 → 3세계 진입
const portal = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const S = await import('/src/sim.js');
  const f = window.fishing;
  f.goRealm('realm2', { silent: true });
  await new Promise((r) => setTimeout(r, 350));
  const pt = C.REALM2.realm4Portal;
  f.teleport(pt.x, pt.z + 5.5, 0);
  await new Promise((r) => setTimeout(r, 250));
  const near = f.nearest();
  const gate = !!(f.world.realm2 && f.world.realm2.portal4);
  f.ui.h.onInteract();
  await new Promise((r) => setTimeout(r, 500));
  return { near: near ? { kind: near.kind, name: near.name } : null, gate, realm: f.save.realm, worldRealm: f.world.realm, x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1) };
});
console.log('[portal]', JSON.stringify(portal));
check(portal.gate, '2세계에 3세계 포탈 게이트 3D 배치');
check(portal.near && portal.near.kind === 'portal4' && portal.near.name.includes('3세계 포탈'), '3세계 포탈 상호작용 대상 인식');
check(portal.realm === 'realm4' && portal.worldRealm === 'realm4', '3세계 포탈로 3세계 진입');
await wait(900);
await shot('01-realm4-camp');

// 3) 3세계 지형·바이옴 4곳·낚시·상점·빠른 이동·미니맵·탈것
const r4 = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const W = await import('/src/world.js');
  const R = await import('/src/realm4.js');
  const f = window.fishing;
  const atmo0 = f.world.atmo.key;
  const biomes = {
    nebula: W.fishingBiomeAt(R.R4_NEBULA.x, R.R4_NEBULA.z),
    starfall: W.fishingBiomeAt(R.R4_STARFALL.x, R.R4_STARFALL.z),
    skyreef: W.fishingBiomeAt(R.R4_SKYREEF.x, R.R4_SKYREEF.z),
    aurora: W.fishingBiomeAt(R.R4_AURORA[3][0], R.R4_AURORA[3][1]),
  };
  // 각 낚시터 빠른 이동 → 바다를 보고 캐스팅 → 세션 바이옴 확인
  const casts = [];
  for (const id of ['r4nebula', 'r4aurora', 'r4skyreef', 'r4starfall']) {
    f.ui.h.onAction('travel', { id });
    await new Promise((r) => setTimeout(r, 450));
    const p0 = f.player.pos;
    f.castNow(0.8);
    await new Promise((r) => setTimeout(r, 250));
    casts.push({ id, x: +p0.x.toFixed(1), z: +p0.z.toFixed(1), biome: f.session ? f.session.biome.id : null, place: document.getElementById('place-name').textContent });
    f.exitFishing();
    await new Promise((r) => setTimeout(r, 120));
  }
  // 상점
  f.travel('r4camp');
  await new Promise((r) => setTimeout(r, 300));
  f.openShop('r4market');
  const marketTitle = document.getElementById('sheet-title').textContent;
  f.ui.closeSheet(true);
  f.openShop('r4bait');
  const baitTitle = document.getElementById('sheet-title').textContent;
  f.ui.closeSheet(true);
  f.openShop('r4rodshop');
  const rodTitle = document.getElementById('sheet-title').textContent;
  f.ui.closeSheet(true);
  // 빠른 이동 지점
  const pois = C.REALM4_POIS.map((q) => ({ id: q.id, name: q.name }));
  // 미니맵 이미지
  const mm = !!(f.world.minimapRealm4 && f.world.minimapRealm4.width > 0);
  // 3세계 물고기 잡기 · 아쿠아리움
  f.forceCatch('cosmoswhale');
  const caught = f.save.bag[f.save.bag.length - 1];
  const idx = f.save.bag.findIndex((it) => it.id === 'cosmoswhale');
  f.ui.h.onAction('tank-add', { i: idx });
  const inTank = f.save.aquarium.fish.some((it) => it.id === 'cosmoswhale');
  const codexHas = !!f.save.codex.cosmoswhale;
  return { atmo0, biomes, casts, marketTitle, baitTitle, rodTitle, pois, mm, caughtCm: caught ? caught.cm : 0, caughtKg: caught ? caught.kg : 0, caughtValue: caught ? caught.value : 0, inTank, codexHas, shops: f.world.realm4.colliders.length };
});
console.log('[r4]', JSON.stringify(r4));
check(r4.atmo0 === 'realm4' || r4.atmo0 === 'nebula', `3세계 대기 전환 (${r4.atmo0})`);
check(r4.biomes.nebula === 'nebula' && r4.biomes.starfall === 'starfall' && r4.biomes.skyreef === 'skyreef' && r4.biomes.aurora === 'aurora', `3세계 바이옴 4곳 인식 (${Object.values(r4.biomes).join(', ')})`);
check(r4.casts.every((c) => c.biome === c.id.replace('r4', '')), `3세계 4개 바다에서 낚시 가능 (${r4.casts.map((c) => c.biome).join(', ')})`);
check(r4.marketTitle.includes('판매대') && r4.baitTitle.includes('미끼') && r4.rodTitle.includes('낚싯대') && r4.rodTitle.includes('상점'), `천공 마을 상점 3곳 열림 (${r4.marketTitle} / ${r4.baitTitle} / ${r4.rodTitle})`);
check(r4.pois.length >= 6, `3세계 빠른 이동 ${r4.pois.length}곳`);
check(r4.mm, '3세계 미니맵 캔버스 생성');
check(r4.inTank && r4.codexHas && r4.caughtCm > 2000 && r4.caughtKg > 200000, `3세계 대형 어종 포획·도감·수조 (${r4.caughtCm}cm · ${r4.caughtKg}kg)`);
await shot('02-realm4-nebula');

// 3세계 풍경 렌더(네 바다 순회) + 콘솔 오류 확인
await p.evaluate(async () => {
  const f = window.fishing;
  for (const id of ['r4nebula', 'r4aurora', 'r4skyreef', 'r4starfall']) { f.travel(id); await new Promise((r) => setTimeout(r, 900)); }
});
await wait(600);
await shot('03-realm4-starfall');
const perf = await p.evaluate(() => ({ calls: window.fishing.renderInfo.calls, tris: window.fishing.renderInfo.tris, frames: window.fishing.frames, errors: window.fishing.errors }));
console.log('[perf]', JSON.stringify(perf));
check(perf.calls < 900 && perf.tris < 2500000, `3세계 렌더 부담 양호 (draw calls ${perf.calls}, tris ${perf.tris})`);

// 4) 성운 탐사차(탈것) 탑승·이동·하차
const car = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  f.goRealm('realm4', { silent: true });
  await new Promise((r) => setTimeout(r, 350));
  f.teleport(C.REALM4.car.x + 3, C.REALM4.car.z, 0);
  await new Promise((r) => setTimeout(r, 300));
  const near = f.nearest();
  if (!near || near.kind !== 'car') return { near: near ? near.kind : null };
  f.ui.h.onInteract();
  await new Promise((r) => setTimeout(r, 250));
  const riding = f.riding ? f.riding.id : null;
  const mode = f.mode;
  // 앞으로 달리기 (W 키) — 렌더가 느린 환경에서도 일정 거리 이동할 때까지 유지
  const startCar = { x: f.riding ? f.riding.pos.x : 0, z: f.riding ? f.riding.pos.z : 0 };
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
  let moved = 0;
  for (let i = 0; i < 40 && f.riding && moved < 10; i++) {
    await new Promise((r) => setTimeout(r, 200));
    if (f.riding) moved = Math.hypot(f.riding.pos.x - startCar.x, f.riding.pos.z - startCar.z);
  }
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
  f.ui.h.onVehicle();
  await new Promise((r) => setTimeout(r, 400));
  return { near: near.kind, riding, mode, moved: +moved.toFixed(1), afterMode: f.mode, afterRiding: f.riding ? f.riding.id : null };
});
console.log('[car]', JSON.stringify(car));
check(car.riding === 'realm4car' && car.mode === 'car', '천공 마을 성운 탐사차 탑승');
check(car.moved > 6, `탐사차 주행 (${car.moved}m 이동)`);
check(car.afterMode === 'foot' && !car.afterRiding, '탐사차 안전 하차');

// 5) 선사시대 세계 공존 확인
const coexist = await p.evaluate(async () => {
  const f = window.fishing;
  f.goRealm('realm3', { silent: true });
  await new Promise((r) => setTimeout(r, 700));
  const r3 = { realm: f.world.realm, atmo: f.world.atmo.key, dinos: f.world.realm3 ? f.world.realm3.dinos.size : -1, place: document.getElementById('place-name').textContent };
  f.goRealm('realm2', { silent: true });
  await new Promise((r) => setTimeout(r, 350));
  r3.back = f.world.realm;
  return r3;
});
console.log('[coexist]', JSON.stringify(coexist));
check(coexist.realm === 'realm3' && coexist.atmo === 'realm3' && coexist.dinos >= 0, '선사시대 세계 그대로 공존 (realm3)');
check(coexist.back === 'realm2', '3세계 ↔ 2세계 ↔ 선사시대 이동 정상');

// 6) 공룡 탑승 — 2m 이상만, 이동·하차·2m 미만 차단
const ride = await p.evaluate(async () => {
  const f = window.fishing;
  const sim = await import('/src/sim.js');
  f.goRealm('realm3', { silent: true });
  await new Promise((r) => setTimeout(r, 400));
  f.teleport(0, 44, 0);
  await new Promise((r) => setTimeout(r, 300));
  f.forceCatch('compsognathus');
  f.forceCatch('velociraptor', 180);   // 1.8m — 2m 미만
  f.forceCatch('triceratops', 420);    // 4.2m — 탑승 가능
  const idxComp = f.save.bag.findIndex((it) => it.id === 'compsognathus');
  const idxVel = f.save.bag.findIndex((it) => it.id === 'velociraptor');
  const idxTri = f.save.bag.findIndex((it) => it.id === 'triceratops');
  const cm = { comp: f.save.bag[idxComp].cm, vel: f.save.bag[idxVel].cm, tri: f.save.bag[idxTri].cm };
  const blockComp = f.mountDino({ source: 'bag', index: idxComp });
  const blockVel = f.mountDino({ source: 'bag', index: idxVel });
  const afterBlocked = { mode: f.mode, mount: !!f.mount };
  // 2m 이상 탑승
  const okTri = f.mountDino({ source: 'bag', index: idxTri });
  await new Promise((r) => setTimeout(r, 450));
  const top = { mode: f.mode, hasMount: !!f.mount, defId: f.mount ? f.mount.def.id : null, seatY: f.mount ? +f.mount.seatY.toFixed(2) : 0, barShown: !document.getElementById('ride-bar').classList.contains('hidden'), barText: document.getElementById('ride-label').textContent, avatarOnDino: !!(f.mount && f.avatar && f.avatar.parent === f.mount.model), avatarY: f.mount && f.avatar ? +f.avatar.position.y.toFixed(2) : 0, view: f.viewMode };
  const x0 = f.mount.x, z0 = f.mount.z;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
  let moved = 0;
  for (let i = 0; i < 40 && f.mount && moved < 8; i++) {
    await new Promise((r) => setTimeout(r, 200));
    if (f.mount) moved = Math.hypot(f.mount.x - x0, f.mount.z - z0);
  }
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
  const cam = { x: +f.camera.position.x.toFixed(1), y: +f.camera.position.y.toFixed(1), z: +f.camera.position.z.toFixed(1) };
  // 내리기 버튼
  document.getElementById('btn-ride-off').click();
  await new Promise((r) => setTimeout(r, 350));
  const off = { mode: f.mode, mount: !!f.mount, barHidden: document.getElementById('ride-bar').classList.contains('hidden'), canStand: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders) };
  // 농장 공룡 탑승 (2m 이상) → 차량 버튼(🚪)으로 하차
  f.save.dinoFarm.dinos.push({ id: 'tyrannosaurus', cm: 1200, kg: 7000, at: 1 });
  const farmIdx = f.save.dinoFarm.dinos.length - 1;
  const okFarm = f.mountDino({ source: 'farm', index: farmIdx });
  await new Promise((r) => setTimeout(r, 300));
  const farmMode = f.mode;
  f.ui.h.onVehicle();
  await new Promise((r) => setTimeout(r, 300));
  const farmOff = { mode: f.mode, mount: !!f.mount };
  return { cm, blockComp, blockVel, afterBlocked, okTri, top, moved: +moved.toFixed(1), cam, off, okFarm, farmMode, farmOff };
});
console.log('[ride]', JSON.stringify(ride));
check(ride.cm.comp < 200 && ride.blockComp === false && ride.blockVel === false, `2m 미만 공룡 탑승 차단 (콤프 ${ride.cm.comp}cm · 벨로시랩터 ${ride.cm.vel}cm)`);
check(ride.afterBlocked.mode === 'foot' && !ride.afterBlocked.mount, '2m 미만 차단 후 도보 상태 유지');
check(ride.okTri === true && ride.top.mode === 'dino' && ride.top.defId === 'triceratops', `2m 이상 공룡(트리케라톱스 ${ride.cm.tri}cm) 탑승`);
check(ride.top.barShown && ride.top.barText.includes('트리케라톱스') && ride.top.view === 'tp', '탑승 안내 막대·내리기 버튼·3인칭 시점');
check(ride.top.avatarOnDino && ride.top.avatarY > 0.5 && ride.top.seatY > 1, '플레이어 캐릭터가 공룡 등 위에 앉음');
check(ride.moved > 4, `공룡을 타고 이동 (${ride.moved}m)`);
check(ride.off.mode === 'foot' && !ride.off.mount && ride.off.barHidden && ride.off.canStand, '내리기 버튼 → 안전 하차');
check(ride.okFarm === true && ride.farmMode === 'dino' && ride.farmOff.mode === 'foot' && !ride.farmOff.mount, '농장 공룡(티라노 12m) 탑승·하차');
await shot('04-dino-ride');

// 7) 최종 오류 점검
const final = await p.evaluate(() => ({ errors: window.fishing.errors, frames: window.fishing.frames }));
console.log('[final]', JSON.stringify(final), 'console errors:', errs.length);
check(final.errors.length === 0 && errs.length === 0, `부팅·플레이 콘솔 오류 0건 (errors ${final.errors.length}, console ${errs.length})`);
if (errs.length) console.log(errs.slice(0, 5));

await b.close();
srv.kill();
console.log(fail === 0 ? '\n✅ 3세계 · 포탈 부품 10종 · 공룡 탑승 QA 통과' : `\n❌ 실패 ${fail}건`);
process.exit(fail === 0 ? 0 : 1);
