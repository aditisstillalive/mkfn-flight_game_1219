// Terrain: the height function of each biome shape, ground painting by height/slope/patchwork,
// runway flattening, and chunk meshes streamed around the glider.
import * as THREE from '../vendor/three.min.js';
import { WORLD } from './config.js';
import { fbm, ridged, valueNoise, hash2, clamp, lerp, smoothstep } from './noise.js';

const WATER_LEVEL = { meadow: 48, coast: 0, desert: -9999, alpine: 372, city: 22 };

/** A procedurally generated landscape for one biome plus the flat strips a mission asks for. */
export class Landscape {
  constructor(biome, flats = []) {
    this.biome = biome;
    this.seed = biome.seed;
    this.flats = flats;            // [{x, z, heading, length, width, elev}] runways
    this.waterLevel = WATER_LEVEL[biome.id];
  }

  /** Centre line of the river (meadow, alps, city) or the coastline (coast) at z. */
  channelX(z) {
    return 900 * Math.sin(z / 2300 + this.seed) + 380 * Math.sin(z / 870 + this.seed * 2.1) - 1500;
  }

  rawHeight(x, z) {
    const b = this.biome, s = b.scale, sd = this.seed;
    switch (b.shape) {
      case 'rolling': {
        let h = b.base + b.relief * Math.pow(fbm(x * s, z * s, sd), 1.4) * 1.3;
        h += 12 * fbm(x / 160, z / 160, sd + 5);
        return this.carveRiver(x, z, h, 160);
      }
      case 'cliffs': {
        const coast = this.channelX(z) * 0.45 - 900;
        const d = x - coast;
        if (d < 0) return -28 + 18 * smoothstep(-500, 0, d);
        const plateau = 70 + b.relief * (0.55 + 0.6 * fbm(x * s, z * s, sd)) * smoothstep(0, 180, d);
        const cliffFace = lerp(-8, plateau, smoothstep(0, 70, d) * (0.7 + 0.3 * valueNoise(z / 90, 0, sd)));
        return Math.max(cliffFace, -8) + 10 * fbm(x / 140, z / 140, sd + 9) * smoothstep(30, 200, d);
      }
      case 'mesas': {
        let h = b.base + 45 * fbm(x * s * 2, z * s * 2, sd);
        const m = fbm(x * s * 1.3, z * s * 1.3, sd + 3, 4);
        h += b.relief * 0.55 * smoothstep(0.55, 0.575, m);
        h += b.relief * 0.45 * smoothstep(0.66, 0.68, m);
        h += 18 * smoothstep(0.5, 0.56, m) * valueNoise(x / 40, z / 40, sd);
        return h;
      }
      case 'alps': {
        const valley = smoothstep(350, 2600, Math.abs(x - this.valleyX(z)));
        const r = Math.pow(ridged(x * s, z * s, sd, 6), 1.5);
        let h = b.base + b.relief * r * (0.15 + 0.85 * valley) + 140 * fbm(x / 900, z / 900, sd + 4) * valley;
        return this.carveRiver(x, z, h, 120, this.valleyX(z));
      }
      case 'basin': {
        const fromCentre = Math.hypot(x - 300, z + 5600);
        let h = b.base + b.relief * fbm(x * s, z * s, sd) * smoothstep(3200, 7500, fromCentre);
        h += 8 * fbm(x / 200, z / 200, sd + 2);
        return this.carveRiver(x, z, h, 140);
      }
    }
    return 0;
  }

  /** The alpine valley floor's centre line at z (the river runs down it). */
  valleyX(z) { return this.channelX(z) * 0.35; }

  carveRiver(x, z, h, width, centreX = this.channelX(z)) {
    if (this.waterLevel < -1000) return h;
    const d = Math.abs(x - centreX);
    const bed = this.waterLevel - 9;
    const bank = smoothstep(width * 0.5, width * 3.2, d);
    const floor = Math.min(h, lerp(bed, h, bank));
    return d < width * 3.2 ? floor : h;
  }

  /** Height of the ground at (x, z), with mission runways flattened in. */
  heightAt(x, z) {
    let h = this.rawHeight(x, z);
    for (const f of this.flats) {
      const c = Math.cos(f.heading), sn = Math.sin(f.heading);
      const dx = x - f.x, dz = z - f.z;
      const along = dx * sn - dz * c;      // along the runway heading
      const across = dx * c + dz * sn;
      const ea = Math.abs(along) - f.length * 0.5 - 60;
      const ec = Math.abs(across) - f.width * 0.5 - 40;
      const outside = Math.max(ea, ec, 0);
      const k = smoothstep(0, 260, outside);
      h = lerp(f.elev, h, k);
    }
    return h;
  }

  /** Surface normal by central differences (seamless across chunks). */
  normalAt(x, z, out = new THREE.Vector3()) {
    const e = 6;
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }

  isWater(x, z) { return this.heightAt(x, z) < this.waterLevel; }

