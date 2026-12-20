// 🎉 운영자 이벤트 멀티 동기화 점검 — 운영자 A가 이벤트를 켜고 끄면 다른 클라이언트 B와 중간 입장 C에도
// 같은 이벤트(남은 시간·배율·HUD 배너·토스트·실제 골드 배수)가 적용되는지 실제 Chromium(WebGL2) 3클라이언트 루프백으로 확인한다.
// 페이지 사이의 MQTT 대신 Node가 메시지를 중계하는 메모리 브리지를 쓴다. (클라이언트마다 브라우저 프로세스를 따로 둔다)
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8973;
const OUT = `/workspace/render-local/opsync${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const ARGS = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'];
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };
const errs = [];
const sides = ['A', 'B', 'C'];
const pages = {};
const browsers = {};
for (const side of sides) {
  browsers[side] = await chromium.launch({ args: ARGS });
  const ctx = await browsers[side].newContext({ viewport: side === 'A' ? { width: 900, height: 600 } : { width: 420, height: 280 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(`ERR ${side} ${e.message}`));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(`CERR ${side} ${m.text().slice(0, 240)}`); });
  pages[side] = pg;
}
// 루프백 브리지 — 한 페이지가 publish하면 다른 모든 페이지의 구독 클라이언트에 전달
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
const boot = async (side, quality = 'medium') => {
  await pages[side].goto(`http://127.0.0.1:${port}/index.html?quality=${quality}&t=${Date.now()}`, { waitUntil: 'load' });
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
};
// 다른 클라이언트 화면이 원하는 상태가 될 때까지 기다린다 (느린 소프트웨어 렌더에서도 흔들리지 않게)
const waitFor = async (side, fn, arg = null, timeout = 12000) => {
  try { await pages[side].waitForFunction(fn, arg, { timeout, polling: 100 }); return true; } catch (e) { return false; }
};

await boot('A', 'medium');
await boot('B');
await boot('C');
await startPublic('A', '운영자');
await pages.A.waitForTimeout(600);
await startPublic('B', '친구');
await waitFor('A', () => window.fishing.net.peers.size >= 1);
const party = await pages.A.evaluate(() => ({ players: window.fishing.net.peers.size, room: window.fishing.net.roomCode }));
console.log('[party]', JSON.stringify(party));
check(party.players >= 1 && party.room === 'PUBLIC', '운영자 A와 친구 B가 같은 공용 광장에 접속');

// A: 운영자 모드 ON → 이벤트 4종 켜기 (UI 버튼 클릭)
const aOn = await pages.A.evaluate(async () => {
  const f = window.fishing;
  f.submitSampleCode('샘플보기 피클 낚시');
  await new Promise((r) => setTimeout(r, 200));
  for (const id of ['gold', 'fever', 'luck', 'fossil']) { document.querySelector(`[data-op-event="${id}"]`).click(); await new Promise((r) => setTimeout(r, 120)); }
  const o = f.operator;
  return { active: o.active, ids: o.buffs.map((b) => b.id), gold: o.gold, luck: o.luck, fossil: o.fossil, local: o.local, remote: o.remote };
});
console.log('[A on]', JSON.stringify(aOn));
check(aOn.active && aOn.ids.length === 4 && aOn.gold === 3 && aOn.luck >= 1.8 && aOn.fossil === 3 && aOn.local && !aOn.remote, '운영자 A가 이벤트 4종 실행 (골드×3 · 화석×3 · 확률 UP)');

// B: 다른 플레이어 화면에도 즉시 같은 이벤트가 활성화되고 배너·토스트가 보인다
await waitFor('B', () => { const o = window.fishing.operator; return o.buffs.length === 4 && o.gold === 3 && o.fossil === 3; });
const bState = await pages.B.evaluate(() => {
  const f = window.fishing;
  const o = f.operator;
  const banner = document.getElementById('op-banner');
  return {
    ids: o.buffs.map((x) => x.id), remain: Object.fromEntries(o.buffs.map((x) => [x.id, Math.round(x.remain / 1000)])),
    gold: o.gold, luck: o.luck, fossil: o.fossil, remote: o.remote, local: o.local, active: o.active,
    bannerHidden: banner.classList.contains('hidden'), bannerText: banner.textContent,
    toast: document.getElementById('toast').textContent,
    panelHidden: document.getElementById('op-panel').classList.contains('hidden'), bodyOp: document.body.classList.contains('operator'),
  };
});
console.log('[B state]', JSON.stringify({ ...bState, bannerText: undefined }));
check(bState.ids.length === 4 && bState.ids.includes('gold') && bState.ids.includes('luck') && bState.ids.includes('fever') && bState.ids.includes('fossil') && bState.remote && !bState.local && !bState.active, '친구 B 화면에도 운영자 이벤트 4종 활성 (원격 이벤트 · 일반 플레이어)');
check(bState.gold === 3 && bState.luck >= 1.8 && bState.fossil === 3, `친구 B에게도 배율 그대로 적용 (gold ×${bState.gold} · luck ${bState.luck} · fossil ×${bState.fossil})`);
check(!bState.bannerHidden && bState.bannerText.includes('운영자 이벤트 진행 중') && bState.bannerText.includes('골드 2배') && bState.bannerText.includes('전설/신화'), '친구 B 화면에 운영자 이벤트 배너·남은 시간 표시');
check(bState.toast.includes('운영자 이벤트') && bState.toast.includes('확률 UP'), '친구 B 화면에 이벤트 시작 토스트');
check(bState.panelHidden && !bState.bodyOp, '일반 플레이어 B에게는 운영자 패널이 열리지 않음');
check(bState.remain.gold >= 165 && bState.remain.gold <= 180 && bState.remain.luck >= 105, `남은 시간 동기화 (gold ${bState.remain.gold}초 · luck ${bState.remain.luck}초)`);
await pages.B.screenshot({ path: `${OUT}/B-banner.png`, timeout: 60000 }).catch(() => {});

