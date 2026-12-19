// One sortie from launch to rest: builds the mission's world (terrain, sky, course, props, air),
// steps the sailplane, tracks the goals, and scores the landing or the crash.
import * as THREE from '../vendor/three.min.js';
import { prepareMission } from './missions.js';
import { TerrainStreamer, makeWater } from './terrain.js';
import { SkySystem } from './sky.js';
import { Course } from './course.js';
import { Props } from './props.js';
import { AirMass } from './airmass.js';
import { AirVisuals } from './airVisuals.js';
import { Sailplane, polarSink } from './flight.js';
import { buildSailplane, poseSailplane } from './sailplaneModel.js';
import { GhostRecorder, loadBest, saveIfBest, ghostPose } from './ghostRun.js';
import { SCORE } from './config.js';
import { clamp } from './noise.js';

const SUBSTEPS = 4;
const CLOCK_RATE = 6;   // game seconds per real second: an hour of light passes in ten minutes

/** Autopilot: hold a bank and an airspeed (title flyby, screenshot scenes). */
export function autopilot(plane, bank, speed) {
  return {
    roll: clamp((bank - plane.bank) * 3, -1, 1),
    pitch: clamp((plane.speed - speed) * 0.12 - plane.gamma * 0.5, -1, 1),
    brake: 0, dump: false, wheelBrake: false,
  };
}

/**
 * Put a ring on the circling line of a mission thermal: `orbit` metres from the leaning core at the
 * ring's height, at `bearing` from it, facing along a right-hand turn.
 */
export function placeOnOrbit(ring, air) {
  const { thermal, bearing, orbit } = ring.inThermal;
  const core = air.thermalCore(air.missionThermals[thermal], ring.y);
  ring.x = core.x + Math.sin(bearing) * orbit;
  ring.z = core.z - Math.cos(bearing) * orbit;
  ring.heading = bearing + Math.PI / 2;
}

export class MissionRun {
  constructor(def, index) {
    this.def = def;
    this.index = index;
    const { biome, land, layout } = prepareMission(def);
    Object.assign(this, { biome, land, layout });
    const scene = (this.scene = new THREE.Scene());
    this.sky = new SkySystem(scene, biome);
    this.hours = def.hours;
    this.sky.setTime(this.hours, def.sunAz);
    this.terrain = new TerrainStreamer(scene, land);
    const water = makeWater(land, biome.colors.water);
    if (water) { this.water = water; scene.add(water); }
    this.air = new AirMass(land, biome, layout.corridor, layout.air ?? {});
    for (const r of layout.rings) if (r.inThermal) placeOnOrbit(r, this.air);
    this.course = new Course(scene, land, layout);
    this.course.alwaysLit = !!layout.lit;
    this.props = new Props(scene, land, biome, layout, this.course);
    this.course.setWind(this.air.wind);
    this.visuals = new AirVisuals(scene, this.air, land, biome);
    this.plane = new Sailplane(layout.start);
    this.model = buildSailplane();
    scene.add(this.model.group);
    this.ghostModel = buildSailplane({ ghost: true });
    scene.add(this.ghostModel.group);
    this.best = loadBest(def.id);
    this.recorder = new GhostRecorder();
    this.goals = layout.goals.map((g) => ({ ...g, done: false }));
    this.ringsPassed = 0;
    this.result = null;
    this.trail = [];
    this.trailT = 0;
    this.lastCtl = { pitch: 0, roll: 0 };
    this.messages = [];
    this.clockT = 0;
  }

  get elapsed() { return this.plane.flightTime; }

  say(text, color = '#ffffff', life = 3) { this.messages.push({ text, color, life }); }

  /** Where to go next: the next ring, else the strip threshold. */
  nextTarget() {
    const r = this.course.rings[this.course.nextRing];
    if (r) return { kind: 'ring', label: `RING ${this.course.nextRing + 1}/${this.course.rings.length}`, x: r.x, y: r.y, z: r.z };
    const t = this.course.threshold;
    return { kind: 'strip', label: `STRIP ${this.layout.runwayNumber}`, x: t.x, y: this.layout.runway.elev, z: t.z };
  }

