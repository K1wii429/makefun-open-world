// Typewriter dialogue controller with procedural speaker portraits and quest-aware conversation pages.

import { COLORS, FONT_SERIF, FONT_SANS } from './config.js';
import { clamp, hashString, TAU } from './rng.js';
import {
  fillRoundRect, strokeRoundRect, drawPanel, drawText, wrapText, drawCapsule, drawGlow, rgba,
} from './draw-utils.js';
import { drawPortrait } from './sprites.js';
import { npcDialogue } from './quests.js';

const TONE_COLORS = {
  quest: '#ffd16b',
  side: '#7be3d2',
  neutral: '#e8d2a5',
};

export class Dialogue {
  constructor() {
    this.active = false;
    this.speaker = '';
    this.role = '';
    this.look = null;
    this.pages = [];
    this.pageIndex = 0;
    this.chars = 0;
    this.charBlip = 0;
    this.tone = 'neutral';
    this.onFinish = null;
    this.openTime = 0;
    this.portraitSeed = 1;
  }

  start(game, options) {
    const pages = (options.lines ?? []).filter((line) => typeof line === 'string' && line.length > 0);
    if (pages.length === 0) return false;
    this.active = true;
    this.speaker = options.speaker ?? 'Villager';
    this.role = options.role ?? '';
    this.look = options.look ?? { skin: '#e3b18b', hair: '#6e4c38', outfit: '#4c776d', accent: '#ffd16b' };
    this.pages = pages;
    this.pageIndex = 0;
    this.chars = 0;
    this.charBlip = 0;
    this.tone = options.tone ?? 'neutral';
    this.onFinish = options.onFinish ?? null;
    this.openTime = game.state.elapsed;
    this.portraitSeed = hashString(this.speaker);
    game.audio?.dialogueOpen?.();
    return true;
  }

  startNpc(game, npc) {
    if (!npc) return false;
    const conversation = npcDialogue(game, npc);
    return this.start(game, conversation);
  }

  currentText() {
    return this.pages[this.pageIndex] ?? '';
  }

  isComplete() {
    return this.chars >= this.currentText().length;
  }

  update(dt, game) {
    if (!this.active) return;
    const full = this.currentText();
    if (this.chars >= full.length) {
      this.chars = full.length;
      return;
    }
    const before = Math.floor(this.chars);
    this.chars = Math.min(full.length, this.chars + dt * 49);
    const after = Math.floor(this.chars);
    this.charBlip += after - before;
    if (this.charBlip >= 5) {
      this.charBlip = 0;
      const pitch = 0.86 + (this.portraitSeed % 9) * 0.045 + (after % 7) * 0.008;
      game.audio?.dialogueBlip?.(pitch);
    }
  }

  advance(game) {
    if (!this.active) return false;
    const full = this.currentText();
    if (this.chars < full.length) {
      this.chars = full.length;
      return true;
    }
    if (this.pageIndex < this.pages.length - 1) {
      this.pageIndex += 1;
      this.chars = 0;
      this.charBlip = 0;
      game.audio?.dialoguePage?.();
      return true;
    }
    const finish = this.onFinish;
    this.active = false;
    this.pages = [];
    this.onFinish = null;
    game.state.stats.dialogueCount += 1;
    game.audio?.dialogueClose?.();
    if (typeof finish === 'function') finish();
    return true;
  }

  close(game) {
    if (!this.active) return false;
    this.active = false;
    this.pages = [];
    this.onFinish = null;
    game.audio?.dialogueClose?.();
    return true;
  }

  draw(ctx, w, h, time, lighting) {
    if (!this.active) return;
    const accent = TONE_COLORS[this.tone] ?? TONE_COLORS.neutral;
    const boxW = Math.min(830, w - 340);
    const boxH = 166;
    const x = Math.max(40, (w - boxW) / 2 - 96);
    const y = h - boxH - 26;
    const appear = clamp((time - 0) * 8, 0, 1);
    const portraitX = x + 84;
    const portraitY = y + 79;

    ctx.save();
    ctx.globalAlpha = appear;
    ctx.fillStyle = 'rgba(5, 15, 16, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x + boxW / 2, y + boxH + 8, boxW * 0.48, 20, 0, 0, TAU);
    ctx.fill();
    drawPanel(ctx, x, y, boxW, boxH, {
      fill: 'rgba(15, 32, 30, 0.955)', border: rgba(accent, 0.62), lineWidth: 1.6, radius: 22,
      shadowColor: 'rgba(2, 9, 10, 0.55)', shadowBlur: 28, shadowOffsetY: 10,
    });
    // Accent rule and little lantern bead.
    fillRoundRect(ctx, x + 20, y + 14, 5, boxH - 28, 2.5, accent);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x + 22.5, y + 23, 4.5, 0, TAU);
    ctx.fill();

