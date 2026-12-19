// 🦖 1세계 선사시대 공룡 농장 점검 — 배치·상호작용·save.dinoFarm 공유(1↔3세계)·거리 컬링 (실제 Chromium/WebGL2)
// 실행: node qa/island-farm-check.mjs [outDir]
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const OUT = process.argv[2] || `/workspace/render-local/island-farm${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const port = 8941;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const ctx = await b.newContext({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 240)); });
let fail = 0;
const check = (c, m) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); if (!c) fail++; };
const shot = async (name) => { try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 120000 }); console.log('shot', name); } catch (e) { console.log('shot fail', name); } };

await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 180000 });
await p.waitForTimeout(900);

// 1) 월드 구성 — 1세계 농장(울타리·간판·여물통)과 콜라이더, POI
const worldInfo = await p.evaluate(async () => {
  const C = await import('/src/config.js');
  const f = window.fishing;
  const farm = f.world.islandFarm;
  const poi = C.POIS.find((x) => x.id === 'islandfarm');
  const farmCols = farm ? farm.colliders.length : 0;
  const colInWorld = farm ? farm.colliders.every((c) => f.world.colliders.some((w) => w.x === c.x && w.z === c.z)) : false;
  return {
    farm: !!farm, center: f.world.islandFarmPos, fenceR: f.world.islandFarmR, poi,
    fenceGroup: !!(farm && farm.fenceGroup), farmGroup: !!(farm && farm.farmGroup),
    farmCols, colInWorld, colliders: f.world.colliders.length,
    hasSign: !!(farm && farm.fenceGroup && farm.fenceGroup.children.length > 0),
    minimap: !!f.world.minimap, pois: C.POIS.length,
  };
});
console.log('[world]', JSON.stringify(worldInfo));
check(worldInfo.farm && worldInfo.fenceGroup && worldInfo.farmGroup, '1세계 공룡 농장 3D(울타리·방목 그룹) 존재');
check(worldInfo.poi && worldInfo.poi.name.includes('공룡 농장') && worldInfo.poi.x === worldInfo.center.x + worldInfo.fenceR + 5, `1세계 공룡 농장 POI 입구 앞 (${worldInfo.poi && worldInfo.poi.x}, ${worldInfo.poi && worldInfo.poi.z})`);
check(worldInfo.farmCols > 40 && worldInfo.colInWorld, `농장 울타리·여물통 충돌체 ${worldInfo.farmCols}개 월드에 반영`);
check(worldInfo.minimap, '1세계 미니맵 캔버스');

// 2) 빠른 이동(POI) → 입구 착지 → 상호작용 프롬프트 → 농장 UI
const travel = await p.evaluate(async () => {
  const f = window.fishing;
  f.ui.h.onAction('travel', { id: 'islandfarm' });
  await new Promise((r) => setTimeout(r, 500));
  const near0 = f.near || f.nearest();
  return { pos: [f.player.pos.x.toFixed(1), f.player.pos.z.toFixed(1)], near: near0 && { kind: near0.kind, name: near0.name }, place: document.getElementById('place-name') ? document.getElementById('place-name').textContent : '' };
});
console.log('[travel]', JSON.stringify(travel));
check(travel.near && travel.near.kind === 'dinoFarm' && travel.near.name === '공룡 농장', '1세계 농장 입구 빠른 이동 → 공룡 농장 상호작용 대상');
const promptTxt = await p.evaluate(async () => {
  const f = window.fishing;
  await new Promise((r) => setTimeout(r, 600));
  const el = document.getElementById('prompt');
  return { hidden: el ? el.classList.contains('hidden') : true, text: el ? el.textContent.trim() : '' };
});
console.log('[prompt]', JSON.stringify(promptTxt));
check(!promptTxt.hidden && promptTxt.text.includes('공룡 농장 · 열기'), `프롬프트 문구 "${promptTxt.text.replace(/\s+/g, ' ').slice(0, 40)}"`);
await shot('island-farm-gate');

// 3) 공룡 넣기 — 1세계 농장 UI에서 넣으면 3세계 농장과 같은 save.dinoFarm 목록·3D에 반영
const shared = await p.evaluate(async () => {
  const f = window.fishing;
  // 가방에 공룡 2종을 채운다 (save.codex + bag)
  for (const id of ['tyrannosaurus', 'triceratops']) {
    f.save.bag.push({ id, cm: 900, kg: 3000, value: 50000, at: Date.now() });
  }
  f.ui.setBagCount(f.save.bag.length);
  f.ui.h.onInteract();
  await new Promise((r) => setTimeout(r, 400));
  const out = {};
  out.title = document.getElementById('sheet-title') ? document.getElementById('sheet-title').textContent : '';
  out.open = f.ui.isSheetOpen();
  out.rows = document.querySelectorAll('#sheet-body .bag-row').length;
  // 1세계에서 넣기
  const i1 = f.save.bag.findIndex((x) => x.id === 'tyrannosaurus');
  f.ui.h.onAction('farm-add', { i: i1 });
  out.afterAdd = f.save.dinoFarm.dinos.map((d) => d.id);
  // 1세계 농장 3D에 등장 (가까우니 즉시 생성)
  await new Promise((r) => setTimeout(r, 500));
  out.island3d = f.world.islandFarm.farmDinos.size;
  out.islandGroupVis = f.world.islandFarm.farmGroup.visible;
  // 두 번째 공룡도
  const i2 = f.save.bag.findIndex((x) => x.id === 'triceratops');
  if (i2 >= 0) f.ui.h.onAction('farm-add', { i: i2 });
  await new Promise((r) => setTimeout(r, 400));
  out.afterAdd2 = f.save.dinoFarm.dinos.map((d) => d.id);
  out.island3d2 = f.world.islandFarm.farmDinos.size;
  f.ui.closeSheet();
  return out;
});
console.log('[shared]', JSON.stringify(shared));
check(shared.open && shared.title.includes('공룡 농장') && shared.rows >= 2, `1세계 농장 UI 열림 — ${shared.title} (${shared.rows}줄)`);
check(shared.afterAdd[0] === 'tyrannosaurus' && shared.island3d === 1, '1세계 UI에서 농장에 넣기 → 1세계 3D 농장에 등장');
check(shared.island3d2 === 2 && shared.afterAdd2.length === 2, '1세계 3D 농장에 2마리 방목');

// 4) 3세계에 가서도 같은 목록이 보이고, 3세계에서 빼면 1세계에서도 사라진다
const realm3 = await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const f = window.fishing;
  for (const id of ['core', 'frame', 'rune']) S.addPortalPart(f.save, id);
  f.world.setPortalActive(true);
  f.save.realm3Seen = true;
  f.goRealm('realm3', { silent: true });
  await new Promise((r) => setTimeout(r, 600));
  const out = { r3farm: f.world.realm3.farmDinos.size, list: f.save.dinoFarm.dinos.map((d) => d.id) };
  f.openDinoFarm();
  await new Promise((r) => setTimeout(r, 250));
  out.r3rows = document.querySelectorAll('#sheet-body .bag-row').length;
  // 3세계에서 첫 공룡을 가방으로
  f.ui.h.onAction('farm-remove', { i: 0 });
  await new Promise((r) => setTimeout(r, 250));
  out.afterRemoveList = f.save.dinoFarm.dinos.map((d) => d.id);
  out.r3farmAfter = f.world.realm3.farmDinos.size;
  f.ui.closeSheet();
  // 1세계로 돌아와 확인
  f.goRealm('island', { silent: true });
  await new Promise((r) => setTimeout(r, 600));
  f.teleport(319, 10, Math.PI / 2);
  await new Promise((r) => setTimeout(r, 500));
  out.island3dAfter = f.world.islandFarm.farmDinos.size;
  out.islandList = f.world.islandFarm.farmDinos.size;
  return out;
});
console.log('[realm3-shared]', JSON.stringify(realm3));
check(realm3.r3farm === 2 && realm3.r3rows === 2, '3세계 농장에도 같은 2마리 (save.dinoFarm 공유)');
check(realm3.r3farmAfter === 1 && realm3.afterRemoveList.length === 1, '3세계에서 빼면 1세계 목록에서도 빠짐');
check(realm3.island3dAfter === 1, '1세계 3D 농장에도 1마리만 남아 동기화');
await shot('island-farm-after');

// 5) 거리 컬링 — 농장이 멀면 공룡을 숨기고, 가까우면 다시 보인다 (근거리 리깅 · 원거리 LOD)
const cull = await p.evaluate(async () => {
  const f = window.fishing;
  // 멀리 (섬 반대편)
  f.teleport(-300, -100, 0);
  await new Promise((r) => setTimeout(r, 700));
  const farGrp = f.world.islandFarm.farmGroup.visible;
  const far = { grpVis: farGrp, dinosVis: farGrp ? [...f.world.islandFarm.farmDinos.values()].filter((d) => d.group.visible || (d.lod && d.lod.visible)).length : 0 };
  // 농장 입구
  f.teleport(319, 10, Math.PI / 2);
  await new Promise((r) => setTimeout(r, 700));
  const near = { grpVis: f.world.islandFarm.farmGroup.visible, dinosVis: [...f.world.islandFarm.farmDinos.values()].filter((d) => d.group.visible || (d.lod && d.lod.visible)).length, rigged: [...f.world.islandFarm.farmDinos.values()].filter((d) => d.group.visible).length, lod: [...f.world.islandFarm.farmDinos.values()].filter((d) => d.lod && d.lod.visible).length };
  const info = f.renderInfo;
  return { far, near, calls: info.calls, tris: info.tris };
});
console.log('[cull]', JSON.stringify(cull));
check(!cull.far.grpVis && cull.far.dinosVis === 0, '멀리(500m+) 있을 때 1세계 농장 공룡 렌더 안 함');
check(cull.near.grpVis && cull.near.dinosVis >= 1, `가까이 오면 공룡 보임 (리깅 ${cull.near.rigged} · LOD ${cull.near.lod})`);
check(cull.calls < 900, `1세계 농장 근처 draw call ${cull.calls} (<900, 최적화 전 1520) · 삼각형 ${cull.tris}`);

check(errs.length === 0, `콘솔·런타임 오류 0 (${errs.length})`);
if (errs.length) console.log(errs.slice(0, 5));
console.log(fail === 0 ? '✅ 1세계 선사시대 공룡 농장 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
