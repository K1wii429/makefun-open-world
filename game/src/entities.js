// Living world simulation and y-sorted scene assembly: villagers, flocks, boats, birds, dust and smoke.

import {
  NPCS, HARBOR_BOATS, DUCK_POINTS, SIDE_TASKS, SHARDS, BIRD_FLOCKS,
} from './world-data.js';
import { makeRng, clamp, lerp, TAU, angleDiff, lerpAngle } from './rng.js';
import {
  drawPlayer, drawNpc, drawCart, drawSheep, drawDuck, drawBoat, drawBird, drawShard, facingFromAngle,
} from './sprites.js';
import { drawProp } from './prop-sprites.js';
import { drawGlow, rgba } from './draw-utils.js';
import { COLORS } from './config.js';

const DUST_COLORS = {
  road: '#e2c292', bridge: '#e2c292', pass: '#e7efee', snow: '#e8f1f0', 'forest-floor': '#b1a178',
  sand: '#dfb27b', mud: '#998f70', 'marsh-boardwalk': '#c6a373', wheat: '#e2c07a', grass: '#c8cf9d',
};

export class Entities {
  constructor(world, seed = 1) {
    this.world = world;
    this.seed = seed;
    this.rng = makeRng((seed * 9137 + 113) >>> 0);
    this.dust = [];
    this.playerDustTimer = 0;
    this.cartDustAccumulator = 0;

    this.npcs = NPCS.map((def, index) => {
      let facing = 'down';
      if (def.home.x > 2300 && def.home.y < 1720) facing = 'left';
      else if (def.id === 'mira' || def.id === 'bram') facing = 'left';
      return {
        id: def.id,
        name: def.name,
        role: def.role,
        region: def.region,
        def,
        palette: def.palette,
        hat: def.hat,
        accessory: def.accessory,
        build: def.build,
        x: def.home.x,
        y: def.home.y,
        homeX: def.home.x,
        homeY: def.home.y,
        waypoints: def.waypoints,
        waypointIndex: 0,
        mode: 'pause',
        pauseTimer: 0.7 + (index % 4) * 0.85,
        facing,
        facingAngle: facing === 'left' ? Math.PI : facing === 'right' ? 0 : facing === 'up' ? -Math.PI / 2 : Math.PI / 2,
        walkPhase: index * 1.3,
        moveAmount: 0,
        phaseSeed: index * 1.71,
        speed: def.walkSpeed,
      };
    });

    this.boats = HARBOR_BOATS.map((boat, index) => ({
      ...boat,
      homeX: boat.x,
      homeY: boat.y,
      baseHeading: boat.heading,
      phase: index * 1.47 + 0.4,
      sortY: boat.y,
    }));

    this.ducks = DUCK_POINTS.map((point, index) => ({
      id: `duck-${index}`,
      homeX: point.x,
      homeY: point.y,
      x: point.x,
      y: point.y,
      heading: 0,
      phase: index * 0.93 + 0.2,
      orbitX: 9 + (index % 4) * 4.5,
      orbitY: 5 + (index % 3) * 2.8,
      speed: 0.16 + (index % 5) * 0.018,
      scale: 0.84 + (index % 3) * 0.08,
    }));

    const flockOffsets = [[-70, -20], [-36, 18], [10, -12], [-82, 34], [35, 26], [62, -8], [0, 46], [-24, -54]];
    this.sheep = [
      ...SIDE_TASKS.sheep.targets.map((target, index) => ({
        id: target.id,
        name: target.name,
        lost: true,
        rescued: false,
        x: target.x,
        y: target.y,
        homeX: target.x,
        homeY: target.y,
        heading: index * 1.7,
        phase: index * 1.91 + 0.3,
        walkPhase: index * 2.1,
        moveAmount: 0.22,
        scale: 1.02 + (index % 2) * 0.07,
        wool: index === 1 ? '#e9e4da' : index === 2 ? '#f4e4c2' : '#f7f0df',
      })),
      ...flockOffsets.map(([ox, oy], index) => ({
        id: `flock-${index}`,
        name: 'Flock',
        lost: false,
        rescued: false,
        x: 1534 + ox,
        y: 2288 + oy,
        homeX: 1534 + ox,
        homeY: 2288 + oy,
        heading: index * 1.1,
        phase: index * 1.27 + 1.1,
        walkPhase: index * 1.7,
        moveAmount: 0.18,
        scale: 0.9 + (index % 3) * 0.07,
        wool: index % 3 === 0 ? '#f5eedf' : index % 3 === 1 ? '#e8e2d3' : '#f7f0d8',
        orbitX: 7 + (index % 3) * 3.5,
        orbitY: 4 + (index % 2) * 2.5,
      })),
    ];

    this.shards = SHARDS.map((shard, index) => ({
      ...shard,
      collected: false,
      phase: index * 1.37 + 0.2,
    }));

    this.birds = BIRD_FLOCKS.map((flock, fi) => {
      const members = [];
      const rng = makeRng((seed * 511 + fi * 97 + 5) >>> 0);
      for (let i = 0; i < flock.count; i++) {
        const rank = Math.ceil((i + 1) / 2);
        const side = i === 0 ? 0 : i % 2 === 0 ? -1 : 1;
        const back = rank * (18 + rng() * 5);
        const lateral = side * rank * (12 + rng() * 4);
        members.push({
          back, lateral,
          wingPhase: rng.angle(),
          size: 6.2 + rng() * 3.2,
          drift: (rng() - 0.5) * 1.8,
          color: i % 5 === 0 ? 'rgba(248, 239, 214, 0.8)' : 'rgba(30, 45, 48, 0.82)',
        });
      }
      return { ...flock, phase: fi * 2.31 + 0.5, members };
    });

    this.smokeEmitters = world.props
      .filter((prop) => (prop.type === 'house' || prop.type === 'clockhouse') && prop.chimney !== false)
      .map((prop, index) => {
        const w = prop.w ?? 110;
        const h = prop.h ?? 90;
        const wallH = h * 0.54;
        const roofH = h * 0.6;
        return {
          x: prop.x + w * 0.23,
          y: prop.y - wallH - roofH * 0.9 - 20,
          phase: (index * 0.371) % 1,
          scale: 0.86 + (index % 3) * 0.15,
        };
      });
  }

