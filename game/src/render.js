// render.js — everything the player sees, drawn on one 1280x720 canvas:
// pebbled ice with painted lines and the house, glossy stones with coloured
// handles, the polished brush trail behind a swept stone, brooms at work,
// the aiming ghost, a scoreboard that reads at a glance (end, hammer,
// score, stones left), a whole-sheet minimap, weight gauge and banners.

import { VIEW, SHEET, STONE, TEAMS, INK, makeRng, clamp } from './config.js';

const S = VIEW.scale;
export const worldToScreen = (state, x, y) => ({
  x: (x - state.cameraX) * S + VIEW.w / 2,
  y: VIEW.centreY + y * S,
});
export const screenToWorld = (state, px, py) => ({
  x: (px - VIEW.w / 2) / S + state.cameraX,
  y: (py - VIEW.centreY) / S,
});

// Clickable regions, shared with main.js hit-testing.
export const BUTTONS = {
  release: { x: 1022, y: 622, w: 234, h: 52 },
  guard: { x: 1022, y: 682, w: 74, h: 26 },
  draw: { x: 1102, y: 682, w: 74, h: 26 },
  takeout: { x: 1182, y: 682, w: 74, h: 26 },
};

// ---- pre-rendered pebbled ice -------------------------------------------
let iceCanvas = null;
function buildIce() {
  const w = Math.ceil(SHEET.length * S), h = Math.ceil(SHEET.halfWidth * 2 * S);
  iceCanvas = document.createElement('canvas');
  iceCanvas.width = w; iceCanvas.height = h;
  const g = iceCanvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#cfe6f2'); grad.addColorStop(0.5, '#eef7fb');
  grad.addColorStop(1, '#c9e2ef');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const rng = makeRng(20261228);
  // Pebble: thousands of tiny frozen droplets catching the light.
  for (let i = 0; i < 9000; i++) {
    const x = rng() * w, y = rng() * h, r = 0.6 + rng() * 1.7;
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,180,205,0.35)';
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // Skate scratches and old slide paths, faint and lengthwise.
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
  for (let i = 0; i < 130; i++) {
    const y = rng() * h, x = rng() * w, len = 60 + rng() * 420;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + len / 2, y + (rng() - 0.5) * 14, x + len, y);
    g.stroke();
  }
  // A soft sheen band down the middle of the sheet.
  const sheen = g.createLinearGradient(0, h * 0.28, 0, h * 0.72);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen; g.fillRect(0, h * 0.28, w, h * 0.44);
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function text(g, str, x, y, size, colour, align = 'left', weight = 700) {
  g.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", Verdana, sans-serif`;
  g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'middle';
  g.fillText(str, x, y);
}

// A little claw hammer, drawn (not an emoji) so it renders everywhere.
function drawHammer(g, x, y, size, colour) {
  g.save(); g.translate(x, y); g.rotate(-0.6); g.fillStyle = colour;
  g.fillRect(-size * 0.09, -size * 0.1, size * 0.18, size * 0.85); // handle
  rr(g, -size * 0.42, -size * 0.52, size * 0.84, size * 0.34, size * 0.08); g.fill();
  g.restore();
}

