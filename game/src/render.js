// All drawing: pebbled ice, houses, granite stones, sweeping brooms,
// scoreboard, weight meter, aim preview, banners. Pure render — no rules.

import {
  W, H, SHEET, CENTER_Y, HACK, HOUSE, FAR_HOUSE, RINGS, HOG_NEAR, HOG_FAR,
  BACK_LINE, TEE_LINE, STONE_R, TEAMS, PALETTE, ENDS, STONES_PER_END,
  POWER_MIN, POWER_MAX, POWER_DRAW,
} from './config.js';
import { previewPath } from './physics.js';

export const BUTTONS = [
  { id: 'curl', x: 1016, y: 636, w: 118, h: 40, label: 'Curl: In-turn' },
  { id: 'sound', x: 1144, y: 636, w: 52, h: 40, label: '♪' },
  { id: 'restart', x: 1204, y: 636, w: 60, h: 40, label: 'Reset' },
];

// Deterministic speckle so the ice looks the same every frame.
function seeded(n) { let s = n; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

let iceCache = null;
function iceLayer() {
  if (iceCache) return iceCache;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rnd = seeded(20270101);

  // Arena backdrop: deep blue boards with a soft vignette.
  const bg = g.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 900);
  bg.addColorStop(0, '#173a5e'); bg.addColorStop(1, '#0a1c31');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.045)';
  for (let i = 0; i < 26; i++) g.fillRect(0, i * 30, W, 1);
  // Arena stands: rows of spectators above and below the sheet, floodlight glow.
  const crowdCols = ['#d93a2b','#f2b705','#7fb2d9','#eef6ff','#2e9e63','#e07ab0'];
  for (const bandY of [140, 568]) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 150; i++) {
        const cx = 18 + i * 8.4 + (row % 2) * 4, cy = bandY + row * 9;
        g.fillStyle = crowdCols[Math.floor(rnd() * crowdCols.length)];
        g.globalAlpha = 0.22 + rnd() * 0.38;
        g.beginPath(); g.arc(cx, cy, 2.2, 0, 7); g.fill();
      }
    }
  }
  g.globalAlpha = 1;
  for (const fx of [240, 640, 1040]) {
    const glow = g.createRadialGradient(fx, 120, 8, fx, 120, 260);
    glow.addColorStop(0, 'rgba(255,240,200,0.20)'); glow.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = glow; g.fillRect(fx - 260, 0, 520, 420);
  }

  // The sheet itself.
  const ice = g.createLinearGradient(SHEET.x0, SHEET.y0, SHEET.x1, SHEET.y1);
  ice.addColorStop(0, PALETTE.iceLo); ice.addColorStop(0.45, PALETTE.iceHi);
  ice.addColorStop(1, '#cfe8f8');
  roundRect(g, SHEET.x0 - 14, SHEET.y0 - 14, SHEET.x1 - SHEET.x0 + 28, SHEET.y1 - SHEET.y0 + 28, 26);
  g.fillStyle = '#7fb2d9'; g.fill();
  roundRect(g, SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0, 18);
  g.fillStyle = ice; g.fill();
  g.save();
  roundRect(g, SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0, 18);
  g.clip();

  // Pebbled texture: thousands of tiny frozen droplets catching light.
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.x0 + rnd() * (SHEET.x1 - SHEET.x0);
    const y = SHEET.y0 + rnd() * (SHEET.y1 - SHEET.y0);
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(120,170,215,0.35)';
    g.beginPath(); g.arc(x, y, 0.6 + rnd() * 1.3, 0, 7); g.fill();
  }
  // Skate scratches and broom-polished lanes.
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
  for (let i = 0; i < 90; i++) {
    const x = SHEET.x0 + rnd() * (SHEET.x1 - SHEET.x0);
    const y = SHEET.y0 + rnd() * (SHEET.y1 - SHEET.y0);
    const len = 20 + rnd() * 90, a = (rnd() - 0.5) * 0.35;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  const sheen = g.createLinearGradient(0, SHEET.y0, W, SHEET.y1);
  sheen.addColorStop(0.32, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.68, 'rgba(255,255,255,0)');
  g.fillStyle = sheen; g.fillRect(SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0);

  drawHouse(g, FAR_HOUSE.x, FAR_HOUSE.y, 0.92);
  drawHouse(g, HOUSE.x, HOUSE.y, 1);

  // Lines: centre, tee, back, hog lines in red.
  g.strokeStyle = PALETTE.line; g.lineWidth = 2;
  line(g, SHEET.x0 + 8, CENTER_Y, SHEET.x1 - 8, CENTER_Y);
  line(g, TEE_LINE, SHEET.y0 + 10, TEE_LINE, SHEET.y1 - 10);
  line(g, BACK_LINE, SHEET.y0 + 10, BACK_LINE, SHEET.y1 - 10);
  g.strokeStyle = 'rgba(207,59,48,0.85)'; g.lineWidth = 7;
  line(g, HOG_NEAR, SHEET.y0 + 6, HOG_NEAR, SHEET.y1 - 6);
  line(g, HOG_FAR, SHEET.y0 + 6, HOG_FAR, SHEET.y1 - 6);
  g.fillStyle = 'rgba(160,40,32,0.8)';
  g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('HOG LINE', HOG_FAR, SHEET.y0 + 26);
  g.fillText('HOG LINE', HOG_NEAR, SHEET.y0 + 26);

  // The hack: two rubber footholds the thrower pushes from.
  g.fillStyle = '#274b6d';
  roundRect(g, HACK.x - 34, CENTER_Y - 30, 16, 24, 4); g.fill();
  roundRect(g, HACK.x - 34, CENTER_Y + 6, 16, 24, 4); g.fill();

  g.restore();
  iceCache = c;
  return c;
}

