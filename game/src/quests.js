// Quest chain, side tasks, discoveries, route finding and completion scoring.
// Kept free of DOM access so Node's self-test can exercise the progression rules.

import {
  WORLD, MAIN_QUESTS, SIDE_TASKS, NPCS, BEACONS, LANDMARKS, SHARDS, VIEWPOINTS, REGIONS,
  NAV_NODES, NAV_EDGES, CART_SPAWNS, getRegion, getLandmark, getBeacon, getNpc, getMainQuest,
} from './world-data.js';
import { ROUTE_PROFILES, INTERACT, formatDistance } from './config.js';
import { clamp, distanceToPolyline, polylineLength, wrapAngle } from './rng.js';

const QUEST_ROUTES = ROUTE_PROFILES;
const NODE_IDS = Object.keys(NAV_NODES);

export function createGameState(seed = 1) {
  const region = getRegion(WORLD.startRegion);
  return {
    seed,
    time: 0,
    elapsed: 0,
    dayT: WORLD.startDayT,
    mode: 'title',
    shot: null,
    muted: false,
    paused: false,
    mainStep: 0,
    questStage: 'talk',
    litBeacons: new Set(),
    shards: new Set(),
    viewpoints: new Set(),
    discoveries: new Set(),
    discoveredRegions: new Set([region.id]),
    landmarkPins: new Set(),
    side: {
      honey: { stage: 'available' },
      sheep: { active: false, found: new Set(), done: false },
      bells: { active: false, index: 0, done: false },
    },
    customPin: null,
    routeProfileIndex: 0,
    route: null,
    routeTimer: 0,
    routeTargetKey: '',
    banner: null,
    toast: null,
    festival: { active: false, startedAt: 0, panel: false, dismissed: false },
    stats: {
      distance: 0,
      cartDistance: 0,
      playSeconds: 0,
      beacons: 0,
      shards: 0,
      viewpoints: 0,
      regions: 1,
      sideDone: 0,
      dialogueCount: 0,
      pinCount: 0,
    },
    shotDistanceOverride: null,
    interactHint: null,
    titleTime: 0,
  };
}

function vehicleCarts(game) {
  const vehicles = game.vehicles;
  if (Array.isArray(vehicles)) return vehicles;
  return vehicles?.carts ?? [];
}

export function getFocus(game) {
  const cart = game.vehicles?.getDriving?.() ?? vehicleCarts(game).find((vehicle) => vehicle.driving);
  if (cart) {
    return { x: cart.x, y: cart.y, heading: cart.heading ?? 0, cart, driving: true };
  }
  const player = game.player;
  return {
    x: player.x,
    y: player.y,
    heading: player.facingAngle ?? 0,
    cart: null,
    driving: false,
  };
}

export function getQuestTarget(game) {
  const state = game.state;
  if (state.mainStep >= MAIN_QUESTS.length || state.festival.active) {
    const market = getLandmark('emberfall-market');
    return {
      x: market.x,
      y: market.y,
      kind: 'festival',
      icon: 'lantern',
      region: 'emberfall',
      landmarkId: market.id,
      landmarkName: market.name,
      label: 'Celebrate at Emberfall Market',
      objective: 'Celebrate the Long Night Festival',
      shortObjective: 'Long Night Festival',
      key: 'festival',
    };
  }
  const quest = getMainQuest(state.mainStep);
  if (state.questStage === 'light') {
    const beacon = getBeacon(quest.beaconId);
    const landmark = getLandmark(quest.landmarkId);
    return {
      x: beacon.x,
      y: beacon.y,
      kind: 'beacon',
      icon: quest.icon,
      beaconId: beacon.id,
      npcId: quest.npcId,
      landmarkId: landmark.id,
      landmarkName: landmark.name,
      region: quest.region,
      label: `Light the ${beacon.name}`,
      objective: quest.title,
      shortObjective: quest.shortTitle ?? quest.title,
      key: `beacon:${beacon.id}`,
    };
  }
  const def = getNpc(quest.npcId);
  const npc = game.entities?.npcs?.find((entry) => entry.id === def.id);
  const region = getRegion(def.region);
  const landmark = getLandmark(quest.landmarkId);
  return {
    x: npc?.x ?? def.home.x,
    y: npc?.y ?? def.home.y,
    kind: 'npc',
    icon: quest.icon,
    npcId: def.id,
    beaconId: quest.beaconId,
    landmarkId: landmark.id,
    landmarkName: landmark.name,
    region: def.region,
    label: `Seek ${def.name} at ${region.shortName}`,
    objective: `Speak with ${def.name}, ${def.role}`,
    shortObjective: `Seek ${def.name}`,
    key: `npc:${def.id}`,
  };
}