function drawSheet(g, state) {
  if (!iceCanvas) buildIce();
  const top = VIEW.centreY - SHEET.halfWidth * S;
  const left = worldToScreen(state, 0, 0).x;
  // Surround: dark arena floor, snow banks, advertising boards.
  g.fillStyle = '#10283f'; g.fillRect(0, 92, VIEW.w, 520);
  for (const side of [-1, 1]) {
    const bankY = side < 0 ? top - 34 : top + SHEET.halfWidth * 2 * S + 4;
    g.fillStyle = '#e8f2f8'; g.fillRect(0, bankY, VIEW.w, 30);
    g.fillStyle = 'rgba(170,205,228,0.45)';
    const rng = makeRng(side < 0 ? 7 : 8);
    for (let x = 0; x < VIEW.w; x += 22) {
      g.beginPath(); g.arc(x + rng() * 10, bankY + 8 + rng() * 15, 3.5 + rng() * 5, 0, 7); g.fill();
    }
    const boardY = side < 0 ? top - 62 : top + SHEET.halfWidth * 2 * S + 34;
    g.fillStyle = '#0d3a5c'; g.fillRect(0, boardY, VIEW.w, 28);
    g.fillStyle = '#39c2d7'; g.fillRect(0, side < 0 ? boardY + 26 : boardY, VIEW.w, 2);
    const words = ['BUTTON & BROOM', 'SWEEP HARD', 'EMBER v SOLAR', 'MIND THE HOG LINE'];
    for (let i = 0; i < 6; i++) {
      const wx = ((i * 260 - state.cameraX * S * 0.0) % 1560 + 1560) % 1560 - 140;
      text(g, words[i % words.length], wx, boardY + 15, 15, '#cfe9f5', 'left', 800);
    }
  }
  g.drawImage(iceCanvas, left, top);
  const X = (wx) => worldToScreen(state, wx, 0).x;
  const sheetH = SHEET.halfWidth * 2 * S;
  // Painted lines.
  g.fillStyle = 'rgba(43,110,168,0.55)';
  g.fillRect(left, VIEW.centreY - 1, SHEET.length * S, 2);            // centre line
  g.fillRect(X(SHEET.teeX) - 1, top, 2, sheetH);                      // tee line
  g.fillStyle = 'rgba(217,38,50,0.85)';
  g.fillRect(X(SHEET.nearHogX) - 3, top, 6, sheetH);                  // hog lines
  g.fillRect(X(SHEET.farHogX) - 3, top, 6, sheetH);
  g.fillStyle = 'rgba(43,110,168,0.8)';
  g.fillRect(X(SHEET.backX) - 2, top, 4, sheetH);                     // back line
  g.fillRect(left, top, SHEET.length * S, 3);
  g.fillRect(left, top + sheetH - 3, SHEET.length * S, 3);
  // Hacks at the delivery end.
  g.fillStyle = '#33475c';
  for (const hy of [-0.28, 0.28]) {
    const p = worldToScreen(state, SHEET.hackX - 0.35, hy);
    rr(g, p.x - 16, p.y - 5, 32, 10, 4); g.fill();
  }
  text(g, 'HOG', X(SHEET.farHogX), top + 16, 14, '#b81f2c', 'center', 800);
  text(g, 'BACK', X(SHEET.backX), top + 16, 13, INK.iceLine, 'center', 800);
  drawHouse(g, state);
}

function drawHouse(g, state) {
  const c = worldToScreen(state, SHEET.teeX, 0);
  const rings = [
    [SHEET.ringRadii[0], '#2b6ea8'], [SHEET.ringRadii[1], '#f4f9fc'],
    [SHEET.ringRadii[2], '#d92632'], [SHEET.ringRadii[3], '#f4f9fc'],
  ];
  for (const [r, colour] of rings) {
    g.fillStyle = colour;
    g.beginPath(); g.arc(c.x, c.y, r * S, 0, 7); g.fill();
    g.strokeStyle = 'rgba(13,33,56,0.35)'; g.lineWidth = 1.5; g.stroke();
  }
  // Cross hairs through the button.
  g.strokeStyle = 'rgba(13,33,56,0.45)'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(c.x - SHEET.houseR * S, c.y); g.lineTo(c.x + SHEET.houseR * S, c.y);
  g.moveTo(c.x, c.y - SHEET.houseR * S); g.lineTo(c.x, c.y + SHEET.houseR * S);
  g.stroke();
  g.fillStyle = '#0d2138';
  g.beginPath(); g.arc(c.x, c.y, 4, 0, 7); g.fill();
  text(g, '12', c.x, c.y - SHEET.ringRadii[0] * S + 16, 15, '#ffffff', 'center', 800);
  text(g, '8', c.x, c.y - SHEET.ringRadii[1] * S + 15, 14, INK.iceLine, 'center', 800);
  text(g, '4', c.x, c.y - SHEET.ringRadii[2] * S + 14, 13, '#ffffff', 'center', 800);
}

