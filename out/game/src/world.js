// STARFALL world: a seeded star system, the ship, and every rule that moves it.
// Fixed-step simulation (STEP = 1/60s). Pure logic — no drawing here.

import { ANOMALY_DEFS, MISSION, PLANETS, SHIP, STEP, WORLD } from './config.js';
import { createRandom } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_WIN = 'win';
export const PHASE_LOSE = 'lose';
export const EVENT_WIN = 1;
export const EVENT_LOSE = 2;

const TAU = Math.PI * 2;

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    const rng = createRandom(this.seed);
    this.time = 0;
    this.phase = PHASE_TITLE;
    this.cause = '';
    this.ship = {
      x: 700, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax,
    };
    this.ore = 0;
    this.data = 0;
    this.credits = MISSION.startCredits;
    this.surveyed = 0;
    this.mined = 0;
    this.distance = 0;
    this.docked = false;
    this.dockCooldown = 0;
    this.invuln = 0;         // seconds of post-hit protection (collisions only)
    this.surveyTarget = null;
    this.surveyProgress = 0;
    this.surveyLogged = new Set();
    this.waypoint = null;
    this.scanPulse = 0;       // seconds left on the scan ping
    this.scanTarget = null;
    this.flareTimer = 42 + rng() * 20; // seconds until next flare
    this.flareWarn = 0;       // warning countdown
    this.flareActive = 0;     // active flare seconds left
    this.fuelEmptyTimer = 0;  // grace countdown when fuel hits 0
    this.strandedWarned = false;
    this.particles = [];
    this.log = [];
    this.planets = PLANETS.map((p) => ({ ...p, angle: p.phase, x: 0, y: 0 }));
    this.station = { orbit: 700, size: 26, angle: Math.PI * 0.35, speed: 0.05, x: 0, y: 0, name: 'Meridian Gate' };
    // Anomaly sites: seeded positions spread around the system, near planet
    // orbits so surveys happen in sight of a world, off the orbits themselves.
    this.anomalies = ANOMALY_DEFS.map((def, i) => {
      const ang = (i / ANOMALY_DEFS.length) * TAU + rng() * 0.7;
      const orbit = PLANETS[Math.floor(rng() * PLANETS.length)].orbit;
      const r = Math.max(820, Math.min(2900, orbit + (rng() - 0.5) * 560));
      return {
        ...def, x: Math.cos(ang) * r, y: Math.sin(ang) * r,
        surveyed: false, progress: 0, pulse: rng() * TAU, size: 30 + rng() * 14,
      };
    });
    // Asteroid belt between Ibris and Noma.
    this.asteroids = [];
    for (let i = 0; i < 34; i += 1) {
      const ang = rng() * TAU;
      const r = 1980 + rng() * 320;
      this.asteroids.push({
        x: Math.cos(ang) * r, y: Math.sin(ang) * r,
        vx: (rng() - 0.5) * 8, vy: (rng() - 0.5) * 8,
        size: 10 + rng() * 22, rot: rng() * TAU, spin: (rng() - 0.5) * 0.4,
        ore: 3 + Math.floor(rng() * 5), seed: rng() * 100,
      });
    }
    // Background stars (world-anchored, parallax layers).
    this.stars = [];
    for (let layer = 0; layer < 3; layer += 1) {
      const n = [170, 120, 70][layer];
      for (let i = 0; i < n; i += 1) {
        this.stars.push({
          x: (rng() - 0.5) * WORLD.radius * 2.4,
          y: (rng() - 0.5) * WORLD.radius * 2.4,
          layer, r: 0.6 + rng() * (layer === 0 ? 1.0 : 1.6),
          tw: rng() * TAU, bright: 0.35 + rng() * 0.65,
        });
      }
    }
    // Nebula blobs (world-anchored, drawn as soft radial gradients).
    this.nebulae = [];
    const nebColors = ['124, 92, 190', '38, 120, 140', '190, 90, 60', '60, 90, 180'];
    for (let i = 0; i < 9; i += 1) {
      this.nebulae.push({
        x: (rng() - 0.5) * WORLD.radius * 2, y: (rng() - 0.5) * WORLD.radius * 2,
        r: 500 + rng() * 700, color: nebColors[i % nebColors.length], a: 0.05 + rng() * 0.05,
      });
    }
    this.updateBodies(0);
    this.addLog('Survey vessel STARFALL cleared Meridian Gate. Five anomalies await.');
    this.addLog('Mission: survey all 5 anomalies, then return and dock at Meridian Gate.');
  }

  addLog(text) {
    this.log.push({ t: this.time, text });
    if (this.log.length > 40) this.log.shift();
  }

  updateBodies(dt) {
    for (const p of this.planets) {
      p.angle += p.speed * dt;
      p.x = Math.cos(p.angle) * p.orbit;
      p.y = Math.sin(p.angle) * p.orbit;
    }
    const s = this.station;
    s.angle += s.speed * dt;
    s.x = Math.cos(s.angle) * s.orbit;
    s.y = Math.sin(s.angle) * s.orbit;
    for (const a of this.anomalies) a.pulse += dt;
    for (const r of this.asteroids) {
      r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.spin * dt;
    }
  }

  spawnParticles(x, y, n, color, speed = 120) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * TAU;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.7, max: 1, color, r: 1 + Math.random() * 2.5 });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  damage(amount, cause, audio, opts = {}) {
    if (this.phase !== PHASE_PLAY) return 0;
    // Collision hits get a short grace window so one scrape is not a death
    // sentence; star heat is continuous and bypasses it.
    if (!opts.heat && this.invuln > 0) return 0;
    if (!opts.heat) this.invuln = 0.9;
    this.ship.hull = Math.max(0, this.ship.hull - amount);
    if (audio) audio.damage();
    this.spawnParticles(this.ship.x, this.ship.y, 10, '#ff8a5d', 160);
    if (this.ship.hull <= 0) {
      this.phase = PHASE_LOSE;
      this.cause = cause;
      this.addLog(`Hull failure — ${cause}.`);
      if (audio) audio.lose();
      return EVENT_LOSE;
    }
    return 0;
  }

  /** One fixed step. `ctl` = {x, y, boost, brake} thrust in screen space. Returns event flags. */
  step(dt, ctl, audio) {
    if (this.phase === PHASE_TITLE) {
      this.time += dt;
      this.updateBodies(dt);
      return 0;
    }
    if (this.phase === PHASE_WIN || this.phase === PHASE_LOSE) {
      this.time += dt;
      this.updateBodies(dt);
      this.updateParticles(dt);
      return 0;
    }
    this.time += dt;
    const ship = this.ship;
    const prevX = ship.x, prevY = ship.y;

    // --- thrust ---
    const thrusting = (ctl.x !== 0 || ctl.y !== 0) && ship.fuel > 0;
    if (thrusting) {
      const accel = ctl.boost ? SHIP.boostAccel : SHIP.accel;
      ship.vx += ctl.x * accel * dt;
      ship.vy += ctl.y * accel * dt;
      ship.fuel = Math.max(0, ship.fuel - (ctl.boost ? SHIP.boostDrain : SHIP.thrustDrain) * dt);
      const ang = Math.atan2(ctl.y, ctl.x);
      ship.angle = ang;
      // exhaust particles
      if (Math.random() < 0.6) {
        const bx = ship.x - Math.cos(ang) * 16, by = ship.y - Math.sin(ang) * 16;
        this.particles.push({ x: bx, y: by, vx: -Math.cos(ang) * 60 + (Math.random() - 0.5) * 30, vy: -Math.sin(ang) * 60 + (Math.random() - 0.5) * 30, life: 0.35, max: 0.35, color: ctl.boost ? '#8fd0ff' : '#ffb347', r: 2 });
      }
    } else if (ctl.brake) {
      const sp = Math.hypot(ship.vx, ship.vy);
      if (sp > 1) {
        const d = Math.min(sp, SHIP.brake * dt);
        ship.vx -= (ship.vx / sp) * d;
        ship.vy -= (ship.vy / sp) * d;
      }
    }
    // drag + speed cap
    const dragF = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= dragF; ship.vy *= dragF;
    const maxSp = ctl.boost && thrusting ? SHIP.boostSpeed : SHIP.maxSpeed;
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > maxSp) { ship.vx *= maxSp / sp; ship.vy *= maxSp / sp; }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // keep inside the system
    const distC = Math.hypot(ship.x, ship.y);
    if (distC > WORLD.radius) {
      ship.x *= WORLD.radius / distC; ship.y *= WORLD.radius / distC;
      ship.vx *= -0.4; ship.vy *= -0.4;
      this.addLogOnce('edge', 'Edge of the charted system — turning back.');
    }
    this.distance += Math.hypot(ship.x - prevX, ship.y - prevY);
    ship.fuel = Math.max(0, ship.fuel - SHIP.idleDrain * dt);

    // --- solar flare cycle ---
    if (this.flareActive > 0) {
      this.flareActive -= dt;
      if (this.flareActive <= 0) this.addLog('Solar flare subsiding.');
    } else if (this.flareWarn > 0) {
      this.flareWarn -= dt;
      if (this.flareWarn <= 0) {
        this.flareActive = 10;
        this.addLog('SOLAR FLARE — heat radius expanded. Stay clear of the star.');
      }
    } else {
      this.flareTimer -= dt;
      if (this.flareTimer <= 0) {
        this.flareWarn = 5;
        this.flareTimer = 45 + Math.random() * 25;
        this.addLog('Warning: stellar activity rising. Flare imminent.');
      }
    }

    // --- star heat ---
    const heatR = WORLD.heatRadius + (this.flareActive > 0 ? 260 : 0);
    const dStar = Math.hypot(ship.x, ship.y);
    if (dStar < heatR) {
      const ev = this.damage(9 * dt, 'burned up in the star', audio, { heat: true });
      if (ev) return ev;
      if (Math.random() < dt * 2) this.addLogOnce('heat', 'Hull temperature critical — pull away from the star.');
    }
    this.invuln = Math.max(0, this.invuln - dt);

    // --- planets: collision bounce ---
    for (const p of this.planets) {
      const dx = ship.x - p.x, dy = ship.y - p.y;
      const d = Math.hypot(dx, dy);
      const minD = p.size + SHIP.radius;
      if (d < minD && d > 0.01) {
        const nx = dx / d, ny = dy / d;
        ship.x = p.x + nx * minD; ship.y = p.y + ny * minD;
        const vn = ship.vx * nx + ship.vy * ny;
        if (vn < 0) { ship.vx -= 1.6 * vn * nx; ship.vy -= 1.6 * vn * ny; }
        const ev = this.damage(6, `crashed into ${p.name}`, audio);
        if (ev) return ev;
        this.addLogOnce(`bump-${p.name}`, `Grazed ${p.name} — hull scraped.`);
      }
    }

    // --- asteroids: collision + mining ---
    let nearestRock = null; let nearestRockD = Infinity;
    for (const r of this.asteroids) {
      const dx = ship.x - r.x, dy = ship.y - r.y;
      const d = Math.hypot(dx, dy);
      if (d < nearestRockD) { nearestRockD = d; nearestRock = r; }
      const minD = r.size + SHIP.radius;
      if (d < minD && d > 0.01) {
        const nx = dx / d, ny = dy / d;
        ship.x = r.x + nx * minD; ship.y = r.y + ny * minD;
        const vn = ship.vx * nx + ship.vy * ny;
        if (vn < 0) { ship.vx -= 1.5 * vn * nx; ship.vy -= 1.5 * vn * ny; }
        const ev = this.damage(4, 'shattered on an asteroid', audio);
        if (ev) return ev;
        this.addLogOnce('rock-bump', 'Asteroid impact — hull dented.');
      }
    }
    if (nearestRock && nearestRockD < MISSION.mineRange && sp < MISSION.mineSpeedMax && nearestRock.ore > 0) {
      const got = MISSION.mineRate * dt;
      nearestRock.ore -= got;
      this.ore += got;
      this.mined += got;
      if (Math.random() < dt * 6) {
        this.spawnParticles(nearestRock.x, nearestRock.y, 2, '#d8a35f', 60);
        if (audio) audio.mine();
      }
      if (nearestRock.ore <= 0) {
        nearestRock.size *= 0.55;
        this.addLog(`Asteroid depleted — ${Math.floor(this.ore)} ore in the hold.`);
      }
    }

    // --- anomaly survey ---
    let target = null;
    for (const a of this.anomalies) {
      if (a.surveyed) continue;
      const d = Math.hypot(ship.x - a.x, ship.y - a.y);
      if (d < MISSION.surveyRange && (!target || d < target.d)) target = { a, d };
    }
    if (target && sp < MISSION.surveySpeedMax) {
      if (this.surveyTarget !== target.a) {
        this.surveyTarget = target.a;
        if (!this.surveyLogged.has(target.a.name)) {
          this.surveyLogged.add(target.a.name);
          this.addLog(`Surveying ${target.a.name}… hold position.`);
        }
      }
      target.a.progress += dt / MISSION.surveySeconds;
      this.surveyProgress = target.a.progress;
      if (Math.random() < dt * 3 && audio) audio.surveyTick();
      if (Math.random() < dt * 8) this.spawnParticles(target.a.x, target.a.y, 2, target.a.color, 50);
      if (target.a.progress >= 1) {
        const a = target.a;
        a.surveyed = true;
        this.surveyed += 1;
        this.data += a.data;
        this.surveyTarget = null;
        this.surveyProgress = 0;
        this.spawnParticles(a.x, a.y, 26, a.color, 180);
        this.addLog(`${a.name} surveyed (+${a.data} data). ${a.desc}`);
        if (audio) audio.surveyDone();
        if (this.surveyed === MISSION.anomalies) {
          this.addLog('All anomalies surveyed. Return to Meridian Gate and dock.');
        }
      }
    } else if (this.surveyTarget) {
      // Interrupted: progress is kept on the anomaly, resume where you left off.
      this.surveyTarget = null;
      this.surveyProgress = 0;
    }

    // --- station docking ---
    this.dockCooldown = Math.max(0, this.dockCooldown - dt);
    const s = this.station;
    const dStation = Math.hypot(ship.x - s.x, ship.y - s.y);
    const speedNow = Math.hypot(ship.vx, ship.vy);
    if (dStation < MISSION.dockRange && speedNow < MISSION.dockSpeedMax && this.dockCooldown <= 0) {
      this.docked = true;
      this.dockCooldown = 2;
      // Sell ore, refuel, repair — all priced.
      const oreSold = Math.floor(this.ore);
      const oreGain = oreSold * MISSION.orePrice;
      const fuelNeed = SHIP.fuelMax - ship.fuel;
      const fuelCost = Math.min(this.credits + oreGain, fuelNeed * MISSION.fuelPrice);
      const fuelBought = fuelCost / MISSION.fuelPrice;
      const hullNeed = SHIP.hullMax - ship.hull;
      const hullCost = Math.min(this.credits + oreGain - fuelCost, hullNeed * MISSION.repairPrice);
      const hullBought = hullCost / MISSION.repairPrice;
      this.credits = this.credits + oreGain - fuelCost - hullCost;
      this.ore -= oreSold;
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + fuelBought);
      ship.hull = Math.min(SHIP.hullMax, ship.hull + hullBought);
      ship.vx = 0; ship.vy = 0;
      ship.x = s.x + (ship.x - s.x) * 0.9; ship.y = s.y + (ship.y - s.y) * 0.9;
      if (audio) audio.dock();
      if (oreSold > 0 || fuelBought > 1 || hullBought > 1) {
        this.addLog(`Docked at Meridian Gate: sold ${oreSold} ore (+${oreGain} cr), fuel +${Math.round(fuelBought)}, hull +${Math.round(hullBought)}.`);
      } else {
        this.addLog('Docked at Meridian Gate.');
      }
      if (this.surveyed === MISSION.anomalies) {
        this.phase = PHASE_WIN;
        this.cause = 'mission complete';
        this.addLog('MISSION COMPLETE — all anomalies surveyed, crew home safe.');
        if (audio) audio.win();
        return EVENT_WIN;
      }
    } else if (dStation > MISSION.dockRange + 60) {
      this.docked = false;
    }

    // --- fuel exhaustion: stranded ---
    if (ship.fuel <= 0) {
      if (!this.strandedWarned) {
        this.strandedWarned = true;
        this.addLog('FUEL EMPTY — drifting. Reach Meridian Gate or this run ends.');
      }
      this.fuelEmptyTimer += dt;
      if (this.fuelEmptyTimer > 8) {
        this.phase = PHASE_LOSE;
        this.cause = 'out of fuel, adrift in the dark';
        this.addLog('Out of fuel — STARFALL drifts silent into the dark.');
        if (audio) audio.lose();
        return EVENT_LOSE;
      }
    } else {
      this.fuelEmptyTimer = 0;
      this.strandedWarned = false;
    }

    if (this.scanPulse > 0) this.scanPulse -= dt;
    this.updateBodies(dt);
    this.updateParticles(dt);
    return 0;
  }

  addLogOnce(key, text) {
    this._once = this._once || new Set();
    if (this._once.has(key)) return;
    this._once.add(key);
    this.addLog(text);
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= (1 - dt); p.vy *= (1 - dt);
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  fmtTime() { return fmtTime(this.time); }
}
