// Shared cartography surface: samples the real world terrain, then inks roads, water, fields and relief symbols.

import {
  WORLD, LAKE, RIVER, MARSH_POOLS, WHEAT_FIELDS, MOUNTAIN_PEAKS, NAV_EDGES, BEACONS,
} from './world-data.js';
import { makeRng, hash2, clamp, lerp, TAU } from './rng.js';

const MAP_RES_W = 416;
const MAP_RES_H = 304;

function parseHex(hex) {
  const value = String(hex || '#c9b27f').replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const int = parseInt(full, 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function tracePolyline(ctx, points, mapX, mapY) {
  if (!points || points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(mapX(points[0].x), mapY(points[0].y));
  for (let i = 1; i < points.length; i++) ctx.lineTo(mapX(points[i].x), mapY(points[i].y));
}

export function createMapSurface(world) {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_RES_W;
  canvas.height = MAP_RES_H;
  const ctx = canvas.getContext('2d');
  const sx = MAP_RES_W / world.width;
  const sy = MAP_RES_H / world.height;
  const mapX = (x) => x * sx;
  const mapY = (y) => y * sy;
  const image = ctx.createImageData(MAP_RES_W, MAP_RES_H);
  const data = image.data;

  for (let py = 0; py < MAP_RES_H; py++) {
    const wy = (py + 0.5) / sy;
    for (let px = 0; px < MAP_RES_W; px++) {
      const wx = (px + 0.5) / sx;
      const rid = world.regionIdAt(wx, wy);
      const rgb = parseHex(world.regionAt(wx, wy).mapColor);
      const relief = world.noise(wx * 0.72, wy * 0.72, 9);
      const grain = hash2(px, py, 17);
      const dx = (wx - world.width / 2) / (world.width / 2);
      const dy = (wy - world.height / 2) / (world.height / 2);
      const edge = clamp(1 - (dx * dx + dy * dy) * 0.18, 0.76, 1);
      const shade = (0.83 + relief * 0.27 + (grain - 0.5) * 0.085) * edge;
      const idx = (py * MAP_RES_W + px) * 4;
      data[idx] = clamp(rgb[0] * shade, 0, 255);
      data[idx + 1] = clamp(rgb[1] * shade * 0.98, 0, 255);
      data[idx + 2] = clamp(rgb[2] * shade * 0.9, 0, 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  // Broad watercolor washes give the sampled terrain a hand-painted grain.
  const rng = makeRng(8807);
  ctx.save();
  for (let i = 0; i < 170; i++) {
    const x = rng.range(0, MAP_RES_W);
    const y = rng.range(0, MAP_RES_H);
    const r = rng.range(9, 42);
    const light = rng.chance(0.5);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, light ? 'rgba(255, 245, 214, 0.09)' : 'rgba(74, 57, 37, 0.055)');
    grad.addColorStop(1, 'rgba(255, 245, 214, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Lake, river and marsh pools.
  ctx.save();
  const lakeGrad = ctx.createRadialGradient(mapX(LAKE.x - 70), mapY(LAKE.y - 50), 4, mapX(LAKE.x), mapY(LAKE.y), mapX(LAKE.rx) * 1.08);
  lakeGrad.addColorStop(0, '#8cc5c0');
  lakeGrad.addColorStop(0.58, '#63a8aa');
  lakeGrad.addColorStop(1, '#407d88');
  ctx.fillStyle = lakeGrad;
  ctx.beginPath();
  ctx.ellipse(mapX(LAKE.x), mapY(LAKE.y), mapX(LAKE.rx), mapY(LAKE.ry), -0.08, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(51, 86, 82, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(224, 245, 231, 0.52)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(mapX(LAKE.x - 20), mapY(LAKE.y - 10), mapX(LAKE.rx * 0.78), mapY(LAKE.ry * 0.72), -0.08, 0.2, 2.6);
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  tracePolyline(ctx, RIVER.points, mapX, mapY);
  ctx.strokeStyle = 'rgba(46, 84, 82, 0.74)';
  ctx.lineWidth = Math.max(4.2, RIVER.width * sx * 2.0);
  ctx.stroke();
  tracePolyline(ctx, RIVER.points, mapX, mapY);
  ctx.strokeStyle = '#6db1b1';
  ctx.lineWidth = Math.max(2.8, RIVER.width * sx * 1.35);
  ctx.stroke();
  tracePolyline(ctx, RIVER.points, mapX, mapY);
  ctx.strokeStyle = 'rgba(190, 229, 218, 0.45)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  for (const pool of MARSH_POOLS) {
    ctx.fillStyle = 'rgba(85, 129, 122, 0.9)';
    ctx.beginPath();
    ctx.ellipse(mapX(pool.x), mapY(pool.y), mapX(pool.rx), mapY(pool.ry), 0.15, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(44, 74, 68, 0.65)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  ctx.restore();

  // Wheat terraces as warm combed patches.
  ctx.save();
  for (let i = 0; i < WHEAT_FIELDS.length; i++) {
    const field = WHEAT_FIELDS[i];
    const cx = mapX(field.x);
    const cy = mapY(field.y);
    const hw = mapX(field.w / 2);
    const hh = mapY(field.h / 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(field.angle);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(242, 206, 108, 0.58)' : 'rgba(227, 184, 85, 0.56)';
    ctx.strokeStyle = 'rgba(112, 82, 41, 0.44)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.rect(-hw, -hh, hw * 2, hh * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 239, 165, 0.36)';
    ctx.lineWidth = 0.8;
    for (let yy = -hh + 3; yy < hh; yy += 3.2) {
      ctx.beginPath();
      ctx.moveTo(-hw + 2, yy);
      ctx.lineTo(hw - 2, yy);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // Roads and trails: causal, slightly broken ink strokes.
  const sorted = [...NAV_EDGES].sort((a, b) => {
    const order = { forest: 0, marsh: 1, pass: 2, road: 3 };
    return (order[a.kind] ?? 0) - (order[b.kind] ?? 0);
  });
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const edge of sorted) {
    const a = edge.a;
    const b = edge.b;
    const x1 = mapX(a.x);
    const y1 = mapY(a.y);
    const x2 = mapX(b.x);
    const y2 = mapY(b.y);
    // Slight hand-drawn bow so long routes feel inked rather than ruled.
    const bend = edge.kind === 'road' ? 1.2 : 0.8;
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.014 * bend;
    const my = (y1 + y2) / 2 - (x2 - x1) * 0.014 * bend;
    const draw = () => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
    };
    if (edge.kind === 'road') {
      draw(); ctx.strokeStyle = 'rgba(85, 59, 35, 0.52)'; ctx.lineWidth = 4.6; ctx.stroke();
      draw(); ctx.strokeStyle = '#ecd49e'; ctx.lineWidth = 2.7; ctx.stroke();
      draw(); ctx.strokeStyle = 'rgba(255, 243, 210, 0.58)'; ctx.lineWidth = 0.8; ctx.stroke();
    } else if (edge.kind === 'pass') {
      draw(); ctx.strokeStyle = 'rgba(89, 77, 63, 0.52)'; ctx.lineWidth = 3.1; ctx.stroke();
      ctx.setLineDash([4, 3.2]);
      draw(); ctx.strokeStyle = '#f4ead0'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.setLineDash([]);
    } else if (edge.kind === 'forest') {
      draw(); ctx.strokeStyle = 'rgba(57, 67, 47, 0.52)'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.setLineDash([1.6, 3.1]);
      draw(); ctx.strokeStyle = '#e7d5a9'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.setLineDash([]);
    } else {
      draw(); ctx.strokeStyle = 'rgba(58, 65, 50, 0.62)'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.setLineDash([3.4, 2.2]);
      draw(); ctx.strokeStyle = '#d7b77f'; ctx.lineWidth = 1.7; ctx.stroke();
      ctx.setLineDash([]);
    }
    if (edge.bridge) {
      ctx.save();
      ctx.translate((x1 + x2) / 2, (y1 + y2) / 2);
      ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
      ctx.fillStyle = '#f5e4be';
      ctx.strokeStyle = 'rgba(64, 48, 35, 0.82)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(-5.5, -3.2, 11, 6.4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3.6, -3.2); ctx.lineTo(-3.6, 3.2);
      ctx.moveTo(0, -3.2); ctx.lineTo(0, 3.2);
      ctx.moveTo(3.6, -3.2); ctx.lineTo(3.6, 3.2);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // Stylized relief: pines, dunes and snow peaks, drawn in muted ink so labels stay dominant.
  ctx.save();
  const reliefRng = makeRng(77129);
  for (let i = 0; i < MOUNTAIN_PEAKS.length; i++) {
    const peak = MOUNTAIN_PEAKS[i];
    const x = mapX(peak.x);
    const y = mapY(peak.y);
    const s = 5.2 + peak.scale * 3.1;
    ctx.fillStyle = 'rgba(72, 86, 91, 0.34)';
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.94, y + s * 0.46);
    ctx.lineTo(x - s * 0.94, y + s * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(247, 244, 229, 0.88)';
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.34, y - s * 0.28);
    ctx.lineTo(x + s * 0.05, y - s * 0.4);
    ctx.lineTo(x - s * 0.14, y - s * 0.16);
    ctx.lineTo(x - s * 0.38, y - s * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  // Tiny tree tufts in mistpine and marsh.
  for (let i = 0; i < 86; i++) {
    const region = i < 62 ? world.regionAt(3260 + reliefRng.range(-350, 350), 2330 + reliefRng.range(-330, 330)) : world.regionAt(1510 + reliefRng.range(-260, 260), 2910 + reliefRng.range(-210, 210));
    const rid = region.id;
    if (rid !== 'mistpine' && rid !== 'marsh') continue;
    const x = mapX(region.center.x + reliefRng.range(-260, 260));
    const y = mapY(region.center.y + reliefRng.range(-210, 210));
    ctx.strokeStyle = rid === 'mistpine' ? 'rgba(31, 66, 53, 0.46)' : 'rgba(55, 77, 55, 0.42)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y - 4.2); ctx.lineTo(x + 2.6, y + 1.7); ctx.lineTo(x - 2.6, y + 1.7); ctx.closePath();
    ctx.stroke();
  }
  // Dune ripples in Sunscar.
  ctx.strokeStyle = 'rgba(120, 76, 45, 0.34)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 24; i++) {
    const x = mapX(3760 + reliefRng.range(-390, 390));
    const y = mapY(2730 + reliefRng.range(-260, 285));
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.quadraticCurveTo(x, y + 2.4, x + 5, y);
    ctx.stroke();
  }
  ctx.restore();

  // Water names are part of the parchment itself.
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = '#eef5df';
  ctx.font = `italic 700 ${Math.max(8, 12 * sx * 10)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SUNKEN BELL LAKE', mapX(LAKE.x), mapY(LAKE.y) + 3);
  ctx.restore();

  return {
    canvas,
    width: MAP_RES_W,
    height: MAP_RES_H,
    worldWidth: world.width,
    worldHeight: world.height,
    mapX,
    mapY,
    worldToPixelX: (x) => x * sx,
    worldToPixelY: (y) => y * sy,
  };
}

export function mapSourceForBounds(surface, left, top, right, bottom) {
  const sx = surface.width / WORLD.width;
  const sy = surface.height / WORLD.height;
  const x = clamp(left * sx, 0, surface.width - 1);
  const y = clamp(top * sy, 0, surface.height - 1);
  const w = clamp((right - left) * sx, 1, surface.width - x);
  const h = clamp((bottom - top) * sy, 1, surface.height - y);
  return { x, y, w, h };
}

export function drawCompassRose(ctx, x, y, radius, time = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(92, 64, 39, 0.62)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(92, 64, 39, 0.34)';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.74, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU - Math.PI / 2;
    const inner = i % 4 === 0 ? radius * 0.18 : radius * 0.45;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(88, 58, 34, 0.82)' : 'rgba(88, 58, 34, 0.42)';
    ctx.lineWidth = i % 4 === 0 ? 1.5 : 0.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * radius * 0.92, Math.sin(a) * radius * 0.92);
    ctx.stroke();
  }
  // Cardinal needle pair.
  ctx.fillStyle = '#b3523e';
  ctx.beginPath();
  ctx.moveTo(0, -radius * 0.84);
  ctx.lineTo(radius * 0.14, 0);
  ctx.lineTo(-radius * 0.14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(73, 51, 35, 0.92)';
  ctx.beginPath();
  ctx.moveTo(0, radius * 0.84);
  ctx.lineTo(radius * 0.14, 0);
  ctx.lineTo(-radius * 0.14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4f3726';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.08, 0, TAU);
  ctx.fill();
  ctx.font = `700 ${Math.max(9, radius * 0.28)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -radius - radius * 0.24);
  ctx.restore();
}

export { BEACONS };
