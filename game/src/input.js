// Mouse + keyboard capture, translated into game intents.
// Aiming: mouse position is the skip's broom. Weight: mouse wheel or W/S,
// or click/drag on the weight meter. Throw: click or Space. Sweep: hold
// the mouse button or Space while your stone slides. Curl: A/D flips spin.

import { W, H } from './config.js';

export function attachInput(canvas, handlers) {
  const toGame = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * W,
      y: (e.clientY - r.top) / r.height * H,
    };
  };
  canvas.addEventListener('mousemove', (e) => handlers.move(toGame(e)));
  canvas.addEventListener('mousedown', (e) => { e.preventDefault(); handlers.down(toGame(e)); });
  window.addEventListener('mouseup', () => handlers.up());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    handlers.wheel(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const p = toGame(e.touches[0]);
    handlers.move(p); handlers.down(p);
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault(); handlers.move(toGame(e.touches[0]));
  }, { passive: false });
  canvas.addEventListener('touchend', (e) => { e.preventDefault(); handlers.up(); });

  const held = new Set();
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    held.add(e.code);
    handlers.key(e.code, true);
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    handlers.key(e.code, false);
  });
  return { held };
}
