// Smooth follow camera with velocity lookahead, clamped bounds and wheel-controlled zoom.

import { ZOOM } from './config.js';
import { clamp, lerp } from './rng.js';

export class Camera {
  constructor(width, height) {
    this.x = 1500;
    this.y = 1500;
    this.zoom = ZOOM.default;
    this.targetZoom = ZOOM.default;
    this.lookX = 0;
    this.lookY = 0;
    this.fixed = false;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.time = 0;
    this.width = width;
    this.height = height;
  }

  setViewport(width, height) {
    this.width = width;
    this.height = height;
  }

  snap(x, y, zoom = this.zoom) {
    this.x = x;
    this.y = y;
    this.zoom = clamp(zoom, ZOOM.min, ZOOM.max);
    this.targetZoom = this.zoom;
    this.fixed = true;
    this.lookX = 0;
    this.lookY = 0;
  }

  follow() {
    this.fixed = false;
    this.x = this.x;
  }

  zoomAt(delta) {
    const factor = Math.exp(-delta * 0.00125);
    this.targetZoom = clamp(this.targetZoom * factor, ZOOM.min, ZOOM.max);
  }

  update(dt, focus, velocity = { x: 0, y: 0 }, world = null, options = {}) {
    this.time += dt;
    const zoomRate = options.zoomImmediate ? 1 : 1 - Math.exp(-dt * 9.5);
    if (!this.fixed) this.zoom = lerp(this.zoom, this.targetZoom, zoomRate);
    else this.zoom = this.targetZoom;

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.4);
      const strength = this.shake * 6;
      this.shakeX = Math.sin(this.time * 47) * strength;
      this.shakeY = Math.cos(this.time * 39) * strength;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.fixed || !focus) return;

    const leadX = clamp(velocity.x * 0.24, -132, 132);
    const leadY = clamp(velocity.y * 0.2, -96, 96);
    const followRate = 1 - Math.exp(-dt * (options.followRate ?? 4.6));
    const leadRate = 1 - Math.exp(-dt * 2.6);
    this.lookX = lerp(this.lookX, leadX, leadRate);
    this.lookY = lerp(this.lookY, leadY, leadRate);
    let desiredX = focus.x + this.lookX;
    let desiredY = focus.y - 16 + this.lookY;

    if (world) {
      const halfW = this.width / (2 * this.zoom);
      const halfH = this.height / (2 * this.zoom);
      if (world.width > halfW * 2) desiredX = clamp(desiredX, halfW, world.width - halfW);
      if (world.height > halfH * 2) desiredY = clamp(desiredY, halfH, world.height - halfH);
    }
    this.x = lerp(this.x, desiredX, followRate);
    this.y = lerp(this.y, desiredY, followRate);
  }

  viewBounds(width = this.width, height = this.height) {
    const halfW = width / (2 * this.zoom);
    const halfH = height / (2 * this.zoom);
    return {
      left: this.x - halfW,
      right: this.x + halfW,
      top: this.y - halfH,
      bottom: this.y + halfH,
      width: halfW * 2,
      height: halfH * 2,
    };
  }

  worldToScreen(x, y, width = this.width, height = this.height) {
    return {
      x: (x - this.x) * this.zoom + width / 2 + this.shakeX,
      y: (y - this.y) * this.zoom + height / 2 + this.shakeY,
    };
  }

  screenToWorld(x, y, width = this.width, height = this.height) {
    return {
      x: (x - width / 2 - this.shakeX) / this.zoom + this.x,
      y: (y - height / 2 - this.shakeY) / this.zoom + this.y,
    };
  }

  applyWorldTransform(ctx, width = this.width, height = this.height) {
    ctx.translate(width / 2 + this.shakeX, height / 2 + this.shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  isVisible(x, y, margin = 80) {
    return (
      x > this.x - this.width / (2 * this.zoom) - margin &&
      x < this.x + this.width / (2 * this.zoom) + margin &&
      y > this.y - this.height / (2 * this.zoom) - margin &&
      y < this.y + this.height / (2 * this.zoom) + margin
    );
  }
}