function drawHouse(g, cx, cy, alpha) {
  const cols = [PALETTE.ringBlue, '#f4faff', PALETTE.ringRed, '#f4faff'];
  g.save(); g.globalAlpha = alpha;
  for (let i = 0; i < 4; i++) {
    g.beginPath(); g.arc(cx, cy, RINGS[i], 0, 7);
    g.fillStyle = cols[i]; g.fill();
    g.strokeStyle = 'rgba(20,60,100,0.35)'; g.lineWidth = 1.5; g.stroke();
  }
  g.beginPath(); g.arc(cx, cy, 3.5, 0, 7); g.fillStyle = '#10233b'; g.fill();
  g.restore();
}

export function draw(g, st, t) {
  g.drawImage(iceLayer(), 0, 0);
  if (st.phase === 'aim' && st.turn === 0) drawAim(g, st, t);
  for (const s of st.stones) if (!s.removed) drawTrail(g, s);
  const sorted = [...st.stones].filter(s => !s.removed).sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(g, s, st, t);
  if (st.sweeping && st.delivered && !st.delivered.removed) drawBrooms(g, st, t);
  drawParticles(g, st);
  drawHud(g, st, t);
  if (st.cover) drawCover(g, t);
  if (st.banner) drawBanner(g, st.banner, t);
}