// The polished path the brushes leave: a pale glossy ribbon with bristle
// streaks, fading as the ice frosts back over.
function drawBrushTrails(g, state) {
  for (const stroke of state.trails) {
    if (stroke.points.length < 2) continue;
    for (const pass of [
      { width: 0.62 * S, colour: `rgba(190,235,250,${0.34 * stroke.alpha})` },
      { width: 0.4 * S, colour: `rgba(230,250,255,${0.4 * stroke.alpha})` },
    ]) {
      g.strokeStyle = pass.colour; g.lineWidth = pass.width;
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      stroke.points.forEach((p, i) => {
        const s = worldToScreen(state, p.x, p.y);
        if (i === 0) g.moveTo(s.x, s.y); else g.lineTo(s.x, s.y);
      });
      g.stroke();
    }
    g.strokeStyle = `rgba(255,255,255,${0.55 * stroke.alpha})`;
    g.lineWidth = 1.4;
    for (const off of [-0.16, -0.05, 0.06, 0.17]) {
      g.beginPath();
      stroke.points.forEach((p, i) => {
        const s = worldToScreen(state, p.x, p.y + off);
        if (i === 0) g.moveTo(s.x, s.y); else g.lineTo(s.x, s.y);
      });
      g.stroke();
    }
  }
}

function drawStone(g, state, s) {
  const p = worldToScreen(state, s.x, s.y);
  const r = STONE.radius * S;
  if (p.x < -60 || p.x > VIEW.w + 60) return;
  // Contact shadow.
  g.fillStyle = 'rgba(20,50,80,0.35)';
  g.beginPath(); g.ellipse(p.x + 3, p.y + r * 0.55, r * 1.02, r * 0.5, 0, 0, 7); g.fill();
  // Granite body with a glossy dome.
  const body = g.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  body.addColorStop(0, '#fdfefe'); body.addColorStop(0.55, '#c3d2dc');
  body.addColorStop(0.85, '#7e97a8'); body.addColorStop(1, '#546b7d');
  g.fillStyle = body;
  g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
  g.strokeStyle = 'rgba(30,55,75,0.65)'; g.lineWidth = 1.6; g.stroke();
  // Running band groove.
  g.strokeStyle = 'rgba(70,95,115,0.55)'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(p.x, p.y, r * 0.8, 0, 7); g.stroke();
  // Coloured handle, rotating with the stone's turn.
  const team = TEAMS[s.team];
  g.save(); g.translate(p.x, p.y); g.rotate(s.angle);
  g.fillStyle = team.dark;
  g.beginPath(); g.arc(0, 0, r * 0.52, 0, 7); g.fill();
  const grip = g.createLinearGradient(-r * 0.5, 0, r * 0.5, 0);
  grip.addColorStop(0, team.dark); grip.addColorStop(0.5, team.light);
  grip.addColorStop(1, team.main);
  g.fillStyle = grip;
  rr(g, -r * 0.5, -r * 0.17, r, r * 0.34, r * 0.16); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath(); g.arc(-r * 0.22, -r * 0.05, r * 0.07, 0, 7); g.fill();
  g.restore();
  if (s.counting) {
    g.strokeStyle = INK.good; g.lineWidth = 3.5;
    g.setLineDash([7, 5]);
    g.beginPath(); g.arc(p.x, p.y, r + 7, 0, 7); g.stroke();
    g.setLineDash([]);
  }
  if (state.activeStoneId === s.id && state.phase === 'slide') {
    g.strokeStyle = 'rgba(57,194,215,0.9)'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(p.x, p.y, r + 5, 0, 7); g.stroke();
  }
}

