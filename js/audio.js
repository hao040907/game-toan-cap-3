class AudioEngine {
  constructor() {
    this.ctx = null;
    this.bgmLevel = 7; // 0..10
    this.sfxLevel = 8; // 0..10
    this.bgmTimer = null;
    this.step = 0;
  }

  ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  setBgmLevel(level) {
    this.bgmLevel = Math.max(0, Math.min(10, Number(level)));
    if (this.bgmLevel === 0) {
      this.stopBgm();
    } else if (!this.bgmTimer && this.ctx) {
      this.startBgm();
    }
  }

  setSfxLevel(level) {
    this.sfxLevel = Math.max(0, Math.min(10, Number(level)));
  }

  tone(freq, duration, type = "sine", vol = 0.2, delay = 0) {
    if (vol <= 0) return;
    this.ensureCtx();
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  startBgm() {
    if (this.bgmLevel === 0 || this.bgmTimer) return;
    this.ensureCtx();
    const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0];
    this.bgmTimer = setInterval(() => {
      if (this.bgmLevel === 0 || document.hidden) return;
      const vol = (this.bgmLevel / 10) * 0.045;
      this.tone(notes[this.step % notes.length], 0.35, "triangle", vol);
      this.step++;
    }, 520);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playClick() {
    const v = (this.sfxLevel / 10) * 0.16;
    this.tone(620, 0.07, "sine", v);
  }

  playDash() {
    const v = (this.sfxLevel / 10) * 0.14;
    this.tone(520, 0.06, "triangle", v);
    this.tone(380, 0.07, "triangle", v, 0.04);
  }

  playCorrect() {
    const v = (this.sfxLevel / 10) * 0.18;
    this.tone(523.25, 0.1, "sine", v);
    this.tone(659.25, 0.14, "sine", v, 0.08);
  }

  playWrong() {
    const v = (this.sfxLevel / 10) * 0.18;
    this.tone(240, 0.14, "sawtooth", v);
    this.tone(190, 0.18, "sawtooth", v, 0.1);
  }

  playWin() {
    const v = (this.sfxLevel / 10) * 0.2;
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this.tone(n, 0.16, "triangle", v, i * 0.09);
    });
  }
}

export const audio = new AudioEngine();