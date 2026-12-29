// config.js — every number that defines the sheet, the stones and the match.
// World units are metres. x runs down the sheet (hack at the left, house at
// the right), y runs across it, 0 on the centre line. The renderer maps this
// world onto a 1280x720 canvas with a scrolling camera.

export const VIEW = { w: 1280, h: 720, scale: 76, centreY: 392 };

export const SHEET = {
  length: 41,          // playable ice, x = 0 .. 41
  halfWidth: 2.6,      // side lines at y = +/-2.6
  hackX: 2.0,          // delivery hack: every stone starts here
  nearHogX: 8.4,       // near hog line
  farHogX: 30.6,       // far hog line: a stone must cross it (or touch the house)
  teeX: 36.0,          // centre of the house (the button / tee)
  backX: 38.3,         // back line: fully past it and the stone is removed
  houseR: 1.83,        // 12-foot ring radius
  ringRadii: [1.83, 1.22, 0.61, 0.15], // 12ft, 8ft, 4ft, button
};

export const STONE = {
  radius: 0.21,        // a touch plump versus a real stone, for readability
  friction: 1.45,      // ice deceleration, m/s^2 (arcade-fast, still weighty)
  curl: 0.058,         // lateral acceleration coefficient from the turn
  restitution: 0.93,   // stone-on-stone bounciness for take-outs
  stopSpeed: 0.045,    // below this a stone is at rest
};

export const MATCH = {
  ends: 6,
  stonesPerEnd: 8,     // per team, alternating, hammer team throws last
  minWeight: 7.4,      // delivery speed range, m/s
  maxWeight: 13.6,
  drawWeight: 9.85,    // about button weight on this ice
  timeScale: 1.3,      // physics runs a little faster than real time
};

// The two rinks. Ember is the player (crimson handles), Solar is the CPU
// (golden handles). Names, colours and the banner art are all original.
export const TEAMS = [
  { id: 0, name: 'EMBER', who: 'YOU', main: '#d92632', dark: '#8f1220',
    light: '#ff7a6b', ink: '#ffffff' },
  { id: 1, name: 'SOLAR', who: 'CPU', main: '#f5b301', dark: '#a97600',
    light: '#ffd94d', ink: '#3a2a00' },
];

export const INK = {
  navy: '#0d2138', panel: 'rgba(9,28,48,0.92)', panelEdge: '#2e5f8a',
  paper: '#f4f9fc', dim: '#a9c6da', accent: '#39c2d7', good: '#53d769',
  warn: '#ffb340', iceLine: '#2b6ea8',
};

// Deterministic RNG (mulberry32) so screenshot scenes and ice pebble are
// identical on every load; live play reseeds from the clock.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