// Two brooms working the ice just ahead of the travelling stone.
function drawSweepers(g, state, stone) {
  const p = worldToScreen(state, stone.x, stone.y);
  const sp = Math.hypot(stone.vx, stone.vy) || 1;
  const fx = stone.vx / sp, fy = stone.vy / sp;
  const sway = Math.sin(state.time * 26) * 0.16;
  for (const side of [-1, 1]) {
    const bx = p.x + (fx * 0.55 - fy * side * (0.34 + sway * side)) * S;
    const by = p.y + (fy * 0.55 + fx * side * (0.34 + sway * side)) * S;
    g.save(); g.translate(bx, by); g.rotate(Math.atan2(fy, fx) + side * 0.5 + sway);
    // Brush head with bristles.
    g.fillStyle = side < 0 ? '#d92632' : '#f5b301';
    rr(g, -26, -9, 52, 15, 5); g.fill();
    g.strokeStyle = 'rgba(240,250,255,0.9)'; g.lineWidth = 2;
    for (let i = -22; i <= 22; i += 6) {
      g.beginPath(); g.moveTo(i, 6); g.lineTo(i - 4, 15); g.stroke();
    }
    // Handle angling up out of frame, as if held by a sweeper beside it.
    g.strokeStyle = '#7a5230'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -6); g.lineTo(side * 34, -86); g.stroke();
    g.restore();
    // Ice spray kicked up by the brush.
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 7; i++) {
      const a = state.time * 9 + i * 1.7 + side;
      const d = 16 + ((i * 37 + Math.floor(state.time * 30)) % 26);
      g.beginPath();
      g.arc(bx - fx * d + Math.sin(a) * 12, by - fy * d + Math.cos(a) * 9,
        1.6 + (i % 3), 0, 7);
      g.fill();
    }
  }
}

function drawAimGhost(g, state) {
  const pred = state.predict;
  // The ghost shows while aiming, and in the frozen play scene where a
  // swept stone's remaining line is drawn ahead of it.
  if (!pred || (state.phase !== 'aim' && !state.shotMode)) return;
  pred.points.forEach((pt, i) => {
    if (i === 0) return;
    const p = worldToScreen(state, pt.x, pt.y);
    if (p.x < -20 || p.x > VIEW.w + 20) return;
    const fade = 1 - i / (pred.points.length + 4);
    g.fillStyle = `rgba(13,33,56,${0.55 + 0.45 * fade})`;
    g.beginPath(); g.arc(p.x, p.y, 6, 0, 7); g.fill();
    g.fillStyle = `rgba(57,194,215,${0.6 + 0.4 * fade})`;
    g.beginPath(); g.arc(p.x, p.y, 3.2, 0, 7); g.fill();
  });
  if (pred.contact) {
    const p = worldToScreen(state, pred.contact.x, pred.contact.y);
    g.strokeStyle = '#d92632'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(p.x - 11, p.y - 11); g.lineTo(p.x + 11, p.y + 11);
    g.moveTo(p.x + 11, p.y - 11); g.lineTo(p.x - 11, p.y + 11);
    g.stroke();
    text(g, 'CONTACT', p.x, p.y - 30, 15, '#b81f2c', 'center', 800);
  } else if (!pred.removed) {
    const p = worldToScreen(state, pred.rest.x, pred.rest.y);
    g.strokeStyle = 'rgba(13,33,56,0.8)'; g.lineWidth = 2.5;
    g.setLineDash([6, 5]);
    g.beginPath(); g.arc(p.x, p.y, STONE.radius * S, 0, 7); g.stroke();
    g.setLineDash([]);
    text(g, 'RESTS HERE', p.x, p.y - STONE.radius * S - 16, 14, INK.navy, 'center', 800);
  }
}

function drawSparks(g, state) {
  for (const sp of state.sparks) {
    const p = worldToScreen(state, sp.x, sp.y);
    g.fillStyle = `rgba(255,255,255,${sp.life})`;
    g.beginPath(); g.arc(p.x, p.y, sp.r, 0, 7); g.fill();
  }
}