function nearestNode(x, y, excludeId = null) {
  let bestId = null;
  let bestDist = Infinity;
  for (let i = 0; i < NODE_IDS.length; i++) {
    const id = NODE_IDS[i];
    if (id === excludeId) continue;
    const node = NAV_NODES[id];
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return { id: bestId, distance: bestDist };
}

function buildAdjacency() {
  const graph = new Map();
  for (const id of NODE_IDS) graph.set(id, []);
  for (const edge of NAV_EDGES) {
    graph.get(edge.from).push({ to: edge.to, edge });
    graph.get(edge.to).push({ to: edge.from, edge });
  }
  return graph;
}

const ADJACENCY = buildAdjacency();

export function shortestNodePath(world, fromX, fromY, targetX, targetY, profileId = 'fastest') {
  const profile = QUEST_ROUTES.find((entry) => entry.id === profileId) ?? QUEST_ROUTES[0];
  const start = nearestNode(fromX, fromY);
  let goal = nearestNode(targetX, targetY);
  if (start.id === goal.id) {
    const alt = nearestNode(targetX, targetY, start.id);
    if (Math.hypot(NAV_NODES[start.id].x - targetX, NAV_NODES[start.id].y - targetY) > alt.distance + 180) goal = alt;
  }
  const dist = new Map();
  const prev = new Map();
  const visited = new Set();
  for (const id of NODE_IDS) {
    dist.set(id, Infinity);
    prev.set(id, null);
  }
  dist.set(start.id, 0);
  while (visited.size < NODE_IDS.length) {
    let current = null;
    let best = Infinity;
    for (const id of NODE_IDS) {
      if (visited.has(id)) continue;
      const value = dist.get(id);
      if (value < best) {
        best = value;
        current = id;
      }
    }
    if (current === null || best === Infinity) break;
    visited.add(current);
    if (current === goal.id) break;
    const links = ADJACENCY.get(current) ?? [];
    for (const link of links) {
      const edge = link.edge;
      const kindWeight = profile.weights[edge.kind] ?? 1;
      const bridgeWeight = edge.bridge ? (profile.weights.bridge ?? profile.weights.road ?? 1) / Math.max(0.5, profile.weights.road ?? 1) : 1;
      const weight = edge.length * kindWeight * bridgeWeight;
      const next = best + weight;
      if (next < dist.get(link.to)) {
        dist.set(link.to, next);
        prev.set(link.to, current);
      }
    }
  }
  const ids = [];
  if (goal.id) {
    let cursor = goal.id;
    let safety = 0;
    while (cursor && safety++ < 128) {
      ids.push(cursor);
      if (cursor === start.id) break;
      cursor = prev.get(cursor);
    }
    ids.reverse();
  }
  return { ids, start, goal, profile };
}

export function computeRoute(world, fromX, fromY, target, profileId = 'fastest', mode = 'quest') {
  if (!target) return null;
  const { ids, profile } = shortestNodePath(world, fromX, fromY, target.x, target.y, profileId);
  const points = [{ x: fromX, y: fromY }];
  for (const id of ids) {
    const node = NAV_NODES[id];
    const last = points[points.length - 1];
    if (!last || Math.hypot(last.x - node.x, last.y - node.y) > 10) points.push({ x: node.x, y: node.y });
  }
  const last = points[points.length - 1];
  if (!last || Math.hypot(last.x - target.x, last.y - target.y) > 16) points.push({ x: target.x, y: target.y });
  const route = {
    points,
    nodeIds: ids,
    profileId: profile.id,
    profileName: profile.name,
    color: mode === 'pin' ? '#7be3d2' : profile.color,
    mode,
    target: { ...target },
    targetKey: `${mode}:${target.key ?? `${Math.round(target.x)},${Math.round(target.y)}`}:${profile.id}`,
    startX: fromX,
    startY: fromY,
    targetX: target.x,
    targetY: target.y,
    distanceWorld: polylineLength(points),
    remainingWorld: polylineLength(points),
    meters: 0,
    durationMs: 0,
  };
  route.remainingWorld = remainingRouteDistance(route, fromX, fromY);
  route.meters = route.remainingWorld * WORLD.metersPerUnit;
  return route;
}

export function remainingRouteDistance(route, x, y) {
  if (!route || !route.points || route.points.length < 2) {
    return route ? Math.hypot((route.targetX ?? x) - x, (route.targetY ?? y) - y) : 0;
  }
  const points = route.points;
  let bestDist = Infinity;
  let bestSegment = 0;
  let bestT = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < bestDist) {
      bestDist = d;
      bestSegment = i;
      bestT = t;
    }
  }
  const a = points[bestSegment];
  const b = points[bestSegment + 1];
  let remaining = Math.hypot(b.x - (a.x + (b.x - a.x) * bestT), b.y - (a.y + (b.y - a.y) * bestT));
  for (let i = bestSegment + 1; i < points.length - 1; i++) {
    remaining += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  }
  if (bestSegment === 0 && bestT === 0) return polylineLength(points);
  return remaining;
}

