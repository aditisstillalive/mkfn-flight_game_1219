// Title and mission select, pause, and the post-flight debrief, drawn on the HUD canvas over the live
// 3D scene. Each screen returns clickable regions so the mouse works as well as the keyboard.
import { text, card } from './hud.js';
import { MISSIONS } from './missions.js';
import { BIOMES } from './biomes.js';
import { loadBest } from './ghostRun.js';

const TIME_NAMES = (h) => (h < 7 ? 'dawn' : h < 11.5 ? 'morning' : h < 15 ? 'midday' : h < 17.5 ? 'afternoon' : h < 20 ? 'sunset' : 'night');
const AIR_NAMES = { meadow: 'thermals', coast: 'ridge lift', desert: 'strong thermals · sink', alpine: 'evening thermal · valley wind', city: 'storm cells · turbulence' };

function stars(g, x, y, n, size = 14) {
  for (let i = 0; i < 3; i++) text(g, i < n ? '★' : '☆', x + i * (size + 3), y, size, i < n ? '#ffd25a' : 'rgba(255,255,255,0.35)', 'left', '700');
}

export function drawTitle(g, W, H, selected) {
  const regions = [];
  g.fillStyle = 'rgba(6,10,18,0.35)'; g.fillRect(0, 0, W, H);
  text(g, 'THERMAL', 60, 86, 84, '#fff6e6', 'left', '800');
  text(g, 'an engineless sailplane game — altitude is your fuel', 64, 142, 20, '#ffd9a8', 'left', '600');
  text(g, 'Climb in thermals and ridge lift, dodge sink and storm cells, string the rings and land on the strip.', 64, 172, 15, '#e8eef4', 'left', '500');
  const x = 60, y0 = 214, w = 560, h = 74;
  MISSIONS.forEach((m, i) => {
    const y = y0 + i * (h + 10), b = BIOMES[m.biome], best = loadBest(m.id), sel = i === selected;
    card(g, x, y, w, h, sel ? 0.78 : 0.5);
    if (sel) { g.strokeStyle = '#ffd25a'; g.lineWidth = 2.5; g.beginPath(); g.roundRect(x, y, w, h, 10); g.stroke(); }
    text(g, String(i + 1), x + 26, y + h / 2, 30, sel ? '#ffd25a' : '#9fb0c0', 'center', '800');
    text(g, m.title, x + 54, y + 22, 21, '#ffffff', 'left', '800');
    text(g, `${b.name} · ${TIME_NAMES(m.hours)} · ${AIR_NAMES[m.biome]}`, x + 54, y + 46, 13, '#cfd8e2', 'left', '500');
    text(g, best ? `best ${best.score}` : 'not flown', x + w - 16, y + 22, 13, '#8fe3ff', 'right', '600');
    stars(g, x + w - 70, y + 50, best?.summary?.stars ?? 0);
    regions.push({ x, y, w, h, action: 'select', index: i });
  });
  const m = MISSIONS[selected];
  const bx = W - 440, by = 214;
  card(g, bx, by, 380, 250, 0.6);
  text(g, 'BRIEFING', bx + 18, by + 22, 13, '#ffd25a', 'left', '800');
  wrap(g, m.brief, bx + 18, by + 50, 344, 17, 15, '#ffffff');
  text(g, 'CONTROLS', bx + 18, by + 148, 13, '#ffd25a', 'left', '800');
  const ctl = ['W/S or ↑/↓  pitch     A/D or ←/→  roll', 'Mouse: click to capture, move to fly', 'E/Q or wheel  airbrakes   B  dump ballast', 'Space or right button  wheel brake', 'C camera   P pause   R restart'];
  ctl.forEach((s, i) => text(g, s, bx + 18, by + 172 + i * 17, 13, '#cfd8e2', 'left', '500'));
  const fly = { x: bx, y: by + 266, w: 380, h: 58, action: 'fly' };
  g.fillStyle = '#ffb347'; g.beginPath(); g.roundRect(fly.x, fly.y, fly.w, fly.h, 12); g.fill();
  text(g, `FLY  ${m.title.toUpperCase()}  ▶`, fly.x + fly.w / 2, fly.y + fly.h / 2, 22, '#1a1208', 'center', '800');
  regions.push(fly);
  text(g, '1–5 choose · Enter fly', bx + 190, by + 346, 13, '#cfd8e2', 'center', '500');
  return regions;
}

