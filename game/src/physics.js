// physics.js — stone motion on ice: sliding friction, the curl that grows
// as a stone slows, sweeping (less friction, straighter line), elastic
// stone-on-stone collisions for take-outs, hog/back-line removal, the
// predicted-path ghost the player aims with, and end scoring.

import { SHEET, STONE, clamp, dist } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    turn: 1,            // +1 curls toward +y (down-screen), -1 the other way
    angle: 0, spin: 0,  // handle rotation, purely visual once delivered
    moving: false, removed: false, counting: false, delivered: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const distToButton = (s) => dist(s.x, s.y, SHEET.teeX, 0);
export const inHouse = (s) => distToButton(s) <= SHEET.houseR + STONE.radius;

// One physics tick for every stone. `sweep` is null, or {stoneId, side}
// while the brushes are down on the travelling stone: sweeping polishes the
// ice ahead of it, so friction drops (the stone runs farther) and the curl
// fades (the line visibly straightens — the bend a skip calls for). Holding
// a lean side while sweeping nudges the line that way a little more.
// Returns a list of collision events {x, y, strength} for sound and sparks.
export function stepStones(stones, dt, sweep = null) {
  const events = [];
  const sub = 3; // substeps keep fast take-outs from tunnelling
  const h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      if (s.removed) continue;
      const sp = speedOf(s);
      if (sp <= 0) continue;
      const swept = sweep && sweep.stoneId === s.id;
      // Friction opposes travel; sweeping cuts it hard.
      const mu = STONE.friction * (swept ? 0.52 : 1);
      // Curl: lateral acceleration, stronger as the stone slows and the
      // rotating running band grips. Sweeping mostly kills it.
      const grip = clamp(1.25 - sp / 11, 0.25, 1.15);
      const curlA = s.turn * STONE.curl * grip * (swept ? 0.3 : 1);
      const px = -s.vy / sp, py = s.vx / sp; // left-hand perpendicular
      let ax = (-s.vx / sp) * mu + px * curlA;
      let ay = (-s.vy / sp) * mu + py * curlA;
      if (swept && sweep.side) ay += sweep.side * 0.055; // lean the brushes
      s.vx += ax * h; s.vy += ay * h;
      const sp2 = speedOf(s);
      if (sp2 < STONE.stopSpeed && sp < 0.4) { s.vx = 0; s.vy = 0; }
      s.x += s.vx * h; s.y += s.vy * h;
      s.angle += s.spin * h;
      s.spin *= Math.pow(0.55, h);
    }
    // Equal-mass elastic collisions with a whisper of energy loss, so a
    // square hit transfers almost all the weight (a clean take-out) and a
    // glancing hit rolls both stones sideways (a raise / chip).
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.removed) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.removed) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy), min = STONE.radius * 2;
        if (d === 0 || d >= min) continue;
        const nx = dx / d, ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const imp = rel * STONE.restitution;
        a.vx -= imp * nx; a.vy -= imp * ny;
        b.vx += imp * nx; b.vy += imp * ny;
        // A struck stone picks up a little rotation from the contact.
        b.spin += (a.spin - b.spin) * 0.35 + (Math.random() - 0.5) * 0.4;
        b.turn = b.spin >= 0 ? 1 : -1;
        events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: rel });
      }
    }
  }
  for (const s of stones) {
    if (s.removed) continue;
    s.moving = speedOf(s) > 0;
    // Out of the side lines or fully through the back: gone.
    if (Math.abs(s.y) > SHEET.halfWidth + STONE.radius) s.removed = true;
    if (s.x - STONE.radius > SHEET.backX + 0.55) s.removed = true;
    if (s.x < -0.5) s.removed = true;
  }
  return events;
}

export const anyMoving = (stones) => stones.some((s) => !s.removed && speedOf(s) > 0);

// After everything stops: a delivered stone that never crossed the far hog
// line and is not touching the house is a hog-line violation and comes off.
export function applyHogRule(stones) {
  const removed = [];
  for (const s of stones) {
    if (s.removed || !s.delivered) continue;
    if (s.x + STONE.radius < SHEET.farHogX && !inHouse(s)) {
      s.removed = true; removed.push(s);
    }
  }
  return removed;
}

// Simulate a delivery on clones to draw the aiming ghost: dotted predicted
// line, ending where the stone would rest or first make contact. Sweeping
// is not assumed — the gap between ghost and reality is the sweep's job.
export function predictPath(stones, team, angle, weight, turn) {
  const sim = cloneStones(stones.filter((s) => !s.removed));
  const probe = makeStone(team, SHEET.hackX, 0);
  probe.delivered = true; probe.turn = turn; probe.spin = turn * 1.4;
  probe.vx = Math.cos(angle) * weight;
  probe.vy = Math.sin(angle) * weight;
  sim.push(probe);
  const points = [{ x: probe.x, y: probe.y }];
  let contact = null;
  for (let t = 0; t < 14 && speedOf(probe) > 0; t += 1 / 30) {
    const before = sim.map((s) => speedOf(s));
    stepStones(sim, 1 / 30, null);
    if (!contact) {
      for (let i = 0; i < sim.length - 1; i++) {
        if (before[i] === 0 && speedOf(sim[i]) > 0.15) {
          contact = { x: probe.x, y: probe.y, hitId: sim[i].id };
          break;
        }
      }
    }
    if (points.length === 0 || dist(probe.x, probe.y,
        points[points.length - 1].x, points[points.length - 1].y) > 0.55) {
      points.push({ x: probe.x, y: probe.y });
    }
    if (probe.removed) break;
  }
  return { points, rest: { x: probe.x, y: probe.y }, contact, removed: probe.removed };
}

// End scoring, by the book: only the team with the stone closest to the
// button scores, one point per stone closer than the opponent's best.
// Marks s.counting on the stones that score (the renderer rings them).
export function scoreEnd(stones) {
  for (const s of stones) s.counting = false;
  const live = stones.filter((s) => !s.removed && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (live.length === 0) return { team: -1, points: 0, shot: null };
  const winner = live[0].team;
  let points = 0;
  for (const s of live) {
    if (s.team !== winner) break;
    s.counting = true; points++;
  }
  return { team: winner, points, shot: live[0] };
}

// Who is lying shot right now, and how many they would count if it ended.
export function lyingShot(stones) {
  const live = stones.filter((s) => !s.removed && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (live.length === 0) return null;
  return { team: live[0].team, stone: live[0], margin: distToButton(live[0]) };
}
