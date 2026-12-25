// Pre-renders the vale in 512-unit painterly chunks, then animates water glints, foam, reflections and wheat.

import {
  LAKE, RIVER, MARSH_POOLS, WHEAT_FIELDS, BRIDGES, BOARDWALKS, NAV_EDGES,
} from './world-data.js';
import {
  makeRng, hash2, valueNoise2D, clamp, lerp, pointAlongPolyline, pointAlongPolyline as pointOnLine, distanceToPolyline, TAU,
} from './rng.js';
import { COLORS } from './config.js';
import { drawGlow, rgba } from './draw-utils.js';

const CHUNK_WORLD = 512;
const CHUNK_SIZE = 384;
const CHUNK_PAD = 4;
const CHUNK_CANVAS = CHUNK_SIZE + CHUNK_PAD * 2;
const SCALE = CHUNK_SIZE / CHUNK_WORLD;
const WORLD_PER_PX = CHUNK_WORLD / CHUNK_SIZE;
const BLEED_WORLD = CHUNK_PAD * WORLD_PER_PX;

const PALETTES = {
  emberfall: { deep: [88, 124, 72], mid: [126, 156, 84], light: [172, 188, 108] },
  sunken: { deep: [103, 134, 88], mid: [132, 159, 98], light: [180, 185, 116] },
  windmill: { deep: [143, 137, 80], mid: [181, 168, 99], light: [209, 191, 113] },
  mistpine: { deep: [35, 68, 58], mid: [58, 94, 72], light: [91, 123, 83] },
  sunscar: { deep: [150, 106, 67], mid: [190, 143, 90], light: [219, 173, 113] },
  frostcap: { deep: [151, 178, 188], mid: [191, 211, 217], light: [236, 242, 231] },
  marsh: { deep: [48, 77, 65], mid: [79, 107, 83], light: [116, 139, 101] },
};

function mix3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function paletteColor(rid, x, y, seed) {
  const p = PALETTES[rid] || PALETTES.emberfall;
  const broad = valueNoise2D(x / 290, y / 290, seed + 31);
  const mid = valueNoise2D(x / 92, y / 92, seed + 67);
  const micro = hash2(Math.floor(x / 8), Math.floor(y / 8), seed + 101);
  let t = clamp(0.14 + broad * 0.62 + (mid - 0.5) * 0.34 + (micro - 0.5) * 0.12, 0, 1);
  if (rid === 'frostcap') {
    const drift = valueNoise2D(x / 140 + 9, y / 74, seed + 151);
    if (drift < 0.39) t = clamp(t - (0.39 - drift) * 1.4, 0, 1);
  } else if (rid === 'mistpine') {
    const dapple = valueNoise2D(x / 58, y / 58, seed + 151);
    t = clamp(t + (dapple - 0.5) * 0.26, 0, 1);
  }
  let rgb;
  if (t < 0.5) rgb = mix3(p.deep, p.mid, t * 2);
  else rgb = mix3(p.mid, p.light, (t - 0.5) * 2);
  const slope = valueNoise2D((x - 24) / 210, (y - 24) / 210, seed + 211) - valueNoise2D((x + 24) / 210, (y + 24) / 210, seed + 211);
  const shade = slope * 24 + (micro - 0.5) * 9;
  return [clamp(rgb[0] + shade, 0, 255), clamp(rgb[1] + shade * 0.9, 0, 255), clamp(rgb[2] + shade * 0.65, 0, 255)];
}

function offsetPolyline(points, offset) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    out.push({ x: points[i].x - (dy / len) * offset, y: points[i].y + (dx / len) * offset });
  }
  return out;
}

function segmentNearBox(ax, ay, bx, by, x0, y0, x1, y1, pad = 80) {
  const minX = Math.min(ax, bx) - pad;
  const maxX = Math.max(ax, bx) + pad;
  const minY = Math.min(ay, by) - pad;
  const maxY = Math.max(ay, by) + pad;
  return maxX >= x0 && minX <= x1 && maxY >= y0 && minY <= y1;
}

export class TerrainRenderer {
  constructor(world, seed = 1) {
    this.world = world;
    this.seed = seed;
    this.chunks = new Map();
    this.cols = Math.ceil(world.width / CHUNK_WORLD);
    this.rows = Math.ceil(world.height / CHUNK_WORLD);
    this.lakeSparkles = [];
    this.lakeFoam = [];
    this.riverRipples = [];
    this.poolRipples = [];
    this.wheatSway = [];
    this._prepareDynamicPoints();
  }

