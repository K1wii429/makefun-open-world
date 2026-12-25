// Full-screen parchment survey: sampled terrain, region names, landmark icons, live route, fog and completion ledger.

import {
  WORLD, REGIONS, LANDMARKS, BEACONS,
} from './world-data.js';
import { COLORS, FONT_SANS, FONT_SERIF, ROUTE_PROFILES } from './config.js';
import { clamp, lerp, TAU, hash2 } from './rng.js';
import {
  drawPanel, drawText, drawDiamond, drawIcon, drawGlow, drawCapsule, fillRoundRect, strokeRoundRect,
  roundRectPath, rgba, drawFlame, drawShardShape,
} from './draw-utils.js';
import { createMapSurface, drawCompassRose } from './map-paint.js';
import {
  getFocus, getQuestTarget, completionPercent, sideTasksDone, cycleRouteProfile, setCustomPin,
  clearCustomPin,
} from './quests.js';

export class WorldMap {
  constructor(world, minimap = null) {
    this.world = world;
    this.minimap = minimap;
    this.surface = null;
    this.layout = null;
    this.hoverWorld = null;
  }

  ensureSurface() {
    if (!this.surface) {
      this.surface = this.minimap?.ensureSurface?.() ?? createMapSurface(this.world);
    }
    return this.surface;
  }

  _layout(w, h) {
    const sheet = { x: 20, y: 16, w: w - 40, h: h - 32, r: 22 };
    const sideW = clamp(w * 0.235, 264, 316);
    const topH = 78;
    const padX = 34;
    const gap = 26;
    const availW = sheet.w - padX * 2 - sideW - gap;
    const availH = sheet.h - topH - 28;
    const scale = Math.min(availW / WORLD.width, availH / WORLD.height);
    const mapW = WORLD.width * scale;
    const mapH = WORLD.height * scale;
    const mapX = sheet.x + padX;
    const mapY = sheet.y + topH + (availH - mapH) / 2;
    const mapRect = { x: mapX, y: mapY, w: mapW, h: mapH, scale };
    const side = {
      x: mapX + mapW + gap,
      y: mapY,
      w: sheet.x + sheet.w - padX - (mapX + mapW + gap),
      h: mapH,
    };
    this.layout = { sheet, mapRect, side, sideW };
    return this.layout;
  }

  screenToWorld(sx, sy, w, h) {
    const layout = this.layout ?? this._layout(w, h);
    const { x, y, w: mw, h: mh } = layout.mapRect;
    if (sx < x || sy < y || sx > x + mw || sy > y + mh) return null;
    return {
      x: ((sx - x) / mw) * WORLD.width,
      y: ((sy - y) / mh) * WORLD.height,
    };
  }

  worldToScreen(wx, wy, w, h) {
    const layout = this.layout ?? this._layout(w, h);
    const m = layout.mapRect;
    return { x: m.x + (wx / WORLD.width) * m.w, y: m.y + (wy / WORLD.height) * m.h };
  }

  hitTest(sx, sy, w, h) {
    const layout = this.layout ?? this._layout(w, h);
    const m = layout.mapRect;
    if (sx >= m.x && sy >= m.y && sx <= m.x + m.w && sy <= m.y + m.h) return 'map';
    const side = layout.side;
    if (sx >= side.x && sx <= side.x + side.w && sy >= side.y && sy <= side.y + side.h) {
      if (sy >= side.y + 148 && sy <= side.y + 230) return 'route';
      return 'sidebar';
    }
    if (sx >= layout.sheet.x + layout.sheet.w - 58 && sy >= layout.sheet.y + 14 && sy <= layout.sheet.y + 62) return 'close';
    return null;
  }

  handleClick(game, sx, sy, w, h, button = 0) {
    if (button === 2) {
      clearCustomPin(game);
      return 'clearPin';
    }
    const hit = this.hitTest(sx, sy, w, h);
    if (hit === 'map') {
      const worldPos = this.screenToWorld(sx, sy, w, h);
      if (worldPos) {
        setCustomPin(game, worldPos.x, worldPos.y);
        return 'pin';
      }
    }
    if (hit === 'route') {
      cycleRouteProfile(game, 1);
      return 'route';
    }
    return hit;
  }

