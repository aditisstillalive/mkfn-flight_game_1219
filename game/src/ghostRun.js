// Best-run ghost: records the flight path five times a second, keeps the best-scoring run of each
// mission in localStorage, and replays it as a translucent sailplane beside the pilot.
const KEY = (id) => `thermal.ghost.v1.${id}`;
const STEP = 0.2;

export class GhostRecorder {
  constructor() { this.samples = []; this.t = 0; this.next = 0; }
  record(dt, p) {
    this.t += dt;
    if (this.t < this.next) return;
    this.next = this.t + STEP;
    this.samples.push([p.x, p.y, p.z, p.heading, p.pitch, p.bank].map((v) => Math.round(v * 100) / 100));
  }
}

export function loadBest(id) {
  try { return JSON.parse(localStorage.getItem(KEY(id)) || 'null'); } catch { return null; }
}

/** Keep the run if it beats the stored best; returns true when it is a new best. */
export function saveIfBest(id, score, recorder, summary) {
  const best = loadBest(id);
  if (best && best.score >= score) return false;
  try { localStorage.setItem(KEY(id), JSON.stringify({ score, summary, samples: recorder.samples })); } catch { /* storage full or blocked */ }
  return true;
}

/** Interpolated ghost pose at time t (seconds since launch), or null past its end. */
export function ghostPose(best, t) {
  if (!best?.samples?.length) return null;
  const f = t / STEP, i = Math.floor(f);
  if (i >= best.samples.length - 1) return null;
  const a = best.samples[i], b = best.samples[i + 1], k = f - i;
  let dh = b[3] - a[3];
  dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, heading: a[3] + dh * k, pitch: a[4] + (b[4] - a[4]) * k, bank: a[5] + (b[5] - a[5]) * k, brake: 0 };
}
