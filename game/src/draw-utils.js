// Canvas drawing helpers: pills, panels, procedural icons, text wrapping and glow primitives.

import { COLORS, FONT_SANS, FONT_SERIF, FONT_DISPLAY } from './config.js';
import { clamp, lerp, TAU } from './rng.js';

export function roundRectPath(ctx, x, y, w, h, radius = 12) {
  const r = Math.max(0, Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function fillRoundRect(ctx, x, y, w, h, radius, fill) {
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function strokeRoundRect(ctx, x, y, w, h, radius, stroke, lineWidth = 1) {
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export function drawPanel(ctx, x, y, w, h, options = {}) {
  const radius = options.radius ?? 16;
  const fill = options.fill ?? COLORS.panel;
  const border = options.border ?? COLORS.panelEdge;
  ctx.save();
  if (options.shadow !== false) {
    ctx.shadowColor = options.shadowColor ?? 'rgba(3, 12, 14, 0.42)';
    ctx.shadowBlur = options.shadowBlur ?? 18;
    ctx.shadowOffsetY = options.shadowOffsetY ?? 7;
  }
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = border;
  ctx.lineWidth = options.lineWidth ?? 1.2;
  ctx.stroke();
  if (options.innerHighlight !== false) {
    roundRectPath(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(1, radius - 3));
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function hexToRgb(hex) {
  if (typeof hex !== 'string') return { r: 255, g: 209, b: 107 };
  if (hex.startsWith('rgb')) {
    const nums = hex.match(/[\d.]+/g) || ['255', '209', '107'];
    return { r: Number(nums[0]) || 0, g: Number(nums[1]) || 0, b: Number(nums[2]) || 0 };
  }
  let body = hex.replace('#', '');
  if (body.length === 3) body = body.split('').map((c) => c + c).join('');
  const value = Number.parseInt(body, 16);
  if (!Number.isFinite(value)) return { r: 255, g: 209, b: 107 };
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function rgba(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function mixRgb(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return `rgb(${Math.round(lerp(a.r, b.r, t))}, ${Math.round(lerp(a.g, b.g, t))}, ${Math.round(lerp(a.b, b.b, t))})`;
}

const GLOW_SPRITES = new Map();

function glowSprite(color) {
  let sprite = GLOW_SPRITES.get(color);
  if (sprite !== undefined) return sprite || null;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    GLOW_SPRITES.set(color, false);
    return null;
  }
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g || typeof g.createRadialGradient !== 'function') {
    GLOW_SPRITES.set(color, false);
    return null;
  }
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, rgba(color, 1));
  gradient.addColorStop(0.34, rgba(color, 0.52));
  gradient.addColorStop(0.72, rgba(color, 0.14));
  gradient.addColorStop(1, rgba(color, 0));
  g.fillStyle = gradient;
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2, 0, TAU);
  g.fill();
  GLOW_SPRITES.set(color, canvas);
  return canvas;
}

export function drawGlow(ctx, x, y, radius, color = '#ffd16b', alpha = 0.4, inner = 0) {
  if (alpha <= 0 || radius <= 0) return;
  if (inner <= 0) {
    const sprite = glowSprite(color);
    if (sprite) {
      const prevAlpha = ctx.globalAlpha ?? 1;
      ctx.globalAlpha = prevAlpha * Math.min(1, alpha);
      ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
      ctx.globalAlpha = prevAlpha;
      return;
    }
  }
  const gradient = ctx.createRadialGradient(x, y, inner, x, y, radius);
  gradient.addColorStop(0, rgba(color, alpha));
  gradient.addColorStop(0.34, rgba(color, alpha * 0.52));
  gradient.addColorStop(0.72, rgba(color, alpha * 0.14));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

export function setFont(ctx, weight, size, family = FONT_SANS) {
  ctx.font = `${weight} ${size}px ${family}`;
}

export function drawText(ctx, text, x, y, options = {}) {
  ctx.save();
  setFont(ctx, options.weight ?? 600, options.size ?? 16, options.family ?? FONT_SANS);
  ctx.textAlign = options.align ?? 'left';
  ctx.textBaseline = options.baseline ?? 'alphabetic';
  if (options.alpha !== undefined) ctx.globalAlpha = options.alpha;
  if (options.letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${options.letterSpacing}px`;
  if (options.shadow) {
    ctx.shadowColor = options.shadowColor ?? 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = options.shadowBlur ?? 8;
    ctx.shadowOffsetY = options.shadowOffsetY ?? 2;
  }
  if (options.stroke) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = options.stroke;
    ctx.lineWidth = options.strokeWidth ?? 4;
    ctx.strokeText(String(text), x, y);
  }
  ctx.fillStyle = options.fill ?? COLORS.cream;
  ctx.fillText(String(text), x, y);
  ctx.restore();
}

export function measureText(ctx, text, weight = 700, size = 16, family = FONT_SANS) {
  ctx.save();
  setFont(ctx, weight, size, family);
  const width = ctx.measureText(String(text)).width;
  ctx.restore();
  return width;
}

export function wrapText(ctx, text, maxWidth, weight = 500, size = 16, family = FONT_SANS) {
  ctx.save();
  setFont(ctx, weight, size, family);
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

export function drawCapsule(ctx, text, x, y, options = {}) {
  const size = options.size ?? 13;
  const weight = options.weight ?? 700;
  const padX = options.padX ?? 10;
  const height = options.height ?? 26;
  const icon = options.icon ?? null;
  const iconSize = icon ? size + 4 : 0;
  const gap = icon ? 6 : 0;
  const textWidth = measureText(ctx, text, weight, size, options.family ?? FONT_SANS);
  const width = textWidth + padX * 2 + iconSize + gap;
  const left = options.align === 'center' ? x - width / 2 : options.align === 'right' ? x - width : x;
  const top = y - height / 2;
  ctx.save();
  if (options.alpha !== undefined) ctx.globalAlpha = options.alpha;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  fillRoundRect(ctx, left, top, width, height, height / 2, options.fill ?? 'rgba(18, 34, 32, 0.88)');
  ctx.shadowColor = 'transparent';
  strokeRoundRect(ctx, left + 0.5, top + 0.5, width - 1, height - 1, height / 2, options.border ?? 'rgba(255, 231, 179, 0.34)', 1);
  if (icon) drawIcon(ctx, icon, left + padX + iconSize / 2, top + height / 2, iconSize, options.iconColor ?? COLORS.gold);
  drawText(ctx, text, left + padX + iconSize + gap, top + height / 2 + 1, {
    size, weight, family: options.family ?? FONT_SANS, fill: options.color ?? COLORS.cream, baseline: 'middle',
  });
  ctx.restore();
  return { x: left, y: top, w: width, h: height };
}

export function drawDiamond(ctx, x, y, radius, fill = COLORS.gold, stroke = null, lineWidth = 2) {
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function drawStarPath(ctx, x, y, outer, inner, points = 5, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = rotation + (i * Math.PI) / points;
    const radius = i % 2 === 0 ? outer : inner;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawFlame(ctx, x, y, size, time = 0, alpha = 1, color = '#ffd16b') {
  const flicker = 1 + Math.sin(time * 8.3 + x * 0.03) * 0.07;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(1, flicker);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.bezierCurveTo(size * 0.7, -size * 0.34, size * 0.6, size * 0.3, 0, size * 0.6);
  ctx.bezierCurveTo(-size * 0.66, size * 0.24, -size * 0.46, -size * 0.26, 0, -size);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.46);
  ctx.bezierCurveTo(size * 0.32, -size * 0.02, size * 0.26, size * 0.28, 0, size * 0.44);
  ctx.bezierCurveTo(-size * 0.32, size * 0.2, -size * 0.2, -size * 0.04, 0, -size * 0.46);
  ctx.fillStyle = '#fff4c4';
  ctx.fill();
  ctx.restore();
}

export function drawShardShape(ctx, x, y, size, color = '#9ff0df', time = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 1.4 + x * 0.01) * 0.16);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.58, -size * 0.08);
  ctx.lineTo(size * 0.28, size * 0.88);
  ctx.lineTo(-size * 0.28, size * 0.88);
  ctx.lineTo(-size * 0.58, -size * 0.08);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.18, -size * 0.06);
  ctx.lineTo(-size * 0.12, size * 0.18);
  ctx.lineTo(-size * 0.44, -size * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawArrow(ctx, x, y, size, angle, color = COLORS.gold, stroke = 'rgba(11, 24, 24, 0.72)') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.72, -size * 0.6);
  ctx.lineTo(-size * 0.34, 0);
  ctx.lineTo(-size * 0.72, size * 0.6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1.4, size * 0.14);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

// A compact icon language used consistently by world markers, map, legend and HUD.
export function drawIcon(ctx, name, x, y, size, color = COLORS.gold, secondary = null) {
  const s = size / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.6, size * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (name) {
    case 'flame':
      drawFlame(ctx, 0, s * 0.2, s * 0.94, 0, 1, color);
      break;
    case 'lantern': {
      ctx.beginPath();
      ctx.arc(0, -s * 0.02, s * 0.42, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, -s * 0.64, s * 0.26, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, -s * 0.36);
      ctx.lineTo(s * 0.55, -s * 0.36);
      ctx.moveTo(-s * 0.46, s * 0.38);
      ctx.lineTo(s * 0.46, s * 0.38);
      ctx.stroke();
      break;
    }
    case 'shard':
    case 'crystal':
      drawShardShape(ctx, 0, 0, s * 0.9, color, 0);
      break;
    case 'diamond':
    case 'marker':
      drawDiamond(ctx, 0, 0, s * 0.78, color, 'rgba(18, 32, 30, 0.78)', Math.max(1.2, size * 0.08));
      break;
    case 'eye':
    case 'view':
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.9, s * 0.52, 0, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.28, 0, TAU);
      ctx.fill();
      break;
    case 'town':
    case 'market':
      ctx.beginPath();
      ctx.moveTo(-s * 0.85, 0);
      ctx.lineTo(0, -s * 0.82);
      ctx.lineTo(s * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-s * 0.55, 0, s * 1.1, s * 0.66);
      ctx.fillStyle = 'rgba(20, 38, 35, 0.55)';
      ctx.fillRect(-s * 0.17, s * 0.16, s * 0.34, s * 0.5);
      break;
    case 'lake':
      ctx.beginPath();
      ctx.moveTo(-s * 0.9, -s * 0.1);
      ctx.bezierCurveTo(-s * 0.5, -s * 0.55, -s * 0.2, s * 0.28, s * 0.16, -s * 0.12);
      ctx.bezierCurveTo(s * 0.45, -s * 0.42, s * 0.65, s * 0.12, s * 0.9, -s * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.72, s * 0.42);
      ctx.bezierCurveTo(-s * 0.2, s * 0.08, s * 0.16, s * 0.68, s * 0.74, s * 0.3);
      ctx.stroke();
      break;
    case 'windmill':
      ctx.beginPath();
      ctx.moveTo(-s * 0.48, s * 0.86);
      ctx.lineTo(-s * 0.24, -s * 0.12);
      ctx.lineTo(s * 0.24, -s * 0.12);
      ctx.lineTo(s * 0.48, s * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.8, size * 0.12);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.28);
        ctx.lineTo(Math.cos(a) * s * 0.86, -s * 0.28 + Math.sin(a) * s * 0.86);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -s * 0.28, s * 0.12, 0, TAU);
      ctx.fill();
      break;
    case 'forest':
    case 'tree':
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.95);
      ctx.lineTo(s * 0.6, -s * 0.18);
      ctx.lineTo(s * 0.28, -s * 0.18);
      ctx.lineTo(s * 0.82, s * 0.45);
      ctx.lineTo(-s * 0.82, s * 0.45);
      ctx.lineTo(-s * 0.28, -s * 0.18);
      ctx.lineTo(-s * 0.6, -s * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-s * 0.12, s * 0.35, s * 0.24, s * 0.54);
      break;
    case 'mountain':
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.78);
      ctx.lineTo(-s * 0.28, -s * 0.66);
      ctx.lineTo(s * 0.08, -s * 0.08);
      ctx.lineTo(s * 0.42, -s * 0.94);
      ctx.lineTo(s, s * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.moveTo(-s * 0.28, -s * 0.66);
      ctx.lineTo(-s * 0.08, -s * 0.26);
      ctx.lineTo(s * 0.16, -s * 0.32);
      ctx.lineTo(s * 0.42, -s * 0.94);
      ctx.lineTo(s * 0.64, -s * 0.38);
      ctx.lineTo(s * 0.34, -s * 0.48);
      ctx.lineTo(s * 0.16, -s * 0.18);
      ctx.lineTo(-s * 0.08, -s * 0.16);
      ctx.closePath();
      ctx.fill();
      break;
    case 'ruin':
    case 'arch':
      ctx.beginPath();
      ctx.moveTo(-s * 0.86, s * 0.8);
      ctx.lineTo(-s * 0.86, -s * 0.1);
      ctx.quadraticCurveTo(-s * 0.78, -s * 0.84, 0, -s * 0.84);
      ctx.quadraticCurveTo(s * 0.78, -s * 0.84, s * 0.86, -s * 0.1);
      ctx.lineTo(s * 0.86, s * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, s * 0.8);
      ctx.lineTo(-s * 0.36, -s * 0.04);
      ctx.quadraticCurveTo(-s * 0.3, -s * 0.42, 0, -s * 0.42);
      ctx.quadraticCurveTo(s * 0.3, -s * 0.42, s * 0.36, -s * 0.04);
      ctx.lineTo(s * 0.36, s * 0.8);
      ctx.stroke();
      break;
    case 'lighthouse':
      ctx.beginPath();
      ctx.moveTo(-s * 0.72, s * 0.86);
      ctx.lineTo(-s * 0.36, -s * 0.28);
      ctx.lineTo(s * 0.36, -s * 0.28);
      ctx.lineTo(s * 0.72, s * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-s * 0.46, -s * 0.62, s * 0.92, s * 0.34);
      ctx.beginPath();
      ctx.moveTo(-s * 0.58, -s * 0.62);
      ctx.lineTo(0, -s * 0.98);
      ctx.lineTo(s * 0.58, -s * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 247, 207, 0.9)';
      ctx.fillRect(-s * 0.27, -s * 0.54, s * 0.54, s * 0.18);
      ctx.fillStyle = 'rgba(22, 42, 39, 0.55)';
      ctx.fillRect(-s * 0.12, s * 0.24, s * 0.24, s * 0.58);
      break;
    case 'anchor':
      ctx.beginPath();
      ctx.arc(0, -s * 0.72, s * 0.2, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.5);
      ctx.lineTo(0, s * 0.76);
      ctx.moveTo(-s * 0.42, -s * 0.28);
      ctx.lineTo(s * 0.42, -s * 0.28);
      ctx.moveTo(-s * 0.8, s * 0.12);
      ctx.quadraticCurveTo(-s * 0.64, s * 0.84, 0, s * 0.8);
      ctx.quadraticCurveTo(s * 0.64, s * 0.84, s * 0.8, s * 0.12);
      ctx.stroke();
      break;
    case 'shrine':
      ctx.beginPath();
      ctx.moveTo(-s * 0.9, s * 0.8);
      ctx.lineTo(-s * 0.9, 0);
      ctx.quadraticCurveTo(-s * 0.9, -s * 0.8, 0, -s * 0.9);
      ctx.quadraticCurveTo(s * 0.9, -s * 0.8, s * 0.9, 0);
      ctx.lineTo(s * 0.9, s * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, s * 0.18, s * 0.3, 0, TAU);
      ctx.fill();
      break;
    case 'bell':
      ctx.beginPath();
      ctx.moveTo(-s * 0.72, s * 0.48);
      ctx.quadraticCurveTo(-s * 0.42, s * 0.12, -s * 0.46, -s * 0.36);
      ctx.quadraticCurveTo(-s * 0.38, -s * 0.84, 0, -s * 0.86);
      ctx.quadraticCurveTo(s * 0.38, -s * 0.84, s * 0.46, -s * 0.36);
      ctx.quadraticCurveTo(s * 0.42, s * 0.12, s * 0.72, s * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, s * 0.68, s * 0.22, 0, TAU);
      ctx.fill();
      break;
    case 'hive':
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.1, s * 0.65, s * 0.8, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40, 35, 25, 0.5)';
      ctx.lineWidth = Math.max(1.2, size * 0.07);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.56, -s * 0.1 + i * s * 0.28);
        ctx.lineTo(s * 0.56, -s * 0.1 + i * s * 0.28);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(35, 39, 32, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.42, s * 0.2, s * 0.26, 0, 0, TAU);
      ctx.fill();
      break;
    case 'sheep':
      ctx.beginPath();
      ctx.arc(-s * 0.42, -s * 0.1, s * 0.44, 0, TAU);
      ctx.arc(0, -s * 0.32, s * 0.48, 0, TAU);
      ctx.arc(s * 0.42, -s * 0.08, s * 0.43, 0, TAU);
      ctx.arc(0, s * 0.18, s * 0.52, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(31, 42, 39, 0.86)';
      ctx.beginPath();
      ctx.ellipse(s * 0.64, s * 0.2, s * 0.28, s * 0.34, -0.2, 0, TAU);
      ctx.fill();
      ctx.fillRect(-s * 0.36, s * 0.46, s * 0.16, s * 0.42);
      ctx.fillRect(s * 0.16, s * 0.46, s * 0.16, s * 0.42);
      break;
    case 'cart':
      ctx.beginPath();
      ctx.moveTo(-s * 0.8, -s * 0.02);
      ctx.lineTo(s * 0.76, -s * 0.02);
      ctx.lineTo(s * 0.54, s * 0.38);
      ctx.lineTo(-s * 0.56, s * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-s * 0.46, s * 0.52, s * 0.26, 0, TAU);
      ctx.arc(s * 0.46, s * 0.52, s * 0.26, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, -s * 0.04);
      ctx.quadraticCurveTo(s * 0.2, -s * 0.9, s * 0.68, -s * 0.82);
      ctx.quadraticCurveTo(s * 0.58, -s * 0.32, s * 0.3, -s * 0.04);
      ctx.closePath();
      ctx.fill();
      break;
    case 'sun':
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.46, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s * 0.68, Math.sin(a) * s * 0.68);
        ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
        ctx.stroke();
      }
      break;
    case 'moon':
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.8, 0.5, TAU - 0.5);
      ctx.arc(s * 0.3, -s * 0.05, s * 0.62, TAU - 0.62, 0.62, true);
      ctx.closePath();
      ctx.fill();
      break;
    case 'sound':
    case 'mute':
      ctx.beginPath();
      ctx.moveTo(-s * 0.88, -s * 0.24);
      ctx.lineTo(-s * 0.42, -s * 0.24);
      ctx.lineTo(s * 0.02, -s * 0.64);
      ctx.lineTo(s * 0.02, s * 0.64);
      ctx.lineTo(-s * 0.42, s * 0.24);
      ctx.lineTo(-s * 0.88, s * 0.24);
      ctx.closePath();
      ctx.fill();
      if (name === 'sound') {
        ctx.beginPath();
        ctx.arc(s * 0.14, 0, s * 0.5, -0.8, 0.8);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(s * 0.3, -s * 0.34);
        ctx.lineTo(s * 0.82, s * 0.34);
        ctx.moveTo(s * 0.82, -s * 0.34);
        ctx.lineTo(s * 0.3, s * 0.34);
        ctx.stroke();
      }
      break;
    case 'honey':
      ctx.beginPath();
      ctx.moveTo(-s * 0.42, -s * 0.7);
      ctx.lineTo(s * 0.42, -s * 0.7);
      ctx.lineTo(s * 0.62, -s * 0.24);
      ctx.lineTo(s * 0.52, s * 0.72);
      ctx.lineTo(-s * 0.52, s * 0.72);
      ctx.lineTo(-s * 0.62, -s * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(-s * 0.42, -s * 0.86, s * 0.84, s * 0.24);
      break;
    case 'compass':
      drawStarPath(ctx, 0, 0, s, s * 0.24, 4, -Math.PI / 2);
      ctx.fill();
      break;
    default:
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.66, 0, TAU);
      ctx.fill();
  }
  ctx.restore();
}