    // Portrait medallion.
    drawGlow(ctx, portraitX, portraitY, 74, accent, 0.16);
    ctx.save();
    ctx.beginPath();
    ctx.arc(portraitX, portraitY, 52, 0, TAU);
    ctx.clip();
    drawPortrait(ctx, this.look, portraitX, portraitY, 112, time, {
      bg: this.tone === 'quest' ? '#3c5d50' : this.tone === 'side' ? '#2f6064' : '#3f5a57',
    });
    ctx.restore();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(portraitX, portraitY, 52, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(15, 31, 29, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(portraitX, portraitY, 57.5, 0, TAU);
    ctx.stroke();

    // Speaker name and role badge.
    drawText(ctx, this.speaker, x + 158, y + 38, {
      family: FONT_SERIF, weight: 700, size: 26, fill: COLORS.cream, baseline: 'middle',
      shadow: 'rgba(0,0,0,0.45)', shadowBlur: 4, shadowY: 2,
    });
    const nameWidth = ctx.measureText(this.speaker).width || 82;
    if (this.role) {
      drawCapsule(ctx, this.role.toUpperCase(), x + 170 + nameWidth, y + 37, {
        size: 10.5, weight: 700, fill: rgba(accent, 0.14), border: rgba(accent, 0.48),
        color: accent, padX: 10, height: 23, radius: 10, letterSpacing: 0.8,
      });
    }

    // Typewriter body. Wrapping the full page keeps line breaks stable as letters appear.
    const bodyX = x + 158;
    const bodyY = y + 60;
    const bodyW = boxW - 188;
    const body = this.currentText();
    const lines = wrapText(ctx, body, bodyW, 500, 18.5, FONT_SANS);
    let remaining = Math.floor(this.chars);
    ctx.save();
    ctx.font = `500 18.5px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    for (let i = 0; i < lines.length && i < 3; i++) {
      const line = lines[i];
      if (remaining <= 0) break;
      const visible = line.slice(0, remaining);
      remaining -= line.length;
      drawText(ctx, visible, bodyX, bodyY + i * 27, {
        weight: 500, size: 18.5, family: FONT_SANS, fill: '#f6ead0', baseline: 'top',
        shadow: 'rgba(0,0,0,0.28)', shadowBlur: 2, shadowY: 1,
      });
    }
    ctx.restore();

    // Page dots and advance cue.
    const dotY = y + boxH - 20;
    const dots = this.pages.length;
    for (let i = 0; i < dots; i++) {
      ctx.fillStyle = i === this.pageIndex ? accent : 'rgba(255, 237, 200, 0.24)';
      ctx.beginPath();
      ctx.arc(bodyX + 7 + i * 15, dotY, i === this.pageIndex ? 3.8 : 2.8, 0, TAU);
      ctx.fill();
    }
    const ready = this.isComplete();
    const pulse = ready ? 0.72 + 0.28 * Math.sin(time * 5.2) : 0.5;
    const cue = ready ? (this.pageIndex < this.pages.length - 1 ? 'E / CLICK  NEXT' : 'E / CLICK  CLOSE') : 'E / CLICK  CONTINUE';
    drawText(ctx, cue, x + boxW - 24, y + boxH - 22, {
      size: 11.5, weight: 700, family: FONT_SANS, fill: rgba(accent, pulse), align: 'right', baseline: 'middle', letterSpacing: 1.1,
    });
    // Small animated diamond on the right rim when a page is complete.
    const dx = x + boxW - 19;
    const dy = y + 31;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = rgba(accent, ready ? pulse : 0.28);
    ctx.fillRect(-4.2, -4.2, 8.4, 8.4);
    ctx.restore();
    ctx.restore();
  }
}