// ---- HUD -----------------------------------------------------------------
function drawScoreboard(g, state) {
  g.fillStyle = INK.panel; g.fillRect(0, 0, VIEW.w, 92);
  g.fillStyle = INK.accent; g.fillRect(0, 90, VIEW.w, 2);
  text(g, 'BUTTON & BROOM', 24, 28, 23, INK.paper, 'left', 800);
  text(g, 'a curling duel — Ember v Solar', 24, 56, 14.5, INK.dim, 'left', 600);

  // Team score boxes, centre stage.
  const boxW = 252, boxY = 10, boxH = 72;
  TEAMS.forEach((team, i) => {
    const x = VIEW.w / 2 - boxW - 34 + i * (boxW + 68);
    g.fillStyle = 'rgba(255,255,255,0.07)';
    rr(g, x, boxY, boxW, boxH, 10); g.fill();
    g.strokeStyle = state.turnTeam === i && state.phase !== 'matchOver'
      ? team.light : 'rgba(255,255,255,0.18)';
    g.lineWidth = state.turnTeam === i ? 3 : 1.5;
    rr(g, x, boxY, boxW, boxH, 10); g.stroke();
    g.fillStyle = team.main; rr(g, x + 12, boxY + 12, 16, 48, 5); g.fill();
    text(g, `${team.name} · ${team.who}`, x + 40, boxY + 24, 20, INK.paper, 'left', 800);
    text(g, String(state.score[i]), x + boxW - 18, boxY + 38, 46, INK.paper, 'right', 800);
    // Stones still to throw this end, as handle-coloured pips.
    const left = state.stonesPerEnd - state.thrown[i];
    for (let k = 0; k < state.stonesPerEnd; k++) {
      g.fillStyle = k < left ? team.main : 'rgba(255,255,255,0.16)';
      g.beginPath(); g.arc(x + 44 + k * 16, boxY + 56, 6, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1; g.stroke();
    }
    if (state.hammer === i) {
      drawHammer(g, x + 182, boxY + 54, 22, '#ffd94d');
      text(g, 'HAMMER', x + 196, boxY + 57, 12, '#ffd94d', 'left', 800);
    }
  });
  text(g, '—', VIEW.w / 2, 46, 30, INK.dim, 'center', 800);

  // End indicator, right.
  const ex = VIEW.w - 24;
  text(g, `END ${state.end} / ${state.endsTotal}`, ex, 30, 27, INK.paper, 'right', 800);
  const hammerTeam = TEAMS[state.hammer];
  drawHammer(g, ex - 196, 62, 24, '#ffd94d');
  text(g, `hammer: ${hammerTeam.name}`, ex, 64, 16.5, '#ffd94d', 'right', 700);
}

function drawMessage(g, state) {
  if (!state.message) return;
  g.font = '700 19px "Trebuchet MS", Verdana, sans-serif';
  const w = g.measureText(state.message).width + 44;
  const x = VIEW.w / 2 - w / 2;
  g.fillStyle = 'rgba(9,28,48,0.88)';
  rr(g, x, 100, w, 36, 18); g.fill();
  g.strokeStyle = state.sweeping ? INK.good : INK.panelEdge; g.lineWidth = 2;
  rr(g, x, 100, w, 36, 18); g.stroke();
  text(g, state.message, VIEW.w / 2, 119, 19,
    state.sweeping ? '#b8f5c2' : INK.paper, 'center', 700);
}

function drawMinimap(g, state) {
  const x = 24, y = 634, w = 442, h = 52;
  text(g, 'SHEET MAP', x, y - 10, 12.5, INK.dim, 'left', 800);
  g.fillStyle = '#dceef7'; rr(g, x, y, w, h, 8); g.fill();
  const mx = (wx) => x + (wx / SHEET.length) * w;
  const my = (wy) => y + h / 2 + (wy / (SHEET.halfWidth * 2)) * h;
  // House rings in miniature.
  const rings = [[1.83, '#2b6ea8'], [1.22, '#f4f9fc'], [0.61, '#d92632'], [0.15, '#f4f9fc']];
  for (const [r, c] of rings) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(mx(SHEET.teeX), my(0), (r / SHEET.length) * w, (r / (SHEET.halfWidth * 2)) * h, 0, 0, 7);
    g.fill();
  }
  g.fillStyle = 'rgba(217,38,50,0.8)';
  g.fillRect(mx(SHEET.farHogX) - 1, y + 3, 2.5, h - 6);
  g.fillRect(mx(SHEET.nearHogX) - 1, y + 3, 2.5, h - 6);
  // Camera window.
  const viewHalf = VIEW.w / 2 / S;
  g.strokeStyle = INK.accent; g.lineWidth = 2;
  rr(g, mx(state.cameraX - viewHalf), y + 2,
    (viewHalf * 2 / SHEET.length) * w, h - 4, 6); g.stroke();
  for (const s of state.stones) {
    if (s.removed) continue;
    g.fillStyle = TEAMS[s.team].main;
    g.beginPath(); g.arc(mx(s.x), my(s.y), 4.6, 0, 7); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.2; g.stroke();
  }
  // The predicted line in miniature, so a shot can be read end to end
  // even while the camera sits at the hack.
  if (state.predict && (state.phase === 'aim' || state.shotMode)) {
    g.strokeStyle = 'rgba(13,33,56,0.75)'; g.lineWidth = 2;
    g.setLineDash([4, 3]);
    g.beginPath();
    state.predict.points.forEach((pt, i) => {
      if (i === 0) g.moveTo(mx(pt.x), my(pt.y));
      else g.lineTo(mx(pt.x), my(pt.y));
    });
    g.stroke(); g.setLineDash([]);
  }
}

