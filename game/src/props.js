// Things standing on the land: instanced forests and shrubs, the lit city blocks of Lantern City,
// the coast lighthouse and radio masts. Tall ones register as obstacles on the course.
import * as THREE from '../vendor/three.min.js';
import { makeRng, fbm, smoothstep } from './noise.js';
import { makeLightField } from './course.js';

function treeGeometry(kind) {
  if (kind === 'pine') {
    const g = new THREE.ConeGeometry(3.2, 13, 7);
    g.translate(0, 8.5, 0);
    const trunk = new THREE.CylinderGeometry(0.5, 0.6, 3, 5);
    trunk.translate(0, 1.5, 0);
    return mergeGeometries([g, trunk]);
  }
  if (kind === 'shrub') {
    const g = new THREE.IcosahedronGeometry(1.8, 0);
    g.scale(1.3, 0.7, 1.3);
    g.translate(0, 1, 0);
    return g;
  }
  const crown = new THREE.IcosahedronGeometry(5, 1);
  crown.scale(1, 0.85, 1);
  crown.translate(0, 9, 0);
  const trunk = new THREE.CylinderGeometry(0.6, 0.8, 5, 5);
  trunk.translate(0, 2.5, 0);
  return mergeGeometries([crown, trunk]);
}

/** Merge non-indexed copies of geometries (position, normal, uv) into one. */
export function mergeGeometries(list) {
  const pos = [], nor = [], uv = [];
  for (const src of list) {
    const g = src.index ? src.toNonIndexed() : src;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    if (g.attributes.uv) uv.push(...g.attributes.uv.array); else for (let i = 0; i < g.attributes.position.count; i++) uv.push(0, 0);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

function windowTexture(seed) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const rng = makeRng(seed);
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    if (rng() < 0.45) continue;
    const warm = rng();
    g.fillStyle = warm < 0.7 ? `rgb(255,${190 + rng() * 50 | 0},${110 + rng() * 60 | 0})` : `rgb(${170 + rng() * 60 | 0},${210 + rng() * 40 | 0},255)`;
    g.fillRect(x * 8 + 2, y * 8 + 2, 4, 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class Props {
  constructor(scene, land, biome, mission, course) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.lights = [];
    this.beacons = [];
    const rng = makeRng(biome.seed * 31 + 7);
    const bounds = mission.bounds;
    if (biome.city) { this.cityX = mission.city.x; this.cityZ = mission.city.z; }
    this.plantForest(land, biome, bounds, course, rng);
    if (biome.city) this.buildCity(land, mission.city, course, rng);
    if (biome.id === 'coast') this.buildLighthouse(land, mission.lighthouse, course);
    for (const m of mission.masts ?? []) this.buildMast(land, m, course);
  }

  plantForest(land, biome, b, course, rng) {
    const want = Math.floor(9000 * biome.trees.density);
    const geo = treeGeometry(biome.trees.kind);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: false });
    const mesh = new THREE.InstancedMesh(geo, mat, want);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color(), n = new THREE.Vector3();
    let count = 0, tries = 0;
    while (count < want && tries < want * 6) {
      tries++;
      const x = b.x0 + rng() * (b.x1 - b.x0), z = b.z0 + rng() * (b.z1 - b.z0);
      if (fbm(x / 900, z / 900, biome.seed + 77, 3) < 0.48) continue;      // forests come in patches
      const h = land.heightAt(x, z);
      if (h < land.waterLevel + 2) continue;
      if (biome.shape === 'alps' && h > 1350 + rng() * 200) continue;      // tree line
      land.normalAt(x, z, n);
      if (n.y < 0.82) continue;
      if (course && Math.abs(course.runwayLocal(x, z).across) < course.runway.width + 70 && Math.abs(course.runwayLocal(x, z).along) < course.runway.length / 2 + 500) continue;
      if (biome.city && Math.hypot(x - this.cityX, z - this.cityZ) < 1400) continue;
      const sc = 0.7 + rng() * 0.8;
      q.setFromAxisAngle(up, rng() * 6.28);
      m4.compose(p.set(x, h - 0.5, z), q, s.set(sc, sc * (0.85 + rng() * 0.4), sc));
      mesh.setMatrixAt(count, m4);
      mesh.setColorAt(count, col.set(biome.trees.colors[Math.floor(rng() * biome.trees.colors.length)]).multiplyScalar(0.85 + rng() * 0.3));
      count++;
    }
    mesh.count = count;
    mesh.castShadow = false;
    this.group.add(mesh);
    this.treeCount = count;
  }

  /** Lantern City: a street grid of lit blocks with towers in the centre, all obstacles. */
  buildCity(land, city, course, rng) {
    this.cityX = city.x; this.cityZ = city.z;
    const parts = [], roofs = [], windows = [];
    const tex = windowTexture(5);
    let buildings = 0;
    for (let gx = -9; gx <= 9; gx++) for (let gz = -9; gz <= 9; gz++) {
      const bx = city.x + gx * 95, bz = city.z + gz * 95;
      const d = Math.hypot(gx, gz);
      if (d > 9.2 || rng() < 0.12) continue;
      if (course && Math.abs(course.runwayLocal(bx, bz).across) < 160 && Math.abs(course.runwayLocal(bx, bz).along) < course.runway.length / 2 + 900) continue;
      const ground = land.heightAt(bx, bz);
      if (ground < land.waterLevel + 1) continue;
      const hgt = 14 + rng() * 30 + Math.max(0, 6 - d) * (18 + rng() * 26);
      const w = 40 + rng() * 30, dp = 40 + rng() * 30;
      const box = new THREE.BoxGeometry(w, hgt, dp);
      const uv = box.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 48, uv.getY(i) * hgt / 40);
      box.translate(bx, ground + hgt / 2, bz);
      parts.push(box);
      // the roof is its own slab, just above the box top: plain concrete, never lit like a window
      const roof = new THREE.PlaneGeometry(w - 0.6, dp - 0.6);
      roof.rotateX(-Math.PI / 2);
      roof.translate(bx, ground + hgt + 0.25, bz);
      roofs.push(roof);
      buildings++;
      if (course) course.obstacles.push({ name: 'a city tower', x: bx, z: bz, hw: w / 2, hd: dp / 2, top: ground + hgt, bottom: -1e9 });
      if (hgt > 90) windows.push(bx, ground + hgt + 3, bz);   // red roof beacons on the tall ones
    }
    const geo = mergeGeometries(parts);
    const mat = new THREE.MeshLambertMaterial({ color: 0x2e3346, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.1 });
    const mesh = new THREE.Mesh(geo, mat);
    this.group.add(mesh);
    this.cityMaterial = mat;
    const roofMesh = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshLambertMaterial({ color: 0x3b404c }));
    this.group.add(roofMesh);
    // street lights along the avenues
    const streets = [];
    for (let k = -9; k <= 9; k++) for (let j = -18; j <= 18; j++) {
      const a = city.x + k * 95 + 47, b = city.z + j * 47;
      if (Math.hypot(a - city.x, b - city.z) > 880) continue;
      streets.push(a, land.heightAt(a, b) + 6, b);
      streets.push(b - city.z + city.x, land.heightAt(b - city.z + city.x, a - city.x + city.z) + 6, a - city.x + city.z);
    }
    const lamps = makeLightField(streets, '#ffc87a', 14);
    const beacons = makeLightField(windows, '#ff3a2a', 22);
    this.group.add(lamps, beacons);
    this.lights.push(lamps);
    this.beacons.push(beacons);
    this.buildingCount = buildings;
  }

  buildLighthouse(land, at, course) {
    const y = land.heightAt(at.x, at.z);
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(3.4 - i * 0.3, 3.6 - i * 0.3, 5, 14), new THREE.MeshLambertMaterial({ color: i % 2 ? 0xc8302a : 0xf4f1ea }));
      seg.position.y = 2.5 + i * 5;
      g.add(seg);
    }
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 3, 10), new THREE.MeshBasicMaterial({ color: 0xfff3c0 }));
    lamp.position.y = 31.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3, 10), new THREE.MeshLambertMaterial({ color: 0x2b2b2b }));
    roof.position.y = 34.5;
    g.add(lamp, roof);
    g.position.set(at.x, y, at.z);
    this.group.add(g);
    if (course) course.obstacles.push({ name: 'the lighthouse', x: at.x, z: at.z, hw: 4, hd: 4, top: y + 36, bottom: -1e9 });
  }

  buildMast(land, at, course) {
    const y = land.heightAt(at.x, at.z), h = at.height ?? 160;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, h, 4, 8, true), new THREE.MeshLambertMaterial({ color: 0xc23a2a, wireframe: true }));
    mast.position.set(at.x, y + h / 2, at.z);
    this.group.add(mast);
    const beacon = makeLightField([at.x, y + h + 2, at.z], '#ff2a1a', 30);
    this.group.add(beacon);
    this.beacons.push(beacon);
    if (course) course.obstacles.push({ name: 'a radio mast', x: at.x, z: at.z, hw: 3, hd: 3, top: y + h, bottom: -1e9 });
  }

  update(time, night) {
    const blink = Math.sin(time * 3) > 0.2;
    for (const b of this.beacons) b.visible = blink;
    for (const l of this.lights) l.visible = night > 0.25;
    if (this.cityMaterial) this.cityMaterial.emissiveIntensity = 0.15 + night * 1.1;
  }

  dispose() { this.scene.remove(this.group); }
}
