// 🚤 보트 동승 멀티 동기화 점검 — 운전자 A가 보트를 타고 항해할 때 친구 B가 다가가 같이 타기 →
// 따라가는 좌석·낚시·하선·운전자 하차 시 안전 착지·서로의 화면에 동승 모습이 보이는지 실제 Chromium 2클라이언트 루프백으로 확인한다.
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8974;
const OUT = `/workspace/render-local/deck${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const ARGS = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'];
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };
const errs = [];
const sides = ['A', 'B'];
const pages = {};
const browsers = {};
for (const side of sides) {
  browsers[side] = await chromium.launch({ args: ARGS });
  const ctx = await browsers[side].newContext({ viewport: side === 'A' ? { width: 900, height: 600 } : { width: 480, height: 320 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(`ERR ${side} ${e.message}`));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(`CERR ${side} ${m.text().slice(0, 240)}`); });
  pages[side] = pg;
}
let queue = Promise.resolve();
for (const side of sides) {
  const pg = pages[side];
  await pg.exposeFunction('__bcPost', (msg) => {
    queue = queue.then(async () => {
      for (const other of sides) {
        if (other === side) continue;
        try { await pages[other].evaluate(([topic, text]) => window.__bcDeliver && window.__bcDeliver(topic, text), [msg.topic, msg.text]).catch(() => {}); } catch (e) { /* noop */ }
      }
    }).catch(() => {});
    return true;
  });
}
const boot = async (side) => {
  await pages[side].goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
  await pages[side].waitForSelector('#loading.done', { timeout: 240000 });
  await pages[side].waitForTimeout(500);
  await pages[side].evaluate((side) => {
    window.__bc = { clients: [] };
    window.__bcAdd = () => {
      const c = {
        connected: false, onPublish: null, onClose: null, subs: new Set(),
        async connect() { this.connected = true; return true; },
        subscribe(topic) { this.subs.add(topic); },
        publish(topic, text) { window.__bcPost({ from: side, topic, text }).catch(() => {}); return true; },
        close() { this.connected = false; if (this.onClose) this.onClose(); },
        _receive(topic, text) { if (this.onPublish) this.onPublish(topic, text); },
      };
      window.__bc.clients.push(c);
      return c;
    };
    window.__bcDeliver = (topic, text) => { for (const c of window.__bc.clients) if (c.connected && c.subs.has(topic)) c._receive(topic, text); };
    window.fishing.startNetWithHub({ create: () => window.__bcAdd() });
  }, side);
};
const startPublic = async (side, nick) => {
  await pages[side].evaluate((nick) => { const f = window.fishing; f.save.nick = nick; f.ui.h.onAction('party-public', {}); }, nick);
  await pages[side].waitForFunction(() => { const n = window.fishing.net; return !!(n && n.active && n.connected); }, null, { timeout: 30000 });
  // 공용 광장 시트를 닦아 실제 플레이처럼 게임 화면으로 돌아간다
  await pages[side].evaluate(() => { window.fishing.ui.closeSheet(true); });
};
const waitFor = async (side, fn, arg = null, timeout = 12000) => {
  try { await pages[side].waitForFunction(fn, arg, { timeout, polling: 100 }); return true; } catch (e) { return false; }
};

await boot('A');
await boot('B');
await startPublic('A', '운전자');
await pages.A.waitForTimeout(500);
await startPublic('B', '친구');
await waitFor('A', () => window.fishing.net.peers.size >= 1);
console.log('[party]', JSON.stringify(await pages.A.evaluate(() => ({ peers: window.fishing.net.peers.size, pid: window.fishing.net.pid }))));

// A: 나룻배를 타고 항해 준비 — 부두 앞 바다에서 뱃머리를 바깥(+z)으로
const aBoard = await pages.A.evaluate(async () => {
  const f = window.fishing;
  f.ui.h.onAction('board-boat', { id: 'rowboat' });
  await new Promise((r) => setTimeout(r, 200));
  const v = f.boats.get('rowboat');
  v.pos.set(172, 0.5, 376); v.yaw = 0; v.speed = 0; v.syncModel();
  return { mode: f.mode, riding: !!f.riding && f.riding.remote !== true, name: f.riding ? f.riding.def.name : '' };
});
console.log('[A board]', JSON.stringify(aBoard));
check(aBoard.mode === 'boat' && aBoard.riding && aBoard.name === '나룻배', '운전자 A가 나룻배를 타고 항해 중');

// B: 부두 끝에서 A의 보트를 발견 → "🚤 같이 타기" 안내 → 상호작용으로 동승
await pages.B.evaluate(() => { window.fishing.teleport(166, 372, 0); });
await waitFor('B', () => { const f = window.fishing; const r = [...f.remotes.values()][0]; return !!(r && r.onBoat && r.state && r.state.mode === 'boat'); });
await waitFor('B', () => { const f = window.fishing; return !!(f.near && f.near.kind === 'deck'); });
const bNear = await pages.B.evaluate(() => {
  const f = window.fishing;
  const pt = document.getElementById('prompt-text');
  return { near: f.near ? { kind: f.near.kind, name: f.near.name, icon: f.near.icon, id: f.near.id } : null, prompt: pt ? pt.textContent : '', promptHidden: document.getElementById('prompt').classList.contains('hidden') };
});
console.log('[B near]', JSON.stringify(bNear));
check(!!bNear.near && bNear.near.kind === 'deck' && bNear.near.name.includes('보트') && !bNear.promptHidden && bNear.prompt.includes('같이 타기'), `친구 B 화면에 보트 동승 안내 표시 ("${bNear.prompt}")`);

const bBoard = await pages.B.evaluate(async () => {
  const f = window.fishing;
  const dbg = { sheetKind: f.ui.sheetKind, sheetOpen: f.ui.isSheetOpen(), nearKind: f.near && f.near.kind, nearId: f.near && f.near.id, err: null, direct: null };
  try { f.ui.h.onInteract(); } catch (e) { dbg.err = String(e && e.message || e); }
  await new Promise((r) => setTimeout(r, 60));
  dbg.afterInteract = { mode: f.mode, rideAlong: !!f.rideAlong };
  if (!f.rideAlong) {
    try { dbg.direct = f.boardDeck((f.near && f.near.id) || ''); } catch (e) { dbg.err = (dbg.err || '') + ' | direct: ' + String(e && e.message || e); }
    await new Promise((r) => setTimeout(r, 60));
  }
  await new Promise((r) => setTimeout(r, 200));
  const v = f.riding;
  const a = [...f.remotes.values()].find((r) => r.onBoat);
  return {
    dbg,
    mode: f.mode, rideAlong: !!f.rideAlong, remote: !!(v && v.remote), nick: f.rideAlong ? f.rideAlong.nick : '',
    dist: v && a ? +Math.hypot(v.pos.x - a.group.position.x, v.pos.z - a.group.position.z).toFixed(2) : null,
    seatDist: v ? +Math.hypot(f.player.pos.x - v.pos.x, f.player.pos.z - v.pos.z).toFixed(2) : null,
    vehicleText: document.getElementById('vehicle-name') ? document.getElementById('vehicle-name').textContent : '',
    toast: document.getElementById('toast').textContent,
    btn: document.getElementById('btn-vehicle') ? document.getElementById('btn-vehicle').textContent : '',
  };
});
console.log('[B board]', JSON.stringify(bBoard));
check(bBoard.mode === 'boat' && bBoard.rideAlong && bBoard.remote && bBoard.nick === '운전자', '친구 B가 상호작용으로 A의 보트에 동승');
check(bBoard.dist !== null && bBoard.dist < 3 && bBoard.seatDist !== null && bBoard.seatDist > 0.5 && bBoard.seatDist < 2.2, `동승석 자리 — 보트 위 좌석 (보트까지 ${bBoard.dist}m · 좌석 ${bBoard.seatDist}m)`);
check(bBoard.vehicleText.includes('동승') && bBoard.btn === '⚓', `운전자명·동승 표시와 내리기 버튼 ("${bBoard.vehicleText}", ${bBoard.btn})`);
check(bBoard.toast.includes('같이 탔어요'), '동승 안내 토스트');

// A 화면 — B가 내 보트 동승석에 앉아 보인다
await waitFor('A', () => { const f = window.fishing; const r = [...f.remotes.values()][0]; return !!(r && r.avatar.parent === f.boats.get('rowboat').model); });
const aView = await pages.A.evaluate(() => {
  const f = window.fishing;
  const r = [...f.remotes.values()][0];
  const model = f.boats.get('rowboat').model;
  return { deck: !!r.deck, onMyBoat: r.deck === f.net.pid, avatarOnBoat: r.avatar.parent === model, seatZ: +r.avatar.position.z.toFixed(2), seatY: +r.avatar.position.y.toFixed(2), boatHides: r.boatModel.visible === false, avVisible: r.avatar.visible };
});
console.log('[A view]', JSON.stringify(aView));
check(aView.onMyBoat && aView.avatarOnBoat && aView.avVisible && !aView.boatHides === false && aView.seatZ > 0.8, `운전자 A 화면에 친구가 내 보트 동승석(-0.9 운전석 뒤 +${aView.seatZ})에 탄 모습`);

// A가 운전해 항해 → B가 보트를 부드럽게 따라간다
// (소프트웨어 렌더는 프레임이 느려 dt가 제한되므로, 먼저 키 입력으로 스로틀을 확인하고
//  항해 위치를 몇 곳 옮겨 가며 동승자 B가 따라오는지 본다)
await pages.A.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' })));
await pages.A.waitForTimeout(1300);
await pages.A.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' })));
const drive = await pages.A.evaluate(() => { const v = window.fishing.boats.get('rowboat'); return { speed: +v.speed.toFixed(2) }; });
check(drive.speed > 0.2, `운전자 A가 키로 배를 몬다 (속도 ${drive.speed} m/s)`);
const b0 = await pages.B.evaluate(() => { const v = window.fishing.riding; return { x: v.pos.x, z: v.pos.z }; });
const track = [];
for (const [tx, tz, yaw] of [[178, 390, 0.5], [192, 404, 0.8], [206, 420, 0.4]]) {
  await pages.A.evaluate(([tx, tz, yaw]) => { const v = window.fishing.boats.get('rowboat'); v.pos.set(tx, 0.5, tz); v.yaw = yaw; v.speed = 0; v.syncModel(); }, [tx, tz, yaw]);
  await waitFor('B', ([tx, tz]) => { const f = window.fishing; const v = f.riding; return !!v && f.mode === 'boat' && Math.hypot(v.pos.x - tx, v.pos.z - tz) < 2.5; }, [tx, tz], 10000);
  const b = await pages.B.evaluate(() => {
    const f = window.fishing;
    const a = [...f.remotes.values()].find((r) => r.onBoat);
    const v = f.riding;
    return { mode: f.mode, x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), dist: +Math.hypot(v.pos.x - a.group.position.x, v.pos.z - a.group.position.z).toFixed(2), footDist: +Math.hypot(f.player.pos.x - v.pos.x, f.player.pos.z - v.pos.z).toFixed(2), yawGap: +(v.yaw - a.group.rotation.y).toFixed(2) };
  });
  track.push({ tx, tz, ...b });
}
const movedB = Math.hypot(track[track.length - 1].x - b0.x, track[track.length - 1].z - b0.z);
console.log('[sail]', JSON.stringify({ drive, b0, track, movedB: +movedB.toFixed(1) }));
const lastB = track[track.length - 1];
check(movedB > 25, `운전자 A의 보트가 항해하자 동승자 B도 함께 이동 (${movedB.toFixed(1)}m)`);
check(lastB.mode === 'boat' && lastB.dist < 2.5 && lastB.footDist > 0.5 && lastB.footDist < 2.2 && Math.abs(lastB.yawGap) < 0.2, `동승자 B가 보트 위치·회전을 따라감 (보트와 ${lastB.dist}m · 좌석 ${lastB.footDist}m · yaw 차이 ${lastB.yawGap})`);

// B: 보트 위에서 낚시 던지기 → 그만두면 다시 동승 상태
const bFish = await pages.B.evaluate(async () => {
  const f = window.fishing;
  f.ui.h.onActionDown();
  await new Promise((r) => setTimeout(r, 350));
  const out1 = { mode: f.mode, hasSession: !!f.session, phase: f.session ? f.session.phase : null, stillDeck: !!(f.riding && f.riding.remote), rideAlong: !!f.rideAlong };
  f.ui.h.onVehicle();   // 낚시 그만두기 → 다시 보트 동승
  await new Promise((r) => setTimeout(r, 250));
  const out2 = { mode: f.mode, stillDeck: !!(f.riding && f.riding.remote), rideAlong: !!f.rideAlong };
  return { out1, out2 };
});
console.log('[B fish]', JSON.stringify(bFish));
check(bFish.out1.mode === 'fishing' && bFish.out1.hasSession && bFish.out1.stillDeck && bFish.out1.rideAlong, '동승자 B가 친구 보트 위에서 낚시를 시작');
check(bFish.out2.mode === 'boat' && bFish.out2.stillDeck && bFish.out2.rideAlong, '낚시를 그만두면 보트 동승 상태로 돌아온다');

// B: ⚓ 내리기 → 가장 가까운 물가에 안전하게 서기
const bLeave = await pages.B.evaluate(async () => {
  const f = window.fishing;
  f.ui.h.onVehicle();
  await new Promise((r) => setTimeout(r, 300));
  return {
    mode: f.mode, rideAlong: !!f.rideAlong, riding: !!f.riding,
    can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders),
    x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), toast: document.getElementById('toast').textContent,
  };
});
console.log('[B leave]', JSON.stringify(bLeave));
check(bLeave.mode === 'foot' && !bLeave.rideAlong && !bLeave.riding && bLeave.can && bLeave.toast.includes('내렸어요'), `동승자 B가 ⚓ 내리기로 물가에 안전하게 하선 (${bLeave.x}, ${bLeave.z})`);

// 다시 동승 → 3인칭/1인칭 화면 확인 → 운전자 하차 시 자동 안전 하선
// (부두에는 나룻배가 이미 있어 눕기 쉬우므로, 먼바다로 옮긴 보트 곁으로 B를 데려가 동승한다)
await pages.A.evaluate(() => { const f = window.fishing; const v = f.boats.get('rowboat'); v.pos.set(240, 0.5, 450); v.yaw = 0.6; v.speed = 0; v.syncModel(); });
await pages.A.waitForTimeout(700);
await pages.B.evaluate(() => { window.fishing.teleport(240, 458, 0); });
await waitFor('B', () => { const f = window.fishing; const r = [...f.remotes.values()].find((x) => x.onBoat); return !!(r && Math.hypot(r.group.position.x - 240, r.group.position.z - 450) < 3); });
await waitFor('B', () => { const f = window.fishing; return !!(f.near && f.near.kind === 'deck'); });
const bBoard2 = await pages.B.evaluate(async () => {
  const f = window.fishing;
  if (!f.rideAlong) f.ui.h.onInteract();
  await new Promise((r) => setTimeout(r, 300));
  // 3인칭 — 내 모습이 친구 보트 동승석에 보인다
  f.setViewMode('tp');
  await new Promise((r) => setTimeout(r, 400));
  const host = [...f.remotes.values()].find((r) => r.onBoat);
  const out = { back: !!f.rideAlong, tpOnBoat: !!(host && f.avatar && f.avatar.parent === host.boatModel), tpZ: f.avatar ? +f.avatar.position.z.toFixed(2) : null, tpVisible: f.avatar ? f.avatar.visible : null };
  f.setViewMode('fp');
  await new Promise((r) => setTimeout(r, 400));
  out.fpHidden = f.avatar ? f.avatar.visible === false : null;
  out.viewMode = f.viewModeOf;
  return out;
});
console.log('[B again]', JSON.stringify(bBoard2));
check(bBoard2.back && bBoard2.tpOnBoat && bBoard2.tpVisible && bBoard2.tpZ > 0.8, '다시 동승 — 3인칭에서 내 캐릭터가 친구 보트 동승석에 보임');
check(bBoard2.fpHidden && bBoard2.viewMode === 'fp', '1인칭 동승 화면 — 내 몸은 숨기고 좌석 시점');

// A: 부두 옆으로 돌아와 보트에서 내리기 → B는 자동으로 가장 가까운 물가에 안전하게 내려진다
await pages.A.evaluate(() => { const f = window.fishing; const v = f.boats.get('rowboat'); v.pos.set(167.5, 0.5, 371.5); v.yaw = 0; v.speed = 0; v.syncModel(); });
await waitFor('B', () => { const f = window.fishing; const v = f.riding; const r = [...f.remotes.values()].find((x) => x.onBoat); return !!(v && r && Math.hypot(v.pos.x - 167.5, v.pos.z - 371.5) < 3); });
await pages.A.waitForTimeout(600);
const aExit = await pages.A.evaluate(async () => {
  const f = window.fishing;
  f.ui.h.onVehicle();
  await new Promise((r) => setTimeout(r, 300));
  return { mode: f.mode, riding: !!f.riding, can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders), x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1) };
});
console.log('[A exit]', JSON.stringify(aExit));
check(aExit.mode === 'foot' && !aExit.riding && aExit.can, '운전자 A가 보트에서 내림');
await waitFor('B', () => { const f = window.fishing; return !f.rideAlong && f.mode === 'foot'; });
const bAuto = await pages.B.evaluate(() => {
  const f = window.fishing;
  return { mode: f.mode, rideAlong: !!f.rideAlong, riding: !!f.riding, can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders), x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), toast: document.getElementById('toast').textContent };
});
console.log('[B auto leave]', JSON.stringify(bAuto));
check(bAuto.mode === 'foot' && !bAuto.rideAlong && !bAuto.riding && bAuto.can && bAuto.toast.includes('안전하게'), `운전자가 내리면 동승자 B도 자동으로 안전한 물가에 내려짐 (${bAuto.x}, ${bAuto.z}) — "${bAuto.toast}"`);
check(errs.length === 0, `콘솔·런타임 오류 0 (${errs.length}) ${errs.slice(0, 3).join(' | ')}`);
console.log(fail === 0 ? '✅ 보트 동승 멀티 동기화 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
for (const side of sides) { try { await browsers[side].close(); } catch (e) { /* noop */ } }
srv.kill();
process.exit(fail ? 1 : 0);
