// STARFALL — Deep Range Survey. Entry point: game loop, screens, input wiring,
// waypoint autopilot, scan pulse, pause, and the ?shot= / ?seed= modes used
// for the screenshots.

import { BEST_KEY, STEP } from './config.js';
import { createInput, readKeys } from './input.js';
import { createRenderer } from './render.js';
import { autopilotTo, stageShot } from './shots.js';
import { EVENT_LOSE, EVENT_WIN, PHASE_LOSE, PHASE_PLAY, PHASE_TITLE, PHASE_WIN, World } from './world.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');

const world = new World(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

let screen = PHASE_TITLE;
let paused = false;
let cam = { x: world.ship.x, y: world.ship.y };
let shotMode = false;

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function setScreen(s) {
  screen = s;
  if (s === PHASE_TITLE) announce('STARFALL title screen. Press Enter to launch.');
  else if (s === PHASE_WIN) announce('Mission complete. All anomalies surveyed.');
  else if (s === PHASE_LOSE) announce('Signal lost. Press R to fly again.');
}

if (shot) {
  shotMode = true;
  const staged = stageShot(shot, world);
  setScreen(staged.screen);
  cam = { x: world.ship.x, y: world.ship.y };
  // Snap the camera: title shots pan slowly, play/end shots sit on the ship.
  renderer.render(world, cam, false);
} else {
  setScreen(PHASE_TITLE);
}

function launch() {
  audio.unlock();
  world.reset();
  world.phase = PHASE_PLAY;
  setScreen(PHASE_PLAY);
  cam = { x: world.ship.x, y: world.ship.y };
  announce('Launched. Survey the five anomalies, then dock at Meridian Gate.');
}

function restart() {
  launch();
}

function nearestAnomaly() {
  let best = null; let bestD = Infinity;
  for (const a of world.anomalies) {
    if (a.surveyed) continue;
    const d = Math.hypot(a.x - world.ship.x, a.y - world.ship.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

// --- input handling (edge-triggered keys) ---
function handlePressed() {
  for (const code of input.pressed) {
    if (code === 'Enter' || code === 'NumpadEnter') {
      if (screen === PHASE_TITLE) launch();
      else if (screen === PHASE_WIN || screen === PHASE_LOSE) restart();
    } else if (code === 'KeyR') {
      if (screen === PHASE_WIN || screen === PHASE_LOSE || screen === PHASE_PLAY) restart();
    } else if (code === 'KeyP' || code === 'Escape') {
      if (screen === PHASE_PLAY) { paused = !paused; announce(paused ? 'Paused.' : 'Resumed.'); }
    } else if (code === 'KeyM') {
      const m = audio.toggleMute();
      announce(m ? 'Sound off.' : 'Sound on.');
    } else if (code === 'KeyQ') {
      if (screen === PHASE_PLAY) {
        const target = nearestAnomaly();
        if (target) {
          world.scanTarget = target;
          world.scanPulse = 3;
          audio.scan();
          announce(`Scan: nearest anomaly ${target.name}.`);
        } else {
          announce('Scan: all anomalies surveyed.');
        }
      }
    } else if (code === 'KeyE') {
      // E nudges a slow dock: brake hard when near the station.
      if (screen === PHASE_PLAY) {
        const d = Math.hypot(world.ship.x - world.station.x, world.ship.y - world.station.y);
        if (d < 400) world.waypoint = { x: world.station.x, y: world.station.y };
      }
    }
  }
  input.pressed.clear();
  if (input.mouse.clicked) {
    input.mouse.clicked = false;
    audio.unlock();
    if (screen === PHASE_TITLE) { launch(); return; }
    if (screen === PHASE_WIN || screen === PHASE_LOSE) { restart(); return; }
    if (screen === PHASE_PLAY && !paused) {
      // Convert the click (CSS px) back to world coords via the view transform.
      const rect = canvas.getBoundingClientRect();
      const dprScale = canvas.width / rect.width;
      // The renderer exposes no inverse; recompute from the same numbers it uses:
      const scale = Math.min(canvas.width / 1280, canvas.height / 720);
      const ox = (canvas.width - 1280 * scale) / 2;
      const oy = (canvas.height - 720 * scale) / 2;
      const lx = (input.mouse.x * dprScale - ox) / scale;
      const ly = (input.mouse.y * dprScale - oy) / scale;
      world.waypoint = { x: cam.x + (lx - 640), y: cam.y + (ly - 360) };
      announce('Course set.');
    }
  }
}

// --- fixed-step loop ---
let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (shotMode) return; // screenshot scenes render once, deterministically
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handlePressed();

  if (screen === PHASE_PLAY && !paused) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      // Control: manual keys win; otherwise follow the clicked waypoint.
      const keys = readKeys(input);
      let ctl;
      if (keys.x !== 0 || keys.y !== 0 || keys.brake) {
        ctl = { x: keys.x, y: keys.y, boost: keys.boost, brake: keys.brake };
        world.waypoint = null;
      } else if (world.waypoint) {
        const d = Math.hypot(world.waypoint.x - world.ship.x, world.waypoint.y - world.ship.y);
        const sp = Math.hypot(world.ship.vx, world.ship.vy);
        if (d < 40 && sp < 40) {
          world.waypoint = null;
          ctl = { x: 0, y: 0, boost: false, brake: true };
        } else {
          ctl = autopilotTo(world, world.waypoint.x, world.waypoint.y, 30);
        }
      } else {
        ctl = { x: 0, y: 0, boost: false, brake: false };
      }
      const ev = world.step(STEP, ctl, audio);
      if (ev & EVENT_WIN) {
        setScreen(PHASE_WIN);
        try { localStorage.setItem(BEST_KEY, String(5)); } catch { /* private mode */ }
      } else if (ev & EVENT_LOSE) {
        setScreen(PHASE_LOSE);
        try {
          const prev = Number(localStorage.getItem(BEST_KEY) || 0);
          if (world.surveyed > prev) localStorage.setItem(BEST_KEY, String(world.surveyed));
        } catch { /* private mode */ }
      }
    }
  } else if (screen === PHASE_TITLE) {
    // slow drift behind the title
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      world.step(STEP, { x: 0, y: 0, boost: false, brake: false }, null);
    }
  }

  // camera eases toward the ship
  const tx = world.ship.x, ty = world.ship.y;
  cam.x += (tx - cam.x) * Math.min(1, dt * 4);
  cam.y += (ty - cam.y) * Math.min(1, dt * 4);
  renderer.render(world, cam, paused);
}

if (!shotMode) requestAnimationFrame(frame);

// expose a tiny debug handle for play-testing
window.__starfall = { world, get screen() { return screen; }, get paused() { return paused; } };