export function refreshRoute(game, force = false) {
  const state = game.state;
  const focus = getFocus(game);
  const profile = QUEST_ROUTES[state.routeProfileIndex % QUEST_ROUTES.length];
  let target;
  let mode = 'quest';
  if (state.customPin) {
    target = {
      x: state.customPin.x,
      y: state.customPin.y,
      kind: 'pin',
      icon: 'marker',
      landmarkName: getRegion(game.world.regionAt(state.customPin.x, state.customPin.y).id).name,
      label: 'Pinned destination',
      objective: 'Custom route pin',
      key: state.customPin.key,
    };
    mode = 'pin';
  } else {
    target = getQuestTarget(game);
  }
  const targetKey = `${mode}:${target.key}:${profile.id}`;
  const route = state.route;
  const movedFromStart = !route || Math.hypot(focus.x - route.startX, focus.y - route.startY) > 92;
  const targetMoved = !route || Math.hypot(target.x - route.targetX, target.y - route.targetY) > 34;
  const profileChanged = !route || route.profileId !== profile.id;
  const modeChanged = !route || route.mode !== mode;
  if (force || !route || movedFromStart || targetMoved || profileChanged || modeChanged || state.routeTargetKey !== targetKey) {
    state.route = computeRoute(game.world, focus.x, focus.y, target, profile.id, mode);
    state.routeTargetKey = targetKey;
    state.routeTimer = 0.48;
  }
  if (state.route) {
    const remaining = remainingRouteDistance(state.route, focus.x, focus.y);
    state.route.remainingWorld = remaining;
    state.route.meters = remaining * WORLD.metersPerUnit;
  }
  return state.route;
}

export function cycleRouteProfile(game, direction = 1) {
  const state = game.state;
  state.routeProfileIndex = (state.routeProfileIndex + direction + QUEST_ROUTES.length) % QUEST_ROUTES.length;
  const profile = QUEST_ROUTES[state.routeProfileIndex];
  state.customPin = null;
  refreshRoute(game, true);
  showBanner(game, `${profile.name} route`, profile.blurb, 'route', 'teal', 3.1);
  return profile;
}

export function setCustomPin(game, x, y) {
  const world = game.world;
  let px = clamp(x, 46, world.width - 46);
  let py = clamp(y, 46, world.height - 46);
  if (world.waterAt(px, py, 8) || world.collides(px, py, 16)) {
    let best = null;
    let bestDist = Infinity;
    for (const id of NODE_IDS) {
      const node = NAV_NODES[id];
      const d = Math.hypot(node.x - px, node.y - py);
      if (d < bestDist && !world.collides(node.x, node.y, 16)) {
        best = node;
        bestDist = d;
      }
    }
    if (best) {
      px = best.x;
      py = best.y;
    }
  }
  game.state.customPin = { x: px, y: py, key: `${Math.round(px)},${Math.round(py)}` };
  game.state.stats.pinCount += 1;
  refreshRoute(game, true);
  return game.state.customPin;
}

export function clearCustomPin(game) {
  if (!game.state.customPin) return false;
  game.state.customPin = null;
  refreshRoute(game, true);
  return true;
}

export function showBanner(game, title, text, icon = 'lantern', tone = 'gold', duration = 4.5) {
  game.state.banner = {
    title, text, icon, tone, duration, timer: duration, age: 0,
  };
}

