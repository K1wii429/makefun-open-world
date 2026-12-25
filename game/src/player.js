// On-foot keeper controller: weighty acceleration, sprint stamina, terrain effects and animated strides.

import { MOVE } from './config.js';
import { clamp, lerp, lerpAngle, TAU } from './rng.js';
import { facingFromAngle } from './sprites.js';

export class Player {
  constructor(world, spawn = { x: 1290, y: 1698, facing: 0.35 }) {
    this.world = world;
    this.radius = MOVE.playerRadius;
    this.x = spawn.x;
    this.y = spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.spawn = { ...spawn };
    this.facingAngle = spawn.facing ?? 0;
    this.facing = facingFromAngle(this.facingAngle);
    this.walkPhase = 0;
    this.moveAmount = 0;
    this.sprinting = false;
    this.exhausted = false;
    this.staminaMax = MOVE.staminaMax;
    this.stamina = MOVE.staminaMax;
    this.hidden = false;
    this.drivingCart = null;
    this.surface = { kind: 'grass', speed: 1, label: 'Town meadow' };
    this.inMud = false;
    this.inCold = false;
    this.stepDistance = 0;
    this.bobSeed = 0;
    this.lastMoved = 0;
    this.bumpCooldown = 0;
  }

  reset(x = this.spawn.x, y = this.spawn.y, facing = this.spawn.facing ?? 0) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facingAngle = facing;
    this.facing = facingFromAngle(facing);
    this.walkPhase = 0;
    this.moveAmount = 0;
    this.sprinting = false;
    this.exhausted = false;
    this.stamina = this.staminaMax;
    this.hidden = false;
    this.drivingCart = null;
    this.surface = this.world.surfaceAt(x, y);
    this.inMud = this.world.mudAt(x, y);
    this.inCold = this.world.coldAt(x, y);
  }

  fullStamina() {
    this.stamina = this.staminaMax;
    this.exhausted = false;
  }

  update(dt, input, game) {
    const state = game.state;
    const dialogueOpen = Boolean(game.dialogue?.active);
    const controlsLocked = dialogueOpen || state.mode !== 'playing' || Boolean(state.shot) || this.hidden;
    const axis = controlsLocked ? { x: 0, y: 0 } : input.axis();
    const axisLen = Math.hypot(axis.x, axis.y);
    const movingIntent = axisLen > 0.08;
    const surface = this.world.surfaceAt(this.x, this.y);
    this.surface = surface;
    this.inMud = surface.kind === 'mud' || this.world.mudAt(this.x, this.y);
    this.inCold = this.world.coldAt(this.x, this.y);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);

    const coldWard = state.litBeacons?.has('frostcap') ? 0.62 : 1;
    const coldExposure = this.inCold ? coldWard : 0;
    const canSprint = movingIntent && input.sprinting && !this.exhausted && this.stamina > MOVE.staminaSprintMin;
    this.sprinting = canSprint;
    let maxSpeed = (canSprint ? MOVE.sprintSpeed : MOVE.walkSpeed) * surface.speed;
    if (this.inMud) maxSpeed *= 0.96;
    if (this.inCold && !canSprint) maxSpeed *= 0.92;

    if (movingIntent) {
      const len = Math.max(1, axisLen);
      const dirX = axis.x / len;
      const dirY = axis.y / len;
      const desiredAngle = Math.atan2(dirY, dirX);
      this.facingAngle = lerpAngle(this.facingAngle, desiredAngle, 1 - Math.exp(-dt * MOVE.turnResponse));
      this.facing = facingFromAngle(this.facingAngle);

      const targetVx = dirX * maxSpeed;
      const targetVy = dirY * maxSpeed;
      const accel = MOVE.acceleration * (this.inMud ? 0.76 : this.inCold ? 0.86 : 1) * (canSprint ? 1.08 : 1);
      const dvx = targetVx - this.vx;
      const dvy = targetVy - this.vy;
      const dvLen = Math.hypot(dvx, dvy);
      const maxDelta = accel * dt;
      if (dvLen > maxDelta) {
        this.vx += (dvx / dvLen) * maxDelta;
        this.vy += (dvy / dvLen) * maxDelta;
      } else {
        this.vx = targetVx;
        this.vy = targetVy;
      }
    } else {
      const drag = Math.exp(-dt * MOVE.friction);
      this.vx *= drag;
      this.vy *= drag;
      if (Math.abs(this.vx) < 1.2) this.vx = 0;
      if (Math.abs(this.vy) < 1.2) this.vy = 0;
    }

    const previousX = this.x;
    const previousY = this.y;
    const moved = this.world.moveCircle(this.x, this.y, this.vx * dt, this.vy * dt, this.radius, { cart: false });
    this.x = moved.x;
    this.y = moved.y;
    if (moved.hitX) this.vx *= 0.12;
    if (moved.hitY) this.vy *= 0.12;
    if ((moved.hitX || moved.hitY) && this.bumpCooldown <= 0) {
      this.bumpCooldown = 0.35;
      game.camera.shake = Math.max(game.camera.shake ?? 0, 0.06);
    }

    const actualSpeed = Math.hypot(this.x - previousX, this.y - previousY) / Math.max(dt, 0.0001);
    const planarSpeed = Math.hypot(this.vx, this.vy);
    const strideSpeed = Math.min(planarSpeed, actualSpeed + 24);
    if (strideSpeed > 8) {
      this.walkPhase += dt * (3.6 + strideSpeed * 0.057);
      this.lastMoved = state.elapsed;
    }
    const targetMove = clamp(planarSpeed / Math.max(72, MOVE.walkSpeed * surface.speed), 0, 1.25);
    this.moveAmount = lerp(this.moveAmount, targetMove, 1 - Math.exp(-dt * (targetMove > this.moveAmount ? 12 : 8)));
    if (this.moveAmount < 0.015) this.moveAmount = 0;

    if (this.sprinting && movingIntent) {
      const drain = MOVE.staminaDrain + coldExposure * MOVE.coldDrain;
      this.stamina = Math.max(0, this.stamina - drain * dt);
      if (this.stamina <= 0.5) {
        this.exhausted = true;
        this.sprinting = false;
      }
    } else {
      let regen = MOVE.staminaRegen;
      if (this.inCold && movingIntent) regen -= MOVE.coldDrain * 0.48 * coldWard;
      if (this.inMud) regen -= 4;
      this.stamina = clamp(this.stamina + Math.max(2.5, regen) * dt, 0, this.staminaMax);
      if (this.exhausted && this.stamina >= 22) this.exhausted = false;
    }

    if (!controlsLocked) {
      state.stats.distance += Math.min(actualSpeed * dt, 40);
    }

    this.stepDistance += actualSpeed * dt;
    const stepGap = this.sprinting ? 54 : 39;
    if (!controlsLocked && this.stepDistance >= stepGap && actualSpeed > 44) {
      this.stepDistance = 0;
      game.audio?.footstep?.(surface.kind, this.sprinting);
    }
  }

  applyPose(x, y, facingAngle = 0, options = {}) {
    this.x = x;
    this.y = y;
    this.vx = options.vx ?? 0;
    this.vy = options.vy ?? 0;
    this.facingAngle = facingAngle;
    this.facing = facingFromAngle(facingAngle);
    this.walkPhase = options.walkPhase ?? this.walkPhase;
    this.moveAmount = options.moveAmount ?? this.moveAmount;
    this.sprinting = Boolean(options.sprinting);
    this.stamina = options.stamina ?? this.stamina;
    this.hidden = Boolean(options.hidden);
    this.surface = this.world.surfaceAt(x, y);
    this.inMud = this.world.mudAt(x, y);
    this.inCold = this.world.coldAt(x, y);
  }
}