function drawWeightGauge(g, state) {
  const x = 492, y = 640, w = 330;
  text(g, 'WEIGHT', x, y - 16, 12.5, INK.dim, 'left', 800);
  const min = 7.4, max = 13.6;
  const zones = [
    [min, 9.2, '#2e7fb8', 'GUARD'], [9.2, 10.6, '#53d769', 'DRAW'],
    [10.6, 11.6, '#ffb340', 'HIT'], [11.6, max, '#d92632', 'TAKE-OUT'],
  ];
  for (const [a, b, c, label] of zones) {
    const zx = x + ((a - min) / (max - min)) * w;
    const zw = ((b - a) / (max - min)) * w;
    g.fillStyle = c; rr(g, zx + 1, y, zw - 2, 24, 5); g.fill();
    text(g, label, zx + zw / 2, y + 13, 12.5, '#0d2138', 'center', 800);
  }
  // The needle always shows the delivery weight that was set; the live
  // stone speed rides beside it while a stone travels.
  const shown = state.weight;
  const nx = x + ((clamp(shown, min, max) - min) / (max - min)) * w;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(nx, y - 4); g.lineTo(nx - 8, y - 16); g.lineTo(nx + 8, y - 16);
  g.closePath(); g.fill();
  g.fillRect(nx - 1.5, y - 2, 3, 28);
  const speedNote = state.phase === 'slide' && state.activeStone
    ? `  ·  stone ${Math.hypot(state.activeStone.vx, state.activeStone.vy).toFixed(1)} m/s`
    : '';
  text(g, `${shown.toFixed(1)} m/s${speedNote}`, x + w, y - 16, 14, INK.paper, 'right', 800);
  // Curl direction + sweep stamina under the gauge.
  const curlLabel = state.turn > 0 ? 'CURL ↷ in-turn (E)' : 'CURL ↶ out-turn (Q)';
  text(g, curlLabel, x, y + 44, 15.5, INK.paper, 'left', 700);
  const sx = x + 196;
  text(g, 'BRUSH', sx, y + 44, 12.5, INK.dim, 'left', 800);
  g.fillStyle = 'rgba(255,255,255,0.15)';
  rr(g, sx + 52, y + 37, 82, 13, 6); g.fill();
  g.fillStyle = state.stamina > 0.25 ? INK.good : INK.warn;
  rr(g, sx + 52, y + 37, 82 * clamp(state.stamina, 0, 1), 13, 6); g.fill();
}