  _prepareDynamicPoints() {
    const rng = makeRng((this.seed * 4513 + 77) >>> 0);
    for (let i = 0; i < 190; i++) {
      const angle = rng.angle();
      const radius = Math.sqrt(rng()) * 0.86;
      this.lakeSparkles.push({
        x: LAKE.x + Math.cos(angle) * LAKE.rx * radius,
        y: LAKE.y + Math.sin(angle) * LAKE.ry * radius,
        phase: rng.angle(), len: 5 + rng() * 15, speed: 0.5 + rng() * 1.2, alpha: 0.18 + rng() * 0.35,
      });
    }
    for (let i = 0; i < 84; i++) {
      const theta = (i / 84) * TAU;
      this.lakeFoam.push({
        x: LAKE.x + Math.cos(theta) * (LAKE.rx + 1),
        y: LAKE.y + Math.sin(theta) * (LAKE.ry + 1),
        theta, phase: rng.angle(), alpha: 0.28 + rng() * 0.26,
      });
    }
    const riverLen = RIVER.points.slice(0, -1).reduce((sum, a, i) => sum + Math.hypot(RIVER.points[i + 1].x - a.x, RIVER.points[i + 1].y - a.y), 0);
    const count = 150;
    for (let i = 0; i < count; i++) {
      const point = pointOnLine(RIVER.points, ((i + 0.35) / count) * riverLen);
      this.riverRipples.push({ x: point.x, y: point.y, angle: point.angle, phase: rng.angle(), size: 4 + rng() * 8, alpha: 0.18 + rng() * 0.24 });
    }
    for (let p = 0; p < MARSH_POOLS.length; p++) {
      const pool = MARSH_POOLS[p];
      for (let i = 0; i < 9; i++) {
        const a = rng.angle();
        const r = Math.sqrt(rng()) * 0.72;
        this.poolRipples.push({ x: pool.x + Math.cos(a) * pool.rx * r, y: pool.y + Math.sin(a) * pool.ry * r, phase: rng.angle(), size: 4 + rng() * 7 });
      }
    }
    for (let f = 0; f < WHEAT_FIELDS.length; f++) {
      const field = WHEAT_FIELDS[f];
      const c = Math.cos(field.angle);
      const s = Math.sin(field.angle);
      const list = [];
      for (let gy = 0; gy < 5; gy++) {
        for (let gx = 0; gx < 8; gx++) {
          const lx = (gx + 0.35 + rng() * 0.3) / 8 * field.w - field.w / 2;
          const ly = (gy + 0.35 + rng() * 0.3) / 5 * field.h - field.h / 2;
          list.push({ x: field.x + lx * c - ly * s, y: field.y + lx * s + ly * c, phase: rng.angle(), h: 8 + rng() * 6 });
        }
      }
      this.wheatSway.push(list);
    }
  }

  _chunkKey(cx, cy) {
    return `${cx},${cy}`;
  }

  _ensureChunk(cx, cy) {
    const key = this._chunkKey(cx, cy);
    let chunk = this.chunks.get(key);
    if (chunk) return chunk;
    const canvas = document.createElement('canvas');
    canvas.width = CHUNK_CANVAS;
    canvas.height = CHUNK_CANVAS;
    const ctx = canvas.getContext('2d');
    const x0 = cx * CHUNK_WORLD;
    const y0 = cy * CHUNK_WORLD;
    this._paintBase(ctx, x0, y0, cx, cy);
    this._paintDetail(ctx, x0, y0, cx, cy);
    chunk = { canvas, ctx, cx, cy, x0, y0 };
    this.chunks.set(key, chunk);
    return chunk;
  }