export function getQuestTracker(game) {
  const state = game.state;
  const target = state.customPin && state.route?.mode === 'pin'
    ? state.route.target
    : getQuestTarget(game);
  const profile = QUEST_ROUTES[state.routeProfileIndex % QUEST_ROUTES.length];
  let meters = 0;
  if (state.route && state.route.mode === (state.customPin ? 'pin' : 'quest')) meters = state.route.meters;
  else {
    const focus = getFocus(game);
    meters = Math.hypot(target.x - focus.x, target.y - focus.y) * WORLD.metersPerUnit;
  }
  if (state.shotDistanceOverride != null && state.shot === 'cover') meters = state.shotDistanceOverride;
  const focus = getFocus(game);
  const angleToTarget = Math.atan2(target.y - focus.y, target.x - focus.x);
  return {
    kicker: state.customPin ? 'PINNED ROUTE' : `MAIN QUEST · ${state.litBeacons.size}/5`,
    title: state.customPin ? 'Route Pin' : 'Relight the Five Beacons',
    objective: target.objective ?? target.label,
    targetLabel: target.label,
    shortObjective: target.shortObjective ?? target.objective ?? target.label,
    distanceMeters: meters,
    distanceText: formatDistance(meters),
    direction: wrapAngle(angleToTarget - focus.heading),
    target,
    profileName: profile.name,
    profileColor: profile.color,
    pin: Boolean(state.customPin),
    lit: state.litBeacons.size,
    done: state.mainStep >= MAIN_QUESTS.length || state.festival.active,
  };
}

export function completionPercent(state) {
  const beacons = state.litBeacons.size / BEACONS.length;
  const shards = state.shards.size / SHARDS.length;
  const views = state.viewpoints.size / VIEWPOINTS.length;
  const regions = state.discoveredRegions.size / REGIONS.length;
  const sideDone = ['honey', 'sheep', 'bells'].filter((id) => {
    if (id === 'honey') return state.side.honey.stage === 'done';
    return state.side[id].done;
  }).length / 3;
  return clamp(Math.round((beacons * 50 + shards * 18 + views * 16 + regions * 6 + sideDone * 10) * 10) / 10, 0, 100);
}

export function sideTasksDone(state) {
  let count = 0;
  if (state.side.honey.stage === 'done') count += 1;
  if (state.side.sheep.done) count += 1;
  if (state.side.bells.done) count += 1;
  return count;
}

export function beginBeaconStage(game, silent = false) {
  const state = game.state;
  if (state.mainStep >= MAIN_QUESTS.length) return false;
  if (state.questStage === 'light') return false;
  state.questStage = 'light';
  const target = getQuestTarget(game);
  refreshRoute(game, true);
  if (!silent) {
    showBanner(game, 'The brazier is ready', `${target.landmarkName} · follow the gold route`, target.icon, 'gold', 4.2);
  }
  return true;
}

export function startFestival(game) {
  const state = game.state;
  state.festival.active = true;
  state.festival.startedAt = state.elapsed;
  state.festival.panel = true;
  state.festival.dismissed = false;
  state.questStage = 'done';
  state.customPin = null;
  if (!state.shot) state.mode = 'ending';
  game.camera.shake = 1.1;
  game.audio?.fireworkBurst?.(0);
  refreshRoute(game, true);
}

export function lightCurrentBeacon(game, beaconId) {
  const state = game.state;
  if (state.mainStep >= MAIN_QUESTS.length) return false;
  const quest = getMainQuest(state.mainStep);
  if (state.questStage !== 'light' || quest.beaconId !== beaconId) {
    if (quest.npcId && state.questStage === 'talk') {
      showBanner(game, 'The flame is still sleeping', `Speak with ${getNpc(quest.npcId).name} first`, 'flame', 'soft', 3.4);
    }
    return false;
  }
  state.litBeacons.add(beaconId);
  state.stats.beacons = state.litBeacons.size;
  const count = state.litBeacons.size;
  state.mainStep = count;
  state.stats.beacons = count;
  game.camera.shake = Math.max(game.camera.shake, 0.85);
  game.audio?.beaconChime?.();
  if (count >= MAIN_QUESTS.length) {
    showBanner(game, `Beacon lit ${count}/5`, `${quest.arrival} The Long Night festival begins!`, quest.icon, 'gold', 8);
    startFestival(game);
    return true;
  }
  state.questStage = 'talk';
  state.customPin = null;
  refreshRoute(game, true);
  showBanner(game, `Beacon lit ${count}/5`, `${quest.arrival}  ${quest.reward}`, quest.icon, 'gold', 7.2);
  return true;
}

