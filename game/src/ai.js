// ai.js — the Solar skip. It does not follow a script: for every shot it
// searches deliveries (aim x weight x turn), simulates each one with the
// real physics including collisions, and scores the resting position the
// way a skip reads an end — shot stone, counting stones, guards in front
// of the house, opponent stones removed. A little execution error is then
// added, smaller when Solar holds the hammer in a late end, so draws,
// guards and take-outs all show up when they are the right call.

import { SHEET, MATCH, clamp } from './config.js';
import {
  makeStone, cloneStones, stepStones, anyMoving, applyHogRule,
  scoreEnd, distToButton, inHouse,
} from './physics.js';

// How good is this resting position for `team`? Positive favours them.
export function evaluatePosition(stones, team, stonesLeft, hammerTeam) {
  const live = stones.filter((s) => !s.removed);
  let value = 0;
  const inH = live.filter(inHouse)
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (inH.length > 0) {
    const shotTeam = inH[0].team;
    let count = 0;
    for (const s of inH) { if (s.team !== shotTeam) break; count++; }
    const closeness = 1.6 - distToButton(inH[0]); // buried on the button is gold
    value += (shotTeam === team ? 1 : -1) * (2.2 * count + closeness);
    // Second shot matters: it is the next point waiting to happen.
    const second = inH.find((s) => s.team !== shotTeam);
    if (second) value += (second.team === team ? 0.5 : -0.5);
  }
  for (const s of live) {
    const mine = s.team === team ? 1 : -1;
    // Guards: stones parked in front of the house protect what is behind.
    if (s.x > SHEET.farHogX - 1 && s.x < SHEET.teeX - SHEET.houseR
        && Math.abs(s.y) < 1.15) {
      value += mine * 0.55;
    }
    // A stone sitting on the centre line in the house is hard to shift.
    if (inHouse(s) && Math.abs(s.y) < 0.35) value += mine * 0.35;
  }
  // With the hammer and stones running out, a blank is worth keeping alive;
  // without it, forcing one is the steal.
  if (stonesLeft <= 1 && inH.length === 0) {
    value += hammerTeam === team ? 0.8 : -0.8;
  }
  return value;
}

function simulateShot(stones, team, angle, weight, turn) {
  const sim = cloneStones(stones.filter((s) => !s.removed));
  const probe = makeStone(team, SHEET.hackX, 0);
  probe.delivered = true; probe.turn = turn; probe.spin = turn * 1.4;
  probe.vx = Math.cos(angle) * weight;
  probe.vy = Math.sin(angle) * weight;
  sim.push(probe);
  for (let t = 0; t < 16 && anyMoving(sim); t += 1 / 24) {
    stepStones(sim, 1 / 24, null);
  }
  applyHogRule(sim);
  return sim;
}

// Choose a delivery. `ctx` = {end, stonesLeft, hammerTeam, rng}.
// Returns {angle, weight, turn, plan} where plan names the call for the HUD.
export function chooseAiShot(stones, team, ctx) {
  const rng = ctx.rng || Math.random;
  const before = evaluatePosition(stones, team, ctx.stonesLeft, ctx.hammerTeam);
  let best = null;

  const consider = (angle, weight, turn, plan) => {
    const rest = simulateShot(stones, team, angle, weight, turn);
    let value = evaluatePosition(rest, team, ctx.stonesLeft - 1, ctx.hammerTeam);
    // Prefer the simpler shot when values tie: draws over hero take-outs.
    value -= Math.max(0, weight - MATCH.drawWeight) * 0.02;
    if (!best || value > best.value) best = { angle, weight, turn, plan, value };
  };

  // Draws and guards: a fan of lines at several weights, both turns.
  for (const turn of [1, -1]) {
    for (const aimY of [-1.5, -1.0, -0.55, -0.25, 0, 0.25, 0.55, 1.0, 1.5]) {
      // Aim wide of the target; the curl brings it back. Offset by turn.
      const angle = Math.atan2(aimY - turn * 0.85, SHEET.teeX - SHEET.hackX);
      for (const w of [8.9, 9.35, 9.85, 10.3]) {
        consider(angle, w, turn, w < 9.2 ? 'guard' : 'draw');
      }
    }
  }
  // Take-outs and raises: aim straight at each opponent stone in play
  // (allowing a touch for curl), with firm weight.
  for (const s of stones) {
    if (s.removed || s.team === team || s.x < SHEET.farHogX - 2) continue;
    for (const turn of [1, -1]) {
      const angle = Math.atan2(s.y - turn * 0.35, s.x - SHEET.hackX);
      for (const w of [11.2, 12.3, 13.2]) {
        consider(angle, w, turn, inHouse(s) ? 'take-out' : 'clearing hit');
      }
    }
  }
  // Freeze / tap-back on its own shot stone when lying well.
  const own = stones.filter((s) => !s.removed && s.team === team && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b))[0];
  if (own) {
    for (const turn of [1, -1]) {
      const angle = Math.atan2(own.y - turn * 0.7, own.x - SHEET.hackX);
      consider(angle, 10.0, turn, 'freeze');
    }
  }

  // Execution error: the skip is good, not perfect. Late ends with the
  // hammer get the steadiest hand; early ends are looser.
  const pressure = ctx.end >= MATCH.ends - 1 && ctx.hammerTeam === team ? 0.55 : 1;
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  const angle = best.angle + gauss() * 0.0038 * pressure;
  const weight = clamp(best.weight + gauss() * 0.16 * pressure,
    MATCH.minWeight, MATCH.maxWeight);
  void before;
  return { angle, weight, turn: best.turn, plan: best.plan };
}

// Would sweeping help this travelling stone? The CPU brushes when its stone
// is dying short of the house or curling away from the centre line.
export function aiWantsSweep(stone) {
  if (!stone || stone.removed) return false;
  const sp = Math.hypot(stone.vx, stone.vy);
  if (sp < 0.6 || stone.x < SHEET.nearHogX) return false;
  const runLeft = (sp * sp) / (2 * 1.45); // metres left unswept
  const shortOfHouse = stone.x + runLeft < SHEET.teeX - 0.4;
  const curlingOff = Math.abs(stone.y) > 0.85 && Math.sign(stone.vy) === Math.sign(stone.y);
  return shortOfHouse || curlingOff;
}

export { scoreEnd };
