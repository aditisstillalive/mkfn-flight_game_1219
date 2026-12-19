// The panel's round instruments, drawn as real gauges: machined bezel, lit face, painted arcs, needles
// with shadows and a glass glare. Airspeed (with speed-to-fly bug), altimeter, variometer, compass, g-meter.

const TAU = Math.PI * 2;

function bezel(g, cx, cy, r, lit) {
  const ring = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ring.addColorStop(0, '#8b8f96'); ring.addColorStop(0.5, '#2a2d33'); ring.addColorStop(1, '#5d6168');
  g.fillStyle = ring;
  g.beginPath(); g.arc(cx, cy, r + 6, 0, TAU); g.fill();
  const face = g.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  face.addColorStop(0, lit ? '#2a2118' : '#1d2026'); face.addColorStop(1, lit ? '#0f0b08' : '#0a0b0e');
  g.fillStyle = face;
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  for (const a of [0.8, 2.4, 3.9, 5.5]) {   // mounting screws
    g.fillStyle = '#3a3d44';
    g.beginPath(); g.arc(cx + Math.cos(a) * (r + 10), cy + Math.sin(a) * (r + 10), 2.6, 0, TAU); g.fill();
  }
}

function glass(g, cx, cy, r) {
  const gl = g.createLinearGradient(cx - r, cy - r, cx + r * 0.2, cy + r * 0.2);
  gl.addColorStop(0, 'rgba(255,255,255,0.16)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.03)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gl;
  g.beginPath(); g.arc(cx, cy, r, Math.PI * 0.9, Math.PI * 1.9); g.closePath(); g.fill();
}

function ink(lit) { return lit ? '#ffcf8a' : '#f2f2ec'; }

function arc(g, cx, cy, r, a0, a1, color, width) {
  g.strokeStyle = color; g.lineWidth = width;
  g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
}

function needle(g, cx, cy, angle, len, color = '#f4f4f0', width = 3.2, tail = 0.18) {
  g.save();
  g.translate(cx, cy); g.rotate(angle);
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 4; g.shadowOffsetY = 2;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-len * tail, -width * 0.8); g.lineTo(len, -0.8); g.lineTo(len, 0.8); g.lineTo(-len * tail, width * 0.8);
  g.closePath(); g.fill();
  g.restore();
}

function cap(g, cx, cy) {
  g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(cx, cy, 5.5, 0, TAU); g.fill();
  g.fillStyle = '#6a6d73'; g.beginPath(); g.arc(cx - 1, cy - 1, 2.4, 0, TAU); g.fill();
}

function ticks(g, cx, cy, r, a0, a1, n, major, lit) {
  g.strokeStyle = ink(lit);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, big = i % major === 0;
    g.lineWidth = big ? 2 : 1;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r * (big ? 0.8 : 0.87), cy + Math.sin(a) * r * (big ? 0.8 : 0.87));
    g.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
    g.stroke();
  }
}

function label(g, cx, cy, text, size, color, weight = '600') {
  g.fillStyle = color; g.font = `${weight} ${size}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, cx, cy);
}

/** A readout in a black window: the text shrinks until it fits inside the window with a margin. */
function windowLabel(g, cx, cy, w, h, text, color) {
  g.shadowBlur = 0;
  g.fillStyle = '#050506';
  g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.stroke();
  let size = h * 0.78;
  g.font = `700 ${size}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
  const tw = g.measureText(text).width;
  if (tw > w - 4) size *= (w - 4) / tw;
  label(g, cx, cy + 0.5, text, size, color, '700');
}

function lighting(g, lit) {
  if (lit) { g.shadowColor = 'rgba(255,170,80,0.85)'; g.shadowBlur = 6; } else { g.shadowBlur = 0; }
}