export function acceptHoney(game) {
  const honey = game.state.side.honey;
  if (honey.stage !== 'available') return false;
  honey.stage = 'carrying';
  refreshRoute(game, true);
  showBanner(game, 'Honey for the Hearth', 'Carry the warm star-honey to Mira at Gildermill', 'hive', 'gold', 5.2);
  return true;
}

export function deliverHoney(game) {
  const honey = game.state.side.honey;
  if (honey.stage !== 'carrying') return false;
  honey.stage = 'done';
  game.audio?.discoverySting?.();
  refreshRoute(game, true);
  showBanner(game, 'Honey delivered', 'Mira has honeycakes for every festival table', 'hive', 'gold', 5.5);
  return true;
}

export function startSheepTask(game) {
  const sheep = game.state.side.sheep;
  if (sheep.active || sheep.done) return false;
  sheep.active = true;
  refreshRoute(game, true);
  return true;
}

export function startBellTask(game) {
  const bells = game.state.side.bells;
  if (bells.active || bells.done) return false;
  bells.active = true;
  return true;
}

export function collectLamb(game, sheepEntity) {
  if (!sheepEntity || !sheepEntity.lost) return false;
  const sheep = game.state.side.sheep;
  if (!sheep.active || sheep.done || sheep.found.has(sheepEntity.id)) return false;
  sheep.found.add(sheepEntity.id);
  sheepEntity.rescued = true;
  game.audio?.discoverySting?.();
  const count = sheep.found.size;
  if (count >= SIDE_TASKS.sheep.total) {
    sheep.done = true;
    showBanner(game, 'All three lambs safe', 'Clover, Pebble and Biscuit are back with Hollis', 'sheep', 'gold', 5.5);
    refreshRoute(game, true);
  } else {
    showBanner(game, `${sheepEntity.name} found · ${count}/3`, 'The lamb trots happily back to the flock', 'sheep', 'gold', 3.6);
  }
  return true;
}

export function ringHarborBell(game, bellId) {
  const bells = game.state.side.bells;
  const def = SIDE_TASKS.bells.bells;
  if (!bells.active || bells.done) return false;
  const expected = def[bells.index];
  if (!expected) return false;
  const hit = def.find((bell) => bell.id === bellId);
  if (!hit) return false;
  if (hit.id === expected.id) {
    bells.index += 1;
    game.audio?.bellTone?.(hit.tone);
    if (bells.index >= def.length) {
      bells.done = true;
      showBanner(game, 'A perfect harbor round', SIDE_TASKS.bells.doneText, 'bell', 'gold', 5.5);
    } else {
      showBanner(game, `${hit.name} · ${bells.index}/3`, `Next: ${def[bells.index].name}`, 'bell', 'gold', 3.4);
      refreshRoute(game, true);
    }
    return true;
  }
  bells.index = 0;
  game.audio?.bellTone?.(220);
  showBanner(game, 'The round starts over', 'Ring Dawn Bell first, then Gullsong, then Longtide', 'bell', 'soft', 3.8);
  return false;
}

export function discoverRegion(game, regionId) {
  const state = game.state;
  if (state.discoveredRegions.has(regionId)) return false;
  state.discoveredRegions.add(regionId);
  state.stats.regions = state.discoveredRegions.size;
  const region = getRegion(regionId);
  showBanner(game, `Discovered: ${region.name}`, region.blurb, region.icon, 'teal', 5.0);
  game.audio?.discoverySting?.();
  return true;
}

export function collectShard(game, shardId) {
  const state = game.state;
  if (state.shards.has(shardId)) return false;
  const shard = SHARDS.find((entry) => entry.id === shardId);
  if (!shard) return false;
  state.shards.add(shardId);
  state.stats.shards = state.shards.size;
  const entity = game.entities?.shards?.find((entry) => entry.id === shardId);
  if (entity) entity.collected = true;
  showBanner(game, `Star Shard found · ${state.shards.size}/${SHARDS.length}`, shard.name, 'shard', 'teal', 4.0);
  game.audio?.discoverySting?.();
  return true;
}

