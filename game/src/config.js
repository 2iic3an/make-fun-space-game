// STARFALL — Deep Range Survey. Tuning, palette and names in one place.
// Logical playfield: a 1280x720 view into a 6000x6000 star system.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { radius: 3000, starRadius: 240, heatRadius: 430 };
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  accel: 300,          // px/s^2
  boostAccel: 520,
  maxSpeed: 330,
  boostSpeed: 500,
  drag: 0.35,          // 1/s velocity damping
  brake: 420,          // px/s^2
  fuelMax: 100,
  hullMax: 100,
  thrustDrain: 1.05,   // fuel/s at full thrust
  boostDrain: 2.6,
  idleDrain: 0.05,
};

export const MISSION = {
  anomalies: 5,
  surveyRange: 170,
  surveySpeedMax: 70,   // must be slower than this to survey
  surveySeconds: 3.0,
  dockRange: 150,
  dockSpeedMax: 55,
  mineRange: 90,
  mineSpeedMax: 90,
  mineRate: 1.6,        // ore per second
  orePrice: 12,         // credits per ore
  repairPrice: 0.4,     // credits per hull point
  fuelPrice: 0.25,      // credits per fuel point
  startCredits: 40,
};

export const PLANETS = [
  { name: 'Veyr',    type: 'Molten world',   orbit: 640,  size: 46, speed: 0.055, color: '#e8632c', color2: '#7a2a08', ring: false, phase: 0.0 },
  { name: 'Kessho',  type: 'Crystal desert', orbit: 980,  size: 38, speed: 0.042, color: '#e8d27a', color2: '#8a6d1f', ring: false, phase: 1.9 },
  { name: 'Thal',    type: 'Ocean world',    orbit: 1330, size: 54, speed: 0.033, color: '#3f8fd2', color2: '#123a5e', ring: false, phase: 3.4 },
  { name: 'Ibris',   type: 'Ringed giant',   orbit: 1780, size: 84, speed: 0.024, color: '#d8a35f', color2: '#6e4a1e', ring: true,  phase: 0.7 },
  { name: 'Noma',    type: 'Ice world',      orbit: 2260, size: 42, speed: 0.019, color: '#bfe3ea', color2: '#5d8a96', ring: false, phase: 2.6 },
  { name: 'Ostrun',  type: 'Storm giant',    orbit: 2620, size: 72, speed: 0.015, color: '#9a7fc9', color2: '#463064', ring: false, phase: 4.4 },
  { name: 'Pellas',  type: 'Barren rock',    orbit: 2920, size: 30, speed: 0.012, color: '#9a938a', color2: '#4a453f', ring: false, phase: 5.3 },
];

export const ANOMALY_DEFS = [
  { name: 'Derelict Ark',   kind: 'derelict',  desc: 'A colony ship, silent for 200 years.', data: 25, color: '#f2c94c' },
  { name: 'Whisper Beacon', kind: 'beacon',    desc: 'A signal that repeats your own name.', data: 30, color: '#7fe0c3' },
  { name: 'Crystalline Comet', kind: 'comet',  desc: 'Ice that hums in a perfect fifth.',    data: 20, color: '#8fd0ff' },
  { name: 'Void Bloom',     kind: 'bloom',     desc: 'A flower the size of a city, opening.', data: 35, color: '#e08fd0' },
  { name: 'Ancient Relay',  kind: 'relay',     desc: 'Older than the star it orbits.',       data: 40, color: '#ffb347' },
];

export const PALETTE = {
  space: '#04060e',
  panel: 'rgba(8, 14, 26, 0.82)',
  panelEdge: 'rgba(127, 224, 195, 0.35)',
  text: '#e8f0f2',
  muted: '#8fa3b0',
  accent: '#7fe0c3',
  amber: '#f2c94c',
  danger: '#ff5d5d',
  fuel: '#ffb347',
  hull: '#7fe0c3',
  ore: '#d8a35f',
  data: '#8fd0ff',
  ship: '#e8f0f2',
  flame: '#ffb347',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const BEST_KEY = 'starfall.best';
