// The air: wind, thermals, ridge lift off windward slopes, sink zones and storm cells.
// liftAt() gives the vertical air speed the glider sits in; the glider's climb is that minus its own sink.
import { makeRng, valueNoise, clamp, smoothstep } from './noise.js';

const THERMAL_LIFE = 420;   // seconds a thermal bubble lives before the source fires a new one

/**
 * One rising column of warm air, capped by a cumulus cloud at its top. It is released from a ground
 * source (sx, sz), drifts with the wind as it ages, fades out and re-forms over its source.
 */
export class Thermal {
  constructor(x, z, radius, strength, top, age = 60) {
    Object.assign(this, { x, z, sx: x, sz: z, radius, strength, top, age, life: 1 });
  }

  advance(dt, wind) {
    this.age += dt;
    if (this.age > THERMAL_LIFE) { this.age = 0; this.x = this.sx; this.z = this.sz; }
    this.x += wind.x * dt;
    this.z += wind.z * dt;
    this.life = smoothstep(0, 30, this.age) * (1 - smoothstep(THERMAL_LIFE - 30, THERMAL_LIFE, this.age));
  }
}

export class AirMass {
  /**
   * @param land    Landscape (for ridge lift and the ground under each thermal)
   * @param biome   biome data (its air block)
   * @param course  {x0, z0, x1, z1} corridor the mission flies, thermals are seeded along it
   * @param extra   mission-placed thermals / sink / storms
   */
  constructor(land, biome, course, extra = {}) {
    this.land = land;
    const air = biome.air;
    const rng = makeRng(biome.seed * 977 + 5);
    const [speed, fromDeg] = air.wind;
    const to = (fromDeg + 180) * Math.PI / 180;
    this.windSpeed = speed;
    this.windFrom = fromDeg;
    this.wind = { x: Math.sin(to) * speed, z: -Math.cos(to) * speed };
    this.thermals = [];
    this.sinks = [];
    this.storms = [];
    this.time = 0;
    const along = (t, spread) => {
      const x = course.x0 + (course.x1 - course.x0) * t + (rng() - 0.5) * spread;
      const z = course.z0 + (course.z1 - course.z0) * t + (rng() - 0.5) * spread;
      return [x, z];
    };
    for (let i = 0; i < air.thermals; i++) {
      const [x, z] = along(rng() * 1.2 - 0.1, 3200);
      const ground = land.heightAt(x, z);
      if (ground < land.waterLevel) continue;   // no thermals over water
      const s = air.thermalStrength[0] + rng() * (air.thermalStrength[1] - air.thermalStrength[0]);
      this.thermals.push(new Thermal(x, z, 110 + rng() * 90, s, ground + 900 + rng() * 700, 40 + rng() * 300));
    }
    for (let i = 0; i < air.sinkZones; i++) {
      const [x, z] = along(rng(), 2600);
      this.sinks.push({ x, z, radius: 320 + rng() * 380, strength: 1.4 + rng() * 1.8 });
    }
    for (let i = 0; i < air.storms; i++) {
      const [x, z] = along(0.15 + rng() * 0.8, 2400);
      this.storms.push({ x, z, radius: 520 + rng() * 260, strength: 6 + rng() * 3, top: 2600, base: 700, vx: this.wind.x * 0.4, vz: this.wind.z * 0.4 });
    }
    this.missionThermals = (extra.thermals ?? []).map((t) => new Thermal(t.x, t.z, t.radius ?? 140, t.strength ?? 3.5, t.top ?? land.heightAt(t.x, t.z) + 1500));
    this.thermals.push(...this.missionThermals);
    for (const s of extra.sinks ?? []) this.sinks.push({ radius: 400, strength: 2.5, ...s });
    for (const s of extra.storms ?? []) this.storms.push({ radius: 600, strength: 8, top: 2600, base: 700, vx: 0, vz: 0, ...s });
  }

  update(dt) {
    this.time += dt;
    for (const t of this.thermals) t.advance(dt, this.wind);
    for (const s of this.storms) { s.x += s.vx * dt; s.z += s.vz * dt; }
  }