function drawAim(g, st, t) {
  const { angle, power, spin } = st.aim;
  const sim = previewPath(HACK.x, HACK.y, angle, power, spin, st.stones);
  g.save();
  // Bending dotted preview — the curl is visible before you throw.
  sim.pts.forEach((p, i) => {
    if (i % 2) return;
    const fade = 1 - i / sim.pts.length;
    g.beginPath(); g.arc(p.x, p.y, 3.4, 0, 7);
    g.fillStyle = `rgba(16,55,95,${0.25 + fade * 0.55})`; g.fill();
  });
  // Predicted resting spot, or the stone you are about to hit.
  const target = sim.hit || sim.end;
  const pulse = 1 + Math.sin(t * 5) * 0.12;
  g.strokeStyle = sim.hit ? '#cf3b30' : '#14663c'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(target.x, target.y, (STONE_R + 5) * pulse, 0, 7); g.stroke();
  if (sim.hit) {
    g.beginPath();
    g.moveTo(target.x - 8, target.y - 8); g.lineTo(target.x + 8, target.y + 8);
    g.moveTo(target.x + 8, target.y - 8); g.lineTo(target.x - 8, target.y + 8);
    g.stroke();
  }
  // Broom target marker where the skip wants the stone.
  g.strokeStyle = 'rgba(207,59,48,0.9)'; g.lineWidth = 3;
  const bx = st.mouse.x, by = st.mouse.y;
  g.beginPath(); g.moveTo(bx - 12, by); g.lineTo(bx + 12, by);
  g.moveTo(bx, by - 12); g.lineTo(bx, by + 12); g.stroke();
  g.restore();
}

function drawTrail(g, s) {
  if (s.trail.length < 2) return;
  g.save();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = STONE_R * 1.15;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  s.trail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
  g.stroke();
  g.restore();
}

function drawStone(g, s, st, t) {
  const team = TEAMS[s.team];
  const R = STONE_R * 1.18; // drawn a touch larger than physics for readability
  g.save();
  // Soft shadow, offset like arena light from the upper left.
  g.beginPath(); g.ellipse(s.x + 5, s.y + 8, R + 2, R * 0.82, 0, 0, 7);
  g.fillStyle = 'rgba(10,35,60,0.30)'; g.fill();
  // Granite body.
  const body = g.createRadialGradient(s.x - 5, s.y - 6, 3, s.x, s.y, R + 2);
  body.addColorStop(0, '#f2f5f7'); body.addColorStop(0.55, '#c3ccd4'); body.addColorStop(1, '#7e8b96');
  g.beginPath(); g.arc(s.x, s.y, R, 0, 7); g.fillStyle = body; g.fill();
  g.strokeStyle = 'rgba(40,55,70,0.55)'; g.lineWidth = 1.4; g.stroke();
  // Coloured band + handle that rotates with the stone's spin.
  g.beginPath(); g.arc(s.x, s.y, R - 3.5, 0, 7);
  g.strokeStyle = team.color; g.lineWidth = 4.5; g.stroke();
  g.translate(s.x, s.y); g.rotate(s.angle);
  g.fillStyle = team.dark;
  roundRect(g, -9, -3.4, 18, 6.8, 3.4); g.fill();
  g.fillStyle = team.light;
  roundRect(g, -9, -3.4, 18, 2.6, 1.3); g.fill();
  g.beginPath(); g.arc(0, 0, 3.2, 0, 7); g.fillStyle = '#e8eef3'; g.fill();
  g.restore();
  // Shot-stone marker: the stone currently counting for the end.
  if (st.shotStone === s) {
    const pulse = 1 + Math.sin(t * 4) * 0.1;
    g.save();
    g.strokeStyle = '#ffb454'; g.lineWidth = 2.6;
    g.setLineDash([6, 5]); g.lineDashOffset = -t * 22;
    g.beginPath(); g.arc(s.x, s.y, (R + 6) * pulse, 0, 7); g.stroke();
    g.restore();
  }
}

