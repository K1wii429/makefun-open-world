// Lantern Vale entry point: boots the deterministic world, binds input, runs simulation and composes every render pass.

import { WORLD, MAIN_QUESTS, getNpc, getRegion } from './world-data.js';
import { TIME_PRESETS, ZOOM, INTERACT } from './config.js';
import { clamp, lerp } from './rng.js';
import {
  createGameState, updateProgress, refreshRoute, findInteraction, nearestCartTo, lightCurrentBeacon,
  clearCustomPin, cycleRouteProfile, setCustomPin, showBanner, getFocus, getQuestTarget, getQuestTracker, ringHarborBell, collectLamb,
} from './quests.js';
import { WorldMap } from './world-map.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { createWorld } from './worldgen.js';
import { Minimap } from './minimap.js';
import { Player } from './player.js';
import { VehicleSystem } from './vehicle.js';
import { getLighting, advanceDay, drawSkyOverlay, drawVignette } from './daynight.js';
import { TerrainRenderer } from './terrain-render.js';
import { Entities } from './entities.js';
import { drawWorldLights } from './world-lights.js';
import { Weather } from './weather.js';
import { AudioEngine } from './audio.js';
import { Dialogue } from './dialogue.js';
import { HUD, drawFestivalFireworks } from './hud.js';
import { parseShotRequest, applyShot, animateShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
let viewW = 1280;
let viewH = 800;
let dpr = 1;

const request = parseShotRequest(window.location.search);
const seed = request.seed;
const world = createWorld(seed);
const state = createGameState(seed);
const player = new Player(world, WORLD.startPlayer);
const camera = new Camera(viewW, viewH);
const terrain = new TerrainRenderer(world, seed);
const entities = new Entities(world, seed);
const vehicles = new VehicleSystem(world, seed);
const dialogue = new Dialogue();
const minimap = new Minimap(world);
const worldMap = new WorldMap(world, minimap);
const audio = new AudioEngine();
const weather = new Weather(world, seed);
const hud = new HUD(world, minimap);
const game = {
  seed, world, state, player, camera, terrain, entities, vehicles, dialogue, minimap, worldMap, audio, weather, hud,
  lighting: getLighting(TIME_PRESETS.title),
};

let mapReturnMode = 'playing';
let helpReturnMode = 'playing';
let lastNow = performance.now();
let fpsSmooth = 60;
let festivalBurstIndex = 0;
let resizeWarmTimer = 0;

function resize() {
  const rect = canvas.getBoundingClientRect();
  viewW = Math.max(640, Math.round(rect.width || window.innerWidth));
  viewH = Math.max(360, Math.round(rect.height || window.innerHeight));
  dpr = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  canvas.logicalWidth = viewW;
  canvas.logicalHeight = viewH;
  camera.setViewport(viewW, viewH);
  resizeWarmTimer = 0.18;
}

function resetTitleScene() {
  state.mode = 'title';
  state.dayT = TIME_PRESETS.title;
  state.banner = null;
  state.interactHint = null;
  state.customPin = null;
  state.questStage = 'talk';
  state.mainStep = 0;
  state.litBeacons.clear();
  player.reset(WORLD.startPlayer.x, WORLD.startPlayer.y, WORLD.startPlayer.facing);
  vehicles.resetCarts();
  entities.resetNpcPositions();
  camera.fixed = false;
  camera.x = 1835;
  camera.y = 1495;
  camera.zoom = ZOOM.title;
  camera.targetZoom = ZOOM.title;
  camera.lookX = 0;
  camera.lookY = 0;
}

function startGame() {
  if (state.mode !== 'title') return;
  audio.unlock();
  state.mode = 'playing';
  state.dayT = WORLD.startDayT;
  state.elapsed = 0;
  state.time = 0;
  state.banner = null;
  player.reset(WORLD.startPlayer.x, WORLD.startPlayer.y, WORLD.startPlayer.facing);
  vehicles.resetCarts();
  entities.resetNpcPositions();
  camera.fixed = false;
  camera.x = player.x;
  camera.y = player.y - 20;
  camera.zoom = ZOOM.default;
  camera.targetZoom = ZOOM.default;
  camera.lookX = 0;
  camera.lookY = 0;
  audio.setPaused(false);
  refreshRoute(game, true);
  const first = getNpc(MAIN_QUESTS[0].npcId);
  showBanner(game, 'Relight the Five Beacons', `Seek ${first.name} at ${getRegion(first.region).name}`, 'lantern', 'gold', 6.0);
  state.discoveredRegions.add(getRegion(WORLD.startRegion).id);
}

function pauseGame() {
  if (state.mode !== 'playing' || state.shot) return;
  state.mode = 'paused';
  audio.setPaused(true);
  input.clear();
}

function resumeGame() {
  if (state.mode !== 'paused' && state.mode !== 'help') return;
  state.mode = 'playing';
  audio.setPaused(false);
  input.clear();
}

function openMap() {
  if (state.shot) return;
  if (dialogue.active) return;
  mapReturnMode = state.mode === 'paused' ? 'paused' : 'playing';
  state.mode = 'map';
  state.interactHint = null;
  audio.setPaused(false);
  input.clear();
}

function closeMap() {
  if (state.mode !== 'map') return;
  state.mode = mapReturnMode === 'paused' ? 'paused' : 'playing';
  audio.setPaused(state.mode === 'paused');
  input.clear();
  refreshRoute(game, true);
}

function openHelp() {
  if (state.mode === 'help') return;
  if (state.mode === 'title' && !state.shot) return;
  helpReturnMode = state.mode === 'paused' ? 'paused' : 'playing';
  state.mode = 'help';
  audio.setPaused(true);
  input.clear();
}

function closeHelp() {
  if (state.mode !== 'help') return;
  state.mode = helpReturnMode === 'paused' ? 'paused' : 'playing';
  audio.setPaused(state.mode === 'paused');
  input.clear();
}

function dismissEnding() {
  state.festival.panel = false;
  state.festival.dismissed = true;
  state.mode = 'playing';
  audio.setPaused(false);
  input.clear();
  refreshRoute(game, true);
}

function toggleMute() {
  audio.unlock();
  state.muted = audio.toggleMute();
}

function startDialogue(npc) {
  if (!npc) return false;
  const opened = dialogue.startNpc(game, npc);
  if (opened) {
    state.interactHint = null;
    input.clear();
    player.vx *= 0.2;
    player.vy *= 0.2;
  }
  return opened;
}

function performInteraction() {
  if (dialogue.active) return dialogue.advance(game);
  if (state.mode !== 'playing' || state.shot) return false;
  const hint = findInteraction(game);
  if (!hint) return false;
  if (hint.type === 'beacon') return lightCurrentBeacon(game, hint.id);
  if (hint.type === 'npc') return startDialogue(hint.ref);
  if (hint.type === 'bell') return ringHarborBell(game, hint.id);
  if (hint.type === 'lamb') return collectLamb(game, hint.ref);
  return false;
}

function handleWorldClick(sx, sy, button) {
  if (button === 2) {
    if (clearCustomPin(game)) showBanner(game, 'Pin cleared', 'Following the main route again', 'marker', 'soft', 2.3);
    return;
  }
  const wx = camera.screenToWorld(sx, sy, viewW, viewH);
  // Friendly click-to-talk when the keeper is close enough to the villager.
  let nearestNpc = null;
  let nearestDist = 62;
  for (const npc of entities.npcs) {
    const clickD = Math.hypot(npc.x - wx.x, npc.y - wy);
    const playerD = Math.hypot(npc.x - player.x, npc.y - player.y);
    if (clickD < nearestDist && playerD < 142) {
      nearestDist = clickD;
      nearestNpc = npc;
    }
  }
  if (nearestNpc) {
    startDialogue(nearestNpc);
    return;
  }
  const target = getQuestTarget(game);
  if (target.kind === 'beacon' && Math.hypot(target.x - player.x, target.y - player.y) < 128) {
    if (Math.hypot(target.x - wx.x, target.y - wy) < 92) {
      lightCurrentBeacon(game, target.beaconId);
      return;
    }
  }
  setCustomPin(game, wx.x, wx.y);
}

function isHudArea(sx, sy) {
  if (sx <= 390 && sy <= 262) return true;
  if (sx <= 372 && sy >= viewH - 142) return true;
  if (sx >= viewW - 288 && sy >= viewH - 236) return true;
  if (sy <= 66 && Math.abs(sx - viewW / 2) <= 255) return true;
  if (sx >= viewW - 402 && sy <= 70) return true;
  return false;
}

const input = new Input(canvas, {
  onFirstInput() {
    audio.unlock();
    if (state.muted) audio.setMuted(true);
  },
  onAction(action) {
    if (action === 'mute') {
      toggleMute();
      return;
    }
    if (state.shot) return;
    if (action === 'confirm') {
      if (state.mode === 'title') startGame();
      else if (state.mode === 'ending') dismissEnding();
      else if (state.mode === 'paused' || state.mode === 'help') resumeGame();
      else if (state.mode === 'map') closeMap();
      else if (dialogue.active) dialogue.advance(game);
      return;
    }
    if (action === 'interact') {
      if (state.mode === 'title') startGame();
      else if (state.mode === 'ending') dismissEnding();
      else if (dialogue.active) dialogue.advance(game);
      else if (state.mode === 'playing') performInteraction();
      return;
    }
    if (action === 'space') {
      if (dialogue.active) dialogue.advance(game);
      return;
    }
    if (action === 'map') {
      if (state.mode === 'title') return;
      if (state.mode === 'map') closeMap();
      else if (state.mode === 'playing' || state.mode === 'paused') openMap();
      return;
    }
    if (action === 'escape' || action === 'pause') {
      if (dialogue.active) {
        dialogue.close(game);
        return;
      }
      if (state.mode === 'title') return;
      if (state.mode === 'map') closeMap();
      else if (state.mode === 'help') closeHelp();
      else if (state.mode === 'paused') resumeGame();
      else if (state.mode === 'ending') dismissEnding();
      else if (action === 'pause' && state.mode === 'playing') pauseGame();
      else if (action === 'escape' && state.mode === 'playing') pauseGame();
      return;
    }
    if (action === 'help') {
      if (state.mode === 'help') closeHelp();
      else if (state.mode === 'playing' || state.mode === 'paused') openHelp();
      return;
    }
    if (action === 'route') {
      if (state.mode === 'playing' || state.mode === 'map') cycleRouteProfile(game, 1);
      return;
    }
    if (action === 'clearPin') {
      if ((state.mode === 'playing' || state.mode === 'map') && clearCustomPin(game)) {
        showBanner(game, 'Pin cleared', 'Following the main route again', 'marker', 'soft', 2.3);
      }
      return;
    }
    if (action === 'cart') {
      if (state.mode !== 'playing' || dialogue.active) return;
      const result = vehicles.toggle(game);
      if (result.action === 'none') {
        showBanner(game, 'No sail-cart in reach', 'Look for a pennant waystation or ask Sena in town', 'cart', 'soft', 2.8);
      } else if (result.action === 'boarded') {
        showBanner(game, 'Sail-cart ready', 'W / S drive · A / D steer · Shift catch wind · Space brake', 'cart', 'gold', 4.4);
      }
      refreshRoute(game, true);
      return;
    }
  },
  onPointerDown(sx, sy, button) {
    if (state.mode === 'title' && !state.shot) {
      const hit = hud.hitTest(sx, sy, viewW, viewH, state);
      if (hit === 'mute') toggleMute();
      else startGame();
      return;
    }
    const topHit = hud.hitTest(sx, sy, viewW, viewH, state);
    if (topHit === 'mute') {
      toggleMute();
      return;
    }
    if (topHit === 'map') {
      if (state.shot) return;
      if (state.mode === 'map') closeMap();
      else if (state.mode === 'playing' || state.mode === 'paused') openMap();
      return;
    }
    if (topHit === 'help') {
      if (state.shot) return;
      if (state.mode === 'help') closeHelp();
      else if (state.mode === 'playing' || state.mode === 'paused') openHelp();
      return;
    }
    if (state.mode === 'map') {
      const result = worldMap.handleClick(game, sx, sy, viewW, viewH, button);
      if (result === 'close') closeMap();
      else if (result === 'pin' && state.customPin) showBanner(game, 'Route pinned', 'The dashed line now leads to your pin', 'marker', 'teal', 2.6);
      return;
    }
    if (state.mode === 'paused') {
      if (topHit === 'resume') resumeGame();
      return;
    }
    if (state.mode === 'help') {
      closeHelp();
      return;
    }
    if (state.mode === 'ending') {
      if (topHit === 'endingContinue') dismissEnding();
      return;
    }
    if (state.mode !== 'playing' || state.shot) return;
    if (dialogue.active) {
      dialogue.advance(game);
      return;
    }
    if (sy <= 70 && sx >= viewW - 402) return;
    if (isHudArea(sx, sy)) {
      if (sx >= viewW - 288 && sy >= viewH - 236) openMap();
      return;
    }
    handleWorldClick(sx, sy, button);
  },
  onWheel(deltaY) {
    if (state.shot) return;
    if (state.mode === 'playing' || state.mode === 'map' || state.mode === 'title') {
      camera.zoomAt(deltaY);
    }
  },
});

function updateInteractHint() {
  if (state.mode !== 'playing' || dialogue.active || state.shot) {
    state.interactHint = null;
    return;
  }
  let hint = findInteraction(game);
  if (!hint) {
    const cart = nearestCartTo(game, player.x, player.y, INTERACT.cart);
    if (cart) {
      hint = { type: 'cart', id: cart.id, key: 'F', prompt: 'Board Sail-Cart', label: `${cart.name} · roads are much faster` };
    }
  }
  state.interactHint = hint;
}

function updateBanner(dt) {
  if (!state.banner) return;
  state.banner.age = (state.banner.age ?? 0) + dt;
  state.banner.timer -= dt;
  if (state.banner.timer <= 0) state.banner = null;
}

function updateFestival(dt) {
  if (!state.festival.active) return;
  state.festival.burstTimer = (state.festival.burstTimer ?? 0.35) - dt;
  if (state.festival.burstTimer <= 0) {
    state.festival.burstTimer = 1.25 + (festivalBurstIndex % 4) * 0.28;
    audio.fireworkBurst(festivalBurstIndex++);
  }
  if (state.mode === 'ending' && state.festival.panel && state.elapsed - state.festival.startedAt > 18) {
    dismissEnding();
  }
}

function updateTitle(dt) {
  state.time += dt;
  state.titleTime = state.time;
  state.dayT = TIME_PRESETS.title;
  const span = 0.085;
  camera.x = 1838 + Math.sin(state.time * span) * 145;
  camera.y = 1492 + Math.cos(state.time * span * 0.72) * 46;
  camera.zoom = ZOOM.title;
  camera.targetZoom = ZOOM.title;
  camera.fixed = false;
  const lighting = getLighting(state.dayT);
  game.lighting = lighting;
  entities.update(dt, game);
  weather.update(dt, game, camera);
  audio.update(dt, game, camera);
  updateDebug(lighting);
}

function updateShot(dt) {
  state.time += dt;
  state.dayT = request.shot === 'cover' ? TIME_PRESETS.cover
    : request.shot === 'cart' ? TIME_PRESETS.cart
      : request.shot === 'night' ? TIME_PRESETS.night : TIME_PRESETS.map;
  animateShotScene(dt, game);
  entities.update(dt, game);
  if (state.mode !== 'map') weather.update(dt, game, camera);
  camera.update(dt, null, null, world, { zoomImmediate: true });
  const lighting = getLighting(state.dayT);
  game.lighting = lighting;
  audio.setPaused(true);
  audio.update(dt, game, camera);
  updateDebug(lighting);
}

function updatePlaying(dt) {
  const lighting = getLighting(state.dayT);
  state.elapsed += dt;
  state.dayT = advanceDay(state.dayT, dt, WORLD.cycleSeconds);
  state.stats.playSeconds = state.elapsed;
  const dialogueOpen = dialogue.active;
  player.update(dt, input, game);
  vehicles.update(dt, input, game);
  if (dialogueOpen) dialogue.update(dt, game);
  if (state.mode === 'playing' && !dialogueOpen) {
    updateProgress(game, dt);
  } else {
    state.routeTimer -= dt;
    if (state.routeTimer <= 0) refreshRoute(game, false);
  }
  updateBanner(dt);
  updateInteractHint();
  entities.update(dt, game);
  weather.update(dt, game, camera);
  updateFestival(dt);

  const focus = getFocus(game);
  const velocity = focus.driving ? { x: focus.cart.vx ?? 0, y: focus.cart.vy ?? 0 } : { x: player.vx, y: player.vy };
  camera.update(dt, focus, velocity, world);
  game.lighting = lighting;
  audio.update(dt, game, camera);
  updateDebug(lighting);
}

function updateDebug(lighting) {
  const tracker = getQuestTracker(game);
  const driving = vehicles.getDriving();
  window.__gameState = {
    seed,
    mode: state.mode,
    shot: state.shot,
    fps: Math.round(fpsSmooth * 10) / 10,
    time: Math.round(state.elapsed * 10) / 10,
    dayT: Math.round(state.dayT * 1000) / 1000,
    player: {
      x: Math.round(player.x * 10) / 10,
      y: Math.round(player.y * 10) / 10,
      stamina: Math.round(player.stamina),
      hidden: player.hidden,
      region: world.regionIdAt(player.x, player.y),
    },
    cart: driving ? {
      id: driving.id, x: Math.round(driving.x), y: Math.round(driving.y),
      speed: Math.round(driving.speed), kmh: vehicles.speedKmh(driving),
    } : null,
    questStep: state.mainStep,
    questStage: state.questStage,
    objective: tracker.objective,
    distanceMeters: Math.round(tracker.distanceMeters),
    litBeacons: [...state.litBeacons],
    shards: state.shards.size,
    viewpoints: state.viewpoints.size,
    completion: completionPercent(state),
    dialogue: dialogue.active ? dialogue.speaker : null,
    lighting: lighting.label,
  };
}

// completionPercent is kept local to avoid an extra accessor lookup in the hot loop.
function completionPercent(current) {
  const beacons = current.litBeacons.size / 5;
  const shards = current.shards.size / 12;
  const views = current.viewpoints.size / 8;
  const regions = current.discoveredRegions.size / 7;
  let side = 0;
  if (current.side.honey.stage === 'done') side += 1;
  if (current.side.sheep.done) side += 1;
  if (current.side.bells.done) side += 1;
  return Math.round((beacons * 50 + shards * 18 + views * 16 + regions * 6 + (side / 3) * 10) * 10) / 10;
}

function render(lighting, time) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (state.mode === 'map') {
    worldMap.draw(ctx, game, viewW, viewH, time, lighting);
    return;
  }
  ctx.fillStyle = '#142923';
  ctx.fillRect(0, 0, viewW, viewH);
  camera.setViewport(viewW, viewH);

  // 1. Painterly terrain chunks and cloud shadows.
  ctx.save();
  camera.applyWorldTransform(ctx, viewW, viewH);
  terrain.drawWorld(ctx, camera, time, lighting, state);
  weather.drawCloudShadows(ctx, camera, time, lighting);
  ctx.restore();

  // 2. Y-sorted buildings, villagers, vehicles, animals, collectibles and dust.
  const bounds = camera.viewBounds();
  const visibleProps = world.propsInView(bounds.left, bounds.top, bounds.right, bounds.bottom);
  ctx.save();
  camera.applyWorldTransform(ctx, viewW, viewH);
  entities.drawScene(ctx, game, visibleProps, camera, time, lighting);
  entities.drawBirds(ctx, game, camera, time, lighting);
  ctx.restore();

  // 3. Sky tint, stars, sun/moon.
  drawSkyOverlay(ctx, viewW, viewH, lighting, time);

  // 4. Additive lamps, windows, beacons, lantern, fireflies and quest pillars.
  const driving = vehicles.getDriving();
  ctx.save();
  camera.applyWorldTransform(ctx, viewW, viewH);
  drawWorldLights(ctx, {
    time, lighting, state, props: visibleProps, player, vehicles: vehicles.carts,
    ducks: entities.ducks, boats: entities.boats, birds: entities.birds, shards: entities.shards,
    playerHidden: Boolean(player.hidden) || Boolean(driving), world, camera,
  });
  hud.drawWorldMarkers(ctx, game, camera, time);
  ctx.restore();

  // 5. Weather sheets, drifting motes, filmic vignette and festival fireworks.
  weather.drawRain(ctx, camera, viewW, viewH, time);
  weather.drawMotes(ctx, camera, game, viewW, viewH, time, lighting);
  drawVignette(ctx, viewW, viewH, lighting);
  drawFestivalFireworks(ctx, viewW, viewH, time, lighting, state);

  // 6. HUD, minimap, dialogue and overlays.
  hud.draw(ctx, game, viewW, viewH, time, lighting);
}

