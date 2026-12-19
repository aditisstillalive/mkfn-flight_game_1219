// Screenshot scenes: ?shot=<name> stages a real moment of a real mission (the game's own code, flown
// by the autopilot for a few seconds) so the maker's screenshots are reproducible.
import { autopilot } from './missionRun.js';

/** A best-run ghost on the glider's line, offset ahead/right/up so the rival is in frame. */
function stageGhost(run, { ahead, right, up, score, settle, bank = run.plane.bank * 0.6 }) {
  const p = run.plane, h = p.heading, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
  const t0 = p.flightTime, samples = [];
  for (let t = 0; t <= t0 + settle + 10; t += 0.2) {
    const d = ahead + (t - t0) * p.speed;
    samples.push([p.x + fx * d + rx * right, p.y + up, p.z + fz * d + rz * right, h, 0.02, bank]);
  }
  run.best = { score, summary: 'staged', samples };
}

export const SHOTS = {
  /** Sunset Spiral: banked toward the low sun in the evening thermal, the gold ring up ahead. */
  cover: {
    mission: 3, settle: 1,
    // close over the right wing so the sunlit upper surface and the ring both read
    framing: { back: 14, up: 4.4, side: 2.5, lookAhead: 34, rollFollow: 0.3 },
    stage(run) {
      // on the ring's line, a little left and below it, rolling left toward the sun into the thermal
      const r = run.course.rings[0], h = r.heading;
      Object.assign(run.plane, { x: r.x - Math.sin(h) * 250 - Math.cos(h) * 4, z: r.z + Math.cos(h) * 250 - Math.sin(h) * 4, y: r.y - 14, heading: h + 0.05, bank: -0.4, speed: 27, gamma: 0.0 });
      // the evening thermal is centred just inside the left turn, so the glider is in its lift
      const t = run.air.thermals[r.inThermal?.thermal ?? 0];
      const cx = run.plane.x - Math.cos(h) * 90 + Math.sin(h) * 40, cz = run.plane.z - Math.sin(h) * 90 - Math.cos(h) * 40;
      Object.assign(t, { x: cx, z: cz, sx: cx, sz: cz, age: 120 });
      run.plane.ballast = 64;
      run.plane.distance = 3880;
      run.plane.flightTime = 254;
      run.hours = 17.62;
    },
    fly: (run) => autopilot(run.plane, -0.4, 27),
    finally: (run) => stageGhost(run, { ahead: 30, right: 12, up: -5, bank: -0.4, score: 4120, settle: 0 }),
  },
  /** Cliff Line: low along the sea cliffs in ridge lift, racing the best-run ghost down the ring line. */
  ridge: {
    mission: 1, settle: 4,
    framing: { back: 17, up: 4.6, side: -2, lookAhead: 40 },
    stage(run) {
      const a = run.course.rings[1], b = run.course.rings[2];
      const h = Math.atan2(b.x - a.x, -(b.z - a.z));
      Object.assign(run.plane, { x: a.x - Math.sin(h) * 520 - 10, z: a.z + Math.cos(h) * 520, y: a.y + 4, heading: h, bank: -0.12, speed: 33 });
      run.course.nextRing = 1;
      run.course.rings[0].passed = true;
      run.ringsPassed = 1;
      run.plane.distance = 2140;
      run.plane.flightTime = 166;   // 2.1 km of ridge run at about 13 m/s made good
    },
    fly: (run) => autopilot(run.plane, -0.1, 33),
    // after the settle, so the rival sits ahead-left over the sea
    finally: (run) => stageGhost(run, { ahead: 36, right: -13, up: -8, bank: 0.3, score: 2860, settle: 0 }),
  },
  /** Storm Front: night over Lantern City, a storm cell striking beside the glider, the lit runway beyond. */
  storm: {
    mission: 4, settle: 4,
    stage(run) {
      const r = run.course.rings[1];
      Object.assign(run.plane, { x: r.x - 60, z: r.z + 820, y: r.y + 60, heading: 0.04, bank: 0.18, speed: 36 });
      const s = run.air.storms[0];
      s.x = run.plane.x - 200; s.z = run.plane.z - 880; s.vx = 0; s.vz = 0;   // ahead-left, its edge on the glider
      run.course.nextRing = 1; run.course.rings[0].passed = true; run.ringsPassed = 1;
      run.plane.health = 74;
      run.plane.distance = 3020;
      run.plane.flightTime = 141;
    },
    fly: (run) => autopilot(run.plane, 0.18, 36),
    framing: { back: 16, up: 4.4, side: 1.5, lookAhead: 36 },
    // the bolt comes down near the cell's core, which sits ahead-left in view
    finally(run) { run.visuals.strike(run.air.storms[0], 0.3, -90); run.visuals.flash = 0.3; },
  },
  /** Mesa Crossing: short final over the threshold with airbrakes out, mesas glowing behind. */
  landing: {
    mission: 2, settle: 3.2,
    framing: { back: 16, up: 4.2, side: -1.5, lookAhead: 40 },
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
