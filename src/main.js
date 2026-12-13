// 🎣 낚시의 섬 — 앱 진입점 (3D 씬 + 게임 로직 + UI 연결)
import {
  FishingSession, PHASE, loadSave, writeSave, clearSave, defaultSave,
  sellFromBag, sellAll, buyUpgrade, buyBait, selectBait, unlockSpot, travelTo,
  formatGold, baitCount,
} from './sim.js';
import { SPOT_BY_ID, spotOf, fishOf, BAIT_BY_ID } from './config.js';
import { FishingScene } from './scene.js';
import { UI } from './ui.js';
import { Sfx } from './audio.js';

const nowMs = () => Date.now();
const logger = console;

/* ────────────────────────────── 상태 ────────────────────────────── */
let save = loadSave(typeof localStorage !== 'undefined' ? localStorage : null, nowMs());
save.lastSeenAt = nowMs();
if (!save.startedAt) save.startedAt = nowMs();

const ui = new UI(handlers());
const sfx = new Sfx();
let scene = null;
let session = null;
let lastPhase = null;
let lastTs = 0;
let paused = false;
let catchOpen = false;
let audioReady = false;
let resetArm = 0;
let saveTimer = 0;

const canvas = document.querySelector('#scene');

/* ────────────────────────────── 저장 ────────────────────────────── */
function saveNow() {
  save.lastSeenAt = nowMs();
  writeSave(typeof localStorage !== 'undefined' ? localStorage : null, save);
  ui.setGold(save.gold);
  ui.setBagCount(save.bag.length);
  ui.setBait(save);
  const goalSpot = spotOf(save.spot);
  if (ui.el.spotGoal) ui.setSpot(goalSpot, save);
}

/* ────────────────────────────── 오디오 ────────────────────────────── */
function initAudio() {
  if (audioReady) return;
  audioReady = true;
  sfx.init();
  sfx.setEnabled(save.settings.sound !== false);
  if (save.settings.sound !== false) sfx.ambient(save.spot);
}

function vibrate(ms) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* noop */ }
}

