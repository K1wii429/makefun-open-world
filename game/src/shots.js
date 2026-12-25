// Deterministic URL screenshot compositions: cover, cart, night and full parchment map.

import { ZOOM, TIME_PRESETS } from './config.js';
import { refreshRoute } from './quests.js';

const VALID_SHOTS = new Set(['cover', 'map', 'cart', 'night']);

export function parseShotRequest(search = '') {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  const seedRaw = Number(params.get('seed') ?? 1);
  const seed = Number.isFinite(seedRaw) ? Math.max(1, Math.floor(seedRaw)) : 1;
  if (!shot || !VALID_SHOTS.has(shot)) return { shot: null, seed };
  return { shot, seed };
}

function clearCartState(cart) {
  cart.driving = false;
  cart.occupied = false;
  cart.speed = 0;
  cart.vx = 0;
  cart.vy = 0;
  cart.throttle = 0;
  cart.steering = 0;
  cart.slip = 0;
  cart.sailOpen = 0.34;
  cart.roadBonus = 0;
}

function discoverKnownPlaces(state, options = {}) {
  state.discoveredRegions = new Set(options.regions ?? ['emberfall', 'sunken', 'windmill']);
  state.shards = new Set(options.shards ?? ['lakeshimmer', 'dawnshard', 'milltide']);
  state.viewpoints = new Set(options.viewpoints ?? ['starwatch', 'bellwake']);
  state.discoveries = new Set(options.discoveries ?? ['emberfall-market', 'starwatch-overlook', 'bellwake-lighthouse', 'gildermill']);
  state.stats.shards = state.shards.size;
  state.stats.viewpoints = state.viewpoints.size;
  state.stats.regions = state.discoveredRegions.size;
  state.side.honey.stage = options.honey ?? 'available';
  state.side.sheep.active = Boolean(options.sheepActive);
  state.side.sheep.found = new Set(options.sheepFound ?? []);
  state.side.sheep.done = Boolean(options.sheepDone);
  state.side.bells.active = Boolean(options.bellsActive);
  state.side.bells.index = options.bellsIndex ?? 0;
  state.side.bells.done = Boolean(options.bellsDone);
}

function setBanner(state, title, text, icon, tone = 'gold', duration = 10) {
  state.banner = { title, text, icon, tone, duration, timer: duration, age: 0 };
}

export function applyCoverShot(game) {
  const { state, player, camera } = game;
  state.shot = 'cover';
  state.mode = 'playing';
  state.dayT = TIME_PRESETS.cover;
  state.mainStep = 0;
  state.questStage = 'light';
  state.litBeacons = new Set();
  state.stats.beacons = 0;
  state.customPin = null;
  state.routeProfileIndex = 0;
  state.shotDistanceOverride = 214;
  state.banner = null;
  state.festival.active = false;
  state.festival.panel = false;
  discoverKnownPlaces(state, {
    regions: ['emberfall', 'sunken', 'windmill'],
    shards: ['lakeshimmer', 'dawnshard', 'milltide'],
    viewpoints: ['starwatch', 'bellwake'],
  });
  for (const cart of game.vehicles.carts) clearCartState(cart);
  // Sunny stretch of Terrace Road above Emberfall: keeper ahead-right of the Harbor sign, town and
  // market below-left, lake + lighthouse to the right, mill and Frost Chapel on the upper-right snow line.
  player.applyPose(1592, 1460, 0.06, {
    walkPhase: 1.35, moveAmount: 0.72, sprinting: false, stamina: 84, hidden: false,
  });
  player.spriteScale = 1.95;
  player.stamina = 84;
  camera.snap(1500, 1312, ZOOM.cover);
  refreshRoute(game, true);
  if (state.route) {
    state.route.remainingWorld = 214 / 0.21;
    state.route.meters = 214;
  }
}

export function applyCartShot(game) {
  const { state, player, camera } = game;
  state.shot = 'cart';
  state.mode = 'playing';
  state.dayT = TIME_PRESETS.cart;
  state.mainStep = 0;
  state.questStage = 'light';
  state.litBeacons = new Set();
  state.stats.beacons = 0;
  state.customPin = null;
  state.routeProfileIndex = 0;
  state.shotDistanceOverride = null;
  state.banner = null;
  state.festival.active = false;
  state.festival.panel = false;
  discoverKnownPlaces(state, {
    regions: ['emberfall', 'sunken', 'windmill'],
    shards: ['lakeshimmer', 'dawnshard', 'milltide', 'harbor-spark'],
    viewpoints: ['starwatch', 'bellwake', 'gildermill'],
    discoveries: ['emberfall-market', 'sunken-harbor', 'bellwake-lighthouse', 'gildermill', 'sunken-bell-lake'],
  });
  for (const cart of game.vehicles.carts) clearCartState(cart);
  const cart = game.vehicles.carts[0];
  // Open Harbor Bend overlook heading for the harbor: cart large at centre frame, lake + boats to the
  // left, harbor and the full lighthouse rising directly behind, with the tree line cleared by worldgen.
  cart.x = 2246;
  cart.y = 1904;
  cart.heading = -0.578;
  cart.driving = true;
  cart.occupied = true;
  cart.speed = 368;
  cart.scale = 1.24;
  cart.sortBoost = 300;
  cart.throttle = 1;
  cart.steering = 0.01;
  cart.slip = 0.03;
  cart.vx = Math.cos(cart.heading) * cart.speed;
  cart.vy = Math.sin(cart.heading) * cart.speed;
  cart.sailOpen = 1.0;
  cart.roadBonus = 1;
  cart.topSpeed = 465;
  cart.wheelAngle = 4.2;
  cart.sailPhase = 1.7;
  cart.bouncePhase = 0.6;
  player.applyPose(cart.x, cart.y, cart.heading, { hidden: true, moveAmount: 0 });
  player.drivingCart = cart;
  camera.snap(2280, 1686, ZOOM.cart);
  refreshRoute(game, true);
  game.entities.prewarmCartDust(cart);
}

