// Additive light pass: lamps, lit windows, beacon pillars, lantern pools, cart headlamps and marsh fireflies.

import { BEACONS, VIEWPOINTS, SHARDS } from './world-data.js';
import { clamp, TAU, hash2, makeRng } from './rng.js';
import { drawGlow, rgba } from './draw-utils.js';
import { lanternWorldPos } from './sprites.js';

const FIREFLY_COUNT = 104;
const FIREFLIES = (() => {
  const rng = makeRng(88421);
  const list = [];
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    const angle = rng.angle();
    const radius = Math.sqrt(rng()) * 0.96;
    list.push({
      x: 1490 + Math.cos(angle) * 335 * radius,
      y: 2910 + Math.sin(angle) * 245 * radius + (rng() - 0.5) * 30,
      phase: rng.angle(),
      speed: 0.32 + rng() * 0.7,
      orbit: 10 + rng() * 24,
      height: 24 + rng() * 76,
      size: 1.5 + rng() * 2.1,
      tint: rng.chance(0.26) ? '#d7f39a' : rng.chance(0.18) ? '#ffe29a' : '#ffd568',
    });
  }
  return list;
})();

export const BEACON_TOPS = {
  harbor: { x: 2350, y: 1374 },
  gildermill: { x: 2150, y: 1088 },
  marsh: { x: 1510, y: 2774 },
  frostcap: { x: 4120, y: 694 },
  ruins: { x: 3720, y: 2648 },
};