function drawBrooms(g, st, t) {
  const s = st.delivered;
  const v = Math.hypot(s.vx, s.vy) || 1;
  const ux = s.vx / v, uy = s.vy / v, px = -uy, py = ux;
  // Polished shine where the brooms are working the ice.
  g.save();
  const shine = g.createRadialGradient(s.x + ux * 34, s.y + uy * 34, 4, s.x + ux * 34, s.y + uy * 34, 58);
  shine.addColorStop(0, 'rgba(255,255,255,0.75)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = shine;
  g.beginPath(); g.ellipse(s.x + ux * 36, s.y + uy * 36, 62, 40, Math.atan2(uy, ux), 0, 7); g.fill();
  // Two sweepers, heads scrubbing side to side ahead of the stone.
  for (const side of [-1, 1]) {
    const scrub = Math.sin(t * 26 + side * 2.1) * 13;
    const hx = s.x + ux * 40 + px * (side * 17 + scrub);
    const hy = s.y + uy * 40 + py * (side * 17 + scrub);
    const handX = hx - ux * 74 + px * side * 30;
    const handY = hy - uy * 74 + py * side * 30;
    g.strokeStyle = '#8a5a33'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(handX, handY); g.lineTo(hx, hy); g.stroke();
    g.save(); g.translate(hx, hy); g.rotate(Math.atan2(uy, ux) + Math.PI / 2);
    g.fillStyle = side < 0 ? '#d93a2b' : '#f2b705';
    roundRect(g, -17, -6, 34, 12, 5); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -14; i <= 14; i += 4) g.fillRect(i, 4, 2, 6);
    g.restore();
  }
  g.restore();
}

function drawParticles(g, st) {
  g.save();
  for (const p of st.particles) {
    g.globalAlpha = Math.max(0, p.life);
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
  }
  g.restore();
}

// ---------- HUD ----------
function drawHud(g, st, t) {
  // Title block.
  g.save();
  g.textAlign = 'left';
  g.fillStyle = PALETTE.text;
  g.font = '800 34px Georgia, "Times New Roman", serif';
  g.fillText('Button & Broom', 36, 52);
  g.font = '600 14px system-ui, sans-serif'; g.fillStyle = PALETTE.muted;
  g.fillText('A CURLING DUEL · 4 ENDS · 4 STONES A SIDE', 38, 76);
  // Stones remaining as pips.
  for (let team = 0; team < 2; team++) {
    const left = STONES_PER_END - st.thrown[team];
    for (let i = 0; i < STONES_PER_END; i++) {
      const x = 44 + i * 26, y = 102 + team * 24;
      g.beginPath(); g.arc(x, y, 8, 0, 7);
      g.fillStyle = i < left ? TEAMS[team].color : 'rgba(255,255,255,0.14)';
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1; g.stroke();
    }
    g.fillStyle = PALETTE.muted; g.font = '700 12px system-ui, sans-serif';
    g.fillText(team === 0 ? 'YOUR STONES' : 'RIVAL STONES', 158, 106 + team * 24);
    if (st.hammer === team) {
      g.fillStyle = PALETTE.accent;
      g.fillText('· HAMMER (last stone)', 262, 106 + team * 24);
    }
  }

  drawScoreboard(g, st);
  drawTurnPill(g, st, t);
  drawWeightMeter(g, st);
  drawButtons(g, st);
  g.restore();
}

function drawScoreboard(g, st) {
  const x = 836, y = 22, cw = 52, rh = 34;
  const w = 92 + cw * (ENDS + 1);
  panel(g, x, y, w, rh * 3 + 8);
  g.textAlign = 'center';
  g.font = '700 13px system-ui, sans-serif'; g.fillStyle = PALETTE.muted;
  g.fillText('END', x + 46, y + 23);
  for (let e = 0; e < ENDS; e++) {
    g.fillStyle = e === st.end - 1 && st.phase !== 'matchOver' ? PALETTE.accent : PALETTE.muted;
    g.fillText(String(e + 1), x + 92 + cw * e + cw / 2, y + 23);
  }
  g.fillStyle = PALETTE.text;
  g.fillText('TOTAL', x + 92 + cw * ENDS + cw / 2, y + 23);
  for (let team = 0; team < 2; team++) {
    const ry = y + rh * (team + 1) + 4;
    g.beginPath(); g.arc(x + 22, ry + 13, 8, 0, 7);
    g.fillStyle = TEAMS[team].color; g.fill();
    g.textAlign = 'left'; g.fillStyle = PALETTE.text;
    g.font = '800 15px system-ui, sans-serif';
    g.fillText(TEAMS[team].short, x + 36, ry + 18);
    g.textAlign = 'center'; g.font = '700 17px system-ui, sans-serif';
    let total = 0;
    for (let e = 0; e < ENDS; e++) {
      const v = st.scores[team][e];
      if (v != null) total += v;
      g.fillStyle = v ? PALETTE.text : 'rgba(157,184,210,0.45)';
      g.fillText(v == null ? '·' : String(v), x + 92 + cw * e + cw / 2, ry + 19);
    }
    g.fillStyle = PALETTE.accent; g.font = '800 20px system-ui, sans-serif';
    g.fillText(String(total), x + 92 + cw * ENDS + cw / 2, ry + 20);
  }
}

