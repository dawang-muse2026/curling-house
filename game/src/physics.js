// Stone motion: ice friction, late-breaking curl, sweeping, collisions.
// A stone is { x, y, vx, vy, spin, team, moving, touched, trail[] }.

import {
  FRICTION, SWEEP_FRICTION, SWEEP_CURL, CURL_ACCEL,
  RESTITUTION, STOP_SPEED, STONE_R, SHEET, BACK_LINE,
} from './config.js';

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0, spin: 0,
    moving: false, touched: false, removed: false,
    angle: Math.random() * Math.PI * 2, trail: [],
  };
}

export function speed(s) { return Math.hypot(s.vx, s.vy); }

// Advance every moving stone by dt seconds. `sweeping` applies to the stone
// currently being delivered. Returns collision events for sound/particles.
export function stepStones(stones, dt, sweeping, delivered) {
  const events = [];
  // Sub-step so fast take-outs cannot tunnel through a resting stone.
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let k = 0; k < steps; k++) {
    for (const s of stones) {
      if (!s.moving || s.removed) continue;
      const v = speed(s);
      if (v <= 0) { s.moving = false; continue; }
      const ux = s.vx / v, uy = s.vy / v;
      const isDelivered = s === delivered;
      const sweepingThis = isDelivered && sweeping;

      // Curl: lateral acceleration that grows as the stone slows — the
      // classic late break. Sweeping straightens the line back out.
      const lateFactor = Math.max(0, Math.min(1, 1.25 - v / 340));
      const curl = s.spin * CURL_ACCEL * lateFactor * (sweepingThis ? SWEEP_CURL : 1);
      s.vx += -uy * curl * h;
      s.vy += ux * curl * h;

      // Friction opposes motion; sweeping warms the ice and extends the slide.
      const decel = FRICTION * (sweepingThis ? SWEEP_FRICTION : 1);
      const nv = Math.max(0, speed(s) - decel * h);
      if (nv <= STOP_SPEED && v < 26) {
        s.vx = 0; s.vy = 0; s.moving = false;
      } else {
        const cur = speed(s) || 1;
        s.vx *= nv / cur; s.vy *= nv / cur;
      }
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * 0.9; // handle rotation reads as spin
    }
    collide(stones, events);
  }
  for (const s of stones) {
    if (s.moving && speed(s) <= STOP_SPEED) { s.vx = 0; s.vy = 0; s.moving = false; }
    if (s.moving) {
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 46) s.trail.shift();
    }
  }
  return events;
}

function collide(stones, events) {
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      if (!a.moving && !b.moving) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      // Separate the overlap evenly.
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // Equal-mass elastic exchange along the line of centres.
      const avn = a.vx * nx + a.vy * ny;
      const bvn = b.vx * nx + b.vy * ny;
      const rel = avn - bvn;
      if (rel <= 0) continue;
      const impulse = rel * (1 + RESTITUTION) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // The struck stone keeps a whisper of the shooter's curl.
      if (a.moving && !b.moving) b.spin = a.spin * 0.35;
      if (b.moving && !a.moving) a.spin = b.spin * 0.35;
      a.moving = speed(a) > STOP_SPEED;
      b.moving = speed(b) > STOP_SPEED;
      a.touched = b.touched = true;
      events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: rel });
    }
  }
}

// A stone is out of play if it leaves the sheet or crosses the back line.
export function outOfPlay(s) {
  return s.x > BACK_LINE + STONE_R ||
    s.y < SHEET.y0 - STONE_R || s.y > SHEET.y1 + STONE_R ||
    s.x < SHEET.x0 - STONE_R;
}

// Simulate a throw on a cloned stone set to draw the bending preview line.
// Returns the path points and where the stone would stop (ignoring hits
// beyond marking the first contact).
export function previewPath(x, y, angle, power, spin, obstacles) {
  const ghost = makeStone(-1, x, y);
  ghost.vx = Math.cos(angle) * power;
  ghost.vy = Math.sin(angle) * power;
  ghost.spin = spin;
  ghost.moving = true;
  const pts = [{ x, y }];
  let hit = null;
  for (let t = 0; t < 14 && ghost.moving; t += 1 / 30) {
    stepStones([ghost], 1 / 30, false, ghost);
    if (t % (3 / 30) < 1 / 30) pts.push({ x: ghost.x, y: ghost.y });
    for (const o of obstacles) {
      if (o.removed) continue;
      if (Math.hypot(o.x - ghost.x, o.y - ghost.y) < STONE_R * 2) {
        hit = { x: ghost.x, y: ghost.y, stone: o };
        break;
      }
    }
    if (hit || outOfPlay(ghost)) break;
  }
  return { pts, end: { x: ghost.x, y: ghost.y }, hit };
}
