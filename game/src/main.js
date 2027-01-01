// Button & Broom — match flow: turns, ends, hammer, hog-line rule,
// scoring, and the deterministic ?shot= scenes used for screenshots.

import {
  W, H, HACK, HOUSE, RINGS, HOG_FAR, STONE_R, TEAMS, ENDS,
  STONES_PER_END, POWER_MIN, POWER_MAX, POWER_DRAW, CENTER_Y, FRICTION,
} from './config.js';
import { makeStone, stepStones, outOfPlay, speed } from './physics.js';
import { planThrow } from './ai.js';
import { draw, BUTTONS } from './render.js';
import { attachInput } from './input.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const shotMode = new URLSearchParams(location.search).get('shot');

const st = {
  stones: [], phase: 'cover', cover: true, banner: null,
  end: 1, scores: [[], []], thrown: [0, 0], hammer: 1, turn: 0,
  aim: { angle: 0, power: POWER_DRAW, spin: 1 },
  mouse: { x: HOUSE.x, y: CENTER_Y }, mouseDown: false, spaceDown: false,
  delivered: null, sweeping: false, shotStone: null,
  message: '', lastPower: POWER_DRAW, particles: [], soundOn: true,
  aiPlan: null, aiTimer: 0, settleTimer: 0,
};
window.__game = st;

function resetMatch() {
  st.scores = [Array(ENDS).fill(null), Array(ENDS).fill(null)];
  st.end = 1; st.hammer = 1; // Rival holds hammer first; you throw first.
  startEnd();
}

function startEnd() {
  st.stones = [];
  st.thrown = [0, 0];
  st.delivered = null; st.banner = null; st.cover = false;
  st.turn = 1 - st.hammer;
  beginTurn();
}

function beginTurn() {
  updateShotStone();
  if (st.thrown[0] >= STONES_PER_END && st.thrown[1] >= STONES_PER_END) {
    scoreEnd(); return;
  }
  if (st.turn === 0) {
    st.phase = 'aim';
    st.aim.power = POWER_DRAW;
    st.message = st.thrown[0] + st.thrown[1] === 0
      ? `End ${st.end} — your throw. Aim at the house!`
      : 'Your throw — mouse aims, wheel sets weight';
  } else {
    st.phase = 'aiThink';
    st.aiTimer = 0.95;
    st.message = 'Rival is reading the house…';
  }
}

function throwStone(team, angle, power, spin, label) {
  const s = makeStone(team, HACK.x, HACK.y);
  s.vx = Math.cos(angle) * power;
  s.vy = Math.sin(angle) * power;
  s.spin = spin; s.moving = true;
  st.stones.push(s);
  st.delivered = s;
  st.thrown[team]++;
  st.lastPower = power;
  st.phase = 'sliding';
  st.message = team === 0
    ? 'Stone away — HOLD to sweep!'
    : `Rival throws: ${label || 'a stone'}`;
  audio.release();
}

function settle() {
  const s = st.delivered;
  let note = '';
  if (s && !s.removed) {
    if (outOfPlay(s)) { s.removed = true; note = 'Through the house and out the back.'; }
    else if (s.x < HOG_FAR && !s.touched) {
      s.removed = true;
      note = 'Hogged! A stone that stops short of the far hog line is removed.';
    }
  }
  for (const o of st.stones) if (!o.removed && outOfPlay(o)) o.removed = true;
  st.delivered = null; st.sweeping = false;
  audio.slideLevel(0, false);
  updateShotStone();
  if (note) st.message = note;
  st.turn = 1 - st.turn;
  // Brief pause so the result reads, then the next thrower steps up.
  st.phase = 'pause'; st.settleTimer = note ? 1.5 : 0.55;
}

function houseStones() {
  return st.stones.filter(s => !s.removed &&
    Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y) <= RINGS[0] + STONE_R);
}
function updateShotStone() {
  const inHouse = houseStones().sort((a, b) =>
    Math.hypot(a.x - HOUSE.x, a.y - HOUSE.y) - Math.hypot(b.x - HOUSE.x, b.y - HOUSE.y));
  st.shotStone = inHouse[0] || null;
  return inHouse;
}