function drawTurnPill(g, st, t) {
  const text = st.message || '';
  if (!text) return;
  g.font = '700 17px system-ui, sans-serif';
  const w = g.measureText(text).width + 44;
  const x = W / 2 - w / 2, y = 96;
  panel(g, x, y, w, 38);
  g.fillStyle = st.phase === 'sliding' && st.turn === 0 && !st.sweeping
    ? (Math.sin(t * 6) > 0 ? PALETTE.accent : PALETTE.text) : PALETTE.text;
  g.textAlign = 'center';
  g.fillText(text, W / 2, y + 25);
}

function weightLabel(power) {
  if (power < POWER_DRAW - 28) return 'Guard weight';
  if (power < POWER_DRAW + 18) return 'Draw weight';
  if (power < 455) return 'Normal weight';
  return 'Take-out weight';
}

function drawWeightMeter(g, st) {
  const x = 330, y = 626, w = 620, h = 20;
  g.textAlign = 'left'; g.font = '700 13px system-ui, sans-serif';
  g.fillStyle = PALETTE.muted;
  g.fillText('WEIGHT', x, y - 10);
  const power = st.phase === 'aim' ? st.aim.power : (st.lastPower || POWER_DRAW);
  g.fillStyle = PALETTE.accent; g.font = '800 15px system-ui, sans-serif';
  g.fillText(weightLabel(power), x + 74, y - 10);
  // Zones: guard / draw / normal / take-out.
  const zones = [
    [POWER_MIN, POWER_DRAW - 28, '#3d7ab8', 'GUARD'],
    [POWER_DRAW - 28, POWER_DRAW + 18, '#2e9e63', 'DRAW'],
    [POWER_DRAW + 18, 455, '#e0a83c', 'NORMAL'],
    [455, POWER_MAX, '#cf3b30', 'TAKE-OUT'],
  ];
  for (const [lo, hi, col, label] of zones) {
    const zx = x + (lo - POWER_MIN) / (POWER_MAX - POWER_MIN) * w;
    const zw = (hi - lo) / (POWER_MAX - POWER_MIN) * w;
    g.fillStyle = col;
    roundRect(g, zx + 1, y, zw - 2, h, 5); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center';
    if (zw > 52) g.fillText(label, zx + zw / 2, y + 14);
  }
  // Needle.
  const nx = x + (Math.max(POWER_MIN, Math.min(POWER_MAX, power)) - POWER_MIN) / (POWER_MAX - POWER_MIN) * w;
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(nx - 7, y - 4); g.lineTo(nx + 7, y - 4); g.lineTo(nx, y + 6); g.closePath(); g.fill();
  g.fillRect(nx - 1.5, y, 3, h);
  g.textAlign = 'left'; g.font = '600 13px system-ui, sans-serif'; g.fillStyle = PALETTE.muted;
  g.fillText('Mouse aims · wheel = weight · A/D or button = curl · click / Space throws · hold to sweep', 330, 682);
}

function drawButtons(g, st) {
  for (const b of BUTTONS) {
    const label = b.id === 'curl' ? `Curl: ${st.aim.spin > 0 ? 'In-turn' : 'Out-turn'}`
      : b.id === 'sound' ? (st.soundOn ? '♪ On' : '♪ Off') : b.label;
    panel(g, b.x, b.y, b.w, b.h);
    g.fillStyle = PALETTE.text; g.font = '700 14px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(label, b.x + b.w / 2, b.y + 26);
  }
}