export function discoverViewpoint(game, viewpointId) {
  const state = game.state;
  if (state.viewpoints.has(viewpointId)) return false;
  const viewpoint = VIEWPOINTS.find((entry) => entry.id === viewpointId);
  if (!viewpoint) return false;
  state.viewpoints.add(viewpointId);
  state.stats.viewpoints = state.viewpoints.size;
  showBanner(game, `Discovered: ${viewpoint.name}`, viewpoint.blurb, 'view', 'teal', 5.2);
  game.audio?.discoverySting?.();
  return true;
}

export function updateProgress(game, dt) {
  const state = game.state;
  state.routeTimer -= dt;
  const focus = getFocus(game);
  const region = game.world.regionAt(focus.x, focus.y);
  if (region && !state.discoveredRegions.has(region.id)) discoverRegion(game, region.id);
  if (state.routeTimer <= 0) refreshRoute(game, false);

  for (const shard of SHARDS) {
    if (state.shards.has(shard.id)) continue;
    if (Math.hypot(shard.x - focus.x, shard.y - focus.y) < INTERACT.shard) {
      collectShard(game, shard.id);
    }
  }
  for (const viewpoint of VIEWPOINTS) {
    if (state.viewpoints.has(viewpoint.id)) continue;
    if (Math.hypot(viewpoint.x - focus.x, viewpoint.y - focus.y) < INTERACT.viewpoint) {
      discoverViewpoint(game, viewpoint.id);
    }
  }
  if (state.side.sheep.active && !state.side.sheep.done && game.entities?.sheep) {
    for (const lamb of game.entities.sheep) {
      if (!lamb.lost || lamb.rescued || state.side.sheep.found.has(lamb.id)) continue;
      if (Math.hypot(lamb.x - focus.x, lamb.y - focus.y) < 38) collectLamb(game, lamb);
    }
  }
  if (state.customPin && Math.hypot(state.customPin.x - focus.x, state.customPin.y - focus.y) < 54) {
    state.customPin = null;
    refreshRoute(game, true);
    showBanner(game, 'Pin reached', getRegion(game.world.regionAt(focus.x, focus.y).shortName), 'marker', 'teal', 2.8);
  }
  state.stats.playSeconds = state.elapsed;
  state.stats.distance = state.stats.distance;
}

export function findInteraction(game) {
  const state = game.state;
  const focus = getFocus(game);
  if (focus.driving) return null;
  const target = getQuestTarget(game);
  if (state.mainStep < MAIN_QUESTS.length) {
    if (target.kind === 'beacon' && Math.hypot(target.x - focus.x, target.y - focus.y) < INTERACT.beacon) {
      return {
        type: 'beacon', id: target.beaconId, x: target.x, y: target.y, key: 'E',
        prompt: `Light the ${getBeacon(target.beaconId).name}`,
        label: target.label,
      };
    }
    if (target.kind === 'npc' && Math.hypot(target.x - focus.x, target.y - focus.y) < INTERACT.npc + 12) {
      const npc = game.entities?.npcs?.find((entry) => entry.id === target.npcId);
      if (npc) return { type: 'npc', id: npc.id, ref: npc, x: npc.x, y: npc.y, key: 'E', prompt: `Talk to ${npc.name}`, label: npc.role };
    }
  }
  if (state.side.sheep.active && !state.side.sheep.done && game.entities?.sheep) {
    for (const lamb of game.entities.sheep) {
      if (!lamb.lost || lamb.rescued) continue;
      if (Math.hypot(lamb.x - focus.x, lamb.y - focus.y) < INTERACT.lostSheep) {
        return { type: 'lamb', id: lamb.id, ref: lamb, x: lamb.x, y: lamb.y, key: 'E', prompt: `Rescue ${lamb.name}`, label: 'Lost lamb' };
      }
    }
  }
  if (state.side.bells.active && !state.side.bells.done) {
    let nearest = null;
    let nearestDist = INTERACT.bell;
    for (const bell of SIDE_TASKS.bells.bells) {
      const d = Math.hypot(bell.x - focus.x, bell.y - focus.y);
      if (d < nearestDist) {
        nearest = bell;
        nearestDist = d;
      }
    }
    if (nearest) {
      return { type: 'bell', id: nearest.id, x: nearest.x, y: nearest.y, key: 'E', prompt: `Ring ${nearest.name}`, label: `Round ${state.side.bells.index}/3` };
    }
  }
  if (game.entities?.npcs) {
    let nearest = null;
    let nearestDist = INTERACT.npc;
    for (const npc of game.entities.npcs) {
      const d = Math.hypot(npc.x - focus.x, npc.y - focus.y);
      if (d < nearestDist) {
        nearest = npc;
        nearestDist = d;
      }
    }
    if (nearest) {
      return { type: 'npc', id: nearest.id, ref: nearest, x: nearest.x, y: nearest.y, key: 'E', prompt: `Talk to ${nearest.name}`, label: nearest.role };
    }
  }
  return null;
}

