// The camera: a damped chase view that leans gently with the bank but never fights the pilot,
// a far chase, a cockpit view, a low landing view on the ground, and a slow orbit of a crash site.
import * as THREE from '../vendor/three.min.js';
import { lerp, clamp } from './noise.js';

export const CAMERA_MODES = ['chase', 'far', 'cockpit'];

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'chase';
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.heading = 0;
    this.roll = 0;
    this.orbit = 0;
    this.initialised = false;
    this.framing = null;   // optional {back, up, side, lookAhead, rollFollow} for staged shots
  }

  cycle() { this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length]; }

  snap() { this.initialised = false; }

  update(dt, plane, land) {
    const cam = this.camera;
    if (plane.crashed) {
      this.orbit += dt * 0.25;
      const c = plane.crashed;
      const tx = c.x + Math.sin(this.orbit) * 38, tz = c.z + Math.cos(this.orbit) * 38;
      this.pos.lerp(new THREE.Vector3(tx, Math.max(c.y + 14, land.heightAt(tx, tz) + 6), tz), clamp(dt * 1.5, 0, 1));
      cam.position.copy(this.pos);
      cam.up.set(0, 1, 0);
      cam.lookAt(c.x, c.y, c.z);
      return;
    }
    // heading follows the aircraft with a little lag, so turns read without the view swinging
    let dh = plane.heading - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading += dh * clamp(dt * 2.2, 0, 1);
    if (!this.initialised) { this.heading = plane.heading; }
    const fwd = new THREE.Vector3(Math.sin(this.heading), 0, -Math.cos(this.heading));
    const P = new THREE.Vector3(plane.x, plane.y, plane.z);
    let back = 22, up = 5.2, lookAhead = 40, rollFollow = 0.35, side = 0;
    if (this.mode === 'far') { back = 70; up = 18; lookAhead = 60; rollFollow = 0.15; }
    if (this.framing && this.mode === 'chase') ({ back = back, up = up, lookAhead = lookAhead, rollFollow = rollFollow, side = side } = this.framing);
    if (plane.onGround) { back = 20; up = 4; rollFollow = 0; }
    if (this.mode === 'cockpit') {
      const fwd3 = new THREE.Vector3(Math.sin(plane.heading) * Math.cos(plane.pitch), Math.sin(plane.pitch), -Math.cos(plane.heading) * Math.cos(plane.pitch));
      cam.position.copy(P).addScaledVector(fwd3, -1.1).add(new THREE.Vector3(0, 0.55, 0));
      cam.up.set(Math.cos(plane.heading) * Math.sin(plane.bank), Math.cos(plane.bank), Math.sin(plane.heading) * Math.sin(plane.bank));
      cam.lookAt(cam.position.clone().addScaledVector(fwd3, 100));
      this.initialised = false;
      return;
    }
    const right = new THREE.Vector3(Math.cos(this.heading), 0, Math.sin(this.heading));
    const target = P.clone().addScaledVector(fwd, -back).addScaledVector(right, side).add(new THREE.Vector3(0, up - plane.vy * 0.25, 0));
    const ground = land.heightAt(target.x, target.z) + 3;
    if (target.y < ground) target.y = ground;
    if (!this.initialised) { this.pos.copy(target); this.initialised = true; }
    this.pos.lerp(target, clamp(dt * 4, 0, 1));
    const look = P.clone().addScaledVector(fwd, lookAhead).add(new THREE.Vector3(0, 2 + plane.vy * 0.4, 0));
    cam.position.copy(this.pos);
    this.roll = lerp(this.roll, plane.bank * rollFollow, clamp(dt * 3, 0, 1));
    cam.up.set(Math.cos(this.heading) * Math.sin(this.roll), Math.cos(this.roll), Math.sin(this.heading) * Math.sin(this.roll));
    cam.lookAt(look);
  }
}