/** Airspeed indicator, km/h, with the white/green/yellow arcs, red line and speed-to-fly bug. */
export function drawAirspeed(g, cx, cy, r, kmh, stfKmh, lit) {
  bezel(g, cx, cy, r, lit);
  const A0 = Math.PI * 0.75, SWEEP = Math.PI * 1.5, MAX = 260;
  const ang = (v) => A0 + (Math.min(v, MAX) / MAX) * SWEEP;
  arc(g, cx, cy, r * 0.9, ang(70), ang(100), '#e8e8e8', 4);
  arc(g, cx, cy, r * 0.9, ang(85), ang(180), '#3fc45a', 5);
  arc(g, cx, cy, r * 0.9, ang(180), ang(250), '#f0c030', 5);
  arc(g, cx, cy, r * 0.9, ang(249), ang(252), '#ff3a2a', 7);
  lighting(g, lit);
  ticks(g, cx, cy, r, A0, A0 + SWEEP, 26, 2, lit);
  for (let v = 0; v <= 250; v += 50) { const a = ang(v); label(g, cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, String(v), r * 0.17, ink(lit)); }
  label(g, cx, cy + r * 0.32, 'km/h', r * 0.13, ink(lit), '500');
  label(g, cx, cy - r * 0.32, 'AIRSPEED', r * 0.12, ink(lit), '600');
  g.shadowBlur = 0;
  const sa = ang(stfKmh);   // speed-to-fly bug on the rim
  g.fillStyle = '#ff9a2a';
  g.beginPath(); g.moveTo(cx + Math.cos(sa) * r * 1.0, cy + Math.sin(sa) * r * 1.0);
  g.lineTo(cx + Math.cos(sa - 0.08) * r * 1.13, cy + Math.sin(sa - 0.08) * r * 1.13); g.lineTo(cx + Math.cos(sa + 0.08) * r * 1.13, cy + Math.sin(sa + 0.08) * r * 1.13); g.fill();
  needle(g, cx, cy, ang(kmh), r * 0.86);
  cap(g, cx, cy);
  glass(g, cx, cy, r);
}

/** Two-needle altimeter in metres with a drum readout. */
export function drawAltimeter(g, cx, cy, r, m, lit) {
  bezel(g, cx, cy, r, lit);
  lighting(g, lit);
  ticks(g, cx, cy, r, -Math.PI / 2, Math.PI * 1.5, 50, 5, lit);
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU; label(g, cx + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64, String(i), r * 0.2, ink(lit), '700'); }
  // the drum sits between the 4 and the 6, clear of the dial numerals
  windowLabel(g, cx, cy + r * 0.27, r * 0.62, r * 0.22, `${Math.round(m)} m`, lit ? '#ffd9a0' : '#ffffff');
  label(g, cx, cy - r * 0.3, 'ALT', r * 0.13, ink(lit));
  needle(g, cx, cy, -Math.PI / 2 + ((m % 10000) / 10000) * TAU, r * 0.5, '#d8d8d0', 5, 0.1);
  needle(g, cx, cy, -Math.PI / 2 + ((m % 1000) / 1000) * TAU, r * 0.86);
  cap(g, cx, cy);
  glass(g, cx, cy, r);
}

/** Variometer: -5..+5 m/s, zero at nine o'clock, with the 20 s average as a hollow marker. */
export function drawVario(g, cx, cy, r, v, avg, lit) {
  bezel(g, cx, cy, r, lit);
  const ang = (x) => Math.PI + (Math.max(-5, Math.min(5, x)) / 5) * Math.PI * 0.85;
  arc(g, cx, cy, r * 0.9, ang(0), ang(5), '#3fc45a', 5);
  arc(g, cx, cy, r * 0.9, ang(-5), ang(0), '#d8453a', 5);
  lighting(g, lit);
  ticks(g, cx, cy, r, ang(-5), ang(5), 20, 2, lit);
  for (const x of [-4, -2, 0, 2, 4]) { const a = ang(x); label(g, cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, String(Math.abs(x)), r * 0.18, ink(lit), '700'); }
  label(g, cx + r * 0.25, cy - r * 0.34, 'UP', r * 0.12, '#7ddf8a');
  label(g, cx + r * 0.25, cy + r * 0.34, 'DOWN', r * 0.12, '#ef8a7a');
  label(g, cx + r * 0.32, cy, 'm/s', r * 0.12, ink(lit), '500');
  g.shadowBlur = 0;
  const aa = ang(avg);
  g.strokeStyle = '#ffd04a'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(cx + Math.cos(aa) * r * 0.78, cy + Math.sin(aa) * r * 0.78, 5, 0, TAU); g.stroke();
  needle(g, cx, cy, ang(v), r * 0.86, v >= 0 ? '#ffffff' : '#ffd8d0');
  cap(g, cx, cy);
  glass(g, cx, cy, r);
}

