// Sail-cart fleet and driving physics: weighted steering, lateral drift, strong road bonuses and safe mounting.

import { CART_SPAWNS } from './world-data.js';
import { MOVE, INTERACT } from './config.js';
import { clamp, lerp, lerpAngle, TAU } from './rng.js';
import { facingFromAngle } from './sprites.js';
import { refreshRoute, showBanner } from './quests.js';

export class VehicleSystem {
  constructor(world, seed = 1) {
    this.world = world;
    this.seed = seed;
    this.carts = CART_SPAWNS.map((spawn, index) => ({
      ...spawn,
      spawnX: spawn.x,
      spawnY: spawn.y,
      spawnHeading: spawn.heading,
      scale: 1.0,
      speed: 0,
      vx: 0,
      vy: 0,
      throttle: 0,
      steering: 0,
      slip: 0,
      driving: false,
      occupied: false,
      sailOpen: 0.34,
      sailPhase: index * 1.7 + 0.4,
      bouncePhase: index * 1.13,
      wheelAngle: index * 2.2,
      radius: MOVE.cartRadius,
      lastSurface: 'grass',
      roadBonus: 0,
      topSpeed: MOVE.cartMaxSpeed,
    }));
  }

  resetCarts() {
    for (const cart of this.carts) {
      cart.x = cart.spawnX;
      cart.y = cart.spawnY;
      cart.heading = cart.spawnHeading;
      cart.speed = 0;
      cart.vx = 0;
      cart.vy = 0;
      cart.throttle = 0;
      cart.steering = 0;
      cart.slip = 0;
      cart.driving = false;
      cart.occupied = false;
      cart.sailOpen = 0.34;
      cart.roadBonus = 0;
      cart.topSpeed = MOVE.cartMaxSpeed;
    }
  }

  getDriving() {
    return this.carts.find((cart) => cart.driving) ?? null;
  }

  nearest(x, y, maxDistance = INTERACT.cart) {
    let best = null;
    let bestDist = maxDistance;
    for (const cart of this.carts) {
      if (cart.driving) continue;
      const d = Math.hypot(cart.x - x, cart.y - y);
      if (d < bestDist) {
        best = cart;
        bestDist = d;
      }
    }
    return best;
  }

  board(game, cart) {
    if (!cart || cart.driving) return false;
    const player = game.player;
    cart.driving = true;
    cart.occupied = true;
    cart.speed = Math.max(0, cart.speed);
    cart.sailOpen = 0.72;
    player.drivingCart = cart;
    player.hidden = true;
    player.x = cart.x;
    player.y = cart.y;
    player.vx = cart.vx ?? 0;
    player.vy = cart.vy ?? 0;
    player.facingAngle = cart.heading;
    player.facing = facingFromAngle(cart.heading);
    player.sprinting = false;
    player.moveAmount = 0;
    game.camera.shake = Math.max(game.camera.shake, 0.1);
    game.audio?.cartStart?.();
    refreshRoute(game, true);
    return true;
  }

  boardNearest(game) {
    if (this.getDriving()) return null;
    const player = game.player;
    const cart = this.nearest(player.x, player.y, INTERACT.cart + 10);
    if (!cart) return null;
    this.board(game, cart);
    return cart;
  }

