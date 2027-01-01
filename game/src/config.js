// Button & Broom — shared constants: sheet geometry, physics tuning, palette.
// The sheet is drawn horizontally (hack on the left, house on the right) and
// gently exaggerated: length is compressed so stones and rings stay readable.

export const W = 1280;
export const H = 720;

// Sheet bounds in canvas pixels.
export const SHEET = { x0: 70, x1: 1210, y0: 168, y1: 552 };
export const CENTER_Y = (SHEET.y0 + SHEET.y1) / 2; // 360
export const HACK = { x: 168, y: CENTER_Y };
export const HOUSE = { x: 1032, y: CENTER_Y };
export const FAR_HOUSE = { x: 168, y: CENTER_Y }; // behind the hack, for looks
export const RINGS = [82, 55, 28, 10]; // 12ft, 8ft, 4ft, button (exaggerated)
export const HOG_NEAR = 356;
export const HOG_FAR = 848;
export const BACK_LINE = HOUSE.x + RINGS[0] + 14;
export const TEE_LINE = HOUSE.x;

export const STONE_R = 13;

// Physics tuning (pixels, seconds).
export const FRICTION = 58; // sliding deceleration, px/s^2
export const SWEEP_FRICTION = 0.86; // sweeping multiplies friction by this
export const SWEEP_CURL = 0.3; // ...and mostly straightens the curl
export const CURL_ACCEL = 11; // peak lateral curl acceleration, px/s^2 (~45px total break)
export const RESTITUTION = 0.94; // stone-on-stone bounciness
export const STOP_SPEED = 4; // below this a stone is at rest

// Throw weights. Draw weight from the hack should just reach the house.
export const POWER_MIN = 210;
export const POWER_MAX = 560;
export const POWER_DRAW = Math.sqrt(2 * FRICTION * (HOUSE.x - HACK.x)) * 1.02; // ~330, curl eats a little
export const POWER_TAKEOUT = 500;

export const ENDS = 4;
export const STONES_PER_END = 4; // per side

export const TEAMS = [
  { id: 0, name: 'You', short: 'YOU', color: '#d93a2b', dark: '#8f1f14', light: '#ff7a5c' },
  { id: 1, name: 'Rival', short: 'RIV', color: '#f2b705', dark: '#9a7300', light: '#ffd94d' },
];

export const PALETTE = {
  ink: '#10233b',
  panel: 'rgba(13, 32, 54, 0.92)',
  panelEdge: 'rgba(140, 190, 235, 0.35)',
  text: '#eef6ff',
  muted: '#9db8d2',
  accent: '#ffb454',
  iceHi: '#eaf6ff',
  iceLo: '#bcdcf2',
  ringBlue: '#2e6fb7',
  ringRed: '#cf3b30',
  line: 'rgba(30, 80, 130, 0.55)',
};
