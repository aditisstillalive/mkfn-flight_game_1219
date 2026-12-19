// Sound, all synthesised with WebAudio (no files): wind rush that rises with airspeed, the variometer's
// climb beeps and sink drone, the stall buzzer, ring chimes, touchdown thump and the crash.
export class CockpitAudio {
  constructor() { this.ctx = null; this.muted = false; this.beepT = 0; }

  /** Browsers allow audio only after a user gesture: call on the first key or click. */
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 6; }
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(this.windFilter).connect(this.windGain).connect(this.master);
    noise.start();
    this.varioOsc = ctx.createOscillator();
    this.varioOsc.type = 'triangle';
    this.varioGain = ctx.createGain(); this.varioGain.gain.value = 0;
    this.varioOsc.connect(this.varioGain).connect(this.master);
    this.varioOsc.start();
  }

  blip(freq, dur, type = 'sine', vol = 0.25) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur);
  }

  chime() { [880, 1320, 1760].forEach((f, i) => setTimeout(() => this.blip(f, 0.4, 'sine', 0.18), i * 90)); }
  thump() { this.blip(70, 0.35, 'sine', 0.6); }
  crash() { for (let i = 0; i < 6; i++) setTimeout(() => this.blip(60 + Math.random() * 120, 0.5, 'sawtooth', 0.35), i * 40); }

  /** Per frame: wind by airspeed, variometer audio by climb rate, stall buzz. */
  update(dt, plane, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = active && !this.muted && !plane.crashed;
    const sp = on ? plane.speed : 0;
    this.windGain.gain.setTargetAtTime(Math.min(0.5, (sp / 60) ** 2 * 0.45 + plane.brake * 0.12 * (sp > 5 ? 1 : 0)), t, 0.1);
    this.windFilter.frequency.setTargetAtTime(300 + sp * 22, t, 0.1);
    const v = plane.vario;
    if (on && !plane.onGround && v > 0.3) {
      this.beepT -= dt;
      this.varioOsc.frequency.setTargetAtTime(520 + v * 110, t, 0.05);
      const period = 0.55 / (1 + v * 0.6);
      if (this.beepT <= 0) {
        this.beepT = period;
        this.varioGain.gain.setValueAtTime(0.12, t);
        this.varioGain.gain.setValueAtTime(0, t + period * 0.5);
      }
    } else if (on && !plane.onGround && v < -2) {
      this.varioOsc.frequency.setTargetAtTime(240 + v * 15, t, 0.1);
      this.varioGain.gain.setTargetAtTime(0.05, t, 0.1);
    } else {
      this.varioGain.gain.setTargetAtTime(0, t, 0.05);
    }
    if (on && plane.stalled && Math.random() < dt * 8) this.blip(140, 0.08, 'square', 0.2);
  }
}