export function drawLightPillar(ctx, x, topY, height, color, alpha, time, width = 1) {
  if (alpha <= 0.015) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, x, topY, 70 * width, color, alpha * 0.66);
  const grad = ctx.createLinearGradient(0, topY, 0, topY - height);
  grad.addColorStop(0, rgba(color, alpha * 0.42));
  grad.addColorStop(0.42, rgba(color, alpha * 0.22));
  grad.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - 12 * width, topY);
  ctx.quadraticCurveTo(x - 22 * width, topY - height * 0.5, x - 27 * width, topY - height);
  ctx.lineTo(x + 27 * width, topY - height);
  ctx.quadraticCurveTo(x + 22 * width, topY - height * 0.5, x + 12 * width, topY);
  ctx.closePath();
  ctx.fill();
  const core = ctx.createLinearGradient(0, topY, 0, topY - height * 0.86);
  core.addColorStop(0, rgba('#fff7d4', alpha * 0.62));
  core.addColorStop(0.55, rgba(color, alpha * 0.24));
  core.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.moveTo(x - 3.4 * width, topY);
  ctx.lineTo(x - 5.5 * width, topY - height * 0.86);
  ctx.lineTo(x + 5.5 * width, topY - height * 0.86);
  ctx.lineTo(x + 3.4 * width, topY);
  ctx.closePath();
  ctx.fill();
  // Rising sparks.
  for (let i = 0; i < 9; i++) {
    const cycle = (time * (0.12 + (i % 4) * 0.024) + i * 0.173) % 1;
    const sx = x + Math.sin(time * 1.1 + i * 2.6) * (8 + cycle * 17) * width;
    const sy = topY - cycle * height * 0.88;
    const a = alpha * (1 - cycle) * (0.4 + 0.4 * Math.sin(time * 3 + i));
    ctx.fillStyle = rgba(i % 3 === 0 ? '#fff5ca' : color, Math.max(0, a));
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5 + (i % 3) * 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function lampGlowAt(ctx, x, y, variant, lamps, time) {
  const color = variant === 1 ? '#dcec8b' : variant === 2 ? '#b7e7f4' : '#ffd36b';
  const pulse = 0.93 + 0.07 * Math.sin(time * 3.2 + x * 0.017 + y * 0.023);
  const alpha = 0.08 + lamps * 0.5 * pulse;
  drawGlow(ctx, x, y, 108 * pulse, color, alpha);
  drawGlow(ctx, x, y, 28, '#fff1b3', 0.12 + lamps * 0.5);
}

export function drawWorldLights(ctx, info) {
  const { time, lighting, state, props, player, vehicles, ducks, boats, birds, shards, playerHidden, world, camera } = info;
  const lamps = lighting?.lamps ?? 0;
  const glowScale = 0.1 + lamps * 0.9;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    if (prop.x + 380 < camera.x - camera.width / (2 * camera.zoom) || prop.x - 380 > camera.x + camera.width / (2 * camera.zoom)) continue;
    if (prop.y + 320 < camera.y - camera.height / (2 * camera.zoom) || prop.y - 420 > camera.y + camera.height / (2 * camera.zoom)) continue;
    switch (prop.type) {
      case 'lamp': {
        const s = prop.scale ?? 1;
        lampGlowAt(ctx, prop.x + 13 * s, prop.y - 40 * s, prop.variant ?? 0, lamps, time);
        break;
      }
      case 'house':
      case 'clockhouse': {
        if (glowScale < 0.15) break;
        const w = prop.w ?? 110;
        const h = prop.h ?? 90;
        const wallH = h * 0.54;
        const wy = prop.y - wallH * 0.66;
        const warm = 0.28 + lamps * 0.34;
        drawGlow(ctx, prop.x - w * 0.33, wy, 46, '#ffcf72', warm);
        drawGlow(ctx, prop.x + w * 0.33, wy, 46, '#ffcf72', warm);
        drawGlow(ctx, prop.x, prop.y - wallH - 13, 30, '#ffd478', warm * 0.8);
        if (prop.type === 'house' && prop.stories === 2) {
          drawGlow(ctx, prop.x - w * 0.22, prop.y - wallH * 1.28, 36, '#ffcf72', warm * 0.86);
          drawGlow(ctx, prop.x + w * 0.24, prop.y - wallH * 1.28, 36, '#ffcf72', warm * 0.86);
        }
        if (prop.type === 'clockhouse') {
          drawGlow(ctx, prop.x, prop.y - h * 1.02, 42, '#ffd98a', warm * 1.1);
        }
        break;
      }
      case 'windmill': {
        const s = prop.scale ?? 1;
        if (prop.beaconId) {
          const lit = state.litBeacons.has(prop.beaconId);
          const a = lit ? 0.34 + lamps * 0.12 : 0.07 * glowScale;
          drawGlow(ctx, prop.x, prop.y - 126 * s, 148 * s, '#ffd36b', a);
          if (lit) {
            const top = BEACON_TOPS[prop.beaconId];
            drawLightPillar(ctx, top.x, top.y, 185, '#ffd16b', 0.21 + lamps * 0.17, time, 0.82);
          }
        }
        drawGlow(ctx, prop.x - 5, prop.y - 54 * s, 44 * s, '#ffd272', lamps * 0.36);
        break;
      }
      case 'lighthouse': {
        const s = prop.scale ?? 1;
        const tx = prop.x;
        const ty = prop.y - 166 * s;
        const lit = state.litBeacons.has('harbor');
        if (lit) {
          const pulse = 0.88 + 0.12 * Math.sin(time * 2.2);
          drawGlow(ctx, tx, ty, 176 * s * pulse, '#ffdc8a', 0.34 + lamps * 0.14);
          const top = BEACON_TOPS.harbor;
          drawLightPillar(ctx, top.x, top.y, 245, '#ffd36b', 0.23 + lamps * 0.19, time, 1.05);
          // Two sweeping lighthouse beams across the water.
          const beamAngle = 2.35 + Math.sin(time * 0.23) * 0.42;
          for (const offset of [0, Math.PI]) {
            const a = beamAngle + offset;
            const len = 520 * s;
            const spread = 0.12;
            const grad = ctx.createLinearGradient(tx, ty, tx + Math.cos(a) * len, ty + Math.sin(a) * len);
            grad.addColorStop(0, 'rgba(255, 232, 166, 0.22)');
            grad.addColorStop(0.5, 'rgba(255, 220, 142, 0.075)');
            grad.addColorStop(1, 'rgba(255, 220, 142, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(tx + Math.cos(a - spread) * len, ty + Math.sin(a - spread) * len);
            ctx.lineTo(tx + Math.cos(a + spread) * len, ty + Math.sin(a + spread) * len);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          drawGlow(ctx, tx, ty, 48 * s, '#ffd16b', 0.1 + lamps * 0.08);
        }
        drawGlow(ctx, prop.x, prop.y - 62 * s, 36, '#ffd272', lamps * 0.32);
        break;
      }
      case 'marsh_shrine': {
        const s = prop.scale ?? 1;
        const lit = state.litBeacons.has('marsh');
        drawGlow(ctx, prop.x, prop.y - 82 * s, 84 * s, lit ? '#ffd86e' : '#bfe79c', lit ? 0.13 + lamps * 0.09 : 0.08);
        if (lit) {
          const top = BEACON_TOPS.marsh;
          drawLightPillar(ctx, top.x, top.y, 210, '#ffd879', 0.2 + lamps * 0.15, time, 0.8);
          drawGlow(ctx, prop.x - 44, prop.y - 60, 32, '#ffd76c', 0.17 + lamps * 0.1);
          drawGlow(ctx, prop.x + 44, prop.y - 60, 32, '#c9ed98', 0.15 + lamps * 0.1);
        }
        break;
      }
      case 'frost_shrine': {
        const s = prop.scale ?? 1;
        const lit = state.litBeacons.has('frostcap');
        drawGlow(ctx, prop.x, prop.y - 56 * s, 114 * s, lit ? '#ffd36b' : '#b8e2ee', lit ? 0.3 + lamps * 0.12 : 0.2);
        if (lit) {
          const top = BEACON_TOPS.frostcap;
          drawLightPillar(ctx, top.x, top.y, 225, '#ffe09a', 0.23 + lamps * 0.19, time, 0.95);
        }
        ctx.save();
        ctx.globalAlpha = 0.4;
        drawGlow(ctx, prop.x - 34, prop.y - 42, 30, '#9ad7ec', 0.34);
        drawGlow(ctx, prop.x + 34, prop.y - 42, 30, '#9ad7ec', 0.34);
        ctx.restore();
        break;
      }
      case 'ruin_brazier': {
        const s = prop.scale ?? 1;
        const lit = state.litBeacons.has('ruins');
        drawGlow(ctx, prop.x, prop.y - 68 * s, 112 * s, '#ffc76b', lit ? 0.32 + lamps * 0.13 : 0.1);
        if (lit) {
          const top = BEACON_TOPS.ruins;
          drawLightPillar(ctx, top.x, top.y, 215, '#ffc66b', 0.24 + lamps * 0.19, time, 0.92);
        }
        break;
      }
      case 'market_stall': {
        const s = prop.scale ?? 1;
        drawGlow(ctx, prop.x - 30 * s, prop.y - 38 * s, 58, '#ffd36b', 0.14 + lamps * 0.4);
        drawGlow(ctx, prop.x + 30 * s, prop.y - 38 * s, 58, '#ffd36b', 0.14 + lamps * 0.4);
        break;
      }
      case 'chapel': {
        drawGlow(ctx, prop.x, prop.y - 31, 48, '#ffd98a', 0.08 + lamps * 0.44);
        break;
      }
      case 'mistpine_heart': {
        const s = prop.scale ?? 1;
        drawGlow(ctx, prop.x, prop.y - 102 * s, 126 * s, '#cbe781', 0.18 + lamps * 0.2 + 0.04 * Math.sin(time * 2));
        break;
      }
      case 'waystation': {
        drawGlow(ctx, prop.x, prop.y - 104, 30, '#ffd36b', 0.06 + lamps * 0.3);
        break;
      }
      case 'hive': {
        drawGlow(ctx, prop.x, prop.y - 19, 24, '#ffd36b', 0.05 + lamps * 0.18);
        break;
      }
      case 'beacon': {
        break;
      }
      default: break;
    }
  }

  // Why the upper-left sky looks alive during the festival: lit beacons catch the clouds.
  if (world && state.litBeacons.size > 0 && lamps > 0.5) {
    for (const beaconId of state.litBeacons) {
      const top = BEACON_TOPS[beaconId];
      if (!top) continue;
      const visible = top.x > camera.x - camera.width / (2 * camera.zoom) - 260 && top.x < camera.x + camera.width / (2 * camera.zoom) + 260 && top.y > camera.y - camera.height / (2 * camera.zoom) - 260 && top.y < camera.y + camera.height / (2 * camera.zoom) + 360;
      if (visible) drawGlow(ctx, top.x, top.y, 220, '#ffd87a', 0.055);
    }
  }

  // The keeper's lantern, plus a soft pool of light on the road.
  if (!playerHidden && player) {
    const lp = lanternWorldPos(player);
    const pulse = 0.94 + 0.06 * Math.sin(time * 3.4);
    drawGlow(ctx, lp.x, lp.y, 152 * pulse, '#ffd16b', 0.15 + lamps * 0.26);
    drawGlow(ctx, lp.x, lp.y, 44 * pulse, '#fff0b0', 0.28 + lamps * 0.24);
    drawGlow(ctx, player.x, player.y - 4, 112, '#ffd88a', 0.04 + lamps * 0.12);
  }

  // Carts: warm bow lamps, brighter while occupied.
  if (vehicles) {
    for (let i = 0; i < vehicles.length; i++) {
      const cart = vehicles[i];
      if (cart.x < camera.x - camera.width / (2 * camera.zoom) - 160 || cart.x > camera.x + camera.width / (2 * camera.zoom) + 160) continue;
      if (cart.y < camera.y - camera.height / (2 * camera.zoom) - 160 || cart.y > camera.y + camera.height / (2 * camera.zoom) + 160) continue;
      const bx = cart.x + Math.cos(cart.heading ?? 0) * 39;
      const by = cart.y + Math.sin(cart.heading ?? 0) * 16 - 24;
      drawGlow(ctx, bx, by, cart.driving ? 118 : 58, '#ffd675', cart.driving ? 0.36 + lamps * 0.3 : 0.16 + lamps * 0.18);
      drawGlow(ctx, bx, by, 22, '#fff1b3', 0.42 + lamps * 0.22);
      if (cart.driving) drawGlow(ctx, cart.x, cart.y - 10, 150, '#ffd88a', 0.06 + lamps * 0.14);
    }
  }

  // Boats, ducks and shards keep their small friendly lights.
  if (boats) {
    for (let i = 0; i < boats.length; i++) {
      const boat = boats[i];
      if (boat.x < camera.x - camera.width / (2 * camera.zoom) - 120 || boat.x > camera.x + camera.width / (2 * camera.zoom) + 120) continue;
      drawGlow(ctx, boat.x + Math.cos(boat.heading ?? 0) * 27, boat.y + Math.sin(boat.heading ?? 0) * 11 - 8, 38, '#ffd16b', 0.22 + lamps * 0.18);
    }
  }
  if (shards) {
    for (let i = 0; i < shards.length; i++) {
      const shard = shards[i];
      if (shard.collected) continue;
      if (shard.x < camera.x - camera.width / (2 * camera.zoom) - 100 || shard.x > camera.x + camera.width / (2 * camera.zoom) + 100) continue;
      drawGlow(ctx, shard.x, shard.y - 29, 70, '#8ff2df', 0.24 + 0.08 * Math.sin(time * 2.4 + i));
    }
  }
  if (ducks) {
    // No lamps on ducks; their wake glints are enough.
  }
  ctx.restore();

  // Fireflies are handled in their own additive pass so the marsh stays luminous at dusk.
  drawFireflies(ctx, time, lighting, camera);
}

export function drawFireflies(ctx, time, lighting, camera) {
  const strength = clamp((lighting.lamps - 0.18) / 0.75, 0, 1);
  if (strength <= 0.02) return;
  const halfW = camera.width / (2 * camera.zoom) + 60;
  const halfH = camera.height / (2 * camera.zoom) + 60;
  const nearMarsh = camera.x + halfW > 1070 && camera.x - halfW < 1900 && camera.y + halfH > 2590 && camera.y - halfH < 3340;
  if (!nearMarsh) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < FIREFLIES.length; i++) {
    const fly = FIREFLIES[i];
    if (fly.x < camera.x - halfW || fly.x > camera.x + halfW || fly.y < camera.y - halfH || fly.y > camera.y + halfH) continue;
    const t = time * fly.speed + fly.phase;
    const x = fly.x + Math.sin(t * 1.13) * fly.orbit + Math.sin(t * 2.4 + i) * 5;
    const y = fly.y + Math.cos(t * 0.87) * fly.orbit * 0.56 - fly.height * 0.22 + Math.sin(t * 1.8) * 5;
    const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 2.7 + i * 0.73), 2.2);
    const alpha = strength * (0.2 + pulse * 0.8);
    const r = fly.size * (1.25 + pulse * 0.8);
    drawGlow(ctx, x, y, 18 + r * 3.2, fly.tint, alpha * 0.48);
    ctx.fillStyle = rgba('#fff8d2', alpha * 0.95);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(fly.tint, alpha * 0.86);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