  /** Thermal core position at height y: columns lean downwind as they rise. */
  thermalCore(t, y) {
    const rise = Math.max(0, y - this.land.heightAt(t.x, t.z)) / 3.2;
    return { x: t.x + this.wind.x * rise * 0.06, z: t.z + this.wind.z * rise * 0.06 };
  }

  thermalLift(t, x, y, z) {
    if (y > t.top + 60) return 0;
    const c = this.thermalCore(t, y);
    const r = Math.hypot(x - c.x, z - c.z) / t.radius;
    if (r > 3) return 0;
    const ground = this.land.heightAt(t.x, t.z);
    const vert = smoothstep(ground + 20, ground + 160, y) * (1 - smoothstep(t.top - 160, t.top + 60, y));
    const core = Math.exp(-r * r) - 0.22 * Math.exp(-((r - 1.7) ** 2) / 0.18);
    return t.strength * t.life * core * vert;
  }

  /** Lift from wind blowing up a slope: strongest close to a windward face, gone a few hundred metres above it. */
  ridgeLift(x, y, z) {
    const land = this.land, e = 45;
    const gx = (land.heightAt(x + e, z) - land.heightAt(x - e, z)) / (2 * e);
    const gz = (land.heightAt(x, z + e) - land.heightAt(x, z - e)) / (2 * e);
    // sample a little upwind too, so the band of lift sits in front of the face
    const ux = x - this.wind.x * 8, uz = z - this.wind.z * 8;
    const gx2 = (land.heightAt(ux + e, uz) - land.heightAt(ux - e, uz)) / (2 * e);
    const gz2 = (land.heightAt(ux, uz + e) - land.heightAt(ux, uz - e)) / (2 * e);
    const up = this.wind.x * (gx + gx2) * 0.5 + this.wind.z * (gz + gz2) * 0.5;
    const agl = y - Math.max(land.heightAt(x, z), land.heightAt(ux, uz));
    const fade = 1 - smoothstep(120, 520, agl);
    return clamp(up, -2.5, 5.5) * fade * (up > 0 ? 1 : 0.6);
  }

  stormAt(x, y, z) {
    for (const s of this.storms) {
      const r = Math.hypot(x - s.x, z - s.z) / s.radius;
      if (r < 1.6) return { storm: s, r };
    }
    return null;
  }

  /** Vertical air velocity (m/s) at a point, and what kind of air it is. */
  sample(x, y, z, out = { w: 0, kind: 'still', turb: 0 }) {
    let w = 0, kind = 'still', best = 0;
    for (const t of this.thermals) {
      const l = this.thermalLift(t, x, y, z);
      w += l;
      if (l > best) { best = l; kind = 'thermal'; }
    }
    const ridge = this.ridgeLift(x, y, z);
    w += ridge;
    if (ridge > best) { best = ridge; kind = 'ridge'; }
    for (const s of this.sinks) {
      const r = Math.hypot(x - s.x, z - s.z) / s.radius;
      if (r < 2) {
        const sink = s.strength * Math.exp(-r * r * 1.6);
        w -= sink;
        if (sink > 0.6 && w < 0) kind = 'sink';
      }
    }
    let turb = 0;
    const st = this.stormAt(x, y, z);
    if (st) {
      const { storm, r } = st;
      const core = storm.strength * Math.exp(-r * r * 3) - storm.strength * 0.7 * Math.exp(-((r - 1) ** 2) * 6);
      w += core;
      turb = (1 - smoothstep(0.2, 1.6, r)) * storm.strength;
      kind = 'storm';
    }
    const n = valueNoise(x / 60 + this.time * 0.6, z / 60, 7) - 0.5;
    w += n * (0.35 + turb * 0.6);
    out.w = w; out.kind = kind; out.turb = turb;
    return out;
  }

  /** The nearest thermal to a point (for the HUD's thermal arrow and the minimap). */
  nearestThermal(x, z) {
    let best = null, bd = Infinity;
    for (const t of this.thermals) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < bd) { bd = d; best = t; }
    }
    return best ? { thermal: best, distance: bd } : null;
  }
}
