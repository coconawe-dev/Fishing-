// 🏝️ 낚시의 섬 — UI (DOM 전용, THREE 비의존)
// tests/ui.mjs 가 jsdom 에서 그대로 불러 검증한다.
import {
  RARITIES, RARITY_ORDER, BIOMES, BIOME_IDS, FISH, PART_SLOTS, PARTS, partsOfSlot,
  BAITS, FEEDS, BOATS, CARS, POIS, AQUARIUM, MAX_AQUARIUM_LEVEL, PREHISTORIC_TANK,
  FOSSILS, PREHISTORIC, fishOfBiome, partOf, partAffinity, aquariumLevelDef,
  affinityScore, formatGold, equippedParts, rodCapacity,
  PORTAL_PARTS, PORTAL_NEED, PORTAL_PART_BY_ID, REALM2, REALM2_POIS,
  PORTAL4_PARTS, PORTAL4_NEED, PORTAL4_PART_BY_ID, REALM4, REALM4_POIS,
  DINOSAURS, DINOSAUR_BY_ID, TRAPS, TRAP_BY_ID, DINO_FARM,
} from './config.js';
import {
  bagValue, codexProgress, aquariumRate, aquariumValue, aquariumCapacity,
  aquariumLevel, aquariumMaxSlots, aquariumNextLevel, fossilCount, totalFossils,
  canRevive, ownsPrehistoric, hasPrehistoric, prehistoricTankRate,
  ownsPart, ownsBoat, baitCount, formatKg, formatCm, nextGoal, TUNING,
  isDinoRideable, DINO_RIDE_MIN_CM,
} from './sim.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const g = (n) => formatGold(n);
const AFF_ICON = { good: '◎', neutral: '○', bad: '✕' };
const specOf = (id) => FISH.find((f) => f.id === id) || DINOSAURS.find((d) => d.id === id) || null;
const AFF_TEXT = { good: '잘 맞음', neutral: '무난', bad: '안 맞음' };
const SCORE_LABEL = (s) => (s >= 3 ? '최적' : s >= 1 ? '좋음' : s === 0 ? '보통' : s >= -2 ? '나쁨' : '최악');
const SCORE_CLASS = (s) => (s >= 2 ? 'good' : s >= 0 ? 'ok' : 'bad');

export class UI {
  constructor(handlers = {}) {
    this.h = handlers;
    this.sheetKind = null;
    this.sheetTitle = '';
    this.ctx = null;
    this.partTab = 'rod';
    this.toastTimer = null;
    this.last = { gold: -1, phase: null, tension: -1, progress: -1, bag: -1 };
    this.bind();
  }

  bind() {
    this.el = {
      app: $('#app'),
      canvas: $('#scene'),
      topbar: $('#topbar'),
      goldValue: $('#gold-value'),
      goldPill: $('#gold-pill'),
      bagBadge: $('#bag-badge'),
      btnBag: $('#btn-bag'),
      btnCodex: $('#btn-codex'),
      btnMap: $('#btn-map'),
      btnParty: $('#btn-party'),
      btnSound: $('#btn-sound'),
      btnView: $('#btn-view'),
      btnMenu: $('#btn-menu'),
      placeName: $('#place-name'),
      biomeChip: $('#biome-chip'),
      affinityChip: $('#affinity-chip'),
      partyChip: $('#party-chip'),
      minimap: $('#minimap'),
      prompt: $('#prompt'),
      promptKey: $('#prompt-key'),
      promptText: $('#prompt-text'),
      powerWrap: $('#power-wrap'),
      powerFill: $('#power-fill'),
      powerNum: $('#power-num'),
      fightWrap: $('#fight-wrap'),
      fishFill: $('#fish-fill'),
      progressNum: $('#progress-num'),
      tensionNeedle: $('#tension-needle'),
      tensionLimit: $('#tension-limit'),
      tensionNum: $('#tension-num'),
      fightHint: $('#fight-hint'),
      dock: $('#dock'),
      btnVehicle: $('#btn-vehicle'),
      btnCast: $('#btn-cast'),
      castIcon: $('#cast-icon'),
      castLabel: $('#cast-label'),
      btnInteract: $('#btn-interact'),
      btnJump: $('#btn-jump'),
      dockHint: $('#dock-hint'),
      vehiclePanel: $('#vehicle-panel'),
      vehicleName: $('#vehicle-name'),
      vehicleSpeed: $('#vehicle-speed'),
      joystick: $('#joystick'),
      stick: $('#stick'),
      pedalFwd: $('#pedal-fwd'),
      pedalBack: $('#pedal-back'),
      catchModal: $('#catch-modal'),
      catchCard: $('#catch-card'),
      catchRarity: $('#catch-rarity'),
      catchName: $('#catch-name'),
      catchBiome: $('#catch-biome'),
      catchCm: $('#catch-cm'),
      catchKg: $('#catch-kg'),
      catchRecord: $('#catch-record'),
      catchValue: $('#catch-value'),
      catchNote: $('#catch-note'),
      btnKeep: $('#btn-keep'),
      btnSellCaught: $('#btn-sell-caught'),
      btnTankCaught: $('#btn-tank-caught'),
      holdBar: $('#hold-bar'),
      holdLabel: $('#hold-label'),
      btnHoldPut: $('#btn-hold-put'),
      rideBar: $('#ride-bar'),
      rideLabel: $('#ride-label'),
      btnRideOff: $('#btn-ride-off'),
      sheetModal: $('#sheet-modal'),
      sheetTitle: $('#sheet-title'),
      sheetSub: $('#sheet-sub'),
      sheetBody: $('#sheet-body'),
      sheetClose: $('#sheet-close'),
      toast: $('#toast'),
      loading: $('#loading'),
      loadFill: $('#load-fill'),
      loadText: $('#load-text'),
      crosshair: $('#crosshair'),
      hpWrap: $('#hp-wrap'),
      hpFill: $('#hp-fill'),
      hpText: $('#hp-text'),
      hurtFlash: $('#hurt-flash'),
      btnTrap: $('#btn-trap'),
      trapLabel: $('#trap-label'),
      opPanel: $('#op-panel'),
      opBanner: $('#op-banner'),
      opFlyUp: $('#op-fly-up'),
      opFlyDown: $('#op-fly-down'),
      opEvents: $$('[data-op-event]'),
    };

    const el = this.el;
    const open = (name) => () => this.h.onOpen && this.h.onOpen(name);
    el.btnBag.addEventListener('click', open('bag'));
    el.btnCodex.addEventListener('click', open('codex'));
    el.btnMap.addEventListener('click', open('map'));
    el.btnParty.addEventListener('click', open('party'));
    el.btnMenu.addEventListener('click', open('menu'));
    el.btnSound.addEventListener('click', () => this.h.onToggleSound && this.h.onToggleSound());
    if (el.btnView) el.btnView.addEventListener('click', () => this.h.onView && this.h.onView());
    el.sheetClose.addEventListener('click', () => this.closeSheet(true));
    if (el.btnHoldPut) el.btnHoldPut.addEventListener('click', () => this.h.onPutAway && this.h.onPutAway());
    if (el.btnTrap) el.btnTrap.addEventListener('click', () => this.h.onTrap && this.h.onTrap());
    const bindFly = (btn, dir) => {
      if (!btn) return;
      const down = (e) => { e.preventDefault(); this.h.onOperatorFly && this.h.onOperatorFly(dir, true); };
      const up = () => { this.h.onOperatorFly && this.h.onOperatorFly(dir, false); };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    };
    bindFly(el.opFlyUp, 1);
    bindFly(el.opFlyDown, -1);
    for (const b of el.opEvents || []) b.addEventListener('click', () => this.h.onOperatorEvent && this.h.onOperatorEvent(b.dataset.opEvent));

    // 잡기/낚시 버튼: 누르고 있기
    const down = (e) => {
      e.preventDefault();
      try { el.btnCast.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      this.h.onActionDown && this.h.onActionDown();
    };
    const up = (e) => {
      e.preventDefault();
      try { el.btnCast.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
      this.h.onActionUp && this.h.onActionUp();
    };
    el.btnCast.addEventListener('pointerdown', down);
    el.btnCast.addEventListener('pointerup', up);
    el.btnCast.addEventListener('pointercancel', up);
    el.btnCast.addEventListener('contextmenu', (e) => e.preventDefault());
    el.btnInteract.addEventListener('click', () => this.h.onInteract && this.h.onInteract());
    el.btnVehicle.addEventListener('click', () => this.h.onVehicle && this.h.onVehicle());
    el.btnJump.addEventListener('click', () => this.h.onJump && this.h.onJump());
    el.btnKeep.addEventListener('click', () => this.h.onCatch && this.h.onCatch('keep'));
    el.btnSellCaught.addEventListener('click', () => this.h.onCatch && this.h.onCatch('sell'));
    el.btnTankCaught.addEventListener('click', () => this.h.onCatch && this.h.onCatch('tank'));

    // 페달
    const pedal = (btn, value) => {
      const start = (e) => { e.preventDefault(); btn.dataset.on = '1'; this.h.onPedal && this.h.onPedal(value); };
      const end = (e) => { e.preventDefault(); btn.dataset.on = ''; this.h.onPedal && this.h.onPedal(0); };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('pointerleave', end);
    };
    pedal(el.pedalFwd, 1);
    pedal(el.pedalBack, -1);

    // 시트 내부 버튼 위임
    el.sheetBody.addEventListener('click', (e) => {
      const t = e.target.closest('[data-act]');
      if (!t) return;
      const act = t.getAttribute('data-act');
      const data = { ...t.dataset };
      if (act === 'part-tab') {
        this.partTab = data.slot;
        if (this.ctx) this.renderParts(this.ctx);
        return;
      }
      if (act === 'close') { this.closeSheet(true); return; }
      if (act === 'sample-submit') { e.preventDefault(); this.submitSample(); return; }
      this.h.onAction && this.h.onAction(act, data);
    });
    // 샘플보기 입력칸: 엔터(Return/완료)·폼 제출로 바로 확인
    el.sheetBody.addEventListener('submit', (e) => {
      const form = e.target && e.target.closest && e.target.closest('form[data-act="sample-form"]');
      if (!form) return;
      e.preventDefault();
      this.submitSample();
    });
    el.sheetBody.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      const inp = e.target && e.target.id === 'sample-input' ? e.target : null;
      if (!inp) return;
      e.preventDefault();
      this.submitSample();
    });
  }