/* ────────────────────────────── 입력 ────────────────────────────── */
function handlers() {
  return {
    onActionDown() {
      if (ui.isSheetOpen() || catchOpen) return;
      initAudio();
      if (!session) return;
      const phase = session.phase;
      if (phase === PHASE.IDLE) {
        session.startCharge();
        sfx.click();
      } else if (phase === PHASE.LAND || phase === PHASE.LOST) {
        if (ui.el.catchModal.classList.contains('hidden')) {
          session.resetToIdle();
          scene.resetBobber();
          session.startCharge();
        }
      } else if (phase === PHASE.BITE) {
        const res = session.hook();
        if (res && res.ok) {
          scene.setFightView(true);
          scene.setPhase(PHASE.FIGHT);
          session.setReel(true);
          sfx.setReelLoop(true);
          vibrate(25);
        }
      } else if (phase === PHASE.FIGHT) {
        session.setReel(true);
      }
    },
    onActionUp() {
      if (ui.isSheetOpen() || catchOpen) return;
      const phase = session ? session.phase : PHASE.IDLE;
      if (phase === PHASE.CHARGE) {
        const ev = session.releaseCast();
        if (ev) {
          ui.setBait(save);
          setPhaseUI(PHASE.CAST);
        }
      } else if (phase === PHASE.FIGHT) {
        session.setReel(false);
      }
    },
    onCancel() {
      const phase = session ? session.phase : PHASE.IDLE;
      if (phase === PHASE.CHARGE) {
        session.cancelCharge();
        sfx.click();
      } else if (phase === PHASE.WAIT || phase === PHASE.BITE) {
        session.retrieve();
        scene.resetBobber();
        ui.toast('낚싯대를 거둬들였어요');
      }
    },
    onOpenBag() { initAudio(); sfx.click(); refreshShop(); },
    onOpenBaits() { initAudio(); sfx.click(); ui.renderBaits(save); },
    onOpenCodex() { initAudio(); sfx.click(); ui.renderCodex(save); },
    onOpenMap() { initAudio(); sfx.click(); ui.renderMap(save); },
    onOpenHelp() { initAudio(); ui.renderHelp(save); },
    onToggleSound() {
      initAudio();
      save.settings.sound = !(save.settings.sound !== false);
      sfx.setEnabled(save.settings.sound);
      ui.setSound(save.settings.sound);
      if (save.settings.sound) sfx.ambient(save.spot); else sfx.stopAmbient();
      saveNow();
      ui.toast(save.settings.sound ? '소리 켬 🔊' : '소리 끔 🔇');
    },
    onKeepCatch() {
      closeCatch();
      sfx.click();
    },
    onSellCaught() {
      const res = session ? session.result : null;
      if (res && res.autoSold) { closeCatch(); return; }
      if (res && save.bag.length) {
        const lastItem = save.bag[save.bag.length - 1];
        if (lastItem && lastItem.id === res.id && lastItem.value === res.value) {
          const it = sellFromBag(save, save.bag.length - 1);
          if (it) {
            sfx.coin();
            ui.setGold(save.gold, true);
            ui.toast(`+${formatGold(it.value)} G · 방금 잡은 물고기를 팔았어요`, 'good');
          }
        }
      }
      closeCatch();
    },
    onUpgrade(kind) {
      initAudio();
      const r = buyUpgrade(save, kind);
      if (r.ok) {
        sfx.upgrade();
        ui.toast(`${r.item.name}(으)로 업그레이드!`, 'good');
        saveNow();
        refreshShop();
      } else if (r.reason === 'max') {
        ui.toast('이미 최고 등급이에요', 'warn');
      } else if (r.reason === 'gold') {
        ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
        sfx.click();
      }
    },
    onBuyBait(id, qty) {
      initAudio();
      const r = buyBait(save, id, qty);
      if (r.ok) {
        const bait = BAIT_BY_ID[id];
        sfx.coin();
        ui.setGold(save.gold, true);
        if (qty === 1 && baitCount(save, id) === 1) {
          selectBait(save, id);
          ui.setBait(save);
          ui.toast(`${bait.name}을(를) 샀어요. 바로 장착!`, 'good');
        } else {
          ui.toast(`${bait.name} ${qty}개 구입 (+${qty}개)`, 'good');
        }
        saveNow();
        refreshShop();
      } else if (r.reason === 'gold') {
        ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      }
    },
    onSelectBait(id) {
      initAudio();
      if (selectBait(save, id)) {
        ui.setBait(save);
        saveNow();
        sfx.click();
        ui.toast(`${BAIT_BY_ID[id].name} 장착`, 'good');
        refreshShop();
      } else {
        ui.toast('그 미끼가 없어요. 먼저 구매하세요', 'warn');
      }
    },
    onSellBag(idx) {
      const it = sellFromBag(save, idx);
      if (!it) return;
      sfx.coin();
      ui.setGold(save.gold, true);
      ui.toast(`+${formatGold(it.value)} G · ${fishOf(it.id)?.name || '물고기'} 판매`, 'good');
      saveNow();
      refreshShop();
    },
    onSellAll() {
      const res = sellAll(save);
      if (!res.n) { ui.toast('가방이 비어 있어요', 'warn'); return; }
      sfx.coin();
      ui.setGold(save.gold, true);
      ui.toast(`${res.n}마리 판매 · +${formatGold(res.total)} G`, 'good');
      saveNow();
      refreshShop();
    },
    onUnlockSpot(id) {
      const r = unlockSpot(save, id);
      if (r.ok) {
        travelTo(save, id);
        applySpot(id);
        sfx.upgrade();
        ui.toast(`${SPOT_BY_ID[id].name} 해금! 출발~`, 'good');
        saveNow();
        ui.closeSheet();
      } else if (r.reason === 'gold') {
        ui.toast(`골드가 ${formatGold(r.need)} G 부족해요`, 'bad');
      }
    },
    onTravel(id) {
      if (travelTo(save, id)) {
        applySpot(id);
        sfx.click();
        ui.toast(`${SPOT_BY_ID[id].name}에 도착!`, 'good');
        saveNow();
        ui.closeSheet();
      }
    },
    onQuality(q) {
      save.settings.quality = q;
      applyQuality(q);
      saveNow();
      ui.toast(q === 'low' ? '화질 낮음' : q === 'high' ? '화질 높음' : '화질 자동', 'good');
    },
    onReset() {
      const t = nowMs();
      if (t - resetArm > 3500) {
        resetArm = t;
        ui.toast('한 번 더 누르면 모든 기록이 사라져요!', 'warn');
        return;
      }
      resetArm = 0;
      clearSave(typeof localStorage !== 'undefined' ? localStorage : null);
      save = defaultSave();
      save.startedAt = nowMs();
      session = new FishingSession({ save, spotId: save.spot, now: nowMs });
      scene.setSpot(save.spot);
      ui.closeSheet();
      ui.setSpot(spotOf(save.spot), save);
      ui.setGold(save.gold);
      ui.setBagCount(0);
      ui.setBait(save);
      ui.setPhase(PHASE.IDLE);
      lastPhase = PHASE.IDLE;
      ui.toast('새로운 낚시를 시작합니다 🎣', 'good');
      saveNow();
    },
    onSheetClosed() { saveNow(); },
  };
}