  _drawParchment(ctx, sheet, time) {
    ctx.save();
    // Table shadow and outer frame.
    ctx.fillStyle = 'rgba(3, 11, 12, 0.42)';
    roundRectPath(ctx, sheet.x + 4, sheet.y + 10, sheet.w, sheet.h, sheet.r);
    ctx.fill();
    const base = ctx.createLinearGradient(sheet.x, sheet.y, sheet.x + sheet.w, sheet.y + sheet.h);
    base.addColorStop(0, '#f5e8c7');
    base.addColorStop(0.46, '#eed9ae');
    base.addColorStop(1, '#d8bd87');
    roundRectPath(ctx, sheet.x, sheet.y, sheet.w, sheet.h, sheet.r);
    ctx.fillStyle = base;
    ctx.fill();
    ctx.strokeStyle = 'rgba(101, 70, 38, 0.86)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 246, 218, 0.6)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, sheet.x + 6, sheet.y + 6, sheet.w - 12, sheet.h - 12, sheet.r - 5);
    ctx.stroke();

    // Paper grain: sparse fibres and tea stains, deterministic and cheap.
    ctx.save();
    roundRectPath(ctx, sheet.x + 2, sheet.y + 2, sheet.w - 4, sheet.h - 4, sheet.r - 1);
    ctx.clip();
    for (let i = 0; i < 120; i++) {
      const x = sheet.x + hash2(i, 11, 5) * sheet.w;
      const y = sheet.y + hash2(i, 29, 7) * sheet.h;
      const len = 6 + hash2(i, 43, 3) * 42;
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(93, 63, 35, 0.055)' : 'rgba(255, 250, 232, 0.1)';
      ctx.lineWidth = 0.6 + hash2(i, 51, 2) * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (hash2(i, 61, 2) - 0.5) * 5);
      ctx.stroke();
    }
    const edge = ctx.createRadialGradient(sheet.x + sheet.w * 0.5, sheet.y + sheet.h * 0.48, sheet.h * 0.16, sheet.x + sheet.w * 0.5, sheet.y + sheet.h * 0.5, sheet.w * 0.7);
    edge.addColorStop(0, 'rgba(83, 52, 24, 0)');
    edge.addColorStop(0.72, 'rgba(83, 52, 24, 0.03)');
    edge.addColorStop(1, 'rgba(65, 40, 18, 0.22)');
    ctx.fillStyle = edge;
    ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);
    ctx.restore();

    // Corner flourishes.
    ctx.strokeStyle = 'rgba(94, 62, 34, 0.48)';
    ctx.lineWidth = 1.4;
    const corners = [
      [sheet.x + 14, sheet.y + 14, 1, 1], [sheet.x + sheet.w - 14, sheet.y + 14, -1, 1],
      [sheet.x + 14, sheet.y + sheet.h - 14, 1, -1], [sheet.x + sheet.w - 14, sheet.y + sheet.h - 14, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 30, cy);
      ctx.quadraticCurveTo(cx + dx * 7, cy, cx, cy + dy * 7);
      ctx.lineTo(cx, cy + dy * 30);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + dx * 9, cy + dy * 9, 6, 0, Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawFog(ctx, game, mapRect, lx, ly) {
    const state = game.state;
    ctx.save();
    roundRectPath(ctx, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 8);
    ctx.clip();
    for (const reg of REGIONS) {
      if (state.discoveredRegions.has(reg.id)) continue;
      const cx = lx(reg.center.x);
      const cy = ly(reg.center.y);
      const rx = reg.radius * mapRect.w / WORLD.width;
      const ry = rx * 0.86;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 1.08, ry * 1.08, 0.1, 0, TAU);
      ctx.clip();
      ctx.fillStyle = 'rgba(235, 219, 183, 0.34)';
      ctx.fillRect(cx - rx * 1.2, cy - ry * 1.2, rx * 2.4, ry * 2.4);
      ctx.strokeStyle = 'rgba(104, 79, 49, 0.16)';
      ctx.lineWidth = 1.6;
      for (let k = -14; k < 28; k++) {
        ctx.beginPath();
        ctx.moveTo(cx - rx * 1.3 + k * 18, cy - ry * 1.3);
        ctx.lineTo(cx + rx * 1.3 + k * 18 + 52, cy + ry * 1.3);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(102, 73, 40, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 1.04, ry * 1.04, 0.1, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.save();
      ctx.translate(cx, cy + ry * 0.58);
      ctx.rotate(-0.05);
      drawCapsule(ctx, 'UNSURVEYED', 0, 0, {
        align: 'center', size: 9.5, weight: 700, fill: 'rgba(72, 54, 33, 0.74)', border: 'rgba(250, 236, 204, 0.35)', color: '#f5e9cc', padX: 8, height: 19,
      });
      ctx.restore();
    }
    ctx.restore();
  }

  _drawRegionNames(ctx, game, mapRect, lx, ly, time) {
    const state = game.state;
    const fontSize = clamp(mapRect.w * 0.0165, 12.5, 15.5);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const reg of REGIONS) {
      const at = reg.labelAt ?? reg.center;
      const x = lx(at.x);
      const y = ly(at.y);
      const known = state.discoveredRegions.has(reg.id);
      const label = reg.name.toUpperCase();
      // Letter spacing is supported in Chromium Canvas; the fallback still reads cleanly.
      ctx.save();
      ctx.font = `700 ${fontSize}px ${FONT_SERIF}`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0.85px';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = known ? 'rgba(247, 233, 199, 0.93)' : 'rgba(232, 218, 187, 0.78)';
      ctx.lineWidth = 5;
      ctx.strokeText(label, x, y);
      ctx.fillStyle = known ? '#4a3424' : 'rgba(84, 66, 46, 0.72)';
      ctx.fillText(label, x, y);
      ctx.restore();
      // Small underline tick in the region's ink colour.
      ctx.strokeStyle = rgba(reg.mapEdge, known ? 0.86 : 0.4);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 17, y + fontSize * 0.86);
      ctx.lineTo(x + 17, y + fontSize * 0.86);
      ctx.stroke();
    }
    // Water and river callouts sit in muted italic blue.
    ctx.font = `italic 600 ${clamp(mapRect.w * 0.0115, 9, 12)}px ${FONT_SERIF}`;
    ctx.fillStyle = 'rgba(245, 250, 234, 0.86)';
    ctx.strokeStyle = 'rgba(46, 89, 94, 0.56)';
    ctx.lineWidth = 2.6;
    const riverX = lx(2420);
    const riverY = ly(3180);
    ctx.save();
    ctx.translate(riverX, riverY);
    ctx.rotate(-0.04);
    ctx.strokeText('The Bellwash', 0, 0);
    ctx.fillText('The Bellwash', 0, 0);
    ctx.restore();
    ctx.restore();
  }

  _drawLandmarks(ctx, game, mapRect, lx, ly, time) {
    const state = game.state;
    const target = state.route?.target ?? getQuestTarget(game);
    ctx.save();
    for (const lm of LANDMARKS) {
      const x = lx(lm.x);
      const y = ly(lm.y);
      const labelPos = lm.labelAt ?? { x: lm.x, y: lm.y - 62 };
      const tx = lx(labelPos.x);
      const ty = ly(labelPos.y);
      const region = REGIONS.find((entry) => entry.id === lm.region);
      const surveyed = state.discoveredRegions.has(lm.region) || state.discoveries.has(lm.id);
      const isBeaconLandmark = BEACONS.find((b) => b.landmarkId === lm.id);
      const isLit = isBeaconLandmark ? state.litBeacons.has(isBeaconLandmark.id) : false;
      const isTarget = target && target.landmarkId === lm.id;
      const alpha = surveyed ? 1 : 0.62;

      // Leader from marker to label if separated.
      if (Math.hypot(tx - x, ty - y) > 19) {
        ctx.strokeStyle = `rgba(74, 54, 34, ${0.38 * alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      if (isTarget) {
        const pulse = 0.85 + 0.15 * Math.sin(time * 4.4);
        drawGlow(ctx, x, y, 30 * pulse, '#ffd36b', 0.55);
        ctx.strokeStyle = `rgba(233, 171, 57, ${0.72 + 0.25 * pulse})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(x, y, 20 + pulse * 2.2, 0, TAU);
        ctx.stroke();
      }
      const radius = lm.major ? 15.5 : 12.5;
      if (isLit) drawGlow(ctx, x, y, 27, '#ffd36b', 0.55);
      ctx.fillStyle = surveyed ? 'rgba(247, 234, 203, 0.96)' : 'rgba(220, 207, 177, 0.86)';
      ctx.strokeStyle = isLit ? '#d18e2f' : (region?.mapEdge ?? '#7d6040');
      ctx.lineWidth = isLit || lm.major ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 248, 226, 0.55)';
      ctx.beginPath();
      ctx.arc(x - radius * 0.3, y - radius * 0.34, radius * 0.36, 0, TAU);
      ctx.fill();
      drawIcon(ctx, lm.icon, x, y, lm.major ? 18 : 15, isLit ? '#b96c24' : '#4c5d4d', surveyed ? '#3e5f55' : '#7e725e');
      if (isLit) {
        drawFlame(ctx, x + radius * 0.7, y - radius * 0.76, 8.5, time, 0.95, '#ffbf50');
      } else if (isBeaconLandmark) {
        ctx.fillStyle = 'rgba(65, 56, 43, 0.72)';
        ctx.beginPath();
        ctx.arc(x + radius * 0.68, y - radius * 0.7, 3.2, 0, TAU);
        ctx.fill();
      }

      // Landmark label with a strong parchment halo.
      const major = lm.major;
      const size = major ? 12.3 : 11;
      const label = lm.shortName;
      ctx.save();
      ctx.font = `${major ? 700 : 600} ${size}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(246, 233, 202, 0.94)';
      ctx.lineWidth = 4.2;
      ctx.strokeText(label, tx, ty);
      ctx.fillStyle = surveyed ? (major ? '#3f3024' : '#534234') : 'rgba(77, 62, 44, 0.66)';
      ctx.fillText(label, tx, ty);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawRoute(ctx, game, mapRect, lx, ly, time) {
    const state = game.state;
    const route = state.route;
    if (!route?.points || route.points.length < 2) return;
    ctx.save();
    roundRectPath(ctx, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 8);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(lx(route.points[0].x), ly(route.points[0].y));
      for (let i = 1; i < route.points.length - 1; i++) {
        const a = route.points[i];
        const b = route.points[i + 1];
        ctx.quadraticCurveTo(lx(a.x), ly(a.y), lx((a.x + b.x) / 2), ly((a.y + b.y) / 2));
      }
      const last = route.points[route.points.length - 1];
      ctx.lineTo(lx(last.x), ly(last.y));
    };
    trace();
    ctx.strokeStyle = 'rgba(42, 31, 20, 0.62)';
    ctx.lineWidth = 8;
    ctx.stroke();
    trace();
    ctx.strokeStyle = 'rgba(255, 243, 199, 0.94)';
    ctx.lineWidth = 5.4;
    ctx.stroke();
    trace();
    ctx.setLineDash([11, 7.5]);
    ctx.lineDashOffset = -time * 26;
    ctx.strokeStyle = route.mode === 'pin' ? '#2f9f9a' : '#d88d27';
    ctx.lineWidth = 3.6;
    ctx.stroke();
    ctx.setLineDash([]);
    // Tiny direction chevrons every few points.
    for (let i = 1; i < route.points.length - 1; i += 2) {
      const a = route.points[i];
      const b = route.points[i + 1];
      const mx = lx((a.x + b.x) / 2);
      const my = ly((a.y + b.y) / 2);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.atan2(ly(b.y) - ly(a.y), lx(b.x) - lx(a.x)));
      drawDiamond(ctx, 0, 0, 4.3, route.mode === 'pin' ? '#2f9f9a' : '#d88d27', 'rgba(255, 244, 209, 0.9)', 1.3);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawPlayer(ctx, game, mapRect, lx, ly, time) {
    const focus = getFocus(game);
    const x = lx(focus.x);
    const y = ly(focus.y);
    const pulse = 0.88 + 0.12 * Math.sin(time * 4.6);
    ctx.save();
    drawGlow(ctx, x, y, 35 * pulse, '#ffd36b', 0.48);
    ctx.strokeStyle = 'rgba(213, 139, 48, 0.84)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 17 + pulse * 2.5, 0, TAU);
    ctx.stroke();
    ctx.translate(x, y);
    ctx.rotate(focus.heading + Math.PI / 2);
    ctx.fillStyle = '#fff6dc';
    ctx.strokeStyle = '#263b32';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9.2, 9.2);
    ctx.lineTo(0, 4.8);
    ctx.lineTo(-9.2, 9.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Readable keeper tag: tuck it below-left on the crowded western half so it never lands on survey labels.
    const label = focus.driving ? 'WREN · SAIL-CART' : 'WREN';
    const westSide = x < mapRect.x + mapRect.w * 0.46;
    const lxTag = westSide
      ? clamp(x - 18, mapRect.x + 96, mapRect.x + mapRect.w - 8)
      : clamp(x + 18, mapRect.x + 8, mapRect.x + mapRect.w - 110);
    const lyTag = clamp(y + (westSide ? 22 : -17), mapRect.y + 12, mapRect.y + mapRect.h - 12);
    drawCapsule(ctx, label, lxTag, lyTag, {
      align: westSide ? 'right' : 'left',
      size: 9.5, weight: 700, fill: 'rgba(23, 43, 37, 0.92)', border: 'rgba(255, 226, 160, 0.62)', color: '#ffecbd', padX: 8, height: 20, radius: 8,
    });
  }

  _drawDestination(ctx, game, mapRect, lx, ly, time) {
    const state = game.state;
    const target = state.route?.target ?? getQuestTarget(game);
    const x = lx(target.x);
    const y = ly(target.y);
    const pulse = 0.86 + 0.14 * Math.sin(time * 4.4);
    const color = state.route?.mode === 'pin' ? '#35b4af' : '#dc8a24';
    ctx.save();
    drawGlow(ctx, x, y, 30 * pulse, color, 0.46);
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = color;
    ctx.fillRect(-7.2 * pulse, -7.2 * pulse, 14.4 * pulse, 14.4 * pulse);
    ctx.strokeStyle = 'rgba(255, 246, 217, 0.95)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-7.2 * pulse, -7.2 * pulse, 14.4 * pulse, 14.4 * pulse);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    drawIcon(ctx, target.icon ?? 'marker', 0, 0, 12, '#fff5d8');
    ctx.restore();
    const label = target.kind === 'pin' ? 'Pinned destination' : target.shortObjective ?? target.label;
    const tagY = clamp(y - 26, mapRect.y + 15, mapRect.y + mapRect.h - 16);
    drawCapsule(ctx, label.toUpperCase(), clamp(x, mapRect.x + 90, mapRect.x + mapRect.w - 90), tagY, {
      align: 'center', size: 10.5, weight: 700, fill: 'rgba(64, 43, 27, 0.92)', border: 'rgba(255, 229, 170, 0.66)', color: '#fff0c6', padX: 10, height: 23, radius: 10, icon: state.route?.mode === 'pin' ? 'marker' : target.icon,
    });
  }

  _drawSidebar(ctx, game, side, time) {
    const state = game.state;
    const percent = completionPercent(state);
    const sideDone = sideTasksDone(state);
    const profile = ROUTE_PROFILES[state.routeProfileIndex % ROUTE_PROFILES.length];
    const x = side.x;
    const y = side.y;
    const w = side.w;
    const h = side.h;
    drawPanel(ctx, x, y, w, h, {
      fill: 'rgba(18, 36, 33, 0.955)', border: 'rgba(255, 225, 165, 0.42)', radius: 18,
      shadowColor: 'rgba(3, 12, 13, 0.48)', shadowBlur: 26, shadowOffsetY: 10,
    });
    // Header.
    drawIcon(ctx, 'compass', x + 27, y + 28, 20, COLORS.gold);
    drawText(ctx, 'SURVEY LEDGER', x + 46, y + 29, {
      size: 13, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle', letterSpacing: 1.5,
    });
    drawText(ctx, 'Long Night Eve', x + w - 18, y + 29, {
      size: 11, weight: 600, family: FONT_SERIF, fill: 'rgba(242, 224, 186, 0.72)', align: 'right', baseline: 'middle',
    });
    fillRoundRect(ctx, x + 16, y + 47, w - 32, 1, 0.5, 'rgba(255, 231, 179, 0.17)');

    // Completion ring and stats.
    const ringX = x + 54;
    const ringY = y + 104;
    const ringR = 33;
    ctx.save();
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(255, 239, 205, 0.12)';
    ctx.beginPath();
    ctx.arc(ringX, ringY, ringR, 0, TAU);
    ctx.stroke();
    const ringGrad = ctx.createLinearGradient(ringX - ringR, ringY - ringR, ringX + ringR, ringY + ringR);
    ringGrad.addColorStop(0, '#ffe08e');
    ringGrad.addColorStop(1, '#ef8c55');
    ctx.strokeStyle = ringGrad;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ringX, ringY, ringR, -Math.PI / 2, -Math.PI / 2 + (percent / 100) * TAU);
    ctx.stroke();
    ctx.restore();
    drawText(ctx, `${Math.round(percent)}%`, ringX, ringY - 2, {
      size: 17, weight: 700, family: FONT_SERIF, fill: COLORS.cream, align: 'center', baseline: 'middle',
    });
    drawText(ctx, 'VALE', ringX, ringY + 16, {
      size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(255, 226, 166, 0.74)', align: 'center', baseline: 'middle', letterSpacing: 1.2,
    });
    drawText(ctx, 'THE LONG NIGHT ROAD', x + 102, y + 78, {
      size: 10, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.2,
    });
    drawText(ctx, `${state.litBeacons.size} of 5 beacons awake`, x + 102, y + 99, {
      size: 15, weight: 700, family: FONT_SERIF, fill: COLORS.cream, baseline: 'middle',
    });
    const walkedMetres = state.stats.distance * WORLD.metersPerUnit;
    const walkedLabel = walkedMetres >= 1000
      ? `${(walkedMetres / 1000).toFixed(1)} km walked`
      : `${Math.round(walkedMetres)} m walked`;
    drawText(ctx, walkedLabel, x + 102, y + 120, {
      size: 11, weight: 500, family: FONT_SANS, fill: 'rgba(243, 227, 195, 0.7)', baseline: 'middle',
    });

    // Stat grid.
    const stats = [
      ['flame', 'Beacons', `${state.litBeacons.size}/5`],
      ['shard', 'Star shards', `${state.shards.size}/12`],
      ['view', 'Viewpoints', `${state.viewpoints.size}/8`],
      ['town', 'Regions', `${state.discoveredRegions.size}/${REGIONS.length}`],
      ['hive', 'Side tasks', `${sideDone}/3`],
      ['sheep', 'Lambs', `${state.side.sheep.found.size}/3`],
    ];
    const gridY = y + 152;
    for (let i = 0; i < stats.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = x + 20 + col * (w - 36) / 2;
      const sy = gridY + row * 28;
      const [icon, label, value] = stats[i];
      ctx.fillStyle = 'rgba(255, 244, 217, 0.055)';
      fillRoundRect(ctx, sx, sy - 10, (w - 44) / 2, 24, 7, 'rgba(255, 244, 217, 0.055)');
      drawIcon(ctx, icon, sx + 13, sy + 2, 13, COLORS.gold);
      drawText(ctx, label, sx + 25, sy + 2, {
        size: 10.5, weight: 600, family: FONT_SANS, fill: 'rgba(244, 229, 198, 0.76)', baseline: 'middle',
      });
      drawText(ctx, value, sx + (w - 44) / 2 - 8, sy + 2, {
        size: 11.5, weight: 700, family: FONT_SANS, fill: COLORS.cream, align: 'right', baseline: 'middle',
      });
    }

    // Route preference block (also clickable).
    const routeY = y + 248;
    fillRoundRect(ctx, x + 14, routeY, w - 28, 76, 12, 'rgba(255, 222, 152, 0.075)');
    strokeRoundRect(ctx, x + 14.5, routeY + 0.5, w - 29, 75, 12, rgba(profile.color, 0.38), 1);
    drawText(ctx, 'CHOSEN ROUTE', x + 28, routeY + 18, {
      size: 9.5, weight: 700, family: FONT_SANS, fill: 'rgba(247, 229, 194, 0.68)', baseline: 'middle', letterSpacing: 1.2,
    });
    drawDiamond(ctx, x + 31, routeY + 41, 7, profile.color, 'rgba(18, 34, 31, 0.9)', 1.5);
    drawText(ctx, profile.name, x + 47, routeY + 40, {
      size: 17, weight: 700, family: FONT_SERIF, fill: COLORS.cream, baseline: 'middle',
    });
    drawText(ctx, 'R  switch', x + w - 28, routeY + 20, {
      size: 9.5, weight: 700, family: FONT_SANS, fill: rgba(profile.color, 0.9), align: 'right', baseline: 'middle', letterSpacing: 0.7,
    });
    drawText(ctx, profile.blurb, x + 28, routeY + 59, {
      size: 10.5, weight: 500, family: FONT_SANS, fill: 'rgba(243, 228, 197, 0.72)', baseline: 'middle',
    });

    // Legend.
    const legY = routeY + 103;
    drawText(ctx, 'MAP LEGEND', x + 22, legY, {
      size: 10, weight: 700, family: FONT_SANS, fill: COLORS.gold, baseline: 'middle', letterSpacing: 1.4,
    });
    const rows = [
      ['route', 'Active route', 'dashed line'],
      ['beacon', 'Beacon shrine', 'lit / sleeping'],
      ['shard', 'Star shard', '12 hidden'],
      ['view', 'Viewpoint', '8 vistas'],
      ['npcs', 'Landmark', 'survey pin'],
    ];
    const rowH = Math.min(31, Math.max(24, (h - (legY - y) - 64) / rows.length));
    for (let i = 0; i < rows.length; i++) {
      const ry = legY + 25 + i * rowH;
      const [kind, label, sub] = rows[i];
      if (kind === 'route') {
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = profile.color;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + 23, ry);
        ctx.lineTo(x + 54, ry);
        ctx.stroke();
        ctx.restore();
        drawDiamond(ctx, x + 55, ry, 4.5, profile.color, 'rgba(18, 34, 31, 0.9)', 1.2);
      } else if (kind === 'beacon') {
        drawGlow(ctx, x + 38, ry, 16, '#ffd36b', 0.34);
        drawFlame(ctx, x + 30, ry, 10, time, 0.95, '#ffd36b');
        ctx.strokeStyle = 'rgba(255, 224, 159, 0.64)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x + 49, ry, 5.6, 0, TAU);
        ctx.stroke();
      } else if (kind === 'shard') {
        drawShardShape(ctx, x + 37, ry, 10, '#9ff0df', time);
      } else if (kind === 'view') {
        drawIcon(ctx, 'eye', x + 37, ry, 18, '#8fe0d2');
      } else {
        drawIcon(ctx, 'town', x + 37, ry, 17, '#ffd36b');
      }
      drawText(ctx, label, x + 70, ry - 1, {
        size: 11.2, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle',
      });
      drawText(ctx, sub, x + w - 20, ry - 1, {
        size: 9.3, weight: 500, family: FONT_SANS, fill: 'rgba(242, 226, 193, 0.6)', align: 'right', baseline: 'middle',
      });
    }

    // Foot controls.
    const footY = y + h - 34;
    fillRoundRect(ctx, x + 14, footY - 11, w - 28, 1, 0.5, 'rgba(255, 231, 179, 0.14)');
    drawText(ctx, 'Click map to pin', x + 22, footY + 7, {
      size: 10.5, weight: 600, family: FONT_SANS, fill: 'rgba(243, 228, 198, 0.72)', baseline: 'middle',
    });
    drawText(ctx, 'R route · M close', x + w - 22, footY + 7, {
      size: 10.5, weight: 600, family: FONT_SANS, fill: 'rgba(243, 228, 198, 0.72)', align: 'right', baseline: 'middle',
    });
  }

  draw(ctx, game, w, h, time, lighting) {
    const surface = this.ensureSurface();
    const layout = this._layout(w, h);
    const { sheet, mapRect, side } = layout;
    const state = game.state;
    const lx = (wx) => mapRect.x + (wx / WORLD.width) * mapRect.w;
    const ly = (wy) => mapRect.y + (wy / WORLD.height) * mapRect.h;

    ctx.save();
    // Table backdrop.
    const backdrop = ctx.createRadialGradient(w * 0.48, h * 0.42, 80, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    backdrop.addColorStop(0, '#263c36');
    backdrop.addColorStop(0.58, '#172a27');
    backdrop.addColorStop(1, '#0b1818');
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, w, h);
    // Subtle diagonal desk boards.
    ctx.strokeStyle = 'rgba(255, 235, 190, 0.028)';
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 86) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }

    this._drawParchment(ctx, sheet, time);

    // Heading block on the parchment.
    drawIcon(ctx, 'compass', sheet.x + 48, sheet.y + 41, 26, '#7b5630');
    drawText(ctx, 'LANTERN VALE', sheet.x + 70, sheet.y + 42, {
      family: FONT_SERIF, weight: 700, size: 32, fill: '#493322', baseline: 'middle', letterSpacing: 2.1,
      shadow: 'rgba(255, 246, 220, 0.55)', shadowBlur: 1, shadowOffsetY: 1,
    });
    drawText(ctx, 'THE SUNKEN BELL ROAD  ·  CARTOGRAPHER’S SURVEY', sheet.x + 72, sheet.y + 65, {
      family: FONT_SANS, weight: 700, size: 10, fill: 'rgba(87, 61, 37, 0.76)', baseline: 'middle', letterSpacing: 1.35,
    });
    drawCompassRose(ctx, layout.mapRect.x + layout.mapRect.w - 42, layout.mapRect.y + 48, 25, time);

    // Map plate.
    ctx.save();
    ctx.shadowColor = 'rgba(51, 33, 17, 0.32)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    fillRoundRect(ctx, mapRect.x - 5, mapRect.y - 5, mapRect.w + 10, mapRect.h + 10, 10, '#d5ba83');
    ctx.restore();
    ctx.save();
    roundRectPath(ctx, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 8);
    ctx.clip();
    ctx.drawImage(surface.canvas, mapRect.x, mapRect.y, mapRect.w, mapRect.h);
    // Warm paper unification wash.
    ctx.fillStyle = 'rgba(246, 224, 177, 0.10)';
    ctx.fillRect(mapRect.x, mapRect.y, mapRect.w, mapRect.h);
    // A fine survey grid.
    ctx.strokeStyle = 'rgba(73, 51, 30, 0.085)';
    ctx.lineWidth = 0.8;
    for (let i = 1; i < 8; i++) {
      const gx = mapRect.x + (i / 8) * mapRect.w;
      ctx.beginPath(); ctx.moveTo(gx, mapRect.y); ctx.lineTo(gx, mapRect.y + mapRect.h); ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      const gy = mapRect.y + (i / 6) * mapRect.h;
      ctx.beginPath(); ctx.moveTo(mapRect.x, gy); ctx.lineTo(mapRect.x + mapRect.w, gy); ctx.stroke();
    }
    ctx.restore();

    this._drawFog(ctx, game, mapRect, lx, ly);
    this._drawRegionNames(ctx, game, mapRect, lx, ly, time);
    this._drawLandmarks(ctx, game, mapRect, lx, ly, time);
    this._drawRoute(ctx, game, mapRect, lx, ly, time);
    this._drawDestination(ctx, game, mapRect, lx, ly, time);
    this._drawPlayer(ctx, game, mapRect, lx, ly, time);
    this._drawSidebar(ctx, game, side, time);

    // Ink border over the map plate.
    ctx.strokeStyle = 'rgba(83, 57, 33, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(mapRect.x - 0.5, mapRect.y - 0.5, mapRect.w + 1, mapRect.h + 1);
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.58)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mapRect.x + 4.5, mapRect.y + 4.5, mapRect.w - 9, mapRect.h - 9);

    // Top-right close affordance.
    const closeX = sheet.x + sheet.w - 38;
    const closeY = sheet.y + 38;
    fillRoundRect(ctx, closeX - 17, closeY - 17, 34, 34, 10, 'rgba(72, 50, 30, 0.14)');
    strokeRoundRect(ctx, closeX - 16.5, closeY - 16.5, 33, 33, 10, 'rgba(82, 57, 34, 0.44)', 1);
    drawText(ctx, 'M', closeX, closeY + 1, {
      family: FONT_SANS, weight: 700, size: 14, fill: '#5e4128', align: 'center', baseline: 'middle',
    });
    drawText(ctx, 'M / ESC  CLOSE', sheet.x + sheet.w - 68, sheet.y + 40, {
      family: FONT_SANS, weight: 700, size: 9.5, fill: 'rgba(79, 55, 33, 0.68)', align: 'right', baseline: 'middle', letterSpacing: 1.0,
    });
    ctx.restore();
  }
}