function scoreEnd() {
  const inHouse = updateShotStone();
  let scorer = -1, points = 0;
  if (inHouse.length) {
    scorer = inHouse[0].team;
    const bestOther = inHouse.find(s => s.team !== scorer);
    const limit = bestOther
      ? Math.hypot(bestOther.x - HOUSE.x, bestOther.y - HOUSE.y) : Infinity;
    points = inHouse.filter(s => s.team === scorer &&
      Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y) < limit).length;
  }
  if (st.scores[0].length < st.end) { st.scores[0].push(null); st.scores[1].push(null); }
  st.scores[0][st.end - 1] = scorer === 0 ? points : 0;
  st.scores[1][st.end - 1] = scorer === 1 ? points : 0;
  const totals = st.scores.map(row => row.reduce((a, v) => a + (v || 0), 0));
  const matchDone = st.end >= ENDS && totals[0] !== totals[1];
  audio.chime(scorer === 0);

  if (matchDone) {
    st.phase = 'matchOver';
    const youWon = totals[0] > totals[1];
    st.banner = {
      kicker: 'FULL TIME',
      title: youWon ? 'You win the duel!' : 'The Rival takes it',
      lines: [
        `Final score — You ${totals[0]} : ${totals[1]} Rival`,
        youWon ? 'Shot stone, every end. The broom is yours.'
               : 'So close. The ice remembers — run it back.',
      ],
      cta: '▶  CLICK TO PLAY AGAIN',
    };
    st.message = '';
    return;
  }
  // Hammer passes to the team that did not score; a blank end keeps it.
  if (scorer >= 0) st.hammer = 1 - scorer;
  const tiedExtra = st.end >= ENDS && totals[0] === totals[1];
  st.phase = 'endBanner';
  st.banner = {
    kicker: `END ${st.end} COMPLETE`,
    title: scorer < 0 ? 'Blank end — no score'
      : scorer === 0 ? `You score ${points}!` : `Rival scores ${points}`,
    lines: [
      `Score — You ${totals[0]} : ${totals[1]} Rival`,
      tiedExtra ? 'All square — one extra end decides it!'
        : `${TEAMS[st.hammer].name === 'You' ? 'You hold' : 'Rival holds'} the hammer next end.`,
    ],
    cta: '▶  CLICK FOR THE NEXT END',
  };
  st.message = '';
}

function nextAfterBanner() {
  if (st.phase === 'matchOver') { resetMatch(); return; }
  st.end++;
  startEnd();
}

// ---------- per-frame update ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotMode) update(dt);
  draw(g, st, now / 1000);
  requestAnimationFrame(frame);
}

function update(dt) {
  // Particles always drift and fade.
  for (const p of st.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 26 * dt; p.life -= dt * 1.4;
  }
  st.particles = st.particles.filter(p => p.life > 0);

  if (st.phase === 'aiThink') {
    st.aiTimer -= dt;
    if (st.aiTimer <= 0) {
      const plan = planThrow(st.stones, 1, STONES_PER_END - st.thrown[1]);
      st.aiPlan = plan;
      throwStone(1, plan.angle, plan.power, plan.spin, plan.label);
    }
  } else if (st.phase === 'sliding') {
    const s = st.delivered;
    if (st.turn === 0) {
      st.sweeping = (st.mouseDown || st.spaceDown) && s && s.moving;
    } else {
      // Rival sweeps draws that look light, never take-outs.
      const stopX = s ? s.x + speed(s) * speed(s) / (2 * FRICTION) : 0;
      st.sweeping = !!(s && s.moving && st.aiPlan && st.aiPlan.kind !== 'takeout' &&
        stopX < st.aiPlan.tx - 14 && speed(s) < 215);
    }
    const events = stepStones(st.stones, dt, st.sweeping, s);
    for (const ev of events) {
      audio.clack(ev.force);
      burst(ev.x, ev.y, 10, 'rgba(210,235,255,0.95)');
      if (ev.force > 150) st.message = 'CRACK! Granite on granite.';
    }
    if (st.sweeping && s && s.moving) {
      burst(s.x + s.vx * 0.06, s.y + s.vy * 0.06, 2, 'rgba(255,255,255,0.9)');
      if (st.turn === 0) st.message = 'SWEEPING — straighter and longer!';
    }
    audio.slideLevel(s && s.moving ? speed(s) / POWER_MAX : 0, st.sweeping);
    updateShotStone();
    if (!st.stones.some(o => o.moving && !o.removed)) settle();
  } else if (st.phase === 'pause') {
    st.settleTimer -= dt;
    if (st.settleTimer <= 0) beginTurn();
  }
}

