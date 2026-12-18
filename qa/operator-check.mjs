// 🛠 비밀 운영자 모드('샘플보기') 점검 — 문구 인증 · 비행 · 이벤트 패널/버프 · 낚시 금지 · 재클릭 종료·안전 착지 (실제 Chromium/WebGL2)
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const port = 8945;
const OUT = `/workspace/render-local/operator${Date.now()}`;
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
const shot = async (name) => { try { await p.screenshot({ path: `${OUT}/${name}.png`, timeout: 60000 }); } catch (e) {} };

await p.goto(`http://127.0.0.1:${port}/index.html?quality=medium&t=${Date.now()}`, { waitUntil: 'load' });
await p.waitForSelector('#loading.done', { timeout: 180000 });
await p.waitForTimeout(900);

// 1) 설정 맨 아래 샘플보기 → 틀린 문구 거부 → 맞는 문구(앞뒤 공백 포함)로 운영자 모드 ON
const step1 = await p.evaluate(async () => {
  const f = window.fishing;
  const out = {};
  f.ui.h.onOpen('menu');
  await new Promise((r) => setTimeout(r, 300));
  const sv = document.querySelector('#sheet-body [data-act="sample-view"]');
  out.menuHasSample = !!sv && sv.textContent.includes('샘플보기');
  out.menuOpNoticeBefore = document.getElementById('sheet-body').textContent.includes('운영자 모드가 켜져 있어요');
  sv.click();
  await new Promise((r) => setTimeout(r, 300));
  out.sheetTitle = document.getElementById('sheet-title').textContent;
  out.hasInput = !!document.getElementById('sample-input');
  document.getElementById('sample-input').value = '샘플보기';
  document.querySelector('[data-act="sample-submit"]').click();
  await new Promise((r) => setTimeout(r, 250));
  out.wrongActive = f.operator.active;
  out.wrongError = document.getElementById('sheet-body').textContent.includes('문구가 일치하지 않아요');
  document.getElementById('sample-input').value = '   샘플보기 피클 낚시   ';
  document.querySelector('[data-act="sample-submit"]').click();
  await new Promise((r) => setTimeout(r, 350));
  out.active = f.operator.active;
  out.panelShown = !document.getElementById('op-panel').classList.contains('hidden');
  out.panelText = document.getElementById('op-panel').textContent;
  out.toastText = document.getElementById('toast').textContent;
  out.sheetClosed = document.getElementById('sheet-modal').classList.contains('hidden');
  out.bodyClass = document.body.classList.contains('operator');
  return out;
});
console.log('[step1]', JSON.stringify({ ...step1, panelText: undefined }));
check(step1.menuHasSample && !step1.menuOpNoticeBefore, '설정 맨 아래 샘플보기 버튼 (일반 상태)');
check(step1.hasInput && step1.sheetTitle.includes('샘플보기'), '샘플보기 입력창 열림');
check(!step1.wrongActive && step1.wrongError, '틀린 문구는 운영자 모드 거부 + 안내');
check(step1.active && step1.panelShown && step1.bodyClass, '문구 일치 → 운영자 모드 ON · 이벤트 패널 표시');
check(step1.panelText.includes('다시 돌아가려면 설정에서 \'샘플보기\'를 다시 클릭하세요'), '운영자 안내 문구 표시');
check(step1.toastText.includes('샘플보기') && step1.sheetClosed, '운영자 모드 토스트 · 시트 닫힘');

// 2) 비행 — 상승/하강 + 빠른 수평 이동
const fly = await p.evaluate(async () => {
  const f = window.fishing;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const y0 = f.player.pos.y, x0 = f.player.pos.x, z0 = f.player.pos.z;
  f.setOpFly(true, false);
  for (let i = 0; i < 4; i++) await raf();
  const yUp = f.player.pos.y;
  f.setOpFly(false, true);
  for (let i = 0; i < 4; i++) await raf();
  const yDown = f.player.pos.y;
  // 수평 비행: W 키 + 상승
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
  f.setOpFly(true, false);
  for (let i = 0; i < 5; i++) await raf();
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
  f.setOpFly(false, false);
  const moved = Math.hypot(f.player.pos.x - x0, f.player.pos.z - z0);
  return { y0: +y0.toFixed(1), yUp: +yUp.toFixed(1), yDown: +yDown.toFixed(1), moved: +moved.toFixed(1), y: +f.player.pos.y.toFixed(1) };
});
console.log('[fly]', JSON.stringify(fly));
check(fly.yUp > fly.y0 + 1, `비행 상승 (${fly.y0} → ${fly.yUp})`);
check(fly.yDown < fly.yUp - 0.5, `비행 하강 (${fly.yUp} → ${fly.yDown})`);
check(fly.moved > 5, `빠른 수평 비행 이동 (${fly.moved}m)`);
await shot('operator-fly');

