// shots.js — deterministic showcase scenes for screenshots (?shot=cover,
// ?shot=play, ?shot=end). Each one builds a real mid-match position with
// the game's own stones, brush trails and scoreboard, frozen at the most
// readable instant: a swept stone bending into a crowded house, a stone
// mid-sheet under the brushes with its line drawn ahead, and an end just
// scored with the counting stones ringed. No randomness: same frame,
// every load, so the screenshots are honest renders of the game itself.

import { makeStone, scoreEnd } from './physics.js';

function place(state, team, x, y, angle = 0) {
  const s = makeStone(team, x, y);
  s.delivered = true; s.angle = angle;
  state.stones.push(s);
  return s;
}

// A curved polished ribbon behind a swept stone, as the brushes leave it.
function brushTrail(state, fromX, fromY, toX, toY, bend, alpha = 1) {
  const points = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({
      x: fromX + (toX - fromX) * t,
      y: fromY + (toY - fromY) * t + Math.sin(t * Math.PI) * bend,
    });
  }
  state.trails.push({ points, alpha });
}

function baseMatch(state) {
  state.phase = 'slide';
  state.endsTotal = 6;
  state.stonesPerEnd = 8;
  state.stones = [];
  state.trails = [];
  state.sparks = [];
  state.banner = null;
  state.help = false;
  state.paused = false;
  state.stamina = 0.68;
  state.preset = 'draw';
  state.turn = -1;
  state.weight = 9.9;
  state.time = 4.2;
}

// Cover: end 4, hammer with Ember, the house crowded with both colours and
// a swept Ember stone bending in off the wing to steal shot.
function coverScene(state) {
  baseMatch(state);
  state.end = 4;
  state.score = [5, 4];
  state.endScores = [[2, 0, 3, null, null, null], [0, 2, 2, null, null, null]];
  state.hammer = 0;
  state.turnTeam = 0;
  state.thrown = [6, 6];
  // Lying in and around the house.
  place(state, 1, 36.08, -0.3, 0.7);   // Solar lying shot, just off button
  place(state, 0, 34.95, -0.62, 2.1);  // Ember on the 8-foot
  place(state, 0, 36.42, 0.55, 1.2);   // Ember behind the button
  place(state, 1, 37.05, -0.95, 2.8);  // Solar back of the house
  place(state, 0, 35.55, 1.12, 0.2);   // Ember wing stone
  place(state, 1, 35.15, 0.78, 1.9);   // Solar crowding the 4-foot
  place(state, 0, 32.55, 0.28, 2.6);   // Ember centre guard
  place(state, 1, 33.35, -1.18, 0.9);  // Solar corner guard
  place(state, 1, 37.62, 0.92, 1.5);   // Solar through the back rings
  // The travelling stone, brushes down, line bending toward the button.
  const active = place(state, 0, 33.85, 1.42, 2.4);
  active.vx = 3.1; active.vy = -0.62; active.turn = -1; active.spin = -1.2;
  active.moving = true;
  state.activeStone = active;
  state.activeStoneId = active.id;
  state.sweeping = true;
  brushTrail(state, 27.6, 2.05, 33.7, 1.48, 0.34, 1);
  brushTrail(state, 29.4, -0.5, 32.45, 0.24, -0.18, 0.45); // the guard's old trail
  state.cameraX = 34.4;
  state.message = 'SWEEP! The brushes are bending Ember\u2019s line onto the button';
  state.predict = null;
}

// Play: a draw mid-sheet under the brushes, its predicted line curling
// ahead toward a house already holding stones of both colours.
function playScene(state) {
  baseMatch(state);
  state.end = 2;
  state.score = [2, 1];
  state.endScores = [[2, null, null, null, null, null],
                     [0, null, null, null, null, null]];
  state.hammer = 1;
  state.turnTeam = 0;
  state.thrown = [4, 3];
  state.weight = 10.4;
  state.stamina = 0.82;
  place(state, 1, 36.2, 0.35, 1.1);
  place(state, 0, 35.4, -0.7, 2.4);
  place(state, 0, 32.8, -0.2, 0.4);   // guard
  place(state, 1, 37.1, -0.8, 2.9);
  const active = place(state, 0, 21.6, -0.85, 1.8);
  active.vx = 5.4; active.vy = 0.34; active.turn = 1; active.spin = 1.3;
  active.moving = true;
  state.activeStone = active;
  state.activeStoneId = active.id;
  state.sweeping = true;
  state.turn = 1;
  brushTrail(state, 14.8, -1.7, 21.45, -0.88, -0.3, 1);
  // Predicted line from here: curling back toward the button.
  const points = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    points.push({
      x: 21.6 + (35.85 - 21.6) * t,
      y: -0.85 + (0.05 + 0.85) * t + Math.sin(t * Math.PI) * -0.55,
    });
  }
  state.predict = { points, rest: { x: 35.85, y: 0.05 }, contact: null, removed: false };
  state.cameraX = 24.6;
  state.message = 'Hold SPACE to sweep — straighter line, longer run (A/D lean)';
}

// End: the fourth end just scored. Ember counts two (ringed), the hammer
// passes to Solar, and the end-by-end table tells the match story.
function endScene(state) {
  baseMatch(state);
  state.phase = 'endBanner';
  state.end = 4;
  state.score = [7, 4];
  state.endScores = [[2, 0, 3, 2, null, null], [0, 2, 2, 0, null, null]];
  state.hammer = 1;
  state.turnTeam = 1;
  state.thrown = [8, 8];
  state.sweeping = false;
  place(state, 0, 35.82, 0.18, 0.6);   // counting: closest
  place(state, 0, 36.38, -0.52, 2.2);  // counting: second
  place(state, 1, 35.05, -0.85, 1.4);  // Solar's best, beaten
  place(state, 1, 37.15, 0.75, 2.7);
  place(state, 0, 34.7, 1.05, 1.0);
  place(state, 1, 33.1, 0.32, 0.3);    // guard left standing
  place(state, 0, 37.55, -0.95, 1.8);
  scoreEnd(state.stones); // rings the two counting Ember stones
  brushTrail(state, 29.8, 1.5, 35.6, 0.3, 0.3, 0.55);
  state.activeStone = null;
  state.activeStoneId = -1;
  state.cameraX = 33.6; // house sits right of the score panel
  state.message = 'End 4 complete — Ember counts 2, hammer passes to Solar';
  state.banner = {
    title: 'EMBER scores 2',
    lines: ['Two stones closer than Solar\u2019s best. Hammer to Solar for end 5.'],
    table: true,
    prompt: 'Press Enter for end 5',
    align: 'left',
  };
}

export function applyShotScene(state, name) {
  if (name === 'cover') coverScene(state);
  else if (name === 'play') playScene(state);
  else if (name === 'end') endScene(state);
  else return false;
  state.shotMode = true;
  return true;
}