function burst(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 18 + Math.random() * 66;
    st.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14,
      r: 1 + Math.random() * 2.2, life: 0.5 + Math.random() * 0.5, color,
    });
  }
}

// ---------- input wiring ----------
function clampAim() {
  const a = Math.atan2(st.mouse.y - HACK.y, Math.max(120, st.mouse.x - HACK.x));
  st.aim.angle = Math.max(-0.17, Math.min(0.17, a));
}
attachInput(canvas, {
  move(p) {
    st.mouse = p;
    if (st.phase === 'aim') clampAim();
    if (st.mouseDown && st.phase === 'aim') meterDrag(p);
  },
  down(p) {
    audio.unlock();
    st.mouse = p; st.mouseDown = true;
    if (shotMode) return;
    const btn = BUTTONS.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (btn) {
      if (btn.id === 'curl') st.aim.spin *= -1;
      if (btn.id === 'sound') st.soundOn = audio.setEnabled(!st.soundOn);
      if (btn.id === 'restart') { st.cover = false; resetMatch(); }
      return;
    }
    if (st.cover) { st.cover = false; resetMatch(); return; }
    if (st.phase === 'endBanner' || st.phase === 'matchOver') { nextAfterBanner(); return; }
    if (st.phase === 'aim' && meterDrag(p)) return;
    if (st.phase === 'aim') {
      clampAim();
      throwStone(0, st.aim.angle, st.aim.power, st.aim.spin);
    }
  },
  up() { st.mouseDown = false; },
  wheel(dir) {
    if (st.phase === 'aim') {
      st.aim.power = Math.max(POWER_MIN, Math.min(POWER_MAX, st.aim.power + dir * 9));
    }
  },
  key(code, isDown) {
    if (code === 'Space') {
      st.spaceDown = isDown;
      if (isDown && !shotMode) {
        audio.unlock();
        if (st.cover) { st.cover = false; resetMatch(); }
        else if (st.phase === 'endBanner' || st.phase === 'matchOver') nextAfterBanner();
        else if (st.phase === 'aim') { clampAim(); throwStone(0, st.aim.angle, st.aim.power, st.aim.spin); }
      }
    }
    if (!isDown) return;
    if (code === 'KeyA' || code === 'KeyD') st.aim.spin *= -1;
    if (code === 'KeyW' || code === 'ArrowUp') st.aim.power = Math.min(POWER_MAX, st.aim.power + 9);
    if (code === 'KeyS' || code === 'ArrowDown') st.aim.power = Math.max(POWER_MIN, st.aim.power - 9);
    if (code === 'KeyM') st.soundOn = audio.setEnabled(!st.soundOn);
    if (code === 'KeyR') { st.cover = false; resetMatch(); }
  },
});

// Clicking/dragging the weight meter sets weight instead of throwing.
function meterDrag(p) {
  const x = 330, y = 618, w = 620, h = 36;
  if (p.x < x || p.x > x + w || p.y < y || p.y > y + h) return false;
  st.aim.power = POWER_MIN + (p.x - x) / w * (POWER_MAX - POWER_MIN);
  return true;
}