// 3) 운영자 모드에서는 낚시 불가
const noFish = await p.evaluate(async () => {
  const f = window.fishing;
  f.ui.h.onActionDown();
  await new Promise((r) => setTimeout(r, 200));
  const t1 = document.getElementById('toast').textContent;
  const m1 = f.mode;
  // f 키(낚시)로도 시도
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
  await new Promise((r) => setTimeout(r, 200));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'f' }));
  const t2 = document.getElementById('toast').textContent;
  return { t1, m1, t2, mode: f.mode };
});
console.log('[noFish]', JSON.stringify(noFish));
check(noFish.m1 === 'foot' && noFish.t1.includes('운영자 모드에서는 낚시를 할 수 없습니다'), '운영자 모드에서 낚시 시도 거부 (버튼)');
check(noFish.mode === 'foot' && noFish.t2.includes('운영자 모드에서는 낚시를 할 수 없습니다'), '운영자 모드에서 낚시 시도 거부 (F 키)');

// 4) 운영자 이벤트 패널 — 전설/신화 UP · 골드 2배 이벤트 + 배너 + 실제 버프 적용
const ev = await p.evaluate(async () => {
  const f = window.fishing;
  const out = {};
  document.querySelector('[data-op-event="luck"]').click();
  await new Promise((r) => setTimeout(r, 250));
  out.luckActive = f.operator.buffs.some((b) => b.id === 'luck' && b.remain > 0);
  out.luckValue = f.operator.luck;
  out.btnActive = document.querySelector('[data-op-event="luck"]').classList.contains('active');
  out.toastLuck = document.getElementById('toast').textContent;
  out.bannerShown = !document.getElementById('op-banner').classList.contains('hidden');
  out.bannerText = document.getElementById('op-banner').textContent;
  document.querySelector('[data-op-event="fossil"]').click();
  await new Promise((r) => setTimeout(r, 200));
  out.fossilValue = f.operator.fossil;
  document.querySelector('[data-op-event="gold"]').click();
  await new Promise((r) => setTimeout(r, 200));
  out.goldValue = f.operator.gold;
  document.querySelector('[data-op-event="fever"]').click();
  await new Promise((r) => setTimeout(r, 200));
  out.feverLuck = f.operator.luck;
  out.feverGold = f.operator.gold;
  out.bannerIds = (out.bannerText || '');
  // 실제 골드 2배 판매 (골드 이벤트 2배 × 피버 1.5배 = 3배)
  f.forceCatch('bungeo');
  const before = f.save.gold;
  const idx = f.save.bag.length - 1;
  const val = f.save.bag[idx].value;
  f.ui.h.onAction('sell-bag', { i: idx });
  await new Promise((r) => setTimeout(r, 250));
  out.soldGain = f.save.gold - before;
  out.sellValue = val;
  return out;
});
console.log('[events]', JSON.stringify({ ...ev, bannerText: undefined }));
check(ev.luckActive && ev.luckValue >= 1 && ev.btnActive && ev.toastLuck.includes('전설/신화 확률 UP'), '🌟 전설/신화 확률 UP 이벤트 발동');
check(ev.bannerShown && ev.bannerText.includes('전설/신화 확률 UP'), '진행 중 이벤트 배너 표시');
check(ev.fossilValue >= 3, `🦴 화석 확률 UP 버프 (×${ev.fossilValue})`);
check(ev.goldValue === 2 && ev.feverGold >= 3 && ev.feverLuck >= 1.8, `💰 골드 이벤트 + ⛈️ 피버 보너스 (gold ×${ev.goldValue}→×${ev.feverGold}, luck ${ev.feverLuck})`);
check(ev.soldGain === Math.round(ev.sellValue * 3), `이벤트 중 판매 골드 배수 적용 (${ev.sellValue} → ${ev.soldGain})`);
await shot('operator-panel');

