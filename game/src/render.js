// STARFALL renderer: everything drawn on one canvas, scaled from the 1280x720
// logical view to the window. Camera follows the ship; HUD is screen-space.

import { FONT, MISSION, PALETTE, SHIP, VIEW, WORLD } from './config.js';
import { PHASE_LOSE, PHASE_TITLE, PHASE_WIN } from './world.js';

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, x, y, w, h, 3); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x, y, w * Math.max(0.02, Math.min(1, frac)), h, 3); ctx.fill(); }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 8);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 8);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1, ox = 0, oy = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    ox = (canvas.width - VIEW.width * scale) / 2;
    oy = (canvas.height - VIEW.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function toScreen(wx, wy, cam) {
    return { x: ox + (wx - cam.x + VIEW.width / 2) * scale, y: oy + (wy - cam.y + VIEW.height / 2) * scale };
  }

  function drawStar(ctx2, x, y, r, color, glow) {
    const g = ctx2.createRadialGradient(x, y, 0, x, y, r * glow);
    g.addColorStop(0, '#fff7d6');
    g.addColorStop(0.25, '#ffd76a');
    g.addColorStop(0.6, 'rgba(255, 140, 40, 0.35)');
    g.addColorStop(1, 'rgba(255, 120, 30, 0)');
    ctx2.fillStyle = g;
    ctx2.beginPath(); ctx2.arc(x, y, r * glow, 0, TAU); ctx2.fill();
    const core = ctx2.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
    core.addColorStop(0, '#fffbe8'); core.addColorStop(0.7, '#ffd76a'); core.addColorStop(1, '#ff9a2e');
    ctx2.fillStyle = core;
    ctx2.beginPath(); ctx2.arc(x, y, r, 0, TAU); ctx2.fill();
  }

  function drawPlanet(ctx2, p, cam) {
    const s = toScreen(p.x, p.y, cam);
    const r = p.size * scale;
    if (s.x < -r - 80 || s.x > canvas.width + 80 || s.y < -r - 80 || s.y > canvas.height + 80) return;
    if (p.ring) {
      ctx2.save();
      ctx2.translate(s.x, s.y);
      ctx2.rotate(-0.35);
      ctx2.strokeStyle = 'rgba(216, 163, 95, 0.55)';
      ctx2.lineWidth = Math.max(2, r * 0.12);
      ctx2.beginPath(); ctx2.ellipse(0, 0, r * 1.9, r * 0.5, 0, 0, TAU); ctx2.stroke();
      ctx2.strokeStyle = 'rgba(216, 163, 95, 0.3)';
      ctx2.lineWidth = Math.max(1, r * 0.05);
      ctx2.beginPath(); ctx2.ellipse(0, 0, r * 2.25, r * 0.62, 0, 0, TAU); ctx2.stroke();
      ctx2.restore();
    }
    const g = ctx2.createRadialGradient(s.x - r * 0.35, s.y - r * 0.35, r * 0.1, s.x, s.y, r);
    g.addColorStop(0, p.color);
    g.addColorStop(0.75, p.color2);
    g.addColorStop(1, '#05070f');
    ctx2.fillStyle = g;
    ctx2.beginPath(); ctx2.arc(s.x, s.y, r, 0, TAU); ctx2.fill();
    // bands for giants
    if (p.size > 60) {
      ctx2.save();
      ctx2.beginPath(); ctx2.arc(s.x, s.y, r, 0, TAU); ctx2.clip();
      ctx2.fillStyle = 'rgba(255,255,255,0.10)';
      for (let i = -2; i <= 2; i += 1) ctx2.fillRect(s.x - r, s.y + i * r * 0.36, r * 2, r * 0.12);
      ctx2.fillStyle = 'rgba(0,0,0,0.14)';
      ctx2.beginPath(); ctx2.ellipse(s.x + r * 0.3, s.y + r * 0.2, r * 0.28, r * 0.16, 0, 0, TAU); ctx2.fill();
      ctx2.restore();
    }
    // atmosphere rim
    ctx2.strokeStyle = p.color + '55';
    ctx2.lineWidth = 2;
    ctx2.beginPath(); ctx2.arc(s.x, s.y, r + 1, 0, TAU); ctx2.stroke();
    // label
    ctx2.fillStyle = 'rgba(232, 240, 242, 0.9)';
    ctx2.font = `600 ${Math.max(11, 12 * scale)}px ${FONT}`;
    ctx2.textAlign = 'center'; ctx2.textBaseline = 'top';
    ctx2.fillText(p.name.toUpperCase(), s.x, s.y + r + 6);
    ctx2.fillStyle = 'rgba(143, 163, 176, 0.85)';
    ctx2.font = `${Math.max(10, 10 * scale)}px ${FONT}`;
    ctx2.fillText(p.type, s.x, s.y + r + 22);
  }

  function drawAnomaly(ctx2, a, cam, time) {
    const s = toScreen(a.x, a.y, cam);
    const r = a.size * scale;
    if (s.x < -120 || s.x > canvas.width + 120 || s.y < -120 || s.y > canvas.height + 120) return;
    const pulse = 0.6 + 0.4 * Math.sin(a.pulse * 2);
    // beacon rings
    ctx2.strokeStyle = a.color;
    ctx2.globalAlpha = 0.35 * pulse;
    ctx2.lineWidth = 1.5;
    for (let i = 0; i < 2; i += 1) {
      const rr = r * (1.4 + ((time * 0.35 + i * 0.5) % 1) * 1.1);
      ctx2.beginPath(); ctx2.arc(s.x, s.y, rr, 0, TAU); ctx2.stroke();
    }
    ctx2.globalAlpha = 1;
    // marker diamond
    ctx2.save();
    ctx2.translate(s.x, s.y);
    ctx2.rotate(Math.PI / 4);
    ctx2.fillStyle = a.surveyed ? 'rgba(127,224,195,0.9)' : a.color;
    const d = r * 0.55;
    ctx2.fillRect(-d / 2, -d / 2, d, d);
    ctx2.strokeStyle = '#04060e'; ctx2.lineWidth = 2;
    ctx2.strokeRect(-d / 2, -d / 2, d, d);
    ctx2.restore();
    if (!a.surveyed) {
      ctx2.fillStyle = a.color;
      ctx2.font = `700 ${Math.max(11, 12 * scale)}px ${FONT}`;
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'bottom';
      ctx2.fillText(`◆ ${a.name.toUpperCase()} — UNSURVEYED`, s.x, s.y - r - 14);
    } else {
      ctx2.fillStyle = 'rgba(127,224,195,0.9)';
      ctx2.font = `600 ${Math.max(11, 11 * scale)}px ${FONT}`;
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'bottom';
      ctx2.fillText(`✓ ${a.name.toUpperCase()}`, s.x, s.y - r - 14);
    }
  }

  function drawShip(ctx2, world, cam) {
    const ship = world.ship;
    const s = toScreen(ship.x, ship.y, cam);
    const r = SHIP.radius * scale;
    ctx2.save();
    ctx2.translate(s.x, s.y);
    ctx2.rotate(ship.angle);
    // engine flame
    if (world.phase === 'play' && (ship.vx !== 0 || ship.vy !== 0)) {
      const flick = 0.8 + Math.random() * 0.5;
      const fg = ctx2.createLinearGradient(-r, 0, -r * (2.2 * flick), 0);
      fg.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
      fg.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx2.fillStyle = fg;
      ctx2.beginPath();
      ctx2.moveTo(-r * 0.7, -r * 0.32);
      ctx2.lineTo(-r * (2.1 * flick), 0);
      ctx2.lineTo(-r * 0.7, r * 0.32);
      ctx2.closePath(); ctx2.fill();
    }
    // hull
    ctx2.fillStyle = '#dfe9ec';
    ctx2.strokeStyle = '#7fe0c3';
    ctx2.lineWidth = 1.5;
    ctx2.beginPath();
    ctx2.moveTo(r * 1.5, 0);
    ctx2.lineTo(-r * 0.9, -r * 0.85);
    ctx2.lineTo(-r * 0.45, 0);
    ctx2.lineTo(-r * 0.9, r * 0.85);
    ctx2.closePath(); ctx2.fill(); ctx2.stroke();
    ctx2.fillStyle = '#123a5e';
    ctx2.beginPath(); ctx2.arc(r * 0.45, 0, r * 0.28, 0, TAU); ctx2.fill();
    ctx2.restore();
    // survey progress ring
    if (world.surveyTarget && world.surveyProgress > 0) {
      ctx2.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx2.lineWidth = 4;
      ctx2.beginPath(); ctx2.arc(s.x, s.y, r + 14, 0, TAU); ctx2.stroke();
      ctx2.strokeStyle = '#7fe0c3';
      ctx2.beginPath(); ctx2.arc(s.x, s.y, r + 14, -Math.PI / 2, -Math.PI / 2 + TAU * world.surveyProgress); ctx2.stroke();
      ctx2.fillStyle = '#7fe0c3';
      ctx2.font = `700 12px ${FONT}`;
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'bottom';
      ctx2.fillText(`SURVEYING ${Math.round(world.surveyProgress * 100)}%`, s.x, s.y - r - 22);
    }
  }

  function drawHUD(world) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    const ship = world.ship;
    // top bar
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 12, 10, 560, 64, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1;
    roundRect(ctx, 12, 10, 560, 64, 8); ctx.stroke();
    bar(ctx, 26, 34, 150, 9, ship.fuel / SHIP.fuelMax, PALETTE.fuel, 'FUEL', `${Math.round(ship.fuel)}`);
    bar(ctx, 196, 34, 150, 9, ship.hull / SHIP.hullMax, ship.hull < 30 ? PALETTE.danger : PALETTE.hull, 'HULL', `${Math.round(ship.hull)}`);
    bar(ctx, 366, 34, 90, 9, Math.min(1, world.ore / 20), PALETTE.ore, 'ORE', `${Math.floor(world.ore)}`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`DATA  ${world.data}`, 476, 26);
    ctx.fillStyle = PALETTE.amber;
    ctx.fillText(`◈ ${Math.round(world.credits)} cr`, 476, 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText(`T+ ${world.fmtTime()}`, 476, 62);

    // objective
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 12, 84, 340, 30, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    roundRect(ctx, 12, 84, 340, 30, 8); ctx.stroke();
    ctx.fillStyle = world.surveyed === MISSION.anomalies ? '#7fe0c3' : PALETTE.text;
    ctx.font = `600 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const obj = world.surveyed === MISSION.anomalies
      ? '✓ All anomalies surveyed — dock at Meridian Gate'
      : `◈ Survey anomalies  ${world.surveyed} / ${MISSION.anomalies}`;
    ctx.fillText(obj, 24, 100);

    // flare warning
    if (world.flareWarn > 0 || world.flareActive > 0) {
      const blink = Math.floor(world.time * 4) % 2 === 0;
      ctx.fillStyle = blink ? 'rgba(255, 93, 93, 0.9)' : 'rgba(255, 93, 93, 0.5)';
      ctx.font = `700 14px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(world.flareActive > 0 ? '☀ SOLAR FLARE — STAY CLEAR OF THE STAR' : '⚠ SOLAR FLARE IMMINENT', VIEW.width / 2, 132);
    }
    if (ship.fuel <= 0 && world.phase === 'play') {
      ctx.fillStyle = '#ff5d5d';
      ctx.font = `700 14px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(`OUT OF FUEL — ${Math.max(0, 8 - world.fuelEmptyTimer).toFixed(0)}s TO DRIFT OUT`, VIEW.width / 2, 156);
    }

    // discovery log (right panel)
    const logW = 300, logH = 178;
    const lx = VIEW.width - logW - 12, ly = 10;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, lx, ly, logW, logH, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    roundRect(ctx, lx, ly, logW, logH, 8); ctx.stroke();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 11px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('▸ DISCOVERY LOG', lx + 12, ly + 10);
    ctx.font = `11px ${FONT}`;
    const entries = world.log.slice(-7);
    entries.forEach((e, i) => {
      const mins = Math.floor(e.t / 60), secs = Math.floor(e.t % 60);
      const stamp = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      ctx.fillStyle = 'rgba(143,163,176,0.9)';
      ctx.fillText(stamp, lx + 12, ly + 32 + i * 20);
      ctx.fillStyle = i === entries.length - 1 ? PALETTE.text : 'rgba(232,240,242,0.75)';
      const text = e.text.length > 42 ? e.text.slice(0, 41) + '…' : e.text;
      ctx.fillText(text, lx + 52, ly + 32 + i * 20);
    });

    // minimap (bottom right)
    const mm = 150, mmx = VIEW.width - mm - 12, mmy = VIEW.height - mm - 12;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.85)';
    roundRect(ctx, mmx, mmy, mm, mm, 8); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    roundRect(ctx, mmx, mmy, mm, mm, 8); ctx.stroke();
    const k = mm / (WORLD.radius * 2);
    const toMM = (x, y) => ({ x: mmx + mm / 2 + x * k, y: mmy + mm / 2 + y * k });
    const sun = toMM(0, 0);
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 5, 0, TAU); ctx.fill();
    for (const p of world.planets) {
      const q = toMM(p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(q.x, q.y, 2.5, 0, TAU); ctx.fill();
    }
    for (const a of world.anomalies) {
      const q = toMM(a.x, a.y);
      ctx.fillStyle = a.surveyed ? '#7fe0c3' : a.color;
      ctx.fillRect(q.x - 2.5, q.y - 2.5, 5, 5);
    }
    const st = toMM(world.station.x, world.station.y);
    ctx.fillStyle = '#e8f0f2';
    ctx.fillRect(st.x - 3, st.y - 3, 6, 6);
    const sh = toMM(ship.x, ship.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sh.x, sh.y, 3.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(sh.x, sh.y, 6, 0, TAU); ctx.stroke();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `10px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('MERIDIAN SYSTEM', mmx + 6, mmy + 6);

    // controls hint (bottom left)
    ctx.fillStyle = 'rgba(143, 163, 176, 0.9)';
    ctx.font = `11px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('WASD / arrows — thrust    Shift — boost    Space — brake    Click — set course', 14, VIEW.height - 28);
    ctx.fillText('Q — scan pulse    E — dock when close    P — pause    M — sound', 14, VIEW.height - 12);
    ctx.restore();
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(4, 6, 14, 0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7fe0c3';
    ctx.font = `700 ${Math.floor(15 * scale)}px ${FONT}`;
    ctx.fillText('D E E P   R A N G E   S U R V E Y', cx, canvas.height * 0.20);
    ctx.fillStyle = '#e8f0f2';
    ctx.font = `800 ${Math.floor(84 * scale)}px ${FONT}`;
    ctx.fillText('STARFALL', cx, canvas.height * 0.32);
    ctx.fillStyle = '#8fd0ff';
    ctx.font = `${Math.floor(17 * scale)}px ${FONT}`;
    ctx.fillText('Five anomalies. One ship. A system that does not want you here.', cx, canvas.height * 0.42);
    ctx.fillStyle = '#e8f0f2';
    ctx.font = `${Math.floor(15 * scale)}px ${FONT}`;
    const lines = [
      'Survey all 5 anomalies — hold still inside a beacon ring to scan it.',
      'Mine asteroids for ore, sell it at Meridian Gate, refuel and repair there.',
      'Watch your fuel and hull. A solar flare is coming. Probably several.',
    ];
    lines.forEach((l, i) => ctx.fillText(l, cx, canvas.height * 0.50 + i * 26 * scale));
    const blink = Math.floor(world.time * 1.6) % 2 === 0;
    if (blink) {
      ctx.fillStyle = '#f2c94c';
      ctx.font = `700 ${Math.floor(18 * scale)}px ${FONT}`;
      ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', cx, canvas.height * 0.66);
    }
    ctx.fillStyle = '#8fa3b0';
    ctx.font = `${Math.floor(13 * scale)}px ${FONT}`;
    ctx.fillText('WASD / arrows thrust · Shift boost · Space brake · Click to set a course · Q scan · P pause', cx, canvas.height * 0.74);
    const best = Number(localStorage.getItem('starfall.best') || 0);
    if (best > 0) {
      ctx.fillStyle = '#7fe0c3';
      ctx.font = `${Math.floor(13 * scale)}px ${FONT}`;
      ctx.fillText(`Best survey: ${best} / 5 anomalies`, cx, canvas.height * 0.80);
    }
  }

  function drawEnd(world, won) {
    ctx.fillStyle = won ? 'rgba(6, 26, 18, 0.62)' : 'rgba(26, 6, 6, 0.62)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = won ? '#7fe0c3' : '#ff5d5d';
    ctx.font = `800 ${Math.floor(56 * scale)}px ${FONT}`;
    ctx.fillText(won ? 'MISSION COMPLETE' : 'SIGNAL LOST', cx, canvas.height * 0.28);
    ctx.fillStyle = '#e8f0f2';
    ctx.font = `${Math.floor(17 * scale)}px ${FONT}`;
    ctx.fillText(won
      ? 'All five anomalies surveyed. STARFALL is home, and the system finally has a name for what it found.'
      : `STARFALL was lost — ${world.cause}. The anomalies are still out there, waiting.`, cx, canvas.height * 0.38);
    const stats = [
      `Anomalies surveyed  ${world.surveyed} / ${MISSION.anomalies}`,
      `Data recovered  ${world.data}   ·   Ore mined  ${Math.floor(world.mined)}   ·   Credits  ${Math.round(world.credits)}`,
      `Distance flown  ${(world.distance / 1000).toFixed(1)} km   ·   Time  ${world.fmtTime()}`,
    ];
    ctx.font = `${Math.floor(15 * scale)}px ${FONT}`;
    stats.forEach((l, i) => ctx.fillText(l, cx, canvas.height * 0.47 + i * 28 * scale));
    const blink = Math.floor(world.time * 1.6) % 2 === 0;
    if (blink) {
      ctx.fillStyle = '#f2c94c';
      ctx.font = `700 ${Math.floor(17 * scale)}px ${FONT}`;
      ctx.fillText('— PRESS R TO FLY AGAIN —', cx, canvas.height * 0.64);
    }
  }

  function render(world, cam, paused) {
    // space background
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    // nebulae (world-anchored)
    for (const n of world.nebulae) {
      const sx = n.x - cam.x + VIEW.width / 2, sy = n.y - cam.y + VIEW.height / 2;
      if (sx < -n.r || sx > VIEW.width + n.r || sy < -n.r || sy > VIEW.height + n.r) continue;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
      g.addColorStop(0, `rgba(${n.color}, ${n.a})`);
      g.addColorStop(1, `rgba(${n.color}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, n.r, 0, TAU); ctx.fill();
    }
    // stars (parallax layers)
    for (const s of world.stars) {
      const par = [0.25, 0.5, 0.85][s.layer];
      const sx = (s.x - cam.x * par) % (VIEW.width + 80);
      const sy = (s.y - cam.y * par) % (VIEW.height + 80);
      const px = sx < 0 ? sx + VIEW.width + 80 : sx;
      const py = sy < 0 ? sy + VIEW.height + 80 : sy;
      const tw = 0.7 + 0.3 * Math.sin(world.time * 1.5 + s.tw);
      ctx.globalAlpha = s.bright * tw;
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath(); ctx.arc(px - 40, py - 40, s.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // orbit rings
    ctx.strokeStyle = 'rgba(143, 163, 176, 0.14)';
    ctx.lineWidth = 1;
    for (const p of world.planets) {
      ctx.beginPath(); ctx.arc(VIEW.width / 2 - cam.x, VIEW.height / 2 - cam.y, p.orbit, 0, TAU); ctx.stroke();
    }
    ctx.restore();

    // --- world-space drawing in device pixels via toScreen ---
    const sun = { x: ox + (0 - cam.x + VIEW.width / 2) * scale, y: oy + (0 - cam.y + VIEW.height / 2) * scale };
    drawStar(ctx, sun.x, sun.y, WORLD.starRadius * scale, '#ffd76a', 2.6);
    // heat radius warning ring
    const heatR = (WORLD.heatRadius + (world.flareActive > 0 ? 260 : 0)) * scale;
    ctx.strokeStyle = world.flareActive > 0 ? 'rgba(255, 93, 93, 0.5)' : 'rgba(255, 150, 60, 0.22)';
    ctx.setLineDash([8, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sun.x, sun.y, heatR, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // waypoint line
    if (world.waypoint) {
      const w = toScreen(world.waypoint.x, world.waypoint.y, cam);
      const sh = toScreen(world.ship.x, world.ship.y, cam);
      ctx.strokeStyle = 'rgba(127, 224, 195, 0.5)';
      ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(w.x, w.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#7fe0c3';
      ctx.beginPath(); ctx.arc(w.x, w.y, 8, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w.x - 12, w.y); ctx.lineTo(w.x + 12, w.y); ctx.moveTo(w.x, w.y - 12); ctx.lineTo(w.x, w.y + 12); ctx.stroke();
    }
    // scan pulse
    if (world.scanPulse > 0 && world.scanTarget) {
      const t = toScreen(world.scanTarget.x, world.scanTarget.y, cam);
      const sh = toScreen(world.ship.x, world.ship.y, cam);
      const a = Math.atan2(t.y - sh.y, t.x - sh.x);
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(a);
      ctx.fillStyle = '#8fd0ff';
      ctx.beginPath(); ctx.moveTo(44, 0); ctx.lineTo(28, -8); ctx.lineTo(28, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#8fd0ff';
      ctx.font = `600 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`SCAN: nearest anomaly ${world.scanTarget.name} — ${Math.round(Math.hypot(world.scanTarget.x - world.ship.x, world.scanTarget.y - world.ship.y))}u`, 14, 132);
    }
    for (const p of world.planets) drawPlanet(ctx, p, cam);
    // station
    {
      const s = toScreen(world.station.x, world.station.y, cam);
      const r = world.station.size * scale;
      ctx.save(); ctx.translate(s.x, s.y);
      ctx.rotate(world.time * 0.3);
      ctx.strokeStyle = '#e8f0f2'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
      ctx.fillStyle = '#7fe0c3';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(232,240,242,0.9)';
      ctx.font = `600 ${Math.max(11, 12 * scale)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('MERIDIAN GATE', s.x, s.y + r + 6);
      ctx.fillStyle = 'rgba(143,163,176,0.85)';
      ctx.font = `${Math.max(10, 10 * scale)}px ${FONT}`;
      ctx.fillText('dock · refuel · repair · sell ore', s.x, s.y + r + 22);
    }
    for (const a of world.anomalies) drawAnomaly(ctx, a, cam, world.time);
    // asteroids
    for (const r of world.asteroids) {
      const s = toScreen(r.x, r.y, cam);
      const rr = r.size * scale;
      if (s.x < -rr - 40 || s.x > canvas.width + 40 || s.y < -rr - 40 || s.y > canvas.height + 40) continue;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(r.rot);
      ctx.fillStyle = '#6e6258';
      ctx.beginPath();
      const n = 7;
      for (let i = 0; i < n; i += 1) {
        const ang = (i / n) * TAU;
        const rad = rr * (0.8 + 0.25 * Math.sin(r.seed + i * 2.4));
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(216, 163, 95, 0.6)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
      if (r.ore > 0 && Math.hypot(world.ship.x - r.x, world.ship.y - r.y) < MISSION.mineRange * 1.6) {
        ctx.fillStyle = '#d8a35f';
        ctx.font = `600 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText('ORE — slow down to mine', s.x, s.y - rr - 6);
      }
    }
    // particles
    for (const p of world.particles) {
      const s = toScreen(p.x, p.y, cam);
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, p.r * scale, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawShip(ctx, world, cam);

    // HUD + screens (screen space)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (world.phase === PHASE_TITLE) { drawTitle(world); return; }
    drawHUD(world);
    if (paused && world.phase === 'play') {
      ctx.fillStyle = 'rgba(4, 6, 14, 0.6)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#e8f0f2';
      ctx.font = `700 ${Math.floor(34 * scale)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED — press P to resume', canvas.width / 2, canvas.height / 2);
    }
    if (world.phase === PHASE_WIN) drawEnd(world, true);
    if (world.phase === PHASE_LOSE) drawEnd(world, false);
  }

  return { render, resize };
}
