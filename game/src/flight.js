// The sailplane flight model: an energy model built on the glide polar. No engine: every metre of
// height is stored energy, spent by drag, airbrakes, steep turns and sink, and refilled only by rising air.
import { SAILPLANE, G } from './config.js';
import { clamp, lerp } from './noise.js';

const GAME_SINK_SCALE = 1.55;   // a shorter glide than a real 15 m ship, so a sortie is minutes not hours
const TRIM_SPEED = 27;          // m/s hands-off speed (97 km/h)
const GEAR_HEIGHT = 0.9;

/** Still-air sink rate (m/s) at airspeed v for a wing loading factor w (ballast scales the polar). */
export function polarSink(v, w = 1) {
  const { a, b, c } = SAILPLANE.polar;
  const sw = Math.sqrt(w), u = v / sw;
  return sw * Math.max(0.45, a * u * u + b * u + c) * GAME_SINK_SCALE;
}

/** Best glide speed for the MacCready setting m (expected climb, m/s): the speed-to-fly cue on the ASI. */
export function speedToFly(m, airW, w = 1) {
  let best = 25, bestRatio = -Infinity;
  for (let v = 20; v <= 65; v += 0.5) {
    const ratio = v / (polarSink(v, w) - airW + m);
    if (polarSink(v, w) - airW + m > 0 && ratio > bestRatio) { bestRatio = ratio; best = v; }
  }
  return best;
}

export class Sailplane {
  constructor(start) {
    this.reset(start);
  }

  reset({ x, y, z, heading, speed = 30, ballast = 80 }) {
    this.x = x; this.y = y; this.z = z;
    this.heading = heading;        // rad, 0 = north (-z), clockwise
    this.gamma = -0.03;            // flight path angle through the air
    this.bank = 0;
    this.speed = speed;            // true airspeed m/s
    this.pitch = 0;                // nose attitude (for the model and the attitude ball)
    this.brake = 0;                // airbrakes 0..1: the energy lever
    this.ballast = ballast;        // litres of water
    this.health = 100;             // airframe integrity %
    this.loadFactor = 1;
    this.stalled = false;
    this.onGround = false;
    this.crashed = null;           // {reason, speed}
    this.landed = null;            // {vs, onRunway, ...}
    this.stopped = false;
    this.vx = 0; this.vy = 0; this.vz = 0;   // ground-relative velocity
    this.vario = 0; this.varioAvg = 0; this.netto = 0;
    this.airKind = 'still';
    this.distance = 0;
    this.flightTime = 0;
    this.stress = 0;               // 0..1 for the HUD: how close to the airframe's limits
    this.events = [];
  }

  get weightFactor() { return 1 + this.ballast / 400; }
  get stallSpeed() { return SAILPLANE.stallSpeed * Math.sqrt(this.weightFactor * Math.max(1, this.loadFactor)); }

