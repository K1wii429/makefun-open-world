// Six-minute day/night cycle: tint grading, moving shadows, sun/moon, stars, fireflies and vignette.

import { DAY_PHASES, COLORS } from './config.js';
import { clamp, lerp, smoothstep, TAU, hash2 } from './rng.js';
import { drawGlow, drawText } from './draw-utils.js';

const TINT_RE = /rgba?\(([^)]+)\)/;
const STAR_COUNT = 138;

function parseTint(text) {
  const match = TINT_RE.exec(text);
  if (!match) return [18, 35, 68, 0.5];
  const nums = match[1].split(',').map((value) => Number(value.trim()));
  return [nums[0] ?? 18, nums[1] ?? 35, nums[2] ?? 68, nums[3] ?? 0.5];
}

const PHASES = DAY_PHASES.map((phase) => ({ ...phase, tintRgba: parseTint(phase.tint) }));

function ease(t) {
  return t * t * (3 - 2 * t);
}

export function getLighting(dayT) {
  const t = ((dayT % 1) + 1) % 1;
  let a = PHASES[0];
  let b = PHASES[PHASES.length - 1];
  for (let i = 0; i < PHASES.length - 1; i++) {
    if (t >= PHASES[i].t && t <= PHASES[i + 1].t) {
      a = PHASES[i];
      b = PHASES[i + 1];
      break;
    }
  }
  const span = b.t - a.t || 1;
  const f = ease(clamp((t - a.t) / span, 0, 1));
  const tint = [0, 1, 2, 3].map((i) => lerp(a.tintRgba[i], b.tintRgba[i], f));
  const shadow = [0, 1, 2].map((i) => lerp(a.shadow[i], b.shadow[i], f));
  const lamps = lerp(a.lamps, b.lamps, f);
  const stars = lerp(a.stars, b.stars, f);
  const warm = lerp(a.warm, b.warm, f);
  let phaseName = a.name;
  if (f > 0.5) phaseName = b.name;
  let label = a.label;
  if (f > 0.5) label = b.label;
  const isNight = t > 0.825 || t < 0.215;
  const isDusk = t > 0.70 && t <= 0.86;
  return {
    dayT: t,
    tint: `rgba(${tint[0].toFixed(0)}, ${tint[1].toFixed(0)}, ${tint[2].toFixed(0)}, ${tint[3].toFixed(3)})`,
    tintRgba: tint,
    shadow: { dx: shadow[0], dy: shadow[1], alpha: shadow[2] },
    lamps,
    stars,
    warm,
    sky: a.sky,
    skyNext: b.sky,
    phaseName,
    label,
    isNight,
    isDusk,
    golden: clamp(warm / 0.42, 0, 1),
    sunProgress: t,
  };
}

export function advanceDay(dayT, dt, cycleSeconds = 360) {
  return (dayT + dt / cycleSeconds) % 1;
}

