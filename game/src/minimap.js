// Always-on corner minimap: real terrain crop, dashed route, destination diamond, landmarks and player arrow.

import {
  REGIONS, LANDMARKS, BEACONS, getRegion,
} from './world-data.js';
import { COLORS, FONT_SANS, FONT_SERIF } from './config.js';
import { clamp, lerp, TAU, wrapAngle } from './rng.js';
import {
  drawPanel, drawText, drawDiamond, drawIcon, drawGlow, fillRoundRect, roundRectPath, rgba,
} from './draw-utils.js';
import { createMapSurface, mapSourceForBounds } from './map-paint.js';
import { getFocus, getQuestTarget } from './quests.js';

export class Minimap {
  constructor(world) {
    this.world = world;
    this.surface = null;
  }

  ensureSurface() {
    if (!this.surface) this.surface = createMapSurface(this.world);
    return this.surface;
  }

  _computeView(game, focus) {
    const state = game.state;
    const target = state.route?.target ?? getQuestTarget(game);
    let minX = Math.min(focus.x, target.x);
    let maxX = Math.max(focus.x, target.x);
    let minY = Math.min(focus.y, target.y);
    let maxY = Math.max(focus.y, target.y);
    if (state.route?.points) {
      for (const p of state.route.points) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
    }
    const aspect = 236 / 158;
    const pad = 260;
    let spanX = Math.max(1320, maxX - minX + pad * 2);
    let spanY = spanX / aspect;
    const needY = Math.max(980, maxY - minY + pad * 1.3);
    if (spanY < needY) {
      spanY = needY;
      spanX = spanY * aspect;
    }
    if (spanX > 4850) {
      spanX = 4850;
      spanY = spanX / aspect;
    }
    const cx = clamp((minX + maxX) / 2, spanX / 2, this.world.width - spanX / 2);
    const cy = clamp((minY + maxY) / 2, spanY / 2, this.world.height - spanY / 2);
    return { left: cx - spanX / 2, top: cy - spanY / 2, right: cx + spanX / 2, bottom: cy + spanY / 2, spanX, spanY };
  }

