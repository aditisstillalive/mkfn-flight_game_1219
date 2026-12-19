// The flight HUD on a 2D canvas over the 3D view: speed/altitude/heading tapes, the instrument panel,
// the mission card, energy and final-glide block, the moving map, target markers and warnings.
import * as THREE from '../vendor/three.min.js';
import { drawAirspeed, drawAltimeter, drawVario, drawCompass, drawGMeter } from './instruments.js';
import { speedToFly } from './flight.js';
import { SAILPLANE, KMH } from './config.js';

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const AIR_STYLE = {
  thermal: ['THERMAL', '#ffb347'], ridge: ['RIDGE LIFT', '#7dff9a'], sink: ['SINK', '#6ab8ff'], storm: ['STORM CELL', '#d58bff'], still: ['STILL AIR', '#d0d6de'],
};

export function text(g, s, x, y, size, color = '#fff', align = 'left', weight = '600') {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(s, x + 1.2, y + 1.5);
  g.fillStyle = color; g.fillText(s, x, y);
}

export function card(g, x, y, w, h, alpha = 0.5) {
  g.fillStyle = `rgba(10,14,22,${alpha})`;
  g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1;
  g.beginPath(); g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 10); g.stroke();
}

/** The boxed live value on a tape: right-aligned in the speed/altitude boxes, centred for heading. */
function readout(g, x, y, w, h, s, size) {
  g.fillStyle = '#0b0f16'; g.strokeStyle = '#ffd25a'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(x, y, w, h, 6); g.fill(); g.stroke();
  if (size < 20) text(g, s, x + w / 2, y + h / 2, size, '#ffffff', 'center', '700');
  else text(g, s, x + w - 12, y + h / 2 + 1, size, '#ffffff', 'right', '700');
}

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const clockStr = (h) => `${String(Math.floor(h % 24)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

export class FlightHud {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.v = new THREE.Vector3();
  }

  resize(w, h, dpr) {
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.w = w; this.h = h; this.dpr = dpr;
  }

  clear() {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Screen position of a world point in HUD units, and whether it lies behind the camera. */
  project(camera, x, y, z) {
    const behind = this.v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).z > 0;
    const p = this.v.set(x, y, z).project(camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h, behind };
  }

  /**
   * The HUD is laid out on a logical canvas and drawn at scale k (about 0.72 on a 1280×800 view), so the
   * cards, tapes and panel together keep to roughly a quarter of the frame and the glider stays the hero.
   */
  draw(run, camera, { night }) {
    const realW = this.w, realH = this.h;
    const k = Math.max(0.55, Math.min(1, realH / 1110));
    this.g.setTransform(this.dpr * k, 0, 0, this.dpr * k, 0, 0);
    this.w = realW / k; this.h = realH / k;
    try { this.drawAll(run, camera, night > 0.35); } finally {
      this.w = realW; this.h = realH;
      this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.g.globalAlpha = 1;
    }
  }

  drawAll(run, camera, lit) {
    const W = this.w, H = this.h, p = run.plane;
    const kmh = p.speed * KMH;
    this.drawTargetMarker(run, camera);
    this.drawSpeedTape(W * 0.5 - 420, H * 0.5 - 120, kmh, p);
    this.drawAltTape(W * 0.5 + 360, H * 0.5 - 120, p, run);
    this.drawHeadingTape(W * 0.5, 18, p.heading);
    this.drawAirPill(W * 0.5, 76, p);
    this.drawWarnings(run);
    this.drawMessages(run);
    this.drawMissionCard(run, 16, 16);
    this.drawScoreCard(run, W - 276, 16);
    this.drawEnergy(run, 16, H - 186);
    this.drawPanel(run, lit);
    this.drawMap(run, W - 104, H - 104, 88);
  }

  /** Tape numerals fade out toward the window's ends instead of being cut in half by its edge. */
  tapeAlpha(yy, y, h) { return Math.max(0, Math.min(1, (Math.min(yy - y, y + h - yy) - 8) / 14)); }

  drawSpeedTape(x, y, kmh, p) {
    const g = this.g, h = 240, w = 62;
    card(g, x, y, w, h, 0.3);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let v = Math.floor((kmh - 50) / 10) * 10; v <= kmh + 50; v += 10) {
      const yy = y + h / 2 - (v - kmh) * 2.5;
      g.fillStyle = v >= SAILPLANE.vne * KMH ? '#ff5a4a' : '#e8eef4';
      g.fillRect(x + w - 14, yy, 14, v % 50 === 0 ? 2 : 1);
      if (v % 20 === 0 && v >= 0) {
        g.globalAlpha = this.tapeAlpha(yy, y, h);
        text(g, String(v), x + w - 20, yy, 13, '#e8eef4', 'right', '500');
        g.globalAlpha = 1;
      }
    }
    const stall = p.stallSpeed * KMH;
    g.fillStyle = 'rgba(255,90,74,0.55)';
    g.fillRect(x + w - 6, y + h / 2 - (stall - kmh) * 2.5, 6, h);
    g.restore();
    readout(g, x - 8, y + h / 2 - 20, w + 8, 40, String(Math.round(kmh)), 26);
    text(g, 'SPD km/h', x + w / 2, y - 12, 13, '#ffd25a', 'center', '700');
  }

  drawAltTape(x, y, p, run) {
    const g = this.g, h = 240, w = 76;
    card(g, x, y, w, h, 0.3);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let a = Math.floor((p.y - 125) / 25) * 25; a <= p.y + 125; a += 25) {
      const yy = y + h / 2 - (a - p.y) * 1.0;
      g.fillStyle = '#e8eef4';
      g.fillRect(x, yy, a % 100 === 0 ? 16 : 9, a % 100 === 0 ? 2 : 1);
      if (a % 100 === 0) {
        g.globalAlpha = this.tapeAlpha(yy, y, h);
        text(g, String(a), x + 20, yy, 13, '#e8eef4', 'left', '500');
        g.globalAlpha = 1;
      }
    }
    const groundY = y + h / 2 + (p.y - run.land.heightAt(p.x, p.z));
    if (groundY < y + h) { g.fillStyle = 'rgba(140,90,40,0.7)'; g.fillRect(x, groundY, w, h); }
    g.restore();
    // vario trend bar
    const vb = Math.max(-80, Math.min(80, p.vario * 16));
    g.fillStyle = p.vario >= 0 ? '#5dff8a' : '#ff6a5a';
    g.fillRect(x - 7, y + h / 2 - Math.max(vb, 0), 5, Math.abs(vb));
    readout(g, x, y + h / 2 - 20, w + 12, 40, String(Math.round(p.y)), 26);
    text(g, 'ALT m', x + w / 2, y - 12, 13, '#ffd25a', 'center', '700');
    const agl = p.y - run.land.heightAt(p.x, p.z);
    text(g, `AGL ${Math.round(agl)}`, x + w / 2, y + h + 14, 13, agl < 80 ? '#ff8a6a' : '#cfd8e2', 'center', '600');
  }

  drawHeadingTape(cx, y, heading) {
    const g = this.g, w = 360, h = 34, deg = ((heading * 180) / Math.PI + 360) % 360;
    card(g, cx - w / 2, y, w, h, 0.35);
    g.save(); g.beginPath(); g.rect(cx - w / 2, y, w, h); g.clip();
    for (let d = Math.floor((deg - 60) / 5) * 5; d <= deg + 60; d += 5) {
      const xx = cx + (d - deg) * 3;
      const n = ((d % 360) + 360) % 360;
      g.fillStyle = '#e8eef4';
      g.fillRect(xx, y + h - (n % 10 === 0 ? 12 : 7), 1.5, 12);
      if (n % 30 === 0) {
        g.globalAlpha = this.tapeAlpha(xx, cx - w / 2, w);
        text(g, ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' })[n] ?? String(n / 10), xx, y + 12, 13, n % 90 === 0 ? '#ffd25a' : '#e8eef4', 'center', '700');
        g.globalAlpha = 1;
      }
    }
    g.restore();
    readout(g, cx - 34, y + h - 2, 68, 28, `${String(Math.round(deg) % 360).padStart(3, '0')}°`, 18);
    text(g, 'HDG', cx - 60, y + h + 12, 13, '#ffd25a', 'center', '700');
  }

  drawAirPill(cx, y, p) {
    const g = this.g, [name, col] = AIR_STYLE[p.airKind] ?? AIR_STYLE.still;
    const s = `${name}  ${p.netto >= 0 ? '+' : ''}${p.netto.toFixed(1)} m/s`;
    g.font = `700 14px ${FONT}`;
    const w = g.measureText(s).width + 28;
    g.fillStyle = 'rgba(10,14,22,0.6)'; g.beginPath(); g.roundRect(cx - w / 2, y, w, 26, 13); g.fill();
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.roundRect(cx - w / 2, y, w, 26, 13); g.stroke();
    text(g, s, cx, y + 13, 14, col, 'center', '700');
  }

  drawWarnings(run) {
    const p = run.plane, g = this.g, W = this.w, list = [];
    const agl = p.y - run.land.heightAt(p.x, p.z);
    if (p.stalled) list.push(['STALL', '#ff4a3a']);
    if (p.speed > SAILPLANE.vne * 0.95) list.push(['OVERSPEED', '#ff4a3a']);
    if (p.airKind === 'storm') list.push([`TURBULENCE — FRAME ${Math.round(p.health)}%`, '#e08bff']);
    // ground proximity: not while lined up on final for the strip, where descending low is the point
    const onFinal = run.course.onFinal(p.x, p.z, p.heading);
    if (!p.onGround && agl < 60 && p.vy < -1.5 && !onFinal && !run.course.onRunway(p.x, p.z) && run.arrivalHeight() < 0) list.push(['TERRAIN — PULL UP', '#ffb03a']);
    if (p.brake > 0.05 && !p.onGround) list.push([`AIRBRAKES ${Math.round(p.brake * 100)}%`, '#9fd8ff']);
    list.forEach(([s, c], i) => {
      const flash = s === 'STALL' || s.startsWith('TERRAIN') ? (Math.sin(performance.now() / 120) > 0 ? 1 : 0.35) : 1;
      this.g.globalAlpha = flash;
      text(g, s, W / 2, 136 + i * 30, 22, c, 'center', '800');
      this.g.globalAlpha = 1;
    });
  }

  drawMessages(run) {
    run.messages.forEach((m, i) => {
      this.g.globalAlpha = Math.min(1, m.life);
      text(this.g, m.text, this.w / 2, this.h * 0.34 + i * 34, 28, m.color, 'center', '800');
    });
    this.g.globalAlpha = 1;
  }

  drawMissionCard(run, x, y) {
    const g = this.g, goals = run.goals, h = 78 + goals.length * 26;
    card(g, x, y, 300, h, 0.55);
    text(g, `MISSION ${run.index + 1}/5 · ${run.def.title.toUpperCase()}`, x + 14, y + 20, 15, '#ffd25a', 'left', '800');
    text(g, `${run.biome.name} · ${clockStr(run.hours)} · wind ${Math.round(run.air.windSpeed)} m/s from ${String(run.air.windFrom).padStart(3, '0')}°`, x + 14, y + 42, 12, '#cfd8e2', 'left', '500');
    goals.forEach((gl, i) => {
      const yy = y + 70 + i * 26;
      g.strokeStyle = gl.done ? '#5dff8a' : '#e8eef4'; g.lineWidth = 2;
      g.strokeRect(x + 14, yy - 8, 16, 16);
      if (gl.done) { g.beginPath(); g.moveTo(x + 17, yy); g.lineTo(x + 21, yy + 5); g.lineTo(x + 28, yy - 6); g.stroke(); }
      text(g, gl.label, x + 40, yy, 14, gl.done ? '#9fffb5' : '#ffffff', 'left', '600');
      text(g, run.goalProgress(gl), x + 286, yy, 13, '#cfd8e2', 'right', '500');
    });
  }

  drawScoreCard(run, x, y) {
    const g = this.g, p = run.plane;
    card(g, x, y, 260, 112, 0.55);
    text(g, 'DISTANCE', x + 14, y + 18, 11, '#9fb0c0', 'left', '700');
    text(g, `${(p.distance / 1000).toFixed(2)} km`, x + 14, y + 42, 24, '#ffffff', 'left', '800');
    text(g, 'TIME', x + 246, y + 18, 11, '#9fb0c0', 'right', '700');
    text(g, fmtTime(run.elapsed), x + 246, y + 42, 20, '#ffffff', 'right', '700');
    const best = run.best;
    let ghostLine = 'GHOST  first run — no ghost yet';
    if (best && run.ghost) {
      const d = Math.hypot(run.ghost.x - p.x, run.ghost.z - p.z), dy = p.y - run.ghost.y;
      ghostLine = `GHOST  ${Math.round(d)} m away · ${dy >= 0 ? '+' : ''}${Math.round(dy)} m height`;
    } else if (best) ghostLine = `GHOST  best ${best.score} pts`;
    text(g, ghostLine, x + 14, y + 72, 12, '#8fe3ff', 'left', '600');
    text(g, `BEST ${best ? best.score : '—'}   ·   RINGS ${run.course.nextRing}/${run.course.rings.length}`, x + 14, y + 94, 12, '#cfd8e2', 'left', '600');
  }

  /** Altitude is the fuel: energy bar, arrival height at the strip, airbrakes, ballast, airframe. */
  drawEnergy(run, x, y) {
    const g = this.g, p = run.plane, w = 250, h = 170;
    card(g, x, y, w, h, 0.55);
    text(g, 'ENERGY · ALTITUDE IS FUEL', x + 14, y + 18, 12, '#ffd25a', 'left', '800');
    const arrive = run.arrivalHeight();
    const toStrip = Math.hypot(run.course.threshold.x - p.x, run.course.threshold.z - p.z);
    if (p.onGround || (toStrip < 1200 && run.course.nextRing >= run.course.rings.length)) {
      text(g, p.onGround ? `Rolling out on strip ${run.layout.runwayNumber}` : `On final for strip ${run.layout.runwayNumber}`, x + 14, y + 42, 12, '#cfd8e2', 'left', '500');
      text(g, p.onGround ? `${Math.round(p.speed * KMH)} km/h` : `${Math.round(toStrip)} m`, x + w - 14, y + 42, 18, '#5dff8a', 'right', '800');
    } else {
      const col = arrive > 50 ? '#5dff8a' : arrive > 0 ? '#ffc23a' : '#ff5a4a';
      text(g, `Arrival over strip ${run.layout.runwayNumber}`, x + 14, y + 42, 12, '#cfd8e2', 'left', '500');
      text(g, `${arrive >= 0 ? '+' : ''}${Math.round(arrive)} m`, x + w - 14, y + 42, 18, col, 'right', '800');
    }
    const bars = [
      ['HEIGHT', Math.min(1, (p.y - run.layout.runway.elev) / 1500), '#ffb347', `${Math.round(p.y - run.layout.runway.elev)} m`],
      ['AIRBRAKES', p.brake, '#9fd8ff', `${Math.round(p.brake * 100)}%`],
      ['BALLAST', p.ballast / SAILPLANE.ballastMax, '#6ab8ff', `${Math.round(p.ballast)} L`],
      ['AIRFRAME', Math.max(0, p.health) / 100, p.health > 70 ? '#5dff8a' : p.health > 35 ? '#ffc23a' : '#ff5a4a', `${Math.max(0, Math.round(p.health))}%`],
    ];
    bars.forEach(([name, f, c, val], i) => {
      const yy = y + 66 + i * 25;
      text(g, name, x + 14, yy, 11, '#9fb0c0', 'left', '700');
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 92, yy - 5, 100, 10);
      g.fillStyle = c; g.fillRect(x + 92, yy - 5, 100 * Math.max(0, Math.min(1, f)), 10);
      text(g, val, x + w - 14, yy, 12, '#ffffff', 'right', '700');
    });
  }

  drawPanel(run, lit) {
    const g = this.g, p = run.plane, W = this.w, H = this.h;
    const pw = 660, ph = 146, px = W / 2 - pw / 2, py = H - ph - 6;
    const grad = g.createLinearGradient(0, py, 0, py + ph);
    grad.addColorStop(0, '#2b2f36'); grad.addColorStop(1, '#16181d');
    g.fillStyle = grad;
    g.beginPath(); g.roundRect(px, py, pw, ph, [22, 22, 12, 12]); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(px + 1, py + 1, pw - 2, ph - 2, [22, 22, 12, 12]); g.stroke();
    if (lit) { g.fillStyle = 'rgba(255,160,70,0.06)'; g.fillRect(px, py, pw, ph); }
    const r = 54, cy = py + ph / 2 + 2, step = pw / 5;
    const t = run.nextTarget();
    const bearing = Math.atan2(t.x - p.x, -(t.z - p.z));
    const stf = speedToFly(Math.max(0.5, p.varioAvg), 0, p.weightFactor) * KMH;
    drawAirspeed(g, px + step * 0.5, cy, r, p.speed * KMH, stf, lit);
    drawAltimeter(g, px + step * 1.5, cy, r, p.y, lit);
    drawVario(g, px + step * 2.5, cy, r, p.vario, p.varioAvg, lit);
    drawCompass(g, px + step * 3.5, cy, r, p.heading, (run.air.windFrom * Math.PI) / 180, bearing, lit);
    drawGMeter(g, px + step * 4.5, cy, r, p.loadFactor, SAILPLANE.maneuverG, p.health, lit);
  }

  drawTargetMarker(run, camera) {
    const g = this.g, t = run.nextTarget(), p = run.plane;
    const s = this.project(camera, t.x, t.y, t.z);
    const dist = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
    const label = `${t.label} · ${dist > 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}`;
    const onScreen = !s.behind && s.x > 40 && s.x < this.w - 40 && s.y > 40 && s.y < this.h - 40;
    // never frame the target across the glider itself (the strip on short final sits right under it):
    // there the brackets give way to a small tag below the aircraft
    const gp = this.project(camera, p.x, p.y, p.z);
    const overGlider = onScreen && Math.abs(s.x - gp.x) < 300 && Math.abs(s.y - gp.y) < 130;
    if (overGlider) {
      const col = t.kind === 'ring' ? '#ffd25a' : '#ffffff';
      const ty = gp.y + 150;
      g.fillStyle = col;
      g.beginPath(); g.moveTo(s.x, ty + 14); g.lineTo(s.x - 8, ty + 2); g.lineTo(s.x + 8, ty + 2); g.fill();
      text(g, label, s.x, ty - 12, 14, col, 'center', '800');
    } else if (onScreen) {
      const r = Math.max(14, Math.min(60, 2400 / Math.max(dist, 1) * 10));
      g.strokeStyle = t.kind === 'ring' ? '#ffd25a' : '#ffffff'; g.lineWidth = 2.5;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.beginPath(); g.moveTo(s.x + sx * r, s.y + sy * r * 0.6); g.lineTo(s.x + sx * r, s.y + sy * r); g.lineTo(s.x + sx * r * 0.6, s.y + sy * r); g.stroke();
      }
      text(g, label, s.x, s.y - r - 14, 14, t.kind === 'ring' ? '#ffd25a' : '#ffffff', 'center', '800');
    } else {
      let dx = s.x - this.w / 2, dy = s.y - this.h / 2;
      if (s.behind) { dx = -dx; dy = -dy; }
      const a = Math.atan2(dy, dx), R = Math.min(this.w, this.h) * 0.36;
      const ax = this.w / 2 + Math.cos(a) * R, ay = this.h / 2 + Math.sin(a) * R;
      g.save(); g.translate(ax, ay); g.rotate(a);
      g.fillStyle = '#ffd25a'; g.beginPath(); g.moveTo(18, 0); g.lineTo(-8, -11); g.lineTo(-8, 11); g.fill();
      g.restore();
      text(g, label, ax, ay + 24, 13, '#ffd25a', 'center', '800');
    }
  }

  /** Heading-up moving map: thermals, sink, storms, rings, the strip, the trail and the ghost. */
  drawMap(run, cx, cy, R) {
    const g = this.g, p = run.plane, scale = R / 3500;
    g.save();
    g.fillStyle = 'rgba(8,12,20,0.72)'; g.beginPath(); g.arc(cx, cy, R + 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
    const toMap = (x, z) => {
      const dx = (x - p.x) * scale, dz = (z - p.z) * scale, c = Math.cos(-p.heading), s = Math.sin(-p.heading);
      return [cx + dx * c - dz * s, cy + dx * s + dz * c];
    };
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    for (const rr of [R / 3, (2 * R) / 3]) { g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke(); }
    for (const s of run.air.sinks) { const [x, y] = toMap(s.x, s.z); g.fillStyle = 'rgba(80,150,255,0.25)'; g.beginPath(); g.arc(x, y, s.radius * scale, 0, Math.PI * 2); g.fill(); }
    for (const s of run.air.storms) { const [x, y] = toMap(s.x, s.z); g.fillStyle = 'rgba(200,110,255,0.4)'; g.beginPath(); g.arc(x, y, s.radius * scale * 1.3, 0, Math.PI * 2); g.fill(); }
    for (const t of run.air.thermals) { const [x, y] = toMap(t.x, t.z); g.strokeStyle = '#ffb347'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, Math.max(3, t.radius * scale * 1.4), 0, Math.PI * 2); g.stroke(); }
    const rw = run.layout.runway;
    const [a1, b1] = toMap(rw.x + Math.sin(rw.heading) * rw.length / 2, rw.z - Math.cos(rw.heading) * rw.length / 2);
    const [a2, b2] = toMap(rw.x - Math.sin(rw.heading) * rw.length / 2, rw.z + Math.cos(rw.heading) * rw.length / 2);
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke();
    run.course.rings.forEach((r, i) => {
      const [x, y] = toMap(r.x, r.z);
      g.fillStyle = r.passed ? '#5dff8a' : i === run.course.nextRing ? '#ffd25a' : 'rgba(255,210,90,0.5)';
      g.beginPath(); g.arc(x, y, i === run.course.nextRing ? 5 : 3.5, 0, Math.PI * 2); g.fill();
    });
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.2; g.beginPath();
    run.trail.forEach(([x, z], i) => { const [mx, my] = toMap(x, z); if (i) g.lineTo(mx, my); else g.moveTo(mx, my); });
    g.stroke();
    if (run.ghost) { const [x, y] = toMap(run.ghost.x, run.ghost.z); g.fillStyle = '#8fe3ff'; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
    g.restore();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(cx, cy - 8); g.lineTo(cx - 6, cy + 6); g.lineTo(cx, cy + 3); g.lineTo(cx + 6, cy + 6); g.fill();
    const [nx, ny] = [cx + Math.sin(-p.heading) * (R - 10), cy - Math.cos(-p.heading) * (R - 10)];
    text(g, 'N', nx, ny, 13, '#ff6a4a', 'center', '800');
    text(g, '3.5 km', cx, cy + R + 2, 10, '#9fb0c0', 'center', '600');
  }
}