// B: 실제 효과 — 골드 이벤트(×2) × 피버(×1.5) = 판매 골드 3배
const bEffect = await pages.B.evaluate(async () => {
  const f = window.fishing;
  f.forceCatch('bungeo');
  const before = f.save.gold;
  const idx = f.save.bag.length - 1;
  const val = f.save.bag[idx].value;
  f.ui.h.onAction('sell-bag', { i: idx });
  await new Promise((r) => setTimeout(r, 250));
  return { gain: f.save.gold - before, val, toast: document.getElementById('toast').textContent };
});
console.log('[B effect]', JSON.stringify(bEffect));
check(bEffect.gain === Math.round(bEffect.val * 3), `친구 B 판매에 골드 이벤트 적용 (${bEffect.val} → ${bEffect.gain})`);

// A: 새로 늘어난 운영자 이벤트 6종(화석 러시·포탈 광풍·거대화·전설 출몰·공룡 대이동·초고속 입질)도 B에게 그대로 동기화되는지
const NEW_EVS = ['rush', 'portal', 'giant', 'legend', 'dino', 'fastbite'];
await pages.A.evaluate(async (ids) => {
  for (const id of ids) { document.querySelector(`[data-op-event="${id}"]`).click(); await new Promise((r) => setTimeout(r, 110)); }
}, NEW_EVS);
const syncedNew = await waitFor('B', () => window.fishing.operator.buffs.length === 10 && window.fishing.operator.portal === 3);
const bNew = await pages.B.evaluate(() => {
  const o = window.fishing.operator;
  return {
    ids: o.buffs.map((x) => x.id), portal: o.portal, giant: o.giant, fast: o.fast, dino: o.dino, fossil: o.fossil, luck: o.luck,
    banner: document.getElementById('op-banner').textContent,
    portalClass: document.body.classList.contains('op-live-portal'),
  };
});
console.log('[B new events]', JSON.stringify({ ...bNew, banner: undefined }));
check(syncedNew && NEW_EVS.every((id) => bNew.ids.includes(id)), `새 운영자 이벤트 6종도 친구 B에게 동기화 (${bNew.ids.length}종)`);
check(bNew.portal === 3 && bNew.giant > 1.5 && bNew.fast < 0.5 && bNew.dino === true && bNew.fossil === 18 && bNew.luck >= 3.5, `새 이벤트 효과가 B에게도 적용 (포탈 ×${bNew.portal} · 거대화 ${bNew.giant} · 입질 ${bNew.fast} · 화석 ×${bNew.fossil} · luck ${bNew.luck})`);
check(bNew.banner.includes('차원 포탈 광풍') && bNew.banner.includes('공룡 대이동') && bNew.portalClass, '새 이벤트도 B 배너·화면 빛 효과 표시');
// A: 새 이벤트를 다시 끄면 B에서도 사라지고 원래 4종만 남는다
await pages.A.evaluate(async (ids) => {
  for (const id of ids) { document.querySelector(`[data-op-event="${id}"]`).click(); await new Promise((r) => setTimeout(r, 110)); }
}, NEW_EVS);
const newOff = await waitFor('B', () => { const o = window.fishing.operator; return o.buffs.length === 4 && o.portal === 1 && o.fast === 1 && o.dino === false; });
check(newOff, '새 이벤트를 끄면 B에서도 즉시 해제 (원래 4종만 남음)');