export function nearestCartTo(game, x, y, maxDistance = INTERACT.cart) {
  let best = null;
  let bestDist = maxDistance;
  for (const cart of vehicleCarts(game)) {
    if (cart.driving) continue;
    const d = Math.hypot(cart.x - x, cart.y - y);
    if (d < bestDist) {
      best = cart;
      bestDist = d;
    }
  }
  return best;
}

export function npcDialogue(game, npc) {
  const state = game.state;
  const def = npc.def ?? getNpc(npc.id);
  const role = def.questRole;
  const lines = [];
  let onFinish = null;
  let tone = 'neutral';

  if (role && MAIN_QUESTS.some((quest) => quest.id === role)) {
    const questIndex = MAIN_QUESTS.findIndex((quest) => quest.id === role);
    const quest = MAIN_QUESTS[questIndex];
    if (questIndex === state.mainStep && state.questStage === 'talk') {
      lines.push(...(def.questLines.talk ?? def.lines));
      tone = 'quest';
      onFinish = () => beginBeaconStage(game);
    } else if (questIndex === state.mainStep && state.questStage === 'light') {
      lines.push(`The brazier at ${getLandmark(quest.landmarkId).name} is ready for your flame.`, 'Follow the gold route; I will listen for the bell.');
      tone = 'quest';
    } else if (state.litBeacons.has(quest.beaconId)) {
      lines.push(...(def.questLines.after ?? def.lines));
    } else {
      lines.push(...def.lines);
    }
  } else if (role === 'honey') {
    if (state.side.honey.stage === 'available') {
      lines.push(...(def.questLines.pickup ?? def.lines));
      tone = 'side';
      onFinish = () => acceptHoney(game);
    } else if (state.side.honey.stage === 'carrying') {
      lines.push(...(def.questLines.deliver ?? def.lines));
    } else {
      lines.push(...(def.questLines.done ?? def.lines));
    }
  } else if (npc.id === 'mira') {
    if (state.side.honey.stage === 'carrying') {
      lines.push(...(def.questLines.deliver ?? def.lines));
      tone = 'side';
      onFinish = () => deliverHoney(game);
    } else if (state.side.honey.stage === 'done') {
      lines.push(...(def.questLines.done ?? def.lines));
    } else {
      lines.push(...def.lines);
    }
  } else if (role === 'sheep') {
    if (!state.side.sheep.active && !state.side.sheep.done) {
      lines.push(...(def.questLines.start ?? def.lines));
      tone = 'side';
      onFinish = () => startSheepTask(game);
    } else if (state.side.sheep.done) {
      lines.push(...(def.questLines.done ?? def.lines));
    } else {
      lines.push(...(def.questLines.progress ?? def.lines));
    }
  } else if (role === 'bells') {
    if (!state.side.bells.active && !state.side.bells.done) {
      lines.push(...(def.questLines.start ?? def.lines));
      tone = 'side';
      onFinish = () => startBellTask(game);
    } else if (state.side.bells.done) {
      lines.push(...(def.questLines.done ?? def.lines));
    } else {
      lines.push(...(def.questLines.progress ?? def.lines));
    }
  } else {
    const index = (state.stats.dialogueCount + npc.id.length) % def.lines.length;
    lines.push(def.lines[index]);
    if (def.lines.length > 1) lines.push(def.lines[(index + 1) % def.lines.length]);
  }

  return {
    speaker: npc.name,
    role: npc.role,
    look: npc.palette,
    lines,
    tone,
    onFinish,
  };
}

export function regionLabelAt(world, x, y) {
  return world.regionAt(x, y).name;
}
