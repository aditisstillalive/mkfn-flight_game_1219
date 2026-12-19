// The five sorties of Thermal, one per landscape, each with its own goals. layout() places the start,
// the strip, the rings and any mission air against the generated terrain, so a mission is data plus
// a few lines of placement.
import { Landscape } from './terrain.js';
import { BIOMES } from './biomes.js';

/** Search a square for the flattest dry stretch for a north-south strip of `length` metres. */
export function findStrip(land, cx, cz, searchR, length = 900, avoid = () => false) {
  let best = null;
  for (let gx = -searchR; gx <= searchR; gx += 150) for (let gz = -searchR; gz <= searchR; gz += 150) {
    const x = cx + gx, z = cz + gz;
    if (avoid(x, z)) continue;
    let lo = Infinity, hi = -Infinity, sum = 0, wet = false;
    for (let k = -4; k <= 4; k++) for (const off of [-40, 0, 40]) {
      const h = land.rawHeight(x + off, z + (k * length) / 8);
      if (h < land.waterLevel + 3) wet = true;
      lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h;
    }
    if (wet) continue;
    const score = hi - lo + Math.hypot(gx, gz) * 0.004;
    if (!best || score < best.score) best = { x, z, elev: sum / 27, score };
  }
  return best;
}

function ring(land, x, z, agl, heading, radius = 30, minY = 0) {
  return { x, z, y: Math.max(land.rawHeight(x, z) + agl, minY), heading, radius };
}

/** Rings strung along a line from (x0,z0) to (x1,z1), heading along it. */
function ringLine(land, x0, z0, x1, z1, n, agl, wiggle = 0) {
  const heading = Math.atan2(x1 - x0, -(z1 - z0));
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1);
    out.push(ring(land, x0 + (x1 - x0) * t + Math.sin(i * 2.1) * wiggle, z0 + (z1 - z0) * t, agl, heading));
  }
  return out;
}

