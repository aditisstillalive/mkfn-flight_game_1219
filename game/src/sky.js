// Sky and the day-night cycle: a gradient dome with sun, glow and stars, painted ridgeline backdrops
// for the far horizon, and sun/ambient lights and fog that follow the time of day.
import * as THREE from '../vendor/three.min.js';
import { clamp, lerp, smoothstep, makeRng } from './noise.js';

// palette keyframes by sun elevation (degrees)
const KEYS = [
  { e: -18, top: '#050a1e', hor: '#18223f', fog: '#141c34', sun: '#3a4a7a', sunI: 0.0, amb: 0.22, ambCol: '#5a6aa0' },
  { e: -5, top: '#1c2650', hor: '#7a5a78', fog: '#5a4a68', sun: '#ff8a5a', sunI: 0.15, amb: 0.32, ambCol: '#8a7aa0' },
  { e: 3, top: '#34508c', hor: '#ff9a52', fog: '#e09a72', sun: '#ffa060', sunI: 1.15, amb: 0.45, ambCol: '#c09080' },
  { e: 12, top: '#3d6cb2', hor: '#f4c896', fog: '#d9c2a2', sun: '#ffd2a0', sunI: 1.5, amb: 0.55, ambCol: '#b0b4c0' },
  { e: 35, top: '#3a78c6', hor: '#b9d6ee', fog: '#bcd3e6', sun: '#fff4e2', sunI: 1.75, amb: 0.62, ambCol: '#c4d4e8' },
];

function paletteAt(elev) {
  let i = 0;
  while (i < KEYS.length - 2 && elev > KEYS[i + 1].e) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = clamp((elev - a.e) / (b.e - a.e), 0, 1);
  const mix = (k) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  return { top: mix('top'), hor: mix('hor'), fog: mix('fog'), sun: mix('sun'), sunI: lerp(a.sunI, b.sunI, t), amb: lerp(a.amb, b.amb, t), ambCol: mix('ambCol') };
}

const SKY_VERT = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FRAG = `
uniform vec3 top; uniform vec3 hor; uniform vec3 sunCol; uniform vec3 sunDir; uniform float night;
varying vec3 vDir;
float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(hor, top, pow(h, 0.45));
  col = mix(col, hor * 0.85, smoothstep(0.0, -0.25, d.y));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 40.0) * 0.35 + pow(s, 6.0) * 0.18);
  if (night > 0.0) {
    vec3 cell = floor(d * 380.0);
    float st = step(0.9975, hash(cell)) * smoothstep(0.02, 0.25, d.y);
    col += vec3(st) * night * 0.9;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/** Paint one layer of far ridgelines onto a canvas (a 360-degree strip). */
function paintRidgeStrip(colors, seed, night) {
  const W = 2048, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rng = makeRng(seed);
  colors.forEach((col, layer) => {
    const base = H * (0.5 + layer * 0.14), amp = H * (0.38 - layer * 0.08);
    const ph = [rng() * 6, rng() * 6, rng() * 6];
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      const u = (x / W) * Math.PI * 2;
      const y = base - amp * (0.5 * Math.abs(Math.sin(u * (3 + layer) + ph[0])) + 0.3 * Math.sin(u * (11 + layer * 3) + ph[1]) ** 2 + 0.2 * Math.sin(u * 29 + ph[2]) ** 2);
      g.lineTo(x, y);
    }
    g.lineTo(W, H);
    g.closePath();
    const grad = g.createLinearGradient(0, base - amp, 0, H);
    grad.addColorStop(0, col);
    grad.addColorStop(1, night ? '#0a0f1e' : col);
    g.fillStyle = grad;
    g.globalAlpha = 0.9;
    g.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export class SkySystem {
  constructor(scene, biome) {
    this.scene = scene;
    this.uniforms = {
      top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 },
    };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    this.backdrop = new THREE.Mesh(
      new THREE.CylinderGeometry(15000, 15000, 3400, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: paintRidgeStrip(biome.backdrop, biome.seed, biome.id === 'city'), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    this.backdrop.renderOrder = -9;
    scene.add(this.backdrop);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.6);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 3000;
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.Fog(0xffffff, 1800, 7200);
    this.hours = 12;
    this.sunElev = 30;
    this.night = 0;
  }

  /** Set the clock (hours 0..24) and refresh every colour that follows it. */
  setTime(hours, headingOfSun = 250) {
    this.hours = ((hours % 24) + 24) % 24;
    const elev = Math.sin(((this.hours - 6) / 12) * Math.PI) * 62;
    this.sunElev = elev;
    const pal = paletteAt(elev);
    const az = (headingOfSun * Math.PI) / 180, el = (Math.max(elev, -30) * Math.PI) / 180;
    this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    this.uniforms.top.value.copy(pal.top);
    this.uniforms.hor.value.copy(pal.hor);
    this.uniforms.sunCol.value.copy(pal.sun).multiplyScalar(elev > -6 ? 1 : 0.3);
    this.uniforms.sunDir.value.copy(this.sunDir);
    this.night = 1 - smoothstep(-10, 2, elev);
    this.uniforms.night.value = this.night;
    this.scene.fog.color.copy(pal.fog);
    this.scene.fog.near = 1800 - this.night * 1000; this.scene.fog.far = 7200 - this.night * 3800;
    this.hemi.color.copy(pal.ambCol);
    this.hemi.groundColor.copy(pal.fog).multiplyScalar(0.45);
    this.hemi.intensity = this.baseHemi = pal.amb * 1.6;
    this.sun.color.copy(pal.sun);
    this.sun.intensity = elev > -4 ? pal.sunI : 0.35;
    if (elev <= -4) this.sun.color.set('#8ea2d8');   // moonlight
    this.backdrop.material.color.copy(pal.fog).multiplyScalar(0.92).lerp(pal.top, 0.15);   // distant ranges sit in the haze
    this.palette = pal;
  }

  /** Keep dome, backdrop and the shadow frustum centred on the camera/glider. */
  follow(camera, target) {
    this.dome.position.copy(camera.position);
    this.backdrop.position.set(camera.position.x, 900, camera.position.z);
    const d = this.sunElev > -4 ? this.sunDir : new THREE.Vector3(-0.3, 0.8, 0.4).normalize();
    this.sun.position.set(target.x + d.x * 600, target.y + d.y * 600, target.z + d.z * 600);
    this.sun.target.position.set(target.x, target.y, target.z);
  }
}
