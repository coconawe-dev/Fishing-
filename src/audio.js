// 🎣 낚시의 섬 — WebAudio 합성 효과음 (외부 오디오 파일 없음)
export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this.ambientNode = null;
    this.reelNode = null;
    this.noise = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.45 : 0;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 1.2);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) {
      this.ctx = null;
    }
  }

  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.value = v ? 0.45 : 0;
    if (!v) this.setReelLoop(false);
  }

  get ok() { return this.enabled && this.ctx && this.ctx.state === 'running'; }

  tone({ freq = 440, dur = 0.2, type = 'sine', gain = 0.25, slide = 0, delay = 0 } = {}) {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noiseBurst({ dur = 0.25, freq = 800, q = 0.8, gain = 0.3, type = 'lowpass', slide = 0, delay = 0 } = {}) {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (slide) filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq + slide), t0 + dur);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  click() { this.tone({ freq: 660, dur: 0.06, type: 'triangle', gain: 0.12 }); }

  cast() {
    this.noiseBurst({ dur: 0.34, freq: 1600, slide: -1400, gain: 0.22, type: 'bandpass', q: 1.2 });
    this.tone({ freq: 320, dur: 0.18, type: 'sine', gain: 0.1, slide: 220, delay: 0.36 });
    setTimeout(() => this.noiseBurst({ dur: 0.22, freq: 500, slide: -300, gain: 0.24 }), 520);
  }

  nibble() {
    this.tone({ freq: 900, dur: 0.05, type: 'sine', gain: 0.07, slide: -300 });
  }

  bite() {
    this.tone({ freq: 180, dur: 0.22, type: 'sawtooth', gain: 0.2, slide: -80 });
    this.noiseBurst({ dur: 0.3, freq: 380, gain: 0.28 });
    this.tone({ freq: 1180, dur: 0.1, type: 'square', gain: 0.08, delay: 0.06 });
    this.tone({ freq: 1560, dur: 0.09, type: 'square', gain: 0.06, delay: 0.16 });
  }

  hook() {
    this.noiseBurst({ dur: 0.12, freq: 2600, gain: 0.3, type: 'highpass' });
    this.tone({ freq: 520, dur: 0.16, type: 'square', gain: 0.14, slide: 380 });
  }

  surge() {
    this.noiseBurst({ dur: 0.5, freq: 260, gain: 0.22, slide: 120 });
    this.tone({ freq: 90, dur: 0.4, type: 'sine', gain: 0.12, slide: -30 });
  }

  snap() {
    this.noiseBurst({ dur: 0.09, freq: 4200, gain: 0.45, type: 'highpass' });
    this.tone({ freq: 240, dur: 0.5, type: 'sawtooth', gain: 0.22, slide: -200 });
    setTimeout(() => this.noiseBurst({ dur: 0.4, freq: 300, gain: 0.16 }), 60);
  }

  coin() {
    this.tone({ freq: 1180, dur: 0.09, type: 'triangle', gain: 0.16 });
    this.tone({ freq: 1560, dur: 0.12, type: 'triangle', gain: 0.14, delay: 0.07 });
  }

  upgrade() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.28, type: 'triangle', gain: 0.14, delay: i * 0.075 }));
  }

  land(rarity = 'common') {
    const table = {
      common: [523, 659],
      rare: [523, 659, 784],
      epic: [523, 659, 784, 1046],
      legendary: [523, 659, 784, 1046, 1318],
      mythic: [523, 659, 784, 1046, 1318, 1568],
    };
    const notes = table[rarity] || table.common;
    notes.forEach((f, i) => this.tone({ freq: f, dur: 0.34, type: 'triangle', gain: 0.16, delay: i * 0.085 }));
    if (rarity === 'legendary' || rarity === 'mythic') {
      this.noiseBurst({ dur: 1.1, freq: 1800, gain: 0.1, type: 'bandpass', delay: 0.2 });
      this.tone({ freq: 130, dur: 1.2, type: 'sine', gain: 0.12, delay: 0.1 });
    }
  }

  lost() {
    this.tone({ freq: 330, dur: 0.28, type: 'triangle', gain: 0.16, slide: -120 });
    this.tone({ freq: 220, dur: 0.4, type: 'sine', gain: 0.14, slide: -80, delay: 0.16 });
  }

  setReelLoop(on) {
    if (!on || !this.ok) {
      if (this.reelNode) {
        try { this.reelNode.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.08); } catch (e) { /* noop */ }
        const node = this.reelNode;
        setTimeout(() => { try { node.disconnect(); } catch (e) { /* noop */ } }, 200);
        this.reelNode = null;
      }
      return;
    }
    if (this.reelNode) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.075, this.ctx.currentTime + 0.06);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start();
    this.reelNode = g;
  }

  ambient(kind = 'lake') {
    if (!this.ok) return;
    this.stopAmbient();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'abyss' ? 220 : kind === 'deep' ? 340 : 520;
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.055, this.ctx.currentTime + 1.5);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    // 느린 파도 LFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = kind === 'abyss' ? 0.08 : 0.16;
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    lfo.start();
    src.start();
    this.ambientNode = { src, g, lfo };
  }

  stopAmbient() {
    if (!this.ambientNode) return;
    const { src, g, lfo } = this.ambientNode;
    try { g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.6); } catch (e) { /* noop */ }
    setTimeout(() => { try { src.stop(); lfo.stop(); } catch (e) { /* noop */ } }, 800);
    this.ambientNode = null;
  }
}

export default Sfx;
