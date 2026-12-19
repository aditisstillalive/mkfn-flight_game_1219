// Pilot input: keyboard with smoothed stick travel, a mouse stick (click to capture the pointer),
// the mouse wheel as the airbrake lever, and one-shot actions for menus and the camera.
import { KEYS } from './config.js';
import { clamp } from './noise.js';

export class PilotInput {
  constructor(target) {
    this.down = new Set();
    this.pressed = new Set();
    this.stick = { pitch: 0, roll: 0 };
    this.mouse = { pitch: 0, roll: 0, active: false };
    this.wheelBrake = 0;
    this.rightButton = false;
    this.target = target;
    this.anyInput = false;
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
      this.anyInput = true;
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    target.addEventListener('mousedown', (e) => {
      this.anyInput = true;
      if (e.button === 2) this.rightButton = true;
      this.pressed.add('Mouse' + e.button);
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.rightButton = false; });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== target) return;
      this.mouse.active = true;
      this.mouse.roll = clamp(this.mouse.roll + e.movementX * 0.004, -1, 1);
      this.mouse.pitch = clamp(this.mouse.pitch - e.movementY * 0.004, -1, 1);
    });
    target.addEventListener('wheel', (e) => { e.preventDefault(); this.wheelBrake += Math.sign(e.deltaY) * 0.12; }, { passive: false });
  }

  any(codes) { return codes.some((c) => this.down.has(c)); }
  /** True once per key press for any of the codes. */
  hit(codes) { return codes.some((c) => this.pressed.has(c)); }

  /** Ask for pointer lock; newer browsers return a promise that rejects (e.g. too soon after an exit). */
  capturePointer() {
    if (!this.target.requestPointerLock) return;
    try {
      const p = this.target.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* keyboard flight still works without the mouse stick */ }
  }
  releasePointer() { if (document.pointerLockElement) document.exitPointerLock(); }

  /** The pilot's controls this frame: smoothed stick, brake lever rate, ballast dump and wheel brake. */
  controls(dt) {
    const want = (pos, neg) => (this.any(pos) ? 1 : 0) - (this.any(neg) ? 1 : 0);
    const kp = want(KEYS.pitchUp, KEYS.pitchDown), kr = want(KEYS.rollRight, KEYS.rollLeft);
    const ease = (cur, tgt, rate) => cur + clamp(tgt - cur, -rate * dt, rate * dt);
    this.stick.pitch = ease(this.stick.pitch, kp, kp === 0 ? 6 : 3.2);
    this.stick.roll = ease(this.stick.roll, kr, kr === 0 ? 7 : 3.6);
    // the mouse stick drifts back to centre so the pilot can let go
    if (this.mouse.active) {
      this.mouse.pitch *= Math.exp(-dt * 0.9);
      this.mouse.roll *= Math.exp(-dt * 0.9);
    }
    const brakeStep = this.wheelBrake;   // each wheel notch moves the lever 12%
    this.wheelBrake = 0;
    return {
      pitch: clamp(this.stick.pitch + this.mouse.pitch, -1, 1),
      roll: clamp(this.stick.roll + this.mouse.roll, -1, 1),
      brake: want(KEYS.brakeMore, KEYS.brakeLess),
      brakeStep,
      dump: this.any(KEYS.dumpBallast),
      wheelBrake: this.any(KEYS.wheelBrake) || this.rightButton,
    };
  }

  endFrame() { this.pressed.clear(); }
}