/** Compass card that turns under a fixed lubber line, with wind and course-to-target arrows. */
export function drawCompass(g, cx, cy, r, headingRad, windFromRad, targetBearingRad, lit) {
  bezel(g, cx, cy, r, lit);
  g.save();
  g.translate(cx, cy);
  g.rotate(-headingRad);
  lighting(g, lit);
  g.strokeStyle = ink(lit);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU - Math.PI / 2, big = i % 6 === 0;
    g.lineWidth = big ? 2 : 1;
    g.beginPath(); g.moveTo(Math.cos(a) * r * (big ? 0.78 : 0.86), Math.sin(a) * r * (big ? 0.78 : 0.86)); g.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); g.stroke();
  }
  const names = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  names.forEach((n, i) => {
    const a = (i / 12) * TAU;
    g.save(); g.rotate(a); label(g, 0, -r * 0.62, n, r * (n.length === 1 ? 0.22 : 0.15), n === 'N' ? '#ff6a4a' : ink(lit), '700'); g.restore();
  });
  g.shadowBlur = 0;
  // wind (blue, points downwind) and target (amber) arrows on the card
  g.save(); g.rotate(windFromRad + Math.PI); g.fillStyle = '#6ac8ff';
  g.beginPath(); g.moveTo(0, -r * 0.45); g.lineTo(-5, -r * 0.3); g.lineTo(5, -r * 0.3); g.fill(); g.fillRect(-1.5, -r * 0.3, 3, r * 0.35); g.restore();
  g.save(); g.rotate(targetBearingRad); g.strokeStyle = '#ffb83a'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, r * 0.2); g.lineTo(0, -r * 0.5); g.stroke();
  g.fillStyle = '#ffb83a'; g.beginPath(); g.moveTo(0, -r * 0.58); g.lineTo(-6, -r * 0.44); g.lineTo(6, -r * 0.44); g.fill(); g.restore();
  g.restore();
  g.fillStyle = '#ff9a2a';
  g.beginPath(); g.moveTo(cx, cy - r * 0.98); g.lineTo(cx - 6, cy - r * 1.12); g.lineTo(cx + 6, cy - r * 1.12); g.fill();
  // tiny sailplane silhouette at the centre
  g.strokeStyle = '#f4f4f0'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(cx - r * 0.32, cy); g.lineTo(cx + r * 0.32, cy); g.moveTo(cx, cy - r * 0.12); g.lineTo(cx, cy + r * 0.26); g.moveTo(cx - r * 0.1, cy + r * 0.24); g.lineTo(cx + r * 0.1, cy + r * 0.24); g.stroke();
  glass(g, cx, cy, r);
}

/** Load meter, -2..+6 g, red above the airframe limit, with airframe integrity under it. */
export function drawGMeter(g, cx, cy, r, gload, limit, health, lit) {
  bezel(g, cx, cy, r, lit);
  const A0 = Math.PI * 0.8, SWEEP = Math.PI * 1.4;
  const ang = (x) => A0 + ((Math.max(-2, Math.min(6, x)) + 2) / 8) * SWEEP;
  arc(g, cx, cy, r * 0.9, ang(-1), ang(limit), '#3fc45a', 4);
  arc(g, cx, cy, r * 0.9, ang(limit), ang(6), '#ff3a2a', 6);
  lighting(g, lit);
  ticks(g, cx, cy, r, A0, A0 + SWEEP, 16, 2, lit);
  for (let x = -2; x <= 6; x += 2) { const a = ang(x); label(g, cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, String(x), r * 0.18, ink(lit), '700'); }
  label(g, cx, cy - r * 0.3, 'G LOAD', r * 0.12, ink(lit));
  const hc = health > 70 ? '#7dff9a' : health > 35 ? '#ffc23a' : '#ff5a4a';
  windowLabel(g, cx, cy + r * 0.3, r * 0.7, r * 0.2, `FRAME ${Math.max(0, Math.round(health))}%`, hc);
  needle(g, cx, cy, ang(gload), r * 0.86);
  cap(g, cx, cy);
  glass(g, cx, cy, r);
}