export const MISSIONS = [
  {
    id: 'first-lift', biome: 'meadow', title: 'First Lift', hours: 10.5, sunAz: 140,
    brief: 'Find the thermal under the cumulus, climb, string the rings and put her down on the grass strip.',
    goals: (m) => [{ type: 'climb', alt: m.climbTo, label: `Climb to ${m.climbTo} m` }, { type: 'rings', label: `Fly ${m.rings.length} rings` }, { type: 'land', label: 'Land on strip ' + m.runwayNumber }],
    layout(land) {
      const sx = land.channelX(0) + 700, sz = 0;
      const strip = findStrip(land, land.channelX(-6800) + 650, -6800, 900);
      const tx = sx + 120, tz = -1200;
      const g = land.rawHeight(tx, tz);
      return {
        start: { x: sx, z: sz, y: land.rawHeight(sx, sz) + 380, heading: 0.05 },
        runway: { ...strip, heading: 0, length: 700, width: 26 }, grassStrip: true,
        climbTo: Math.round((g + 820) / 50) * 50,
        air: { thermals: [{ x: tx, z: tz, strength: 3.6, radius: 150, top: g + 1300 }] },
        rings: ringLine(land, tx, tz - 600, strip.x, strip.z + 1700, 3, 260, 200),
        masts: [{ x: sx + 900, z: -3400, height: 150 }],
      };
    },
  },
  {
    id: 'cliff-line', biome: 'coast', title: 'Cliff Line', hours: 13.2, sunAz: 200,
    brief: 'The sea wind climbs the cliffs. Ride the ridge lift low along the face through six rings, then land on the headland strip.',
    goals: (m) => [{ type: 'rings', label: `Fly ${m.rings.length} cliff rings` }, { type: 'land', label: 'Land on strip ' + m.runwayNumber }],
    layout(land) {
      const coast = (z) => land.channelX(z) * 0.45 - 900;
      const rings = [];
      for (let i = 1; i <= 6; i++) {
        const z = -i * 1050, z2 = z - 200;
        const x = coast(z) - 25;
        const top = Math.max(land.rawHeight(x + 140, z), land.rawHeight(x + 220, z));
        rings.push({ x, z, y: top + 35, heading: Math.atan2(coast(z2) - coast(z), 200), radius: 32 });
      }
      const strip = findStrip(land, coast(-8600) + 900, -8600, 600);
      const sx = coast(0) - 30;
      return {
        start: { x: sx, z: 0, y: land.rawHeight(sx + 200, 0) + 70, heading: 0 },
        runway: { ...strip, heading: 0, length: 800, width: 28 },
        rings,
        lighthouse: { x: coast(-2600) + 70, z: -2600 },
      };
    },
  },
  {
    id: 'mesa-crossing', biome: 'desert', title: 'Mesa Crossing', hours: 15.8, sunAz: 235,
    brief: 'Cross-country over the mesas: round two turnpoints and reach the far strip. Every kilometre scores; the desert thermals are strong, the sink between them stronger.',
    goals: (m) => [{ type: 'rings', label: 'Round 2 turnpoints' }, { type: 'distance', km: 10, label: 'Fly 10 km' }, { type: 'land', label: 'Land on strip ' + m.runwayNumber }],
    layout(land) {
      const strip = findStrip(land, 400, -11500, 1200);
      return {
        start: { x: 0, z: 0, y: land.rawHeight(0, 0) + 950, heading: 0.1 },
        runway: { ...strip, heading: 0, length: 900, width: 30 },
        rings: [ring(land, 1100, -3800, 420, 0.25, 34), ring(land, -900, -7600, 380, -0.3, 34)],
        air: { thermals: [{ x: 600, z: -1800, strength: 4.6, radius: 160 }, { x: -200, z: -5800, strength: 4.2, radius: 150 }] },
      };
    },
  },
  {
    id: 'sunset-spiral', biome: 'alpine', title: 'Sunset Spiral', hours: 17.55, sunAz: 262,
    brief: 'Last light in the high valley. Spiral up the evening thermal through the gold ring, clear the pass gate, and glide down to the valley strip before dark.',
    goals: (m) => [{ type: 'climb', alt: m.climbTo, label: `Climb to ${m.climbTo} m` }, { type: 'rings', label: 'Thermal ring + pass gate' }, { type: 'land', label: 'Land on strip ' + m.runwayNumber }],
    layout(land) {
      const vx = (z) => land.valleyX(z);
      const sx = vx(0) + 420;
      const tx = vx(-1500) + 520, tz = -1500;
      const strip = findStrip(land, vx(-9200) + 380, -9200, 700, 900, (x, z) => Math.abs(x - vx(z)) < 220);
      const tg = land.rawHeight(tx, tz);
      return {
        start: { x: sx, z: 0, y: Math.max(land.rawHeight(sx, 0) + 600, 1050), heading: 0.2 },
        runway: { ...strip, heading: 0, length: 900, width: 30 },
        climbTo: 1900,
        air: { thermals: [{ x: tx, z: tz, strength: 4.4, radius: 220, top: Math.max(tg + 1700, 2300) }] },
        rings: [
          { x: tx, z: tz, y: 1550, heading: 0, radius: 34, inThermal: { thermal: 0, bearing: 3.58, orbit: 130 } },   // on the circling line, facing the sunset
          ring(land, vx(-5200), -5200, 700, 0, 40, 1750),
          ring(land, strip.x, strip.z + 1500, 120, 0, 34),
        ],
      };
    },
  },
  {
    id: 'storm-front', biome: 'city', title: 'Storm Front', hours: 21.4, sunAz: 300,
    brief: 'Night over Lantern City and a storm line rolling in. Thread the rings over the towers and land on the lit runway inside 7 minutes. Turbulence breaks gliders.',
    goals: (m) => [{ type: 'rings', label: `Fly ${m.rings.length} city rings` }, { type: 'time', seconds: 420, label: 'Inside 7:00' }, { type: 'land', label: 'Land on runway ' + m.runwayNumber }],
    timeLimit: 420,
    layout(land) {
      const strip = findStrip(land, 300, -8200, 600, 1100);
      const city = { x: 200, z: -4600 };
      return {
        start: { x: -300, z: 0, y: land.rawHeight(-300, 0) + 700, heading: 0.12 },
        runway: { ...strip, heading: 0, length: 1100, width: 40 }, lit: true,
        city,
        rings: [ring(land, 0, -2400, 420, 0.1), ring(land, 350, -4300, 300, 0.15), ring(land, 300, -5800, 240, -0.05), ring(land, strip.x, strip.z + 1600, 110, 0)],
        air: {
          thermals: [{ x: -200, z: -1500, strength: 2.6, radius: 150 }],
          storms: [{ x: -1500, z: -3600, radius: 620, strength: 8, vx: 3, vz: 0 }, { x: 2400, z: -6400, radius: 700, strength: 9, vx: -2.5, vz: 0.5 }],
        },
        masts: [{ x: 1300, z: -6600, height: 210 }],
      };
    },
  },
];

/** Generate the landscape and lay the mission out on it. */
export function prepareMission(def) {
  const biome = BIOMES[def.biome];
  const land = new Landscape(biome);
  const m = def.layout(land);
  const rw = m.runway;
  land.flats.push({ x: rw.x, z: rw.z, heading: rw.heading, length: rw.length, width: rw.width, elev: rw.elev });
  m.runwayNumber = String(Math.round(((rw.heading * 180) / Math.PI) / 10) % 36 || 36).padStart(2, '0');
  m.rings = m.rings ?? [];
  m.goals = def.goals(m);
  const xs = [m.start.x, rw.x, ...m.rings.map((r) => r.x)], zs = [m.start.z, rw.z, ...m.rings.map((r) => r.z)];
  m.bounds = { x0: Math.min(...xs) - 4200, x1: Math.max(...xs) + 4200, z0: Math.min(...zs) - 3000, z1: Math.max(...zs) + 2500 };
  m.corridor = { x0: m.start.x, z0: m.start.z, x1: rw.x, z1: rw.z };
  return { def, biome, land, layout: m };
}