export function applyNightShot(game) {
  const { state, player, camera } = game;
  state.shot = 'night';
  state.mode = 'playing';
  state.dayT = TIME_PRESETS.night;
  state.mainStep = 3;
  state.questStage = 'talk';
  state.litBeacons = new Set(['harbor', 'gildermill', 'marsh']);
  state.stats.beacons = 3;
  state.customPin = null;
  state.routeProfileIndex = 0;
  state.shotDistanceOverride = null;
  state.festival.active = false;
  state.festival.panel = false;
  discoverKnownPlaces(state, {
    regions: ['emberfall', 'sunken', 'windmill', 'marsh'],
    shards: ['lakeshimmer', 'dawnshard', 'milltide', 'fenlight', 'reedflutter'],
    viewpoints: ['starwatch', 'bellwake', 'gildermill', 'marsh'],
    discoveries: ['emberfall-market', 'starwatch-overlook', 'bellwake-lighthouse', 'gildermill', 'lantern-marsh', 'sunken-harbor'],
    honey: 'done',
    sheepActive: true,
    sheepFound: ['lamb-clover'],
  });
  for (const cart of game.vehicles.carts) clearCartState(cart);
  // Boardwalk stance front-right of the Marsh Beacon: shrine left-centre, keeper right-centre, lantern
  // held toward the arch and clear of the signboard behind.
  player.applyPose(1622, 2885, Math.PI, {
    walkPhase: 1.7, moveAmount: 0.42, sprinting: false, stamina: 75, hidden: false,
  });
  player.spriteScale = 1.36;
  player.stamina = 75;
  camera.snap(1545, 2812, ZOOM.night);
  setBanner(state, 'Beacon lit 3/5', 'The marsh lanterns wake in gold.', 'lantern', 'gold', 12);
  state.banner.timer = 11.4;
  state.banner.age = 0.6;
  refreshRoute(game, true);
}

export function applyMapShot(game) {
  const { state, player, camera } = game;
  state.shot = 'map';
  state.mode = 'map';
  state.dayT = TIME_PRESETS.map;
  state.mainStep = 3;
  state.questStage = 'light';
  state.litBeacons = new Set(['harbor', 'gildermill', 'marsh']);
  state.stats.beacons = 3;
  state.customPin = null;
  state.routeProfileIndex = 0;
  state.shotDistanceOverride = null;
  state.banner = null;
  state.festival.active = false;
  state.festival.panel = false;
  state.stats.distance = 12840;
  discoverKnownPlaces(state, {
    regions: ['emberfall', 'sunken', 'windmill', 'mistpine', 'frostcap', 'marsh'],
    shards: ['lakeshimmer', 'dawnshard', 'milltide', 'mossshade', 'fenlight'],
    viewpoints: ['starwatch', 'bellwake', 'gildermill', 'marsh'],
    discoveries: ['emberfall-market', 'starwatch-overlook', 'sunken-harbor', 'bellwake-lighthouse', 'gildermill', 'goldenwind', 'lantern-marsh', 'mistpine-heart'],
    honey: 'done',
    sheepActive: true,
    sheepFound: ['lamb-clover', 'lamb-biscuit'],
    bellsActive: true,
    bellsIndex: 1,
  });
  for (const cart of game.vehicles.carts) clearCartState(cart);
  player.applyPose(1280, 1625, 0.05, { hidden: false, moveAmount: 0 });
  camera.snap(2500, 1780, ZOOM.min);
  refreshRoute(game, true);
}

export function applyShot(game, name) {
  if (name === 'cover') applyCoverShot(game);
  else if (name === 'cart') applyCartShot(game);
  else if (name === 'night') applyNightShot(game);
  else if (name === 'map') applyMapShot(game);
  else return false;
  game.camera.fixed = true;
  game.state.routeTimer = 1.2;
  return true;
}

export function animateShotScene(dt, game) {
  const state = game.state;
  if (!state.shot) return;
  const cart = game.vehicles?.getDriving?.();
  if (cart) {
    cart.wheelAngle += cart.speed * dt * 0.085;
    cart.sailPhase += dt * 9.8;
    cart.bouncePhase += dt * 5.6;
    cart.sailOpen = 0.99 + 0.03 * Math.sin(cart.sailPhase * 0.45);
    game.player.walkPhase += dt * 3.1;
  } else if (state.shot === 'cover' || state.shot === 'night') {
    game.player.walkPhase += dt * (state.shot === 'cover' ? 2.2 : 1.1);
    game.player.moveAmount = state.shot === 'cover' ? 0.72 : 0.42;
    game.player.facing = Math.cos(game.player.facingAngle) >= 0 ? 'right' : 'left';
  }
  if (state.banner) {
    state.banner.age = (state.banner.age ?? 0) + dt;
    state.banner.timer = Math.max(0.5, state.banner.duration - state.banner.age);
  }
}
