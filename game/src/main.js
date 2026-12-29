// main.js — Button & Broom, a six-end curling duel against the Solar skip.
// Owns the match state machine: title -> aim -> delivery slide (with
// sweeping) -> settle -> next stone, end scoring with hammer passing to
// the team that did not score (a blank keeps it), an extra end if tied,
// and the win screen. Physics lives in physics.js, drawing in render.js,
// the opponent's brain in ai.js, sound in audio.js, keys in input.js.

import { VIEW, SHEET, MATCH, TEAMS, clamp, makeRng } from './config.js';
import {
  makeStone, stepStones, anyMoving, applyHogRule, predictPath,
  scoreEnd, lyingShot, distToButton, inHouse, speedOf,
} from './physics.js';
import { drawGame, BUTTONS, screenToWorld } from './render.js';
import { attachInput } from './input.js';
import { chooseAiShot, aiWantsSweep } from './ai.js';
import { applyShotScene } from './shots.js';
import * as audio from './audio.js';

const canvas = document.getElementById('rink');
const g = canvas.getContext('2d');
const rng = makeRng((Date.now() % 2147483647) || 1);

const state = {
  phase: 'title', // title | aim | aiThink | slide | settle | endBanner | matchOver
  stones: [], trails: [], sparks: [],
  end: 1, endsTotal: MATCH.ends, stonesPerEnd: MATCH.stonesPerEnd,
  score: [0, 0], endScores: [[], []],
  hammer: 0, turnTeam: 0, thrown: [0, 0],
  aimAngle: 0, weight: MATCH.drawWeight, turn: 1, preset: 'draw',
  activeStone: null, activeStoneId: -1,
  sweeping: false, sweepSide: 0, stamina: 1,
  cameraX: 20, cameraMode: 'hack',
  message: '', banner: null, predict: null,
  time: 0, paused: false, help: false, shotMode: false,
  aiTimer: 0, settleTimer: 0, aiPlan: '',
};

function newMatch() {
  state.score = [0, 0];
  state.endScores = [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)];
  state.endsTotal = MATCH.ends;
  state.end = 1;
  state.hammer = 1; // Solar hold the first hammer, so you deliver first
  state.banner = null;
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.trails = [];
  state.sparks = [];
  state.thrown = [0, 0];
  state.activeStone = null;
  state.activeStoneId = -1;
  state.turnTeam = 1 - state.hammer; // non-hammer throws first
  nextTurn();
}

function stonesLeft(team) {
  return state.stonesPerEnd - state.thrown[team];
}

function nextTurn() {
  state.sweeping = false;
  state.activeStone = null;
  state.activeStoneId = -1;
  if (state.thrown[0] >= state.stonesPerEnd
      && state.thrown[1] >= state.stonesPerEnd) {
    finishEnd();
    return;
  }
  const lying = lyingShot(state.stones);
  const lyingText = lying
    ? ` ${TEAMS[lying.team].name} lying shot.` : ' House is empty.';
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.cameraMode = 'hack';
    applyPreset(state.preset || 'draw', true);
    state.message = `Your stone (${stonesLeft(0)} left).${lyingText} Aim, set weight, Enter to release · C house view`;
  } else {
    state.phase = 'aiThink';
    state.aiTimer = 1.0;
    state.message = `Solar skip is reading the house…${lyingText}`;
  }
}

function applyPreset(name, silent = false) {
  state.preset = name;
  const turn = state.turn;
  if (name === 'guard') {
    state.weight = 9.0;
    state.aimAngle = Math.atan2(0.35 - turn * 0.8, SHEET.teeX - SHEET.hackX);
  } else if (name === 'draw') {
    state.weight = MATCH.drawWeight;
    state.aimAngle = Math.atan2(0 - turn * 0.85, SHEET.teeX - SHEET.hackX);
  } else if (name === 'takeout') {
    state.weight = 12.4;
    const target = state.stones
      .filter((s) => !s.removed && s.team === 1 && s.x > SHEET.farHogX - 2)
      .sort((a, b) => distToButton(a) - distToButton(b))[0];
    state.aimAngle = target
      ? Math.atan2(target.y - turn * 0.3, target.x - SHEET.hackX)
      : Math.atan2(-turn * 0.3, SHEET.teeX - SHEET.hackX);
  }
  if (!silent) audio.uiClick();
}