function refreshShop() {
  if (ui.sheet === '상점 · 가방') ui.renderShop(save);
  else if (ui.sheet === '미끼') ui.renderBaits(save);
  else if (ui.sheet === '낚시터') ui.renderMap(save);
  else if (ui.sheet === '물고기 도감') ui.renderCodex(save);
  else ui.renderShop(save);
}

function applyQuality(q) {
  if (!scene) return;
  const dpr = window.devicePixelRatio || 1;
  const ratio = q === 'low' ? 1 : q === 'high' ? Math.min(2.5, dpr) : Math.min(2, dpr);
  scene.renderer.setPixelRatio(ratio);
  scene.renderer.setSize(window.innerWidth, window.innerHeight, false);
}

function applySpot(id) {
  const spot = spotOf(id);
  scene.setSpot(id);
  session = new FishingSession({ save, spotId: id, now: nowMs });
  lastPhase = PHASE.IDLE;
  ui.setSpot(spot, save);
  ui.setPhase(PHASE.IDLE);
  ui.setBait(save);
  scene.setFightView(false);
  if (audioReady && save.settings.sound !== false) sfx.ambient(id);
  save.spot = id;
}

/* ────────────────────────────── 포획/실패 ────────────────────────────── */
function setPhaseUI(phase) {
  if (phase === lastPhase) return;
  lastPhase = phase;
  ui.setPhase(phase, session ? session.snapshot() : {});
  scene.setPhase(phase);
}

function onLand(res) {
  const def = fishOf(res.id);
  catchOpen = true;
  scene.setFightView(false);
  scene.showCatch(def, res.cm, res.rarity);
  ui.setPhase(PHASE.LAND, session.snapshot());
  lastPhase = PHASE.LAND;
  ui.showCatch(res, def);
  sfx.land(res.rarity);
  if (res.rarity === 'legendary' || res.rarity === 'mythic') {
    ui.flash();
    scene.shake(0.12);
    vibrate([30, 60, 80]);
  } else {
    vibrate(20);
  }
  ui.setBagCount(save.bag.length);
  ui.setGold(save.gold, !!res.autoSold);
  saveNow();
}

function closeCatch() {
  catchOpen = false;
  ui.hideCatch();
  scene.hideCatch();
  if (session) session.resetToIdle();
  scene.resetBobber();
  setPhaseUI(PHASE.IDLE);
  ui.setBagCount(save.bag.length);
  ui.setGold(save.gold);
  saveNow();
}

function onLost(res) {
  scene.setFightView(false);
  sfx.setReelLoop(false);
  if (res.reason === 'snap') { sfx.snap(); scene.shake(0.1); vibrate([25, 40, 25]); }
  else sfx.lost();
  scene.resetBobber();
  ui.toast(res.message || '아쉽게 놓쳤어요', 'bad');
  ui.setPhase(PHASE.LOST, session.snapshot());
  lastPhase = PHASE.LOST;
  saveNow();
  setTimeout(() => {
    if (session && session.phase === PHASE.LOST && !catchOpen) {
      session.resetToIdle();
      setPhaseUI(PHASE.IDLE);
    }
  }, 1700);
}

