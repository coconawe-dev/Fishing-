// 🦕 2·3세계 확장 점검 — 선사시대 세계 · 덫·공룡 · 전용 아쿠아리움 · 용암 피해 · 빠른 이동 안전 (실제 Chromium/WebGL2)
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8938;
const OUT = `/workspace/render-local/realm3${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 300)); });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };
const shot = async (name) => { try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); } catch (e) { console.log('shot fail', name, e.message.split('\n')[0]); } };

await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 180000 });
await p.waitForTimeout(1000);

// 1) 1세계·2세계 빠른 이동 안전 점검 (모든 POI가 충돌체·물·용암 밖)
await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const f = window.fishing;
  for (const id of ['core', 'frame', 'rune']) S.addPortalPart(f.save, id);
  f.world.setPortalActive(true);
  f.save.realm3Seen = true;
});
const safe = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  const res = { bad: [], total: 0 };
  for (const [realm, pois] of [['island', C.POIS], ['realm2', C.REALM2_POIS], ['realm3', C.REALM3_POIS]]) {
    f.goRealm(realm, { silent: true });
    await new Promise((r) => setTimeout(r, 250));
    for (const poi of pois) {
      res.total++;
      const s = f.safeSpotNear(poi.x, poi.z, poi.yaw);
      if (Math.abs(s.x - poi.x) > 0.05 || Math.abs(s.z - poi.z) > 0.05) res.bad.push(`${realm}:${poi.id}(${poi.x},${poi.z})→(${s.x},${s.z})`);
    }
  }
  return res;
});
console.log('[safe POIs]', JSON.stringify(safe));
check(safe.bad.length === 0, `모든 빠른 이동 지점(${safe.total}곳) 안전한 열린 땅 (문제 ${safe.bad.length}: ${safe.bad.slice(0, 3).join(', ')})`);
// 실제 이동: 화석 교환소·선사시대 수조 → 충돌체 밖에 착지
const land = await p.evaluate(async () => {
  const f = window.fishing;
  f.goRealm('island', { silent: true });
  await new Promise((r) => setTimeout(r, 300));
  const out = [];
  for (const id of ['fossil', 'prehistoric']) {
    f.ui.h.onAction('travel', { id });
    await new Promise((r) => setTimeout(r, 450));
    out.push({ id, x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders) });
  }
  f.goRealm('realm2', { silent: true });
  await new Promise((r) => setTimeout(r, 300));
  for (const id of ['r2magma', 'r2blood', 'r2village']) {
    f.ui.h.onAction('travel', { id });
    await new Promise((r) => setTimeout(r, 450));
    out.push({ id, x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders), hp: f.hp });
  }
  return out;
});
console.log('[travel]', JSON.stringify(land));
check(land.every((x) => x.can), '화석 교환소·선사시대 수조·2세계 빠른 이동 모두 충돌체 밖 안전 착지');

// 2) 2세계 물고기도 1세계 일반 아쿠아리움에 들어간다 (전용 수조 제거 확인)
const tanks = await p.evaluate(async () => {
  const f = window.fishing;
  const r = {};
  f.forceCatch('crimsonshark');
  r.bloodIdx = f.save.bag.findIndex((it) => it.id === 'crimsonshark');
  f.ui.h.onAction('tank-add', { i: r.bloodIdx });
  r.bloodInGeneral = f.save.aquarium.fish.some((x) => x.id === 'crimsonshark');
  r.bagHasBlood = f.save.bag.some((x) => x.id === 'crimsonshark');
  f.forceCatch('magmaeel');
  r.magmaIdx = f.save.bag.findIndex((it) => it.id === 'magmaeel');
  f.ui.h.onAction('tank-add', { i: r.magmaIdx });
  r.magmaInGeneral = f.save.aquarium.fish.some((x) => x.id === 'magmaeel');
  f.forceCatch('legenddragonfish');
  r.legendIdx = f.save.bag.findIndex((it) => it.id === 'legenddragonfish');
  f.ui.h.onAction('tank-add', { i: r.legendIdx });
  r.legendInGeneral = f.save.aquarium.fish.some((x) => x.id === 'legenddragonfish');
  r.realmTanks = !!f.save.realmTanks;
  return r;
});
console.log('[tanks]', JSON.stringify(tanks));
check(tanks.bloodInGeneral && !tanks.bagHasBlood, '핏물 물고기가 1세계 일반 아쿠아리움에 들어감');
check(tanks.magmaInGeneral, '용암 물고기가 1세계 일반 아쿠아리움에 들어감');
check(tanks.legendInGeneral, '전설의강 물고기도 일반 아쿠아리움에 들어감');
check(!tanks.realmTanks, '2세계 전용 아쿠아리움 항목이 세이브에서 사라짐');
// 3D 건물 확인 — 2세계에 전용 수조 건물이 없다
const tank3d = await p.evaluate(() => ({ count: window.fishing.world.realm2.tanks.length }));
check(tank3d.count === 0, '2세계 전용 아쿠아리움 건물 없음');

// 3) 용암 피해 체력 감소 + 피격 UI + 체력 0 → 마을 안전 복귀
const lava = await p.evaluate(async () => {
  const f = window.fishing;
  f.goRealm('realm2', { silent: true });
  await new Promise((r) => setTimeout(r, 300));
  f.resetHp();
  f.teleport(-140, 124, 0);
  const startHp = f.hp;
  let minHp = f.hp, hudShown = false, respawned = false;
  for (let i = 0; i < 110; i++) {
    await new Promise((r) => setTimeout(r, 130));
    minHp = Math.min(minHp, f.hp);
    const hud = document.getElementById('hp-wrap');
    if (hud && !hud.classList.contains('hidden')) hudShown = true;
    const dv = Math.hypot(f.player.pos.x - 108, f.player.pos.z - (-112));
    if (f.hp >= 99 && minHp < 100 && dv < 60) { respawned = true; break; }
  }
  const respawn = { hp: Math.round(f.hp), x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), distVillage: +Math.hypot(f.player.pos.x - 108, f.player.pos.z - (-112)).toFixed(0), respawned };
  return { startHp, minHp: Math.round(minHp), hudShown, respawn };
});
console.log('[lava]', JSON.stringify(lava));
check(lava.minHp < 40, `용암에서 체력이 빠르게 감소 (${lava.startHp} → 최저 ${lava.minHp})`);
check(lava.hudShown, '용암 진입 시 체력 바(HUD) 표시');
check(lava.respawn.respawned && lava.respawn.hp >= 99 && lava.respawn.distVillage < 60, `체력 0 → 이계 마을 안전 복귀 (hp ${lava.respawn.hp}, 마을까지 ${lava.respawn.distVillage}m)`);
await shot('realm2-lava');

// 4) 3세계 진입
const enter3 = await p.evaluate(async () => {
  const f = window.fishing;
  f.goRealm('realm3');
  await new Promise((r) => setTimeout(r, 1800));
  const r3 = f.world.realm3;
  return {
    realm: f.world.realm, saveRealm: f.save.realm, island: f.world.root.visible, r2: f.world.realm2.group.visible, r3: r3.group.visible,
    x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), y: +f.player.pos.y.toFixed(1),
    atmo: f.world.atmo.key, dinos: r3.dinos.size, colliders: r3.colliders.length,
    trapBtn: !document.getElementById('btn-trap').classList.contains('hidden'),
    place: f.ui.el.placeName ? f.ui.el.placeName.textContent : '',
  };
});
console.log('[realm3]', JSON.stringify(enter3));
check(enter3.realm === 'realm3' && enter3.r3 && !enter3.island && !enter3.r2, '3세계(선사시대) 전환 · 그룹 표시');
const spawnR3 = await p.evaluate(async () => (await import('/src/config.js')).REALM3.spawn);
check(Math.hypot(enter3.x - spawnR3.x, enter3.z - spawnR3.z) < 8 && enter3.y > -1.15, `3세계 스폰 착지 (${enter3.x}, ${enter3.z}, y=${enter3.y}) · 포탈 앞`);
check(enter3.dinos >= 3, `3세계 공룡 서식 ${enter3.dinos}마리`);
check(enter3.trapBtn, '3세계에서 덫 설치 버튼 표시');
await shot('realm3-camp');

// 4b) 넓어진 선사시대 대륙 — 2.4배 확장 · 동선 · 울타리 · 야생 공룡 분산
const grown = await p.evaluate(async () => {
  const R = await import('/src/realm3.js');
  const C = await import('/src/config.js');
  const f = window.fishing;
  const r3 = f.world.realm3;
  let standRing = 0;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; if (f.player.canStandAt(Math.cos(a) * 430, Math.sin(a) * 430, r3.colliders)) standRing++; }
  const shopSafe = C.REALM3_SHOPS.map((s) => {
    // 상점 앞(광장 쪽 7m)에 서서 상호작용할 수 있는지
    const fx = s.x + Math.sin(s.rot) * 7, fz = s.z + Math.cos(s.rot) * 7;
    const st = f.safeSpotNear(fx, fz, s.rot);
    return { id: s.id, shifted: +Math.hypot(st.x - fx, st.z - fz).toFixed(2), stand: f.player.canStandAt(fx, fz, r3.colliders), far: +Math.hypot(fx - s.x, fz - s.z).toFixed(1) };
  });
  // 스폰 → 포탈 옆 → 광장 → 판매대까지 남북 대로에 충돌체가 없는지 (포탈은 옆으로 비켜 지나간다)
  let walkClear = true;
  for (let z = 100; z >= 2; z -= 6) if (!f.player.canStandAt(6, z, r3.colliders)) walkClear = false;
  // 서쪽 대로: 광장 서쪽 → 공룡 농장 입구
  for (let x = -46; x >= C.DINO_FARM.x + R.R3_FENCE_R + 4; x -= 6) if (!f.player.canStandAt(x, C.DINO_FARM.z, r3.colliders)) walkClear = false;
  const dinos = [...r3.dinos.values()].map((d) => ({ x: d.group.position.x, z: d.group.position.z }));
  let minPair = Infinity, maxDist = 0;
  for (let i = 0; i < dinos.length; i++) {
    maxDist = Math.max(maxDist, Math.hypot(dinos[i].x, dinos[i].z));
    for (let j = i + 1; j < dinos.length; j++) minPair = Math.min(minPair, Math.hypot(dinos[i].x - dinos[j].x, dinos[i].z - dinos[j].z));
  }
  // 34종을 모두 농장에 넣었을 때 울타리 안에 겹치지 않게 펼쳐지는지 (확인 후 원래 목록으로 되돌린다)
  const all = C.DINOSAURS.map((d) => ({ id: d.id, cm: d.maxCm * 0.6, kg: d.maxKg * 0.6 }));
  r3.syncFarm(all);
  const farm34 = [...r3.farmDinos.values()].map((d) => ({ x: d.x, z: d.z }));
  let farmMinPair = Infinity, farmMaxR = 0;
  for (let i = 0; i < farm34.length; i++) {
    farmMaxR = Math.max(farmMaxR, Math.hypot(farm34[i].x - C.DINO_FARM.x, farm34[i].z - C.DINO_FARM.z));
    for (let j = i + 1; j < farm34.length; j++) farmMinPair = Math.min(farmMinPair, Math.hypot(farm34[i].x - farm34[j].x, farm34[i].z - farm34[j].z));
  }
  const restored = r3.syncFarm(f.save.dinoFarm.dinos);
  return {
    half: R.R3_HALF, edge: R.R3_EDGE, fenceR: R.R3_FENCE_R, capacity: C.DINO_FARM.capacity,
    standRing, shopSafe, walkClear, dinos: dinos.length, minPair: +minPair.toFixed(1), maxDist: +maxDist.toFixed(0),
    farmCount: farm34.length, farmMaxR: +farmMaxR.toFixed(1), farmMinPair: +farmMinPair.toFixed(1), restored: restored === undefined ? 'ok' : restored,
  };
});
console.log('[grown]', JSON.stringify(grown));
check(grown.half >= 660 && grown.edge >= 560 && grown.edge / 250 >= 2, `선사시대 대륙 2배 이상 확장 (땅 반지름 ${grown.edge} · 지형 ${grown.half * 2})`);
check(grown.standRing >= 22, `예전 가장자리 바깥(반지름 430)까지 걸을 수 있는 땅 (${grown.standRing}/24)`);
check(grown.shopSafe.every((s) => s.shifted === 0 && s.stand && s.far === 7), '베이스캠프 상점 3곳 앞이 열린 땅 (상호작용 거리 안)');
check(grown.walkClear, '대로(스폰→포탈 옆→광장→판매대 · 광장→공룡 농장 입구)에 건물이 막지 않음');
check(grown.dinos >= 18 && grown.minPair > 12 && grown.maxDist > 120, `야생 공룡 ${grown.dinos}마리가 넓게 퍼져 배회 (최소 간격 ${grown.minPair}m · 가장 먼 곳 ${grown.maxDist}m)`);
check(grown.capacity === 34 && grown.farmCount === 34 && grown.farmMaxR <= grown.fenceR - 6 && grown.farmMinPair >= 6, `34종 공룡 농장 — 울타리 안에 고르게 (가장자리 ${grown.farmMaxR}m/${grown.fenceR}m · 최소 간격 ${grown.farmMinPair}m)`);

// 4c) 야생 공룡 최대 20마리 — 빠른 이동 뒤 새 자리 재충전 · 덫 포획 뒤 리스폰 · 135m 거리 컬링 · 48m 원거리 LOD
const wild = await p.evaluate(async () => {
  const f = window.fishing;
  const R = await import('/src/realm3.js');
  const C = await import('/src/config.js');
  const r3 = f.world.realm3;
  const W = { max: R.R3_WILD_MAX, gap: R.R3_WILD_MIN_GAP, minR: R.R3_WILD_SPAWN_MIN, maxR: R.R3_WILD_SPAWN_MAX, despawn: R.R3_WILD_DESPAWN, cull: R.R3_WILD_DINO_CULL };
  f.ui.closeSheet();
  // (1) 빠른 이동으로 멀리(태고의 호수) 옮기면 그 자리 둘레에 곧바로 최대 수만큼 다시 채운다
  const lake = C.REALM3_POIS.find((x) => x.id === 'r3lake');
  f.teleport(lake.x, lake.z, lake.yaw);
  let afterJump = [], countAfterJump = 0, waitedJump = 0;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 100)); waitedJump += 100;
    afterJump = [...r3.dinos.values()].map((d) => ({ hx: d.hx, hz: d.hz }));
    countAfterJump = r3.dinos.size;
    if (countAfterJump === W.max && afterJump.every((q) => Math.hypot(q.hx - lake.x, q.hz - lake.z) <= W.maxR + 0.5)) break;
  }
  let jumpMinPair = Infinity, jumpMaxDist = 0, jumpOut = 0;
  for (let i = 0; i < afterJump.length; i++) {
    const dd = Math.hypot(afterJump[i].hx - lake.x, afterJump[i].hz - lake.z);
    jumpMaxDist = Math.max(jumpMaxDist, dd);
    if (dd > W.maxR + 0.5) jumpOut++;
    for (let j = i + 1; j < afterJump.length; j++) jumpMinPair = Math.min(jumpMinPair, Math.hypot(afterJump[i].hx - afterJump[j].hx, afterJump[i].hz - afterJump[j].hz));
  }
  // (2) 덫으로 한 마리를 잡아 간 자리는 잠시 뒤 새 공룡으로 다시 채워진다
  const victim = [...r3.dinos.keys()][0];
  r3.removeDino(victim);
  const afterRemove = r3.dinos.size;
  let respawned = afterRemove, waited = 0;
  for (let i = 0; i < 50 && respawned < W.max; i++) {
    await new Promise((r) => setTimeout(r, 200)); waited += 200;
    respawned = r3.dinos.size;
  }
  // (3) 거리 컬링·LOD — 가까움(20m)은 리깅 그대로 · 중간(80m)은 정적 LOD · 먼 곳(150m)은 숨김
  f.teleport(0, 104, 0);
  for (let i = 0; i < 30 && r3.dinos.size < W.max; i++) await new Promise((r) => setTimeout(r, 100));
  const nearId = f.spawnDino('velociraptor', 0, 124);
  const midId = f.spawnDino('velociraptor', 0, 184);
  const farId = f.spawnDino('velociraptor', 0, 254);
  await new Promise((r) => setTimeout(r, 700));
  const read = (id) => {
    const d = r3.dinos.get(id);
    if (!d) return null;
    const dist = Math.hypot(d.group.position.x - f.player.pos.x, d.group.position.z - f.player.pos.z);
    return { dist: +dist.toFixed(1), groupVisible: d.group.visible, lod: !!d.lod, lodVisible: !!(d.lod && d.lod.visible), culled: !!d.culled };
  };
  const vis = { near: read(nearId), mid: read(midId), far: read(farId) };
  for (const id of [nearId, midId, farId]) if (id) r3.removeDino(id);
  return { W, countAfterJump, waitedJump, jumpMinPair: +jumpMinPair.toFixed(1), jumpMaxDist: +jumpMaxDist.toFixed(0), jumpOut, afterRemove, respawned, waited, vis };
});
console.log('[wild]', JSON.stringify(wild));
check(wild.W.max >= 18 && wild.W.max <= 22 && wild.W.gap < 28 && wild.W.minR < 45 && wild.W.maxR > 150 && wild.W.despawn > 240 && wild.W.cull === 135, `야생 공룡 상향 — 최대 ${wild.W.max}마리 · 간격 ${wild.W.gap}m · 스폰 ${wild.W.minR}~${wild.W.maxR}m · 정리 ${wild.W.despawn}m · 컬링 ${wild.W.cull}m`);
check(wild.countAfterJump === wild.W.max && wild.jumpOut === 0 && wild.jumpMinPair >= 12 && wild.jumpMaxDist > 110, `빠른 이동(호수) 직후 새 자리 둘레에 ${wild.countAfterJump}마리 재배치 (최소 간격 ${wild.jumpMinPair}m · 가장 먼 곳 ${wild.jumpMaxDist}m · 범위 밖 ${wild.jumpOut} · ${wild.waitedJump}ms)`);
check(wild.afterRemove === wild.W.max - 1 && wild.respawned === wild.W.max, `덫으로 한 마리를 잡은 뒤 리스폰 (${wild.afterRemove} → ${wild.respawned}, ${wild.waited}ms)`);
check(wild.vis.near && wild.vis.near.groupVisible && !wild.vis.near.lodVisible && wild.vis.mid && !wild.vis.mid.groupVisible && wild.vis.mid.lod && wild.vis.mid.lodVisible && wild.vis.far && !wild.vis.far.groupVisible && !wild.vis.far.lodVisible && wild.vis.far.culled, `야생 공룡 거리 컬링·LOD — 20m 리깅 표시 · 80m 정적 LOD · 150m 숨김 (${JSON.stringify(wild.vis)})`);

// 5) 3세계 상점: 덫 상점 · 미끼 상점 · 판매대
const shops = await p.evaluate(async () => {
  const f = window.fishing;
  f.setGold(200000);
  const out = {};
  f.openShop('trapshop');
  await new Promise((r) => setTimeout(r, 300));
  out.trapTitle = document.getElementById('sheet-title').textContent;
  out.trapCards = document.querySelectorAll('#sheet-body .card').length;
  out.buyT4 = !!document.querySelector('[data-act="buy-trap"][data-id="trap4"]');
  document.querySelector('[data-act="buy-trap"][data-id="trap1"]').click();
  await new Promise((r) => setTimeout(r, 200));
  document.querySelector('[data-act="buy-trap"][data-id="trap4"]').click();
  await new Promise((r) => setTimeout(r, 200));
  document.querySelector('[data-act="equip-trap"][data-id="trap4"]').click();
  await new Promise((r) => setTimeout(r, 200));
  out.traps = { ...f.save.traps }; out.equipTrap = f.save.equipTrap; out.goldAfter = f.save.gold;
  f.ui.closeSheet();
  f.openShop('r3bait');
  await new Promise((r) => setTimeout(r, 300));
  out.baitTitle = document.getElementById('sheet-title').textContent;
  out.dinoLure = document.getElementById('sheet-body').textContent.includes('공룡 유인 미끼');
  out.buyLure = !!document.querySelector('[data-act="buy-bait"][data-id="dino_lure"]');
  if (out.buyLure) { document.querySelector('[data-act="buy-bait"][data-id="dino_lure"]').click(); await new Promise((r) => setTimeout(r, 250)); }
  out.lureCount = f.save.baits.dino_lure || 0;
  f.ui.closeSheet();
  f.openShop('r3market');
  await new Promise((r) => setTimeout(r, 300));
  out.marketTitle = document.getElementById('sheet-title').textContent;
  f.ui.closeSheet();
  return out;
});
console.log('[shops]', JSON.stringify(shops));
check(shops.trapTitle.includes('덫 상점') && shops.trapCards === 4 && shops.buyT4, '덫 상점 · 등급별 덫 4종');
check(shops.traps.trap1 === 1 && shops.traps.trap4 === 1 && shops.equipTrap === 'trap4', `덫 구매·장착 (trap1 ${shops.traps.trap1}, trap4 ${shops.traps.trap4}, 장착 ${shops.equipTrap})`);
check(shops.goldAfter === 200000 - 280 - 24000, `덫 가격 차감 (나무 280G · 고대 마력 24,000G → 잔금 ${shops.goldAfter})`);
check(shops.baitTitle.includes('미끼') && shops.dinoLure && shops.buyLure && shops.lureCount >= 1, '선사시대 미끼 상점 · 공룡 유인 미끼 구매');
check(shops.marketTitle.includes('판매대'), '선사시대 판매대');

// 6) 덫 설치 · 공룡 포획 · 약한 덫 부서짐 · 도감/가방/수조 연동
const traps = await p.evaluate(async () => {
  const f = window.fishing;
  f.ui.closeSheet();
  f.teleport(0, 150, 0);
  await new Promise((r) => setTimeout(r, 500));
  const out = {};
  // 고급 덫(trap4)으로 티라노 포획
  f.placeTrap();
  out.trapsAfterPlace = f.world.realm3.traps.size;
  f.world.realm3.clearDinos();
  const did = f.spawnDino('tyrannosaurus', f.player.pos.x + 3, f.player.pos.z - 3);
  out.spawned = !!did;
  const res1 = f.forceTrapTrigger();
  out.res1 = res1 ? { ok: res1.ok, id: res1.dino && res1.dino.id } : null;
  out.bagTyr = f.save.bag.some((it) => it.id === 'tyrannosaurus');
  out.codexTyr = !!(f.save.codex.tyrannosaurus && f.save.codex.tyrannosaurus.n > 0);
  // 약한 나무 덫으로 트리케라톱스 → 부서짐
  f.ui.h.onAction('equip-trap', { id: 'trap1' });
  f.placeTrap();
  f.world.realm3.clearDinos();
  f.spawnDino('triceratops', f.player.pos.x + 2, f.player.pos.z - 2);
  const res2 = f.forceTrapTrigger();
  out.res2 = res2 ? { ok: res2.ok, reason: res2.reason, need: res2.need } : null;
  out.bagTrike = f.save.bag.some((it) => it.id === 'triceratops');
  out.trapsLeft = f.world.realm3.traps.size;
  // 3세계 공룡 농장에 공룡 넣기 → 3D 농장 동기화
  const idx = f.save.bag.findIndex((it) => it.id === 'tyrannosaurus');
  f.ui.h.onAction('farm-add', { i: idx });
  out.inFarm = f.save.dinoFarm.dinos.some((x) => x.id === 'tyrannosaurus');
  out.farm3d = f.world.realm3.farmDinos.size;
  out.islandTankHasDino = f.save.prehistoricTank.fish.some((x) => x.id === 'tyrannosaurus');
  // 공룡 농장 UI: 제목·목록·먹이 주기
  f.openDinoFarm();
  await new Promise((r) => setTimeout(r, 350));
  out.farmTitle = document.getElementById('sheet-title').textContent;
  out.farmUiBody = document.getElementById('sheet-body').textContent.includes('공룡 농장');
  out.farmRows = document.querySelectorAll('#sheet-body .bag-row').length;
  const fullBefore = f.save.dinoFarm.fullness;
  out.feedsBefore = f.save.feeds.normal || 0;
  f.save.feeds.normal = out.feedsBefore + 2;
  const btn = document.querySelector('[data-act="feed-farm"][data-id="normal"]');
  if (btn && !btn.disabled) btn.click(); else f.ui.h.onAction('feed-farm', { id: 'normal' });
  await new Promise((r) => setTimeout(r, 300));
  out.fed = f.save.dinoFarm.fed;
  out.fullAfter = f.save.dinoFarm.fullness;
  out.fullBefore = fullBefore;
  out.feedUntilSet = f.save.dinoFarm.feedUntil > 0;
  out.feeds = f.save.feeds.normal;
  f.ui.closeSheet();
  // 농장에서 가방으로 빼기
  f.ui.h.onAction('farm-remove', { i: 0 });
  out.removedToBag = f.save.bag.some((it) => it.id === 'tyrannosaurus') && f.save.dinoFarm.dinos.length === 0;
  out.farm3dAfterRemove = f.world.realm3.farmDinos.size;
  // 다시 방목해 두고 마무리
  f.ui.h.onAction('farm-add', { i: f.save.bag.findIndex((it) => it.id === 'tyrannosaurus') });
  out.farm3dFinal = f.world.realm3.farmDinos.size;
  return out;
});
console.log('[traps]', JSON.stringify(traps));
check(traps.trapsAfterPlace === 1, '덫 설치');
check(traps.res1 && traps.res1.ok && traps.res1.id === 'tyrannosaurus' && traps.bagTyr && traps.codexTyr, '고대 마력 덫으로 티라노사우루스 포획 → 가방·도감');
check(traps.res2 && !traps.res2.ok && traps.res2.reason === 'weak' && traps.res2.need === 2 && !traps.bagTrike, '약한 덫은 트리케라톱스에게 부서짐');
check(traps.trapsLeft === 0, '발동한 덫은 사라짐');
check(traps.inFarm && traps.farm3d === 1 && !traps.islandTankHasDino, '잡은 공룡을 공룡 농장에 넣음 → 3D 농장에 등장 (섬 유리 수조 아님)');
check(traps.farmTitle.includes('공룡 농장') && traps.farmUiBody && traps.farmRows >= 1, `공룡 농장 UI — 제목·목록 (${traps.farmTitle})`);
check(traps.fed >= 1 && traps.fullAfter > traps.fullBefore && traps.feedUntilSet && traps.feeds === traps.feedsBefore + 1, `공룡 농장 먹이 주기 — 포만감 ${traps.fullBefore}→${traps.fullAfter}, 먹이 ${traps.feedsBefore}→${traps.feeds}`);
check(traps.removedToBag && traps.farm3dAfterRemove === 0, '공룡 농장에서 가방으로 빼기 → 3D 농장에서 사라짐');
check(traps.farm3dFinal === 1, '다시 농장에 방목 → 3D 농장에 복귀');

// 7) 3세계 지형 둘러보기 & 3세계 빠른 이동
const tour = await p.evaluate(async () => {
  const f = window.fishing;
  const out = [];
  for (const id of ['r3lake', 'r3canyon', 'r3camp', 'r3farm']) {
    f.ui.h.onAction('travel', { id });
    await new Promise((r) => setTimeout(r, 500));
    out.push({ id, can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders), y: +f.player.pos.y.toFixed(1), place: f.ui.el.placeName ? f.ui.el.placeName.textContent : '' });
  }
  return out;
});
console.log('[r3 tour]', JSON.stringify(tour));
check(tour.every((x) => x.can && x.y > -1.15), '3세계 빠른 이동(태고의 호수·붉은 협곡·베이스캠프·공룡 농장) 안전 착지');
// 공룡 농장 입구로 가서 울타리·공룡 구경
const farmView = await p.evaluate(async () => {
  const f = window.fishing;
  const R = await import('/src/realm3.js');
  const C = await import('/src/config.js');
  f.teleport(C.DINO_FARM.x + R.R3_FENCE_R + 4, C.DINO_FARM.z - 1, Math.PI / 2);
  await new Promise((r) => setTimeout(r, 900));
  const r3 = f.world.realm3;
  return { fence: !!r3.fenceGroup, farmGroup: !!r3.farmGroup, farmDinos: r3.farmDinos.size, place: R.realm3PlaceNameAt(C.DINO_FARM.x, C.DINO_FARM.z), colliders: r3.colliders.length, y: +f.player.pos.y.toFixed(1) };
});
console.log('[farm view]', JSON.stringify(farmView));
check(farmView.fence && farmView.farmGroup && farmView.farmDinos >= 1, '울타리 공룡 농장 3D — 울타리·방목 중인 공룡');
check(farmView.place === '공룡 농장' && farmView.y > -1.15, `공룡 농장 장소명·지면 (${farmView.place}, y=${farmView.y})`);
await shot('realm3-farm');
const lakePoi = await p.evaluate(async () => { const C = await import('/src/config.js'); return C.REALM3_POIS.find((x) => x.id === 'r3lake'); });
await p.evaluate((v) => window.fishing.teleport(v.x, v.z, v.yaw), lakePoi);
await p.waitForTimeout(1600);
await shot('realm3-lake');
const canyonPoi = await p.evaluate(async () => { const C = await import('/src/config.js'); return C.REALM3_POIS.find((x) => x.id === 'r3canyon'); });
await p.evaluate((v) => window.fishing.teleport(v.x, v.z, v.yaw), canyonPoi);
await p.waitForTimeout(1600);
await shot('realm3-canyon');

// 8) 3세계 → 2세계 귀환 포탈
const back = await p.evaluate(async () => {
  const f = window.fishing;
  f.ui.h.onAction('travel', { id: 'r3portal' });
  await new Promise((r) => setTimeout(r, 400));
  return { x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders) };
});
check(back.can, '3세계 귀환 포탈 앞 착지');
const backOk = await p.evaluate(async () => {
  const f = window.fishing;
  f.goRealm('realm2');
  await new Promise((r) => setTimeout(r, 800));
  return { realm: f.world.realm, island: f.world.root.visible, r2: f.world.realm2.group.visible, r3: f.world.realm3.group.visible };
});
console.log('[realm3→realm2]', JSON.stringify(backOk));
check(backOk.realm === 'realm2' && backOk.r2 && !backOk.r3 && !backOk.island, '3세계 → 2세계 귀환');
const back1 = await p.evaluate(async () => {
  const f = window.fishing;
  f.goRealm('island');
  await new Promise((r) => setTimeout(r, 800));
  return { realm: f.world.realm, island: f.world.root.visible, r2: f.world.realm2.group.visible, r3: f.world.realm3.group.visible, errors: f.errors };
});
check(back1.realm === 'island' && back1.island && !back1.r2 && !back1.r3, '2세계 → 1세계 귀환');
check(errs.length === 0 && back1.errors.length === 0, `콘솔·런타임 오류 0 (${errs.length}/${back1.errors.length})`);

console.log(fail === 0 ? '✅ 2·3세계 확장·덫·공룡·용암·빠른 이동 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