function drawButtons(g, state) {
  const b = BUTTONS.release;
  const active = state.phase === 'aim';
  g.fillStyle = active ? '#d92632' : 'rgba(255,255,255,0.12)';
  rr(g, b.x, b.y, b.w, b.h, 12); g.fill();
  if (active) { g.strokeStyle = '#ffb3ab'; g.lineWidth = 2.5; rr(g, b.x, b.y, b.w, b.h, 12); g.stroke(); }
  text(g, state.phase === 'slide' ? 'SWEEP — HOLD SPACE' : 'RELEASE  ⏎',
    b.x + b.w / 2, b.y + b.h / 2 + 1, 19, active ? '#ffffff' : INK.dim, 'center', 800);
  const presets = [['guard', '1 GUARD'], ['draw', '2 DRAW'], ['takeout', '3 TAKE-OUT']];
  for (const [key, label] of presets) {
    const r = BUTTONS[key];
    g.fillStyle = state.preset === key ? INK.accent : 'rgba(255,255,255,0.12)';
    rr(g, r.x, r.y, r.w, r.h, 8); g.fill();
    text(g, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 12.5,
      state.preset === key ? '#06222b' : INK.paper, 'center', 800);
  }
}

function drawBottomPanel(g, state) {
  g.fillStyle = INK.panel; g.fillRect(0, 612, VIEW.w, 108);
  g.fillStyle = INK.accent; g.fillRect(0, 612, VIEW.w, 2);
  drawMinimap(g, state);
  drawWeightGauge(g, state);
  drawButtons(g, state);
  text(g, 'Mouse aim · wheel/W/S weight · A/D fine aim & brush lean · Q/E curl · Enter release · hold Space sweep · R restart · P pause · M mute · H help',
    24, 706, 13.5, INK.dim, 'left', 600);
}

function panel(g, w, h, cx = VIEW.w / 2) {
  const x = cx - w / 2, y = VIEW.h / 2 - h / 2;
  g.fillStyle = 'rgba(6,20,36,0.2)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.fillStyle = 'rgba(9,28,48,0.96)';
  rr(g, x, y, w, h, 18); g.fill();
  g.strokeStyle = INK.accent; g.lineWidth = 2.5; rr(g, x, y, w, h, 18); g.stroke();
  return { x, y };
}

function drawEndTable(g, state, cx, y) {
  const colW = 44, labelW = 110;
  const totalW = labelW + colW * state.endsTotal + 64;
  const x0 = cx - totalW / 2;
  text(g, '', x0, y, 15, INK.dim);
  for (let e = 0; e < state.endsTotal; e++) {
    text(g, String(e + 1), x0 + labelW + colW * e + colW / 2, y, 15, INK.dim, 'center', 800);
  }
  text(g, 'TOTAL', x0 + labelW + colW * state.endsTotal + 32, y, 15, INK.dim, 'center', 800);
  TEAMS.forEach((team, i) => {
    const ry = y + 34 + i * 38;
    g.fillStyle = team.main; rr(g, x0, ry - 13, 14, 26, 4); g.fill();
    text(g, team.name, x0 + 22, ry, 18, INK.paper, 'left', 800);
    for (let e = 0; e < state.endsTotal; e++) {
      const v = state.endScores[i][e];
      const isCurrent = e === state.end - 1;
      if (isCurrent) {
        g.fillStyle = 'rgba(57,194,215,0.18)';
        rr(g, x0 + labelW + colW * e + 3, ry - 16, colW - 6, 32, 7); g.fill();
      }
      text(g, v === null ? '·' : String(v),
        x0 + labelW + colW * e + colW / 2, ry, 19,
        v ? INK.paper : INK.dim, 'center', 800);
    }
    text(g, String(state.score[i]),
      x0 + labelW + colW * state.endsTotal + 32, ry, 24, INK.paper, 'center', 800);
  });
}

function drawBanner(g, state) {
  const b = state.banner;
  if (!b) return;
  // End banners sit left of centre so the house and its counting stones
  // stay in view beside the score table.
  const cx = b.align === 'left' ? 355 : VIEW.w / 2;
  const { y } = panel(g, b.align === 'left' ? 660 : 760, b.table ? 380 : 300, cx);
  text(g, b.title, cx, y + 58, 44, INK.paper, 'center', 800);
  b.lines.forEach((line, i) => {
    text(g, line, cx, y + 108 + i * 30, 20, INK.dim, 'center', 600);
  });
  let ty = y + 108 + b.lines.length * 30 + 26;
  if (b.table) { drawEndTable(g, state, cx, ty); ty += 128; }
  if (b.prompt) text(g, b.prompt, cx, ty + 6, 17, INK.accent, 'center', 700);
}

