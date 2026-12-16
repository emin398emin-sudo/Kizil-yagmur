const COMBAT_BASS = [55, 55, 65.41, 55, 61.74, 55, 73.42, 65.41];
const BOSS_BASS = [55, 55, 82.41, 77.78, 55, 65.41, 61.74, 58.27];
const PHASE2_BASS = [55, 65.41, 82.41, 110, 82.41, 77.78, 65.41, 58.27];

export class AudioSystem {
  constructor(volume = 0.7, musicEnabled = true) {
    this.volume = volume;
    this.musicEnabled = musicEnabled;
    this.ctx = null;
    this.master = null;
    this.masterFilter = null;
    this.rainGain = null;
    this.unlocked = false;
    this.indoors = false;
    this.muffled = false;

    this.musicTimer = 0;
    this.musicStep = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.value = this.muffled ? 480 : 20000;
      this.master.connect(this.masterFilter);
      this.masterFilter.connect(this.ctx.destination);
      this._startRain();
      this.unlocked = true;
    } catch {
      // Ses başlatılamazsa sessiz devam et
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      try {
        this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
      } catch {
        this.master.gain.value = this.volume;
      }
    }
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = !!enabled;
  }

  setMuffled(muffled) {
    const next = !!muffled;
    if (this.muffled === next) return;
    this.muffled = next;
    if (this.masterFilter && this.ctx) {
      try {
        this.masterFilter.frequency.setTargetAtTime(next ? 480 : 20000, this.ctx.currentTime, 0.08);
      } catch {
        this.masterFilter.frequency.value = next ? 480 : 20000;
      }
    }
  }

  setIndoors(indoors) {
    this.indoors = !!indoors;
    if (this.rainGain && this.ctx) {
      try {
        this.rainGain.gain.setTargetAtTime(this.indoors ? 0.025 : 0.13, this.ctx.currentTime, 0.25);
      } catch {
        this.rainGain.gain.value = this.indoors ? 0.025 : 0.13;
      }
    }
  }

  updateMusic(dt, intensity = 0) {
    if (!this.musicEnabled || intensity <= 0 || !this.ctx || !this.master || this.volume <= 0.01) {
      this.musicTimer = Math.max(0, this.musicTimer - dt);
      return;
    }
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;

    const isPhase2 = intensity >= 3;
    const isBoss = intensity >= 2;
    this.musicTimer = isPhase2 ? 0.18 : isBoss ? 0.22 : 0.34;
    const seq = isPhase2 ? PHASE2_BASS : isBoss ? BOSS_BASS : COMBAT_BASS;
    const freq = seq[this.musicStep % seq.length];
    this.musicStep += 1;

    this._bassPulse(freq, isBoss ? 0.19 : 0.28, isPhase2 ? 0.16 : isBoss ? 0.14 : 0.09, isBoss);
    if (isBoss && this.musicStep % 4 === 0) {
      this._noise(0.07, isPhase2 ? 5200 : 4200, isPhase2 ? 0.06 : 0.045, 'highpass');
    }
    if (isPhase2 && this.musicStep % 8 === 2) {
      this._tone(freq * 4, freq * 3, 0.12, 'sawtooth', 0.05);
    }
  }

  _bassPulse(freq, duration, gainPeak, bright) {
    if (!this.ctx || !this.master) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = bright ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(bright ? 480 : 280, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + duration);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainPeak, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch { /* ignore */ }
  }

  _startRain() {
    if (!this.ctx || !this.master) return;
    try {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (last + 0.06 * white) / 1.06;
        last = data[i];
        data[i] *= 1.8;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1200;
      filter.Q.value = 0.5;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = this.indoors ? 0.025 : 0.13;

      src.connect(filter);
      filter.connect(this.rainGain);
      this.rainGain.connect(this.master);
      src.start();
    } catch { /* ignore */ }
  }

  _tone(freqStart, freqEnd, duration, type = 'sawtooth', gainPeak = 0.18) {
    if (!this.ctx || !this.master || this.volume <= 0.01) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch { /* ignore */ }
  }

  _noise(duration, filterFreq, gainPeak = 0.16, filterType = 'bandpass') {
    if (!this.ctx || !this.master || this.volume <= 0.01) return;
    try {
      const now = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = filterFreq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainPeak, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(now);
    } catch { /* ignore */ }
  }

  playClick() { this._tone(520, 380, 0.06, 'triangle', 0.1); }
  playSlash(combo = 1) { this._noise(0.14, 700 + combo * 260, 0.2); this._tone(240 + combo * 40, 80, 0.12, 'sawtooth', 0.08); }
  playShoot() { this._tone(920, 260, 0.12, 'triangle', 0.14); this._noise(0.08, 2200, 0.1); }
  playDash() { this._noise(0.2, 480, 0.24); this._tone(180, 70, 0.18, 'sine', 0.12); }
  playPerfectDodge() {
    this._tone(880, 220, 0.34, 'sine', 0.22);
    this._tone(1320, 660, 0.26, 'triangle', 0.16);
    this._noise(0.16, 2600, 0.14);
  }
  playParry() {
    this._tone(1240, 2180, 0.14, 'triangle', 0.24);
    this._tone(880, 440, 0.22, 'square', 0.12);
    this._noise(0.12, 3800, 0.2, 'highpass');
  }
  playGuardBreak() {
    this._tone(320, 58, 0.42, 'sawtooth', 0.26);
    this._tone(1120, 340, 0.28, 'triangle', 0.18);
    this._noise(0.32, 950, 0.26);
  }
  playFinisher() {
    this._tone(180, 36, 0.55, 'sawtooth', 0.3);
    this._tone(640, 1480, 0.24, 'triangle', 0.22);
    this._noise(0.38, 1200, 0.28);
  }
  playScan() {
    this._tone(420, 1680, 0.45, 'sine', 0.16);
    setTimeout(() => this._tone(1260, 840, 0.24, 'sine', 0.1), 160);
  }
  playSiren() {
    this._tone(480, 760, 0.45, 'sawtooth', 0.12);
    setTimeout(() => this._tone(760, 460, 0.45, 'sawtooth', 0.12), 450);
  }
  playTrainRumble() {
    this._noise(1.1, 140, 0.18, 'lowpass');
    this._tone(68, 48, 0.9, 'triangle', 0.1);
  }
  playCrateBreak() {
    this._noise(0.22, 620, 0.24, 'bandpass');
    this._tone(190, 72, 0.16, 'square', 0.12);
  }
  playHit(strong = false) {
    this._tone(strong ? 160 : 120, 42, strong ? 0.18 : 0.11, 'square', strong ? 0.22 : 0.14);
    this._noise(0.09, strong ? 1400 : 800, strong ? 0.2 : 0.12);
  }
  playBlock() {
    this._tone(420, 190, 0.14, 'triangle', 0.22);
    this._tone(780, 520, 0.09, 'square', 0.1);
    this._noise(0.08, 3100, 0.16);
  }
  playGas() {
    this._noise(0.65, 1600, 0.2, 'bandpass');
    this._tone(220, 95, 0.22, 'sine', 0.12);
  }
  playThunder() {
    if (!this.ctx || !this.master || this.volume <= 0.01) return;
    this._noise(1.5, 190, 0.28, 'lowpass');
    this._tone(74, 34, 1.35, 'sawtooth', 0.14);
  }
  playDeploy(faction) {
    if (faction === 'ccg') {
      this._tone(680, 1280, 0.09, 'square', 0.12);
      setTimeout(() => this._tone(960, 420, 0.12, 'triangle', 0.14), 70);
    } else {
      this._tone(130, 310, 0.22, 'sawtooth', 0.16);
      this._noise(0.18, 600, 0.18);
    }
  }
  playTransform() {
    this._tone(90, 240, 0.55, 'sawtooth', 0.24);
    this._tone(60, 38, 0.65, 'square', 0.2);
    this._noise(0.45, 520, 0.25);
  }
  playHeal() {
    this._tone(420, 640, 0.18, 'sine', 0.14);
    setTimeout(() => this._tone(640, 880, 0.22, 'sine', 0.14), 100);
  }
  playPickup() { this._tone(660, 980, 0.09, 'sine', 0.1); }
  playQuest() {
    this._tone(440, 440, 0.16, 'triangle', 0.16);
    setTimeout(() => this._tone(554, 554, 0.16, 'triangle', 0.16), 110);
    setTimeout(() => this._tone(659, 659, 0.28, 'triangle', 0.18), 220);
  }
  playBossHorn() {
    this._tone(110, 72, 0.9, 'sawtooth', 0.26);
    this._tone(82, 55, 1.0, 'triangle', 0.22);
  }
  playHeartbeat() {
    this._tone(78, 42, 0.14, 'sine', 0.22);
    setTimeout(() => this._tone(68, 38, 0.16, 'sine', 0.18), 160);
  }
}