  /** Height left on arrival at the strip at speed-to-fly (the fuel gauge). */
  arrivalHeight() {
    const p = this.plane, rw = this.layout.runway, t = this.course.threshold;
    const dx = t.x - p.x, dz = t.z - p.z, dist = Math.hypot(dx, dz);
    const v = 30, head = (this.air.wind.x * dx + this.air.wind.z * dz) / Math.max(dist, 1);
    const ground = Math.max(8, v + head);
    const sinkRate = polarSink(v, p.weightFactor) * (1 + p.brake * 3.2);
    return p.y - rw.elev - (dist / ground) * sinkRate - 40;
  }

  tick(dt, ctl, audio) {
    const p = this.plane;
    this.air.update(dt);
    this.clockT += dt;
    if (this.clockT > 0.5) { this.hours += (this.clockT * CLOCK_RATE) / 3600; this.sky.setTime(this.hours, this.def.sunAz); this.clockT = 0; }
    if (!this.result) {
      const h = dt / SUBSTEPS;
      for (let i = 0; i < SUBSTEPS; i++) {
        const ax = p.x, ay = p.y, az = p.z;
        p.step(h, i === 0 ? ctl : { ...ctl, brakeStep: 0 }, this.air, this.land, this.course);
        if (this.course.checkRing(ax, ay, az, p.x, p.y, p.z)) {
          this.ringsPassed++;
          this.say(`RING ${this.ringsPassed} +${SCORE.ring}`, '#ffd25a');
          audio?.chime();
        }
      }
      this.recorder.record(dt, p);
      this.trailT += dt;
      if (this.trailT > 1) { this.trailT = 0; this.trail.push([p.x, p.z]); if (this.trail.length > 600) this.trail.shift(); }
      this.updateGoals();
      for (const e of p.events) this.onEvent(e, audio);
      p.events.length = 0;
      if (p.crashed) this.finish('crashed', audio);
      else if (p.stopped) this.finish(this.course.onRunway(p.x, p.z) ? 'landed' : 'outlanded', audio);
    }
    this.lastCtl = ctl;
    this.course.update(this.elapsed);
    this.course.setNight(this.sky.night);
    this.props.update(this.elapsed, this.sky.night);
    for (const m of this.messages) m.life -= dt;
    this.messages = this.messages.filter((m) => m.life > 0);
  }

  onEvent(e, audio) {
    if (e === 'stall') this.say('STALL — nose down, more speed', '#ff6a5a', 2);
    if (e === 'greaser') { this.say('GREASED IT', '#7dff9a'); audio?.thump(); }
    if (e === 'touchdown') { this.say('TOUCHDOWN', '#ffffff'); audio?.thump(); }
    if (e === 'hard') { this.say(`HARD LANDING — frame ${Math.round(this.plane.health)}%`, '#ffb03a'); audio?.thump(); }
    if (e === 'touchdown' || e === 'greaser' || e === 'hard') for (let i = 0; i < 8; i++) this.visuals.puff(this.plane.x, this.plane.y - 0.8, this.plane.z, 0.8);
    if (e === 'crash') { audio?.crash(); this.visuals.spawnCrash(this.plane, this.model); }
  }

  updateGoals() {
    const p = this.plane;
    for (const g of this.goals) {
      if (g.done) continue;
      if (g.type === 'climb' && p.y >= g.alt) { g.done = true; this.say(`CLIMB GOAL ${g.alt} m`, '#7dff9a'); }
      if (g.type === 'rings' && this.course.nextRing >= this.course.rings.length) { g.done = true; this.say('ALL RINGS', '#7dff9a'); }
      if (g.type === 'distance' && p.distance >= g.km * 1000) { g.done = true; this.say(`${g.km} KM FLOWN`, '#7dff9a'); }
    }
  }