function deliver(team, angle, weight, turn) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.delivered = true;
  stone.turn = turn;
  stone.spin = turn * 1.4;
  stone.angle = turn * 0.4;
  stone.vx = Math.cos(angle) * weight;
  stone.vy = Math.sin(angle) * weight;
  stone.moving = true;
  state.stones.push(stone);
  state.thrown[team]++;
  state.activeStone = stone;
  state.activeStoneId = stone.id;
  state.phase = 'slide';
  state.stamina = 1;
  state.sweeping = false;
  state.currentTrail = null;
  audio.releaseWhoosh();
  state.message = team === 0
    ? 'Away she goes — hold Space to sweep, A/D to lean the line'
    : `Solar plays the ${state.aiPlan || 'draw'}…`;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.endScores[0][state.end - 1] = result.team === 0 ? result.points : 0;
  state.endScores[1][state.end - 1] = result.team === 1 ? result.points : 0;
  if (result.team >= 0) {
    state.score[result.team] += result.points;
    state.hammer = 1 - result.team; // hammer passes to the team that blanked
    audio.scoreChime(result.team === 0, result.points);
  }
  const tied = state.score[0] === state.score[1];
  const lastEnd = state.end >= state.endsTotal;
  if (lastEnd && !tied) {
    state.phase = 'matchOver';
    const winner = state.score[0] > state.score[1] ? 0 : 1;
    if (winner === 0) audio.winFanfare();
    state.message = `${TEAMS[winner].name} take the match ${state.score[winner]}–${state.score[1 - winner]}`;
    state.banner = {
      title: winner === 0 ? 'EMBER WIN THE MATCH' : 'SOLAR WIN THE MATCH',
      lines: [
        `Final score ${state.score[0]}–${state.score[1]} after ${state.end} ends.`,
        winner === 0
          ? 'The button is yours. The brooms can rest.'
          : 'Solar steal it at the death. Run it back?',
      ],
      table: true,
      prompt: 'Press R or Enter for a rematch',
      align: 'left',
    };
    return;
  }
  if (lastEnd && tied) {
    state.endsTotal++;
    state.endScores[0].push(null);
    state.endScores[1].push(null);
  }
  state.phase = 'endBanner';
  const title = result.team < 0
    ? `End ${state.end} blanked`
    : `${TEAMS[result.team].name} score${result.team === 0 ? '' : 's'} ${result.points}`;
  state.message = `${title} — ${TEAMS[state.hammer].name} hold the hammer next`;
  state.banner = {
    title,
    lines: [
      result.team < 0
        ? `No score; ${TEAMS[state.hammer].name} keep the hammer.`
        : `Hammer passes to ${TEAMS[state.hammer].name} for end ${state.end + 1}.`,
      lastEnd && tied ? 'Tied match — one extra end decides it.' : '',
    ].filter(Boolean),
    table: true,
    prompt: `Press Enter for end ${state.end + 1}`,
    align: 'left',
  };
}

function advanceBanner() {
  audio.uiClick();
  if (state.phase === 'matchOver') { newMatch(); return; }
  if (state.phase === 'endBanner') {
    state.banner = null;
    state.end++;
    startEnd();
  }
}

