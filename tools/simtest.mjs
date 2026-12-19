// Headless flight-model checks against real mission terrain (no rendering): still-air glide ratio,
// climbing in a mission thermal, an approach and landing on the strip, and a dive into the ground.
// usage: node tools/simtest.mjs
import { MISSIONS, prepareMission } from '../game/src/missions.js';
import { AirMass } from '../game/src/airmass.js';
import { Sailplane, polarSink } from '../game/src/flight.js';
import { Course } from '../game/src/course.js';

const course = (land, layout) => ({
  onRunway(x, z) { return Course.prototype.onRunway.call({ runway: layout.runway, runwayLocal: Course.prototype.runwayLocal }, x, z); },
  obstacleAt: () => null,
});
const hold = (p, bank, speed) => ({ roll: Math.max(-1, Math.min(1, (bank - p.bank) * 3)), pitch: Math.max(-1, Math.min(1, (p.speed - speed) * 0.12 - p.gamma * 0.5)), brake: 0 });
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++; };

for (const v of [22, 27, 35, 45, 55]) console.log(`polar ${v * 3.6} km/h: sink ${polarSink(v).toFixed(2)} m/s, L/D ${(v / polarSink(v)).toFixed(1)}`);

{ // still-air glide from the cover mission's start, wings level
  const { land, biome, layout } = prepareMission(MISSIONS[3]);
  const air = new AirMass(land, { ...biome, air: { ...biome.air, thermals: 0, sinkZones: 0, storms: 0, wind: [0, 0] } }, layout.corridor);
  air.sample = (x, y, z, o = {}) => Object.assign(o, { w: 0, kind: 'still', turb: 0 });
  const p = new Sailplane({ ...layout.start, y: 3000 });
  const y0 = p.y;
  for (let t = 0; t < 60; t += 1 / 120) p.step(1 / 120, hold(p, 0, 27), air, land, course(land, layout));
  const ld = p.distance / (y0 - p.y);
  check(ld > 18 && ld < 40, `still-air glide ratio ${ld.toFixed(1)} at ${(p.speed * 3.6).toFixed(0)} km/h`);
}

{ // circling in the Sunset Spiral thermal must gain height
  const { land, biome, layout } = prepareMission(MISSIONS[3]);
  const air = new AirMass(land, biome, layout.corridor, layout.air);
  const t = air.missionThermals[0];
  const core = air.thermalCore(t, 1300);
  const p = new Sailplane({ x: core.x + 120, z: core.z, y: 1300, heading: Math.PI, speed: 27 });
  for (let s = 0; s < 90; s += 1 / 120) { air.update(1 / 120); p.step(1 / 120, hold(p, 0.55, 26), air, land, course(land, layout)); }
  check(p.y > 1400 && !p.crashed, `thermal climb: 1300 m -> ${p.y.toFixed(0)} m in 90 s`);
}

{ // straight-in approach onto the strip, flare and stop
  const { land, layout } = prepareMission(MISSIONS[2]);
  const rw = layout.runway;
  const air = { wind: { x: 0, z: 0 }, sample: (x, y, z, o = {}) => Object.assign(o, { w: 0, kind: 'still', turb: 0 }) };
  const p = new Sailplane({ x: rw.x, z: rw.z + rw.length / 2 + 400, y: rw.elev + 35, heading: 0, speed: 27 });
  p.brake = 0.4;
  const c = course(land, layout);
  for (let s = 0; s < 120 && !p.stopped && !p.crashed; s += 1 / 120) {
    const agl = p.y - land.heightAt(p.x, p.z);
    // flare: below 6 m, pitch to hold a gentle 0.5 m/s sink until the wheel touches
    const ctl = agl > 6 ? hold(p, 0, 26) : { roll: 0, pitch: Math.max(-1, Math.min(1, (-0.5 - p.vy) * 0.6)), brake: 0, wheelBrake: p.onGround };
    p.step(1 / 120, ctl, air, land, c);
  }
  check(!!p.landed && p.stopped && !p.crashed, `landing: ${p.crashed ? p.crashed.reason : `touchdown ${p.landed?.vs.toFixed(2)} m/s, on runway ${p.landed?.onRunway}, stopped ${p.stopped}`}`);
}

{ // a dive into the ground ends in a crash with a reason
  const { land, layout } = prepareMission(MISSIONS[0]);
  const air = new AirMass(land, prepareMission(MISSIONS[0]).biome, layout.corridor, layout.air);
  const p = new Sailplane(layout.start);
  for (let s = 0; s < 120 && !p.crashed; s += 1 / 120) p.step(1 / 120, { roll: 0, pitch: -1, brake: 0 }, air, land, course(land, layout));
  check(!!p.crashed, `dive: ${p.crashed?.reason ?? 'no crash'}`);
}
process.exitCode = fails ? 1 : 0;