  goalProgress(g) {
    const p = this.plane;
    if (g.type === 'climb') return `${Math.round(p.y)} / ${g.alt} m`;
    if (g.type === 'rings') return `${this.course.nextRing} / ${this.course.rings.length}`;
    if (g.type === 'distance') return `${(p.distance / 1000).toFixed(1)} / ${g.km} km`;
    if (g.type === 'time') { const left = Math.max(0, g.seconds - this.elapsed); return `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} left`; }
    if (g.type === 'land') return this.result ? (this.result.outcome === 'landed' ? 'done' : '—') : `${(Math.hypot(this.course.threshold.x - p.x, this.course.threshold.z - p.z) / 1000).toFixed(1)} km`;
    return '';
  }

  finish(outcome, audio) {
    const p = this.plane, lines = [];
    const km = p.distance / 1000;
    lines.push([`Distance ${km.toFixed(2)} km`, Math.round(km * SCORE.perKm)]);
    lines.push([`Rings ${this.ringsPassed} / ${this.course.rings.length}`, this.ringsPassed * SCORE.ring]);
    const timeGoal = this.goals.find((g) => g.type === 'time');
    if (outcome === 'landed') {
      const l = p.landed;
      lines.push([`Landed on strip ${this.layout.runwayNumber} at ${l.vs.toFixed(1)} m/s`, SCORE.landing]);
      if (l.vs < 0.9) lines.push(['Greaser touchdown', SCORE.greaser]);
      this.goals.find((g) => g.type === 'land').done = true;
      if (timeGoal && this.elapsed <= timeGoal.seconds) { timeGoal.done = true; lines.push(['Inside the time limit', Math.round((timeGoal.seconds - this.elapsed) * 5)]); }
    } else if (outcome === 'outlanded') {
      lines.push(['Out-landing in a field', 300]);
    }
    if (outcome !== 'crashed' && p.health < 100) lines.push([`Airframe damage ${Math.round(100 - p.health)}%`, -Math.round((100 - p.health) * SCORE.damagePenalty)]);
    const allGoals = this.goals.every((g) => g.done);
    if (allGoals) lines.push(['Every goal met', 1000]);
    let score = lines.reduce((s, l) => s + l[1], 0);
    if (outcome === 'crashed') { score = Math.round(score * 0.5); lines.push(['Crash: half score', 0]); }
    score = Math.max(0, score);
    const stars = outcome === 'crashed' ? 0 : (outcome === 'landed' ? 1 : 0) + (allGoals ? 1 : 0) + (outcome === 'landed' && p.landed.vs < 1.2 && p.health > 80 ? 1 : 0);
    const reason = outcome === 'crashed' ? p.crashed.reason : outcome === 'landed' ? `Rolled to a stop on strip ${this.layout.runwayNumber}` : 'Landed out in a field short of the strip';
    const newBest = saveIfBest(this.def.id, score, this.recorder, { km, stars });
    this.result = { outcome, reason, score, lines, stars, newBest, time: this.elapsed };
  }

  /** Pose models, ghost and visuals for this frame. */
  present(dt, camera) {
    poseSailplane(this.model, this.plane, this.lastCtl);
    const g = ghostPose(this.best, this.elapsed);
    this.ghostModel.group.visible = !!g;
    if (g) poseSailplane(this.ghostModel, g, null);
    this.ghost = g;
    this.terrain.update(this.plane.x, this.plane.z, 2);
    if (this.water) this.water.position.set(Math.round(this.plane.x / 100) * 100, this.land.waterLevel, Math.round(this.plane.z / 100) * 100);
    this.visuals.update(dt, this.elapsed, this.plane, camera);
    this.sky.follow(camera, this.plane);
    this.sky.hemi.intensity = this.sky.baseHemi + this.visuals.flash * 2.5;
  }

  dispose() {
    this.terrain.dispose();
    this.scene.traverse((o) => {   // the scene is this run's own: free all of it
      o.geometry?.dispose();
      for (const m of [o.material ?? []].flat()) { m.map?.dispose(); m.dispose(); }
    });
  }
}