  leave(game) {
    const cart = this.getDriving();
    if (!cart) return false;
    const player = game.player;
    const sideLeft = { x: -Math.sin(cart.heading), y: Math.cos(cart.heading) };
    const sideRight = { x: Math.sin(cart.heading), y: -Math.cos(cart.heading) };
    const back = { x: -Math.cos(cart.heading), y: -Math.sin(cart.heading) };
    const front = { x: Math.cos(cart.heading), y: Math.sin(cart.heading) };
    const candidates = [
      { x: cart.x + sideLeft.x * 54, y: cart.y + sideLeft.y * 54 },
      { x: cart.x + sideRight.x * 54, y: cart.y + sideRight.y * 54 },
      { x: cart.x + back.x * 64, y: cart.y + back.y * 64 },
      { x: cart.x + front.x * 64, y: cart.y + front.y * 64 },
      { x: cart.x + (sideLeft.x * 0.72 + back.x * 0.72) * 62, y: cart.y + (sideLeft.y * 0.72 + back.y * 0.72) * 62 },
      { x: cart.x + (sideRight.x * 0.72 + back.x * 0.72) * 62, y: cart.y + (sideRight.y * 0.72 + back.y * 0.72) * 62 },
      { x: cart.x + (sideRight.x * 0.72 + front.x * 0.72) * 62, y: cart.y + (sideRight.y * 0.72 + front.y * 0.72) * 62 },
    ];
    let spot = { x: cart.x, y: cart.y };
    for (const candidate of candidates) {
      if (!this.world.collides(candidate.x, candidate.y, 16, { cart: false })) {
        spot = candidate;
        break;
      }
    }
    cart.driving = false;
    cart.occupied = false;
    cart.speed = 0;
    cart.vx = 0;
    cart.vy = 0;
    cart.throttle = 0;
    cart.sailing = 0;
    cart.sailOpen = 0.34;
    player.drivingCart = null;
    player.hidden = false;
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.facingAngle = cart.heading + Math.PI * 0.5;
    player.facing = facingFromAngle(player.facingAngle);
    player.walkPhase = 0;
    player.moveAmount = 0;
    game.audio?.cartStop?.();
    refreshRoute(game, true);
    return true;
  }

  toggle(game) {
    if (this.getDriving()) return { action: 'left', cart: this.getDriving(), ok: this.leave(game) };
    const cart = this.boardNearest(game);
    return { action: cart ? 'boarded' : 'none', cart, ok: Boolean(cart) };
  }