  /** Advance the aircraft by dt with the pilot's controls, in the air of `air` over `land`. */
  step(dt, ctl, air, land, course) {
    if (this.crashed) return;
    if (this.onGround) return this.groundRoll(dt, ctl, land, course);
    const P = SAILPLANE, w = this.weightFactor;
    const airS = air.sample(this.x, this.y, this.z, this._air || (this._air = {}));
    this.airKind = airS.kind;

    // controls: airbrakes and ballast are the energy levers
    this.brake = clamp(this.brake + (ctl.brake ?? 0) * dt * 0.9 + (ctl.brakeStep ?? 0), 0, 1);
    if (ctl.dump && this.ballast > 0) this.ballast = Math.max(0, this.ballast - P.ballastDumpRate * dt);

    const authority = clamp(this.speed / 26, 0.35, 1.35) * (this.stalled ? 0.35 : 1);
    this.bank += ctl.roll * P.rollRate * authority * dt;
    if (Math.abs(ctl.roll) < 0.05) this.bank -= this.bank * 0.06 * dt;
    this.bank = clamp(this.bank, -1.25, 1.25);

    const sinkHere = polarSink(this.speed, w);
    const trimGamma = -sinkHere / this.speed + (this.speed - TRIM_SPEED) * 0.012;
    // the stick commands a change of flight path; hands-off, the trimmed ship settles back to its trim speed
    let gammaRate = ctl.pitch * P.pitchRate * authority + (trimGamma - this.gamma) * 0.9 * (1 - Math.min(1, Math.abs(ctl.pitch) * 1.5));
    const cosB = Math.cos(this.bank);
    this.loadFactor = Math.cos(this.gamma) / Math.max(0.3, cosB) + this.speed * gammaRate / G;

    // stall: below the stall speed for the turn's load (or a hard pull) the wing quits and the nose drops
    const wasStalled = this.stalled;
    const stallLoad = Math.max(1 / Math.max(0.3, cosB), this.loadFactor - 1.3);
    const vStall = SAILPLANE.stallSpeed * Math.sqrt(this.weightFactor * Math.max(1, stallLoad));
    this.stalled = wasStalled ? this.speed < vStall * 1.06 : this.speed < vStall * 0.97;
    if (this.stalled) {
      gammaRate = Math.min(gammaRate, -0.9);
      this.bank += Math.sin(this.flightTime * 9) * 0.9 * dt;
      if (!wasStalled) this.events.push('stall');
    }
    if (airS.turb > 0) {
      this.bank += (Math.random() - 0.5) * airS.turb * 0.09 * dt * 10;
      gammaRate += (Math.random() - 0.5) * airS.turb * 0.05 * 10;
    }
    this.gamma = clamp(this.gamma + gammaRate * dt, -1.35, 0.9);

    // energy: gravity along the path, drag from the polar (bank, airbrakes and ballast all cost height)
    const nEff = Math.max(1, 1 / Math.max(0.3, cosB));
    const sink = sinkHere * Math.pow(nEff, 1.5) * (1 + this.brake * P.brakeSinkFactor);
    const drag = G * sink / this.speed;
    this.speed = clamp(this.speed + (-G * Math.sin(this.gamma) - drag) * dt, 8, 110);
    this.heading = (this.heading + (G * Math.tan(this.bank) / this.speed) * dt + Math.PI * 4) % (Math.PI * 2);
    const alpha = 0.14 * Math.max(0.5, this.loadFactor) * w * (SAILPLANE.stallSpeed / this.speed) ** 2;
    this.pitch = this.gamma + clamp(alpha, -0.1, 0.35);

    const ch = Math.cos(this.gamma);
    const ax = Math.sin(this.heading) * ch * this.speed, ay = Math.sin(this.gamma) * this.speed, az = -Math.cos(this.heading) * ch * this.speed;
    this.vx = ax + air.wind.x; this.vy = ay + airS.w; this.vz = az + air.wind.z;
    const ex = this.x, ez = this.z;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    this.distance += Math.hypot(this.x - ex, this.z - ez);
    this.flightTime += dt;

    // instruments: total-energy vario, its 20 s average, and netto (air mass only)
    const te = this.vy + (this.speed * (-G * Math.sin(this.gamma) - drag)) / G;
    this.vario = lerp(this.vario, te, clamp(dt * 2.5, 0, 1));
    this.varioAvg = lerp(this.varioAvg, this.vario, dt / 20);
    this.netto = airS.w;

    // airframe stress: over-g, over-speed and storm turbulence wear the structure down
    const overG = Math.max(0, Math.abs(this.loadFactor) - P.maneuverG);
    const overV = Math.max(0, this.speed - P.vne);
    const hurt = overG * 14 + overV * 2.2 + Math.max(0, airS.turb - 2.5) * 1.1;
    if (hurt > 0) { this.health -= hurt * dt; if (Math.random() < dt * 2) this.events.push('creak'); }
    this.stress = clamp(Math.max(Math.abs(this.loadFactor) / P.maneuverG, this.speed / P.vne, airS.turb / 8), 0, 1);
    if (this.health <= 0) return this.crash('Structural failure: the wing let go', land);

    const ground = land.heightAt(this.x, this.z);
    const hitObstacle = course?.obstacleAt?.(this.x, this.y, this.z);
    if (hitObstacle) return this.crash(`Struck ${hitObstacle}`, land);
    if (this.y - ground < GEAR_HEIGHT) this.touchdown(ground, land, course);
  }

  touchdown(ground, land, course) {
    const vs = -this.vy, kmh = this.speed * 3.6;
    this.y = ground + GEAR_HEIGHT;
    if (land.isWater(this.x, this.z)) return this.crash('Ditched in the water', land);
    const onRunway = course?.onRunway?.(this.x, this.z) ?? false;
    const slope = 1 - land.normalAt(this.x, this.z).y;
    if (vs > 6) return this.crash(`Hit the ground descending ${vs.toFixed(1)} m/s`, land);
    if (Math.abs(this.bank) > 0.4) return this.crash('Wingtip caught the ground in a bank', land);
    if (this.speed > 48) return this.crash(`Touched down far too fast (${kmh.toFixed(0)} km/h)`, land);
    if (!onRunway && (slope > 0.16 || vs > 3.5)) return this.crash('Rough out-landing: the field was too steep', land);
    this.onGround = true;
    this.gamma = 0; this.vy = 0;
    if (vs > 2.2) this.health -= (vs - 2.2) * 18;   // a hard landing costs airframe
    if (this.health <= 0) return this.crash(`Hard landing at ${vs.toFixed(1)} m/s broke the airframe`, land);
    this.landed = { vs, onRunway, bank: this.bank, speed: this.speed, x: this.x, z: this.z };
    this.events.push(vs < 0.9 ? 'greaser' : vs > 2.2 ? 'hard' : 'touchdown');
  }

  groundRoll(dt, ctl, land, course) {
    const onRunway = course?.onRunway?.(this.x, this.z) ?? false;
    const decel = 0.5 + (ctl.wheelBrake ? SAILPLANE.wheelBrake : 0) + this.brake * 1.2 + (onRunway ? 0 : 2.2);
    this.speed = Math.max(0, this.speed - decel * dt);
    this.bank -= this.bank * 3 * dt;
    if (this.speed > 2) this.heading += ctl.roll * 0.25 * dt;
    const ax = Math.sin(this.heading) * this.speed, az = -Math.cos(this.heading) * this.speed;
    this.x += ax * dt; this.z += az * dt;
    this.distance += this.speed * dt;
    this.y = land.heightAt(this.x, this.z) + GEAR_HEIGHT;
    this.vx = ax; this.vz = az; this.vy = 0;
    this.pitch = lerp(this.pitch, 0.05, dt * 2);
    this.vario = lerp(this.vario, 0, dt * 2);
    if (course?.obstacleAt?.(this.x, this.y, this.z)) return this.crash('Rolled into an obstacle', land);
    if (this.speed < 0.4) this.stopped = true;
  }

  crash(reason, land) {
    this.crashed = { reason, speed: this.speed, x: this.x, y: this.y, z: this.z, heading: this.heading, bank: this.bank };
    this.health = Math.min(this.health, 0);
    this.events.push('crash');
  }
}