  draw(ctx, game, w, h, time, lighting) {
    const state = game.state;
    if (state.mode === 'map') return;
    if (state.mode === 'title' && !state.shot) return;
    const surface = this.ensureSurface();
    const focus = getFocus(game);
    const view = this._computeView(game, focus);
    const mw = 256;
    const mh = 204;
    const x = w - mw - 22;
    const y = h - mh - 22;
    const ix = x + 10;
    const iy = y + 34;
    const iw = mw - 20;
    const ih = mh - 44;
    const region = this.world.regionAt(focus.x, focus.y);
    const target = state.route?.target ?? getQuestTarget(game);

    ctx.save();
    drawPanel(ctx, x, y, mw, mh, {
      fill: 'rgba(14, 29, 27, 0.94)', border: 'rgba(255, 226, 166, 0.44)', radius: 18,
      shadowColor: 'rgba(2, 9, 10, 0.5)', shadowBlur: 22, shadowOffsetY: 8,
    });
    // Header.
    drawIcon(ctx, 'compass', x + 24, y + 17, 16, COLORS.gold);
    drawText(ctx, 'MAP', x + 39, y + 18, {
      size: 12, weight: 700, family: FONT_SANS, fill: COLORS.cream, baseline: 'middle', letterSpacing: 1.4,
    });
    drawText(ctx, region.shortName.toUpperCase(), x + mw - 36, y + 18, {
      size: 10.5, weight: 700, family: FONT_SANS, fill: COLORS.gold, align: 'right', baseline: 'middle', letterSpacing: 0.8,
    });
    fillRoundRect(ctx, x + mw - 29, y + 8, 19, 18, 5, 'rgba(255, 225, 166, 0.14)');
    drawText(ctx, 'M', x + mw - 19.5, y + 18, {
      size: 10, weight: 700, family: FONT_SANS, fill: COLORS.cream, align: 'center', baseline: 'middle',
    });

    ctx.save();
    roundRectPath(ctx, ix, iy, iw, ih, 12);
    ctx.clip();
    // Terrain crop derived from the shared world map.
    const src = mapSourceForBounds(surface, view.left, view.top, view.right, view.bottom);
    ctx.drawImage(surface.canvas, src.x, src.y, src.w, src.h, ix, iy, iw, ih);
    // Slight bottom vignette for legibility of overlays.
    const shade = ctx.createLinearGradient(0, iy, 0, iy + ih);
    shade.addColorStop(0, 'rgba(10, 24, 24, 0.06)');
    shade.addColorStop(0.7, 'rgba(10, 24, 24, 0.04)');
    shade.addColorStop(1, 'rgba(8, 20, 21, 0.42)');
    ctx.fillStyle = shade;
    ctx.fillRect(ix, iy, iw, ih);

    const toMiniX = (wx) => ix + ((wx - view.left) / view.spanX) * iw;
    const toMiniY = (wy) => iy + ((wy - view.top) / view.spanY) * ih;

    // Fog of war: undiscovered regions are veiled with a pale hatch.
    for (let i = 0; i < REGIONS.length; i++) {
      const reg = REGIONS[i];
      if (state.discoveredRegions.has(reg.id)) continue;
      if (reg.center.x + reg.radius < view.left || reg.center.x - reg.radius > view.right || reg.center.y + reg.radius < view.top || reg.center.y - reg.radius > view.bottom) continue;
      const fx = toMiniX(reg.center.x);
      const fy = toMiniY(reg.center.y);
      const fr = (reg.radius / view.spanX) * iw;
      ctx.fillStyle = 'rgba(238, 222, 185, 0.34)';
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(62, 48, 34, 0.38)';
      const fogFont = 12;
      ctx.font = `700 ${fogFont}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', fx, fy);
    }

    // Nearby landmark pins (major ones only to stay readable).
    for (let i = 0; i < LANDMARKS.length; i++) {
      const lm = LANDMARKS[i];
      if (!lm.major) continue;
      if (lm.x < view.left - 60 || lm.x > view.right + 60 || lm.y < view.top - 60 || lm.y > view.bottom + 60) continue;
      if (target.kind === 'beacon' && Math.hypot(lm.x - target.x, lm.y - target.y) < 90) continue;
      const lx = toMiniX(lm.x);
      const ly = toMiniY(lm.y);
      ctx.fillStyle = 'rgba(28, 41, 35, 0.72)';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 235, 187, 0.92)';
      ctx.beginPath();
      ctx.arc(lx, ly, 2, 0, TAU);
      ctx.fill();
      if (lm.id === 'emberfall-market' || lm.id === 'bellwake-lighthouse' || lm.id === 'gildermill') {
        drawText(ctx, lm.shortName, lx, ly - 9, {
          size: 8.5, weight: 700, family: FONT_SANS, fill: 'rgba(255, 246, 219, 0.9)', align: 'center', baseline: 'bottom',
          shadow: 'rgba(8, 18, 18, 0.88)', shadowBlur: 4,
        });
      }
    }

    // Unlit/lit beacons as soft suns.
    for (let i = 0; i < BEACONS.length; i++) {
      const beacon = BEACONS[i];
      if (beacon.x < view.left || beacon.x > view.right || beacon.y < view.top || beacon.y > view.bottom) continue;
      if (target.kind === 'beacon' && target.beaconId === beacon.id) continue;
      const bx = toMiniX(beacon.x);
      const by = toMiniY(beacon.y);
      const lit = state.litBeacons.has(beacon.id);
      drawGlow(ctx, bx, by, 11, lit ? '#ffd36b' : '#d7c9a7', lit ? 0.8 : 0.22);
      ctx.fillStyle = lit ? '#ffe08a' : 'rgba(56, 62, 50, 0.7)';
      ctx.beginPath();
      ctx.arc(bx, by, 3.4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 31, 27, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // NPC dots.
    if (game.entities?.npcs) {
      for (const npc of game.entities.npcs) {
        if (npc.x < view.left || npc.x > view.right || npc.y < view.top || npc.y > view.bottom) continue;
        const nx = toMiniX(npc.x);
        const ny = toMiniY(npc.y);
        ctx.fillStyle = 'rgba(255, 244, 208, 0.88)';
        ctx.beginPath();
        ctx.arc(nx, ny, 2, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 48, 42, 0.8)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Quest route line with a moving dashed rhythm.
    const route = state.route;
    if (route?.points && route.points.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(toMiniX(route.points[0].x), toMiniY(route.points[0].y));
      for (let i = 1; i < route.points.length - 1; i++) {
        const p0 = route.points[i];
        const p1 = route.points[i + 1];
        const mx = (p0.x + p1.x) / 2;
        const my = (p0.y + p1.y) / 2;
        ctx.quadraticCurveTo(toMiniX(p0.x), toMiniY(p0.y), toMiniX(mx), toMiniY(my));
      }
      const last = route.points[route.points.length - 1];
      ctx.lineTo(toMiniX(last.x), toMiniY(last.y));
      ctx.strokeStyle = 'rgba(13, 26, 25, 0.78)';
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.setLineDash([8, 5.5]);
      ctx.lineDashOffset = -time * 22;
      ctx.strokeStyle = route.color ?? COLORS.route;
      ctx.lineWidth = 2.9;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Destination diamond and icon.
    const tx = toMiniX(target.x);
    const ty = toMiniY(target.y);
    const pulse = 0.82 + 0.18 * Math.sin(time * 4.2);
    const destColor = route?.mode === 'pin' ? COLORS.pin : '#ffd36b';
    ctx.save();
    ctx.translate(tx, ty);
    drawGlow(ctx, 0, 0, 24 * pulse, destColor, 0.46);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = destColor;
    ctx.fillRect(-6.2 * pulse, -6.2 * pulse, 12.4 * pulse, 12.4 * pulse);
    ctx.strokeStyle = 'rgba(22, 34, 29, 0.92)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-6.2 * pulse, -6.2 * pulse, 12.4 * pulse, 12.4 * pulse);
    ctx.restore();
    ctx.save();
    ctx.translate(tx, ty);
    drawIcon(ctx, target.icon ?? 'marker', 0, 0, 10, '#1f342e');
    ctx.restore();

    // Player heading arrow.
    const px = toMiniX(focus.x);
    const py = toMiniY(focus.y);
    ctx.save();
    ctx.translate(px, py);
    drawGlow(ctx, 0, 0, 18, '#fff0ba', 0.46);
    ctx.rotate(focus.heading + Math.PI / 2);
    ctx.fillStyle = '#fff5d8';
    ctx.strokeStyle = '#17302c';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(0, -9.3);
    ctx.lineTo(6.6, 6.6);
    ctx.lineTo(0, 3.3);
    ctx.lineTo(-6.6, 6.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Footer: route distance or pin status and a compact world-north hint.
    const footerY = y + mh - 14;
    const modeLabel = route?.mode === 'pin' ? 'PIN' : 'QUEST';
    const distText = route ? `${Math.max(0, Math.round(route.meters))}m` : '';
    drawText(ctx, `${modeLabel}  ${distText}`, x + 14, footerY, {
      size: 11, weight: 700, family: FONT_SANS, fill: route?.mode === 'pin' ? COLORS.pin : COLORS.gold, baseline: 'middle', letterSpacing: 0.7,
    });
    drawText(ctx, `N ↑  ${route?.profileName?.toUpperCase() ?? 'FASTEST'}`, x + mw - 14, footerY, {
      size: 10.5, weight: 600, family: FONT_SANS, fill: 'rgba(240, 224, 190, 0.72)', align: 'right', baseline: 'middle',
    });
    ctx.restore();
  }
}
