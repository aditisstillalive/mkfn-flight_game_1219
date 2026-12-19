// Screenshot scenes: ?shot=<name> stages a real moment of a real mission (the game's own code, flown
// by the autopilot for a few seconds) so the maker's screenshots are reproducible.
import { autopilot } from './missionRun.js';

export const SHOTS = {
  /** Sunset Spiral: banked in the evening thermal, the gold ring ahead, the valley strip below. */
  cover: {
    mission: 3, settle: 1,
    stage(run) {
      // rolling into the thermal along the ring's line, ring dead ahead, sun low on the left
      const r = run.course.rings[0], h = r.heading;
      Object.assign(run.plane, { x: r.x - Math.sin(h) * 230 + Math.cos(h) * 70, z: r.z + Math.cos(h) * 230 + Math.sin(h) * 70, y: r.y - 20, heading: h - 0.06, bank: 0.34, speed: 27, gamma: 0.0 });
      run.plane.ballast = 64;
      run.plane.distance = 3880;
      run.plane.flightTime = 254;
      run.hours = 17.62;
    },
    fly: (run) => autopilot(run.plane, 0.34, 27),
  },
  /** Cliff Line: low along the sea cliffs in ridge lift, the ring line stretching ahead. */
  ridge: {
    mission: 1, settle: 4,
    stage(run) {
      const a = run.course.rings[1], b = run.course.rings[2];
      const h = Math.atan2(b.x - a.x, -(b.z - a.z));
      Object.assign(run.plane, { x: a.x - Math.sin(h) * 520 - 10, z: a.z + Math.cos(h) * 520, y: a.y + 4, heading: h, bank: -0.12, speed: 33 });
      run.course.nextRing = 1;
      run.course.rings[0].passed = true;
      run.ringsPassed = 1;
      run.plane.distance = 2140;
    },
    fly: (run) => autopilot(run.plane, -0.1, 33),
  },
  /** Storm Front: night over Lantern City, a storm cell striking beside the glider, the lit runway beyond. */
  storm: {
    mission: 4, settle: 4,
    stage(run) {
      const r = run.course.rings[1];
      Object.assign(run.plane, { x: r.x - 60, z: r.z + 820, y: r.y + 60, heading: 0.04, bank: 0.18, speed: 36 });
      const s = run.air.storms[0];
      s.x = run.plane.x - 520; s.z = run.plane.z - 760; s.vx = 0; s.vz = 0;   // ahead-left, its edge on the glider
      run.course.nextRing = 1; run.course.rings[0].passed = true; run.ringsPassed = 1;
      run.plane.health = 74;
      run.plane.distance = 3020;
      run.plane.flightTime = 141;
    },
    fly: (run) => autopilot(run.plane, 0.18, 36),
    finally(run) { run.visuals.strike(run.air.storms[0]); },
  },
  /** Mesa Crossing: short final over the threshold with airbrakes out, mesas glowing behind. */
  landing: {
    mission: 2, settle: 3.2,
    stage(run) {
      const rw = run.layout.runway, t = run.course.threshold;
      Object.assign(run.plane, { x: t.x + 2, z: t.z + 150, y: rw.elev + 14, heading: rw.heading, bank: 0, speed: 26, gamma: -0.07, brake: 0.55 });
      run.course.nextRing = 2; run.course.rings.forEach((r) => { r.passed = true; }); run.ringsPassed = 2;
      run.goals.forEach((g) => { if (g.type !== 'land') g.done = true; });
      run.plane.distance = 11240;
      run.plane.flightTime = 512;
    },
    fly: (run) => ({ ...autopilot(run.plane, 0, 25), pitch: run.plane.y - run.land.heightAt(run.plane.x, run.plane.z) < 6 ? 0.25 : -0.05 }),
  },
};
