// Striker Valley — input: keyboard state plus the mouse. The game reads
// this, never the DOM directly, so the match logic stays testable and
// the staged screenshots can drive the same code with scripted input.

export function makeInput() {
  return {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    clicked: false, // consumed by main.js once per frame
    clickX: 0,
    clickY: 0,
    anyKey: false,
  };
}

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    input.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    input.anyKey = true;
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseDown = true;
    input.clicked = true;
    input.clickX = ((e.clientX - r.left) / r.width) * canvas.width;
    input.clickY = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
}

export function isDown(input, ...names) {
  return names.some((n) => input.keys.has(n));
}

// Movement vector from WASD / arrows, normalised. (0, 0) when idle.
// Screen up is -z (toward the far touchline) in the default camera.
export function moveVector(input) {
  let x = 0;
  let z = 0;
  if (isDown(input, 'a', 'ArrowLeft')) x -= 1;
  if (isDown(input, 'd', 'ArrowRight')) x += 1;
  if (isDown(input, 'w', 'ArrowUp')) z -= 1;
  if (isDown(input, 's', 'ArrowDown')) z += 1;
  const len = Math.hypot(x, z);
  if (len > 0) {
    x /= len;
    z /= len;
  }
  return { x, z };
}

export function consumeClick(input) {
  if (!input.clicked) return null;
  input.clicked = false;
  return { x: input.clickX, y: input.clickY };
}
