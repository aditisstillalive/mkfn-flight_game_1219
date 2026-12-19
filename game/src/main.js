// Thermal — boot, renderer, the game's states (title, flying, paused, debrief) and the frame loop.
import * as THREE from '../vendor/three.min.js';
import { MISSIONS } from './missions.js';
import { MissionRun, autopilot } from './missionRun.js';
import { ChaseCamera } from './chaseCamera.js';
import { PilotInput } from './input.js';
import { FlightHud } from './hud.js';
import { drawTitle, drawPause, drawDebrief } from './screens.js';
import { CockpitAudio } from './audio.js';
import { SHOTS } from './shots.js';
import { KEYS } from './config.js';

const view = document.getElementById('view');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 40000);
const chase = new ChaseCamera(camera);
const hud = new FlightHud(hudCanvas);
const input = new PilotInput(hudCanvas);
const audio = new CockpitAudio();

const game = { state: 'title', selected: 3, run: null, regions: [] };

function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  hud.resize(w, h, dpr);
}
addEventListener('resize', resize);
resize();

function loadMission(index, { attract = false } = {}) {
  if (game.run) game.run.dispose();
  game.selected = index;
  const run = new MissionRun(MISSIONS[index], index);
  run.attract = attract;
  run.terrain.radius = attract ? 3 : 4;
  run.terrain.fill(run.plane.x, run.plane.z);
  chase.mode = 'chase';
  chase.snap();
  game.run = run;
  status.textContent = attract ? `Mission ${index + 1}: ${run.def.title}` : `Flying ${run.def.title}. ${run.def.brief}`;
  return run;
}

function startFlight(index) {
  loadMission(index);
  game.state = 'flying';
  audio.start();
}

function act(action, index) {
  if (action === 'select') { if (index !== game.selected) loadMission(index, { attract: true }); }
  if (action === 'fly') startFlight(game.selected);
  if (action === 'retry') startFlight(game.selected);
  if (action === 'next') startFlight((game.selected + 1) % MISSIONS.length);
  if (action === 'menu') { loadMission(game.selected, { attract: true }); game.state = 'title'; input.releasePointer(); }
}

function handleKeys() {
  const st = game.state;
  if (st === 'title') {
    for (let i = 0; i < MISSIONS.length; i++) if (input.hit([`Digit${i + 1}`, `Numpad${i + 1}`])) act('select', i);
    if (input.hit(['ArrowDown'])) act('select', (game.selected + 1) % MISSIONS.length);
    if (input.hit(['ArrowUp'])) act('select', (game.selected + MISSIONS.length - 1) % MISSIONS.length);
    if (input.hit(KEYS.confirm) || input.hit(['Space'])) act('fly');
  } else if (st === 'flying') {
    if (input.hit(KEYS.pause)) { game.state = 'paused'; input.releasePointer(); }
    if (input.hit(KEYS.camera)) chase.cycle();
    if (input.hit(KEYS.restart)) act('retry');
    if (input.hit(['KeyM'])) audio.muted = !audio.muted;
    if (input.hit(['Mouse0']) && !document.pointerLockElement) input.capturePointer();
  } else if (st === 'paused') {
    if (input.hit(KEYS.pause)) game.state = 'flying';
    if (input.hit(KEYS.restart)) act('retry');
    if (input.hit(['KeyM'])) act('menu');
  } else if (st === 'debrief') {
    if (input.hit(KEYS.restart)) act('retry');
    if (input.hit(['KeyN']) || input.hit(KEYS.confirm)) act('next');
    if (input.hit(['KeyM'])) act('menu');
  }
}

hudCanvas.addEventListener('click', (e) => {
  audio.start();
  for (const r of game.regions) {
    if (e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h) { act(r.action, r.index); return; }
  }
});

function frame(dt) {
  const run = game.run;
  handleKeys();
  if (game.state === 'title') {
    run.tick(dt, autopilot(run.plane, 0.5, 27), null);
    if (run.result || run.plane.y - run.land.heightAt(run.plane.x, run.plane.z) < 120) loadMission(game.selected, { attract: true });
  } else if (game.state === 'flying') {
    run.tick(dt, input.controls(dt), audio);
    if (run.result) { game.state = 'debrief'; input.releasePointer(); status.textContent = `${run.result.outcome}: ${run.result.reason}. Score ${run.result.score}.`; }
  } else if (game.state === 'debrief') {
    run.tick(dt, { pitch: 0, roll: 0, brake: 0, wheelBrake: true }, null);
  }
  render(dt);
  audio.update(dt, run.plane, game.state === 'flying');
  input.endFrame();
}

function render(dt) {
  const run = game.run;
  chase.update(dt, run.plane, run.land);
  run.present(dt, camera);
  camera.updateMatrixWorld();
  renderer.render(run.scene, camera);
  hud.clear();
  const g = hud.g;
  if (game.state === 'title') {
    game.regions = drawTitle(g, hud.w, hud.h, game.selected);
  } else {
    hud.draw(run, camera, { night: run.sky.night });
    if (game.state === 'paused') game.regions = drawPause(g, hud.w, hud.h);
    else if (game.state === 'debrief') game.regions = drawDebrief(g, hud.w, hud.h, run);
    else game.regions = [];
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frame(dt);
  requestAnimationFrame(loop);
}

/** Screenshot mode: stage a scene, fly it for a few seconds at a fixed step, draw one frame and stop. */
function runShot(name) {
  const shot = SHOTS[name];
  const run = loadMission(shot.mission);
  game.state = 'flying';
  shot.stage(run);
  run.sky.setTime(run.hours, run.def.sunAz);
  chase.framing = shot.framing ?? null;
  chase.snap();
  const step = 1 / 30;
  for (let t = 0; t < shot.settle; t += step) {
    run.tick(step, shot.fly(run), null);
    chase.update(step, run.plane, run.land);
    run.present(step, camera);
  }
  run.terrain.fill(run.plane.x, run.plane.z);
  shot.finally?.(run);
  const hold = () => { render(0); requestAnimationFrame(hold); };   // keep presenting the frozen moment
  hold();
  document.body.dataset.shotReady = '1';
}

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
if (shotName && SHOTS[shotName]) runShot(shotName);
else {
  loadMission(game.selected, { attract: true });
  requestAnimationFrame(loop);
}