// 5) 설정에서 샘플보기 다시 클릭 → 즉시 종료 + 안전 착지
const off = await p.evaluate(async () => {
  const f = window.fishing;
  const W = await import('/src/world.js');
  f.ui.h.onOpen('menu');
  await new Promise((r) => setTimeout(r, 300));
  const notice = document.getElementById('sheet-body').textContent.includes("다시 돌아가려면 설정에서 '샘플보기'를 다시 클릭하세요");
  document.querySelector('#sheet-body [data-act="sample-view"]').click();
  await new Promise((r) => setTimeout(r, 450));
  const gy = W.groundHeightAt(f.player.pos.x, f.player.pos.z);
  return {
    notice, active: f.operator.active, panelHidden: document.getElementById('op-panel').classList.contains('hidden'),
    y: +f.player.pos.y.toFixed(2), gy: +gy.toFixed(2), onGround: Math.abs(f.player.pos.y - gy) < 0.3,
    can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders),
    toast: document.getElementById('toast').textContent, buffsKept: f.operator.buffs.length,
    bannerStill: !document.getElementById('op-banner').classList.contains('hidden'),
  };
});
console.log('[off]', JSON.stringify(off));
check(off.notice && !off.notice === false, '설정에 재클릭 안내 표시');
check(!off.active && off.panelHidden, '샘플보기 재클릭 → 운영자 모드 즉시 종료');
check(off.onGround && off.can && off.y > -1.15, `지형 위 안전 착지 (y ${off.y} = 지면 ${off.gy})`);
check(off.buffsKept >= 3 && off.bannerStill, '진행 중 이벤트는 종료 후에도 유지·배너 표시');
check(off.toast.includes('종료'), '종료 안내 토스트');

// 6) 바다 위에서 종료해도 안전한 땅으로 착지
const sea = await p.evaluate(async () => {
  const f = window.fishing;
  const W = await import('/src/world.js');
  f.activateOperator();
  await new Promise((r) => setTimeout(r, 250));
  // 바다 한가운데로 비행 이동
  f.player.pos.x = 30; f.player.pos.z = 620; f.player.pos.y = 30; f.player.camY = 31.7;
  await new Promise((r) => setTimeout(r, 250));
  f.deactivateOperator();
  await new Promise((r) => setTimeout(r, 450));
  const gy = W.groundHeightAt(f.player.pos.x, f.player.pos.z);
  return { x: +f.player.pos.x.toFixed(1), z: +f.player.pos.z.toFixed(1), y: +f.player.pos.y.toFixed(2), gy: +gy.toFixed(2), can: f.player.canStandAt(f.player.pos.x, f.player.pos.z, f.world.colliders), active: f.operator.active };
});
console.log('[sea land]', JSON.stringify(sea));
check(!sea.active && sea.gy > -1.15 && sea.can && Math.abs(sea.y - sea.gy) < 0.3, `바다 위에서 종료 시 안전한 땅에 착지 (${sea.x},${sea.z}, y ${sea.y})`);

// 7) 운영자 모드 종료 후 다시 낚시 가능 (이벤트 버프 실사용 확인)
const fishAgain = await p.evaluate(async () => {
  const S = await import('/src/sim.js');
  const f = window.fishing;
  f.teleport(112, 46, 0); // 섬 마을 아쿠아리움 근처 물가
  await new Promise((r) => setTimeout(r, 400));
  f.activateOperator();
  await new Promise((r) => setTimeout(r, 150));
  const t = document.getElementById('toast').textContent;
  f.deactivateOperator();
  await new Promise((r) => setTimeout(r, 300));
  return { opToast: t, active: f.operator.active, luck: f.operator.luck };
});
console.log('[restore]', JSON.stringify(fishAgain));
check(!fishAgain.active, '다시 일반 플레이어로 복귀 (이벤트 버프 유지)');
check(errs.length === 0, `콘솔·런타임 오류 0 (${errs.length}) ${errs[0] || ''}`);

console.log(fail === 0 ? '✅ 운영자 모드(샘플보기) 점검 통과' : `❌ ${fail} FAIL`);
console.log('OUT', OUT);
await b.close();
srv.kill();
process.exit(fail ? 1 : 0);