/* ────────────────────────────── 이벤트 처리 ────────────────────────────── */
function handleEvents(events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'cast':
        scene.cast(ev.distance);
        sfx.cast();
        ui.setBait(save);
        break;
      case 'baitEmpty':
        ui.toast('미끼를 다 써서 지렁이로 바꿨어요', 'warn');
        break;
      case 'nibble':
        sfx.nibble();
        if (scene) scene.splashAt(scene.getBobberPos().x, scene.getBobberPos().z, 0.25);
        break;
      case 'bite':
        sfx.bite();
        vibrate(35);
        scene.shake(0.04);
        break;
      case 'hook':
        sfx.hook();
        scene.shake(0.07);
        break;
      case 'surge':
        sfx.surge();
        scene.shake(0.02 + (ev.strength || 0) * 0.02);
        break;
      case 'reelStart':
        sfx.setReelLoop(true);
        break;
      case 'reelStop':
        sfx.setReelLoop(false);
        break;
      case 'land':
        onLand(ev);
        break;
      case 'autoSold':
        ui.toast(`가방이 가득 차 자동 판매 +${formatGold(ev.value)} G`, 'warn');
        sfx.coin();
        break;
      case 'lost':
        onLost(ev);
        break;
      case 'retrieve':
        scene.resetBobber();
        break;
      default:
        break;
    }
  }
}

/* ────────────────────────────── 루프 ────────────────────────────── */
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.06, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (paused || !scene) return;

  if (session && !catchOpen && !ui.isSheetOpen()) session.update(dt);
  if (session) handleEvents(session.drain());

  if (session) {
    const snap = session.snapshot();
    if (snap.phase !== lastPhase && !catchOpen) setPhaseUI(snap.phase);
    if (snap.phase === PHASE.CHARGE) ui.setPower(snap.power);
    if (snap.phase === PHASE.FIGHT) {
      ui.setFight(snap);
      scene.setTension(snap.tension);
    }
    scene.update(dt, snap);
  } else {
    scene.update(dt, {});
  }
  scene.render();

  // 15초마다 자동 저장
  saveTimer += dt;
  if (saveTimer > 15) { saveTimer = 0; writeSave(typeof localStorage !== 'undefined' ? localStorage : null, save); }
}

/* ────────────────────────────── 시작 ────────────────────────────── */
function boot() {
  ui.setGold(save.gold);
  ui.setSpot(spotOf(save.spot), save);
  ui.setBait(save);
  ui.setBagCount(save.bag.length);
  ui.setSound(save.settings.sound !== false);
  ui.setPhase(PHASE.IDLE);

  ui.setLoading(12, '바다를 만드는 중…');
  try {
    scene = new FishingScene(canvas, { quality: save.settings.quality });
  } catch (e) {
    logger.error('3D 초기화 실패', e);
    ui.setLoading(100, '3D를 시작할 수 없어요. 브라우저를 바꿔 보세요.');
    return;
  }
  applyQuality(save.settings.quality || 'auto');
  ui.setLoading(42, '낚시터를 고르는 중…');
  scene.setSpot(save.spot);
  session = new FishingSession({ save, spotId: save.spot, now: nowMs });

  ui.setLoading(78, '물고기를 부르는 중…');
  requestAnimationFrame((ts) => { lastTs = ts; frame(ts); });

  setTimeout(() => {
    ui.setLoading(100, '준비 완료!');
    ui.finishLoading();
    if (save.stats.casts === 0) {
      setTimeout(() => ui.toast('길게 눌러 캐스팅! 찌가 잠기면 탭!', 'good'), 700);
    } else {
      const spot = spotOf(save.spot);
      setTimeout(() => ui.toast(`${spot.name} · ${spot.sub}`, ''), 500);
    }
  }, 700);

  document.addEventListener('pointerdown', initAudio, { once: true });
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat) {
      if (ui.isSheetOpen()) return;
      if (!e.target || e.target.id !== 'btn-action') handlersRef.current.onActionDown();
    }
  });
  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space') handlersRef.current.onActionUp();
  });
  window.addEventListener('resize', () => { if (scene) scene.resize(); });
  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (document.hidden) {
      writeSave(typeof localStorage !== 'undefined' ? localStorage : null, save);
      sfx.setReelLoop(false);
    } else {
      lastTs = 0;
    }
  });
  window.addEventListener('pagehide', () => writeSave(typeof localStorage !== 'undefined' ? localStorage : null, save));
  window.addEventListener('beforeunload', () => writeSave(typeof localStorage !== 'undefined' ? localStorage : null, save));
}

const handlersRef = { current: null };
const handlersImpl = handlers();
handlersRef.current = handlersImpl;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

// 디버그/테스트용 (라이브에서 window.fishing 로 상태 확인 가능)
if (typeof window !== 'undefined') {
  window.fishing = {
    get save() { return save; },
    get session() { return session; },
    get scene() { return scene; },
    get ui() { return ui; },
    saveNow,
  };
}
