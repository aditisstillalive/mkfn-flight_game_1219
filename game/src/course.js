// The course a mission is flown on: the landing strip (painted markings, edge and approach lights),
// the target rings with their passage test, a windsock, and the obstacle test for towers and buildings.
import * as THREE from '../vendor/three.min.js';

function runwayTexture(lengthM, number, grass) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 2048;
  const g = c.getContext('2d');
  g.fillStyle = grass ? '#6e8c48' : '#3b3d40';
  g.fillRect(0, 0, 128, 2048);
  for (let i = 0; i < 2600; i++) {   // weathering
    g.fillStyle = grass ? `rgba(${90 + Math.random() * 60},${120 + Math.random() * 50},60,0.35)` : `rgba(${60 + Math.random() * 40},${60 + Math.random() * 40},${64 + Math.random() * 40},0.3)`;
    g.fillRect(Math.random() * 128, Math.random() * 2048, 2, 3 + Math.random() * 8);
  }
  g.fillStyle = grass ? '#f4f1e4' : '#ecebe6';
  const pxPerM = 2048 / lengthM;
  for (const end of [0, 1]) {
    g.save();
    if (end) { g.translate(128, 2048); g.rotate(Math.PI); }
    const kl = 64 * pxPerM;
    for (let k = 0; k < 8; k++) g.fillRect(8 + k * 14.5, 10, 8, kl);   // threshold piano keys
    g.font = 'bold 44px Arial, sans-serif'; g.textAlign = 'center';
    const n = end ? number : ((number + 18 - 1) % 36) + 1;   // the approach end (canvas bottom) carries the runway's own number
    g.save(); g.translate(64, kl + 24); g.rotate(Math.PI); g.fillText(String(n).padStart(2, '0'), 0, 0); g.restore();
    g.fillRect(20, kl + 80, 20, 60 * pxPerM); g.fillRect(88, kl + 80, 20, 60 * pxPerM);   // aiming point blocks
    g.restore();
  }
  for (let y = 260; y < 1790; y += 60) g.fillRect(61, y, 6, 34);   // centre line
  g.fillRect(2, 0, 4, 2048); g.fillRect(122, 0, 4, 2048);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function glowSprite(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.25, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A field of point lights (runway edges, approach bars, city windows) drawn as additive sprites. */
export function makeLightField(points, color, size) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const mat = new THREE.PointsMaterial({ size, map: glowSprite(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, sizeAttenuation: true, fog: false });
  return new THREE.Points(geo, mat);
}

export class Course {
  constructor(scene, land, mission) {
    this.scene = scene;
    this.land = land;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.rings = [];
    this.nextRing = 0;
    this.obstacles = [];
    const rw = mission.runway;
    this.runway = rw;
    this.buildRunway(rw, mission.grassStrip);
    this.buildWindsock(rw);
    for (const r of mission.rings) this.addRing(r);
  }

  /** Runway frame helpers: along/across distances of a point from the strip centre. */
  runwayLocal(x, z) {
    const rw = this.runway, c = Math.cos(rw.heading), s = Math.sin(rw.heading);
    const dx = x - rw.x, dz = z - rw.z;
    return { along: dx * s - dz * c, across: dx * c + dz * s };
  }

  onRunway(x, z) {
    const { along, across } = this.runwayLocal(x, z);
    return Math.abs(along) < this.runway.length / 2 + 15 && Math.abs(across) < this.runway.width / 2 + 6;
  }

  /** Lined up on the approach: inside a funnel off the touchdown end, pointing down the strip. */
  onFinal(x, z, heading) {
    const { along, across } = this.runwayLocal(x, z), rw = this.runway;
    const dh = Math.abs(Math.atan2(Math.sin(heading - rw.heading), Math.cos(heading - rw.heading)));
    return along > -rw.length / 2 - 1600 && along < rw.length / 2 && Math.abs(across) < rw.width + 40 + Math.max(0, -along - rw.length / 2) * 0.12 && dh < 0.5;
  }

  buildRunway(rw, grass) {
    const geo = new THREE.PlaneGeometry(rw.width, rw.length);
    geo.rotateX(-Math.PI / 2);
    const num = Math.round(((rw.heading * 180) / Math.PI) / 10) % 36 || 36;
    const mat = new THREE.MeshLambertMaterial({ map: runwayTexture(rw.length, num, grass), polygonOffset: true, polygonOffsetFactor: -4 });
    const strip = new THREE.Mesh(geo, mat);
    strip.position.set(rw.x, rw.elev + 0.12, rw.z);
    strip.rotation.y = -rw.heading;
    strip.receiveShadow = true;
    this.group.add(strip);
    this.number = num;

    // edge lights, threshold bars and an approach light line before the landing threshold
    const pts = [], c = Math.cos(rw.heading), s = Math.sin(rw.heading);
    const P = (along, across, up = 0.6) => pts.push(rw.x + s * along + c * across, rw.elev + up, rw.z - c * along + s * across);
    for (let a = -rw.length / 2; a <= rw.length / 2; a += 45) { P(a, -rw.width / 2 - 2); P(a, rw.width / 2 + 2); }
    const appr = [];
    const A = (along, across, up) => appr.push(rw.x + s * along + c * across, rw.elev + up, rw.z - c * along + s * across);
    for (let d = 30; d <= 450; d += 30) { A(-rw.length / 2 - d, 0, 1.5 + d * 0.01); if (d % 150 === 0) for (let k = -4; k <= 4; k++) A(-rw.length / 2 - d, k * 4, 1.5 + d * 0.01); }
    for (let k = -6; k <= 6; k++) A(-rw.length / 2 - 2, k * 2.4, 0.6);
    this.edgeLights = makeLightField(pts, '#ffe9a8', 7);
    this.approachLights = makeLightField(appr, '#fff2d0', 9);
    this.group.add(this.edgeLights, this.approachLights);
    // arrivals fly along the runway heading (toward +along) and touch down past the -along threshold
    this.threshold = { x: rw.x - s * rw.length / 2, z: rw.z + c * rw.length / 2 };
  }

  buildWindsock(rw) {
    const c = Math.cos(rw.heading), s = Math.sin(rw.heading);
    const x = rw.x + c * (rw.width / 2 + 30) + s * (rw.length * 0.3), z = rw.z + s * (rw.width / 2 + 30) - c * (rw.length * 0.3);
    const y = this.land.heightAt(x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 8, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd }));
    pole.position.set(x, y + 4, z);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.7, 4, 10, 1, true), new THREE.MeshLambertMaterial({ color: 0xff6a1a, side: THREE.DoubleSide }));
    sock.position.set(x, y + 7.6, z);
    this.sock = sock;
    this.group.add(pole, sock);
  }

  setWind(wind) {
    if (!this.sock) return;
    const ang = Math.atan2(wind.x, -wind.z);
    this.sock.rotation.set(0, 0, 0);
    this.sock.rotation.order = 'YXZ';
    this.sock.rotation.y = -ang;
    this.sock.rotation.x = -Math.PI / 2 + 0.25;
  }

  addRing({ x, y, z, heading, radius = 28 }) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.95, fog: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.4, 10, 48), mat);
    ring.position.set(x, y, z);
    ring.rotation.y = -heading;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 4.5, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    ring.add(halo);
    this.group.add(ring);
    this.rings.push({ x, y, z, heading, radius, mesh: ring, passed: false });
  }

  /** Did the segment (a -> b) fly through the next ring? Marks it and returns true once. */
  checkRing(ax, ay, az, bx, by, bz) {
    const r = this.rings[this.nextRing];
    if (!r) return false;
    const nx = Math.sin(r.heading), nz = -Math.cos(r.heading);
    const da = (ax - r.x) * nx + (az - r.z) * nz, db = (bx - r.x) * nx + (bz - r.z) * nz;
    if (da > 0 || db < 0) return false;   // must cross the ring's plane going forward
    const t = da / (da - db);
    const px = ax + (bx - ax) * t, py = ay + (by - ay) * t, pz = az + (bz - az) * t;
    if (Math.hypot(px - r.x, py - r.y, pz - r.z) > r.radius) return false;
    r.passed = true;
    r.mesh.material.color.set(0x5dff8a);
    r.mesh.material.opacity = 0.35;
    this.nextRing++;
    return true;
  }

  /** Highlight the next ring with a pulse. */
  update(time) {
    this.rings.forEach((r, i) => {
      const next = i === this.nextRing;
      const s = next ? 1 + Math.sin(time * 4) * 0.04 : 1;
      r.mesh.scale.setScalar(s);
      if (!r.passed) r.mesh.material.color.set(next ? 0xffc23a : 0xd8a040);
    });
  }

  setNight(night) {
    this.edgeLights.visible = this.approachLights.visible = night > 0.2 || this.alwaysLit;
  }

  obstacleAt(x, y, z) {
    for (const o of this.obstacles) {
      if (Math.abs(x - o.x) < o.hw && Math.abs(z - o.z) < o.hd && y < o.top && y > o.bottom) return o.name;
    }
    return null;
  }

  dispose() { this.scene.remove(this.group); }
}