  update(dt, input, game) {
    const state = game.state;
    const controlsLocked = Boolean(game.dialogue?.active) || state.mode !== 'playing' || Boolean(state.shot);
    for (let i = 0; i < this.carts.length; i++) {
      const cart = this.carts[i];
      if (!cart.driving) {
        cart.speed *= Math.exp(-dt * 6);
        if (Math.abs(cart.speed) < 0.5) cart.speed = 0;
        cart.sailOpen = lerp(cart.sailOpen, 0.34, 1 - Math.exp(-dt * 3.5));
        cart.sailPhase += dt * 1.8;
        cart.wheelAngle += dt * 0.2;
        continue;
      }
      const axis = controlsLocked ? { x: 0, y: 0 } : input.axis();
      const throttle = clamp(-axis.y, -1, 1);
      const steering = clamp(axis.x, -1, 1);
      const windAssist = !controlsLocked && input.sprinting ? 1.11 : 1;
      cart.throttle = lerp(cart.throttle, throttle, 1 - Math.exp(-dt * 9));
      cart.steering = lerp(cart.steering, steering, 1 - Math.exp(-dt * 7.5));

      const surface = this.world.surfaceAt(cart.x, cart.y);
      cart.lastSurface = surface.kind;
      const roadKind = surface.kind === 'road' || surface.kind === 'bridge';
      const passKind = surface.kind === 'pass';
      let maxForward = MOVE.cartMaxSpeed;
      let maxReverse = MOVE.cartMaxReverse;
      if (roadKind) maxForward = MOVE.cartRoadMaxSpeed;
      else if (passKind) maxForward = 355;
      else maxForward = Math.max(150, MOVE.cartMaxSpeed * surface.speed);
      if (state.litBeacons?.has('gildermill') && roadKind) maxForward *= 1.045;
      maxForward *= windAssist;
      const roadBonus = roadKind ? 1 : 0;
      cart.roadBonus = lerp(cart.roadBonus, roadBonus, 1 - Math.exp(-dt * 5));
      cart.topSpeed = maxForward;

      if (throttle > 0.02) {
        const accel = MOVE.cartAccel * (roadKind ? 1.28 : 1.0) * throttle;
        cart.speed += accel * dt;
      } else if (throttle < -0.02) {
        if (cart.speed > 8) {
          cart.speed = Math.max(0, cart.speed - 520 * Math.abs(throttle) * dt);
        } else {
          cart.speed -= MOVE.cartReverseAccel * Math.abs(throttle) * dt;
        }
      } else {
        const drag = roadKind ? MOVE.cartRoadDrag : MOVE.cartDrag;
        cart.speed *= Math.exp(-dt * drag);
        if (Math.abs(cart.speed) < 1.5) cart.speed = 0;
      }
      if (!controlsLocked && input.brake) cart.speed *= Math.exp(-dt * 5.2);
      cart.speed = clamp(cart.speed, -maxReverse, maxForward);

      const speedAbs = Math.abs(cart.speed);
      const speedRatio = clamp(speedAbs / MOVE.cartRoadMaxSpeed, 0, 1);
      const reverseSign = cart.speed < -4 ? -1 : 1;
      const steerAuthority = (0.28 + clamp(speedAbs / 180, 0, 1) * 0.72) * (1 - speedRatio * 0.26);
      const turnRate = MOVE.cartSteer * steerAuthority * (roadKind ? 1.08 : 0.86);
      const desiredTurn = cart.steering * turnRate * reverseSign;
      cart.heading += desiredTurn * dt * (controlsLocked ? 0 : 1);
      cart.heading = ((cart.heading + Math.PI) % TAU + TAU) % TAU - Math.PI;
      cart.slip = lerp(cart.slip, clamp(cart.steering * speedRatio * 0.34, -0.34, 0.34), 1 - Math.exp(-dt * 5.5));

      const moveAngle = cart.heading - cart.slip * (cart.speed >= 0 ? 1 : -1);
      const desiredVx = Math.cos(moveAngle) * cart.speed;
      const desiredVy = Math.sin(moveAngle) * cart.speed;
      const grip = roadKind ? 4.15 : surface.kind === 'mud' ? 1.9 : 2.65;
      const gripBlend = 1 - Math.exp(-dt * grip);
      cart.vx = lerp(cart.vx ?? desiredVx, desiredVx, gripBlend);
      cart.vy = lerp(cart.vy ?? desiredVy, desiredVy, gripBlend);

      const beforeX = cart.x;
      const beforeY = cart.y;
      const moved = this.world.moveCircle(cart.x, cart.y, cart.vx * dt, cart.vy * dt, cart.radius, { cart: true });
      cart.x = moved.x;
      cart.y = moved.y;
      if (moved.hitX) {
        cart.vx *= -0.08;
        cart.speed *= 0.42;
        game.camera.shake = Math.max(game.camera.shake, 0.22);
      }
      if (moved.hitY) {
        cart.vy *= -0.08;
        cart.speed *= 0.42;
        game.camera.shake = Math.max(game.camera.shake, 0.22);
      }
      const actualSpeed = Math.hypot(cart.x - beforeX, cart.y - beforeY) / Math.max(dt, 0.0001);
      if (actualSpeed > 12) {
        state.stats.cartDistance += actualSpeed * dt;
        state.stats.distance += actualSpeed * dt;
      }

      cart.wheelAngle += cart.speed * dt * 0.085;
      cart.sailPhase += dt * (3.8 + speedRatio * 9.5);
      cart.bouncePhase += dt * (3.2 + speedRatio * 4.6);
      const targetSail = throttle > 0.05 ? 0.98 + speedRatio * 0.04 : throttle < -0.05 ? 0.5 : 0.82;
      cart.sailOpen = lerp(cart.sailOpen, targetSail, 1 - Math.exp(-dt * 4.2));

      const player = game.player;
      player.drivingCart = cart;
      player.hidden = true;
      player.x = cart.x;
      player.y = cart.y;
      player.vx = cart.vx;
      player.vy = cart.vy;
      player.facingAngle = cart.heading;
      player.facing = facingFromAngle(cart.heading);
      player.moveAmount = 0;
      player.sprinting = false;
      game.audio?.setCart?.(actualSpeed, roadKind, surface.kind);
    }
    if (!this.getDriving()) game.audio?.setCart?.(0, false, 'grass');
  }

  speedKmh(cart) {
    if (!cart) return 0;
    return Math.min(38, Math.round(Math.abs(cart.speed) * 0.105));
  }

  surfaceBonus(cart) {
    return Math.round((cart?.roadBonus ?? 0) * 86);
  }
}
