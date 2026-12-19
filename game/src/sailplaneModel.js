// The TH-15 Kestrel sailplane model, built from parts at real scale (15 m span, nose toward -z),
// with moving ailerons, elevator, rudder and airbrake paddles so the controls show on the aircraft.
import * as THREE from '../vendor/three.min.js';

/** A tapered wing panel from root (x=0) to tip (x=span*side), with sweep and dihedral. */
function wingPanelGeometry(rootChord, tipChord, span, side, dihedral, rootThick, tipThick, sweep = 0.12) {
  const geo = new THREE.BufferGeometry();
  const segs = 6, pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const chord = rootChord + (tipChord - rootChord) * Math.pow(t, 1.15);
    const thick = rootThick + (tipThick - rootThick) * t;
    const x = side * span * t, y = Math.sin(dihedral) * span * t + 0.06 * t * t * span / 7.5;
    const lead = -chord * 0.35 + sweep * t, trail = chord * 0.65 + sweep * t;
    // 4-point airfoil section: leading edge, upper crest, trailing edge, lower
    pos.push(x, y, lead, x, y + thick, lead + chord * 0.28, x, y, trail, x, y - thick * 0.35, lead + chord * 0.3);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 4, b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      if (side > 0) idx.push(a + k, a + k2, b + k, a + k2, b + k2, b + k);
      else idx.push(a + k, b + k, a + k2, a + k2, b + k, b + k2);
    }
  }
  const tip = segs * 4;
  if (side > 0) idx.push(tip, tip + 1, tip + 2, tip, tip + 2, tip + 3); else idx.push(tip, tip + 2, tip + 1, tip, tip + 3, tip + 2);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function decalTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
  g.fillStyle = fg; g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build the sailplane. ghost=true gives the translucent best-run ghost. */
export function buildSailplane({ ghost = false } = {}) {
  const group = new THREE.Group();
  const white = ghost
    ? new THREE.MeshBasicMaterial({ color: 0x9fe7ff, transparent: true, opacity: 0.32, depthWrite: false })
    : new THREE.MeshPhongMaterial({ color: 0xf6f4ee, specular: 0x666666, shininess: 70 });
  const red = ghost ? white : new THREE.MeshPhongMaterial({ color: 0xd8362a, specular: 0x444444, shininess: 50 });
  const glass = ghost ? white : new THREE.MeshPhongMaterial({ color: 0x1b2a3c, specular: 0xbfd8ff, shininess: 140, transparent: true, opacity: 0.88 });
  const dark = ghost ? white : new THREE.MeshLambertMaterial({ color: 0x2a2a2e });

  // fuselage: a lathe pod tapering into the tail boom
  const prof = [[0, 0], [0.24, -0.25], [0.38, -0.7], [0.45, -1.4], [0.45, -2.2], [0.38, -2.9], [0.24, -3.6], [0.15, -4.8], [0.11, -6.2], [0.08, -7.1], [0.02, -7.25]];
  const fus = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20);
  fus.rotateX(-Math.PI / 2);
  fus.translate(0, 0, -2.6);
  group.add(new THREE.Mesh(fus, white));

  // canopy and pilot
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.scale.set(0.36, 0.34, 1.15);
  canopy.position.set(0, 0.2, -1.45);
  group.add(canopy);
  if (!ghost) {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshPhongMaterial({ color: 0xe8b03a, shininess: 60 }));
    helmet.position.set(0, 0.38, -1.05);
    group.add(helmet);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, -0.48, -0.6);
    group.add(wheel);
  }

  // wings: tapered panels with dihedral, red tips, winglets
  const parts = { ailerons: [], brakes: [] };
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingPanelGeometry(1.05, 0.42, 7.5, side, 0.045, 0.13, 0.04), white);
    wing.position.set(0, 0.12, -0.45);
    group.add(wing);
    const tipBand = new THREE.Mesh(wingPanelGeometry(0.5, 0.42, 1.2, side, 0.045, 0.06, 0.04, 0.03), red);
    tipBand.position.set(side * 6.3, 0.12 + 0.045 * 6.3 + 0.05, -0.45 + 0.09);
    tipBand.scale.set(1, 1.05, 1.03);
    group.add(tipBand);
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.36), red);
    winglet.position.set(side * 7.5, 0.12 + 0.045 * 7.5 + 0.55, -0.3);
    winglet.rotation.z = -side * 0.2;
    group.add(winglet);
    // aileron: hinged along the outer trailing edge
    const hinge = new THREE.Group();
    hinge.position.set(side * 5.0, 0.12 + 0.045 * 5 + 0.08, -0.45 + 0.36);
    const ail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, 0.16), white);
    ail.position.set(side * 0.3, 0, 0.08);
    hinge.add(ail);
    group.add(hinge);
    parts.ailerons.push({ hinge, side });
    // airbrake paddles: rise from the upper surface when the brake lever is pulled
    const brake = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.12), dark);
    brake.position.set(side * 2.4, 0.12 + 0.045 * 2.4 + 0.12, -0.38);
    group.add(brake);
    parts.brakes.push(brake);
  }

  // T-tail: fin with rudder, stabiliser with elevator on top
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(0.95, 0); finShape.lineTo(0.75, 1.25); finShape.lineTo(0.25, 1.25); finShape.closePath();
  const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finShape, { depth: 0.05, bevelEnabled: false }), white);
  fin.rotation.y = -Math.PI / 2;
  fin.position.set(0.025, 0.05, 3.55);
  group.add(fin);
  const rudderHinge = new THREE.Group();
  rudderHinge.position.set(0, 0.05, 4.5);
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.32), red);
  rudder.position.set(0, 0.62, 0.15);
  rudderHinge.add(rudder);
  group.add(rudderHinge);
  parts.rudder = rudderHinge;
  const stab = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.04, 0.55), white);
  stab.position.set(0, 1.32, 4.15);
  group.add(stab);
  const elevHinge = new THREE.Group();
  elevHinge.position.set(0, 1.32, 4.43);
  const elev = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, 0.22), red);
  elev.position.set(0, 0, 0.11);
  elevHinge.add(elev);
  group.add(elevHinge);
  parts.elevator = elevHinge;

  if (!ghost) {
    const reg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshBasicMaterial({ map: decalTexture('TH-15', '#f6f4ee', '#c22e24') }));
    reg.position.set(0.24, 0.02, 1.0);
    reg.rotation.y = Math.PI / 2;
    group.add(reg);
    const reg2 = reg.clone();
    reg2.position.x = -0.24; reg2.rotation.y = -Math.PI / 2;
    group.add(reg2);
    group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }
  return { group, parts };
}

/** Pose the model from the flight state and the pilot's control inputs. */
export function poseSailplane(model, plane, ctl) {
  const g = model.group;
  g.position.set(plane.x, plane.y, plane.z);
  g.rotation.order = 'YXZ';
  g.rotation.set(plane.pitch, -plane.heading, -plane.bank);
  const p = model.parts;
  for (const a of p.ailerons) a.hinge.rotation.x = (ctl?.roll ?? 0) * 0.35 * a.side;
  if (p.elevator) p.elevator.rotation.x = -(ctl?.pitch ?? 0) * 0.4;
  if (p.rudder) p.rudder.rotation.y = -(ctl?.roll ?? 0) * 0.25;
  for (const b of p.brakes) { b.scale.y = 1 + plane.brake * 14; b.position.y = 0.12 + 0.045 * 2.4 + 0.12 + plane.brake * 0.12; }
}
