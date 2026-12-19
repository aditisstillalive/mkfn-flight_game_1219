// Making the invisible air visible: cumulus caps on thermals, rising shimmer columns, circling birds,
// wind streaks that bend with lift and sink, storm cells with rain shafts and lightning, and the
// dust and debris of touchdowns and crashes.
import * as THREE from '../vendor/three.min.js';
import { makeRng } from './noise.js';

function puffTexture(shadow) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rng = makeRng(shadow ? 9 : 4);
  for (let i = 0; i < 14; i++) {
    const x = 30 + rng() * 68, y = 34 + rng() * 54, r = 18 + rng() * 26;
    const grad = g.createRadialGradient(x, y - r * 0.3, 0, x, y, r);
    grad.addColorStop(0, shadow ? 'rgba(120,126,140,0.9)' : 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.6, shadow ? 'rgba(80,86,100,0.55)' : 'rgba(236,240,248,0.6)');
    grad.addColorStop(1, 'rgba(200,210,225,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** A soft rain curtain: faint vertical streaks that fade out at the top, the sides and the ground. */
function curtainTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  const rng = makeRng(77);
  for (let i = 0; i < 220; i++) {
    const x = 8 + rng() * 112, y = rng() * 220, len = 30 + rng() * 90;
    const edge = 1 - Math.abs(x - 64) / 60;
    g.strokeStyle = `rgba(210,220,235,${0.05 + 0.12 * edge * rng()})`;
    g.lineWidth = 1 + rng() * 2.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4, y + len); g.stroke();
  }
  // fade the whole curtain at its top (cloud base) and its edges with a mask
  g.globalCompositeOperation = 'destination-in';
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.15, 'rgba(0,0,0,1)'); v.addColorStop(0.85, 'rgba(0,0,0,0.8)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = v; g.fillRect(0, 0, 128, 256);
  const h = g.createLinearGradient(0, 0, 128, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.3, 'rgba(0,0,0,1)'); h.addColorStop(0.7, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = h; g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class AirVisuals {
  constructor(scene, air, land, biome) {
    this.scene = scene;
    this.air = air;
    this.land = land;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.rng = makeRng(biome.seed + 101);
    this.cloudMat = new THREE.SpriteMaterial({ map: puffTexture(false), transparent: true, depthWrite: false, fog: true });
    this.stormMat = new THREE.SpriteMaterial({ map: puffTexture(true), transparent: true, depthWrite: false, color: 0x6a7080, fog: true });
    this.clouds = [];
    this.columns = [];
    this.thermalClouds = air.thermals.map((t) => { this.addShimmer(t); return { t, g: this.addCumulus(t.x, t.top, t.z, 1) }; });
    for (let i = 0; i < 10; i++) {   // scenery clouds away from the thermals
      const t = air.thermals[i % Math.max(1, air.thermals.length)];
      if (t) this.addCumulus(t.x + (this.rng() - 0.5) * 9000, t.top + 200, t.z + (this.rng() - 0.5) * 9000, 0.7);
    }
    this.storms = air.storms.map((s) => this.addStorm(s));
    this.addBirds();
    this.addWindStreaks();
    this.addRain();
    this.flash = 0;
    this.bolt = null;
    this.debris = [];
    this.dust = [];
    this.dustMat = new THREE.SpriteMaterial({ map: dotTexture(), color: biome.colors.sand, transparent: true, depthWrite: false, opacity: 0.6 });
  }

  addCumulus(x, y, z, scale) {
    const n = 9 + Math.floor(this.rng() * 6);
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(this.cloudMat);
      const sz = (140 + this.rng() * 190) * scale;
      s.scale.set(sz, sz * 0.72, 1);
      s.position.set((this.rng() - 0.5) * 380 * scale, (this.rng() * 0.8 - 0.2) * 110 * scale + i * 6, (this.rng() - 0.5) * 380 * scale);
      g.add(s);
    }
    g.position.set(x, y + 90, z);
    this.group.add(g);
    this.clouds.push(g);
    return g;
  }

  /** A column of slow spiralling motes: the shimmer of a thermal, readable from a few kilometres. */
  addShimmer(t) {
    const N = 140;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const seeds = [];
    for (let i = 0; i < N; i++) seeds.push({ a: this.rng() * 6.28, r: Math.sqrt(this.rng()) * 0.9, h: this.rng() });
    const mat = new THREE.PointsMaterial({ size: 9, map: dotTexture(), color: 0xfff0d6, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
    this.columns.push({ t, pts, seeds, ground: this.land.heightAt(t.x, t.z) });
  }

  addStorm(s) {
    const g = new THREE.Group();
    for (let i = 0; i < 46; i++) {
      const sp = new THREE.Sprite(this.stormMat);
      const sz = 380 + this.rng() * 420;
      sp.scale.set(sz, sz * 0.8, 1);
      const h = this.rng();
      const spread = s.radius * (1.2 - h * 0.4);
      sp.position.set((this.rng() - 0.5) * spread * 2, s.base + h * (s.top - s.base), (this.rng() - 0.5) * spread * 2);
      g.add(sp);
    }
    // rain hangs under the cell as overlapping soft curtains: camera-facing, so no seam from any side
    this.curtainMat ??= new THREE.SpriteMaterial({ map: curtainTexture(), color: 0x8a94a6, transparent: true, opacity: 0.55, depthWrite: false, fog: true });
    for (let i = 0; i < 9; i++) {
      const sp = new THREE.Sprite(this.curtainMat);
      const a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * s.radius * 0.7;
      const w = s.radius * (0.7 + this.rng() * 0.5), h = s.base * (0.9 + this.rng() * 0.25);
      sp.scale.set(w, h, 1);
      sp.position.set(Math.cos(a) * r, h / 2 - 20, Math.sin(a) * r);
      g.add(sp);
    }
    g.position.set(s.x, 0, s.z);
    this.group.add(g);
    return { s, g };
  }

  addBirds() {
    this.birds = [];
    const mat = new THREE.MeshBasicMaterial({ color: 0x24252a, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Group();
      const wingGeo = new THREE.BufferGeometry();
      wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.4, 0, 0, 0.5, 1.6, 0.1, 0.1], 3));
      const l = new THREE.Mesh(wingGeo, mat), r = new THREE.Mesh(wingGeo, mat);
      r.scale.x = -1;
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 5), mat);
      body.rotation.x = Math.PI / 2;
      b.add(l, r, body);
      b.scale.setScalar(1.6);
      this.group.add(b);
      this.birds.push({ b, l, r, phase: this.rng() * 6.28, radius: 55 + this.rng() * 50, dh: (this.rng() - 0.5) * 120, speed: 0.22 + this.rng() * 0.08 });
    }
  }

  addWindStreaks() {
    const N = 70;
    this.streakPos = new Float32Array(N * 6);
    this.streakSeeds = [];
    for (let i = 0; i < N; i++) this.streakSeeds.push({ x: 0, y: 0, z: 0, life: 0 });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.streakPos, 3));
    this.streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }));
    this.streaks.frustumCulled = false;
    this.group.add(this.streaks);
  }

  addRain() {
    const N = 700;
    this.rainPos = new Float32Array(N * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xaab8cc, transparent: true, opacity: 0.0, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rainDrops = [];
    for (let i = 0; i < N; i++) this.rainDrops.push({ x: (this.rng() - 0.5) * 240, y: this.rng() * 160, z: (this.rng() - 0.5) * 240 });
    this.group.add(this.rain);
  }

  /** Remove the current bolt and free its GPU buffers. */
  clearBolt() {
    if (!this.bolt) return;
    this.group.remove(this.bolt);
    for (const m of this.bolt.children) { m.geometry.dispose(); m.material.dispose(); }
    this.bolt = null;
  }

  /**
   * Turn the bolt's segments into two crossed ribbons each (one widened along x, one along z) so the
   * channel keeps its width from any viewing direction: a thin white core and a wide violet glow.
   */
  boltRibbons(pts, width) {
    const out = [];
    for (let i = 0; i < pts.length; i += 6) {
      const [ax, ay, az, bx, by, bz] = pts.slice(i, i + 6);
      for (const [ox, oz] of [[width, 0], [0, width]]) {
        out.push(ax - ox, ay, az - oz, ax + ox, ay, az + oz, bx + ox, by, bz + oz);
        out.push(ax - ox, ay, az - oz, bx + ox, by, bz + oz, bx - ox, by, bz - oz);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    return geo;
  }

  /** Make a lightning bolt from a storm's cloud base to the ground, within `spread` radii of its core. */
  strike(s, spread = 1) {
    this.clearBolt();
    const pts = [];
    let x = s.x + (this.rng() - 0.5) * s.radius * spread, z = s.z + (this.rng() - 0.5) * s.radius * spread, y = s.base + 200;
    const ground = this.land.heightAt(x, z);
    while (y > ground) {
      const nx = x + (this.rng() - 0.5) * 90, ny = y - 40 - this.rng() * 60, nz = z + (this.rng() - 0.5) * 90;
      pts.push(x, y, z, nx, Math.max(ny, ground), nz);
      if (this.rng() < 0.25) pts.push(nx, ny, nz, nx + (this.rng() - 0.5) * 160, ny - 80, nz + (this.rng() - 0.5) * 160);
      x = nx; y = ny; z = nz;
    }
    const look = { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending };
    this.bolt = new THREE.Group();
    this.bolt.add(
      new THREE.Mesh(this.boltRibbons(pts, 9), new THREE.MeshBasicMaterial({ color: 0x8a7cff, opacity: 0.35, ...look })),
      new THREE.Mesh(this.boltRibbons(pts, 2.2), new THREE.MeshBasicMaterial({ color: 0xf4f6ff, opacity: 1, ...look })),
    );
    for (const m of this.bolt.children) m.renderOrder = 5;   // after the rain curtains, which would grey it out
    this.boltLife = 0.22;
    this.flash = 1;
    this.group.add(this.bolt);
  }

  /** Break the sailplane into tumbling pieces where it hit. */
  spawnCrash(plane, model) {
    model.group.visible = false;
    const mat = new THREE.MeshPhongMaterial({ color: 0xf2f0ea });
    const red = new THREE.MeshPhongMaterial({ color: 0xd8362a });
    const pieces = [[7, 0.12, 0.8, mat], [6, 0.12, 0.7, mat], [3, 0.5, 0.6, mat], [2.4, 0.06, 0.5, red], [1, 1.2, 0.5, mat], [0.8, 0.3, 0.6, red]];
    for (let i = 0; i < 14; i++) {
      const [w, h, d, m] = pieces[i % pieces.length];
      const s = i < pieces.length ? 1 : 0.25 + this.rng() * 0.3;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * s, h * s, d * s), m);
      mesh.position.set(plane.x, plane.y + 1, plane.z);
      this.group.add(mesh);
      const sp = Math.min(plane.speed, 40) * 0.5;
      this.debris.push({ mesh, vx: plane.vx * 0.3 + (this.rng() - 0.5) * sp, vy: 4 + this.rng() * 10, vz: plane.vz * 0.3 + (this.rng() - 0.5) * sp, spin: new THREE.Vector3(this.rng() * 8, this.rng() * 8, this.rng() * 8), rest: false });
    }
    for (let i = 0; i < 16; i++) this.puff(plane.x, plane.y, plane.z, 2.5);
  }

  puff(x, y, z, scale = 1) {
    const s = new THREE.Sprite(this.dustMat.clone());
    s.position.set(x + (this.rng() - 0.5) * 6, y + this.rng() * 2, z + (this.rng() - 0.5) * 6);
    s.scale.setScalar(3 * scale);
    this.group.add(s);
    this.dust.push({ s, life: 1.6, grow: 6 * scale, vy: 1 + this.rng() * 2 });
  }

  update(dt, time, plane, camera) {
    // cumulus caps ride on top of their drifting thermal and grow and decay with it
    for (const { t, g } of this.thermalClouds) {
      const top = this.air.thermalCore(t, t.top);
      g.position.set(top.x, t.top + 90, top.z);
      g.scale.setScalar(0.25 + 0.75 * t.life);
    }
    // thermal columns: spiral motes rising, only near the glider
    for (const c of this.columns) {
      c.ground = this.land.heightAt(c.t.x, c.t.z);
      c.pts.material.opacity = 0.5 * c.t.life;
      const near = Math.hypot(c.t.x - plane.x, c.t.z - plane.z) < 5000;
      c.pts.visible = near;
      if (!near) continue;
      const arr = c.pts.geometry.attributes.position.array, height = c.t.top - c.ground;
      for (let i = 0; i < c.seeds.length; i++) {
        const sd = c.seeds[i];
        sd.h = (sd.h + dt * c.t.strength / height) % 1;
        sd.a += dt * 0.35;
        const y = c.ground + 40 + sd.h * (height - 40);
        const core = this.air.thermalCore(c.t, y);
        const r = sd.r * c.t.radius * (0.7 + sd.h * 0.6);
        arr[i * 3] = core.x + Math.cos(sd.a) * r; arr[i * 3 + 1] = y; arr[i * 3 + 2] = core.z + Math.sin(sd.a) * r;
      }
      c.pts.geometry.attributes.position.needsUpdate = true;
    }
    // birds circle the thermal nearest the glider, near the glider's height
    const nt = this.air.nearestThermal(plane.x, plane.z);
    for (const b of this.birds) {
      b.phase += dt * b.speed;
      if (!nt) { b.b.visible = false; continue; }
      const t = nt.thermal;
      const y = Math.min(t.top - 40, Math.max(plane.y + b.dh, this.land.heightAt(t.x, t.z) + 80));
      const core = this.air.thermalCore(t, y);
      b.b.position.set(core.x + Math.cos(b.phase) * b.radius, y + Math.sin(b.phase * 3) * 3, core.z + Math.sin(b.phase) * b.radius);
      b.b.rotation.set(0, -b.phase, 0.35);
      const flap = Math.sin(time * 9 + b.phase * 7) * 0.5;
      b.l.rotation.z = flap; b.r.rotation.z = -flap;
    }
    // wind streaks follow the local air: they drift downwind and rise in lift or fall in sink
    const arr = this.streakPos;
    for (let i = 0; i < this.streakSeeds.length; i++) {
      const s = this.streakSeeds[i];
      s.life -= dt;
      if (s.life <= 0 || Math.abs(s.x - plane.x) > 160 || Math.abs(s.z - plane.z) > 160 || Math.abs(s.y - plane.y) > 90) {
        s.x = plane.x + (this.rng() - 0.5) * 300; s.y = plane.y + (this.rng() - 0.5) * 140; s.z = plane.z + (this.rng() - 0.5) * 300;
        s.life = 1 + this.rng() * 2;
      }
      let w = 0;
      for (const t of this.air.thermals) w += this.air.thermalLift(t, s.x, s.y, s.z);
      w += plane.netto * 0.4;
      const vx = this.air.wind.x, vz = this.air.wind.z;
      s.x += vx * dt; s.y += w * dt; s.z += vz * dt;
      const k = 0.45;
      arr[i * 6] = s.x; arr[i * 6 + 1] = s.y; arr[i * 6 + 2] = s.z;
      arr[i * 6 + 3] = s.x - (vx + 4) * k; arr[i * 6 + 4] = s.y - w * k * 2.5; arr[i * 6 + 5] = s.z - (vz + 4) * k;
    }
    this.streaks.geometry.attributes.position.needsUpdate = true;

    // storms: drift, rain near them, lightning
    let rainAmount = 0;
    for (const st of this.storms) {
      st.g.position.set(st.s.x, 0, st.s.z);
      const d = Math.hypot(plane.x - st.s.x, plane.z - st.s.z) / st.s.radius;
      rainAmount = Math.max(rainAmount, 1 - Math.min(1, Math.max(0, d - 0.6) / 1.2));
      if (d < 6 && this.rng() < dt * 0.35) this.strike(st.s);
    }
    this.rain.material.opacity = rainAmount * 0.55;
    if (rainAmount > 0.01) {
      const r = this.rainPos;
      this.rainDrops.forEach((p, i) => {
        p.y -= 34 * dt; p.x += this.air.wind.x * dt; p.z += this.air.wind.z * dt;
        if (p.y < -60 || Math.abs(p.x) > 120 || Math.abs(p.z) > 120) { p.y = 80 + this.rng() * 40; p.x = (this.rng() - 0.5) * 240; p.z = (this.rng() - 0.5) * 240; }
        const x = plane.x + p.x, y = plane.y + p.y, z = plane.z + p.z;
        r[i * 6] = x; r[i * 6 + 1] = y; r[i * 6 + 2] = z;
        r[i * 6 + 3] = x - this.air.wind.x * 0.06; r[i * 6 + 4] = y + 3.5; r[i * 6 + 5] = z - this.air.wind.z * 0.06;
      });
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (this.bolt) { this.boltLife -= dt; if (this.boltLife <= 0) this.clearBolt(); }
    this.flash = Math.max(0, this.flash - dt * 4);

    // debris and dust
    for (const d of this.debris) {
      if (d.rest) continue;
      d.vy -= 9.81 * dt;
      d.mesh.position.x += d.vx * dt; d.mesh.position.y += d.vy * dt; d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.spin.x * dt; d.mesh.rotation.y += d.spin.y * dt; d.mesh.rotation.z += d.spin.z * dt;
      const g = this.land.heightAt(d.mesh.position.x, d.mesh.position.z) + 0.2;
      if (d.mesh.position.y < g) { d.mesh.position.y = g; d.vy *= -0.3; d.vx *= 0.5; d.vz *= 0.5; d.spin.multiplyScalar(0.5); if (Math.abs(d.vy) < 1) d.rest = true; }
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const p = this.dust[i];
      p.life -= dt;
      p.s.scale.multiplyScalar(1 + dt * 0.8);
      p.s.position.y += p.vy * dt;
      p.s.material.opacity = Math.max(0, p.life / 1.6) * 0.6;
      if (p.life <= 0) { this.group.remove(p.s); this.dust.splice(i, 1); }
    }
  }

  dispose() { this.scene.remove(this.group); }
}