  /** Paint one vertex: height bands, rock on slopes, snow on peaks, sand by water, field patchwork. */
  groundColor(x, z, h, slope, out) {
    const c = this.biome.colors, b = this.biome;
    const t = clamp((h - b.base) / b.relief, 0, 1);
    const mott = fbm(x / 70, z / 70, this.seed + 40);
    const tmp = PAINT;
    tmp.low.set(c.low); tmp.mid.set(c.mid); tmp.high.set(c.high);
    if (t < 0.45) out.copy(tmp.low).lerp(tmp.mid, t / 0.45);
    else out.copy(tmp.mid).lerp(tmp.high, (t - 0.45) / 0.55);
    if (b.fields && slope < 0.18 && t < 0.4) {
      const cell = hash2(Math.floor((x + z * 0.35) / 150), Math.floor((z - x * 0.2) / 110), this.seed);
      if (cell > 0.35) out.lerp(tmp.f.set(c.field[Math.floor(cell * 97) % c.field.length]), 0.55);
    }
    if (b.shape === 'mesas') {
      const band = 0.5 + 0.5 * Math.sin(h / 9 + mott * 3);
      out.lerp(tmp.f.set(c.rock), clamp(slope * 1.6, 0, 1) * (0.55 + 0.45 * band));
    } else {
      out.lerp(tmp.f.set(c.rock), smoothstep(0.42, 0.85, slope));
    }
    if (this.waterLevel > -1000 && h < this.waterLevel + 5) out.lerp(tmp.f.set(c.sand), smoothstep(this.waterLevel + 5, this.waterLevel, h));
    // seabed in sea colour, so the sea runs on past the disc
    if (h < this.waterLevel) out.lerp(tmp.f.set(c.water), smoothstep(this.waterLevel - 2, this.waterLevel - 10, h));
    if (b.shape === 'alps') {
      const snowLine = 1450 + 260 * mott;
      out.lerp(tmp.f.set(c.snow), smoothstep(snowLine, snowLine + 120, h) * (1 - smoothstep(0.75, 1.1, slope)));
    }
    const shade = 0.86 + 0.28 * mott;
    out.r *= shade; out.g *= shade; out.b *= shade;
    return out;
  }
}

const PAINT = { low: new THREE.Color(), mid: new THREE.Color(), high: new THREE.Color(), f: new THREE.Color() };

/** Streams chunk meshes in a square around the glider, building a few per frame. */
export class TerrainStreamer {
  constructor(scene, land, opts = {}) {
    this.scene = scene;
    this.land = land;
    this.size = WORLD.chunkSize;
    this.segs = WORLD.chunkSegments;
    this.radius = opts.radius ?? WORLD.viewChunks;
    this.chunks = new Map();
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  buildChunk(cx, cz) {
    const n = this.segs, size = this.size, land = this.land;
    const verts = (n + 1) * (n + 1);
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3);
    const color = new THREE.Color(), normal = new THREE.Vector3();
    let i = 0;
    for (let j = 0; j <= n; j++) {
      for (let k = 0; k <= n; k++) {
        const x = cx * size + (k / n) * size, z = cz * size + (j / n) * size;
        const h = land.heightAt(x, z);
        land.normalAt(x, z, normal);
        land.groundColor(x, z, h, 1 - normal.y, color);
        pos[i] = x; pos[i + 1] = h; pos[i + 2] = z;
        nor[i] = normal.x; nor[i + 1] = normal.y; nor[i + 2] = normal.z;
        col[i] = color.r; col[i + 1] = color.g; col[i + 2] = color.b;
        i += 3;
      }
    }
    const idx = new Uint32Array(n * n * 6);
    let q = 0;
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const a = j * (n + 1) + k, b = a + 1, c = a + n + 1, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b;
      idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Keep chunks within radius of (x, z); build at most `budget` new ones this call. */
  update(x, z, budget = 2) {
    const ccx = Math.floor(x / this.size), ccz = Math.floor(z / this.size), r = this.radius;
    const wanted = [];
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const key = `${ccx + dx},${ccz + dz}`;
      if (!this.chunks.has(key)) wanted.push([dx * dx + dz * dz, ccx + dx, ccz + dz, key]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(budget, wanted.length); i++) {
      const [, cx, cz, key] = wanted[i];
      const mesh = this.buildChunk(cx, cz);
      this.chunks.set(key, mesh);
      this.group.add(mesh);
    }
    for (const [key, mesh] of this.chunks) {
      const [kx, kz] = key.split(',').map(Number);
      if (Math.abs(kx - ccx) > r + 1 || Math.abs(kz - ccz) > r + 1) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
    return wanted.length - Math.min(budget, wanted.length);
  }

  /** Build every chunk around (x, z) now (used before screenshots and at mission start). */
  fill(x, z) { while (this.update(x, z, 64) > 0); }

  dispose() {
    for (const mesh of this.chunks.values()) mesh.geometry.dispose();
    this.scene.remove(this.group);
    this.chunks.clear();
  }
}

/** Water disc following the glider, inside the built chunks. */
export function makeWater(land, color) {
  if (land.waterLevel < -1000) return null;
  const radius = WORLD.chunkSize * WORLD.viewChunks - 150;
  const geo = new THREE.CircleGeometry(radius, 64);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshPhongMaterial({ color, shininess: 90, specular: 0x8899aa, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = land.waterLevel;
  mesh.renderOrder = -1;   // first of the see-through things, so ghost, clouds and rain draw over it
  return mesh;
}