export function formatClock(dayT) {
  const hours = dayT * 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${suffix}`;
}

function drawStars(ctx, w, h, lighting, time) {
  if (lighting.stars <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < STAR_COUNT; i++) {
    const sx = hash2(i + 3, 17, 9) * w;
    const sy = Math.pow(hash2(i + 11, 29, 5), 1.35) * h * 0.78;
    const depth = 1 - sy / (h * 0.86);
    const twinkle = 0.62 + 0.38 * Math.sin(time * (0.7 + (i % 9) * 0.17) + i * 2.13);
    const alpha = lighting.stars * twinkle * (0.3 + depth * 0.7);
    const radius = 0.7 + hash2(i, 51, 3) * 1.35;
    ctx.fillStyle = i % 7 === 0 ? `rgba(255, 225, 168, ${alpha})` : `rgba(218, 240, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, TAU);
    ctx.fill();
    if (i % 19 === 0) {
      ctx.strokeStyle = `rgba(255, 244, 213, ${alpha * 0.72})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy);
      ctx.lineTo(sx + 4, sy);
      ctx.moveTo(sx, sy - 4);
      ctx.lineTo(sx, sy + 4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCelestial(ctx, w, h, lighting, time) {
  const t = lighting.dayT;
  const sunHeight = Math.sin(((t - 0.22) / 0.58) * Math.PI);
  if (sunHeight > 0.03) {
    const sx = w * 0.675 + Math.cos((t - 0.22) * 9) * 24;
    const sy = 102 - sunHeight * 22;
    const warmth = clamp((t - 0.55) / 0.25, 0, 1);
    const color = warmth > 0.3 ? '#ffc078' : '#fff0b6';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, sx, sy, 92 + sunHeight * 24, color, 0.22 + lighting.warm * 0.26);
    ctx.fillStyle = warmth > 0.35 ? 'rgba(255, 190, 112, 0.72)' : 'rgba(255, 244, 198, 0.62)';
    ctx.beginPath();
    ctx.arc(sx, sy, 18 + sunHeight * 3, 0, TAU);
    ctx.fill();
    if (warmth > 0.1) {
      ctx.strokeStyle = `rgba(255, 206, 133, ${0.12 + warmth * 0.16})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const a = i * 0.628 + time * 0.03;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * 30, sy + Math.sin(a) * 30);
        ctx.lineTo(sx + Math.cos(a) * (48 + warmth * 22), sy + Math.sin(a) * (48 + warmth * 22));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  const moonHeight = Math.cos(((t - 0.82) / 0.34) * Math.PI);
  if (lighting.stars > 0.04 || t > 0.78 || t < 0.24) {
    const mx = w * 0.655 + Math.sin(t * 5) * 26;
    const my = 98 + Math.sin(t * 2.2) * 8;
    const alpha = clamp(Math.max(lighting.stars, 0.18), 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, mx, my, 86, '#a7d3ee', 0.2);
    ctx.fillStyle = 'rgba(240, 238, 213, 0.86)';
    ctx.beginPath();
    ctx.arc(mx, my, 16, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(133, 161, 190, 0.26)';
    ctx.beginPath();
    ctx.arc(mx + 7, my - 5, 3.2, 0, TAU);
    ctx.arc(mx - 5, my + 4, 2.3, 0, TAU);
    ctx.arc(mx + 1, my + 8, 1.7, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

export function drawSkyOverlay(ctx, w, h, lighting, time) {
  const [r, g, b, a] = lighting.tintRgba;
  ctx.save();
  // Deep ambient tint: cool at night, rose-amber at golden hour.
  ctx.fillStyle = `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${a})`;
  ctx.fillRect(0, 0, w, h);

  // A soft sky-band illusion keeps the top of the screen airy behind the compass and minimap.
  const skyAlpha = lighting.isNight ? 0.30 : 0.10 + lighting.warm * 0.1;
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.52);
  grad.addColorStop(0, lighting.isNight ? `rgba(15, 31, 58, ${skyAlpha})` : `rgba(255, 214, 152, ${skyAlpha})`);
  grad.addColorStop(0.55, `rgba(255, 190, 130, ${skyAlpha * 0.3})`);
  grad.addColorStop(1, 'rgba(255, 190, 130, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h * 0.52);

  if (lighting.warm > 0.08) {
    const warmGrad = ctx.createLinearGradient(w, 0, w * 0.2, h * 0.72);
    warmGrad.addColorStop(0, `rgba(255, 167, 89, ${0.17 + lighting.warm * 0.17})`);
    warmGrad.addColorStop(0.5, `rgba(255, 144, 108, ${lighting.warm * 0.11})`);
    warmGrad.addColorStop(1, 'rgba(255, 150, 110, 0)');
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = warmGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  drawStars(ctx, w, h, lighting, time);
  drawCelestial(ctx, w, h, lighting, time);
}

export function drawVignette(ctx, w, h, lighting) {
  ctx.save();
  // Warm top-right bloom and a cinematic edge falloff.
  if (lighting.warm > 0.05) {
    const bloom = ctx.createRadialGradient(w * 0.69, h * 0.14, 20, w * 0.69, h * 0.14, Math.max(w, h) * 0.72);
    bloom.addColorStop(0, `rgba(255, 193, 108, ${0.08 + lighting.warm * 0.16})`);
    bloom.addColorStop(0.44, `rgba(255, 155, 92, ${lighting.warm * 0.07})`);
    bloom.addColorStop(1, 'rgba(255, 150, 90, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  const gradient = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  gradient.addColorStop(0, 'rgba(5, 16, 18, 0)');
  gradient.addColorStop(0.68, 'rgba(5, 16, 18, 0.08)');
  gradient.addColorStop(1, lighting.isNight ? 'rgba(4, 10, 20, 0.56)' : 'rgba(8, 18, 16, 0.38)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// A tiny clock chip for the lower-left hero panel.
export function drawClockChip(ctx, x, y, dayT, lighting) {
  ctx.save();
  ctx.translate(x, y);
  drawGlow(ctx, 0, 0, 22, lighting.isNight ? '#a8d2ee' : '#ffd47e', 0.22);
  if (lighting.isNight) {
    ctx.fillStyle = '#dceaf0';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0.55, TAU - 0.55);
    ctx.arc(3, -1, 5.8, TAU - 0.66, 0.66, true);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffe18c';
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 225, 140, 0.7)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      const a = i * (Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8.5, Math.sin(a) * 8.5);
      ctx.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5);
      ctx.stroke();
    }
  }
  ctx.restore();
  drawText(ctx, `${formatClock(dayT)} · ${lighting.label}`, x + 20, y + 1, {
    size: 12.5, weight: 600, fill: COLORS.creamSoft, baseline: 'middle',
  });
}

export function fireflyIntensity(lighting) {
  return smoothstep(0.18, 0.85, lighting.lamps) * (lighting.isNight ? 1 : 0.45);
}