function settleMessage() {
  const lying = lyingShot(state.stones);
  if (!lying) return 'Nothing in the house — the end is wide open';
  const inH = state.stones.filter((s) => !s.removed && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  let count = 0;
  for (const s of inH) { if (s.team !== lying.team) break; count++; }
  return `${TEAMS[lying.team].name} lying ${count} — closest stone ${distToButton(lying.stone).toFixed(2)} m from the button`;
}

// ---- input wiring ---------------------------------------------------------
const input = attachInput(canvas, VIEW, {
  onAim(p) {
    if (state.phase !== 'aim') return;
    // Mouse height picks the target line at the house; the ghost shows
    // where the curl actually takes it. A/D fine-tune from there.
    const targetY = clamp((p.y - VIEW.centreY) / 76, -2.3, 2.3);
    state.aimAngle = Math.atan2(targetY, SHEET.teeX - SHEET.hackX);
    state.preset = null;
    void screenToWorld;
  },
  onPress(p) {
    audio.unlockAudio();
    if (state.shotMode) return;
    if (state.phase === 'title') { newMatch(); return; }
    if (state.banner) { advanceBanner(); return; }
    const hit = (r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    if (state.phase === 'aim') {
      if (hit(BUTTONS.release)) deliver(0, state.aimAngle, state.weight, state.turn);
      else if (hit(BUTTONS.guard)) applyPreset('guard');
      else if (hit(BUTTONS.draw)) applyPreset('draw');
      else if (hit(BUTTONS.takeout)) applyPreset('takeout');
    }
  },
  onReleaseHold() {},
  onWeight(dir) {
    if (state.phase !== 'aim') return;
    state.weight = clamp(state.weight + dir * 0.15, MATCH.minWeight, MATCH.maxWeight);
    state.preset = null;
  },
  onTurn(dir) {
    if (state.phase !== 'aim') return;
    state.turn = dir;
    audio.uiClick();
  },
  onPreset(name) {
    if (state.phase === 'aim') applyPreset(name);
  },
  onConfirm() {
    audio.unlockAudio();
    if (state.phase === 'title') { newMatch(); return; }
    if (state.banner) { advanceBanner(); return; }
    if (state.phase === 'aim') deliver(0, state.aimAngle, state.weight, state.turn);
  },
  onRestart() { if (!state.shotMode) { state.banner = null; newMatch(); } },
  onPause() { state.paused = !state.paused; },
  onMute() { audio.setMuted(!audio.isMuted()); },
  onHelp() { state.help = !state.help; },
  onAnyKey() { audio.unlockAudio(); },
});

// C toggles the aiming camera between the hack and the house, so the
// ghost's resting spot can be checked before delivering.
window.addEventListener('keydown', (ev) => {
  if (ev.key.toLowerCase() === 'c' && state.phase === 'aim') {
    state.cameraMode = state.cameraMode === 'hack' ? 'house' : 'hack';
    audio.uiClick();
  }
});

// ---- per-frame update ------------------------------------------------------
function update(dt) {
  state.time += dt;
  for (const sp of state.sparks) {
    sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt * 1.6;
  }
  state.sparks = state.sparks.filter((sp) => sp.life > 0);
  for (const trail of state.trails) {
    trail.alpha = Math.max(0.3, trail.alpha - dt * 0.015);
  }

  if (state.phase === 'aim') {
    const fine = input.fineAim();
    if (fine) state.aimAngle = clamp(state.aimAngle + fine * dt * 0.016, -0.11, 0.11);
    state.predict = predictPath(state.stones, 0, state.aimAngle, state.weight, state.turn);
    const target = state.cameraMode === 'house' ? 34.2 : 9.4;
    state.cameraX += (target - state.cameraX) * Math.min(1, dt * 5);
    audio.setStoneRumble(0); audio.setBrush(false);
  } else if (state.phase === 'aiThink') {
    state.aiTimer -= dt;
    state.cameraX += (30 - state.cameraX) * Math.min(1, dt * 2.5);
    if (state.aiTimer <= 0) {
      const shot = chooseAiShot(state.stones, 1, {
        end: state.end, stonesLeft: stonesLeft(1),
        hammerTeam: state.hammer, rng,
      });
      state.aiPlan = shot.plan;
      state.weight = shot.weight;
      state.turn = shot.turn;
      deliver(1, shot.angle, shot.weight, shot.turn);
    }
  } else if (state.phase === 'slide') {
    const active = state.activeStone;
    const mine = active && active.team === 0;
    const wantSweep = active && !active.removed && speedOf(active) > 0.5
      && (mine ? input.sweeping() && state.stamina > 0 : aiWantsSweep(active));
    if (wantSweep && !state.sweeping) {
      state.currentTrail = { points: [{ x: active.x, y: active.y }], alpha: 1 };
      state.trails.push(state.currentTrail);
    }
    state.sweeping = !!wantSweep;
    state.sweepSide = mine && state.sweeping ? input.lean() : 0;
    if (mine) {
      state.stamina = clamp(state.stamina
        + (state.sweeping ? -dt * 0.16 : dt * 0.1), 0, 1);
    }
    if (state.sweeping && state.currentTrail) {
      const pts = state.currentTrail.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(active.x - last.x, active.y - last.y) > 0.22) {
        pts.push({ x: active.x, y: active.y });
      }
      state.message = mine
        ? 'SWEEPING — line straightening, run extending (A/D lean)'
        : 'Solar brushes are down — holding the line…';
    }
    const sweep = state.sweeping && active
      ? { stoneId: active.id, side: state.sweepSide } : null;
    const events = stepStones(state.stones, dt * MATCH.timeScale, sweep);
    for (const ev of events) {
      if (ev.strength > 0.4) audio.clack(ev.strength);
      for (let i = 0; i < Math.min(14, 3 + ev.strength * 2); i++) {
        const a = rng() * Math.PI * 2, v = 0.4 + rng() * 1.1;
        state.sparks.push({
          x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          r: 1.5 + rng() * 2.5, life: 0.55,
        });
      }
      if (ev.strength > 2.2) {
        state.message = 'TAKE-OUT! Granite on granite';
      }
    }
    audio.setStoneRumble(active ? speedOf(active) : 0);
    audio.setBrush(state.sweeping, mine ? 1 : 0.7);
    if (active) {
      const target = clamp(active.x + 1.2, 9.4, 34.6);
      state.cameraX += (target - state.cameraX) * Math.min(1, dt * 3.2);
    }
    if (!anyMoving(state.stones)) {
      const hogged = applyHogRule(state.stones);
      state.sweeping = false;
      audio.setStoneRumble(0); audio.setBrush(false);
      state.phase = 'settle';
      state.settleTimer = 1.25;
      state.message = hogged.length
        ? 'Hog-line violation — that stone comes off'
        : settleMessage();
    }
  } else if (state.phase === 'settle') {
    state.settleTimer -= dt;
    state.cameraX += (34.2 - state.cameraX) * Math.min(1, dt * 2.5);
    if (state.settleTimer <= 0) {
      state.turnTeam = 1 - state.turnTeam;
      nextTurn();
    }
  }
}

// Screenshot scenes (?shot=cover|play|end) freeze a deterministic position.
const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName && applyShotScene(state, shotName)) {
  drawGame(g, state);
} else {
  state.endScores = [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)];
  // A dressed house behind the title panel.
  const demo = [[0, 35.9, 0.25], [1, 36.45, -0.6], [0, 34.9, -0.8],
                [1, 35.3, 0.95], [0, 32.7, 0.2], [1, 37.2, 0.7]];
  for (const [team, x, y] of demo) {
    const s = makeStone(team, x, y);
    s.delivered = true; s.angle = x;
    state.stones.push(s);
  }
  state.trails.push({
    points: Array.from({ length: 20 }, (_, i) => ({
      x: 29 + i * 0.36, y: 1.6 - i * 0.07 + Math.sin(i / 4) * 0.12,
    })),
    alpha: 0.8,
  });
  state.cameraX = 34.2;
  state.message = 'Six ends · eight stones a side · hammer throws last';
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!state.paused && !state.help) update(dt);
    drawGame(g, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