function frame(now) {
  const rawDt = Math.max(0.0001, (now - lastNow) / 1000);
  lastNow = now;
  const dt = Math.min(0.05, rawDt);
  fpsSmooth = lerp(fpsSmooth, 1 / Math.max(0.001, Math.min(rawDt, 0.1)), 0.055);

  if (resizeWarmTimer > 0) {
    resizeWarmTimer -= dt;
    if (state.mode !== 'map') {
      terrain.warmView(camera);
      resizeWarmTimer = 0;
    }
  }

  let renderTime = state.time;
  let lighting;
  if (state.shot) {
    updateShot(dt);
    lighting = game.lighting;
    renderTime = state.time;
  } else if (state.mode === 'title') {
    updateTitle(dt);
    lighting = game.lighting;
    renderTime = state.time;
  } else if (state.mode === 'map') {
    state.time += dt;
    lighting = getLighting(state.dayT);
    game.lighting = lighting;
    audio.update(dt, game, camera);
    updateDebug(lighting);
    renderTime = state.time;
  } else if (state.mode === 'paused' || state.mode === 'help') {
    lighting = getLighting(state.dayT);
    game.lighting = lighting;
    updateDebug(lighting);
    renderTime = state.time;
  } else {
    updatePlaying(dt);
    lighting = game.lighting;
    renderTime = state.time;
  }
  render(lighting, renderTime);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ boot

resize();
window.addEventListener('resize', resize);

if (request.shot) {
  applyShot(game, request.shot);
  state.shot = request.shot;
  if (state.mode !== 'map') {
    terrain.warmView(camera);
  }
} else {
  resetTitleScene();
  terrain.warmView(camera);
}

window.addEventListener('blur', () => input.clear());
requestAnimationFrame((now) => {
  lastNow = now;
  requestAnimationFrame(frame);
});
