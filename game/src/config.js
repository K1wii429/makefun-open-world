// Tunable constants: palette, typography, movement feel, time-of-day presets and shot framing.

export const TITLE = 'LANTERN VALE';
export const SUBTITLE = 'THE SUNKEN BELL ROAD';
export const VERSION_LABEL = 'A hand-painted open world';

export const FONT_SERIF = "Georgia, 'Palatino Linotype', 'DejaVu Serif', serif";
export const FONT_SANS = "'Trebuchet MS', 'Segoe UI', 'DejaVu Sans', sans-serif";
export const FONT_DISPLAY = "'Palatino Linotype', Georgia, 'DejaVu Serif', serif";

export const COLORS = {
  ink: '#182a27',
  inkDeep: '#0e1d1c',
  inkSoft: '#273b36',
  panel: 'rgba(18, 34, 32, 0.90)',
  panelLight: 'rgba(31, 52, 46, 0.84)',
  panelEdge: 'rgba(255, 229, 172, 0.34)',
  cream: '#fff1d0',
  creamSoft: '#e9d6ad',
  parchment: '#f1dfb6',
  parchmentDeep: '#d8bd88',
  parchmentEdge: '#8a643d',
  gold: '#ffd16b',
  goldDeep: '#d58b35',
  ember: '#f07d49',
  coral: '#e85f57',
  rose: '#dd7a8d',
  teal: '#69c2b5',
  tealDeep: '#2e817e',
  sky: '#9ed9de',
  lake: '#3d9597',
  moss: '#6ea75a',
  leaf: '#3f7c55',
  snow: '#d7e7e8',
  shadow: 'rgba(12, 25, 30, 0.30)',
  water: '#398d92',
  waterDeep: '#1f5d6d',
  waterLight: '#a7e5df',
  wheat: '#eccb64',
  dirt: '#a77a4d',
  stone: '#9b9583',
  sand: '#d0a168',
  mud: '#514333',
  danger: '#ff8d6b',
  route: '#ffd36d',
  pin: '#7be3d2',
};

export const ZOOM = {
  min: 0.70,
  max: 1.60,
  default: 0.92,
  title: 0.72,
  cover: 0.70,
  cart: 0.84,
  night: 0.88,
};

export const MOVE = {
  playerRadius: 14,
  walkSpeed: 168,
  sprintSpeed: 266,
  acceleration: 1100,
  friction: 8.5,
  turnResponse: 13,
  staminaMax: 100,
  staminaDrain: 22,
  staminaRegen: 17,
  staminaSprintMin: 8,
  coldDrain: 31,
  coldRegen: 10,
  lanternReach: 150,
  cartRadius: 26,
  cartAccel: 360,
  cartReverseAccel: 220,
  cartMaxSpeed: 275,
  cartRoadMaxSpeed: 465,
  cartMaxReverse: 115,
  cartDrag: 1.22,
  cartRoadDrag: 0.64,
  cartSteer: 2.25,
  cartDrift: 3.0,
};

export const INTERACT = {
  npc: 88,
  beacon: 104,
  cart: 96,
  shard: 35,
  viewpoint: 96,
  landmark: 190,
  lostSheep: 74,
  bell: 84,
  hint: 120,
};

export const HUD = {
  margin: 22,
  questWidth: 356,
  minimapWidth: 236,
  minimapHeight: 188,
  compassWidth: 520,
  compassHeight: 40,
};

export const TIME_PRESETS = {
  title: 0.748,
  cover: 0.766,
  cart: 0.752,
  night: 0.942,
  map: 0.705,
  morning: 0.34,
  noon: 0.50,
};

// Every phase is authored so the world remains readable at a glance.
export const DAY_PHASES = [
  { t: 0.00, name: 'Deep Night', sky: '#12243d', tint: 'rgba(18, 35, 68, 0.62)', warm: 0.00, lamps: 1.00, stars: 1.00, shadow: [16, 10, 0.26], label: 'Deep night' },
  { t: 0.21, name: 'First Light', sky: '#5d6f99', tint: 'rgba(89, 85, 132, 0.34)', warm: 0.15, lamps: 0.78, stars: 0.44, shadow: [28, 14, 0.22], label: 'First light' },
  { t: 0.28, name: 'Morning', sky: '#f4c98c', tint: 'rgba(255, 196, 124, 0.10)', warm: 0.18, lamps: 0.10, stars: 0.00, shadow: [-30, 15, 0.23], label: 'Morning' },
  { t: 0.42, name: 'High Sun', sky: '#bfe3db', tint: 'rgba(255, 247, 213, 0.04)', warm: 0.10, lamps: 0.00, stars: 0.00, shadow: [-12, 9, 0.20], label: 'High sun' },
  { t: 0.62, name: 'Amber Afternoon', sky: '#f0c17c', tint: 'rgba(255, 174, 92, 0.11)', warm: 0.25, lamps: 0.08, stars: 0.00, shadow: [26, 12, 0.24], label: 'Amber afternoon' },
  { t: 0.74, name: 'Golden Hour', sky: '#f29b63', tint: 'rgba(255, 145, 78, 0.16)', warm: 0.42, lamps: 0.32, stars: 0.00, shadow: [40, 16, 0.27], label: 'Golden hour' },
  { t: 0.82, name: 'Dusk', sky: '#8f648d', tint: 'rgba(83, 57, 124, 0.34)', warm: 0.20, lamps: 0.86, stars: 0.40, shadow: [28, 13, 0.26], label: 'Dusk' },
  { t: 0.90, name: 'Lantern Night', sky: '#233a5b', tint: 'rgba(19, 37, 70, 0.58)', warm: 0.00, lamps: 1.00, stars: 0.92, shadow: [14, 9, 0.25], label: 'Lantern night' },
  { t: 1.00, name: 'Deep Night', sky: '#12243d', tint: 'rgba(18, 35, 68, 0.62)', warm: 0.00, lamps: 1.00, stars: 1.00, shadow: [16, 10, 0.26], label: 'Deep night' },
];

export const SPRITE_SCALE = {
  player: 1.46,
  npc: 1.20,
  sheep: 1.0,
  duck: 1.0,
  cart: 1.0,
  tree: 1.0,
  building: 1.0,
};

export const ROUTE_PROFILES = [
  {
    id: 'fastest',
    name: 'Fastest',
    color: '#ffd36d',
    blurb: 'roads first; quickest way across the vale',
    weights: { road: 0.88, forest: 1.04, pass: 1.22, marsh: 1.12, bridge: 0.88 },
  },
  {
    id: 'safest',
    name: 'Safest',
    color: '#7be3d2',
    blurb: 'avoids cold passes, mud and tangled woods',
    weights: { road: 0.92, forest: 1.52, pass: 2.05, marsh: 1.62, bridge: 0.92 },
  },
  {
    id: 'scenic',
    name: 'Scenic',
    color: '#f3a0b4',
    blurb: 'curves past viewpoints and hidden shards',
    weights: { road: 1.02, forest: 0.95, pass: 0.92, marsh: 1.08, bridge: 1.0 },
  },
];

export const PARTICLE_COLORS = ['#ffd784', '#ffb26b', '#fff0c4', '#f6b6a0', '#d7f0b4'];

export function formatDistance(meters) {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.max(0, Math.round(meters))} m`;
}