  // 샘플보기 확인 — 입력칸의 문구를 그대로 넘긴다
  submitSample() {
    const inp = document.getElementById('sample-input');
    const value = inp ? inp.value : '';
    if (this.h.onAction) this.h.onAction('sample-submit', { value });
  }

  /* ── 상단·상태 ── */
  setGold(gold, bump = false) {
    if (gold === this.last.gold) return;
    this.last.gold = gold;
    this.el.goldValue.textContent = g(gold);
    if (bump) {
      this.el.goldPill.classList.remove('bump');
      void this.el.goldPill.offsetWidth;
      this.el.goldPill.classList.add('bump');
    }
  }
  setBagCount(n) {
    if (n === this.last.bag) return;
    this.last.bag = n;
    this.el.bagBadge.textContent = String(n);
    this.el.bagBadge.style.display = n > 0 ? '' : 'none';
  }

  /* ── 체력·피격·덫 허드 ── */
  setHealth(hp, max, show) {
    const el = this.el;
    if (!el.hpWrap) return;
    // 매 프레임 호출되므로 값이 그대로면 DOM을 건드리지 않는다 (변경 감지)
    const pct = Math.round(Math.max(0, Math.min(100, (hp / Math.max(1, max)) * 100)));
    const txt = `${Math.max(0, Math.ceil(hp))}/${Math.round(max)}`;
    const low = pct <= 30;
    if (this.last.hpShow === show && this.last.hpPct === pct && this.last.hpTxt === txt && this.last.hpLow === low) return;
    this.last.hpShow = show; this.last.hpPct = pct; this.last.hpTxt = txt; this.last.hpLow = low;
    el.hpWrap.classList.toggle('hidden', !show);
    if (el.hpFill) el.hpFill.style.width = `${pct}%`;
    if (el.hpText) el.hpText.textContent = txt;
    el.hpWrap.classList.toggle('low', low);
  }
  hurtFlash() {
    const el = this.el.hurtFlash;
    if (!el) return;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    setTimeout(() => el.classList.remove('on'), 420);
  }
  setTrapVisible(on) {
    if (this.el.btnTrap) this.el.btnTrap.classList.toggle('hidden', !on);
  }
  setTrapLabel(text) {
    if (this.el.trapLabel) this.el.trapLabel.textContent = text;
  }

  /* ── 운영자 모드('샘플보기') 패널·이벤트 배너 ── */
  setOperatorUi(state) {
    const el = this.el;
    const active = !!(state && state.active);
    document.body.classList.toggle('operator', active);
    if (el.opPanel) el.opPanel.classList.toggle('hidden', !active);
    const buffs = (state && state.buffs) || [];
    const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    for (const b of el.opEvents || []) {
      const live = buffs.find((x) => x.id === b.dataset.opEvent && x.remain > 0);
      b.classList.toggle('active', !!live);
      const base = b.dataset.label || (b.dataset.label = b.textContent);
      b.innerHTML = `${esc(base)}${live ? `<small>${fmt(live.remain)}</small>` : ''}`;
    }
    // 이벤트별 화면 색빛 효과 (진행 중인 이벤트에 맞춰 가장자리 빛깔이 바뀌다)
    for (const b of el.opEvents || []) {
      const id = b.dataset.opEvent;
      document.body.classList.toggle(`op-live-${id}`, buffs.some((x) => x.id === id && x.remain > 0));
    }
    if (el.opBanner) {
      if (buffs.length) {
        el.opBanner.classList.remove('hidden');
        el.opBanner.dataset.events = buffs.map((x) => x.id).join(' ');
        // 내가 운영자가 아니어도, 같이하는 사람이 켜 둔 이벤트면 배너로 보여 준다
        const fromOther = !!(state && state.remote && !state.local);
        el.opBanner.textContent = (fromOther ? '🎉 운영자 이벤트 진행 중: ' : '🎉 진행 중 이벤트: ') + buffs.map((x) => `${x.name} ${fmt(x.remain)}`).join(' · ');
      } else el.opBanner.classList.add('hidden');
    }
  }

  /* ── 샘플보기(운영자 문구 입력) 시트 ── */
  renderSampleView(ctx) {
    this.ctx = ctx;
    const err = ctx && ctx.sampleError ? `<div class="note" style="color:#ffb0a0">${esc(ctx.sampleError)}</div>` : '';
    this.openSheet('sampleView', '🔍 샘플보기', `
      <form class="sample-form" data-act="sample-form" autocomplete="off" action="#" method="get" novalidate>
        <div class="card">
          <div class="card-head"><div class="card-icon">🔍</div>
            <div class="card-title"><b>샘플보기</b><small>운영자 전용 문구를 입력하면 운영자 모드가 열려요</small></div></div>
          <input id="sample-input" class="op-input" type="text" name="sample-code" inputmode="text"
            autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
            enterkeyhint="done" placeholder="문구를 입력하세요" maxlength="40" aria-label="운영자 전용 문구" />
          ${err}
          <div class="row-btns" style="justify-content:flex-end;margin-top:10px">
            <button class="btn primary" type="submit" data-act="sample-submit">확인</button>
          </div>
          <div class="note">운영자 모드에서는 하늘을 날아다니며 이벤트를 켤 수 있고, 그동안은 낚시를 할 수 없어요.<br>다시 돌아가려면 설정에서 '샘플보기'를 다시 클릭하세요.</div>
        </div>
      </form>
    `, '운영자 전용');
    // 시트가 화면에 올라온 뒤 입력칸에 바로 초점을 준다 (데스크톱·키보드 달린 태블릿에서 바로 칠 수 있게)
    const inp = document.getElementById('sample-input');
    if (inp) setTimeout(() => { try { if (inp.isConnected) inp.focus({ preventScroll: true }); } catch (e) { /* noop */ } }, 80);
  }
  setSound(on) {
    this.el.btnSound.textContent = on ? '🔊' : '🔇';
  }
  setView(mode) {
    if (!this.el.btnView) return;
    this.el.btnView.textContent = mode === 'tp' ? '🎥' : '🧍';
    this.el.btnView.title = mode === 'tp' ? '3인칭 시점 (V)' : '1인칭 시점 (V)';
    this.el.app.classList.toggle('view-tp', mode === 'tp');
  }
  setLoading(pct, text) {
    this.el.loadFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    if (text) this.el.loadText.textContent = text;
  }
  finishLoading() {
    this.el.loading.classList.add('done');
    setTimeout(() => { if (this.el.loading) this.el.loading.style.display = 'none'; }, 620);
  }

  setPlace(name, biomeId = null, score = null, peers = 0) {
    // 0.25초마다 호출 — 값이 바뀔 때만 DOM을 쓴다
    const sig = `${name}|${biomeId || ''}|${score}|${peers}`;
    if (this.last.placeSig === sig) return;
    this.last.placeSig = sig;
    this.el.placeName.textContent = name;
    if (biomeId && BIOMES[biomeId]) {
      const b = BIOMES[biomeId];
      this.el.biomeChip.textContent = `${b.icon} ${b.name}`;
      this.el.biomeChip.className = 'chip';
    } else {
      this.el.biomeChip.textContent = `🏝️ ${name}`;
      this.el.biomeChip.className = 'chip';
    }
    if (score == null) {
      this.el.affinityChip.classList.add('hidden');
    } else {
      this.el.affinityChip.classList.remove('hidden');
      this.el.affinityChip.textContent = `상성 ${AFF_ICON[SCORE_CLASS(score)] || '○'} ${SCORE_LABEL(score)} (${score > 0 ? '+' : ''}${score})`;
      this.el.affinityChip.className = `chip ${SCORE_CLASS(score)}`;
    }
    if (peers > 0) {
      this.el.partyChip.classList.remove('hidden');
      this.el.partyChip.textContent = `🤝 ${peers + 1}명`;
    } else {
      this.el.partyChip.classList.add('hidden');
    }
  }

