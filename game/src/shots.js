// Screenshot scenes behind ?shot=start|play|end. Each plays the real rules forward
// from a fresh world for a fixed number of steps, steered by an autopilot that
// flies to the nearest unsurveyed anomaly, slows to survey it, refuels at the
// station when low, and docks once all five are surveyed — so every frame is
// what a real game looks like, and the same seed always gives the same frame.

import { MISSION, SHIP, STEP } from './config.js';
import { EVENT_LOSE, EVENT_WIN, PHASE_LOSE, PHASE_PLAY, PHASE_TITLE, PHASE_WIN } from './world.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/**
 * Autopilot control for one step: steer toward `target` (world coords), slowing
 * to `arriveSpeed` near it. Returns {x, y, boost, brake} in screen space.
 */
export function autopilotTo(state, tx, ty, arriveSpeed = 40) {
  const ship = state.ship;
  const dx = tx - ship.x, dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < 30 && speed < arriveSpeed) return { x: 0, y: 0, boost: false, brake: true };
  // desired velocity: toward target, capped by distance
  const wantSpeed = Math.min(SHIP.maxSpeed, 60 + dist * 0.35);
  const wvx = (dx / (dist || 1)) * wantSpeed;
  const wvy = (dy / (dist || 1)) * wantSpeed;
  // velocity error -> thrust direction
  let ax = wvx - ship.vx, ay = wvy - ship.vy;
  const alen = Math.hypot(ax, ay);
  if (alen < 12) {
    // close enough to desired velocity: coast, brake if too fast near target
    if (dist < 200 && speed > arriveSpeed) return { x: 0, y: 0, boost: false, brake: true };
    return { x: 0, y: 0, boost: false, brake: false };
  }
  ax /= alen; ay /= alen;
  // Asteroid avoidance: if a rock is close and roughly ahead, steer around it
  // (except rocks at the destination itself — the one we are flying to).
  if (state.asteroids) {
    let rx = 0, ry = 0;
    for (const rock of state.asteroids) {
      if (Math.hypot(rock.x - tx, rock.y - ty) < 80) continue;
      const rdx = ship.x - rock.x, rdy = ship.y - rock.y;
      const rd = Math.hypot(rdx, rdy);
      const ahead = (rdx * -ax + rdy * -ay) / (rd || 1); // 1 = directly ahead
      if (rd < 190 && ahead > -0.2) {
        const w = (190 - rd) / 190;
        rx += (rdx / (rd || 1)) * w;
        ry += (rdy / (rd || 1)) * w;
      }
    }
    const rlen = Math.hypot(rx, ry);
    if (rlen > 0.15) {
      ax = (ax + rx / rlen * 1.4);
      ay = (ay + ry / rlen * 1.4);
      const nlen = Math.hypot(ax, ay);
      ax /= nlen; ay /= nlen;
    }
  }
  const boost = dist > 900 && speed < SHIP.maxSpeed * 0.7 && ship.fuel > 30;
  return { x: ax, y: ay, boost, brake: false };
}

/** The autopilot's current goal: next anomaly, the station to refuel, or the station to finish. */
function missionGoal(state) {
  const ship = state.ship;
  const needFuel = ship.fuel < 45;
  const allSurveyed = state.surveyed === MISSION.anomalies;
  if ((needFuel || allSurveyed) && !(state.docked)) {
    return { x: state.station.x, y: state.station.y, arriveSpeed: 30, kind: 'station' };
  }
  let best = null; let bestD = Infinity;
  for (const a of state.anomalies) {
    if (a.surveyed) continue;
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  if (best) return { x: best.x, y: best.y, arriveSpeed: 25, kind: 'anomaly' };
  return { x: state.station.x, y: state.station.y, arriveSpeed: 30, kind: 'station' };
}

export function autopilot(state) {
  const goal = missionGoal(state);
  return autopilotTo(state, goal.x, goal.y, goal.arriveSpeed);
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'mine') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { x: 0, y: 0, boost: false, brake: false }, null);
    return { screen: PHASE_TITLE };
  }
  world.phase = PHASE_PLAY;
  if (name === 'mine') {
    // Fly to the nearest ore rock, slow down beside it, and mine for a while.
    const rock = world.asteroids.reduce((best, r) => {
      const d = Math.hypot(r.x - world.ship.x, r.y - world.ship.y);
      return !best || d < best.d ? { r, d } : best;
    }, null).r;
    let mining = 0;
    let refuelling = false;
    for (let i = 0; i < 900 / STEP; i += 1) {
      const d = Math.hypot(rock.x - world.ship.x, rock.y - world.ship.y);
      const sp = Math.hypot(world.ship.vx, world.ship.vy);
      // Low fuel: dock at the station first, then come back to the rock.
      if (world.ship.fuel < 50) refuelling = true;
      if (refuelling) {
        if (world.ship.fuel > 95) refuelling = false;
        else {
          const ctl = autopilotTo(world, world.station.x, world.station.y, 30);
          const ev = world.step(STEP, ctl, null);
          if (ev & EVENT_WIN || ev & EVENT_LOSE) break;
          continue;
        }
      }
      let ctl;
      if (d < 70 && sp < 80) {
        ctl = { x: 0, y: 0, boost: false, brake: true };
        mining += STEP;
        if (mining > 9) break;
      } else if (d < 260) {
        // Close in: brake first, then creep — no more full-speed passes.
        ctl = sp > 60
          ? { x: 0, y: 0, boost: false, brake: true }
          : autopilotTo(world, rock.x, rock.y, 25);
      } else {
        ctl = autopilotTo(world, rock.x, rock.y, 25);
      }
      const ev = world.step(STEP, ctl, null);
      if (ev & EVENT_WIN || ev & EVENT_LOSE) break;
    }
    return { screen: PHASE_PLAY };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const ev = world.step(STEP, autopilot(world), null);
    if (ev & EVENT_WIN || ev & EVENT_LOSE) break;
    if (name === 'play' && world.surveyed >= 2) break;
  }
  if (world.phase === PHASE_WIN) return { screen: PHASE_WIN };
  if (world.phase === PHASE_LOSE) return { screen: PHASE_LOSE };
  return { screen: PHASE_PLAY };
}
