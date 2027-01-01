// The Rival (yellow): reads the house and picks a shot — draw, guard,
// freeze, or take-out — then delivers it with human-ish error. It aims by
// simulating candidate throws with the real physics and keeping the best.

import { HACK, HOUSE, RINGS, STONE_R, POWER_DRAW, POWER_TAKEOUT } from './config.js';
import { previewPath } from './physics.js';

function distToHouse(s) { return Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y); }
function inHouse(s) { return !s.removed && distToHouse(s) <= RINGS[0] + STONE_R; }

// Decide what the end needs. Returns { kind, tx, ty, label }.
export function chooseShot(stones, myTeam, stonesLeft) {
  const live = stones.filter(s => !s.removed);
  const mine = live.filter(s => s.team === myTeam && inHouse(s)).sort((a, b) => distToHouse(a) - distToHouse(b));
  const theirs = live.filter(s => s.team !== myTeam && inHouse(s)).sort((a, b) => distToHouse(a) - distToHouse(b));
  const lastStone = stonesLeft === 1;

  // Opponent sitting shot stone and exposed: take it out (unless it is
  // buried behind guards, where a draw around is smarter).
  if (theirs.length && (!mine.length || distToHouse(theirs[0]) < distToHouse(mine[0]))) {
    const target = theirs[0];
    const guard = live.find(s => s.team !== myTeam && !inHouse(s) &&
      Math.abs(s.y - target.y) < STONE_R * 1.6 && s.x < target.x - STONE_R && s.x > target.x - 190);
    if (!guard || lastStone) {
      return { kind: 'takeout', tx: target.x, ty: target.y, label: 'Take-out on your shot stone' };
    }
    return { kind: 'draw', tx: HOUSE.x - 6, ty: HOUSE.y + (target.y > HOUSE.y ? -34 : 34), label: 'Draws around the guard' };
  }

  // We hold shot stone: protect it with a guard, or add a second counter.
  if (mine.length && (!theirs.length || distToHouse(mine[0]) < distToHouse(theirs[0]))) {
    if (!lastStone && mine.length === 1) {
      const shot = mine[0];
      return { kind: 'guard', tx: shot.x - 150, ty: shot.y, label: 'Guard in front of shot stone' };
    }
    return { kind: 'draw', tx: HOUSE.x + 18, ty: HOUSE.y + (mine[0].y > HOUSE.y ? -40 : 40), label: 'Draws for a second counter' };
  }

  // Empty house: open with a centre draw, or a corner guard early.
  if (!live.some(inHouse)) {
    if (stonesLeft >= 4) return { kind: 'guard', tx: HOUSE.x - 168, ty: HOUSE.y - 52, label: 'Corner guard to open' };
    return { kind: 'draw', tx: HOUSE.x, ty: HOUSE.y, label: 'Draw to the button' };
  }
  return { kind: 'draw', tx: HOUSE.x - 10, ty: HOUSE.y, label: 'Draw to the four-foot' };
}

// Search angle/power/spin whose simulated finish best matches the plan,
// then add delivery error scaled by shot difficulty.
export function planThrow(stones, myTeam, stonesLeft, rng = Math.random) {
  const plan = chooseShot(stones, myTeam, stonesLeft);
  const obstacles = stones.filter(s => !s.removed);
  let best = null;

  const powers = plan.kind === 'takeout'
    ? [POWER_TAKEOUT - 60, POWER_TAKEOUT - 20, POWER_TAKEOUT + 25, POWER_TAKEOUT + 70]
    : [POWER_DRAW - 34, POWER_DRAW - 16, POWER_DRAW, POWER_DRAW + 16, POWER_DRAW + 34, POWER_DRAW + 52];
  if (plan.kind === 'guard') powers.splice(0, powers.length, POWER_DRAW - 44, POWER_DRAW - 34, POWER_DRAW - 24);

  for (const spin of [-1, 1]) {
    for (const power of powers) {
      for (let da = -0.055; da <= 0.055; da += 0.0055) {
        const base = Math.atan2(plan.ty - HACK.y, plan.tx - HACK.x);
        const angle = base + da;
        const sim = previewPath(HACK.x, HACK.y, angle, power, spin, obstacles);
        let score;
        if (plan.kind === 'takeout') {
          // Reward first contact near the target centre, punish whiffs.
          score = sim.hit
            ? Math.hypot(sim.hit.x - plan.tx, sim.hit.y - plan.ty) - 60
            : 400 + Math.hypot(sim.end.x - plan.tx, sim.end.y - plan.ty);
        } else {
          score = Math.hypot(sim.end.x - plan.tx, sim.end.y - plan.ty);
          if (sim.hit) score += 55; // bumping stones on a draw is usually bad
        }
        if (!best || score < best.score) best = { angle, power, spin, score };
      }
    }
  }

  // Human error: aim wobble and weight wobble, bigger on take-outs.
  const hard = plan.kind === 'takeout' ? 1.5 : 1;
  best.angle += (rng() - 0.5) * 0.011 * hard;
  best.power *= 1 + (rng() - 0.5) * 0.045 * hard;
  return { ...best, kind: plan.kind, label: plan.label, tx: plan.tx, ty: plan.ty };
}
