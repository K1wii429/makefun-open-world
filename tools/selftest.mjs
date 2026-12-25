// Node self-test for pure world data, deterministic generation, route planning and quest/side-task state machines.
// Run with: node tools/selftest.mjs

import {
  WORLD, REGIONS, LAKE, RIVER, BEACONS, LANDMARKS, VIEWPOINTS, SHARDS, MAIN_QUESTS, SIDE_TASKS,
  NPCS, CART_SPAWNS, NAV_NODES, NAV_EDGES, getRegion, getLandmark, getBeacon, getNpc,
} from '../game/src/world-data.js';
import { ROUTE_PROFILES } from '../game/src/config.js';
import { makeRng, clamp, fbm2D, pointAlongPolyline, polylineLength } from '../game/src/rng.js';
import { createWorld } from '../game/src/worldgen.js';
import {
  createGameState, computeRoute, shortestNodePath, remainingRouteDistance, beginBeaconStage,
  lightCurrentBeacon, acceptHoney, deliverHoney, startSheepTask, collectLamb, startBellTask,
  ringHarborBell, completionPercent, getQuestTarget, getQuestTracker,
} from '../game/src/quests.js';

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function inBounds(point, pad = 0) {
  return point && Number.isFinite(point.x) && Number.isFinite(point.y)
    && point.x >= pad && point.y >= pad && point.x <= WORLD.width - pad && point.y <= WORLD.height - pad;
}

// 1. Authored world data -------------------------------------------------------
check('world dimensions are 5200 × 3800', WORLD.width === 5200 && WORLD.height === 3800);
check('seven named regions exist', REGIONS.length === 7 && new Set(REGIONS.map((r) => r.id)).size === 7);
check('regions have distinct map colours', new Set(REGIONS.map((r) => r.mapColor)).size === REGIONS.length);
check('regions and labels stay in map bounds', REGIONS.every((r) => inBounds(r.center) && inBounds(r.labelAt ?? r.center)));
check('lake and river stay in map bounds', inBounds(LAKE) && RIVER.points.every((p) => inBounds(p)));

const landmarkIds = new Set(LANDMARKS.map((l) => l.id));
const beaconIds = new Set(BEACONS.map((b) => b.id));
const npcIds = new Set(NPCS.map((n) => n.id));
const regionIds = new Set(REGIONS.map((r) => r.id));

check('all landmarks are inside map bounds', LANDMARKS.length === 14 && LANDMARKS.every((l) => inBounds(l)));
check('five beacons are inside map bounds', BEACONS.length === 5 && BEACONS.every((b) => inBounds(b)));
check('beacon landmarks exist and sit close to their beacons',
  BEACONS.every((b) => {
    const lm = getLandmark(b.landmarkId);
    return landmarkIds.has(b.landmarkId) && Math.hypot(lm.x - b.x, lm.y - b.y) < 220;
  }));

// 2. Quest chain integrity ----------------------------------------------------
check('main chain has exactly five quests', MAIN_QUESTS.length === 5 && new Set(MAIN_QUESTS.map((q) => q.id)).size === 5);
check('every main quest names an existing NPC, beacon, landmark and region',
  MAIN_QUESTS.every((q) => npcIds.has(q.npcId) && beaconIds.has(q.beaconId) && landmarkIds.has(q.landmarkId) && regionIds.has(q.region)));
check('each main quest is paired with its matching beacon and warden',
  MAIN_QUESTS.every((q) => {
    const b = getBeacon(q.beaconId);
    return b.npcId === q.npcId && b.landmarkId === q.landmarkId && b.region === q.region;
  }));
check('quest rewards are authored for every step', MAIN_QUESTS.every((q) => q.reward && q.arrival && q.icon));
check('town-start route connects to all five beacons',
  BEACONS.every((beacon) => {
    const route = computeRoute(createWorld(1), WORLD.startPlayer.x, WORLD.startPlayer.y, beacon, 'fastest', 'quest');
    const last = route?.points?.[route.points.length - 1];
    return route && route.nodeIds.length > 0 && Math.hypot(last.x - beacon.x, last.y - beacon.y) < 1;
  }));