  resetNpcPositions() {
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      npc.x = npc.homeX;
      npc.y = npc.homeY;
      npc.mode = 'pause';
      npc.pauseTimer = 0.8 + (i % 4) * 0.75;
      npc.waypointIndex = 0;
      npc.moveAmount = 0;
      npc.facing = npc.homeX > 2300 && npc.homeY < 1720 ? 'left' : i % 3 === 0 ? 'down' : i % 3 === 1 ? 'right' : 'down';
    }
  }

  prewarmCartDust(cart) {
    const heading = cart.heading ?? 0;
    const dx = Math.cos(heading);
    const dy = Math.sin(heading);
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const back = 28 + t * 230 + this.rng.range(0, 22);
      const lateral = this.rng.range(-26, 26) + (i % 2 === 0 ? -13 : 13);
      this.dust.push({
        x: cart.x - dx * back - dy * lateral,
        y: cart.y - dy * back + dx * lateral + 8,
        vx: -dx * this.rng.range(4, 26) + this.rng.range(-12, 12),
        vy: -dy * this.rng.range(4, 26) + this.rng.range(-10, 10),
        life: this.rng.range(0.45, 1.55),
        maxLife: 1.55,
        size: this.rng.range(5, 12) + (1 - t) * 9,
        grow: this.rng.range(18, 34),
        color: '#e2bd85',
        alpha: 0.22 + (1 - t) * 0.15,
      });
    }
  }

  spawnDust(x, y, options = {}) {
    if (this.dust.length > 260) return;
    const life = options.life ?? 0.78;
    this.dust.push({
      x: x + this.rng.range(-3, 3),
      y: y + this.rng.range(-2, 2),
      vx: (options.vx ?? 0) + this.rng.range(-8, 8),
      vy: (options.vy ?? 0) + this.rng.range(-6, 4),
      life,
      maxLife: life,
      size: options.size ?? this.rng.range(3.4, 6.2),
      grow: options.grow ?? this.rng.range(14, 24),
      color: options.color ?? '#d6c496',
      alpha: options.alpha ?? 0.26,
    });
  }

  _emitDust(game, dt) {
    const { player, vehicles, state } = game;
    if (!player) return;
    const drivingCart = Array.isArray(vehicles)
      ? vehicles.find((cart) => cart.driving)
      : vehicles?.getDriving?.() ?? vehicles?.carts?.find((cart) => cart.driving);
    if (drivingCart && Math.abs(drivingCart.speed) > 70) {
      this.cartDustAccumulator += dt * (18 + Math.abs(drivingCart.speed) * 0.1);
      const heading = drivingCart.heading;
      const dx = Math.cos(heading);
      const dy = Math.sin(heading);
      while (this.cartDustAccumulator >= 1) {
        this.cartDustAccumulator -= 1;
        const side = this.rng.chance(0.5) ? -1 : 1;
        const back = 27 + this.rng.range(-4, 8);
        const lateral = side * (13 + this.rng.range(-3, 4));
        const px = drivingCart.x - dx * back - dy * lateral;
        const py = drivingCart.y - dy * back + dx * lateral + 5;
        const surf = this.world.surfaceAt(drivingCart.x, drivingCart.y);
        const color = DUST_COLORS[surf.kind] ?? '#d9c292';
        this.spawnDust(px, py, {
          vx: -dx * 20 + this.rng.range(-10, 10), vy: -dy * 20 + this.rng.range(-8, 5),
          size: this.rng.range(5, 10), grow: this.rng.range(22, 36), life: this.rng.range(0.65, 1.35),
          color, alpha: 0.24 + Math.min(0.12, Math.abs(drivingCart.speed) / 2600),
        });
      }
    } else {
      this.cartDustAccumulator = Math.min(this.cartDustAccumulator, 0.5);
    }

    if (!drivingCart && player.moveAmount > 0.22 && !player.hidden) {
      const speed = Math.hypot(player.vx ?? 0, player.vy ?? 0);
      if (speed > 70) {
        this.playerDustTimer += dt * (speed / 145);
        if (this.playerDustTimer > 0.12) {
          this.playerDustTimer = 0;
          const surf = this.world.surfaceAt(player.x, player.y);
          const color = DUST_COLORS[surf.kind] ?? '#d2c59f';
          const backAngle = (player.facingAngle ?? 0) + Math.PI;
          this.spawnDust(player.x + Math.cos(backAngle) * 8, player.y + 3, {
            vx: Math.cos(backAngle) * (12 + speed * 0.04),
            vy: Math.sin(backAngle) * (8 + speed * 0.03) - 3,
            size: player.sprinting ? 4.6 : 3.4,
            grow: player.sprinting ? 19 : 14,
            life: player.sprinting ? 0.68 : 0.5,
            color,
            alpha: player.sprinting ? 0.28 : 0.2,
          });
        }
      }
    } else {
      this.playerDustTimer = 0;
    }
  }

  update(dt, game) {
    const frozen = Boolean(game.state.shot);
    const canRoutine = !frozen && (game.state.mode === 'playing' || game.state.mode === 'title');
    const npcs = this.npcs;
    if (canRoutine) {
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        if (npc.mode === 'pause') {
          npc.pauseTimer -= dt;
          npc.moveAmount = lerp(npc.moveAmount, 0, 1 - Math.exp(-dt * 8));
          if (npc.pauseTimer <= 0 && npc.waypoints.length > 1) {
            npc.mode = 'walk';
            npc.waypointIndex = (npc.waypointIndex + 1) % npc.waypoints.length;
          }
        } else {
          const target = npc.waypoints[npc.waypointIndex];
          const dx = target.x - npc.x;
          const dy = target.y - npc.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 5) {
            npc.mode = 'pause';
            npc.pauseTimer = npc.def.pauseMin + this.rng() * (npc.def.pauseMax - npc.def.pauseMin);
            npc.moveAmount = 0;
          } else {
            const desired = Math.atan2(dy, dx);
            npc.facingAngle = lerpAngle(npc.facingAngle, desired, 1 - Math.exp(-dt * 9));
            const step = Math.min(dist, npc.speed * dt);
            npc.x += (dx / dist) * step;
            npc.y += (dy / dist) * step;
            npc.walkPhase += dt * (npc.speed / 5.2);
            npc.moveAmount = lerp(npc.moveAmount, clamp(npc.speed / 24, 0.7, 1), 1 - Math.exp(-dt * 9));
            npc.facing = facingFromAngle(npc.facingAngle);
          }
        }
      }
    }

    // Dust pebbles keep their physics even when shot scenes are frozen in place.
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const p = this.dust[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.dust.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-dt * 2.2);
      p.vy *= Math.exp(-dt * 2.2);
      p.vy -= dt * 2.5;
    }
    this._emitDust(game, dt);

    // Sync collectibles and lambs with progress state.
    if (game.state.shards) {
      for (let i = 0; i < this.shards.length; i++) this.shards[i].collected = game.state.shards.has(this.shards[i].id);
    }
    if (game.state.side?.sheep?.found) {
      for (let i = 0; i < this.sheep.length; i++) {
        const sheep = this.sheep[i];
        if (sheep.lost) sheep.rescued = game.state.side.sheep.found.has(sheep.id);
      }
    }
  }

  _syncAmbient(game, time) {
    const state = game.state;
    // Boats and ducks glide on analytic loops so water life never piles up.
    for (let i = 0; i < this.boats.length; i++) {
      const boat = this.boats[i];
      if (state.shot === 'cart' || state.shot === 'cover' || state.shot === 'night' || state.mode === 'title') {
        boat.x = boat.homeX + Math.sin(time * 0.22 + boat.phase) * 10;
        boat.y = boat.homeY + Math.cos(time * 0.27 + boat.phase * 1.3) * 6;
      } else {
        boat.x = lerp(boat.x, boat.homeX + Math.sin(time * 0.22 + boat.phase) * 10, 0.1);
        boat.y = lerp(boat.y, boat.homeY + Math.cos(time * 0.27 + boat.phase * 1.3) * 6, 0.1);
      }
      boat.heading = boat.baseHeading + Math.sin(time * 0.2 + boat.phase) * 0.09;
      boat.sortY = boat.y + 4;
    }
    for (let i = 0; i < this.ducks.length; i++) {
      const duck = this.ducks[i];
      const t = time * duck.speed + duck.phase;
      duck.x = duck.homeX + Math.sin(t) * duck.orbitX;
      duck.y = duck.homeY + Math.cos(t * 1.17) * duck.orbitY;
      duck.heading = Math.atan2(-Math.sin(t * 1.17) * duck.orbitY, Math.cos(t) * duck.orbitX);
    }
    for (let i = 0; i < this.sheep.length; i++) {
      const sheep = this.sheep[i];
      if (sheep.lost && sheep.rescued) continue;
      const ox = sheep.orbitX ?? 17;
      const oy = sheep.orbitY ?? 11;
      const t = time * (sheep.lost ? 0.28 : 0.22) + sheep.phase;
      sheep.x = sheep.homeX + Math.sin(t * 1.1) * ox;
      sheep.y = sheep.homeY + Math.cos(t * 0.9) * oy;
      sheep.heading = Math.atan2(-Math.sin(t * 0.9) * oy, Math.cos(t * 1.1) * ox);
      sheep.walkPhase = time * 2.6 + sheep.phase;
      sheep.moveAmount = 0.16 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.6));
    }
  }

  drawScene(ctx, game, visibleProps, camera, time, lighting) {
    this._syncAmbient(game, time);
    const state = game.state;
    const bounds = camera.viewBounds();
    const margin = 140;
    const drawables = [];

    for (let i = 0; i < visibleProps.length; i++) {
      const prop = visibleProps[i];
      drawables.push({ sortY: prop.sortY, kind: 'prop', ref: prop });
    }
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (npc.x < bounds.left - margin || npc.x > bounds.right + margin || npc.y < bounds.top - margin || npc.y > bounds.bottom + margin) continue;
      drawables.push({ sortY: npc.y, kind: 'npc', ref: npc });
    }
    for (let i = 0; i < this.boats.length; i++) {
      const boat = this.boats[i];
      if (boat.x < bounds.left - margin || boat.x > bounds.right + margin || boat.y < bounds.top - margin || boat.y > bounds.bottom + margin) continue;
      drawables.push({ sortY: boat.sortY, kind: 'boat', ref: boat });
    }
    for (let i = 0; i < this.ducks.length; i++) {
      const duck = this.ducks[i];
      if (duck.x < bounds.left - 60 || duck.x > bounds.right + 60 || duck.y < bounds.top - 60 || duck.y > bounds.bottom + 60) continue;
      drawables.push({ sortY: duck.y, kind: 'duck', ref: duck });
    }
    for (let i = 0; i < this.sheep.length; i++) {
      const sheep = this.sheep[i];
      if (sheep.lost && sheep.rescued) continue;
      if (sheep.x < bounds.left - margin || sheep.x > bounds.right + margin || sheep.y < bounds.top - margin || sheep.y > bounds.bottom + margin) continue;
      drawables.push({ sortY: sheep.y, kind: 'sheep', ref: sheep });
    }
    for (let i = 0; i < this.shards.length; i++) {
      const shard = this.shards[i];
      if (shard.collected) continue;
      if (shard.x < bounds.left - 80 || shard.x > bounds.right + 80 || shard.y < bounds.top - 80 || shard.y > bounds.bottom + 80) continue;
      drawables.push({ sortY: shard.y, kind: 'shard', ref: shard });
    }

    const player = game.player;
    // game.vehicles is the VehicleSystem (carts live in .carts); accept a bare array too for test harnesses.
    const vehicleSource = game.vehicles;
    const vehicles = Array.isArray(vehicleSource) ? vehicleSource : (vehicleSource?.carts ?? []);
    let drivingCart = null;
    for (let i = 0; i < vehicles.length; i++) {
      const cart = vehicles[i];
      if (cart.driving) drivingCart = cart;
      if (cart.x < bounds.left - 180 || cart.x > bounds.right + 180 || cart.y < bounds.top - 180 || cart.y > bounds.bottom + 180) continue;
      drawables.push({ sortY: cart.y + 6 + (cart.sortBoost ?? 0), kind: 'cart', ref: cart });
    }
    if (player && !player.hidden && !drivingCart) {
      drawables.push({ sortY: player.y + 0.5, kind: 'player', ref: player });
    }

    drawables.sort((a, b) => a.sortY - b.sortY);

    const info = { time, lighting, shadow: lighting.shadow, state, world: this.world };
    for (let i = 0; i < drawables.length; i++) {
      const item = drawables[i];
      switch (item.kind) {
        case 'prop': drawProp(ctx, item.ref, info); break;
        case 'npc': drawNpc(ctx, item.ref, info); break;
        case 'player': drawPlayer(ctx, item.ref, info); break;
        case 'cart': drawCart(ctx, item.ref, info); break;
        case 'boat': drawBoat(ctx, item.ref, info); break;
        case 'duck': drawDuck(ctx, item.ref, info); break;
        case 'sheep': drawSheep(ctx, item.ref, info); break;
        case 'shard': drawShard(ctx, item.ref, info); break;
        default: break;
      }
    }

    this.drawDust(ctx, camera);
    this.drawSmoke(ctx, visibleProps, time);
  }

  drawDust(ctx, camera) {
    if (this.dust.length === 0) return;
    const bounds = camera.viewBounds();
    ctx.save();
    for (let i = 0; i < this.dust.length; i++) {
      const p = this.dust[i];
      if (p.x < bounds.left - 60 || p.x > bounds.right + 60 || p.y < bounds.top - 60 || p.y > bounds.bottom + 60) continue;
      const t = clamp(p.life / p.maxLife, 0, 1);
      const grow = (1 - t) * p.grow;
      const alpha = p.alpha * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.5) * (0.35 + t * 0.65);
      ctx.fillStyle = rgba(p.color, alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + grow, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba('#fff4d4', alpha * 0.36);
      ctx.beginPath();
      ctx.arc(p.x - (p.size + grow) * 0.16, p.y - (p.size + grow) * 0.18, (p.size + grow) * 0.58, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSmoke(ctx, visibleProps, time) {
    // Keep emitter lookup cheap by deriving chimney positions directly from visible buildings.
    ctx.save();
    for (let i = 0; i < visibleProps.length; i++) {
      const prop = visibleProps[i];
      if ((prop.type !== 'house' && prop.type !== 'clockhouse') || prop.chimney === false) continue;
      const w = prop.w ?? 110;
      const h = prop.h ?? 90;
      const wallH = h * 0.54;
      const roofH = h * 0.6;
      const baseX = prop.x + w * 0.23;
      const baseY = prop.y - wallH - roofH * 0.9 - 23;
      const phase = ((prop.seed ?? 1) % 1000) / 1000;
      for (let k = 0; k < 5; k++) {
        const age = (time * 0.115 + k * 0.2 + phase) % 1;
        const rise = age * (56 + (prop.type === 'clockhouse' ? 16 : 0));
        const px = baseX + Math.sin(age * 7 + phase * 13) * (3 + age * 8) + age * 28;
        const py = baseY - rise + Math.sin(age * 9 + k) * 3;
        const radius = 4 + age * 14;
        const fadeIn = age < 0.12 ? age / 0.12 : 1;
        const alpha = fadeIn * (1 - age) * 0.28;
        drawGlow(ctx, px, py, radius, '#fff5e0', alpha);
      }
    }
    ctx.restore();
  }

  drawBirds(ctx, game, camera, time, lighting) {
    const bounds = camera.viewBounds();
    ctx.save();
    for (let fi = 0; fi < this.birds.length; fi++) {
      const flock = this.birds[fi];
      const t = time * 0.05 + flock.phase;
      const cx = flock.x + Math.cos(t) * flock.spread * 1.8;
      const cy = flock.y + Math.sin(t * 0.8) * flock.spread * 0.75;
      const dir = flock.dir + Math.sin(time * 0.11 + fi) * 0.28;
      const dx = Math.cos(dir);
      const dy = Math.sin(dir);
      for (let i = 0; i < flock.members.length; i++) {
        const m = flock.members[i];
        const bob = Math.sin(time * 0.8 + i) * 5 + m.drift * 6;
        const bx = cx - dx * m.back - dy * (m.lateral + bob);
        const by = cy - dy * m.back + dx * (m.lateral + bob) - 26;
        if (bx < bounds.left - 80 || bx > bounds.right + 80 || by < bounds.top - 80 || by > bounds.bottom + 80) continue;
        drawBird(ctx, { x: bx, y: by, heading: dir + Math.sin(time * 0.7 + i) * 0.14, phase: time * 8.5 + m.wingPhase, size: m.size, color: m.color }, { time });
      }
    }
    ctx.restore();
  }
}
