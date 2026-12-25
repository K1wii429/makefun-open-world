// Cheap, painterly atmosphere: drifting cloud shadows, mistpine rain/splashes and region-tinted air motes.

import { makeRng, clamp, lerp, TAU, hash2, smoothstep } from './rng.js';
import { PARTICLE_COLORS } from './config.js';

const CLOUD_COUNT = 15;
const RAIN_COUNT = 130;
const MOTE_COUNT = 54;

// One pre-baked soft shadow blob reused by every cloud so the per-frame pass never builds gradients.
let cloudShadowSprite;
function cloudShadowBlob() {
  if (cloudShadowSprite !== undefined) return cloudShadowSprite;
  if (typeof document === 'undefined') {
    cloudShadowSprite = null;
    return null;
  }
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g || typeof g.createRadialGradient !== 'function') {
    cloudShadowSprite = null;
    return null;
  }
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(17, 37, 43, 1)');
  grad.addColorStop(0.55, 'rgba(17, 37, 43, 0.68)');
  grad.addColorStop(1, 'rgba(17, 37, 43, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  cloudShadowSprite = canvas;
  return canvas;
}

export class Weather {
  constructor(world, seed = 1) {
    this.world = world;
    this.seed = seed;
    this.time = 0;
    this.rng = makeRng((seed * 4507 + 73) >>> 0);
    this.intensity = 0;
    this.splashes = [];
    this.splashAccumulator = 0;
    this.clouds = [];
    const cloudRng = makeRng((seed * 1217 + 99) >>> 0);
    for (let i = 0; i < CLOUD_COUNT; i++) {
      this.clouds.push({
        x: cloudRng.range(-250, world.width + 250),
        y: cloudRng.range(240, world.height - 220),
        rx: cloudRng.range(240, 480),
        ry: cloudRng.range(105, 205),
        speed: cloudRng.range(7, 17),
        phase: cloudRng.angle(),
        alpha: cloudRng.range(0.62, 1),
        lobe: cloudRng.angle(),
      });
    }
    this.rain = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rain.push({
        u: hash2(i, 11, 7),
        v: hash2(i, 23, 5),
        len: 13 + hash2(i, 31, 3) * 18,
        speed: 0.95 + hash2(i, 41, 2) * 0.55,
        alpha: 0.25 + hash2(i, 57, 4) * 0.32,
        drift: (hash2(i, 63, 8) - 0.5) * 0.09,
      });
    }
    this.motes = [];
    for (let i = 0; i < MOTE_COUNT; i++) {
      this.motes.push({
        u: hash2(i, 71, 4),
        v: hash2(i, 83, 6),
        phase: hash2(i, 97, 2) * TAU,
        size: 1.3 + hash2(i, 103, 5) * 2.1,
        kind: i % 7 === 0 ? 'petal' : i % 11 === 0 ? 'leaf' : 'pollen',
        color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
        driftX: (hash2(i, 113, 3) - 0.25) * 22,
        driftY: 4 + hash2(i, 127, 4) * 14,
        wobble: 0.8 + hash2(i, 131, 5) * 1.8,
      });
    }
  }

  _forestRainFactor(camera, game) {
    const focusRegion = game?.world?.regionAt(game.player.x, game.player.y).id;
    const cameraRegion = this.world.regionAt(camera.x, camera.y).id;
    if (focusRegion === 'mistpine' || cameraRegion === 'mistpine') return 0.86;
    const distToForest = Math.hypot(camera.x - 3090, camera.y - 2270);
    return smoothstep(1000, 780, distToForest) * 0.28;
  }

  update(dt, game, camera) {
    this.time += dt;
    const target = this._forestRainFactor(camera, game);
    this.intensity = lerp(this.intensity, target, 1 - Math.exp(-dt * 1.8));
    if (this.intensity > 0.08) {
      this.splashAccumulator += dt * (22 + this.intensity * 28);
      const bounds = camera.viewBounds();
      while (this.splashAccumulator >= 1) {
        this.splashAccumulator -= 1;
        const x = bounds.left + this.rng() * bounds.width;
        const y = bounds.top + this.rng() * bounds.height;
        const water = this.world.waterAt(x, y, 0);
        this.splashes.push({
          x, y, water,
          life: 0.42 + this.rng() * 0.26,
          maxLife: 0.68,
          size: 3.5 + this.rng() * 4.5,
        });
      }
    } else {
      this.splashAccumulator = 0;
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const splash = this.splashes[i];
      splash.life -= dt;
      if (splash.life <= 0) this.splashes.splice(i, 1);
    }
    if (this.splashes.length > 110) this.splashes.splice(0, this.splashes.length - 110);
  }

  drawCloudShadows(ctx, camera, time, lighting) {
    const bounds = camera.viewBounds();
    const alphaBase = lighting.isNight ? 0.09 : 0.095 + lighting.warm * 0.06;
    const blob = cloudShadowBlob();
    ctx.save();
    for (let i = 0; i < this.clouds.length; i++) {
      const cloud = this.clouds[i];
      const span = this.world.width + 620;
      const x = ((cloud.x + time * cloud.speed + 310) % span + span) % span - 310;
      const y = cloud.y + Math.sin(time * 0.07 + cloud.phase) * 34;
      if (x + cloud.rx < bounds.left || x - cloud.rx > bounds.right || y + cloud.ry < bounds.top || y - cloud.ry > bounds.bottom) continue;
      const alpha = alphaBase * cloud.alpha;
      const rx = cloud.rx;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(cloud.lobe);
      ctx.scale(1, cloud.ry / cloud.rx);
      if (blob) {
        ctx.globalAlpha = alpha;
        const r1 = rx * 0.78;
        const r2 = rx * 0.66;
        ctx.drawImage(blob, -rx * 0.25 - r1, -r1, r1 * 2, r1 * 2);
        ctx.drawImage(blob, rx * 0.22 - r2, cloud.ry * 0.12 - r2, r2 * 2, r2 * 2);
      } else {
        const grad = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
        grad.addColorStop(0, `rgba(17, 37, 43, ${alpha})`);
        grad.addColorStop(0.55, `rgba(17, 37, 43, ${alpha * 0.68})`);
        grad.addColorStop(1, 'rgba(17, 37, 43, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(-rx * 0.25, 0, rx * 0.78, 0, TAU);
        ctx.arc(rx * 0.22, cloud.ry * 0.12, rx * 0.66, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawRain(ctx, camera, w, h, time) {
    if (this.intensity <= 0.025) return;
    const intensity = this.intensity;
    ctx.save();
    // Lightning-free, soft veil.
    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, `rgba(174, 208, 215, ${0.09 * intensity})`);
    veil.addColorStop(0.6, `rgba(150, 191, 198, ${0.035 * intensity})`);
    veil.addColorStop(1, 'rgba(140, 184, 188, 0)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);

    ctx.lineCap = 'round';
    for (let i = 0; i < this.rain.length; i++) {
      const drop = this.rain[i];
      const x = ((drop.u + time * drop.drift * 0.8) % 1 + 1) % 1 * (w + 80) - 40;
      const y = ((drop.v + time * drop.speed) % 1 + 1) % 1 * (h + 50) - 25;
      const len = drop.len;
      ctx.strokeStyle = `rgba(214, 237, 242, ${drop.alpha * intensity})`;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.3, y + len);
      ctx.stroke();
    }

    // Splash rings where drops hit the ground or water.
    for (let i = 0; i < this.splashes.length; i++) {
      const splash = this.splashes[i];
      const t = 1 - clamp(splash.life / splash.maxLife, 0, 1);
      const p = camera.worldToScreen(splash.x, splash.y, w, h);
      if (p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) continue;
      const radius = splash.size * (0.3 + t * 1.35) * camera.zoom;
      const alpha = (1 - t) * intensity * (splash.water ? 0.6 : 0.46);
      ctx.strokeStyle = `rgba(218, 241, 244, ${alpha})`;
      ctx.lineWidth = splash.water ? 1.5 : 1.15;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, radius, radius * 0.42, 0, 0, TAU);
      ctx.stroke();
      if (t < 0.45) {
        ctx.fillStyle = `rgba(234, 249, 249, ${alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 1.5 * camera.zoom, 1.2, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawMotes(ctx, camera, game, w, h, time, lighting) {
    const focus = game.player;
    const regionId = this.world.regionAt(focus.x, focus.y).id;
    const view = camera.viewBounds();
    const nightDim = lighting.isNight ? 0.56 : 1;
    ctx.save();
    for (let i = 0; i < this.motes.length; i++) {
      const mote = this.motes[i];
      const wx = view.left + ((mote.u * view.width + time * mote.driftX + view.width * 4) % view.width);
      const wy = view.top + ((mote.v * view.height + time * mote.driftY + Math.sin(time * 0.7 + mote.phase) * 22 + view.height * 4) % view.height);
      const p = camera.worldToScreen(wx, wy, w, h);
      if (p.x < -12 || p.x > w + 12 || p.y < -12 || p.y > h + 12) continue;
      const phase = 0.55 + 0.45 * Math.sin(time * mote.wobble + mote.phase);
      let color = mote.color;
      let kind = mote.kind;
      if (regionId === 'frostcap') {
        kind = 'snow';
        color = 'rgba(242, 250, 249, 0.9)';
      } else if (regionId === 'sunscar') {
        kind = 'pollen';
        color = '#f4c982';
      } else if (regionId === 'mistpine') {
        kind = i % 4 === 0 ? 'leaf' : 'pollen';
        color = i % 4 === 0 ? '#9cbf77' : '#d7edab';
      } else if (regionId === 'marsh') {
        kind = 'pollen';
        color = i % 3 === 0 ? '#d8f3a2' : '#ffd97c';
      }
      const x = p.x + Math.sin(time * 0.8 + mote.phase) * 8 * camera.zoom;
      const y = p.y + Math.cos(time * 0.6 + mote.phase * 1.3) * 5 * camera.zoom;
      if (kind === 'petal') {
        const size = mote.size * camera.zoom * 1.45;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 0.65 + mote.phase);
        ctx.fillStyle = color;
        ctx.globalAlpha = (0.38 + phase * 0.34) * nightDim;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.45, size * 0.68, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.ellipse(-size * 0.25, -size * 0.12, size * 0.55, size * 0.24, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'leaf') {
        const size = mote.size * camera.zoom * 1.35;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 0.8 + mote.phase);
        ctx.fillStyle = color;
        ctx.globalAlpha = (0.36 + phase * 0.32) * nightDim;
        ctx.beginPath();
        ctx.moveTo(-size * 1.3, 0);
        ctx.quadraticCurveTo(0, -size * 1.1, size * 1.5, 0);
        ctx.quadraticCurveTo(0, size * 1.1, -size * 1.3, 0);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'snow') {
        ctx.globalAlpha = (0.36 + phase * 0.48) * 0.9;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, mote.size * 0.72 * camera.zoom, 0, TAU);
        ctx.fill();
      } else {
        const r = mote.size * camera.zoom * (0.7 + phase * 0.45);
        ctx.globalAlpha = (0.2 + phase * 0.46) * nightDim;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
        ctx.globalAlpha *= 0.35;
        ctx.beginPath();
        ctx.arc(x, y, r * 2.8, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