  _paintBase(ctx, x0, y0, cx, cy) {
    const img = ctx.createImageData(CHUNK_CANVAS, CHUNK_CANVAS);
    const data = img.data;
    const world = this.world;
    const originX = x0 - BLEED_WORLD;
    const originY = y0 - BLEED_WORLD;
    // Coarse palette field upsampled with bilinear filtering: soft, feathered region borders with fewer samples.
    const coarseStep = 10;
    const worldStep = coarseStep * WORLD_PER_PX;
    const cols = Math.floor((CHUNK_CANVAS - 1) / coarseStep) + 2;
    const gridR = new Float32Array(cols * cols);
    const gridG = new Float32Array(cols * cols);
    const gridB = new Float32Array(cols * cols);
    for (let gy = 0; gy < cols; gy++) {
      const wy = originY + gy * worldStep;
      for (let gx = 0; gx < cols; gx++) {
        const wx = originX + gx * worldStep;
        const rid = world.regionIdAt(wx, wy);
        const rgb = paletteColor(rid, wx, wy, this.seed);
        const i = gy * cols + gx;
        gridR[i] = rgb[0];
        gridG[i] = rgb[1];
        gridB[i] = rgb[2];
      }
    }
    const globalX = cx * CHUNK_SIZE - CHUNK_PAD;
    const globalY = cy * CHUNK_SIZE - CHUNK_PAD;
    for (let py = 0; py < CHUNK_CANVAS; py++) {
      const fy = py / coarseStep;
      const iy = fy | 0;
      const ty = fy - iy;
      const ty0 = 1 - ty;
      const rowTop = iy * cols;
      const rowBot = rowTop + cols;
      const wy = originY + (py + 0.5) * WORLD_PER_PX;
      for (let px = 0; px < CHUNK_CANVAS; px++) {
        const fx = px / coarseStep;
        const ix = fx | 0;
        const tx = fx - ix;
        const tx0 = 1 - tx;
        const w00 = tx0 * ty0;
        const w10 = tx * ty0;
        const w01 = tx0 * ty;
        const w11 = tx * ty;
        const i00 = rowTop + ix;
        const i10 = i00 + 1;
        const i01 = rowBot + ix;
        const i11 = i01 + 1;
        const wx = originX + (px + 0.5) * WORLD_PER_PX;
        const mottle = (valueNoise2D(wx / 26, wy / 26, this.seed + 577) - 0.5) * 24;
        const grain = (hash2(globalX + px, globalY + py, this.seed + 333) - 0.5) * 10;
        const shade = mottle + grain;
        const idx = (py * CHUNK_CANVAS + px) * 4;
        data[idx] = gridR[i00] * w00 + gridR[i10] * w10 + gridR[i01] * w01 + gridR[i11] * w11 + shade;
        data[idx + 1] = gridG[i00] * w00 + gridG[i10] * w10 + gridG[i01] * w01 + gridG[i11] * w11 + shade * 0.92;
        data[idx + 2] = gridB[i00] * w00 + gridB[i10] * w10 + gridB[i01] * w01 + gridB[i11] * w11 + shade * 0.82;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  _paintDetail(ctx, x0, y0, cx, cy) {
    const world = this.world;
    const x1 = x0 + CHUNK_WORLD;
    const y1 = y0 + CHUNK_WORLD;
    const rng = makeRng((this.seed * 7307 + cx * 911 + cy * 577) >>> 0);
    ctx.save();
    ctx.translate(CHUNK_PAD - x0 * SCALE, CHUNK_PAD - y0 * SCALE);
    ctx.scale(SCALE, SCALE);

    // 1. Broad painterly colour washes break up the raster base.
    for (let i = 0; i < 18; i++) {
      const x = x0 + rng() * CHUNK_WORLD;
      const y = y0 + rng() * CHUNK_WORLD;
      const rid = world.regionIdAt(x, y);
      const pal = PALETTES[rid] || PALETTES.emberfall;
      const radius = 44 + rng() * 112;
      const base = rng.chance(0.55) ? pal.light : pal.deep;
      const grad = ctx.createRadialGradient(x, y, radius * 0.08, x, y, radius);
      grad.addColorStop(0, `rgba(${base[0]}, ${base[1]}, ${base[2]}, ${0.10 + rng() * 0.11})`);
      grad.addColorStop(0.7, `rgba(${base[0]}, ${base[1]}, ${base[2]}, ${0.05 + rng() * 0.06})`);
      grad.addColorStop(1, `rgba(${base[0]}, ${base[1]}, ${base[2]}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fill();
    }

    // 2. Fine ground texture: grass blades, flowers, pebbles, snow sparkle, forest leaf litter.
    for (let i = 0; i < 205; i++) {
      const x = x0 + rng() * CHUNK_WORLD;
      const y = y0 + rng() * CHUNK_WORLD;
      const rid = world.regionIdAt(x, y);
      if (rid === 'emberfall' || rid === 'sunken' || rid === 'windmill') {
        const dry = rid === 'windmill';
        if (rng.chance(dry ? 0.24 : 0.16)) {
          const color = rng.pick(['#fff0bf', '#f2b17a', '#e7888c', '#c8bcff', '#ffd36d']);
          const fx = x + rng.range(-3, 3);
          const fy = y + rng.range(-2, 2);
          ctx.fillStyle = color;
          for (let p = 0; p < 4; p++) {
            const a = p * 1.57 + rng() * 0.3;
            ctx.beginPath();
            ctx.arc(fx + Math.cos(a) * 2.2, fy + Math.sin(a) * 2.2, 1.8 + rng() * 0.9, 0, TAU);
            ctx.fill();
          }
          ctx.fillStyle = '#f4cf65';
          ctx.beginPath();
          ctx.arc(fx, fy, 1.3, 0, TAU);
          ctx.fill();
        } else {
          const h = rng.range(4, 10);
          const sway = rng.range(-4, 4);
          ctx.strokeStyle = dry ? `rgba(235, 207, 107, ${0.36 + rng() * 0.28})` : `rgba(${dry ? 216 : 90 + rng() * 30}, ${dry ? 190 : 145 + rng() * 30}, ${dry ? 94 : 80}, ${0.34 + rng() * 0.28})`;
          ctx.lineWidth = 1.5 + rng() * 0.9;
          ctx.lineCap = 'round';
          for (let b = 0; b < 3; b++) {
            ctx.beginPath();
            ctx.moveTo(x + b * 2.2 - 2, y);
            ctx.quadraticCurveTo(x + sway * 0.4, y - h * 0.56, x + sway + (b - 1) * 3.6, y - h * (0.72 + rng() * 0.35));
            ctx.stroke();
          }
        }
      } else if (rid === 'mistpine') {
        if (rng.chance(0.42)) {
          ctx.fillStyle = `rgba(${rng.chance(0.5) ? '126, 154, 102' : '42, 77, 61'}, ${0.18 + rng() * 0.22})`;
          ctx.beginPath();
          ctx.ellipse(x, y, 5 + rng() * 9, 2.5 + rng() * 4, rng.angle(), 0, TAU);
          ctx.fill();
        } else {
          ctx.strokeStyle = `rgba(109, 143, 91, ${0.32 + rng() * 0.24})`;
          ctx.lineWidth = 1.7;
          ctx.lineCap = 'round';
          for (let f = 0; f < 4; f++) {
            const a = -1.05 + f * 0.7;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 5, x + Math.cos(a) * 12, y + Math.sin(a) * 10);
            ctx.stroke();
          }
        }
      } else if (rid === 'sunscar') {
        if (rng.chance(0.5)) {
          ctx.fillStyle = `rgba(${rng.chance(0.5) ? '238, 192, 131' : '144, 96, 61'}, ${0.3 + rng() * 0.24})`;
          ctx.beginPath();
          ctx.arc(x, y, 1.1 + rng() * 2.2, 0, TAU);
          ctx.fill();
        } else {
          ctx.strokeStyle = `rgba(232, 187, 127, ${0.24 + rng() * 0.18})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 12, y);
          ctx.quadraticCurveTo(x - 3, y - 4 - rng() * 3, x + 13, y + 1);
          ctx.stroke();
        }
      } else if (rid === 'frostcap') {
        if (rng.chance(0.5)) {
          ctx.fillStyle = `rgba(255, 255, 250, ${0.45 + rng() * 0.35})`;
          ctx.beginPath();
          ctx.arc(x, y, 0.9 + rng() * 1.5, 0, TAU);
          ctx.fill();
        } else {
          ctx.strokeStyle = `rgba(123, 159, 177, ${0.2 + rng() * 0.2})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x - 10, y + 2);
          ctx.quadraticCurveTo(x, y - 5, x + 13, y + 1);
          ctx.stroke();
        }
      } else if (rid === 'marsh') {
        ctx.strokeStyle = `rgba(126, 149, 100, ${0.3 + rng() * 0.28})`;
        ctx.lineWidth = 1.5;
        for (let r = 0; r < 3; r++) {
          ctx.beginPath();
          ctx.moveTo(x + r * 2.2, y);
          ctx.lineTo(x + r * 2.2 + rng.range(-3, 3), y - 9 - rng() * 10);
          ctx.stroke();
        }
        if (rng.chance(0.35)) {
          ctx.fillStyle = 'rgba(52, 71, 58, 0.34)';
          ctx.beginPath();
          ctx.ellipse(x + 5, y + 2, 7 + rng() * 7, 3 + rng() * 3, 0, 0, TAU);
          ctx.fill();
        }
      }
    }

    // 3. Wheat terraces, with combed rows and warm edge shadows.
    for (let fi = 0; fi < WHEAT_FIELDS.length; fi++) {
      const field = WHEAT_FIELDS[fi];
      const radius = Math.hypot(field.w, field.h) / 2 + 30;
      if (field.x + radius < x0 || field.x - radius > x1 || field.y + radius < y0 || field.y - radius > y1) continue;
      ctx.save();
      ctx.translate(field.x, field.y);
      ctx.rotate(field.angle);
      ctx.shadowColor = 'rgba(62, 48, 28, 0.24)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = fi % 3 === 0 ? '#d7b452' : fi % 3 === 1 ? '#e0bf5e' : '#cfac4e';
      ctx.fillRect(-field.w / 2, -field.h / 2, field.w, field.h);
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(117, 87, 43, 0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(-field.w / 2, -field.h / 2, field.w, field.h);
      const rows = Math.floor(field.h / 10);
      for (let r = 0; r < rows; r++) {
        const ry = -field.h / 2 + 5 + r * 10;
        ctx.strokeStyle = r % 2 === 0 ? 'rgba(250, 222, 125, 0.56)' : 'rgba(158, 122, 55, 0.44)';
        ctx.lineWidth = r % 2 === 0 ? 2.2 : 1.8;
        ctx.beginPath();
        ctx.moveTo(-field.w / 2 + 5, ry);
        ctx.lineTo(field.w / 2 - 5, ry + rng.range(-1.4, 1.4));
        ctx.stroke();
        for (let k = 0; k < 9; k++) {
          const sx = -field.w / 2 + 10 + rng() * (field.w - 20);
          ctx.strokeStyle = 'rgba(250, 231, 144, 0.42)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(sx, ry);
          ctx.lineTo(sx + rng.range(-2.5, 2.5), ry - 5 - rng() * 4);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 4. Water: pools, lake, then the river.
    for (let pi = 0; pi < MARSH_POOLS.length; pi++) {
      const pool = MARSH_POOLS[pi];
      if (pool.x + pool.rx + 40 < x0 || pool.x - pool.rx - 40 > x1 || pool.y + pool.ry + 40 < y0 || pool.y - pool.ry - 40 > y1) continue;
      ctx.fillStyle = 'rgba(56, 78, 58, 0.8)';
      ctx.beginPath();
      ctx.ellipse(pool.x, pool.y, pool.rx + 13, pool.ry + 10, 0, 0, TAU);
      ctx.fill();
      const grad = ctx.createRadialGradient(pool.x - pool.rx * 0.16, pool.y - pool.ry * 0.25, 3, pool.x, pool.y, pool.rx);
      grad.addColorStop(0, '#28545a');
      grad.addColorStop(0.72, '#326b69');
      grad.addColorStop(1, '#5a8d73');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pool.x, pool.y, pool.rx, pool.ry, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(183, 224, 198, 0.36)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    if (LAKE.x + LAKE.rx + 60 >= x0 && LAKE.x - LAKE.rx - 60 <= x1 && LAKE.y + LAKE.ry + 60 >= y0 && LAKE.y - LAKE.ry - 60 <= y1) {
      ctx.fillStyle = 'rgba(211, 190, 135, 0.94)';
      ctx.beginPath();
      ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + 32, LAKE.ry + 26, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(116, 151, 129, 0.82)';
      ctx.beginPath();
      ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + 19, LAKE.ry + 15, 0, 0, TAU);
      ctx.fill();
      const grad = ctx.createRadialGradient(LAKE.x - 70, LAKE.y - 64, 30, LAKE.x, LAKE.y, LAKE.rx * 1.02);
      grad.addColorStop(0, '#1d5366');
      grad.addColorStop(0.5, '#266e7c');
      grad.addColorStop(0.84, '#328994');
      grad.addColorStop(0.97, '#5eb0aa');
      grad.addColorStop(1, '#88c9b9');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(206, 244, 235, 0.62)';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(18, 69, 83, 0.24)';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx - 26, LAKE.ry - 20, 0, 0, TAU);
      ctx.stroke();
    }

    // River: layered banks, water, depth and highlights.
    const riverPasses = [
      [RIVER.width + 30, 'rgba(78, 105, 78, 0.5)', 0],
      [RIVER.width + 15, 'rgba(164, 150, 104, 0.86)', 0],
      [RIVER.width, '#39868c', 0],
      [RIVER.width * 0.52, '#2b727e', 0],
      [6, 'rgba(170, 228, 219, 0.36)', 0],
    ];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [width, color] of riverPasses) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      RIVER.points.forEach((point, i) => {
        if (i === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();
    }

    // 5. Market cobbles and roads.
    if (1200 + 175 >= x0 && 1200 - 175 <= x1 && 1820 + 130 >= y0 && 1820 - 130 <= y1) {
      ctx.fillStyle = 'rgba(199, 170, 122, 0.92)';
      ctx.beginPath();
      ctx.ellipse(1232, 1822, 158, 108, -0.08, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(114, 91, 63, 0.65)';
      ctx.lineWidth = 6;
      ctx.stroke();
      for (let i = 0; i < 64; i++) {
        const a = rng.angle();
        const r = Math.sqrt(rng()) * 0.9;
        const sx = 1232 + Math.cos(a) * 144 * r;
        const sy = 1822 + Math.sin(a) * 94 * r;
        ctx.fillStyle = rng.chance(0.5) ? 'rgba(235, 213, 173, 0.42)' : 'rgba(128, 104, 76, 0.3)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 5 + rng() * 5, 3 + rng() * 2.5, rng.angle(), 0, TAU);
        ctx.fill();
      }
    }

    const edges = NAV_EDGES.filter((edge) => edge.kind !== 'marsh');
    for (const edge of edges) {
      if (!segmentNearBox(edge.a.x, edge.a.y, edge.b.x, edge.b.y, x0, y0, x1, y1, 80)) continue;
      const road = edge.kind === 'road';
      const pass = edge.kind === 'pass';
      const widthMain = road ? 28 : pass ? 14 : 16;
      ctx.lineCap = 'round';
      ctx.strokeStyle = road ? 'rgba(78, 64, 48, 0.45)' : pass ? 'rgba(78, 92, 100, 0.46)' : 'rgba(51, 66, 43, 0.52)';
      ctx.lineWidth = widthMain + 12;
      ctx.beginPath();
      ctx.moveTo(edge.a.x, edge.a.y);
      ctx.lineTo(edge.b.x, edge.b.y);
      ctx.stroke();
      ctx.strokeStyle = road ? '#c69b66' : pass ? '#c8c7b6' : '#9a7d56';
      ctx.lineWidth = widthMain;
      ctx.beginPath();
      ctx.moveTo(edge.a.x, edge.a.y);
      ctx.lineTo(edge.b.x, edge.b.y);
      ctx.stroke();
      ctx.strokeStyle = road ? 'rgba(244, 209, 151, 0.54)' : pass ? 'rgba(244, 247, 239, 0.66)' : 'rgba(203, 177, 130, 0.46)';
      ctx.lineWidth = widthMain * 0.44;
      ctx.beginPath();
      ctx.moveTo(edge.a.x, edge.a.y);
      ctx.lineTo(edge.b.x, edge.b.y);
      ctx.stroke();
      const dx = edge.b.x - edge.a.x;
      const dy = edge.b.y - edge.a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      if (road) {
        ctx.strokeStyle = 'rgba(91, 66, 44, 0.34)';
        ctx.lineWidth = 2.4;
        for (const side of [-6, 6]) {
          ctx.beginPath();
          ctx.moveTo(edge.a.x + nx * side, edge.a.y + ny * side);
          ctx.lineTo(edge.b.x + nx * side, edge.b.y + ny * side);
          ctx.stroke();
        }
      }
      const steps = Math.floor(len / 34);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        if (hash2(edge.index * 17 + s, 5, this.seed) < 0.4) continue;
        const off = (hash2(s, edge.index, this.seed) - 0.5) * widthMain * 0.7;
        const px = lerp(edge.a.x, edge.b.x, t) + nx * off;
        const py = lerp(edge.a.y, edge.b.y, t) + ny * off;
        ctx.fillStyle = road ? 'rgba(242, 215, 170, 0.42)' : 'rgba(229, 217, 188, 0.36)';
        ctx.beginPath();
        ctx.ellipse(px, py, 3 + hash2(s, 7, this.seed) * 5, 1.5 + hash2(s, 11, this.seed) * 2.5, Math.atan2(dy, dx), 0, TAU);
        ctx.fill();
      }
    }

    // 6. Boardwalks and bridge decks sit over banks and water.
    for (const walk of BOARDWALKS) {
      const first = walk.points[0];
      const last = walk.points[walk.points.length - 1];
      if (Math.max(first.x, last.x) < x0 - 220 || Math.min(first.x, last.x) > x1 + 220) continue;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const passes = [
        [walk.width + 14, 'rgba(14, 27, 24, 0.34)'],
        [walk.width + 6, '#513a29'],
        [walk.width, '#a27448'],
        [walk.width * 0.58, 'rgba(212, 171, 112, 0.5)'],
      ];
      for (const [width, color] of passes) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        walk.points.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
        ctx.stroke();
      }
      const total = walk.points.slice(0, -1).reduce((sum, a, i) => sum + Math.hypot(walk.points[i + 1].x - a.x, walk.points[i + 1].y - a.y), 0);
      const planks = Math.floor(total / 10);
      ctx.strokeStyle = 'rgba(73, 48, 31, 0.72)';
      ctx.lineWidth = 2.2;
      for (let p = 0; p < planks; p++) {
        const hit = pointOnLine(walk.points, (p + 0.5) / planks * total);
        const c = Math.cos(hit.angle);
        const s = Math.sin(hit.angle);
        const half = walk.width / 2 - 3;
        ctx.beginPath();
        ctx.moveTo(hit.x - s * half, hit.y + c * half);
        ctx.lineTo(hit.x + s * half, hit.y - c * half);
        ctx.stroke();
      }
      for (const side of [-1, 1]) {
        const rail = offsetPolyline(walk.points, side * (walk.width / 2 - 2));
        ctx.strokeStyle = '#533a28';
        ctx.lineWidth = 5;
        ctx.beginPath();
        rail.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
        ctx.stroke();
        ctx.strokeStyle = 'rgba(224, 183, 119, 0.48)';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        rail.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
        ctx.stroke();
      }
      const posts = Math.floor(total / 46);
      for (let p = 0; p <= posts; p++) {
        const hit = pointOnLine(walk.points, p / Math.max(1, posts) * total);
        const c = Math.cos(hit.angle);
        const s = Math.sin(hit.angle);
        for (const side of [-1, 1]) {
          const px = hit.x - s * (walk.width / 2) * side;
          const py = hit.y + c * (walk.width / 2) * side;
          ctx.fillStyle = '#5b402c';
          ctx.beginPath();
          ctx.arc(px, py, 4.3, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(232, 190, 122, 0.55)';
          ctx.beginPath();
          ctx.arc(px - 1, py - 1, 1.7, 0, TAU);
          ctx.fill();
        }
      }
    }

    for (const bridge of BRIDGES) {
      if (bridge.x + 150 < x0 || bridge.x - 150 > x1 || bridge.y + 150 < y0 || bridge.y - 150 > y1) continue;
      ctx.save();
      ctx.translate(bridge.x, bridge.y);
      ctx.rotate(bridge.angle);
      const halfL = bridge.length / 2;
      const halfW = bridge.width / 2;
      ctx.fillStyle = 'rgba(10, 25, 26, 0.34)';
      ctx.beginPath();
      ctx.ellipse(6, 10, halfL + 8, halfW + 8, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = bridge.kind === 'timber' ? '#8c623f' : '#a79c87';
      ctx.strokeStyle = bridge.kind === 'timber' ? '#513827' : '#655f56';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.roundRect(-halfL, -halfW, bridge.length, bridge.width, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bridge.kind === 'timber' ? '#b38252' : '#c4b8a0';
      ctx.beginPath();
      ctx.roundRect(-halfL + 5, -halfW + 6, bridge.length - 10, bridge.width - 12, 4);
      ctx.fill();
      if (bridge.kind === 'timber') {
        ctx.strokeStyle = 'rgba(83, 55, 35, 0.68)';
        ctx.lineWidth = 2;
        for (let px = -halfL + 10; px < halfL - 6; px += 11) {
          ctx.beginPath();
          ctx.moveTo(px, -halfW + 7);
          ctx.lineTo(px, halfW - 7);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = 'rgba(98, 89, 75, 0.48)';
        ctx.lineWidth = 1.6;
        for (let px = -halfL + 18; px < halfL - 6; px += 24) {
          ctx.beginPath();
          ctx.moveTo(px, -halfW + 7);
          ctx.lineTo(px, halfW - 7);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(235, 223, 194, 0.46)';
        for (let px = -halfL + 22; px < halfL - 6; px += 24) {
          ctx.fillRect(px - 8, -halfW + 3, 16, 4);
          ctx.fillRect(px - 8, halfW - 7, 16, 4);
        }
      }
      for (const side of [-1, 1]) {
        ctx.strokeStyle = bridge.kind === 'timber' ? '#5c3d29' : '#6f685d';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-halfL, side * (halfW - 3));
        ctx.lineTo(halfL, side * (halfW - 3));
        ctx.stroke();
        for (let px = -halfL + 7; px <= halfL - 5; px += 22) {
          ctx.fillStyle = bridge.kind === 'timber' ? '#6a472e' : '#857e70';
          ctx.beginPath();
          ctx.arc(px, side * (halfW - 3), 4.2, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }

  warmView(camera) {
    const bounds = camera.viewBounds();
    const cx0 = Math.max(0, Math.floor(bounds.left / CHUNK_WORLD));
    const cx1 = Math.min(this.cols - 1, Math.floor(bounds.right / CHUNK_WORLD));
    const cy0 = Math.max(0, Math.floor(bounds.top / CHUNK_WORLD));
    const cy1 = Math.min(this.rows - 1, Math.floor(bounds.bottom / CHUNK_WORLD));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) this._ensureChunk(cx, cy);
  }

  drawWorld(ctx, camera, time, lighting, state) {
    const bounds = camera.viewBounds();
    const cx0 = Math.max(0, Math.floor(bounds.left / CHUNK_WORLD));
    const cx1 = Math.min(this.cols - 1, Math.floor(bounds.right / CHUNK_WORLD));
    const cy0 = Math.max(0, Math.floor(bounds.top / CHUNK_WORLD));
    const cy1 = Math.min(this.rows - 1, Math.floor(bounds.bottom / CHUNK_WORLD));
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const chunk = this._ensureChunk(cx, cy);
        ctx.drawImage(chunk.canvas, CHUNK_PAD, CHUNK_PAD, CHUNK_SIZE, CHUNK_SIZE, chunk.x0, chunk.y0, CHUNK_WORLD, CHUNK_WORLD);
      }
    }
    this._drawWheatSway(ctx, bounds, time);
    this._drawWaterLife(ctx, bounds, time, lighting, state, camera);
  }

  _drawWheatSway(ctx, bounds, time) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let f = 0; f < WHEAT_FIELDS.length; f++) {
      const field = WHEAT_FIELDS[f];
      if (field.x + field.w < bounds.left - 60 || field.x - field.w > bounds.right + 60 || field.y + field.h < bounds.top - 60 || field.y - field.h > bounds.bottom + 60) continue;
      const stalks = this.wheatSway[f];
      for (let i = 0; i < stalks.length; i++) {
        const stalk = stalks[i];
        const sway = Math.sin(time * 1.9 + stalk.x * 0.018 + stalk.y * 0.012 + stalk.phase) * 5.5 + Math.sin(time * 3.3 + stalk.x * 0.035) * 1.8;
        ctx.strokeStyle = 'rgba(250, 225, 128, 0.7)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(stalk.x, stalk.y);
        ctx.quadraticCurveTo(stalk.x + sway * 0.35, stalk.y - stalk.h * 0.55, stalk.x + sway, stalk.y - stalk.h);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 241, 174, 0.62)';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(stalk.x + sway, stalk.y - stalk.h);
        ctx.lineTo(stalk.x + sway + 3.4, stalk.y - stalk.h - 4.8);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawWaterLife(ctx, bounds, time, lighting, state, camera) {
    ctx.save();
    const lakeOnScreen = LAKE.x + LAKE.rx + 100 > bounds.left && LAKE.x - LAKE.rx - 100 < bounds.right && LAKE.y + LAKE.ry + 100 > bounds.top && LAKE.y - LAKE.ry - 100 < bounds.bottom;
    const lakeGlow = clamp(0.34 + lighting.warm * 0.55 + lighting.lamps * 0.35, 0, 1.2);

    if (lakeOnScreen) {
      // Broad, slow glints.
      ctx.lineCap = 'round';
      for (let i = 0; i < this.lakeSparkles.length; i++) {
        const dot = this.lakeSparkles[i];
        if (dot.x < bounds.left - 30 || dot.x > bounds.right + 30 || dot.y < bounds.top - 30 || dot.y > bounds.bottom + 30) continue;
        const pulse = 0.45 + 0.55 * Math.sin(time * dot.speed + dot.phase);
        if (pulse < 0.2) continue;
        const len = dot.len * (0.55 + pulse * 0.6);
        const slide = Math.sin(time * 0.45 + dot.phase) * 7;
        ctx.strokeStyle = lighting.warm > 0.3 && (i % 3 === 0)
          ? `rgba(255, 221, 155, ${dot.alpha * pulse * lakeGlow})`
          : `rgba(211, 248, 240, ${dot.alpha * pulse * 0.9})`;
        ctx.lineWidth = 1.5 + pulse * 1.5;
        ctx.beginPath();
        ctx.moveTo(dot.x - len / 2 + slide, dot.y);
        ctx.quadraticCurveTo(dot.x + slide, dot.y - 2.2, dot.x + len / 2 + slide, dot.y);
        ctx.stroke();
      }

      // Shoreline foam stitches around the ellipse.
      for (let i = 0; i < this.lakeFoam.length; i++) {
        const foam = this.lakeFoam[i];
        if (foam.x < bounds.left - 20 || foam.x > bounds.right + 20 || foam.y < bounds.top - 20 || foam.y > bounds.bottom + 20) continue;
        const pulse = 0.5 + 0.5 * Math.sin(time * 1.3 + foam.x * 0.035 + foam.y * 0.025);
        const tx = -Math.sin(foam.theta) * 10;
        const ty = Math.cos(foam.theta) * 10 * (LAKE.ry / LAKE.rx);
        const push = 3 + pulse * 4;
        ctx.strokeStyle = `rgba(246, 255, 247, ${foam.alpha * (0.55 + pulse * 0.45)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(foam.x + Math.cos(foam.theta) * push - tx, foam.y + Math.sin(foam.theta) * push - ty);
        ctx.quadraticCurveTo(foam.x + Math.cos(foam.theta) * (push + 3), foam.y + Math.sin(foam.theta) * (push + 3), foam.x + Math.cos(foam.theta) * push + tx, foam.y + Math.sin(foam.theta) * push + ty);
        ctx.stroke();
      }
    }

    // River and marsh-pool ripples.
    for (let i = 0; i < this.riverRipples.length; i++) {
      const ripple = this.riverRipples[i];
      if (ripple.x < bounds.left - 20 || ripple.x > bounds.right + 20 || ripple.y < bounds.top - 20 || ripple.y > bounds.bottom + 20) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.8 + ripple.phase);
      const c = Math.cos(ripple.angle);
      const s = Math.sin(ripple.angle);
      const slide = Math.sin(time * 0.9 + ripple.phase) * 7;
      const x = ripple.x + c * slide;
      const y = ripple.y + s * slide;
      const half = ripple.size * (0.55 + pulse * 0.4);
      ctx.strokeStyle = `rgba(196, 242, 232, ${ripple.alpha * (0.5 + pulse * 0.5)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - c * half - s * 2, y - s * half + c * 2);
      ctx.quadraticCurveTo(x - s * 3, y + c * 3, x + c * half + s * 2, y + s * half - c * 2);
      ctx.stroke();
    }
    for (let i = 0; i < this.poolRipples.length; i++) {
      const ripple = this.poolRipples[i];
      if (ripple.x < bounds.left - 20 || ripple.x > bounds.right + 20 || ripple.y < bounds.top - 20 || ripple.y > bounds.bottom + 20) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.5 + ripple.phase);
      ctx.strokeStyle = `rgba(201, 237, 202, ${0.18 + pulse * 0.22})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(ripple.x, ripple.y, ripple.size * (0.6 + pulse * 0.55), ripple.size * 0.34 * (0.6 + pulse * 0.55), 0, 0, TAU);
      ctx.stroke();
    }

    // Warm beacon reflections on water. Same lit state as the world marker.
    const lit = state?.litBeacons;
    if (lit && lit.has('harbor')) {
      this._drawReflection(ctx, 2234, 1594, time, 88, '#ffd478', clamp(0.24 + lighting.lamps * 0.72, 0, 0.95), 1.0);
    }
    if (lit && lit.has('marsh')) {
      this._drawReflection(ctx, 1496, 2858, time, 82, '#ffda78', clamp(0.28 + lighting.lamps * 0.66, 0, 0.95), 0.8);
    }
    // Cool moon-silver reflection at night.
    if (lighting.stars > 0.3) {
      this._drawReflection(ctx, 1810, 1604, time, 72, '#b9dff0', lighting.stars * 0.22, 1.3);
    }
    ctx.restore();
  }

  _drawReflection(ctx, x, y, time, length, color, alpha, widthScale = 1) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.lineCap = 'round';
    const bars = 11;
    for (let i = 0; i < bars; i++) {
      const t = i / (bars - 1);
      const by = y + t * length;
      const wobble = Math.sin(time * 1.55 + i * 0.9) * (4 + t * 7);
      const half = (15 + Math.sin(i * 1.7 + time * 1.1) * 6 + t * 5) * widthScale * (1 - t * 0.3);
      const a = alpha * (1 - t * 0.72) * (0.64 + 0.36 * Math.sin(time * 2 + i));
      ctx.strokeStyle = rgba(color, Math.max(0, a * 0.44));
      ctx.lineWidth = 6.5 + (1 - t) * 3;
      ctx.beginPath();
      ctx.moveTo(x + wobble - half, by);
      ctx.lineTo(x + wobble + half, by);
      ctx.stroke();
      ctx.strokeStyle = rgba('#fff3c8', Math.max(0, a * 0.56));
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x + wobble - half * 0.62, by - 1);
      ctx.lineTo(x + wobble + half * 0.58, by - 1);
      ctx.stroke();
    }
    ctx.restore();
  }
}