// A: 이벤트 끄기 (켜져 있는 버튼을 다시 클릭) → B에도 즉시 종료
await pages.A.evaluate(() => document.querySelector('[data-op-event="gold"]').click());
await waitFor('B', () => { const o = window.fishing.operator; return o.buffs.length === 3 && !o.buffs.some((x) => x.id === 'gold'); });
const bOff = await pages.B.evaluate(() => {
  const f = window.fishing;
  const o = f.operator;
  return { ids: o.buffs.map((x) => x.id), gold: o.gold, toast: document.getElementById('toast').textContent };
});
console.log('[B after off]', JSON.stringify(bOff));
check(!bOff.ids.includes('gold') && bOff.ids.includes('fever') && bOff.ids.includes('luck') && bOff.gold === 1.5, `운영자 A가 골드 이벤트를 끄면 B에서도 즉시 꺼짐 (남은 것 ${JSON.stringify(bOff.ids)} · gold ×${bOff.gold})`);
check(bOff.toast.includes('운영자 이벤트 종료') && bOff.toast.includes('골드 2배'), '친구 B 화면에 이벤트 종료 토스트');

// C: 이벤트가 진행 중일 때 중간에 들어온 플레이어도 상태 동기화로 같은 이벤트를 받는다 (C는 미리 부팅해 둔 채 지금 입장)
await startPublic('C', '늦게');
await waitFor('C', () => window.fishing.operator.buffs.length >= 3);
const cState = await pages.C.evaluate(() => {
  const f = window.fishing;
  const o = f.operator;
  const banner = document.getElementById('op-banner');
  return {
    ids: o.buffs.map((x) => x.id), gold: o.gold, luck: o.luck, fossil: o.fossil, remote: o.remote,
    remain: Object.fromEntries(o.buffs.map((x) => [x.id, Math.round(x.remain / 1000)])),
    bannerHidden: banner.classList.contains('hidden'), bannerText: banner.textContent, toast: document.getElementById('toast').textContent,
  };
});
console.log('[C state]', JSON.stringify({ ...cState, bannerText: undefined }));
check(cState.ids.includes('luck') && cState.ids.includes('fever') && cState.ids.includes('fossil') && !cState.ids.includes('gold'), '중간에 들어온 C도 진행 중 이벤트 동기화 (끈 골드 이벤트는 빠지고 luck·fever·fossil만)');
check(cState.luck >= 1.8 && cState.fossil === 3 && cState.gold === 1.5 && cState.remote, `중간 입장 C에게도 배율 적용 (luck ${cState.luck} · fossil ×${cState.fossil} · gold ×${cState.gold})`);
check(!cState.bannerHidden && cState.bannerText.includes('운영자 이벤트 진행 중') && cState.bannerText.includes('화석 확률 UP'), '중간 입장 C 화면에도 이벤트 배너 표시');
check(cState.toast.includes('운영자 이벤트'), '중간 입장 C 화면에 진행 중 이벤트 안내 토스트');
check(cState.remain.fever > 10 && cState.remain.fever <= 90, `남은 시간도 이어서 흐른다 (fever ${cState.remain.fever}초)`);

// A가 남은 이벤트를 모두 끄면 C의 이벤트·배너도 사라진다
await pages.A.evaluate(async () => {
  for (const id of ['luck', 'fever', 'fossil']) { document.querySelector(`[data-op-event="${id}"]`).click(); await new Promise((r) => setTimeout(r, 120)); }
});
await waitFor('C', () => window.fishing.operator.buffs.length === 0);
const cOff = await pages.C.evaluate(() => { const o = window.fishing.operator; return { ids: o.buffs.map((x) => x.id), luck: o.luck, gold: o.gold, fossil: o.fossil, bannerHidden: document.getElementById('op-banner').classList.contains('hidden') }; });
console.log('[C after all off]', JSON.stringify(cOff));
check(cOff.ids.length === 0 && cOff.luck === 0 && cOff.gold === 1 && cOff.fossil === 1 && cOff.bannerHidden, '운영자가 모든 이벤트를 끄면 C의 이벤트·배너도 사라짐');

// 운영자 본인 화면에서도 모두 꺼짐
const aEnd = await pages.A.evaluate(() => { const o = window.fishing.operator; return { ids: o.buffs.map((x) => x.id), remote: o.remote, local: o.local, bannerHidden: document.getElementById('op-banner').classList.contains('hidden') }; });
check(aEnd.ids.length === 0 && aEnd.bannerHidden, '운영자 A 화면에서도 모두 꺼짐');

check(errs.length === 0, `콘솔·런타임 오류 0 (${errs.length}) ${errs.slice(0, 3).join(' | ')}`);
console.log(fail === 0 ? '✅ 운영자 이벤트 멀티 동기화 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
for (const side of sides) { try { await browsers[side].close(); } catch (e) { /* noop */ } }
srv.kill();
process.exit(fail ? 1 : 0);
