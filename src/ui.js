// 🎣 낚시의 섬 — UI (DOM 전용, THREE 비의존)
// tests/ui.mjs 가 jsdom 에서 그대로 불러 검증한다.

import {
  RARITIES, RARITY_ORDER, SPOTS, FISH_BY_ID, RODS, REELS, LINES, BAITS, baitOf, fishOfSpot,
} from './config.js';
import {
  upgradeInfo, bagValue, baitCount, codexProgress, nextGoal, formatGold, formatKg, formatCm,
} from './sim.js';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const RARITY_LABEL = Object.fromEntries(RARITY_ORDER.map((r) => [r, RARITIES[r].name]));
const SPOT_EMOJI = { lake: '🌅', reef: '🐠', deep: '🌙', abyss: '🕳️' };
const ACTION = {
  idle: { icon: '🎣', label: '길게 눌러 캐스팅', cls: 'ready' },
  charge: { icon: '💪', label: '놓으면 캐스팅!', cls: 'pressed' },
  cast: { icon: '🎣', label: '날아가는 중…', cls: '' },
  wait: { icon: '👀', label: '입질을 기다리는 중', cls: '' },
  bite: { icon: '❗', label: '챔질! 지금 탭!', cls: 'bite' },
  fight: { icon: '🌀', label: '꾹 눌러 감기', cls: 'reel' },
  land: { icon: '✨', label: '다시 던지기', cls: 'ready' },
  lost: { icon: '🎣', label: '다시 던지기', cls: 'ready' },
};

export class UI {
  constructor(handlers = {}) {
    this.h = handlers;
    this.sheet = null;
    this.toastTimer = null;
    this.last = { gold: -1, phase: null, tension: -1, progress: -1, bag: -1, bait: null };
    this.bind();
  }