// ---------- deterministic screenshot scenes ----------
function place(team, x, y, angle = 0.6) {
  const s = makeStone(team, x, y);
  s.angle = angle; s.touched = true;
  st.stones.push(s);
  return s;
}
function setupShot(mode) {
  st.cover = false; st.banner = null;
  st.scores = [[2, 0, null, null], [0, 1, null, null]];
  if (mode === 'cover') {
    st.cover = true; st.phase = 'cover'; st.end = 1;
    st.scores = [[null, null, null, null], [null, null, null, null]];
    st.thrown = [0, 0]; st.message = '';
    place(0, HOUSE.x - 14, CENTER_Y - 20, 0.4);
    place(1, HOUSE.x + 34, CENTER_Y + 30, 2.2);
    place(0, HOUSE.x - 150, CENTER_Y - 46, 1.1); // guard
    place(1, HOUSE.x - 62, CENTER_Y + 58, 2.9);
    updateShotStone();
  } else if (mode === 'throw') {
    st.phase = 'sliding'; st.end = 2; st.thrown = [2, 2]; st.turn = 0;
    st.message = 'SWEEPING — straighter and longer!';
    place(1, HOUSE.x - 10, CENTER_Y + 16, 2.0);
    place(0, HOUSE.x - 128, CENTER_Y - 52, 0.9);
    place(1, HOUSE.x + 48, CENTER_Y - 38, 1.4);
    const s = place(0, 618, CENTER_Y - 34, 0.8);
    s.vx = 252; s.vy = 14; s.spin = 1; s.moving = true;
    for (let i = 1; i <= 22; i++) s.trail.push({ x: 618 - i * 11, y: CENTER_Y - 34 - i * 1.15 });
    st.delivered = s; st.sweeping = true; st.lastPower = POWER_DRAW + 18;
    for (let i = 0; i < 42; i++) {
      st.particles.push({
        x: 640 + Math.random() * 90, y: CENTER_Y - 62 + Math.random() * 58,
        vx: 30, vy: -8, r: 1 + Math.random() * 2.2, life: 0.85,
        color: 'rgba(255,255,255,0.95)',
      });
    }
    updateShotStone();
  } else if (mode === 'house') {
    st.phase = 'aim'; st.end = 3; st.thrown = [3, 3]; st.turn = 0; st.hammer = 0;
    st.scores = [[2, 0, null, null], [0, 1, null, null]];
    st.message = 'Your throw — draw to the button';
    place(1, HOUSE.x + 4, CENTER_Y + 30, 2.1);   // rival shot stone
    place(0, HOUSE.x + 46, CENTER_Y - 54, 0.5);
    place(1, HOUSE.x - 44, CENTER_Y - 44, 1.7);
    place(0, HOUSE.x - 156, CENTER_Y - 58, 1.0); // corner guard
    place(1, HOUSE.x + 58, CENTER_Y + 40, 2.8);
    place(0, HOUSE.x - 70, CENTER_Y + 64, 0.2);
    st.mouse = { x: HOUSE.x - 4, y: CENTER_Y - 6 };
    st.aim = { angle: 0.06, power: POWER_DRAW - 14, spin: -1 };
    updateShotStone();
  } else if (mode === 'score') {
    st.phase = 'endBanner'; st.end = 3; st.thrown = [4, 4]; st.hammer = 1;
    st.scores = [[2, 0, 2, null], [0, 1, 0, null]];
    st.message = '';
    place(0, HOUSE.x - 12, CENTER_Y - 14, 0.4);
    place(0, HOUSE.x + 26, CENTER_Y + 24, 1.9);
    place(1, HOUSE.x + 52, CENTER_Y - 34, 2.6);
    place(1, HOUSE.x - 140, CENTER_Y + 44, 1.2);
    place(0, HOUSE.x - 58, CENTER_Y + 52, 0.8);
    updateShotStone();
    st.banner = {
      kicker: 'END 3 COMPLETE',
      title: 'You score 2!',
      lines: ['Score — You 4 : 1 Rival', 'Rival holds the hammer next end.'],
      cta: '▶  CLICK FOR THE NEXT END',
    };
  }
}

if (shotMode) setupShot(shotMode);
else { resetMatch(); st.cover = true; st.phase = 'cover'; st.message = ''; }
requestAnimationFrame(frame);
