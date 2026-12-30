/**
 * Web Audio API 合成音效引擎
 * 提供警用衝鋒車警笛、碰撞火花聲、收銀機/ATM 音效、目擊者警報與引擎低鳴
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenActive = false;
    this.sirenPhase = 0;
  }

  /**
   * 延遲初始化 AudioContext（需由使用者按鍵或點擊觸發）
   */
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /**
   * 更新香港警用衝鋒車 (EU Van) 雙音調警笛
   */
  updateSiren(active, dt) {
    if (!this.ctx) return;
    if (active && !this.sirenActive) {
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenGain = this.ctx.createGain();
      this.sirenOsc.type = 'sawtooth';
      this.sirenGain.gain.value = 0.045;

      // 加一點低通濾波讓警笛更接近街頭聽感
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;

      this.sirenOsc.connect(filter);
      filter.connect(this.sirenGain);
      this.sirenGain.connect(this.ctx.destination);
      this.sirenOsc.start();
      this.sirenActive = true;
    } else if (!active && this.sirenActive) {
      try {
        this.sirenOsc.stop();
        this.sirenOsc.disconnect();
      } catch (_) {}
      this.sirenOsc = null;
      this.sirenActive = false;
    }

    if (this.sirenActive && this.sirenOsc) {
      this.sirenPhase += dt * 4.2;
      // 港式警笛高低音切換 (約 660Hz <-> 880Hz)
      const freq = Math.sin(this.sirenPhase) > 0 ? 860 : 640;
      this.sirenOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.03);
    }
  }

  /**
   * 播放碰撞音效
   */
  playCrash(intensity = 0.6) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);

    gain.gain.setValueAtTime(Math.min(0.25, 0.08 + intensity * 0.18), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /**
   * 播放金錢入帳 / 搶劫成功音效
   */
  playCash() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [880, 1318.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.1, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.2);
    });
  }

  /**
   * 播放目擊者報警提示音
   */
  playAlert() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }
}