  bind() {
    this.el = {
      canvas: $('#scene'),
      topbar: $('#topbar'),
      goldValue: $('#gold-value'),
      goldPill: $('#gold-pill'),
      bagBadge: $('#bag-badge'),
      btnBag: $('#btn-bag'),
      btnCodex: $('#btn-codex'),
      btnMap: $('#btn-map'),
      btnSound: $('#btn-sound'),
      spotSub: $('#spot-sub'),
      spotIcon: $('#spot-icon'),
      spotName: $('#spot-name'),
      spotDesc: $('#spot-desc'),
      spotGoal: $('#spot-goal'),
      baitBar: $('#bait-bar'),
      btnBait: $('#btn-bait'),
      baitIcon: $('#bait-icon'),
      baitName: $('#bait-name'),
      baitCount: $('#bait-count'),
      dock: $('#dock'),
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
      btnCancel: $('#btn-cancel'),
      btnAction: $('#btn-action'),
      actionIcon: $('#action-icon'),
      actionLabel: $('#action-label'),
      btnHelp: $('#btn-help'),
      dockHint: $('#dock-hint'),
      catchModal: $('#catch-modal'),
      catchCard: $('#catch-card'),
      catchRarity: $('#catch-rarity'),
      catchName: $('#catch-name'),
      catchCm: $('#catch-cm'),
      catchKg: $('#catch-kg'),
      catchKgUnit: $('#catch-kg-unit'),
      catchValue: $('#catch-value'),
      catchRecord: $('#catch-record'),
      catchNote: $('#catch-note'),
      btnKeep: $('#btn-keep'),
      btnSellCaught: $('#btn-sell-caught'),
      sheetModal: $('#sheet-modal'),
      sheetTitle: $('#sheet-title'),
      sheetBody: $('#sheet-body'),
      sheetClose: $('#sheet-close'),
      toast: $('#toast'),
      loading: $('#loading'),
      loadFill: $('#load-fill'),
      loadText: $('#load-text'),
      flash: $('#flash'),
    };

    const press = (fn) => (e) => {
      if (e && e.preventDefault) e.preventDefault();
      fn && fn();
    };

    if (this.el.btnAction) {
      this.el.btnAction.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { this.el.btnAction.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
        this.el.btnAction.classList.add('pressed');
        this.h.onActionDown && this.h.onActionDown();
      });
      const up = (e) => {
        if (e && e.cancelable) e.preventDefault();
        this.el.btnAction.classList.remove('pressed');
        this.h.onActionUp && this.h.onActionUp();
      };
      this.el.btnAction.addEventListener('pointerup', up);
      this.el.btnAction.addEventListener('pointercancel', up);
      this.el.btnAction.addEventListener('lostpointercapture', up);
      this.el.btnAction.addEventListener('contextmenu', (e) => e.preventDefault());
      // 키보드 (데스크톱)
      this.el.btnAction.addEventListener('keydown', (e) => {
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
          e.preventDefault();
          this.h.onActionDown && this.h.onActionDown();
        }
      });
      this.el.btnAction.addEventListener('keyup', (e) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.h.onActionUp && this.h.onActionUp();
        }
      });
    }
    if (this.el.btnCancel) {
      this.el.btnCancel.addEventListener('click', (e) => { e.preventDefault(); this.h.onCancel && this.h.onCancel(); });
    }
    if (this.el.btnBag) this.el.btnBag.addEventListener('click', () => this.h.onOpenBag && this.h.onOpenBag());
    if (this.el.btnCodex) this.el.btnCodex.addEventListener('click', () => this.h.onOpenCodex && this.h.onOpenCodex());
    if (this.el.btnMap) this.el.btnMap.addEventListener('click', () => this.h.onOpenMap && this.h.onOpenMap());
    if (this.el.btnSound) this.el.btnSound.addEventListener('click', () => this.h.onToggleSound && this.h.onToggleSound());
    if (this.el.btnBait) this.el.btnBait.addEventListener('click', () => this.h.onOpenBaits && this.h.onOpenBaits());
    if (this.el.btnHelp) this.el.btnHelp.addEventListener('click', () => this.h.onOpenHelp && this.h.onOpenHelp());
    if (this.el.sheetClose) this.el.sheetClose.addEventListener('click', () => this.closeSheet());
    if (this.el.sheetModal) {
      this.el.sheetModal.addEventListener('click', (e) => { if (e.target === this.el.sheetModal) this.closeSheet(); });
    }
    if (this.el.btnKeep) this.el.btnKeep.addEventListener('click', () => this.h.onKeepCatch && this.h.onKeepCatch());
    if (this.el.btnSellCaught) this.el.btnSellCaught.addEventListener('click', () => this.h.onSellCaught && this.h.onSellCaught());
    // 시트 안 버튼은 위임으로 처리
    if (this.el.sheetBody) {
      this.el.sheetBody.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        const idx = btn.dataset.idx != null ? Number(btn.dataset.idx) : null;
        switch (act) {
          case 'upgrade': this.h.onUpgrade && this.h.onUpgrade(id); break;
          case 'bait-buy': this.h.onBuyBait && this.h.onBuyBait(id, Number(btn.dataset.qty || 1)); break;
          case 'bait-select': this.h.onSelectBait && this.h.onSelectBait(id); break;
          case 'spot-travel': this.h.onTravel && this.h.onTravel(id); break;
          case 'spot-unlock': this.h.onUnlockSpot && this.h.onUnlockSpot(id); break;
          case 'sell-bag': this.h.onSellBag && this.h.onSellBag(idx); break;
          case 'sell-all': this.h.onSellAll && this.h.onSellAll(); break;
          case 'reset': this.h.onReset && this.h.onReset(); break;
          case 'quality': this.h.onQuality && this.h.onQuality(btn.dataset.q || 'auto'); break;
          default: break;
        }
      });
    }
    // 텍스트 선택/확대 방지
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => {
      if (e.target.closest && e.target.closest('#app')) e.preventDefault();
    });
  }

  /* ── 기본 표시 ── */
  setGold(gold, bump = false) {
    if (!this.el.goldValue) return;
    const v = Math.max(0, Math.floor(gold));
    if (v === this.last.gold) return;
    this.last.gold = v;
    this.el.goldValue.textContent = formatGold(v);
    if (bump && this.el.goldPill) {
      this.el.goldPill.classList.remove('bump');
      void this.el.goldPill.offsetWidth;
      this.el.goldPill.classList.add('bump');
    }
  }

  setSpot(spot, save) {
    if (!this.el.spotName) return;
    this.el.spotIcon.textContent = SPOT_EMOJI[spot.id] || '🎣';
    this.el.spotName.textContent = spot.name;
    this.el.spotDesc.textContent = spot.desc;
    this.el.spotSub.textContent = `${spot.name} · ${spot.sub}`;
    if (this.el.spotGoal && save) {
      const goal = nextGoal(save);
      this.el.spotGoal.textContent = goal ? `다음 목표 · ${goal.label} ${formatGold(goal.cost)}G` : '모든 장비 최고 등급!';
    }
  }

  setBait(save) {
    if (!this.el.baitIcon) return;
    const bait = baitOf(save.bait);
    const n = baitCount(save, bait.id);
    this.el.baitIcon.textContent = bait.icon;
    this.el.baitName.textContent = bait.name;
    this.el.baitCount.textContent = n === Infinity ? '∞' : `${n}`;
    this.el.btnBait.classList.toggle('empty', n === 0);
  }

  setBagCount(n) {
    if (!this.el.bagBadge) return;
    this.el.bagBadge.textContent = String(n);
    this.el.bagBadge.classList.toggle('zero', n <= 0);
    this.el.btnBag.classList.toggle('has', n > 0);
  }

  setSound(on) {
    if (this.el.btnSound) this.el.btnSound.textContent = on ? '🔊' : '🔇';
  }

  setGoalText(text) {
    if (this.el.spotGoal) this.el.spotGoal.textContent = text;
  }

  /* ── 단계 표시 ── */
  setPhase(phase, snap = {}) {
    const a = ACTION[phase] || ACTION.idle;
    if (this.el.actionIcon) this.el.actionIcon.textContent = a.icon;
    if (this.el.actionLabel) this.el.actionLabel.textContent = a.label;
    const btn = this.el.btnAction;
    if (btn) {
      btn.className = `round-btn main ${a.cls || ''}`;
    }
    const charging = phase === 'charge';
    const fighting = phase === 'fight';
    this.el.powerWrap.classList.toggle('hidden', !charging);
    this.el.fightWrap.classList.toggle('hidden', !fighting);
    this.el.btnCancel.classList.toggle('hidden', !(phase === 'charge' || phase === 'wait' || phase === 'bite'));
    if (this.el.dockHint) {
      this.el.dockHint.textContent = {
        idle: '길게 눌렀다 놓으면 멀리 던집니다',
        charge: '파워가 클수록 멀리 · 큰 물고기',
        cast: '',
        wait: '찌가 흔들리면 곧 입질이에요',
        bite: '❗ 지금! 화면을 탭!',
        fight: '빨간 구간에서는 손을 놓으세요',
        land: '', lost: '',
      }[phase] || '';
    }
    if (charging) this.setPower(snap.power || 0);
    if (fighting) this.setFight(snap);
    this.last.phase = phase;
  }

  setPower(power) {
    const p = Math.max(0, Math.min(1, power));
    if (this.el.powerFill) this.el.powerFill.style.width = `${(p * 100).toFixed(1)}%`;
    if (this.el.powerNum) this.el.powerNum.textContent = `${Math.round(p * 100)}%`;
  }

  setFight(snap) {
    const tension = Math.max(0, Math.min(1.08, snap.tension || 0));
    const limit = snap.limit || 0.9;
    const prog = Math.max(0, Math.min(100, snap.progress || 0));
    if (this.el.fishFill) this.el.fishFill.style.width = `${prog.toFixed(1)}%`;
    if (this.el.progressNum) this.el.progressNum.textContent = `${Math.round(prog)}%`;
    if (this.el.tensionNeedle) {
      this.el.tensionNeedle.style.left = `${(Math.min(1, tension) * 100).toFixed(1)}%`;
      this.el.tensionNeedle.classList.toggle('danger', tension >= limit);
      this.el.tensionNeedle.classList.toggle('warn', tension < limit && tension >= limit - 0.16);
    }
    if (this.el.tensionLimit) this.el.tensionLimit.style.left = `${(limit * 100).toFixed(1)}%`;
    if (this.el.tensionNum) this.el.tensionNum.textContent = `${Math.round(Math.min(1, tension) * 100)}%`;
    if (this.el.fightHint) {
      let hint = '릴을 감아 물고기를 끌어오세요';
      if (tension >= limit) hint = '🔥 줄이 끊어져요! 손을 놓으세요!';
      else if (tension >= limit - 0.16) hint = '⚠️ 곧 위험! 감았다 놓았다';
      else if (tension < 0.12) hint = '줄이 처지고 있어요 — 감으세요';
      else if ((snap.stamina || 1) < 0.4) hint = '물고기가 지쳤어요! 지금 감으세요';
      this.el.fightHint.textContent = hint;
    }
  }

  /* ── 포획 카드 ── */
  showCatch(result, def) {
    const rar = RARITIES[result.rarity] || RARITIES.common;
    this.el.catchCard.style.setProperty('--rarity', rar.color);
    this.el.catchRarity.textContent = rar.name;
    this.el.catchRarity.style.background = rar.color;
    this.el.catchName.textContent = def.name;
    this.el.catchCm.textContent = result.cm.toFixed(result.cm < 100 ? 1 : 0);
    const kgText = formatKg(result.kg);
    const kgMatch = kgText.match(/^(.*?)(kg|톤)$/);
    this.el.catchKg.textContent = kgMatch ? kgMatch[1] : kgText;
    if (this.el.catchKgUnit) this.el.catchKgUnit.textContent = kgMatch ? kgMatch[2] : 'kg';
    this.el.catchValue.textContent = formatGold(result.value);
    const isRecord = !!result.record;
    this.el.catchRecord.classList.toggle('hidden', !isRecord);
    const note = this.el.catchNote;
    note.classList.add('hidden');
    note.textContent = '';
    if (result.autoSold) {
      note.classList.remove('hidden');
      note.textContent = `가방이 가득 차서 자동으로 팔렸어요 (+${formatGold(result.autoSold)}G)`;
      this.el.btnKeep.classList.add('hidden');
      this.el.btnSellCaught.classList.remove('hidden');
      this.el.btnSellCaught.textContent = '확인';
    } else {
      this.el.btnKeep.classList.remove('hidden');
      this.el.btnSellCaught.classList.remove('hidden');
      this.el.btnSellCaught.textContent = `바로 팔기 +${formatGold(result.value)}`;
    }
    this.el.catchModal.classList.remove('hidden');
    this.el.dock.classList.add('hidden');
  }

  hideCatch() {
    this.el.catchModal.classList.add('hidden');
    this.el.dock.classList.remove('hidden');
  }

  /* ── 시트 ── */
  openSheet(title, html) {
    this.sheet = title;
    this.el.sheetTitle.textContent = title;
    this.el.sheetBody.innerHTML = html;
    this.el.sheetBody.scrollTop = 0;
    this.el.sheetModal.classList.remove('hidden');
  }

  closeSheet() {
    this.sheet = null;
    this.el.sheetModal.classList.add('hidden');
    if (this.h.onSheetClosed) this.h.onSheetClosed();
  }

  isSheetOpen() { return !this.el.sheetModal.classList.contains('hidden'); }

  renderShop(save) {
    const parts = [];
    parts.push(`<div class="shop-gold"><span>🪙 보유 골드</span><b>${formatGold(save.gold)} G</b></div>`);

    parts.push('<div class="section-title"><span>낚싯대 · 릴 · 낚싯줄</span><span>업그레이드</span></div>');
    for (const kind of ['rod', 'reel', 'line']) {
      const info = upgradeInfo(save, kind);
      const cur = info.current;
      const next = info.next;
      const icon = kind === 'rod' ? '🎣' : kind === 'reel' ? '🌀' : '🧵';
      const list = kind === 'rod' ? RODS : kind === 'reel' ? REELS : LINES;
      const dots = list.map((it) => `<i class="lv-dot ${it.lv <= (save.upgrades[kind] || 1) ? 'on' : ''}"></i>`).join('');
      const effect = kind === 'rod'
        ? `대어 확률 +${Math.round((cur.big || 0) * 100)}%` + (next ? ` → +${Math.round(next.big * 100)}%` : '')
        : kind === 'reel'
          ? `감기 ${cur.speed.toFixed(2)}×` + (next ? ` → ${next.speed.toFixed(2)}×` : '')
          : `한계 장력 ${Math.round(cur.limit * 100)}%` + (next ? ` → ${Math.round(next.limit * 100)}%` : '');
      const affordable = next && save.gold >= next.cost;
      const btn = !next
        ? '<span class="buy-btn max">MAX</span>'
        : `<button class="buy-btn ${affordable ? '' : 'off'}" data-act="upgrade" data-id="${kind}">${formatGold(next.cost)} G</button>`;
      parts.push(`
        <div class="up-card">
          <div class="up-icon">${icon}</div>
          <div class="up-info">
            <b>${esc(cur.name)}${next ? ` → ${esc(next.name)}` : ' (최고 등급)'}</b>
            <small>${effect}</small>
            <div class="up-lv">${dots}</div>
          </div>
          ${btn}
        </div>`);
    }

    parts.push('<div class="section-title"><span>미끼</span><span>눌러서 장착</span></div>');
    for (const bait of BAITS) {
      const n = baitCount(save, bait.id);
      const selected = save.bait === bait.id;
      const buy = bait.free
        ? '<span class="bait-count-chip">무료</span>'
        : `<div class="bait-buy">
             <button class="buy-btn ${save.gold >= bait.cost ? '' : 'off'}" data-act="bait-buy" data-id="${bait.id}" data-qty="1">${bait.cost}G</button>
             <button class="buy-btn ${save.gold >= bait.cost * 10 ? '' : 'off'}" data-act="bait-buy" data-id="${bait.id}" data-qty="10">×10</button>
           </div>`;
      parts.push(`
        <div class="bait-card ${selected ? 'selected' : ''}" data-act="bait-select" data-id="${bait.id}">
          <div class="bait-icon">${bait.icon}</div>
          <div class="bait-info">
            <b>${esc(bait.name)} <span class="bait-count-chip">${n === Infinity ? '∞' : n}</span></b>
            <small>${esc(bait.desc)}</small>
          </div>
          ${buy}
        </div>`);
    }

    parts.push(`<div class="section-title"><span>가방 (${save.bag.length}/24)</span><span>${formatGold(bagValue(save))} G</span></div>`);
    if (!save.bag.length) {
      parts.push('<div class="empty">가방이 비어 있어요. 물고기를 잡아 보세요!</div>');
    } else {
      save.bag.forEach((it, i) => {
        const def = FISH_BY_ID[it.id];
        const rar = RARITIES[it.rarity] || RARITIES.common;
        parts.push(`
          <div class="bag-row" style="--rarity:${rar.color}">
            <div class="bag-rar"></div>
            <div class="bag-info">
              <b>${esc(def ? def.name : it.id)}</b>
              <small>${formatCm(it.cm)} · ${formatKg(it.kg)} · ${rar.name}</small>
            </div>
            <span class="bag-gold">+${formatGold(it.value)}</span>
            <button class="buy-btn" data-act="sell-bag" data-idx="${i}">팔기</button>
          </div>`);
      });
      parts.push(`<div class="footer-actions">
        <button class="btn primary" data-act="sell-all">가방 전부 팔기 (+${formatGold(bagValue(save))} G)</button>
      </div>`);
    }
    this.openSheet('상점 · 가방', parts.join(''));
  }

  renderBaits(save) {
    const parts = ['<div class="section-title"><span>미끼 고르기</span><span>물고기가 잘 물리는 미끼</span></div>'];
    for (const bait of BAITS) {
      const n = baitCount(save, bait.id);
      const selected = save.bait === bait.id;
      const buy = bait.free
        ? '<span class="bait-count-chip">무료</span>'
        : `<div class="bait-buy">
             <button class="buy-btn ${save.gold >= bait.cost ? '' : 'off'}" data-act="bait-buy" data-id="${bait.id}" data-qty="1">${bait.cost}G</button>
           </div>`;
      parts.push(`
        <div class="bait-card ${selected ? 'selected' : ''}" data-act="bait-select" data-id="${bait.id}">
          <div class="bait-icon">${bait.icon}</div>
          <div class="bait-info">
            <b>${esc(bait.name)} <span class="bait-count-chip">${n === Infinity ? '∞' : n}</span></b>
            <small>${esc(bait.desc)}</small>
          </div>
          ${buy}
        </div>`);
    }
    parts.push('<div class="help-tip">미끼는 캐스팅할 때마다 1개씩 사용됩니다. 다 쓰면 지렁이로 자동 전환돼요.</div>');
    this.openSheet('미끼', parts.join(''));
  }

  renderCodex(save) {
    const prog = codexProgress(save);
    const parts = [];
    parts.push(`<div class="codex-progress"><span>도감 ${prog.got}/${prog.total}</span><div class="codex-bar"><div style="width:${prog.pct}%"></div></div><b>${prog.pct}%</b></div>`);
    for (const spot of SPOTS) {
      const fish = fishOfSpot(spot.id);
      const gotN = fish.filter((f) => save.codex[f.id]?.n > 0).length;
      parts.push(`<div class="codex-group-title">${SPOT_EMOJI[spot.id]} ${esc(spot.name)} <span style="color:#7d95a8;font-weight:600">${gotN}/${fish.length}</span></div>`);
      parts.push('<div class="codex-grid">');
      for (const f of fish) {
        const e = save.codex[f.id];
        const caught = e && e.n > 0;
        const rar = RARITIES[f.rarity];
        if (!caught) {
          parts.push(`
            <div class="codex-card locked" style="--rarity:${rar.color}" title="아직 잡지 못한 물고기">
              <span class="cc-emoji">❓</span>
              <span class="cc-rar">${rar.name}</span>
              <span class="cc-name">???</span>
              <span class="cc-meta">미포획</span>
            </div>`);
        } else {
          parts.push(`
            <div class="codex-card caught" style="--rarity:${rar.color}" title="${esc(f.desc)}">
              <span class="cc-count">×${e.n}</span>
              <span class="cc-emoji">${f.rarity === 'mythic' ? '🔥' : f.rarity === 'legendary' ? '⭐' : '🐟'}</span>
              <span class="cc-rar">${rar.name}</span>
              <span class="cc-name">${esc(f.name)}</span>
              <span class="cc-meta">최대 ${formatCm(e.maxCm)} · ${formatKg(e.maxKg)}</span>
            </div>`);
        }
      }
      parts.push('</div>');
    }
    this.openSheet('물고기 도감', parts.join(''));
  }

  renderMap(save) {
    const parts = [];
    for (const spot of SPOTS) {
      const owned = save.unlocked.includes(spot.id);
      const current = save.spot === spot.id;
      const fish = fishOfSpot(spot.id);
      const gotN = fish.filter((f) => save.codex[f.id]?.n > 0).length;
      const action = current
        ? '<span class="tag now">낚시 중</span>'
        : owned
          ? '<button class="buy-btn" data-act="spot-travel" data-id="' + spot.id + '">이동</button>'
          : `<button class="buy-btn ${save.gold >= spot.unlockCost ? '' : 'off'}" data-act="spot-unlock" data-id="${spot.id}">${formatGold(spot.unlockCost)} G 해금</button>`;
      parts.push(`
        <div class="spot-card ${current ? 'current' : ''} ${owned ? '' : 'locked'}">
          <div class="spot-thumb">${SPOT_EMOJI[spot.id]}</div>
          <div class="spot-info">
            <b>${esc(spot.name)}</b>
            <small>${esc(spot.desc)}</small>
            <span class="spot-fish">🐟 ${fish.length}종 · 도감 ${gotN}/${fish.length} · 입질 ${spot.wait.toFixed(1)}s</span>
          </div>
          <div class="spot-state">${action}</div>
        </div>`);
    }
    parts.push('<div class="help-tip">낚시터마다 나오는 물고기가 달라요. 심해로 갈수록 큰 물고기가 기다립니다.</div>');
    this.openSheet('낚시터', parts.join(''));
  }

  renderHelp(save) {
    const parts = [];
    parts.push(`
      <div class="help-list">
        <div class="help-item"><div class="help-emoji">1️⃣</div><div><b>캐스팅</b><p>큰 버튼을 <b>길게 눌러</b> 파워를 채우고 놓으세요. 파워가 클수록 멀리 날아가고 큰 물고기가 걸립니다.</p></div></div>
        <div class="help-item"><div class="help-emoji">2️⃣</div><div><b>입질과 챔질</b><p>찌가 흔들리다가 <b>쑥 잠기면 ❗</b>가 뜹니다. 그 순간 화면을 <b>탭</b>해 챔질하세요. 늦으면 도망가요.</p></div></div>
        <div class="help-item"><div class="help-emoji">3️⃣</div><div><b>파이팅(릴링)</b><p>버튼을 <b>꾹 눌러</b> 감으면 장력이 올라갑니다. 오른쪽 <b>빨간 구간</b>에 닿으면 줄이 끊어지니, 그 전에 손을 놓아 장력을 낮추세요.</p></div></div>
        <div class="help-item"><div class="help-emoji">4️⃣</div><div><b>판매와 업그레이드</b><p>잡은 물고기는 상점에서 팔아 골드를 얻고, 낚싯대·릴·낚싯줄을 업그레이드하거나 새 낚시터를 해금하세요.</p></div></div>
      </div>
      <div class="help-tip">💡 무리하지 말고 감았다 놓았다! 물고기가 달아날 때(화면이 흔들릴 때)는 놓아 주는 게 좋아요.<br />📖 도감 25종을 모두 모아 보세요.</div>
      <div class="section-title"><span>화질 설정</span><span>느리면 낮춰 보세요</span></div>
      <div class="footer-actions">
        <button class="btn ghost" data-act="quality" data-q="auto">자동</button>
        <button class="btn ghost" data-act="quality" data-q="high">높음</button>
        <button class="btn ghost" data-act="quality" data-q="low">낮음</button>
      </div>
      <div class="danger-row"><button class="btn ghost" data-act="reset">처음부터 다시 시작</button></div>
    `);
    this.openSheet('도움말', parts.join(''));
  }

  /* ── 토스트/연출 ── */
  toast(msg, kind = '') {
    if (!this.el.toast) return;
    this.el.toast.textContent = msg;
    this.el.toast.className = `toast show ${kind}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.className = `toast ${kind}`;
    }, 2200);
  }

  flash() {
    if (!this.el.flash) return;
    this.el.flash.classList.add('on');
    setTimeout(() => this.el.flash.classList.remove('on'), 90);
  }

  setLoading(pct, text) {
    if (this.el.loadFill) this.el.loadFill.style.width = `${Math.max(4, Math.min(100, pct))}%`;
    if (text && this.el.loadText) this.el.loadText.textContent = text;
  }

  finishLoading() {
    if (!this.el.loading) return;
    this.el.loading.classList.add('done');
    setTimeout(() => {
      if (this.el.loading && this.el.loading.classList.contains('done')) {
        this.el.loading.style.display = 'none';
      }
    }, 650);
  }
}

export default UI;