  toast(msg, kind = '') {
    const el = this.el.toast;
    if (!el) return;
    el.textContent = msg;
    el.className = `toast show ${kind || ''}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.className = 'toast'; }, 2600);
  }

  flash() {
    const el = this.el.app;
    if (!el) return;
    el.style.transition = 'filter 0.08s';
    el.style.filter = 'brightness(1.5)';
    setTimeout(() => { el.style.filter = ''; }, 90);
  }

  setPrompt(text, key = 'E') {
    const sig = text ? `${key}|${text}` : '';
    if (this.last.promptSig === sig) return;
    this.last.promptSig = sig;
    if (!text) { this.el.prompt.classList.add('hidden'); return; }
    this.el.prompt.classList.remove('hidden');
    this.el.promptKey.textContent = key;
    this.el.promptText.textContent = text;
  }

  setMode(mode) {
    this.el.app.className = `mode-${mode}`;
    this.el.crosshair.classList.toggle('hidden', mode !== 'fishing');
    if (mode === 'car') { this.el.btnVehicle.textContent = '🚪'; this.el.btnVehicle.title = '내리기'; }
    else if (mode === 'boat') { this.el.btnVehicle.textContent = '⚓'; this.el.btnVehicle.title = '내리기'; }
    else if (mode === 'dino') { this.el.btnVehicle.textContent = '🚪'; this.el.btnVehicle.title = '공룡에서 내리기'; }
    else if (mode === 'fishing') { this.el.btnVehicle.textContent = '🚶'; this.el.btnVehicle.title = '낚시 그만두기'; }
    else { this.el.btnVehicle.textContent = '🚗'; this.el.btnVehicle.title = '타기'; }
    this.el.vehiclePanel.classList.toggle('hidden', !(mode === 'car' || mode === 'boat' || mode === 'dino'));
    if (this.el.rideBar && mode !== 'dino') this.el.rideBar.classList.add('hidden');
  }

  // 공룡 탑승 안내 막대 (내리기 버튼 포함)
  setRideBar(show, text = '') {
    const bar = this.el.rideBar;
    if (!bar) return;
    bar.classList.toggle('hidden', !show);
    if (this.el.rideLabel && text) this.el.rideLabel.textContent = text;
  }

  setVehicle(name, speedKmh) {
    const speed = Math.round(speedKmh);
    if (this.last.vehName === name && this.last.vehSpeed === speed) return;
    this.last.vehName = name; this.last.vehSpeed = speed;
    this.el.vehicleName.textContent = name;
    this.el.vehicleSpeed.textContent = `${speed} km/h`;
  }

  /* ── 낚시 단계 ── */
  setPhase(phase, snap = {}) {
    this.last.phase = phase;
    const el = this.el;
    const big = phase === 'fight';
    el.powerWrap.classList.toggle('hidden', phase !== 'charge');
    el.fightWrap.classList.toggle('hidden', !big);
    const map = {
      idle: { icon: '🎣', label: '캐스팅', cls: '' },
      charge: { icon: '💪', label: '놓으면 캐스팅', cls: 'charge' },
      cast: { icon: '🎣', label: '날아가는 중', cls: '' },
      wait: { icon: '👀', label: '입질 대기', cls: '' },
      bite: { icon: '❗', label: '지금 챔질!', cls: 'bite' },
      fight: { icon: '🌀', label: '꾹 눌러 감기', cls: 'reel' },
      land: { icon: '✨', label: '다시 던지기', cls: '' },
      lost: { icon: '🎣', label: '다시 던지기', cls: '' },
    };
    const m = map[phase] || map.idle;
    el.castIcon.textContent = m.icon;
    el.castLabel.textContent = m.label;
    el.btnCast.className = `round-btn main ${m.cls}`;
    if (big) el.fightHint.textContent = snap.reelOn ? '감는 중 — 빨간 구간에 닿기 전에 놓으세요' : '릴을 감아 물고기를 끌어오세요';
  }
  setPower(p) {
    this.el.powerFill.style.width = `${Math.round(p * 100)}%`;
    this.el.powerNum.textContent = `${Math.round(p * 100)}%`;
  }
  setFight(snap) {
    this.el.fishFill.style.width = `${Math.round(snap.progress)}%`;
    this.el.progressNum.textContent = `${Math.round(snap.progress)}%`;
    const t = Math.max(0, Math.min(1.08, snap.tension));
    this.el.tensionNeedle.style.left = `${Math.min(100, (t / 1.08) * 100)}%`;
    this.el.tensionNum.textContent = `${Math.round(t * 100)}%`;
    this.el.tensionLimit.style.left = `${Math.min(100, ((snap.limit || 0.9) / 1.08) * 100)}%`;
  }

  /* ── 포획 ── */
  showCatch(res, def, save = null) {
    const rar = RARITIES[res.rarity] || RARITIES.common;
    this.el.catchName.textContent = def.name;
    this.el.catchRarity.textContent = rar.name;
    this.el.catchRarity.style.color = rar.color;
    this.el.catchRarity.style.borderColor = rar.color;
    this.el.catchBiome.textContent = BIOMES[def.biome].icon + ' ' + BIOMES[def.biome].name;
    this.el.catchCm.textContent = res.cm < 100 ? res.cm.toFixed(1) : Math.round(res.cm);
    this.el.catchKg.textContent = formatKg(res.kg).replace('kg', '').replace('톤', 't');
    this.el.catchValue.textContent = g(res.value);
    this.el.catchRecord.classList.toggle('hidden', !res.record);
    this.el.catchCard.style.boxShadow = `0 20px 60px rgba(0,0,0,0.6), 0 0 0 1px ${rar.color}55, inset 0 1px 0 rgba(255,255,255,0.15)`;
    this.el.catchName.style.color = rar.color;
    let note = '';
    if (res.autoSold) note = `가방이 가득 차 자동 판매 +${g(res.autoSold)} G`;
    else if (res.difficulty > 1.2) note = '좋은 미끼의 대어! 힘겨운 싸움이었어요';
    if (res.fossil) note = `🦴 ${res.fossil.name}도 함께 올라왔어요! (${res.fossil.count}/${res.fossil.need})`;
    this.el.catchNote.textContent = note;
    this.el.catchNote.classList.toggle('hidden', !note);
    const full = save && save.aquarium.fish.length >= AQUARIUM.capacity;
    this.el.btnTankCaught.disabled = !!full;
    this.el.btnTankCaught.textContent = full ? '수조가 가득 참' : '수조에 넣기';
    this.el.catchModal.classList.remove('hidden');
  }
  hideCatch() { this.el.catchModal.classList.add('hidden'); }
  catchOpen() { return !this.el.catchModal.classList.contains('hidden'); }

  /* ── 물고기 들기 표시줄 ── */
  showHoldBar(name, cm) {
    if (!this.el.holdBar) return;
    this.el.holdLabel.textContent = `🐟 ${name}${cm ? ` · ${formatCm(cm)}` : ''} 들고 있어요`;
    this.el.holdBar.classList.remove('hidden');
  }
  hideHoldBar() {
    if (this.el.holdBar) this.el.holdBar.classList.add('hidden');
  }

  /* ── 시트 ── */
  openSheet(kind, title, html, sub = '') {
    this.sheetKind = kind;
    this.sheetTitle = title;
    this.el.sheetTitle.textContent = title;
    if (this.el.sheetSub) this.el.sheetSub.textContent = sub || '';
    this.el.sheetBody.innerHTML = html;
    this.el.sheetModal.classList.remove('hidden');
    this.el.sheetBody.scrollTop = 0;
  }
  closeSheet(notify = false) {
    this.el.sheetModal.classList.add('hidden');
    this.sheetKind = null;
    this.ctx = null;
    if (notify && this.h.onSheetClosed) this.h.onSheetClosed();
  }
  isSheetOpen() { return !this.el.sheetModal.classList.contains('hidden'); }

  /* ── 공통 조각 ── */
  affBadge(part, biome) {
    if (!part) return '';
    const a = partAffinity(part, biome);
    const label = part.affinity === 'all'
      ? '○ 모든 지역'
      : `◎ ${part.affinity.map((id) => BIOMES[id].short).join('·')}`;
    return `<span class="aff ${a}">${label} · ${AFF_TEXT[a]}</span>`;
  }

  statLine(part) {
    const s = [];
    if (part.slot === 'rod') {
      if (part.power) s.push(`캐스팅 <b>+${Math.round(part.power * 100)}%</b>`);
      if (part.big) s.push(`대어 <b>+${Math.round(part.big * 100)}%</b>`);
      if (part.maxKg) s.push(`버팀 <b>${part.maxKg >= 1000 ? (part.maxKg / 1000).toLocaleString('ko-KR') + '톤' : part.maxKg + 'kg'}</b>`);
      if (part.fossilBoost) s.push(`화석 <b>×${part.fossilBoost.toFixed(1)}</b>`);
      if (part.portalBoost) s.push(`포탈 부품 <b>×${part.portalBoost.toFixed(1)}</b>`);
      if (part.rareBoost) s.push(`희귀 <b>+${Math.round(part.rareBoost * 100)}%</b>`);
    } else if (part.slot === 'reel') {
      s.push(`감기 <b>×${part.speed.toFixed(2)}</b>`);
      s.push(`장력 제어 <b>${Math.round(part.control * 100)}%</b>`);
    } else if (part.slot === 'line') {
      s.push(`한계 장력 <b>${Math.round(part.limit * 100)}%</b>`);
      s.push(`버팀 보정 <b>+${Math.round(Math.max(0, part.limit - 0.9) * 1200)}%</b>`);
    } else if (part.slot === 'float') {
      s.push(`대기 <b>-${Math.round(part.wait * 100)}%</b>`);
      s.push(`챔질 여유 <b>+${Math.round(part.window * 100)}%</b>`);
      if (part.rare) s.push(`희귀 <b>+${Math.round(part.rare * 100)}%</b>`);
    }
    return s.map((x) => `<span>${x}</span>`).join('');
  }

  /* ── 상점: 부품 ── */
  renderParts(ctx) {
    this.ctx = ctx;
    this.sheetKind = 'parts';
    const { save, biome } = ctx;
    const slot = this.partTab;
    const tabs = PART_SLOTS.map((s) => `<button class="tab ${s.id === slot ? 'on' : ''}" data-act="part-tab" data-slot="${s.id}">${s.icon} ${s.name}</button>`).join('');
    const score = affinityScore(save.equipped, biome);
    const eq = equippedParts(save);
    const cap = rodCapacity(eq.rod, eq.line);
    const capLabel = cap >= 1000 ? `${(cap / 1000).toFixed(cap >= 10000 ? 0 : 1)}톤` : `${Math.round(cap)}kg`;
    const list = partsOfSlot(slot).slice().sort((a, b) => a.tier - b.tier).map((p) => {
      const owned = ownsPart(save, p.id);
      const equipped = save.equipped[p.slot] === p.id;
      const can = save.gold >= p.cost;
      const aff = this.affBadge(p, biome);
      // 한눈에 보이는 역할 배지: 화석 전용 / 지역 특화 / 초월 엔드게임
      const isSpecial = Array.isArray(p.affinity) && p.tier >= 12;
      const role = p.fossilBoost ? '🦴 화석 전용' : isSpecial ? '◎ 지역 특화' : p.tier >= 18 ? '★ 초월 엔드게임' : '';
      const icon = p.icon || (p.fossilBoost ? '🦴' : PART_SLOTS.find((s) => s.id === p.slot).icon);
      const cls = ['card', owned ? 'owned' : '', equipped ? 'equipped' : '', p.tier >= 7 ? 'top-tier' : '',
        p.tier >= 20 ? 'tier-max' : '', p.fossilBoost ? 'fossil-rod' : '', isSpecial ? 'special-rod' : ''].filter(Boolean).join(' ');
      const btn = equipped
        ? '<button class="btn" disabled>장착 중</button>'
        : owned
          ? `<button class="btn primary" data-act="equip-part" data-id="${p.id}">장착</button>`
          : `<button class="btn gold" data-act="buy-part" data-id="${p.id}" ${can ? '' : 'disabled'}>구매</button>`;
      return `<div class="${cls}">
        <div class="card-head">
          <div class="card-icon">${icon}</div>
          <div class="card-title"><b>${esc(p.name)}</b><small>${p.tier}등급${role ? ` · ${role}` : ''} · ${esc(p.desc)}</small></div>
          ${aff}
        </div>
        <div class="card-stats">${this.statLine(p)}</div>
        <div class="card-foot">
          <span class="price ${can || owned ? '' : 'poor'}">${owned ? '보유 중' : '🪙 ' + g(p.cost)}</span>
          ${btn}
        </div>
      </div>`;
    }).join('');
    this.openSheet('parts', `🎣 낚싯대 상점`, `
      <div class="tabs">${tabs}</div>
      <div class="note">지역 상성 합계 <b style="color:#fff">${score > 0 ? '+' : ''}${score}</b> · ${SCORE_LABEL(score)} — 지금 서 있는 지역(${BIOMES[biome].name}) 기준이에요. 부품을 지역에 맞추면 입질이 빨라지고 장력이 안정됩니다.<br>현재 로드+줄 버팀: <b style="color:#fff">${capLabel}</b> · 큰 물고기일수록 로드의 '버팀(kg)'과 낚싯줄이 중요합니다. 힘이 부족하면 줄이 끊어져요.<br>◎ 특화 지역 · 🦴 화석/보물 배율 · ★ 초월 엔드게임은 카드에 한눈에 표시됩니다.</div>
      <div class="grid">${list}</div>
    `, '로드·릴·줄·찌를 지역 상성에 맞춰 장착하세요');
  }

  renderBait(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    this.openSheet('bait', '🪱 미끼 상점', `
      <div class="note">미끼 등급이 높을수록 <b style="color:#fff">희귀·전설·신화어</b>가 잘 걸리지만, 그만큼 <b style="color:#ffb6b6">잡기 어려워집니다</b>.</div>
      <div class="grid">${BAITS.map((b) => {
        const cnt = baitCount(save, b.id);
        const equipped = save.bait === b.id;
        const free = !!b.free;
        return `<div class="card ${equipped ? 'equipped' : ''}">
          <div class="card-head">
            <div class="card-icon">${b.icon}</div>
            <div class="card-title"><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>
          </div>
          <div class="card-stats">
            <span>희귀 <b>×${b.rare.toFixed(2)}</b></span>
            <span>대어 <b>+${Math.round(b.big * 100)}%</b></span>
            <span>입질 <b>-${Math.round(b.wait * 100)}%</b></span>
            <span>난이도 <b>+${Math.round(b.diff * 100)}%</b></span>
          </div>
          <div class="card-foot">
            <span class="price">${free ? '무료' : '🪙 ' + g(b.cost)}</span>
            <div class="row-btns">
              ${cnt > 0 || free
                ? `<button class="btn ${equipped ? '' : 'primary'}" ${equipped ? 'disabled' : ''} data-act="select-bait" data-id="${b.id}">${equipped ? '장착 중' : '장착'} · ${free ? '∞' : cnt}</button>`
                : '<span class="note" style="margin:0">없음</span>'}
              ${free ? '' : `<button class="btn ghost" data-act="buy-bait" data-id="${b.id}" data-qty="1" ${save.gold >= b.cost ? '' : 'disabled'}>1개</button>
              <button class="btn ghost" data-act="buy-bait" data-id="${b.id}" data-qty="5" ${save.gold >= b.cost * 5 ? '' : 'disabled'}>5개</button>`}
            </div>
          </div>
        </div>`;
      }).join('')}</div>
    `, '등급이 높을수록 희귀어가 잘 걸리고, 잡기는 어려워져요');
  }

  renderFeed(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    this.openSheet('feed', '🌾 사료 상점', `
      <div class="note">수조 물고기에게 먹이를 주면 <b style="color:#fff">포만감</b>이 올라 수입이 늘고, 물고기가 <b style="color:#fff">성장</b>합니다.</div>
      <div class="grid">${FEEDS.map((f) => `\
        <div class="card">
          <div class="card-head">
            <div class="card-icon">${f.icon}</div>
            <div class="card-title"><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></div>
          </div>
          <div class="card-stats"><span>포만감 <b>+${f.fullness}</b></span><span>성장 <b>+${Math.round(f.grow * 100)}%</b></span></div>
          <div class="card-foot">
            <span class="price">🪙 ${g(f.cost)} · 보유 ${save.feeds[f.id] || 0}</span>
            <div class="row-btns">
              <button class="btn ghost" data-act="buy-feed" data-id="${f.id}" data-qty="1" ${save.gold >= f.cost ? '' : 'disabled'}>1개</button>
              <button class="btn ghost" data-act="buy-feed" data-id="${f.id}" data-qty="5" ${save.gold >= f.cost * 5 ? '' : 'disabled'}>5개</button>
            </div>
          </div>
        </div>`).join('')}</div>
    `, '수조 물고기의 포만감과 성장을 관리하세요');
  }

  renderBoat(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    this.openSheet('boat', '⛵ 보트 상점', `
      <div class="note">보트를 사면 <b style="color:#fff">선착장</b>에서 탑승해 바다·심해로 직접 나가 낚시할 수 있어요. 나룻배는 누구나 무료로 씁니다.</div>
      <div class="grid">${BOATS.map((b) => {
        const owned = ownsBoat(save, b.id);
        const can = save.gold >= b.cost;
        return `<div class="card ${owned ? 'owned' : ''}">
          <div class="card-head">
            <div class="card-icon">⛵</div>
            <div class="card-title"><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>
          </div>
          <div class="card-stats">
            <span>최고 속도 <b>${b.speed} m/s</b></span>
            <span>캐스팅 보너스 <b>+${Math.round(b.cast * 100)}%</b></span>
          </div>
          <div class="card-foot">
            <span class="price ${can || owned ? '' : 'poor'}">${b.cost === 0 ? '무료' : '🪙 ' + g(b.cost)}</span>
            ${owned
              ? '<button class="btn" disabled>보유 중</button>'
              : `<button class="btn gold" data-act="buy-boat" data-id="${b.id}" ${can ? '' : 'disabled'}>구매</button>`}
          </div>
        </div>`;
      }).join('')}</div>
    `, '바다로 나가면 먼바다·심해 대어를 노릴 수 있어요');
  }

  renderMarket(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const total = bagValue(save);
    const rows = save.bag.map((it, i) => {
      const def = specOf(it.id);
      const rar = RARITIES[it.rarity] || RARITIES.common;
      return `<div class="bag-row">
        <span style="font-size:18px">${def && def.biome === 'dino' ? (def.icon || '🦕') : '🐟'}</span>
        <div class="bn"><b style="color:${rar.color}">${def ? def.name : it.id}</b><small>${formatCm(it.cm)} · ${formatKg(it.kg)} · ${rar.name}</small></div>
        <span class="bv">🪙 ${g(it.value)}</span>
        <button class="btn primary" data-act="sell-bag" data-i="${i}">팔기</button>
      </div>`;
    }).join('');
    this.openSheet('market', '🐟 물고기 판매대', `
      <div class="card" style="margin-bottom:10px">
        <div class="card-head"><div class="card-icon">🪙</div><div class="card-title"><b>가방 ${save.bag.length}/${TUNING.BAG_SIZE}마리</b><small>전체 판매가 ${g(total)} G</small></div></div>
        <div class="row-btns" style="justify-content:flex-end"><button class="btn gold" data-act="sell-all" ${save.bag.length ? '' : 'disabled'}>전부 팔기</button></div>
      </div>
      <div class="sect"><span>가방 속 물고기</span></div>
      <div class="grid" style="grid-template-columns:1fr">
        ${rows || '<div class="empty">가방이 비어 있어요.<br>낚시해서 물고기를 잡아 오세요!</div>'}
      </div>
    `, '잡은 물고기를 팔아 골드로 바꾸세요');
  }

  renderBag(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const portal = ctx.portal || { owned: 0, need: PORTAL_NEED, parts: [], unlocked: false };
    const portal4 = ctx.portal4 || { owned: 0, need: PORTAL4_NEED, parts: [], unlocked: false };
    const portalRows = PORTAL_PARTS.map((p) => {
      const got = portal.parts && portal.parts.find((x) => x.id === p.id) ? portal.parts.find((x) => x.id === p.id).got : false;
      return `<span class="portal-chip ${got ? 'on' : ''}" style="--pcolor:${p.color}">${got ? p.icon : '❔'} ${p.name}</span>`;
    }).join('');
    const portal4Rows = PORTAL4_PARTS.map((p) => {
      const got = portal4.parts && portal4.parts.find((x) => x.id === p.id) ? portal4.parts.find((x) => x.id === p.id).got : false;
      return `<span class="portal-chip ${got ? 'on' : ''}" style="--pcolor:${p.color}">${got ? p.icon : '❔'} ${got ? p.name : '???'}</span>`;
    }).join('');
    const rows = save.bag.map((it, i) => {
      const def = specOf(it.id);
      const rar = RARITIES[it.rarity] || RARITIES.common;
      const isDino = !!(def && def.biome === 'dino');
      const rideOk = isDino && isDinoRideable(it.cm);
      const rideBtn = isDino
        ? (rideOk
          ? `<button class="btn primary" data-act="ride-bag" data-i="${i}">🦖 타기</button>`
          : `<button class="btn" data-act="ride-bag" data-i="${i}" disabled title="2m 이상만 탑승 가능">🔒 타기 · 2m 이상만</button>`)
        : '';
      return `<div class="bag-row">
        <span style="font-size:18px">${isDino ? '🦕' : '🐟'}</span>
        <div class="bn"><b style="color:${rar.color}">${def ? def.name : it.id}</b><small>${formatCm(it.cm)} · ${formatKg(it.kg)} · ${rar.name}${isDino ? (rideOk ? ' · 탑승 가능' : ' · 2m 미만') : ''}</small></div>
        <span class="bv">🪙 ${g(it.value)}</span>
        ${rideBtn}
        <button class="btn ghost" data-act="hold-bag" data-i="${i}">들기</button>
      </div>`;
    }).join('');
    const aq = save.aquarium.fish.length;
    this.openSheet('bag', '🎒 가방', `
      <div class="stat-grid">
        <div class="stat"><b>${save.bag.length}/${TUNING.BAG_SIZE}</b><small>가방</small></div>
        <div class="stat"><b>${g(bagValue(save))}</b><small>가방 판매가</small></div>
        <div class="stat"><b>${aq}/${AQUARIUM.capacity}</b><small>수조</small></div>
      </div>
      <div class="note">물고기는 <b style="color:#fff">물고기 판매대</b>에서 팔 수 있고, <b style="color:#fff">아쿠아리움</b> 수조에 넣어 기를 수 있어요.<br>🦖 <b style="color:#fff">2m 이상</b>인 잡은 공룡은 <b style="color:#fff">타기</b>로 등에 올라탈 수 있어요.</div>
      <div class="card ${portal.unlocked ? 'top-tier' : ''}">
        <div class="card-head"><div class="card-icon">🌀</div>
          <div class="card-title"><b>2세계 포탈 · 차원 부품 ${portal.owned}/${portal.need}</b><small>${portal.unlocked ? '포탈이 열렸어요 — 섬 마을 동쪽 포탈로 들어가세요' : '낚시를 하다 보면 차원 부품이 함께 올라와요'}</small></div>
        </div>
        <div class="portal-chips">${portalRows}</div>
      </div>
      <div class="card ${portal4.unlocked ? 'top-tier' : ''}">
        <div class="card-head"><div class="card-icon">🌌</div>
          <div class="card-title"><b>3세계 포탈 · 별빛 부품 ${portal4.owned}/${portal4.need}</b><small>${portal4.unlocked ? '별빛 부품 완성 — 2세계의 3세계 포탈이나 포탈 화면에서 바로 들어가세요' : '낚시하면 꽤 자주 올라와요 · 10종을 모으면 3세계 천공의 성운이 열려요'}</small></div>
        </div>
        <div class="portal-chips portal4-chips">${portal4Rows}</div>
      </div>
      <div class="grid" style="grid-template-columns:1fr">${rows || '<div class="empty">가방이 비어 있어요.<br>낚시해서 물고기를 잡아 보세요!</div>'}</div>
    `, '가방은 판매대에서 팔거나 아쿠아리움에 넣을 수 있어요');
  }

  /* ── 2세계 · 3세계 포탈 ── */
  renderPortal(ctx) {
    this.ctx = ctx;
    const portal = ctx.portal || { owned: 0, need: PORTAL_NEED, parts: [], unlocked: false };
    const portal4 = ctx.portal4 || { owned: 0, need: PORTAL4_NEED, parts: [], unlocked: false };
    const inRealm2 = ctx.realm === 'realm2';
    const inRealm4 = ctx.realm === 'realm4';
    const rows = PORTAL_PARTS.map((p) => {
      const got = portal.parts && portal.parts.find((x) => x.id === p.id) ? portal.parts.find((x) => x.id === p.id).got : false;
      return `<div class="card ${got ? 'owned' : ''}" style="border-color:${got ? p.color + '88' : 'var(--line)'}">
        <div class="card-head"><div class="card-icon">${got ? p.icon : '❔'}</div>
          <div class="card-title"><b style="color:${got ? p.color : '#8fa4b0'}">${got ? p.name : '???'}</b><small>${got ? esc(p.desc) : '아직 건지지 못한 차원 부품'}</small></div>
          <span class="aff ${got ? 'good' : ''}">${got ? '획득' : '미획득'}</span>
        </div>
      </div>`;
    }).join('');
    const rows4 = PORTAL4_PARTS.map((p) => {
      const got = portal4.parts && portal4.parts.find((x) => x.id === p.id) ? portal4.parts.find((x) => x.id === p.id).got : false;
      return `<span class="portal-chip ${got ? 'on' : ''}" style="--pcolor:${p.color}" title="${got ? esc(p.desc) : '아직 건지지 못한 별빛 부품'}">${got ? p.icon + ' ' + esc(p.name) : '❔ ???'}</span>`;
    }).join('');
    const action = inRealm2
      ? '<button class="btn primary" data-act="return-island">🏝️ 1세계로 돌아가기</button>'
      : (portal.unlocked
        ? '<button class="btn primary" data-act="enter-realm2" style="font-size:16px">🌀 2세계로 들어가기</button>'
        : `<button class="btn" disabled>부품 ${portal.need - portal.owned}개 더 필요해요</button>`);
    const action4 = inRealm4
      ? '<button class="btn primary" data-act="return-realm2">🌀 2세계로 돌아가기</button>'
      : (portal4.unlocked
        ? '<button class="btn primary" data-act="enter-realm4" style="font-size:16px">🌌 3세계로 바로 들어가기</button>'
        : `<button class="btn" disabled>별빛 부품 ${portal4.need - portal4.owned}개 더 필요해요</button>`);
    const title = inRealm4 ? '🌀 3세계 · 2세계 귀환 포탈' : inRealm2 ? '🌀 1세계 귀환 포탈 · 3세계 포탈' : '🌀 2세계 포탈 · 3세계 포탈';
    this.openSheet('portal', title, `
      <div class="card hero"><div class="card-head"><div class="card-icon">🌀</div>
        <div class="card-title"><b>${inRealm2 ? '이계의 포탈 — 1세계로 돌아갈 수 있어요' : (inRealm4 ? '3세계 천공의 성운' : (portal.unlocked ? '포탈이 활성화되었습니다' : '잠겨 있는 차원문'))}</b>
        <small>${inRealm2 ? '들어가면 섬 마을 동쪽 포탈로 돌아갑니다' : (inRealm4 ? '2세계 귀환 포탈로 이계의 들판에 돌아갑니다' : '차원 부품 3개를 모으면 용암·핏물·전설이 흐르는 2세계가 열립니다')}</small></div>
        <span class="aff">${portal.owned}/${portal.need}</span>
      </div></div>
      <div class="sect"><span>🌀 2세계 포탈 · 차원 부품 ${portal.owned}/${portal.need}</span><span>${portal.unlocked ? '열림' : Math.max(0, portal.need - portal.owned) + '개 남음'}</span></div>
      <div class="grid" style="grid-template-columns:1fr">${rows}</div>
      <div class="row-btns" style="justify-content:center">${action}</div>
      <div class="sect"><span>🌌 3세계 포탈 · 별빛 부품 ${portal4.owned}/${portal4.need}</span><span>${portal4.unlocked ? '열림' : Math.max(0, portal4.need - portal4.owned) + '개 남음'}</span></div>
      <div class="card ${portal4.unlocked ? 'top-tier' : ''}">
        <div class="card-head"><div class="card-icon">🌌</div>
          <div class="card-title"><b>3세계 포탈 — 천공의 성운</b><small>별빛 부품 10종은 기본 5.5% 확률로 함께 올라와요 — 못 건질수록 최대 18%까지 올라가요 (포탈 부품 ×1.5·×3.0 낚싯대가 유리)</small></div>
        </div>
        <div class="portal-chips portal4-chips">${rows4}</div>
      </div>
      <div class="row-btns" style="justify-content:center">${action4}</div>
      <div class="note">2세계에서는 <b style="color:#fff">모든 지역 상성(로드 등급 7~10)</b>이 유리하고, 일반 어종보다 훨씬 비싼 물고기가 잡힙니다. 3세계 천공의 성운에는 <b style="color:#fff">성운 호수 · 오로라 강 · 천공 산호초 · 별똥별 연못</b> 네 바다가 있어요.</div>
    `, '차원 부품 3개로 2세계 · 별빛 부품 10개로 3세계를 여세요');
  }

  renderAquarium(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const aq = save.aquarium;
    const rate = aquariumRate(save);
    const lvDef = aquariumLevelDef(aq.level || 1);
    const maxSlots = aquariumMaxSlots(save);
    const full = aq.fish.length >= maxSlots;
    const next = aquariumNextLevel(save);
    const bagFull = save.bag.length >= TUNING.BAG_SIZE;
    const pending = Math.floor(aq.pendingGold);
    const tankRows = aq.fish.map((it, i) => {
      const def = FISH.find((f) => f.id === it.id);
      const rar = RARITIES[it.rarity] || (def ? RARITIES[def.rarity] : RARITIES.common) || RARITIES.common;
      return `<div class="bag-row">
        <span class="row-icon">${def ? def.icon || '🐠' : '🐠'}</span>
        <div class="bn"><b style="color:${rar.color}">${def ? def.name : it.id}</b><small>${formatCm(it.cm)} · ${formatKg(it.kg)} · ${rar.name}</small></div>
        <button class="btn ghost" data-act="tank-remove" data-i="${i}" ${bagFull ? 'disabled' : ''} title="가방으로 다시 꺼내기">${bagFull ? '가방 가득' : '↩ 가방으로'}</button>
      </div>`;
    }).join('');
    const bagRows = save.bag.map((it, i) => {
      const def = specOf(it.id);
      if (!def) return '';
      if (def.biome === 'dino') return '';
      return `<div class="bag-row">
        <span class="row-icon">${def.icon || '🐟'}</span>
        <div class="bn"><b>${def.name}</b><small>${formatCm(it.cm)} · ${formatKg(it.kg)}</small></div>
        <button class="btn tank" data-act="tank-add" data-i="${i}" ${full ? 'disabled' : ''}>수조에</button>
      </div>`;
    }).join('');
    const levelBar = AQUARIUM.levels.map((l) => `<span class="lv-dot ${l.level <= (aq.level || 1) ? 'on' : ''}" title="Lv.${l.level} · ${l.cap}마리">${l.level}</span>`).join('');
    const upgradeCard = next
      ? `<div class="card level-card">
          <div class="card-head"><div class="card-icon">🔼</div>
            <div class="card-title"><b>${esc(next.name)}</b><small>${esc(next.desc)} · 🪙 ${g(next.cost)}</small></div>
            <button class="btn gold" data-act="upgrade-aquarium" ${save.gold >= next.cost ? '' : 'disabled'}>레벨 업</button>
          </div>
        </div>`
      : `<div class="note">최고 레벨(Lv.${MAX_AQUARIUM_LEVEL}) 수조예요. 수입 보너스 +${Math.round((lvDef.income - 1) * 100)}%</div>`;
    this.openSheet('aquarium', '🐠 아쿠아리움', `
      <div class="card hero">
        <div class="card-head"><div class="card-icon tank-icon">🐠</div>
          <div class="card-title"><b>${esc(lvDef.name)} · 수조 ${aq.fish.length}/${maxSlots}</b><small>분당 ${rate.toFixed(1)} G · 수조 가치 ${g(aquariumValue(save))} G · 수입 보너스 +${Math.round((lvDef.income - 1) * 100)}%</small></div>
          <button class="btn gold" data-act="collect-aq" ${pending > 0 ? '' : 'disabled'}>수입 받기 ${g(pending)}</button>
        </div>
        <div class="level-bar">${levelBar}</div>
        <div class="tank-bar"><span>포만감</span><div class="progress-line"><div style="width:${Math.round(aq.fullness)}%"></div></div><b>${Math.round(aq.fullness)}%</b></div>
        <div class="row-btns" style="margin-top:8px">
          ${FEEDS.map((f) => `<button class="btn ${f.id === 'special' ? 'tank' : 'primary'}" data-act="feed-aq" data-id="${f.id}" ${(save.feeds[f.id] || 0) > 0 && aq.fish.length ? '' : 'disabled'}>${f.icon} 먹이 주기 · ${save.feeds[f.id] || 0}</button>`).join('')}
        </div>
        <div class="row-btns" style="margin-top:8px">
          ${FEEDS.map((f) => `<button class="btn ghost" data-act="sprinkle-aq" data-id="${f.id}" ${(save.feeds[f.id] || 0) > 0 && aq.fish.length ? '' : 'disabled'}>🌾 ${f.icon} ${esc(f.name)} 뿌리기</button>`).join('')}
        </div>
        <div class="note">${full ? `<b style="color:#ffcb6b">수조가 가득 찼어요 (${aq.fish.length}/${maxSlots}).</b> ${next ? `다음 <b style="color:#fff">${esc(next.name)}</b>로 올리면 ${next.cap}마리까지 넣을 수 있어요.` : '가방으로 꺼내거나 판매해 자리를 만들어 주세요.'}` : `먹이를 <b style="color:#fff">뿌리면</b> 수조 위에서 사료가 가라앉고, 물고기들이 헤엄쳐 와 받아먹어요. 포만감이 높을수록 수입이 늘고, 먹이를 줄 때마다 물고기가 자랍니다.`}</div>
      </div>
      ${upgradeCard}
      ${aq.fish.length ? `<div class="sect"><span>수조 속 물고기</span><span>${aq.fish.length}마리</span></div>
      <div class="tank-fish">${tankRows}</div>` : '<div class="empty">수조가 비어 있어요.<br>잡은 물고기를 넣으면 헤엄치는 모습을 볼 수 있어요.</div>'}
      <div class="sect"><span>가방에서 넣기</span><span>${save.bag.length}마리</span></div>
      <div class="tank-fish">${bagRows || '<div class="empty">가방이 비어 있어요.</div>'}</div>
    `, '잡은 물고기만 수조에서 헤엄칩니다 · 레벨을 올려 더 많이 전시하세요');
  }

  /* ── 화석 교환소 ── */
  renderFossil(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const tankFull = save.prehistoricTank.fish.length >= PREHISTORIC_TANK.capacity;
    const rows = FOSSILS.map((f) => {
      const have = fossilCount(save, f.id);
      const revived = !!save.revived[f.id];
      const animal = PREHISTORIC.find((a) => a.fossilId === f.id) || PREHISTORIC.find((a) => a.id === f.animal);
      const pct = Math.min(100, Math.round((have / f.need) * 100));
      const canR = canRevive(save, f.id);
      const inStore = animal ? ownsPrehistoric(save, animal.id) : false;
      const inTank = animal ? save.prehistoricTank.fish.some((it) => it.id === animal.id) : false;
      const canBuy = animal && save.gold >= animal.reviveGold;
      const footer = !animal ? '' : revived
        ? (inTank ? '<span class="note" style="margin:0">✅ 선사시대 수조에서 전시 중</span>'
          : inStore ? `<button class="btn tank" data-act="prehistoric-add" data-id="${animal.id}" ${tankFull ? 'disabled' : ''}>🦕 보관 중 · 수조에 넣기</button>`
            : `<button class="btn gold" data-act="buy-prehistoric" data-id="${animal.id}" ${canBuy ? '' : 'disabled'}>🦴 ${g(animal.reviveGold)} G 구매</button>`)
        : `<button class="btn primary" data-act="revive-fossil" data-id="${f.id}" ${canR.ok ? '' : 'disabled'}>부활시키기</button>`;
      return `<div class="card fossil-card">
        <div class="card-head">
          <div class="card-icon">${f.icon}</div>
          <div class="card-title"><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></div>
          <span class="badge-count">${have}/${f.need}</span>
        </div>
        <div class="progress-line"><div style="width:${pct}%"></div></div>
        <div class="card-foot" style="margin-top:8px">
          <span class="price">${revived ? '✅ 부활 완료' : `화석 ${have} / ${f.need}`}</span>
          ${footer}
        </div>
        ${revived && animal ? `<div class="note" style="margin:6px 0 0">${esc(animal.name)} · ${animal.maxCm / 100}m급 · ${inTank ? '선사시대 수조에서 전시 중' : inStore ? '보관 중 — <b style="color:#fff">수조에 넣기</b>를 누르면 전시돼요' : '구매하면 보관함에 들어가고, 선사시대 수조에 전시할 수 있어요'}.</div>` : ''}
      </div>`;
    }).join('');
    const ownedRows = (save.prehistoric || []).map((it) => {
      const def = PREHISTORIC.find((a) => a.id === it.id);
      if (!def) return '';
      return `<div class="bag-row"><span class="row-icon">🦕</span>
        <div class="bn"><b>${esc(def.name)}</b><small>${def.maxCm / 100}m급 · 보관 중</small></div>
        <button class="btn tank" data-act="prehistoric-add" data-id="${def.id}" ${tankFull ? 'disabled' : ''}>수조에 넣기</button></div>`;
    }).join('');
    this.openSheet('fossil', '🦴 화석 교환소', `
      <div class="card hero">
        <div class="card-head"><div class="card-icon">🦴</div>
          <div class="card-title"><b>모은 화석 ${totalFossils(save)}개</b><small>같은 화석 10개를 모으면 선사시대 동물을 부활시킬 수 있어요</small></div>
        </div>
        <div class="note">낚시하다 보면 아주 드물게 화석이 함께 올라옵니다. 부활시킨 동물은 골드로 구매한 뒤 거대한 <b style="color:#fff">선사시대 수조</b>에 전시할 수 있어요.</div>
      </div>
      <div class="grid" style="grid-template-columns:1fr">${rows}</div>
      <div class="sect"><span>🦕 보관 중인 선사시대 동물</span><span>${(save.prehistoric || []).length}마리</span></div>
      <div class="tank-fish">${ownedRows || '<div class="empty">아직 보관 중인 동물이 없어요. 화석을 모아 부활시키고 구매해 보세요.</div>'}</div>
    `, '화석 10개 → 부활 → 골드로 구매 → 선사시대 수조 전시');
  }

  /* ── 선사시대 수조 ── */
  renderPrehistoric(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const pt = save.prehistoricTank;
    const rate = prehistoricTankRate(save);
    const pending = Math.floor(pt.pendingGold);
    const full = pt.fish.length >= PREHISTORIC_TANK.capacity;
    const store = save.prehistoric || [];
    const rows = pt.fish.map((it, i) => {
      const def = PREHISTORIC.find((a) => a.id === it.id);
      return `<div class="bag-row"><span class="row-icon">🦕</span>
        <div class="bn"><b style="color:#7fe0c8">${def ? def.name : it.id}</b><small>${(it.cm / 100).toFixed(1)}m · ${formatKg(it.kg)}</small></div>
        <button class="btn ghost" data-act="prehistoric-remove" data-i="${i}">↩ 보관</button></div>`;
    }).join('');
    // 구매해 보관 중인 선사시대 동물도 이 화면에서 바로 수조에 넣는다
    const storeRows = store.map((it) => {
      const def = PREHISTORIC.find((a) => a.id === it.id);
      if (!def) return '';
      return `<div class="bag-row"><span class="row-icon">🦕</span>
        <div class="bn"><b>${esc(def.name)}</b><small>${def.maxCm / 100}m급 · 보관 중</small></div>
        <button class="btn tank" data-act="prehistoric-add" data-id="${def.id}" ${full ? 'disabled' : ''}>수조에 넣기</button></div>`;
    }).join('');
    const emptyMsg = store.length
      ? '수조가 비어 있어요.<br>아래 <b style="color:#fff">보관 중인 선사시대 동물</b>을 수조에 넣어 보세요.'
      : '수조가 비어 있어요.<br>화석 교환소에서 동물을 부활·구매해 넣어 보세요.';
    this.openSheet('prehistoric', '🦕 선사시대 수조', `
      <div class="card hero">
        <div class="card-head"><div class="card-icon" style="font-size:30px">🦕</div>
          <div class="card-title"><b>거대 전시관 ${pt.fish.length}/${PREHISTORIC_TANK.capacity}</b><small>분당 ${rate.toFixed(1)} G · 입장 수입 ${g(Math.floor(pt.pendingGold))} G</small></div>
          <button class="btn gold" data-act="collect-pre" ${pending > 0 ? '' : 'disabled'}>수입 받기 ${g(pending)}</button>
        </div>
        <div class="tank-bar"><span>포만감</span><div class="progress-line"><div style="width:${Math.round(pt.fullness)}%"></div></div><b>${Math.round(pt.fullness)}%</b></div>
        <div class="row-btns" style="margin-top:8px">
          ${FEEDS.map((f) => `<button class="btn ${f.id === 'special' ? 'tank' : 'primary'}" data-act="sprinkle-pre" data-id="${f.id}" ${(save.feeds[f.id] || 0) > 0 && pt.fish.length ? '' : 'disabled'}>${f.icon} ${esc(f.name)} 뿌리기 · ${save.feeds[f.id] || 0}</button>`).join('')}
        </div>
        <div class="note">수조 위에서 사료가 우수수 가라앉고, 거대한 동물들이 천천히 다가와 받아먹어요.<br>🦖 <b style="color:#fff">덫으로 잡은 공룡</b>은 선사시대 세계 베이스캠프 옆 <b style="color:#fff">공룡 농장</b>(울타리 방목장)에서 돌보세요.</div>
      </div>
      ${pt.fish.length ? `<div class="grid" style="grid-template-columns:1fr">${rows}</div>` : `<div class="empty">${emptyMsg}</div>`}
      ${store.length ? `<div class="sect"><span>🦕 보관 중인 선사시대 동물</span><span>${store.length}마리</span></div>
      <div class="tank-fish">${storeRows}</div>
      ${full ? '<div class="note">수조가 가득 찼어요 — 전시 중인 동물을 ↩ 보관으로 옮기면 다른 동물을 넣을 수 있어요.</div>' : ''}` : ''}
    `, full ? '수조가 가득 찼어요' : `부활시킨 거대 동물 ${PREHISTORIC_TANK.capacity}마리까지 전시`);
  }

  /* ── 선사시대 공룡 농장 (선사시대 울타리 방목장) ── */
  renderDinoFarm(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const df = save.dinoFarm || { dinos: [], fullness: 60, fed: 0 };
    const full = df.dinos.length >= DINO_FARM.capacity;
    const rows = df.dinos.map((it, i) => {
      const def = DINOSAUR_BY_ID[it.id];
      const rideOk = isDinoRideable(it.cm);
      return `<div class="bag-row"><span class="row-icon">${def ? (def.icon || '🦖') : '🦖'}</span>
        <div class="bn"><b style="color:#9fe8a0">${def ? def.name : it.id}</b><small>${(it.cm / 100).toFixed(1)}m · ${formatKg(it.kg)} · 농장에서 방목 중${rideOk ? ' · 탑승 가능' : ' · 2m 미만'}</small></div>
        ${rideOk
          ? `<button class="btn primary" data-act="ride-farm" data-i="${i}">🦖 타기</button>`
          : `<button class="btn" data-act="ride-farm" data-i="${i}" disabled title="2m 이상만 탑승 가능">🔒 2m 이상만</button>`}
        <button class="btn ghost" data-act="farm-remove" data-i="${i}" ${save.bag.length >= TUNING.BAG_SIZE ? 'disabled' : ''}>↩ 가방으로</button></div>`;
    }).join('');
    const bagDinos = save.bag.map((it, i) => ({ it, i, def: DINOSAUR_BY_ID[it.id] })).filter((x) => x.def);
    const addRows = bagDinos.map(({ it, i, def }) => {
      const rideOk = isDinoRideable(it.cm);
      return `<div class="bag-row"><span class="row-icon">${def.icon || '🦖'}</span>
        <div class="bn"><b style="color:#9fe8a0">${def.name}</b><small>${(it.cm / 100).toFixed(1)}m · ${formatKg(it.kg)}${rideOk ? ' · 탑승 가능' : ' · 2m 미만'}</small></div>
        ${rideOk ? `<button class="btn primary" data-act="ride-bag" data-i="${i}">🦖 타기</button>` : `<button class="btn" data-act="ride-bag" data-i="${i}" disabled title="2m 이상만 탑승 가능">🔒 2m 이상만</button>`}
        <button class="btn primary" data-act="farm-add" data-i="${i}" ${full ? 'disabled' : ''}>농장에 넣기</button></div>`;
    }).join('');
    this.openSheet('dinoFarm', '🦖 선사시대 공룡 농장', `
      <div class="card hero">
        <div class="card-head"><div class="card-icon" style="font-size:30px">🦖</div>
          <div class="card-title"><b>공룡 농장 ${df.dinos.length}/${DINO_FARM.capacity}</b><small>울타리 방목장 · 공룡들이 농장 안을 자유롭게 돌아다녀요</small></div>
        </div>
        <div class="tank-bar"><span>포만감</span><div class="progress-line"><div style="width:${Math.round(df.fullness)}%"></div></div><b>${Math.round(df.fullness)}%</b></div>
        <div class="row-btns" style="margin-top:8px">
          ${FEEDS.map((f) => `<button class="btn ${f.id === 'special' ? 'tank' : 'primary'}" data-act="feed-farm" data-id="${f.id}" ${(save.feeds[f.id] || 0) > 0 && df.dinos.length ? '' : 'disabled'}>${f.icon} ${esc(f.name)} 주기 · ${save.feeds[f.id] || 0}</button>`).join('')}
        </div>
        <div class="note">농장에 먹이를 주면 공룡들이 여물통으로 몰려와 냠냠 먹고, 먹이를 먹은 공룡은 조금씩 더 자라요.<br>🦖 <b style="color:#fff">2m 이상</b>인 공룡은 <b style="color:#fff">타기</b>로 등에 올라탈 수 있어요 (2m 미만은 탑승 불가).</div>
      </div>
      ${df.dinos.length ? `<div class="sect"><span>농장에서 방목 중</span><span>${df.dinos.length}마리</span></div><div class="grid" style="grid-template-columns:1fr">${rows}</div>` : '<div class="empty">공룡 농장이 비어 있어요.<br>선사시대 세계에서 덫으로 공룡을 잡아 넣어 보세요.</div>'}
      ${addRows ? `<div class="sect"><span>🦕 가방 속 공룡 → 농장에 넣기</span><span>${bagDinos.length}마리</span></div><div class="grid" style="grid-template-columns:1fr">${addRows}</div>` : '<div class="note">가방에 덫으로 잡은 공룡이 있으면 여기서 농장에 넣어 방목할 수 있어요.</div>'}
    `, full ? '공룡 농장이 가득 찼어요' : `울타리 안에서 공룡 ${DINO_FARM.capacity}마리까지 방목·사육`);
  }

  /* ── 덫 상점 (선사시대) ── */
  renderTrapShop(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const rows = TRAPS.map((t) => {
      const have = (save.traps && save.traps[t.id]) || 0;
      const eq = save.equipTrap === t.id && have > 0;
      const can = save.gold >= t.cost;
      return `<div class="card ${eq ? 'equipped' : ''} ${have > 0 ? 'owned' : ''} ${t.tier >= 4 ? 'top-tier tier-max' : t.tier >= 3 ? 'top-tier' : ''}">
        <div class="card-head">
          <div class="card-icon">${t.icon}</div>
          <div class="card-title"><b>${esc(t.name)}</b><small>${t.tier}등급 · ${esc(t.desc)}</small></div>
          <span class="price">보유 ${have}개</span>
        </div>
        <div class="card-stats"><span>덫 성능 <b>${t.power}</b></span><span>가격 <b>🪙 ${g(t.cost)}</b></span></div>
        <div class="card-foot">
          <span class="price ${can ? '' : 'poor'}">🪙 ${g(t.cost)}</span>
          <div class="row-btns">
            ${eq ? '<button class="btn" disabled>장착 중</button>' : `<button class="btn primary" data-act="equip-trap" data-id="${t.id}" ${have > 0 ? '' : 'disabled'}>장착</button>`}
            <button class="btn gold" data-act="buy-trap" data-id="${t.id}" ${can ? '' : 'disabled'}>구매</button>
          </div>
        </div>
      </div>`;
    }).join('');
    this.openSheet('trapshop', '🪤 덫 상점', `
      <div class="note">선사시대 세계에서 <b style="color:#fff">덫</b>을 설치하면 공룡이 다가와 걸려요. 약한 덫은 공룡을 못 견디고 부서지니, 노리는 공룡에 맞는 등급을 고르세요.<br>티라노사우루스·스피노사우루스는 <b style="color:#ffcb6b">고대 마력 덫</b>으로만 잡히고 매우 드물게 나타나요. 덫을 설치할 때 <b>공룡 유인 미끼</b>를 장착하고 있으면 더 멀리서도 공룡이 끌려옵니다.</div>
      <div class="grid" style="grid-template-columns:1fr">${rows}</div>
    `, '등급이 높을수록 강한 공룡을 잡을 수 있어요');
  }

  renderCodex(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const prog = codexProgress(save);
    const sections = BIOME_IDS.map((bid) => {
      const b = BIOMES[bid];
      const list = fishOfBiome(bid).map((f) => {
        const e = save.codex[f.id];
        const got = e && e.n > 0;
        const rar = RARITIES[f.rarity];
        return `<div class="bag-row">
          <span style="font-size:16px;color:${rar.color}">${got ? '🐟' : '❔'}</span>
          <div class="bn"><b style="color:${got ? rar.color : '#8fa4b0'}">${got ? f.name : '???'}</b><small>${rar.name}${got ? ` · ${e.n}마리 · 최대 ${formatCm(e.maxCm)}` : ''}${f.note ? ` · ${f.note}` : ''}</small></div>
          <span class="bv" style="color:${rar.color}">${f.maxKg >= 1000 ? (f.maxKg / 1000) + 't' : f.maxKg + 'kg'}</span>
        </div>`;
      }).join('');
      return `<div class="sect"><span>${b.icon} ${b.name}${b.realm === 'realm2' ? ' · 2세계' : b.realm === 'realm3' ? ' · 선사시대' : b.realm === 'realm4' ? ' · 3세계' : ''}</span><span>${fishOfBiome(bid).filter((f) => save.codex[f.id] && save.codex[f.id].n > 0).length}/${fishOfBiome(bid).length}</span></div>
        <div class="tank-fish">${list}</div>`;
    }).join('');
    const preSection = (() => {
      const revived = PREHISTORIC.filter((a) => save.revived && save.revived[a.fossilId]);
      const rows = PREHISTORIC.map((a) => {
        const isRev = !!(save.revived && save.revived[a.fossilId]);
        const owned = ownsPrehistoric(save, a.id);
        const inTank = save.prehistoricTank.fish.some((it) => it.id === a.id);
        const fossil = FOSSILS.find((f) => f.id === a.fossilId);
        const have = fossilCount(save, a.fossilId);
        return `<div class="bag-row">
          <span style="font-size:16px">${isRev ? '🦕' : '🦴'}</span>
          <div class="bn"><b style="color:${isRev ? '#7fe0c8' : '#8fa4b0'}">${isRev ? a.name : '???'}</b><small>${isRev ? `${(a.maxCm / 100).toFixed(1)}m급${inTank ? ' · 전시 중' : owned ? ' · 보관 중' : ' · 미구매'}` : `${fossil ? fossil.name : ''} ${have}/${fossil ? fossil.need : 10}`}</small></div>
          <span class="bv" style="color:#7fe0c8">${isRev ? formatKg(a.maxKg) : '-'}</span>
        </div>`;
      }).join('');
      return `<div class="sect"><span>🦴 선사시대 · 화석</span><span>${revived.length}/${PREHISTORIC.length}</span></div>
        <div class="tank-fish">${rows}</div>`;
    })();
    const dinoSection = (() => {
      const kinds = DINOSAURS.map((d) => {
        const e = save.codex[d.id];
        const got = e && e.n > 0;
        const rar = RARITIES[d.rarity];
        return `<div class="bag-row">
          <span style="font-size:16px;color:${rar.color}">${got ? (d.icon || '🦕') : '❔'}</span>
          <div class="bn"><b style="color:${got ? rar.color : '#8fa4b0'}">${got ? d.name : '???'}</b><small>${rar.name} · 덫 ${d.requiredTrap}등급 이상${e ? ` · ${e.n}마리` : ''}</small></div>
          <span class="bv" style="color:${rar.color}">${formatKg(d.maxKg)}</span>
        </div>`;
      }).join('');
      const gotN = DINOSAURS.filter((d) => save.codex[d.id] && save.codex[d.id].n > 0).length;
      return `<div class="sect"><span>🦖 선사시대 · 공룡</span><span>${gotN}/${DINOSAURS.length}</span></div>
        <div class="tank-fish">${kinds}</div>`;
    })();
    this.openSheet('codex', '📖 물고기 도감', `
      <div class="card"><div class="card-head"><div class="card-icon">📖</div>
        <div class="card-title"><b>${prog.got} / ${prog.total}종 발견</b><small>도감 완성도 ${prog.pct}% · 선사시대 ${prog.revived}/${prog.prehistoricTotal} 부활</small></div></div>
        <div class="progress-line"><div style="width:${prog.pct}%"></div></div>
      </div>
      ${sections}
      ${preSection}
      ${dinoSection}
    `, '지역별 어종과 선사시대 동물, 공룡을 확인하세요');
  }

  renderMap(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const here = save.pos;
    const list = ctx.pois || POIS;
    const r2 = ctx.realm === 'realm2';
    const r4 = ctx.realm === 'realm4';
    const portal4 = ctx.portal4 || { owned: 0, need: PORTAL4_NEED, unlocked: false };
    const buttons = list.map((p) => {
      const d = Math.round(Math.hypot(p.x - here.x, p.z - here.z));
      return `<button class="poi-btn" data-act="travel" data-id="${p.id}">
        <span>${p.icon}</span><span>${esc(p.name)}<small>${d}m · 빠른 이동</small></span>
      </button>`;
    }).join('');
    const portal = ctx.portal || { owned: 0, need: PORTAL_NEED, unlocked: false };
    const portalBtn = r4
      ? '<button class="btn primary" data-act="return-realm2">🌀 2세계로 귀환</button>'
      : r2
        ? `<button class="btn primary" data-act="return-island">🌀 1세계로 귀환</button>${portal4.unlocked ? `<button class="btn primary" data-act="enter-realm4">🌌 3세계로 바로 들어가기</button>` : `<button class="btn ghost" disabled>🌌 3세계 포탈 · 별빛 부품 ${portal4.owned}/${portal4.need}</button>`}`
        : `<button class="btn ${portal.unlocked ? 'primary' : 'ghost'}" data-act="enter-realm2" ${portal.unlocked ? '' : 'disabled'}>🌀 2세계 포탈 ${portal.unlocked ? '· 들어가기' : `· 부품 ${portal.owned}/${portal.need}`}</button>${portal4.unlocked ? '<button class="btn primary" data-act="enter-realm4">🌌 3세계로 바로 들어가기</button>' : `<button class="btn ghost" disabled>🌌 3세계 포탈 · 별빛 부품 ${portal4.owned}/${portal4.need}</button>`}`;
    const mapTitle = r4 ? '🗺️ 3세계 지도' : r2 ? '🗺️ 2세계 지도' : '🗺️ 섬 지도';
    this.openSheet('map', mapTitle, `
      <div class="map-wrap"><canvas id="map-canvas" width="512" height="512"></canvas></div>
      <div class="sect"><span>빠른 이동</span><span>${r4 ? '천공의 성운' : r2 ? '이계의 바다' : '가까운 곳부터'}</span></div>
      <div class="poi-grid">${buttons}</div>
      <div class="row-btns" style="justify-content:center">${portalBtn}</div>
      <div class="note">${r4
    ? '3세계에서는 <b style="color:#fff">성운 호수 · 오로라 강 · 천공 산호초 · 별똥별 연못</b>에서 낚시가 됩니다. 귀환 포탈로 언제든 2세계로 돌아갈 수 있어요.'
    : r2
    ? '2세계에서는 <b style="color:#fff">용암 · 핏물호수 · 전설의강</b>에서만 낚시가 됩니다. 귀환 포탈로 언제든 1세계로 돌아갈 수 있어요.'
    : '지도를 누르지 않아도, 이정표와 가로등을 따라 걸어가거나 차·보트를 몰아 이동할 수 있어요.'}</div>
    `, r4 ? '귀환 포탈로 2세계로 돌아갈 수 있어요' : r2 ? '귀환 포탈로 1세계로 돌아갈 수 있어요' : '이정표를 따라 걸어가거나 빠른 이동을 쓰세요');
    if (typeof ctx.drawMap === 'function') {
      const cv = $('#map-canvas', this.el.sheetBody);
      if (cv) ctx.drawMap(cv, ctx);
    }
  }

  renderParty(ctx) {
    this.ctx = ctx;
    const net = ctx.net || {};
    const inRoom = !!net.active;
    const nick = save_nick(ctx.save);
    const players = [{ nick: nick + ' (나)', me: true }, ...(net.players || [])];
    const list = players.map((p) => `<div class="party-row"><span class="dot"></span><span>${esc(p.nick)}</span>${p.me ? '<span class="me">나</span>' : ''}</div>`).join('');
    if (inRoom) {
      this.openSheet('party', '🤝 같이하기', `
        <div class="card">
          <div class="card-head"><div class="card-icon">🤝</div>
            <div class="card-title"><b>방 코드</b><small>${net.role === 'host' ? '내가 방장' : '방장의 방에 참가 중'} · ${players.length}명</small></div>
          </div>
          <div class="code-box"><span class="code">${esc(net.code || '')}</span></div>
          ${net.link ? `<div class="note invite-link">${esc(net.link)}</div>` : ''}
          <div class="row-btns" style="justify-content:center">
            <button class="btn primary" data-act="party-copy">초대 링크 복사</button>
            <button class="btn ghost" data-act="party-leave">나가기</button>
          </div>
          <div class="note">${esc(net.status || '')} 같은 섬에서 친구의 캐릭터·차·보트·낚시 모습이 실시간으로 보입니다.</div>
        </div>
        <div class="sect"><span>함께하는 사람</span><span>${players.length}명</span></div>
        <div class="party-list">${list}</div>
      `);
    } else {
      this.openSheet('party', '🤝 같이하기', `
        <div class="card">
          <div class="card-head"><div class="card-icon">🏝️</div>
            <div class="card-title"><b>친구와 같은 섬에서</b><small>방을 만들거나 코드로 참가하세요</small></div>
          </div>
          <div class="note">닉네임</div>
          <input id="nick-input" class="input nick" maxlength="10" value="${esc(nick)}" placeholder="닉네임" />
          <div class="row-btns" style="margin-top:10px">
            <button class="btn primary" data-act="party-host">방 만들기</button>
          </div>
          <div class="note" style="margin-top:14px">또는 공용 방에 바로 들어가기 (누구나 같은 섬)</div>
          <div class="row-btns" style="margin-top:6px">
            <button class="btn tank" data-act="party-public">🌏 공용 광장 참가</button>
          </div>
          <div class="note" style="margin-top:14px">방 코드로 참가</div>
          <input id="code-input" class="input" maxlength="6" placeholder="예: 7K2M" />
          <div class="row-btns" style="margin-top:10px">
            <button class="btn gold" data-act="party-join">참가하기</button>
          </div>
          <div class="note">${esc(net.status || '')}</div>
        </div>
      `);
    }
  }

  renderMenu(ctx) {
    this.ctx = ctx;
    const { save } = ctx;
    const st = save.stats;
    const q = save.settings.quality;
    this.openSheet('menu', '⚙️ 설정·도움말', `
      <div class="toggle-row"><span>🔊 소리</span>
        <div class="seg">
          <button data-act="sound-on" class="${save.settings.sound ? 'on' : ''}">켜기</button>
          <button data-act="sound-off" class="${save.settings.sound ? '' : 'on'}">끄기</button>
        </div>
      </div>
      <div class="toggle-row"><span>🖼️ 화질</span>
        <div class="seg">
          <button data-act="quality" data-q="high" class="${q !== 'medium' ? 'on' : ''}">고화질</button>
          <button data-act="quality" data-q="medium" class="${q === 'medium' ? 'on' : ''}">보통</button>
        </div>
      </div>
      <div class="note">기본은 고화질(선명한 안티앨리어싱·그림자·고해상도 텍스처)이에요. 발열이나 끊김이 있으면 보통으로 낮춰 주세요.</div>
      <div class="sect"><span>내 기록</span></div>
      <div class="stat-grid">
        <div class="stat"><b>${g(save.gold)}</b><small>골드</small></div>
        <div class="stat"><b>${st.catches}</b><small>잡은 물고기</small></div>
        <div class="stat"><b>${st.sold}</b><small>판매</small></div>
        <div class="stat"><b>${save.bag.length}</b><small>가방</small></div>
        <div class="stat"><b>${save.aquarium.fish.length}</b><small>수조</small></div>
        <div class="stat"><b>${st.biggestCm ? formatCm(st.biggestCm) : '-'}</b><small>최대어</small></div>
      </div>
      <div class="sect"><span>조작 방법</span></div>
      <ul class="help-list">
        <li><b>이동</b> — 왼쪽 조이스틱 / WASD</li>
        <li><b>시점</b> — 화면 오른쪽 드래그 / 마우스 드래그</li>
        <li><b>상호작용</b> — ✋ 버튼 / E 키</li>
        <li><b>점프</b> — 🦘 / Space</li>
        <li><b>타기·내리기</b> — 🚗 버튼 / C 키</li>
        <li><b>시점</b> — 🧍 버튼 / V 키 (1인칭 ↔ 3인칭)</li>
        <li><b>낚시</b> — 🎣 길게 눌러 캐스팅, ❗에 탭, 꾹 눌러 릴링 / F 키</li>
        <li><b>지도·빠른 이동</b> — 🗺️ / M 키</li>
      </ul>
      <div class="sect"><span>처음부터</span></div>
      <div class="card"><div class="card-head"><div class="card-icon">🧹</div><div class="card-title"><b>모든 기록 지우기</b><small>골드·도감·가방·수조가 초기화됩니다</small></div></div>
        <div class="row-btns" style="justify-content:flex-end"><button class="btn ghost" data-act="reset">두 번 눌러 초기화</button></div>
      </div>
      <div class="note" style="text-align:center;margin-top:16px">🏝️ 낚시의 섬 v2.8 · 170종(물고기 125종 — 2세계 24종 · 선사시대 6종 · 3세계 16종 · 선사시대 부활 11종 · 공룡 34종) · 18개 지역 · 2세계 포탈 · 3세계 포탈 · 선사시대 세계 · 덫·공룡 농장·공룡 탑승</div>
      ${ctx && ctx.operator && ctx.operator.active ? `<div class="card" style="margin-top:10px;border-color:rgba(140,220,255,0.55)"><div class="card-head"><div class="card-icon">🛠</div><div class="card-title"><b>운영자 모드가 켜져 있어요</b><small>다시 돌아가려면 설정에서 '샘플보기'를 다시 클릭하세요</small></div></div><div class="note">하늘을 날아다니며 이벤트를 켤 수 있고, 운영자 모드 동안은 낚시를 할 수 없어요.</div></div>` : ''}
      <div class="row-btns" style="justify-content:center;margin-top:12px">
        <button class="btn ghost op-sample-btn" data-act="sample-view">🔍 샘플보기</button>
      </div>
    `);
  }
}

function save_nick(save) {
  return (save && save.nick) || '지우';
}

export default UI;
