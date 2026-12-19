// 🔍 '샘플보기'(운영자 코드) 입력 점검 — 문구 정규화·엔터 제출·모바일 입력 가능 여부
// 실행: node qa/sample-check.mjs
import { chromium } from '/workspace/.headless/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const port = 8941;
const OUT = `/workspace/render-local/sample${Date.now()}`;
fs.mkdirSync(OUT, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: '/workspace/Fishing-', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
let fail = 0;
const check = (cond, msg) => { console.log((cond ? 'ok  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; };

const openSample = async (ctx) => {
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('ERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CERR ' + m.text().slice(0, 200)); });
  await p.goto(`http://127.0.0.1:${port}/index.html?quality=low&t=${Date.now()}`, { waitUntil: 'load' });
  await p.waitForSelector('#loading.done', { timeout: 180000 });
  await p.waitForTimeout(600);
  await p.evaluate(() => { window.fishing.ui.h.onOpen('menu'); });
  await p.waitForTimeout(200);
  const hasBtn = !!(await p.$('[data-act="sample-view"]'));
  if (hasBtn) await p.click('[data-act="sample-view"]');
  await p.waitForTimeout(250);
  return { p, errs, hasBtn };
};

// ── 1) 데스크톱 Chromium: 입력칸 상태·문구 정규화 ──
{
  const { p, errs, hasBtn } = await openSample(await b.newContext({ viewport: { width: 900, height: 600 } }));
  check(hasBtn, '설정 시트에 [🔍 샘플보기] 버튼 있음');
  const info = await p.evaluate(() => {
    const inp = document.getElementById('sample-input');
    if (!inp) return { found: false };
    const cs = getComputedStyle(inp);
    const r = inp.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      found: true, type: inp.type, enterkeyhint: inp.getAttribute('enterkeyhint'),
      pointerEvents: cs.pointerEvents, userSelect: cs.userSelect || cs.webkitUserSelect,
      touchAction: cs.touchAction, fontSize: cs.fontSize, w: Math.round(r.width), h: Math.round(r.height),
      hitSelf: el === inp || (el && inp.contains(el)), hitTag: el && el.tagName + '.' + (el.className || ''),
      sheetKind: window.fishing.ui.sheetKind,
    };
  });
  console.log('[input]', JSON.stringify(info));
  check(info.found && info.sheetKind === 'sampleView', '샘플보기 시트가 열리고 #sample-input 이 있음');
  check(info.pointerEvents === 'auto', `#sample-input pointer-events=auto (${info.pointerEvents})`);
  check(/text/.test(info.userSelect || ''), `#sample-input user-select=text (${info.userSelect})`);
  check(info.hitSelf, `입력칸 가운데를 실제로 누를 수 있음 (그 지점 요소: ${info.hitTag})`);
  check(info.enterkeyhint === 'done', `enterkeyhint=done (${info.enterkeyhint})`);

  // 실제 타이핑(포커스 후 키 입력) → 입력값이 들어가는지
  await p.click('#sample-input');
  const focused = await p.evaluate(() => document.activeElement && document.activeElement.id);
  check(focused === 'sample-input', `입력칸 클릭 후 포커스 (${focused})`);
  await p.keyboard.type('샘플보기 피클 낚시', { delay: 12 });
  const typed = await p.evaluate(() => document.getElementById('sample-input').value);
  console.log('[typed]', JSON.stringify(typed));
  check(typed.replace(/\s+/g, '') === '샘플보기피클낚시', `타이핑한 문구가 입력칸에 담김 (${JSON.stringify(typed)})`);
  const sheetStill = await p.evaluate(() => ({ kind: window.fishing.ui.sheetKind, open: window.fishing.ui.isSheetOpen() }));
  check(sheetStill.kind === 'sampleView' && sheetStill.open, `타이핑 중 시트가 닫히지 않음 (${JSON.stringify(sheetStill)})`);

  // 확인 버튼
  await p.click('[data-act="sample-submit"]');
  await p.waitForTimeout(350);
  let op = await p.evaluate(() => window.fishing.operator.active);
  check(op === true, `[확인] 버튼으로 운영자 모드 진입 (${op})`);
  await p.evaluate(() => window.fishing.ui.h.onAction('sample-view', {})); // 끄기
  await p.waitForTimeout(200);
  check((await p.evaluate(() => window.fishing.operator.active)) === false, '샘플보기를 다시 눌러 운영자 모드 종료');

  // 정규화 변형들: 따옴표·연속 공백·띄어쓰기 없음·앞뒤 공백·대소문자
  const variants = [
    '샘플보기 피클 낚시',
    '  샘플보기 피클 낚시  ',
    '샘플보기피클낚시',
    '"샘플보기 피클 낚시"',
    "'샘플보기 피클 낚시'",
    '“샘플보기 피클 낚시”',
    '샘플보기    피클     낚시',
    '샘플보기\t피클\n낚시',
    '「샘플보기 피클 낚시」',
  ];
  for (const v of variants) {
    const got = await p.evaluate((code) => {
      const f = window.fishing;
      f.ui.h.onAction('sample-view', {});
      const r = f.submitSampleCode ? f.submitSampleCode(code) : null;
      const on = f.operator.active;
      if (on) f.ui.h.onAction('sample-view', {});
      return { r, on };
    }, v);
    check(got.on === true, `정규화 인식: ${JSON.stringify(v)} → ${got.on}`);
    await p.waitForTimeout(320);
  }
  const bad = await p.evaluate(() => {
    const f = window.fishing;
    let r = null;
    if (f.submitSampleCode) r = f.submitSampleCode('샘플보기 피클');
    const on = f.operator.active;
    return { r, on };
  });
  check(bad.on === false, '틀린 문구는 운영자 모드가 열리지 않음');

  // 엔터 키 제출
  const enterRes = await p.evaluate(async () => {
    const f = window.fishing;
    if (f.operator.active) f.ui.h.onAction('sample-view', {});
    f.ui.h.onOpen('menu');
    const btn = document.querySelector('[data-act="sample-view"]');
    if (btn) btn.click();
    await new Promise((r) => setTimeout(r, 150));
    const inp = document.getElementById('sample-input');
    if (!inp) return { fail: 'no input' };
    inp.focus();
    inp.value = '샘플보기 피클 낚시';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 300));
    return { on: f.operator.active };
  });
  check(enterRes.on === true, `Enter 키로 제출 → 운영자 모드 (${JSON.stringify(enterRes)})`);
  await p.screenshot({ path: `${OUT}/sample-desktop.png`, timeout: 120000 }).catch((e) => console.log('shot skip', e.message.split('\n')[0]));
  console.log('[desktop errors]', errs.length ? errs.slice(0, 6) : 'none');
  check(errs.length === 0, `데스크톱 콘솔 오류 0 (${errs.length})`);
  await p.close();
}

