// Heads-up display, overlays and world-space markers: tracker, compass, cart speed, prompts, title, pause, help and ending.

import {
  COLORS, FONT_SANS, FONT_SERIF, TITLE, SUBTITLE, VERSION_LABEL, formatDistance,
} from './config.js';
import {
  WORLD, LANDMARKS, BEACONS, SHARDS, VIEWPOINTS, REGIONS, MAIN_QUESTS, SIDE_TASKS,
} from './world-data.js';
import { clamp, lerp, TAU, wrapAngle, hash2 } from './rng.js';
import {
  drawPanel, drawText, wrapText, fillRoundRect, strokeRoundRect, roundRectPath, drawIcon,
  drawDiamond, drawGlow, drawArrow, drawCapsule, rgba, drawFlame, drawShardShape,
} from './draw-utils.js';
import { drawLightPillar } from './world-lights.js';
import {
  getFocus, getQuestTracker, getQuestTarget, completionPercent, sideTasksDone,
} from './quests.js';
import { HERO_LOOK, drawPortrait } from './sprites.js';
import { drawClockChip, formatClock } from './daynight.js';

const CONTROL_ROWS = [
  ['WASD / Arrows', 'Walk the vale'],
  ['Shift', 'Sprint · stamina'],
  ['F', 'Board / leave sail-cart'],
  ['E / Click', 'Talk · light · interact'],
  ['M / Tab', 'Parchment world map'],
  ['Wheel', 'Zoom 0.7× – 1.6×'],
  ['Left click', 'Set a route pin'],
  ['R', 'Cycle fastest / safest / scenic'],
  ['Q / Right click', 'Clear route pin'],
  ['H', 'Field guide'],
  ['Esc / P', 'Pause'],
  ['0', 'Mute audio'],
];

function drawKeycap(ctx, label, x, y, options = {}) {
  const size = options.size ?? 11;
  const height = options.height ?? 24;
  const padX = options.padX ?? 8;
  ctx.save();
  ctx.font = `700 ${size}px ${FONT_SANS}`;
  const textW = ctx.measureText(label).width;
  const width = options.width ?? Math.max(height, textW + padX * 2);
  fillRoundRect(ctx, x, y - height / 2, width, height, 6, options.fill ?? 'rgba(255, 239, 204, 0.12)');
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  strokeRoundRect(ctx, x + 0.5, y - height / 2 + 0.5, width - 1, height - 1, 6, options.border ?? 'rgba(255, 231, 178, 0.42)', 1.2);
  ctx.shadowColor = 'transparent';
  drawText(ctx, label, x + width / 2, y + 1, {
    size, weight: 700, family: FONT_SANS, fill: options.color ?? COLORS.cream, align: 'center', baseline: 'middle',
  });
  ctx.restore();
  return width;
}