function drawTitle(g, state) {
  const { y } = panel(g, 820, 470);
  drawHammer(g, VIEW.w / 2 - 268, y + 74, 54, '#ffd94d');
  text(g, 'BUTTON & BROOM', VIEW.w / 2 + 20, y + 72, 52, INK.paper, 'center', 800);
  text(g, 'Six ends. Eight stones a side. Last stone wins the argument.',
    VIEW.w / 2, y + 122, 20, INK.dim, 'center', 600);
  const rows = [
    ['AIM', 'mouse — the dotted ghost shows the curl line'],
    ['WEIGHT', 'wheel or W/S · presets 1 guard · 2 draw · 3 take-out'],
    ['CURL', 'Q / E picks in-turn or out-turn'],
    ['RELEASE', 'Enter or the red button'],
    ['SWEEP', 'hold Space — brushes bend the line straight and add run'],
    ['LEAN', 'A / D while sweeping nudges the line sideways'],
  ];
  rows.forEach(([k, v], i) => {
    text(g, k, VIEW.w / 2 - 330, y + 172 + i * 34, 17, INK.accent, 'left', 800);
    text(g, v, VIEW.w / 2 - 210, y + 172 + i * 34, 17.5, INK.paper, 'left', 600);
  });
  text(g, 'Score with the stone closest to the button. Blank an end to keep the hammer.',
    VIEW.w / 2, y + 392, 16.5, INK.dim, 'center', 600);
  text(g, 'Click or press Enter to step onto the ice', VIEW.w / 2, y + 430, 19, '#ffd94d', 'center', 800);
  void state;
}

function drawHelp(g) {
  const { y } = panel(g, 780, 430);
  text(g, 'HOW AN END WORKS', VIEW.w / 2, y + 52, 34, INK.paper, 'center', 800);
  const lines = [
    'Teams alternate stones, eight each; the hammer team throws last.',
    'Only the team lying closest to the button scores — one point for',
    'every stone closer than the opponent\u2019s best. Ringed stones count.',
    'A stone that stops short of the far hog line comes off. Guards in',
    'front of the house protect a buried stone; take-out weight removes',
    'them. Sweeping polishes the ice: the stone runs farther and the',
    'curl fades, so a swept line visibly straightens. Lean with A/D to',
    'bend it a touch more. Whoever does not score takes the hammer',
    'next end; a blank end keeps it where it is. Tied after six ends?',
    'You play an extra end. Press H to return to the ice.',
  ];
  lines.forEach((line, i) =>
    text(g, line, VIEW.w / 2, y + 104 + i * 30, 18.5, INK.paper, 'center', 600));
}

export function drawGame(g, state) {
  g.clearRect(0, 0, VIEW.w, VIEW.h);
  drawSheet(g, state);
  drawBrushTrails(g, state);
  drawAimGhost(g, state);
  const sorted = [...state.stones].filter((s) => !s.removed)
    .sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(g, state, s);
  if (state.phase === 'aim') {
    // The stone waiting in the hack, handle set for the chosen turn.
    drawStone(g, state, {
      team: 0, x: SHEET.hackX, y: 0, angle: state.turn * 0.5,
      counting: false, id: -99,
    });
  }
  if (state.sweeping && state.activeStone && !state.activeStone.removed) {
    drawSweepers(g, state, state.activeStone);
  }
  drawSparks(g, state);
  drawScoreboard(g, state);
  drawMessage(g, state);
  drawBottomPanel(g, state);
  if (state.phase === 'title') drawTitle(g, state);
  if (state.banner) drawBanner(g, state);
  if (state.help) drawHelp(g);
  if (state.paused) {
    g.fillStyle = 'rgba(6,20,36,0.45)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
    text(g, 'PAUSED — P to resume', VIEW.w / 2, VIEW.h / 2, 40, INK.paper, 'center', 800);
  }
}
