// Tuning constants for Thermal: the sailplane, the air, the world and the controls. Units are SI (m, s, m/s).
export const G = 9.81;

/** The sailplane: a 15 m class glider. The polar gives still-air sink (m/s) at airspeed v (m/s). */
export const SAILPLANE = {
  name: 'TH-15 Kestrel',
  span: 15,
  stallSpeed: 19.5,      // m/s (70 km/h) clean, no ballast
  vne: 69,               // m/s (250 km/h) never-exceed speed
  maneuverG: 5.3,        // load factor where the airframe starts to take damage
  polar: { a: 0.00118, b: -0.0545, c: 1.18 },  // sink = a v^2 + b v + c  -> best L/D ~ 42 at 26 m/s
  rollRate: 1.35,        // rad/s at full stick, scaled by dynamic pressure
  pitchRate: 0.6,
  brakeSinkFactor: 3.2,  // full airbrakes multiply the sink rate by (1 + factor)
  ballastMax: 120,       // litres of water ballast
  ballastDumpRate: 8,    // litres per second
  wheelBrake: 2.6,       // m/s^2 on the ground
};

export const WORLD = {
  chunkSize: 800,        // metres per terrain chunk edge
  chunkSegments: 40,     // quads per chunk edge
  viewChunks: 4,         // chunks streamed each side of the glider
  seaLevel: 0,
  fogNear: 1800,
  fogFar: 7200,
};

/** Keyboard bindings, also listed on the title screen. */
export const KEYS = {
  pitchDown: ['KeyW', 'ArrowUp'],
  pitchUp: ['KeyS', 'ArrowDown'],
  rollLeft: ['KeyA', 'ArrowLeft'],
  rollRight: ['KeyD', 'ArrowRight'],
  brakeMore: ['KeyE', 'Equal', 'NumpadAdd'],
  brakeLess: ['KeyQ', 'Minus', 'NumpadSubtract'],
  dumpBallast: ['KeyB'],
  wheelBrake: ['Space'],
  camera: ['KeyC'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
  confirm: ['Enter'],
};

export const KMH = 3.6;
export const SCORE = { perKm: 100, ring: 250, landing: 1000, greaser: 500, damagePenalty: 10 };