function fitLabel(ctx, text, maxWidth, size = 12) {
  ctx.save();
  ctx.font = `700 ${size}px ${FONT_SANS}`;
  let out = String(text);
  if (ctx.measureText(out).width > maxWidth) {
    while (out.length > 4 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
    out = `${out.trim()}…`;
  }
  ctx.restore();
  return out;
}

function timeString(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function drawFestivalFireworks(ctx, w, h, time, lighting, state) {
  if (!state?.festival?.active) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const palette = ['#ffd36b', '#ff8b61', '#8ce4d3', '#f6a3b6', '#fff0ba', '#b8d9ff'];
  for (let i = 0; i < 6; i++) {
    const cycle = ((time * 0.42 + i * 0.79) % 1 + 1) % 1;
    if (cycle > 0.62) continue;
    const t = cycle / 0.62;
    const cx = w * (0.12 + hash2(i, 31, 7) * 0.76);
    const cy = h * (0.09 + hash2(i, 47, 5) * 0.30);
    const color = palette[i % palette.length];
    const radius = 16 + t * (66 + hash2(i, 17, 3) * 54);
    const alpha = Math.sin(clamp(t, 0, 1) * Math.PI) * 0.74;
    drawGlow(ctx, cx, cy, radius * 1.35, color, alpha * 0.28);
    const count = 18;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * TAU + i * 0.31;
      const wobble = 0.72 + hash2(i * 31 + k, 9, 3) * 0.34;
      const r = radius * wobble;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.7 + t * t * 20;
      const size = 1.6 + (1 - t) * 2.5;
      ctx.fillStyle = rgba(color, alpha * (0.7 + (k % 3) * 0.14));
      ctx.beginPath();
      ctx.arc(px, py, size, 0, TAU);
      ctx.fill();
      if (k % 3 === 0) {
        ctx.strokeStyle = rgba(color, alpha * 0.42);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42 * 0.7);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export class HUD {
  constructor(world, minimap) {
    this.world = world;
    this.minimap = minimap;
    this.buttons = {};
  }

  _topButtons(w, h) {
    return {
      mute: { x: w - 38, y: 39, r: 19 },
      map: { x: w - 80, y: 39, r: 19 },
      help: { x: w - 122, y: 39, r: 19 },
    };
  }

  _pauseRects(w, h) {
    const pw = Math.min(700, w - 80);
    const ph = Math.min(548, h - 76);
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    return {
      panel: { x: px, y: py, w: pw, h: ph },
      resume: { x: px + pw / 2 - 190, y: py + ph - 70, w: 190, h: 46 },
      map: { x: px + pw / 2 + 10, y: py + ph - 70, w: 180, h: 46 },
    };
  }

  _helpRect(w, h) {
    const pw = Math.min(930, w - 70);
    const ph = Math.min(654, h - 64);
    return { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
  }

  _endingRect(w, h) {
    const pw = Math.min(720, w - 80);
    const ph = Math.min(540, h - 66);
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    return {
      panel: { x: px, y: py, w: pw, h: ph },
      continue: { x: px + pw / 2 - 175, y: py + ph - 70, w: 350, h: 46 },
    };
  }

  hitTest(x, y, w, h, state) {
    const top = this._topButtons(w, h);
    for (const key of ['mute', 'map', 'help']) {
      if (Math.hypot(x - top[key].x, y - top[key].y) <= top[key].r + 4) return key;
    }
    if (state.mode === 'title' && !state.shot) {
      if (state.muted !== undefined) {
        const m = top.mute;
        if (Math.hypot(x - m.x, y - m.y) <= m.r + 4) return 'mute';
      }
      return 'start';
    }
    if (state.mode === 'paused') {
      const r = this._pauseRects(w, h);
      const inside = (rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
      if (inside(r.resume)) return 'resume';
      if (inside(r.map)) return 'map';
      if (inside(top.mute) || Math.hypot(x - top.mute.x, y - top.mute.y) <= top.mute.r + 4) return 'mute';
      return 'none';
    }
    if (state.mode === 'help') return 'resume';
    if (state.mode === 'ending') {
      const r = this._endingRect(w, h);
      const c = r.continue;
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return 'endingContinue';
      return 'none';
    }
    return null;
  }

  drawWorldMarkers(ctx, game, camera, time) {
    const state = game.state;
    if (state.mode === 'map' || state.mode === 'title') return;
    const target = getQuestTarget(game);
    const drawTarget = (entry, color, strength) => {
      if (!camera.isVisible(entry.x, entry.y, 210)) return;
      const isBeacon = entry.kind === 'beacon';
      const topY = entry.y - (isBeacon ? 96 : 66);
      const pillarH = isBeacon ? 280 : 190;
      drawLightPillar(ctx, entry.x, topY, pillarH, color, 0.32 * strength, time, isBeacon ? 0.9 : 0.72);
      const diamondY = entry.y - (isBeacon ? 192 : 138) + Math.sin(time * 2.6) * 7;
      ctx.save();
      drawGlow(ctx, entry.x, diamondY, 42, color, 0.34 * strength);
      drawDiamond(ctx, entry.x, diamondY, 16, color, 'rgba(22, 38, 34, 0.92)', 3);
      drawIcon(ctx, entry.icon ?? 'marker', entry.x, diamondY, 16, '#263c34');
      // Three little descending chevrons tie the floating diamond to the pillar.
      ctx.strokeStyle = rgba(color, 0.58 * strength);
      ctx.lineWidth = 2.3;
      for (let i = 0; i < 3; i++) {
        const yy = diamondY + 25 + i * 10;
        ctx.beginPath();
        ctx.moveTo(entry.x - 6, yy);
        ctx.lineTo(entry.x, yy + 5.5);
        ctx.lineTo(entry.x + 6, yy);
        ctx.stroke();
      }
      ctx.restore();
    };
    if (!state.festival.active) drawTarget(target, '#ffd36b', 1);
    if (state.customPin) drawTarget({ ...state.customPin, kind: 'pin', icon: 'marker' }, '#65e3d2', 0.72);
  }

  _drawScreenMarkers(ctx, game, camera, w, h, time, tracker) {
    const state = game.state;
    if (state.mode !== 'playing' || state.dialogue?.active) return;
    const target = state.customPin && state.route?.mode === 'pin' ? state.route.target : getQuestTarget(game);
    if (!target) return;
    const sp = camera.worldToScreen(target.x, target.y, w, h);
    const padLeft = 64;
    const padRight = 74;
    const padTop = 86;
    const padBottom = state.dialogue?.active ? 230 : 150;
    const onScreen = sp.x > padLeft && sp.x < w - padRight && sp.y > padTop && sp.y < h - padBottom;
    const color = target.kind === 'pin' ? '#65e3d2' : '#ffd36b';
    const dist = tracker.distanceText;
    if (onScreen) {
      if (state.shot === 'cover' || state.shot === 'cart' || state.shot === 'night') {
        // The tracker already names this destination; a restrained floating label keeps the vista clean.
      } else {
        const lift = target.kind === 'beacon' ? 192 : target.kind === 'festival' ? 84 : 138;
        const anchor = camera.worldToScreen(target.x, target.y - lift, w, h);
        const bob = Math.sin(time * 2.6) * 4;
        const label = `${target.kind === 'pin' ? 'Route pin' : target.shortObjective ?? target.label}  ·  ${dist}`;
        const cx = clamp(anchor.x, 128, w - (state.mode === 'playing' ? 290 : 140));
        const cy = clamp(anchor.y - 32 + bob, 86, h - 180);
        drawCapsule(ctx, label, cx, cy, {
          align: 'center', size: 11.5, weight: 700, fill: 'rgba(18, 35, 32, 0.9)', border: rgba(color, 0.56),
          color: COLORS.cream, padX: 12, height: 27, radius: 12, icon: target.icon ?? 'marker', iconColor: color,
        });
      }
      return;
    }
    // Off-screen pointer hugs a safe screen edge.
    const cx = w / 2;
    const cy = h / 2;
    const vx = sp.x - cx;
    const vy = sp.y - cy;
    const maxX = w / 2 - 74;
    const maxY = h / 2 - 108;
    const scale = Math.min(maxX / Math.max(1, Math.abs(vx)), maxY / Math.max(1, Math.abs(vy)));
    const ex = clamp(cx + vx * scale, 66, w - 74);
    const ey = clamp(cy + vy * scale, 90, h - 164);
    const pulse = 0.86 + 0.14 * Math.sin(time * 4.2);
    ctx.save();
    drawGlow(ctx, ex, ey, 28 * pulse, color, 0.44);
    drawDiamond(ctx, ex, ey, 12.5, color, 'rgba(19, 34, 31, 0.94)', 2.6);
    drawIcon(ctx, target.icon ?? 'marker', ex, ey, 12, '#263d35');
    drawArrow(ctx, ex, ey, 24, Math.atan2(vy, vx), rgba(color, 0.9), null);
    const label = `${target.kind === 'pin' ? 'Pin' : target.shortObjective ?? target.label} · ${dist}`;
    const ly = ey > h / 2 ? ey - 36 : ey + 36;
    drawCapsule(ctx, fitLabel(ctx, label, 210, 11), clamp(ex, 120, w - 120), ly, {
      align: 'center', size: 11, weight: 700, fill: 'rgba(18, 35, 32, 0.92)', border: rgba(color, 0.52),
      color: COLORS.cream, padX: 10, height: 25, radius: 10,
    });
    ctx.restore();
  }

  _drawQuestTracker(ctx, game, w, h, time) {
    const state = game.state;
    const tracker = getQuestTracker(game);
    const x = 22;
    const y = 22;
    const pw = 368;
    const ph = 146;
    drawPanel(ctx, x, y, pw, ph, {
      fill: 'rgba(15, 31, 29, 0.925)', border: 'rgba(255, 224, 163, 0.38)', radius: 18,
      shadowColor: 'rgba(2, 10, 11, 0.5)', shadowBlur: 20, shadowOffsetY: 7,
    });
    fillRoundRect(ctx, x + 16, y + 12, 4, 122, 2, tracker.pin ? COLORS.pin : COLORS.gold);
    // Header and five beacon pips.
    drawText(ctx, tracker.kicker, x + 31, y + 23, {
      size: 10.5, weight: 700, family: FONT_SANS, fill: tracker.pin ? COLORS.pin : COLORS.gold,
      baseline: 'middle', letterSpacing: 1.35,
    });
    for (let i = 0; i < MAIN_QUESTS.length; i++) {
      const px = x + pw - 24 - (4 - i) * 14;
      const lit = i < state.litBeacons.size;
      ctx.fillStyle = lit ? '#ffd36b' : 'rgba(255, 238, 202, 0.14)';
      ctx.strokeStyle = lit ? 'rgba(255, 238, 186, 0.9)' : 'rgba(255, 230, 179, 0.36)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, y + 23, 4.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (lit) {
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc(px - 1.2, y + 21.5, 1.3, 0, TAU);
        ctx.fill();
      }
    }
    drawText(ctx, tracker.title, x + 30, y + 49, {
      family: FONT_SERIF, weight: 700, size: 22, fill: COLORS.cream, baseline: 'middle',
      shadow: 'rgba(0,0,0,0.38)', shadowBlur: 4, shadowOffsetY: 2,
    });
    fillRoundRect(ctx, x + 24, y + 66, pw - 48, 1, 0.5, 'rgba(255, 230, 178, 0.16)');

    // Objective icon medallion.
    const iconX = x + 42;
    const iconY = y + 94;
    drawGlow(ctx, iconX, iconY, 29, tracker.pin ? '#65e3d2' : '#ffd36b', 0.24);
    ctx.fillStyle = tracker.pin ? 'rgba(77, 191, 181, 0.18)' : 'rgba(255, 208, 106, 0.16)';
    ctx.strokeStyle = tracker.pin ? 'rgba(101, 227, 210, 0.64)' : 'rgba(255, 213, 123, 0.64)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(iconX, iconY, 21, 0, TAU);
    ctx.fill();
    ctx.stroke();
    drawIcon(ctx, tracker.target.icon ?? 'marker', iconX, iconY, 22, tracker.pin ? COLORS.pin : COLORS.gold);

    // Objective text.
    const textX = x + 74;
    const coverObjective = state.shot === 'cover';
    const objectiveText = coverObjective ? tracker.objective : (tracker.shortObjective ?? tracker.objective);
    const objectiveSize = coverObjective ? 15 : 16.5;
    const obj = fitLabel(ctx, objectiveText, 218, objectiveSize);
    drawText(ctx, obj, textX, y + 84, {
      size: objectiveSize, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle',
    });
    // Beacon steps lead with the short landmark name ("Harbor Beacon") and spell the full task out
    // underneath; talk steps keep the destination landmark as their subtitle.
    const beaconStep = tracker.target.kind === 'beacon';
    const sub = beaconStep
      ? `${tracker.objective} · ${tracker.distanceText}`
      : `${tracker.target.landmarkName}  ·  ${tracker.distanceText}`;
    const subSize = beaconStep ? 12 : 12.3;
    if (state.shot !== 'cover') {
      const subText = beaconStep ? sub : sub.replace('Bellwake Lighthouse', 'Harbor Beacon');
      drawText(ctx, fitLabel(ctx, subText, 226, subSize), textX, y + 105, {
        size: subSize, weight: 700, family: FONT_SANS, fill: tracker.pin ? COLORS.pin : COLORS.gold, baseline: 'middle',
      });
    }
    const hintLine = tracker.done ? 'Festival time · explore freely' : `${tracker.profileName} route · R switch${state.customPin ? ' · Q clear' : ''}`;
    drawText(ctx, hintLine, textX, y + 124, {
      size: 10.8, weight: 600, family: FONT_SANS, fill: 'rgba(242, 228, 197, 0.68)', baseline: 'middle',
    });

    // Direction dial (north-up compass arrow).
    const dialX = x + pw - 36;
    const dialY = y + 99;
    ctx.fillStyle = 'rgba(255, 244, 216, 0.055)';
    ctx.strokeStyle = 'rgba(255, 230, 179, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 25, 0, TAU);
    ctx.fill();
    ctx.stroke();
    drawText(ctx, 'N', dialX, dialY - 18, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(245, 230, 197, 0.68)', align: 'center', baseline: 'middle',
    });
    const focus = getFocus(game);
    const worldAngle = Math.atan2(tracker.target.y - focus.y, tracker.target.x - focus.x);
    drawArrow(ctx, dialX, dialY, 14.5, worldAngle, tracker.pin ? COLORS.pin : COLORS.gold, 'rgba(17, 31, 29, 0.92)');
    ctx.fillStyle = 'rgba(255, 240, 204, 0.72)';
    ctx.beginPath();
    ctx.arc(dialX, dialY, 2.3, 0, TAU);
    ctx.fill();

    // The always-present tracker line doubles as the readable cover callout.
    if (state.shot === 'cover') {
      // Compact, high-contrast distance badge for the cover vista.
      drawCapsule(ctx, `${tracker.objective}  ·  ${tracker.distanceText}`, x + 74, y + 105, {
        size: 12.3, weight: 700, fill: 'rgba(255, 211, 107, 0.13)', border: 'rgba(255, 213, 123, 0.44)',
        color: '#ffe098', padX: 8, height: 23, radius: 9, icon: 'flame',
      });
    }

    // Slim side-task strip.
    const stripY = y + ph + 9;
    drawPanel(ctx, x, stripY, pw, 38, {
      fill: 'rgba(15, 31, 29, 0.86)', border: 'rgba(255, 224, 163, 0.25)', radius: 13,
      shadowColor: 'rgba(2, 10, 11, 0.36)', shadowBlur: 12, shadowOffsetY: 4, innerHighlight: false,
    });
    const honeyDone = state.side.honey.stage === 'done';
    const honeyCarry = state.side.honey.stage === 'carrying';
    const sheep = state.side.sheep;
    const bells = state.side.bells;
    const items = [
      { icon: 'hive', label: honeyDone ? 'Honey ✓' : honeyCarry ? 'Deliver' : 'Honey', done: honeyDone, active: honeyCarry },
      { icon: 'sheep', label: sheep.done ? 'Lambs ✓' : sheep.active ? `${sheep.found.size}/3` : 'Lambs', done: sheep.done, active: sheep.active },
      { icon: 'bell', label: bells.done ? 'Bells ✓' : bells.active ? `${bells.index}/3` : 'Bells', done: bells.done, active: bells.active },
    ];
    for (let i = 0; i < items.length; i++) {
      const ix = x + 12 + i * 114;
      const item = items[i];
      const color = item.done ? '#9ee0a7' : item.active ? COLORS.gold : 'rgba(242, 226, 194, 0.62)';
      drawIcon(ctx, item.icon, ix + 15, stripY + 19, 15, color);
      drawText(ctx, item.label, ix + 29, stripY + 20, {
        size: 11, weight: 700, family: FONT_SANS, fill: color, baseline: 'middle',
      });
    }
  }

  _drawCompass(ctx, game, w, h, time) {
    const state = game.state;
    const focus = getFocus(game);
    const cw = Math.min(488, Math.max(350, w - 790));
    const x = (w - cw) / 2;
    const y = 18;
    const ch = 44;
    const cx = x + cw / 2;
    const halfFov = 1.18;
    const usable = cw / 2 - 22;
    const headingFromNorth = focus.heading + Math.PI / 2;
    drawPanel(ctx, x, y, cw, ch, {
      fill: 'rgba(15, 31, 29, 0.87)', border: 'rgba(255, 224, 163, 0.3)', radius: 22,
      shadowColor: 'rgba(2, 10, 11, 0.42)', shadowBlur: 14, shadowOffsetY: 5, innerHighlight: false,
    });
    ctx.save();
    roundRectPath(ctx, x + 5, y + 2, cw - 10, ch - 4, 19);
    ctx.clip();
    // Fine degree ticks.
    for (let deg = -80; deg <= 80; deg += 10) {
      const rel = (deg * Math.PI) / 180;
      if (Math.abs(rel) > halfFov) continue;
      const px = cx + (rel / halfFov) * usable;
      const major = deg % 30 === 0;
      ctx.strokeStyle = major ? 'rgba(255, 236, 198, 0.36)' : 'rgba(255, 236, 198, 0.16)';
      ctx.lineWidth = major ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(px, y + ch - (major ? 9 : 6));
      ctx.lineTo(px, y + ch - 3);
      ctx.stroke();
    }
    // Cardinal directions.
    const cardinals = [
      { label: 'N', bearing: 0, color: '#ffd36b' },
      { label: 'E', bearing: Math.PI / 2, color: 'rgba(255, 244, 217, 0.8)' },
      { label: 'S', bearing: Math.PI, color: 'rgba(255, 244, 217, 0.6)' },
      { label: 'W', bearing: -Math.PI / 2, color: 'rgba(255, 244, 217, 0.8)' },
    ];
    for (const card of cardinals) {
      const rel = wrapAngle(card.bearing - headingFromNorth);
      if (Math.abs(rel) > halfFov) continue;
      const px = cx + (rel / halfFov) * usable;
      drawText(ctx, card.label, px, y + 12, {
        size: 11.5, weight: 700, family: FONT_SANS, fill: card.color, align: 'center', baseline: 'middle',
      });
    }
    // Major landmark ticks, with icons and tiny short names.
    const ticks = [];
    for (const lm of LANDMARKS) {
      if (!lm.major) continue;
      const bearing = Math.atan2(lm.x - focus.x, -(lm.y - focus.y));
      const rel = wrapAngle(bearing - headingFromNorth);
      if (Math.abs(rel) > halfFov - 0.03) continue;
      ticks.push({ lm, rel, bearing });
    }
    // Active destination takes priority; keep labels at least ~0.34 rad apart so short names never collide.
    const target = getQuestTarget(game);
    let targetTick = null;
    if (target.landmarkId && MAIN_QUESTS.length) {
      const lm = LANDMARKS.find((entry) => entry.id === target.landmarkId);
      if (lm) {
        const bearing = Math.atan2(lm.x - focus.x, -(lm.y - focus.y));
        const rel = wrapAngle(bearing - headingFromNorth);
        if (Math.abs(rel) <= halfFov) targetTick = { lm, rel, bearing, target: true };
      }
    }
    ticks.sort((a, b) => Math.abs(a.rel) - Math.abs(b.rel));
    const picked = [];
    for (const tick of ticks) {
      if (picked.length >= 5) break;
      if (tick.lm.id === target.landmarkId) continue;
      if (targetTick && Math.abs(tick.rel - targetTick.rel) < 0.34) continue;
      if (picked.some((p) => Math.abs(p.rel - tick.rel) < 0.34)) continue;
      picked.push(tick);
    }
    if (targetTick) picked.push(targetTick);
    for (const tick of picked) {
      const px = cx + (tick.rel / halfFov) * usable;
      const labelX = clamp(px, x + 46, x + cw - 46);
      const color = tick.target ? '#ffe192' : 'rgba(244, 229, 196, 0.7)';
      ctx.strokeStyle = tick.target ? 'rgba(255, 212, 116, 0.9)' : 'rgba(255, 231, 181, 0.42)';
      ctx.lineWidth = tick.target ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(px, y + ch - 4);
      ctx.lineTo(px, y + ch - 9);
      ctx.stroke();
      drawIcon(ctx, tick.lm.icon, labelX, y + 20, tick.target ? 13.5 : 12, color);
      drawText(ctx, fitLabel(ctx, tick.lm.shortName, 78, 8.2), labelX, y + 32, {
        size: 8.2, weight: 700, family: FONT_SANS, fill: color, align: 'center', baseline: 'middle',
        shadow: 'rgba(6, 16, 16, 0.9)', shadowBlur: 3,
      });
    }
    ctx.restore();
    // Fixed centre caret.
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.moveTo(cx, y + ch - 5);
    ctx.lineTo(cx - 5.5, y + ch + 3);
    ctx.lineTo(cx + 5.5, y + ch + 3);
    ctx.closePath();
    ctx.fill();
  }

  _drawCounters(ctx, game, w, h, time) {
    const state = game.state;
    const buttons = this._topButtons(w, h);
    const pw = 236;
    const x = w - 392;
    const y = 18;
    drawPanel(ctx, x, y, pw, 42, {
      fill: 'rgba(15, 31, 29, 0.875)', border: 'rgba(255, 224, 163, 0.28)', radius: 21,
      shadowColor: 'rgba(2, 10, 11, 0.4)', shadowBlur: 13, shadowOffsetY: 4, innerHighlight: false,
    });
    drawShardShape(ctx, x + 23, y + 21, 11, '#9ff0df', time);
    drawText(ctx, `${state.shards.size}/${SHARDS.length}`, x + 38, y + 22, {
      size: 12.5, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle',
    });
    drawText(ctx, 'SHARDS', x + 76, y + 22, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(243, 228, 195, 0.58)', baseline: 'middle', letterSpacing: 0.7,
    });
    ctx.strokeStyle = 'rgba(255, 230, 179, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 118, y + 11); ctx.lineTo(x + 118, y + 31); ctx.stroke();
    drawIcon(ctx, 'eye', x + 136, y + 21, 17, COLORS.teal);
    drawText(ctx, `${state.viewpoints.size}/${VIEWPOINTS.length}`, x + 150, y + 22, {
      size: 12.5, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle',
    });
    ctx.beginPath(); ctx.moveTo(x + 186, y + 11); ctx.lineTo(x + 186, y + 31); ctx.stroke();
    drawText(ctx, `${Math.round(completionPercent(state))}%`, x + pw - 15, y + 22, {
      size: 13, weight: 700, family: FONT_SERIF, fill: COLORS.gold, align: 'right', baseline: 'middle',
    });

    const drawButton = (key, icon, active = false) => {
      const b = buttons[key];
      drawGlow(ctx, b.x, b.y, 25, active ? '#ffd36b' : '#d9c490', active ? 0.25 : 0.1);
      ctx.fillStyle = active ? 'rgba(255, 212, 116, 0.2)' : 'rgba(17, 34, 31, 0.9)';
      ctx.strokeStyle = active ? 'rgba(255, 225, 164, 0.7)' : 'rgba(255, 224, 163, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      drawIcon(ctx, icon, b.x, b.y, 19, active ? COLORS.gold : COLORS.creamSoft);
    };
    drawButton('help', 'compass', state.mode === 'help');
    drawButton('map', 'view', state.mode === 'map');
    drawButton('mute', state.muted ? 'mute' : 'sound', state.muted);
    drawText(ctx, 'H', buttons.help.x, buttons.help.y + 25, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(247, 234, 207, 0.66)', align: 'center', baseline: 'middle',
    });
    drawText(ctx, 'M', buttons.map.x, buttons.map.y + 25, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(247, 234, 207, 0.66)', align: 'center', baseline: 'middle',
    });
    drawText(ctx, state.muted ? 'OFF' : '0', buttons.mute.x, buttons.mute.y + 25, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(247, 234, 207, 0.66)', align: 'center', baseline: 'middle',
    });
  }

  _drawHeroPanel(ctx, game, w, h) {
    const state = game.state;
    const driving = game.vehicles?.getDriving?.();
    if (driving) {
      this._drawCartPanel(ctx, game, driving, w, h);
      return;
    }
    const player = game.player;
    const pw = 334;
    const ph = 104;
    const x = 22;
    const y = h - ph - 22;
    drawPanel(ctx, x, y, pw, ph, {
      fill: 'rgba(15, 31, 29, 0.92)', border: 'rgba(255, 224, 163, 0.34)', radius: 18,
      shadowColor: 'rgba(2, 10, 11, 0.45)', shadowBlur: 18, shadowOffsetY: 7,
    });
    // Keeper portrait.
    const px = x + 49;
    const py = y + 48;
    drawGlow(ctx, px, py, 42, '#ffd36b', 0.14);
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 32, 0, TAU);
    ctx.clip();
    drawPortrait(ctx, HERO_LOOK, px, py, 72, state.time, { bg: '#2e5f57' });
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 215, 130, 0.76)';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(px, py, 32, 0, TAU);
    ctx.stroke();

    drawText(ctx, 'Wren', x + 92, y + 26, {
      family: FONT_SERIF, weight: 700, size: 18.5, fill: COLORS.cream, baseline: 'middle',
    });
    drawText(ctx, 'LANTERN-KEEPER', x + 160, y + 27, {
      size: 8.6, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 0.7,
    });
    const region = this.world.regionAt(player.x, player.y);
    const effect = player.inMud ? 'Marsh mud · slowed' : player.inCold ? 'Frost wind · stamina drains' : region.shortName;
    drawText(ctx, effect, x + 92, y + 43, {
      size: 11, weight: 600, family: FONT_SANS, fill: player.inCold ? '#b9e5f0' : player.inMud ? '#e4c58c' : 'rgba(242, 228, 198, 0.72)', baseline: 'middle',
    });

    // Stamina.
    const barX = x + 92;
    const barY = y + 62;
    const barW = pw - 112;
    const staminaRatio = clamp(player.stamina / player.staminaMax, 0, 1);
    drawText(ctx, player.exhausted ? 'STAMINA · CATCH YOUR BREATH' : 'STAMINA', barX, barY - 8, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: player.exhausted ? COLORS.danger : 'rgba(245, 230, 199, 0.66)', baseline: 'middle', letterSpacing: 0.9,
    });
    fillRoundRect(ctx, barX, barY, barW, 9, 4.5, 'rgba(255, 244, 219, 0.11)');
    if (staminaRatio > 0.01) {
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      if (player.exhausted) {
        grad.addColorStop(0, '#e9795b'); grad.addColorStop(1, '#f0b16c');
      } else if (player.inCold) {
        grad.addColorStop(0, '#72c6d6'); grad.addColorStop(1, '#b4e9e3');
      } else {
        grad.addColorStop(0, '#e5ac47'); grad.addColorStop(1, '#ffe08b');
      }
      ctx.fillStyle = grad;
      roundRectPath(ctx, barX, barY, Math.max(5, barW * staminaRatio), 9, 4.5);
      ctx.fill();
    }
    // Clock chip along the bottom.
    drawClockChip(ctx, x + 96, y + 89, state.dayT, game.lighting ?? { isNight: false });
    // Tiny day/night progress ring at the panel's right edge.
    const ringX = x + pw - 28;
    const ringY = y + 88;
    ctx.strokeStyle = 'rgba(255, 236, 198, 0.16)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ringX, ringY, 10, 0, TAU); ctx.stroke();
    ctx.strokeStyle = game.lighting?.isNight ? '#9bc9e5' : '#ffd36b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(ringX, ringY, 10, -Math.PI / 2, -Math.PI / 2 + state.dayT * TAU); ctx.stroke();
  }

  _drawCartPanel(ctx, game, cart, w, h) {
    const state = game.state;
    const speedKmh = game.vehicles.speedKmh(cart);
    const bonus = game.vehicles.surfaceBonus(cart);
    const speedRatio = clamp(Math.abs(cart.speed) / 465, 0, 1);
    const pw = 354;
    const ph = 112;
    const x = 22;
    const y = h - ph - 22;
    drawPanel(ctx, x, y, pw, ph, {
      fill: 'rgba(15, 31, 29, 0.935)', border: 'rgba(255, 224, 163, 0.38)', radius: 18,
      shadowColor: 'rgba(2, 10, 11, 0.48)', shadowBlur: 20, shadowOffsetY: 7,
    });
    fillRoundRect(ctx, x + 16, y + 12, 4, ph - 24, 2, COLORS.gold);
    drawIcon(ctx, 'cart', x + 42, y + 31, 25, COLORS.gold);
    drawText(ctx, 'SAIL-CART', x + 62, y + 24, {
      size: 10, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.3,
    });
    drawText(ctx, cart.name ?? 'Town Waystation', x + 62, y + 41, {
      size: 11, weight: 600, family: FONT_SANS, fill: 'rgba(243, 228, 198, 0.68)', baseline: 'middle',
    });
    // Big speed readout.
    drawText(ctx, String(speedKmh), x + 24, y + 75, {
      family: FONT_SERIF, weight: 700, size: 34, fill: COLORS.cream, baseline: 'middle',
      shadow: 'rgba(0,0,0,0.4)', shadowBlur: 5, shadowOffsetY: 2,
    });
    drawText(ctx, 'km/h', x + 92, y + 82, {
      size: 12, weight: 700, family: FONT_SANS, fill: 'rgba(245, 230, 199, 0.72)', baseline: 'middle',
    });
    // Road bonus badge.
    const badgeText = bonus > 20 ? `ROAD BONUS +${bonus}%` : 'OPEN COUNTRY';
    drawCapsule(ctx, badgeText, x + pw - 18, y + 31, {
      align: 'right', size: 10, weight: 700, fill: bonus > 20 ? 'rgba(255, 209, 107, 0.16)' : 'rgba(255, 232, 190, 0.08)',
      border: bonus > 20 ? 'rgba(255, 217, 130, 0.56)' : 'rgba(255, 232, 190, 0.28)',
      color: bonus > 20 ? '#ffe094' : 'rgba(244, 229, 198, 0.72)', padX: 9, height: 23, radius: 10,
    });
    // Speed bar and trim hint.
    const barX = x + 142;
    const barY = y + 66;
    const barW = pw - 164;
    drawText(ctx, cart.roadBonus > 0.5 ? 'CATCHING THE ROAD WIND' : cart.throttle > 0.1 ? 'SAIL FULL · SHIFT TO TRIM' : 'COASTING', barX, barY - 11, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(245, 230, 199, 0.62)', baseline: 'middle', letterSpacing: 0.75,
    });
    fillRoundRect(ctx, barX, barY, barW, 11, 5.5, 'rgba(255, 244, 219, 0.1)');
    if (speedRatio > 0.01) {
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, '#58bdb1'); grad.addColorStop(0.6, '#ffd36b'); grad.addColorStop(1, '#f18b58');
      ctx.fillStyle = grad;
      roundRectPath(ctx, barX, barY, Math.max(6, barW * speedRatio), 11, 5.5);
      ctx.fill();
    }
    for (let i = 1; i < 5; i++) {
      ctx.fillStyle = 'rgba(14, 28, 26, 0.55)';
      ctx.fillRect(barX + (barW * i) / 5 - 1, barY, 2, 11);
    }
    drawClockChip(ctx, x + 142, y + 94, state.dayT, game.lighting ?? { isNight: false });
  }

  _drawPrompt(ctx, game, w, h, time) {
    const state = game.state;
    if (state.mode !== 'playing' || state.dialogue?.active || state.shot) return;
    const hint = state.interactHint;
    const driving = game.vehicles?.getDriving?.();
    if (!hint && !driving) return;
    let text;
    let key;
    let sub = '';
    if (hint) {
      text = hint.prompt;
      key = hint.key ?? 'E';
      sub = hint.label ?? '';
    } else {
      text = 'Leave sail-cart';
      key = 'F';
      sub = 'Park safely beside the road';
    }
    ctx.save();
    ctx.font = `700 15.5px ${FONT_SANS}`;
    const tw = ctx.measureText(text).width;
    const pw = Math.max(258, tw + 96);
    const x = (w - pw) / 2;
    const y = h - 104;
    const bob = Math.sin(time * 2.4) * 2;
    drawGlow(ctx, x + 32, y + 26 + bob, 32, COLORS.gold, 0.2);
    drawPanel(ctx, x, y + bob, pw, 52, {
      fill: 'rgba(14, 30, 28, 0.94)', border: 'rgba(255, 222, 157, 0.54)', radius: 16,
      shadowColor: 'rgba(2, 9, 10, 0.5)', shadowBlur: 18, shadowOffsetY: 7,
    });
    drawKeycap(ctx, key, x + 17, y + 26 + bob, {
      width: 34, height: 30, size: 14, fill: 'rgba(255, 211, 107, 0.92)', border: 'rgba(255, 244, 209, 0.92)', color: '#23372f',
    });
    drawText(ctx, text, x + 62, y + 24 + bob, {
      size: 15.5, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle',
    });
    if (sub) {
      drawText(ctx, sub, x + 62, y + 40 + bob, {
        size: 10, weight: 600, family: FONT_SANS, fill: 'rgba(243, 228, 198, 0.66)', baseline: 'middle',
      });
    }
    ctx.restore();
  }

  _drawBanner(ctx, game, w, h, time) {
    const state = game.state;
    const banner = state.banner;
    if (!banner || banner.timer <= 0) return;
    const age = banner.age ?? (banner.duration - banner.timer);
    const remain = banner.timer;
    const fade = Math.min(1, age / 0.3 + 0.1, remain / 0.45);
    const tone = banner.tone === 'teal' ? COLORS.teal : banner.tone === 'soft' ? COLORS.creamSoft : COLORS.gold;
    ctx.save();
    ctx.globalAlpha = clamp(fade, 0, 1);
    ctx.font = `700 24px ${FONT_SERIF}`;
    const titleW = ctx.measureText(banner.title).width;
    const pw = clamp(titleW + 138, 360, 570);
    const x = (w - pw) / 2;
    const slideY = (1 - clamp(age / 0.32, 0, 1)) * -12;
    const y = 80 + slideY;
    drawGlow(ctx, w / 2, y + 30, 150, tone, 0.16);
    drawPanel(ctx, x, y, pw, 68, {
      fill: 'rgba(15, 32, 29, 0.955)', border: rgba(tone, 0.68), radius: 18,
      shadowColor: 'rgba(2, 9, 10, 0.56)', shadowBlur: 24, shadowOffsetY: 9,
    });
    const ix = x + 42;
    const iy = y + 34;
    drawGlow(ctx, ix, iy, 28, tone, 0.34);
    ctx.fillStyle = rgba(tone, 0.16);
    ctx.strokeStyle = rgba(tone, 0.68);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ix, iy, 22, 0, TAU); ctx.fill(); ctx.stroke();
    drawIcon(ctx, banner.icon === 'route' ? 'compass' : banner.icon ?? 'lantern', ix, iy, 23, tone);
    drawText(ctx, banner.title, x + 76, y + 25, {
      family: FONT_SERIF, weight: 700, size: 24, fill: COLORS.cream, baseline: 'middle',
      shadow: 'rgba(0,0,0,0.36)', shadowBlur: 4, shadowOffsetY: 2,
    });
    const msg = fitLabel(ctx, banner.text, pw - 94, 11.8);
    drawText(ctx, msg, x + 76, y + 47, {
      size: 11.8, weight: 600, family: FONT_SANS, fill: 'rgba(245, 231, 202, 0.8)', baseline: 'middle',
    });
    ctx.restore();
  }

  _drawTitle(ctx, game, w, h, time, lighting) {
    const state = game.state;
    const buttons = this._topButtons(w, h);
    ctx.save();
    // Left-weighted ink wash keeps the animated town and lighthouse visible on the right.
    const wash = ctx.createLinearGradient(0, 0, w, 0);
    wash.addColorStop(0, 'rgba(8, 22, 22, 0.88)');
    wash.addColorStop(0.40, 'rgba(10, 25, 24, 0.66)');
    wash.addColorStop(0.72, 'rgba(12, 28, 26, 0.18)');
    wash.addColorStop(1, 'rgba(12, 28, 26, 0.08)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    const top = ctx.createLinearGradient(0, 0, 0, h * 0.3);
    top.addColorStop(0, 'rgba(6, 18, 20, 0.68)'); top.addColorStop(1, 'rgba(6, 18, 20, 0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, w, h * 0.3);
    const bottom = ctx.createLinearGradient(0, h * 0.62, 0, h);
    bottom.addColorStop(0, 'rgba(7, 20, 20, 0)'); bottom.addColorStop(1, 'rgba(7, 20, 20, 0.82)');
    ctx.fillStyle = bottom; ctx.fillRect(0, h * 0.62, w, h * 0.38);

    const left = clamp(w * 0.063, 38, 84);
    const titleSize = clamp(w * 0.0735, 54, 96);
    // Overline emblem.
    drawGlow(ctx, left + 16, 104, 30, '#ffd36b', 0.35);
    drawIcon(ctx, 'lantern', left + 16, 104, 26, COLORS.gold);
    drawText(ctx, 'A LANTERN-KEEPER’S JOURNEY', left + 38, 105, {
      size: 11.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 2.4,
    });

    // Painted logo.
    ctx.save();
    ctx.font = `700 ${titleSize}px ${FONT_SERIF}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${titleSize * 0.045}px`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(2, 10, 11, 0.72)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 9;
    ctx.strokeStyle = 'rgba(22, 40, 35, 0.86)';
    ctx.lineWidth = 10;
    ctx.strokeText(TITLE, left - 4, 183);
    ctx.shadowColor = 'transparent';
    const logoGrad = ctx.createLinearGradient(0, 138, 0, 228);
    logoGrad.addColorStop(0, '#fff7df');
    logoGrad.addColorStop(0.5, '#ffe4a1');
    logoGrad.addColorStop(1, '#e8a24c');
    ctx.fillStyle = logoGrad;
    ctx.fillText(TITLE, left - 4, 183);
    ctx.restore();

    drawText(ctx, SUBTITLE, left + 2, 244, {
      family: FONT_SERIF, weight: 700, size: clamp(w * 0.018, 16, 23), fill: '#ffd58a', baseline: 'middle', letterSpacing: 5.0,
      shadow: 'rgba(0,0,0,0.5)', shadowBlur: 6, shadowOffsetY: 2,
    });
    fillRoundRect(ctx, left + 2, 265, 86, 3, 1.5, COLORS.gold);

    const tagline = 'Carry the last lantern across a painted valley. Wake five sleeping beacons before the Long Night, and choose every road for yourself.';
    const tagLines = wrapText(ctx, tagline, Math.min(610, w * 0.49), 500, 16.5, FONT_SANS);
    for (let i = 0; i < tagLines.length; i++) {
      drawText(ctx, tagLines[i], left + 2, 294 + i * 25, {
        size: 16.5, weight: 500, family: FONT_SANS, fill: 'rgba(247, 235, 210, 0.86)', baseline: 'middle',
        shadow: 'rgba(0,0,0,0.36)', shadowBlur: 4, shadowOffsetY: 1,
      });
    }

    // Start call-to-action.
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.8);
    const ctaW = 366;
    const ctaH = 54;
    const ctaX = left;
    const ctaY = 380;
    drawGlow(ctx, ctaX + ctaW / 2, ctaY + ctaH / 2, 170, '#ffd36b', 0.13 + pulse * 0.09);
    drawPanel(ctx, ctaX, ctaY, ctaW, ctaH, {
      fill: `rgba(255, 206, 108, ${0.9 + pulse * 0.06})`, border: 'rgba(255, 247, 218, 0.88)', radius: 27,
      shadowColor: 'rgba(2, 9, 10, 0.6)', shadowBlur: 22, shadowOffsetY: 8, innerHighlight: false,
    });
    drawText(ctx, 'Press ENTER / Click to explore', ctaX + ctaW / 2 - 8, ctaY + 28, {
      size: 16, weight: 700, family: FONT_SANS, fill: '#243a31', align: 'center', baseline: 'middle', letterSpacing: 0.25,
    });
    drawArrow(ctx, ctaX + ctaW - 30 + pulse * 4, ctaY + 27, 9, 0, '#243a31', null);

    // Controls card.
    const cardX = left;
    const cardY = 462;
    const cardW = Math.min(612, w * 0.52);
    const cardH = 258;
    drawPanel(ctx, cardX, cardY, cardW, cardH, {
      fill: 'rgba(13, 29, 27, 0.82)', border: 'rgba(255, 224, 163, 0.28)', radius: 18,
      shadowColor: 'rgba(2, 9, 10, 0.44)', shadowBlur: 20, shadowOffsetY: 8,
    });
    drawText(ctx, 'HOW TO ROAM', cardX + 26, cardY + 27, {
      size: 10.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.5,
    });
    drawText(ctx, 'The road is yours', cardX + cardW - 26, cardY + 27, {
      size: 12.5, weight: 600, family: FONT_SERIF, fill: 'rgba(245, 230, 199, 0.7)', align: 'right', baseline: 'middle',
    });
    fillRoundRect(ctx, cardX + 22, cardY + 42, cardW - 44, 1, 0.5, 'rgba(255, 230, 178, 0.15)');
    const cols = 2;
    const colW = (cardW - 44) / cols;
    const rowH = 31;
    for (let i = 0; i < CONTROL_ROWS.length; i++) {
      const col = Math.floor(i / 6);
      const row = i % 6;
      const rx = cardX + 24 + col * colW;
      const ry = cardY + 62 + row * rowH;
      const [key, desc] = CONTROL_ROWS[i];
      const kw = drawKeycap(ctx, key, rx, ry, { size: 10, height: 23, padX: 7 });
      drawText(ctx, desc, rx + Math.max(kw + 9, 76), ry + 1, {
        size: 11.5, weight: 600, family: FONT_SANS, fill: 'rgba(246, 233, 207, 0.86)', baseline: 'middle',
      });
    }

    // Right-side floating expedition card (kept clear of the title).
    const sideW = 260;
    const sideX = w - sideW - 46;
    const sideY = h - 178;
    drawPanel(ctx, sideX, sideY, sideW, 132, {
      fill: 'rgba(13, 29, 27, 0.8)', border: 'rgba(255, 224, 163, 0.28)', radius: 16,
      shadowColor: 'rgba(2, 9, 10, 0.4)', shadowBlur: 16, shadowOffsetY: 6,
    });
    drawText(ctx, 'THE VALE AWAITS', sideX + 20, sideY + 23, {
      size: 9.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.3,
    });
    drawText(ctx, 'One valley. Three ways through.', sideX + 20, sideY + 47, {
      size: 15, weight: 700, family: FONT_SERIF, fill: COLORS.cream, baseline: 'middle',
    });
    const facts = [['flame', '5 beacons'], ['shard', '12 star shards'], ['view', '8 vistas']];
    for (let i = 0; i < facts.length; i++) {
      const fx = sideX + 20 + i * 78;
      drawIcon(ctx, facts[i][0], fx + 10, sideY + 82, 17, COLORS.gold);
      drawText(ctx, facts[i][1], fx, sideY + 108, {
        size: 9.5, weight: 700, family: FONT_SANS, fill: 'rgba(244, 230, 198, 0.78)', align: 'left', baseline: 'middle',
      });
    }

    drawText(ctx, `${VERSION_LABEL.toUpperCase()}  ·  ${state.seed ? `SEED ${state.seed}` : ''}`, left + 2, h - 22, {
      size: 9.5, weight: 700, family: FONT_SANS, fill: 'rgba(242, 227, 194, 0.48)', baseline: 'middle', letterSpacing: 1.05,
    });

    // Sound button stays clickable on the title.
    const b = buttons.mute;
    ctx.fillStyle = 'rgba(17, 34, 31, 0.82)';
    ctx.strokeStyle = 'rgba(255, 224, 163, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); ctx.stroke();
    drawIcon(ctx, state.muted ? 'mute' : 'sound', b.x, b.y, 19, COLORS.creamSoft);
    drawText(ctx, state.muted ? 'SOUND OFF' : 'SOUND ON', b.x - 30, b.y, {
      size: 9.5, weight: 700, family: FONT_SANS, fill: 'rgba(246, 233, 207, 0.68)', align: 'right', baseline: 'middle', letterSpacing: 0.8,
    });
    ctx.restore();
  }

  _drawPause(ctx, game, w, h, time) {
    const rects = this._pauseRects(w, h);
    const p = rects.panel;
    ctx.save();
    ctx.fillStyle = 'rgba(5, 15, 16, 0.66)';
    ctx.fillRect(0, 0, w, h);
    drawPanel(ctx, p.x, p.y, p.w, p.h, {
      fill: 'rgba(15, 32, 29, 0.975)', border: 'rgba(255, 224, 163, 0.46)', radius: 24,
      shadowColor: 'rgba(0, 6, 7, 0.68)', shadowBlur: 42, shadowOffsetY: 16,
    });
    drawIcon(ctx, 'lantern', p.x + 54, p.y + 52, 30, COLORS.gold);
    drawText(ctx, 'Journey Paused', p.x + p.w / 2, p.y + 50, {
      family: FONT_SERIF, weight: 700, size: 34, fill: COLORS.cream, align: 'center', baseline: 'middle',
    });
    drawText(ctx, 'The vale waits under its lantern sky.', p.x + p.w / 2, p.y + 82, {
      family: FONT_SERIF, weight: 500, size: 14, fill: 'rgba(245, 230, 199, 0.7)', align: 'center', baseline: 'middle',
    });
    fillRoundRect(ctx, p.x + 42, p.y + 104, p.w - 84, 1, 0.5, 'rgba(255, 230, 178, 0.16)');
    // Controls recap in two columns.
    const cols = 2;
    const colW = (p.w - 96) / cols;
    for (let i = 0; i < CONTROL_ROWS.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const rx = p.x + 52 + col * colW;
      const ry = p.y + 135 + row * 39;
      const [key, desc] = CONTROL_ROWS[i];
      const kw = drawKeycap(ctx, key, rx, ry, { size: 10.5, height: 26, padX: 8 });
      drawText(ctx, desc, rx + Math.max(kw + 12, 92), ry + 1, {
        size: 12.8, weight: 600, family: FONT_SANS, fill: 'rgba(246, 233, 207, 0.88)', baseline: 'middle',
      });
    }
    const tip = 'Tip: sail-carts are much faster on roads. R cycles route style; click the ground to pin a custom destination.';
    const tipLines = wrapText(ctx, tip, p.w - 120, 500, 12, FONT_SANS);
    for (let i = 0; i < tipLines.length; i++) {
      drawText(ctx, tipLines[i], p.x + p.w / 2, p.y + p.h - 120 + i * 18, {
        size: 12, weight: 500, family: FONT_SANS, fill: 'rgba(242, 226, 193, 0.66)', align: 'center', baseline: 'middle',
      });
    }
    // Buttons.
    const drawBtn = (rect, label, primary) => {
      drawPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
        fill: primary ? 'rgba(255, 209, 107, 0.92)' : 'rgba(255, 238, 203, 0.09)',
        border: primary ? 'rgba(255, 248, 222, 0.86)' : 'rgba(255, 231, 179, 0.36)', radius: 15,
        shadowColor: 'rgba(0,0,0,0.36)', shadowBlur: 12, shadowOffsetY: 5,
      });
      drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, {
        size: 14, weight: 700, family: FONT_SANS, fill: primary ? '#243a31' : COLORS.cream, align: 'center', baseline: 'middle',
      });
    };
    drawBtn(rects.resume, 'Resume  [Esc]', true);
    drawBtn(rects.map, 'Open map  [M]', false);
    ctx.restore();
  }

  _drawHelp(ctx, game, w, h, time) {
    const p = this._helpRect(w, h);
    ctx.save();
    ctx.fillStyle = 'rgba(5, 15, 16, 0.72)';
    ctx.fillRect(0, 0, w, h);
    drawPanel(ctx, p.x, p.y, p.w, p.h, {
      fill: 'rgba(15, 32, 29, 0.98)', border: 'rgba(255, 224, 163, 0.46)', radius: 24,
      shadowColor: 'rgba(0, 6, 7, 0.7)', shadowBlur: 42, shadowOffsetY: 16,
    });
    drawIcon(ctx, 'compass', p.x + 48, p.y + 46, 28, COLORS.gold);
    drawText(ctx, 'Field Guide to Lantern Vale', p.x + 70, p.y + 45, {
      family: FONT_SERIF, weight: 700, size: 28, fill: COLORS.cream, baseline: 'middle',
    });
    drawText(ctx, 'H / Esc  return to the road', p.x + p.w - 30, p.y + 46, {
      size: 10.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, align: 'right', baseline: 'middle', letterSpacing: 1.1,
    });
    fillRoundRect(ctx, p.x + 30, p.y + 70, p.w - 60, 1, 0.5, 'rgba(255, 230, 178, 0.16)');

    const colGap = 24;
    const colW = (p.w - 60 - colGap * 2) / 3;
    const colY = p.y + 92;

    // Column 1: controls.
    drawText(ctx, 'ROAMING', p.x + 30, colY + 6, {
      size: 10.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.25,
    });
    for (let i = 0; i < CONTROL_ROWS.length; i++) {
      const ry = colY + 34 + i * 37;
      const [key, desc] = CONTROL_ROWS[i];
      const kw = drawKeycap(ctx, key, p.x + 30, ry, { size: 9.5, height: 23, padX: 6 });
      drawText(ctx, desc, p.x + 30 + Math.max(kw + 8, 82), ry + 1, {
        size: 11.2, weight: 600, family: FONT_SANS, fill: 'rgba(246, 233, 207, 0.86)', baseline: 'middle',
      });
    }

    // Column 2: quest and routes.
    const c2 = p.x + 30 + colW + colGap;
    drawText(ctx, 'THE LONG NIGHT ROAD', c2, colY + 6, {
      size: 10.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.25,
    });
    const roadBlocks = [
      ['flame', 'Relight five beacons', 'Seek each warden, then touch your lantern to the brazier named on the route.'],
      ['cart', 'Sail-cart speed', 'Board at town or a waystation. Roads give up to +86% speed; grass and mud sap momentum.'],
      ['marker', 'Three route styles', 'Fastest favours roads, Safest avoids pass and marsh, Scenic bends past views and shards.'],
      ['anchor', 'Road hazards', 'Marsh mud slows boots, Frostcap cold drains stamina, deep water blocks both feet and wheels.'],
    ];
    for (let i = 0; i < roadBlocks.length; i++) {
      const by = colY + 32 + i * 91;
      drawIcon(ctx, roadBlocks[i][0], c2 + 13, by + 5, 18, COLORS.gold);
      drawText(ctx, roadBlocks[i][1], c2 + 30, by + 4, {
        size: 13.2, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle',
      });
      const lines = wrapText(ctx, roadBlocks[i][2], colW - 34, 500, 11.2, FONT_SANS);
      for (let k = 0; k < lines.length && k < 3; k++) {
        drawText(ctx, lines[k], c2 + 30, by + 23 + k * 16, {
          size: 11.2, weight: 500, family: FONT_SANS, fill: 'rgba(243, 228, 198, 0.71)', baseline: 'middle',
        });
      }
    }

    // Column 3: discoveries and side trails.
    const c3 = p.x + 30 + (colW + colGap) * 2;
    drawText(ctx, 'SMALL WONDERS', c3, colY + 6, {
      size: 10.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.25,
    });
    const sideBlocks = [
      ['shard', '12 hidden star shards', 'Look off the main road: lakeshores, terraces, pine clearings and high snowfields.'],
      ['view', '8 named viewpoints', 'Step onto a vista ring to record it on the parchment and hear its story.'],
      ['hive', 'Honey for the Hearth', 'Collect star-honey from Orla in Cloverhive and carry it to Mira at Gildermill.'],
      ['sheep', 'Three Lost Lambs', 'Talk to Hollis, then coax Clover, Pebble and Biscuit back from their hiding spots.'],
      ['bell', 'Bellkeeper’s Round', 'Start with Pim at the harbor. Ring Dawn, then Gullsong, then Longtide without a miss.'],
    ];
    for (let i = 0; i < sideBlocks.length; i++) {
      const by = colY + 32 + i * 82;
      drawIcon(ctx, sideBlocks[i][0], c3 + 13, by + 5, 18, i < 2 ? COLORS.teal : COLORS.gold);
      drawText(ctx, sideBlocks[i][1], c3 + 30, by + 4, {
        size: 12.2, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle',
      });
      const lines = wrapText(ctx, sideBlocks[i][2], colW - 34, 500, 10.8, FONT_SANS);
      for (let k = 0; k < lines.length && k < 3; k++) {
        drawText(ctx, lines[k], c3 + 30, by + 21 + k * 15, {
          size: 10.8, weight: 500, family: FONT_SANS, fill: 'rgba(243, 228, 198, 0.7)', baseline: 'middle',
        });
      }
    }
    ctx.restore();
  }

  _drawEnding(ctx, game, w, h, time) {
    const state = game.state;
    const r = this._endingRect(w, h);
    const p = r.panel;
    ctx.save();
    ctx.fillStyle = 'rgba(5, 14, 17, 0.66)';
    ctx.fillRect(0, 0, w, h);
    drawGlow(ctx, w / 2, p.y + 70, 220, '#ffd36b', 0.18);
    drawPanel(ctx, p.x, p.y, p.w, p.h, {
      fill: 'rgba(17, 34, 31, 0.97)', border: 'rgba(255, 221, 151, 0.62)', radius: 26,
      shadowColor: 'rgba(0, 6, 7, 0.72)', shadowBlur: 48, shadowOffsetY: 18,
    });
    drawIcon(ctx, 'flame', p.x + p.w / 2, p.y + 56, 40, COLORS.gold);
    drawText(ctx, 'The Long Night Is Lit', p.x + p.w / 2, p.y + 99, {
      family: FONT_SERIF, weight: 700, size: 36, fill: COLORS.cream, align: 'center', baseline: 'middle',
      shadow: 'rgba(0,0,0,0.42)', shadowBlur: 7, shadowOffsetY: 3,
    });
    drawText(ctx, 'Five beacons burn over Lantern Vale. The festival has begun.', p.x + p.w / 2, p.y + 130, {
      family: FONT_SERIF, weight: 500, size: 14.5, fill: 'rgba(246, 232, 202, 0.8)', align: 'center', baseline: 'middle',
    });
    fillRoundRect(ctx, p.x + 42, p.y + 152, p.w - 84, 1, 0.5, 'rgba(255, 230, 178, 0.17)');

    // Completion ring.
    const percent = completionPercent(state);
    const cx = p.x + p.w / 2;
    const cy = p.y + 198;
    const ringR = 33;
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(255, 239, 205, 0.12)';
    ctx.beginPath(); ctx.arc(cx, cy, ringR, 0, TAU); ctx.stroke();
    const grad = ctx.createLinearGradient(cx - ringR, cy - ringR, cx + ringR, cy + ringR);
    grad.addColorStop(0, '#ffe08e'); grad.addColorStop(1, '#ef8c55');
    ctx.strokeStyle = grad; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, ringR, -Math.PI / 2, -Math.PI / 2 + (percent / 100) * TAU); ctx.stroke();
    drawText(ctx, `${Math.round(percent)}%`, cx, cy - 1, {
      family: FONT_SERIF, weight: 700, size: 16, fill: COLORS.cream, align: 'center', baseline: 'middle',
    });
    drawText(ctx, 'VALE COMPLETE', cx, cy + 15, {
      size: 7.5, weight: 700, family: FONT_SANS, fill: 'rgba(255, 226, 166, 0.76)', align: 'center', baseline: 'middle', letterSpacing: 0.9,
    });

    const stats = [
      ['Hourglass', timeString(state.elapsed)],
      ['Beacons', `${state.litBeacons.size}/5`],
      ['Star shards', `${state.shards.size}/${SHARDS.length}`],
      ['Viewpoints', `${state.viewpoints.size}/${VIEWPOINTS.length}`],
      ['Vale crossed', `${Math.round(state.stats.distance * WORLD.metersPerUnit)} m`],
      ['Side tasks', `${sideTasksDone(state)}/3`],
    ];
    const gridX = p.x + 52;
    const gridY = p.y + 252;
    const cellW = (p.w - 104) / 2;
    for (let i = 0; i < stats.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = gridX + col * cellW;
      const sy = gridY + row * 46;
      fillRoundRect(ctx, sx, sy, cellW - 14, 38, 10, 'rgba(255, 244, 217, 0.065)');
      drawText(ctx, stats[i][0].toUpperCase(), sx + 14, sy + 13, {
        size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(242, 226, 194, 0.62)', baseline: 'middle', letterSpacing: 0.8,
      });
      drawText(ctx, stats[i][1], sx + cellW - 28, sy + 24, {
        family: FONT_SERIF, weight: 700, size: 16.5, fill: COLORS.cream, align: 'right', baseline: 'middle',
      });
    }
    const note = 'The five shrines will stay lit. Wander on for the last shards, viewpoints and side trails.';
    const noteLines = wrapText(ctx, note, p.w - 110, 500, 12, FONT_SANS);
    for (let i = 0; i < noteLines.length; i++) {
      drawText(ctx, noteLines[i], p.x + p.w / 2, p.y + p.h - 108 + i * 17, {
        size: 12, weight: 500, family: FONT_SANS, fill: 'rgba(243, 228, 198, 0.7)', align: 'center', baseline: 'middle',
      });
    }
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    const c = r.continue;
    drawGlow(ctx, c.x + c.w / 2, c.y + c.h / 2, 140, '#ffd36b', 0.12 + pulse * 0.08);
    drawPanel(ctx, c.x, c.y, c.w, c.h, {
      fill: 'rgba(255, 209, 107, 0.93)', border: 'rgba(255, 248, 222, 0.88)', radius: 15,
      shadowColor: 'rgba(0,0,0,0.38)', shadowBlur: 14, shadowOffsetY: 5, innerHighlight: false,
    });
    drawText(ctx, 'Continue exploring  [Enter]', c.x + c.w / 2, c.y + c.h / 2 + 1, {
      size: 14, weight: 700, family: FONT_SANS, fill: '#243a31', align: 'center', baseline: 'middle',
    });
    ctx.restore();
  }

  draw(ctx, game, w, h, time, lighting) {
    const state = game.state;
    if (state.mode === 'map') return;
    if (state.mode === 'title' && !state.shot) {
      this._drawTitle(ctx, game, w, h, time, lighting);
      return;
    }
    // Gameplay HUD, even under pause/help/ending overlays.
    const tracker = getQuestTracker(game);
    this._drawScreenMarkers(ctx, game, game.camera, w, h, time, tracker);
    this._drawQuestTracker(ctx, game, w, h, time);
    this._drawCompass(ctx, game, w, h, time);
    this._drawCounters(ctx, game, w, h, time);
    this.minimap.draw(ctx, game, w, h, time, lighting);
    this._drawHeroPanel(ctx, game, w, h);
    this._drawPrompt(ctx, game, w, h, time);
    this._drawBanner(ctx, game, w, h, time);
    if (game.dialogue?.active) game.dialogue.draw(ctx, w, h, time, lighting);
    if (state.mode === 'paused') this._drawPause(ctx, game, w, h, time);
    else if (state.mode === 'help') this._drawHelp(ctx, game, w, h, time);
    else if (state.mode === 'ending') this._drawEnding(ctx, game, w, h, time);
  }
}