// ── 2) iPhone 에뮬레이션(터치·모바일 뷰포트): 입력·버튼 터치 ──
{
  const iphone = b.devices ? null : null;
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const { p, errs } = await openSample(ctx);
  const info = await p.evaluate(() => {
    const inp = document.getElementById('sample-input');
    if (!inp) return { found: false };
    const cs = getComputedStyle(inp);
    const r = inp.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      found: true, pointerEvents: cs.pointerEvents, userSelect: cs.userSelect || cs.webkitUserSelect,
      touchAction: cs.touchAction, fontSize: cs.fontSize, userSelectBody: getComputedStyle(document.body).userSelect,
      hitSelf: el === inp || (el && inp.contains(el)), hitTag: el && el.tagName + '.' + (el.className || ''),
      top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height),
    };
  });
  console.log('[mobile input]', JSON.stringify(info));
  check(info.found && info.hitSelf, `모바일: 입력칸을 실제로 터치할 수 있음 (그 지점: ${info.hitTag})`);
  check(info.pointerEvents === 'auto', `모바일: pointer-events=auto (${info.pointerEvents})`);
  check(/text/.test(info.userSelect || ''), `모바일: user-select=text (${info.userSelect})`);
  check(parseFloat(info.fontSize) >= 16, `모바일: iOS 자동 확대 방지 글자 크기 ≥16px (${info.fontSize})`);
  // 터치로 포커스
  await p.tap('#sample-input');
  const focused = await p.evaluate(() => document.activeElement && document.activeElement.id);
  check(focused === 'sample-input', `모바일: 터치 후 입력칸 포커스 (${focused})`);
  await p.keyboard.type('샘플보기피클낚시', { delay: 10 });
  await p.tap('[data-act="sample-submit"]');
  await p.waitForTimeout(350);
  const on = await p.evaluate(() => window.fishing.operator.active);
  check(on === true, '모바일: 띄어쓰기 없이 입력 + 확인 터치 → 운영자 모드');
  await p.screenshot({ path: `${OUT}/sample-mobile.png`, timeout: 120000 }).catch((e) => console.log('shot skip', e.message.split('\n')[0]));
  console.log('[mobile errors]', errs.length ? errs.slice(0, 6) : 'none');
  check(errs.length === 0, `모바일 콘솔 오류 0 (${errs.length})`);
  await p.close();
}

await b.close();
srv.kill();
console.log(fail === 0 ? '\n✅ 샘플보기 입력 점검 통과' : `\n❌ ${fail} FAIL`);
process.exit(fail ? 1 : 0);