function wrap(g, s, x, y, maxW, lineH, size, color) {
  g.font = `500 ${size}px "Segoe UI", Arial, sans-serif`;
  let line = '', yy = y;
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (g.measureText(t).width > maxW) { text(g, line, x, yy, size, color, 'left', '500'); line = word; yy += lineH; } else line = t;
  }
  if (line) text(g, line, x, yy, size, color, 'left', '500');
}

export function drawPause(g, W, H) {
  g.fillStyle = 'rgba(6,10,18,0.55)'; g.fillRect(0, 0, W, H);
  text(g, 'PAUSED', W / 2, H / 2 - 30, 54, '#ffffff', 'center', '800');
  text(g, 'P resume · R restart · M missions', W / 2, H / 2 + 24, 18, '#cfd8e2', 'center', '600');
  return [];
}

export function drawDebrief(g, W, H, run) {
  const r = run.result, regions = [];
  const w = 520, h = 150 + r.lines.length * 28 + 110, x = W / 2 - w / 2, y = Math.max(20, H * 0.12);
  card(g, x, y, w, h, 0.82);
  const title = r.outcome === 'landed' ? 'LANDED' : r.outcome === 'outlanded' ? 'OUT-LANDING' : 'CRASHED';
  const col = r.outcome === 'landed' ? '#7dff9a' : r.outcome === 'outlanded' ? '#ffc23a' : '#ff5a4a';
  text(g, title, x + 26, y + 40, 40, col, 'left', '800');
  stars(g, x + w - 120, y + 40, r.stars, 28);
  text(g, r.reason, x + 26, y + 80, 16, '#ffffff', 'left', '600');
  text(g, `${run.def.title} · ${run.biome.name} · ${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')} flown`, x + 26, y + 104, 13, '#cfd8e2', 'left', '500');
  r.lines.forEach(([s, pts], i) => {
    const yy = y + 140 + i * 28;
    text(g, s, x + 26, yy, 15, '#e8eef4', 'left', '500');
    text(g, pts ? `${pts > 0 ? '+' : ''}${pts}` : '', x + w - 26, yy, 15, pts < 0 ? '#ff8a7a' : '#ffffff', 'right', '700');
  });
  const ty = y + 140 + r.lines.length * 28 + 10;
  g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x + 26, ty - 8, w - 52, 1);
  text(g, 'SCORE', x + 26, ty + 16, 16, '#ffd25a', 'left', '800');
  text(g, String(r.score), x + w - 26, ty + 16, 28, '#ffffff', 'right', '800');
  if (r.newBest) text(g, 'NEW BEST — your ghost flies this line next time', x + w / 2, ty + 48, 14, '#8fe3ff', 'center', '700');
  const btns = [['R  RETRY', 'retry'], ['N  NEXT MISSION', 'next'], ['M  MISSIONS', 'menu']];
  btns.forEach(([s, action], i) => {
    const bw = (w - 52 - 20) / 3, bx = x + 26 + i * (bw + 10), by = y + h - 48;
    g.fillStyle = i === 1 ? '#ffb347' : 'rgba(255,255,255,0.14)';
    g.beginPath(); g.roundRect(bx, by, bw, 36, 8); g.fill();
    text(g, s, bx + bw / 2, by + 18, 14, i === 1 ? '#1a1208' : '#ffffff', 'center', '800');
    regions.push({ x: bx, y: by, w: bw, h: 36, action });
  });
  return regions;
}