check('all three route profiles plan every beacon',
  ROUTE_PROFILES.length === 3 && ROUTE_PROFILES.every((profile) => {
    const w = createWorld(1);
    return BEACONS.every((b) => {
      const r = computeRoute(w, WORLD.startPlayer.x, WORLD.startPlayer.y, b, profile.id, 'quest');
      return r && r.points.length >= 2 && r.meters > 0 && Number.isFinite(r.meters);
    });
  }));
{
  const graph = new Map(Object.keys(NAV_NODES).map((id) => [id, []]));
  for (const edge of NAV_EDGES) { graph.get(edge.from).push(edge.to); graph.get(edge.to).push(edge.from); }
  const start = Object.keys(NAV_NODES)[0];
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const current = queue.shift();
    for (const next of graph.get(current)) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  }
  check('navigation graph is fully connected', seen.size === Object.keys(NAV_NODES).length, `${seen.size}/${Object.keys(NAV_NODES).length} nodes`);
}

// 3. Collectibles, viewpoints and side tasks ---------------------------------
check('exactly twelve star shards exist', SHARDS.length === 12 && new Set(SHARDS.map((s) => s.id)).size === 12);
check('all star shards are inside the map', SHARDS.every((s) => inBounds(s)));
check('exactly eight named viewpoints exist', VIEWPOINTS.length === 8 && new Set(VIEWPOINTS.map((v) => v.id)).size === 8);
check('all viewpoints are inside the map', VIEWPOINTS.every((v) => inBounds(v)));
check('fourteen landmarks and fifteen villagers are authored', LANDMARKS.length === 14 && NPCS.length === 15);
check('every NPC home and waypoint is in bounds and references a region',
  NPCS.every((n) => regionIds.has(n.region) && inBounds(n.home) && n.waypoints.every((p) => inBounds(p))));
check('three sail-cart waystations are inside the map', CART_SPAWNS.length === 3 && CART_SPAWNS.every((c) => inBounds(c)));

const honey = SIDE_TASKS.honey;
const sheep = SIDE_TASKS.sheep;
const bells = SIDE_TASKS.bells;
check('honey side task references Orla and Mira',
  npcIds.has(honey.pickupNpc) && npcIds.has(honey.deliverNpc));
check('sheep side task has three lamb targets with the shepherd as giver',
  npcIds.has(sheep.giverNpc) && sheep.targets.length === 3 && sheep.total === 3 && sheep.targets.every((t) => inBounds(t)));
check('harbor bell round has three ordered bells',
  npcIds.has(bells.giverNpc) && bells.bells.length === 3 && bells.bells.every((b) => inBounds(b) && b.tone > 0));

// 4. Deterministic RNG deps ---------------------------------------------------
{
  const a = makeRng(42);
  const b = makeRng(42);
  const same = Array.from({ length: 20 }, () => a()).every((value) => value === b());
  check('seeded RNG is deterministic', same);
  check('noise and utility helpers return finite values',
    Number.isFinite(fbm2D(12.4, 33.8, 7)) && clamp(12, 0, 5) === 5 && Math.abs(polylineLength([{ x: 0, y: 0 }, { x: 3, y: 4 }]) - 5) < 1e-9);
}