function drawCover(g, t) {
  g.save();
  const x = 92, y = 214, w = 408, h = 262;
  g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 34; g.shadowOffsetY = 10;
  roundRect(g, x, y, w, h, 22);
  g.fillStyle = 'rgba(10, 26, 46, 0.88)'; g.fill();
  g.strokeStyle = 'rgba(255,180,84,0.55)'; g.lineWidth = 1.6; g.stroke();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.textAlign = 'left';
  g.fillStyle = PALETTE.accent; g.font = '700 14px system-ui, sans-serif';
  g.fillText('THE ROARING GAME, IN YOUR BROWSER', x + 32, y + 44);
  g.fillStyle = PALETTE.text; g.font = '800 52px Georgia, serif';
  g.fillText('Button & Broom', x + 30, y + 100);
  g.font = '500 16px system-ui, sans-serif'; g.fillStyle = PALETTE.muted;
  g.fillText('Draw to the button. Guard your shot stone.', x + 32, y + 134);
  g.fillText('Sweep it home — or smash the rival out.', x + 32, y + 158);
  // Feature chips: what the duel actually contains.
  const chips = ['4 ENDS', 'SWEEPING', 'TAKE-OUTS', 'RIVAL AI'];
  let cx = x + 32;
  g.font = '800 12px system-ui, sans-serif';
  for (const chip of chips) {
    const cw = g.measureText(chip).width + 22;
    roundRect(g, cx, y + 178, cw, 26, 13);
    g.fillStyle = 'rgba(127,178,217,0.18)'; g.fill();
    g.strokeStyle = 'rgba(127,178,217,0.6)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#cfe8f8'; g.textAlign = 'center';
    g.fillText(chip, cx + cw / 2, y + 195);
    g.textAlign = 'left';
    cx += cw + 8;
  }
  const a = 0.75 + Math.sin(t * 3.2) * 0.25;
  g.globalAlpha = a;
  g.fillStyle = PALETTE.accent; g.font = '800 16px system-ui, sans-serif';
  g.fillText('▶  CLICK TO THROW THE FIRST STONE', x + 32, y + 238);
  g.globalAlpha = 1;
  g.restore();
}

function drawBanner(g, banner, t) {
  g.save();
  g.fillStyle = 'rgba(6,18,32,0.55)'; g.fillRect(0, 0, W, H);
  const w = 560, h = banner.lines.length * 30 + 150;
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 40;
  panel(g, x, y, w, h, 24);
  g.shadowBlur = 0;
  g.textAlign = 'center';
  g.fillStyle = PALETTE.accent; g.font = '700 15px system-ui, sans-serif';
  g.fillText(banner.kicker, W / 2, y + 46);
  g.fillStyle = PALETTE.text; g.font = '800 42px Georgia, serif';
  g.fillText(banner.title, W / 2, y + 96);
  g.font = '500 18px system-ui, sans-serif'; g.fillStyle = PALETTE.muted;
  banner.lines.forEach((ln, i) => g.fillText(ln, W / 2, y + 134 + i * 30));
  if (banner.cta) {
    g.globalAlpha = 0.75 + Math.sin(t * 3.2) * 0.25;
    g.fillStyle = PALETTE.accent; g.font = '800 16px system-ui, sans-serif';
    g.fillText(banner.cta, W / 2, y + h - 26);
  }
  g.restore();
}

// ---------- small helpers ----------
function panel(g, x, y, w, h, r = 12) {
  roundRect(g, x, y, w, h, r);
  g.fillStyle = PALETTE.panel; g.fill();
  g.strokeStyle = PALETTE.panelEdge; g.lineWidth = 1.2; g.stroke();
}
function roundRect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function line(g, x0, y0, x1, y1) {
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}
