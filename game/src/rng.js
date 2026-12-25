// Deterministic randomness and elementary geometry shared by world generation, rendering and tests.

export const TAU = Math.PI * 2;

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, value) {
  return a === b ? 0 : clamp((value - a) / (b - a), 0, 1);
}

export function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= TAU;
  while (angle < -Math.PI) angle += TAU;
  return angle;
}

export function angleDiff(from, to) {
  return wrapAngle(to - from);
}

export function lerpAngle(from, to, t) {
  return from + angleDiff(from, to) * clamp(t, 0, 1);
}

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function dist(ax, ay, bx, by) {
  return Math.sqrt(dist2(ax, ay, bx, by));
}

export function bearingOf(dx, dy) {
  return Math.atan2(dx, -dy);
}

// Small, fast, seedable PRNG. A function plus convenience methods.
export function makeRng(seed = 1) {
  let state = (typeof seed === 'number' ? seed : hashString(String(seed))) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (min, max) => min + (max - min) * next();
  next.int = (min, max) => Math.floor(min + (max - min + 1) * next());
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (probability) => next() < probability;
  next.sign = () => (next() < 0.5 ? -1 : 1);
  next.angle = () => next() * TAU;
  next.fork = (salt = 0) => makeRng((state ^ Math.imul((salt | 0) + 17, 0x85ebca6b)) >>> 0);
  return next;
}

export function hashString(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hash2(x, y, seed = 1) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function valueNoise2D(x, y, seed = 1) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = fade(x - xi);
  const yf = fade(y - yi);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, xf), lerp(c, d, xf), yf);
}

export function fbm2D(x, y, seed = 1, octaves = 4, persistence = 0.5) {
  let amplitude = 1;
  let frequency = 1;
  let total = 0;
  let norm = 0;
  for (let octave = 0; octave < octaves; octave++) {
    total += valueNoise2D(x * frequency, y * frequency, seed + octave * 101) * amplitude;
    norm += amplitude;
    amplitude *= persistence;
    frequency *= 2.03;
  }
  return total / norm;
}

// Signed distance from a point to a line segment, with the closest point.
export function segmentDistance(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lengthSq = abx * abx + aby * aby || 1;
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lengthSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return { distance: Math.hypot(dx, dy), t, x: cx, y: cy };
}

export function distanceToPolyline(px, py, points) {
  let best = Infinity;
  let bestX = 0;
  let bestY = 0;
  let bestIndex = 0;
  let travelled = 0;
  let bestAlong = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const hit = segmentDistance(px, py, a.x, a.y, b.x, b.y);
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (hit.distance < best) {
      best = hit.distance;
      bestX = hit.x;
      bestY = hit.y;
      bestIndex = i;
      bestAlong = travelled + segLen * hit.t;
    }
    travelled += segLen;
  }
  return { distance: best, x: bestX, y: bestY, index: bestIndex, along: bestAlong, total: travelled };
}

export function polylineLength(points) {
  let length = 0;
  for (let i = 0; i < points.length - 1; i++) {
    length += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  }
  return length;
}

export function pointAlongPolyline(points, distance) {
  let remaining = Math.max(0, distance);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (remaining <= segLen || i === points.length - 2) {
      const t = segLen > 0 ? clamp(remaining / segLen, 0, 1) : 0;
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    remaining -= segLen;
  }
  const last = points[points.length - 1] || { x: 0, y: 0 };
  return { x: last.x, y: last.y, angle: 0 };
}

export function hsl(h, s, l, a = 1) {
  return `hsla(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${a})`;
}