// 5. Generated world integrity ------------------------------------------------
{
  const first = createWorld(1);
  const second = createWorld(1);
  const stats = first.stats();
  check('world generator creates dense props and colliders', stats.props > 1100 && stats.colliders > 650, `${stats.props} props, ${stats.colliders} colliders`);
  check('world generation is deterministic',
    first.props.length === second.props.length && first.props[0].x === second.props[0].x && first.props[100].y === second.props[100].y);
  check('start position is dry and collision-free',
    !first.collides(WORLD.startPlayer.x, WORLD.startPlayer.y, 14, { cart: false }) && !first.waterAt(WORLD.startPlayer.x, WORLD.startPlayer.y, 0));
  check('all star shard positions are reachable dry land',
    SHARDS.every((s) => !first.collides(s.x, s.y, 14, { cart: false }) && !first.waterAt(s.x, s.y, 0)), '12/12 clear');
  check('all viewpoint rings are clear of colliders and water',
    VIEWPOINTS.every((v) => !first.collides(v.x, v.y, 14, { cart: false }) && !first.waterAt(v.x, v.y, 0)), '8/8 clear');
  check('all NPC homes are clear of colliders and water',
    NPCS.every((n) => !first.collides(n.home.x, n.home.y, 10, { cart: false }) && !first.waterAt(n.home.x, n.home.y, 0)), '15/15 clear');
  check('all sail-cart spawns are clear for a cart',
    CART_SPAWNS.every((c) => !first.collides(c.x, c.y, 26, { cart: true }) && !first.waterAt(c.x, c.y, 0)), '3/3 clear');
  check('terrain regions cover all seven biomes and return surface info',
    new Set([first.regionIdAt(1210, 1790), first.regionIdAt(1870, 1690), first.regionIdAt(2800, 1250), first.regionIdAt(3090, 2270), first.regionIdAt(3750, 2720), first.regionIdAt(4120, 742), first.regionIdAt(1480, 2960)]).size === 7
      && typeof first.surfaceAt(1450, 1484).speed === 'number');

  // 6. Quest and side-task state machines ------------------------------------
  const fake = {
    state: createGameState(1), world: first, player: { x: WORLD.startPlayer.x, y: WORLD.startPlayer.y, facingAngle: 0, vx: 0, vy: 0 },
    vehicles: [], entities: null, camera: { shake: 0 }, audio: null,
  };
  fake.state.mode = 'playing';
  check('a chained beacon cannot be lit before speaking to its warden',
    lightCurrentBeacon(fake, MAIN_QUESTS[0].beaconId) === false && fake.state.litBeacons.size === 0);
  let mainChainOk = true;
  for (let i = 0; i < MAIN_QUESTS.length; i++) {
    if (!beginBeaconStage(fake, true)) mainChainOk = false;
    if (fake.state.questStage !== 'light') mainChainOk = false;
    if (!lightCurrentBeacon(fake, MAIN_QUESTS[i].beaconId)) mainChainOk = false;
  }
  check('all five beacons can be lit only in order', mainChainOk && fake.state.litBeacons.size === 5 && fake.state.mainStep === 5);
  check('fifth beacon starts the Long Night festival and ending panel',
    fake.state.festival.active && fake.state.festival.panel && fake.state.questStage === 'done' && fake.state.mode === 'ending');
  check('completion percentage is bounded and reflects the finished chain',
    completionPercent(fake.state) >= 50 && completionPercent(fake.state) <= 100);
  check('quest tracker returns an objective and finite distance',
    getQuestTracker(fake).objective && Number.isFinite(getQuestTracker(fake).distanceMeters));

  const side = {
    state: createGameState(1), world: first, player: { x: 0, y: 0, facingAngle: 0 }, vehicles: [], entities: null,
    camera: { shake: 0 }, audio: { discoverySting() {}, bellTone() {} },
  };
  side.state.mode = 'playing';
  const honeyOk = acceptHoney(side) && side.state.side.honey.stage === 'carrying' && deliverHoney(side) && side.state.side.honey.stage === 'done';
  startSheepTask(side);
  const lambOk = sheep.targets.every((target) => collectLamb(side, { ...target, lost: true, rescued: false })) && side.state.side.sheep.done;
  startBellTask(side);
  const wrongFirst = ringHarborBell(side, bells.bells[1].id) === false && side.state.side.bells.index === 0;
  const bellOk = bells.bells.every((bell) => ringHarborBell(side, bell.id)) && side.state.side.bells.done;
  check('honey delivery side task completes', honeyOk);
  check('all three lost lambs can be rescued', lambOk && side.state.side.sheep.found.size === 3);
  check('harbor bells must be rung in order and then complete', wrongFirst && bellOk);
  check('side-task progress contributes to completion', completionPercent(side.state) > 9);

  const route = computeRoute(first, WORLD.startPlayer.x, WORLD.startPlayer.y, BEACONS[0], 'fastest', 'quest');
  check('route remaining distance reaches zero at its destination',
    remainingRouteDistance(route, BEACONS[0].x, BEACONS[0].y) < 1.5);
  const path = shortestNodePath(first, WORLD.startPlayer.x, WORLD.startPlayer.y, BEACONS[0].x, BEACONS[0].y, 'fastest');
  check('shortest path picks a start and goal navigation node', path.ids.length >= 2 && path.start.id && path.goal.id);
}

console.log('');
console.log(`Lantern Vale self-test: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exitCode = 1;
