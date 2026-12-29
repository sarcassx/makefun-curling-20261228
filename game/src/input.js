// input.js — keyboard and mouse, translated into game intents.
//   Mouse move        aim the delivery line
//   Mouse wheel / W S set the weight (delivery speed)
//   A D or Left Right fine-aim; while sweeping they lean the brushes
//   Q / E             in-turn / out-turn (curl direction)
//   1 2 3             shot presets: guard, draw, take-out weight
//   Enter / click     release the stone (or advance an end banner)
//   Hold Space / hold mouse button   sweep the travelling stone
//   R restart match   P pause   M mute   H help overlay
// The module only reports intents through callbacks; main.js owns the rules.

export function attachInput(canvas, view, cb) {
  const keys = new Set();
  let mouseDown = false;

  const toCanvas = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (view.w / rect.width),
      y: (ev.clientY - rect.top) * (view.h / rect.height),
    };
  };

  canvas.addEventListener('mousemove', (ev) => cb.onAim(toCanvas(ev)));
  canvas.addEventListener('mousedown', (ev) => {
    mouseDown = true;
    cb.onPress(toCanvas(ev));
  });
  window.addEventListener('mouseup', () => {
    if (mouseDown) { mouseDown = false; cb.onReleaseHold(); }
  });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    cb.onWeight(ev.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      ev.preventDefault();
    }
    if (ev.repeat) { keys.add(k); return; }
    keys.add(k);
    if (k === 'enter') cb.onConfirm();
    else if (k === 'q') cb.onTurn(-1);
    else if (k === 'e') cb.onTurn(1);
    else if (k === '1') cb.onPreset('guard');
    else if (k === '2') cb.onPreset('draw');
    else if (k === '3') cb.onPreset('takeout');
    else if (k === 'r') cb.onRestart();
    else if (k === 'p') cb.onPause();
    else if (k === 'm') cb.onMute();
    else if (k === 'h') cb.onHelp();
    else if (k === 'w' || k === 'arrowup') cb.onWeight(1);
    else if (k === 's' || k === 'arrowdown') cb.onWeight(-1);
    cb.onAnyKey();
  });
  window.addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); mouseDown = false; });

  // Polled each frame by main.js for held controls.
  return {
    sweeping: () => keys.has(' ') || mouseDown,
    lean: () => {
      let side = 0;
      if (keys.has('a') || keys.has('arrowleft')) side -= 1;
      if (keys.has('d') || keys.has('arrowright')) side += 1;
      return side;
    },
    fineAim: () => {
      let d = 0;
      if (keys.has('a') || keys.has('arrowleft')) d -= 1;
      if (keys.has('d') || keys.has('arrowright')) d += 1;
      return d;
    },
  };
}
