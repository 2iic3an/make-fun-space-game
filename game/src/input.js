// Keyboard + mouse input. Keys: WASD/arrows thrust, Shift boost, Space brake,
// E dock/interact, Q scan pulse, P pause, M mute, R restart, Enter launch.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    // Thrust vector in screen space, set each frame by main.js from keys/autopilot.
    tx: 0, ty: 0, boost: false, brake: false,
    mouse: { x: 0, y: 0, clicked: false, wx: 0, wy: 0 },
    pressed: new Set(), // edge-triggered keys, consumed by main.js
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    if (KEYMAP[e.code]) keys.add(KEYMAP[e.code]);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add('boost');
    if (e.code === 'Space') keys.add('brake');
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.delete('boost');
    if (e.code === 'Space') keys.delete('brake');
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
    input.mouse.clicked = true;
  });
  window.addEventListener('blur', () => keys.clear());
  return input;
}

/** Read the held movement keys into a unit thrust vector. */
export function readKeys(input) {
  let x = 0, y = 0;
  if (input.keys.has('left')) x -= 1;
  if (input.keys.has('right')) x += 1;
  if (input.keys.has('up')) y -= 1;
  if (input.keys.has('down')) y += 1;
  const len = Math.hypot(x, y);
  if (len > 0) { x /= len; y /= len; }
  return { x, y, boost: input.keys.has('boost'), brake: input.keys.has('brake') };
}
