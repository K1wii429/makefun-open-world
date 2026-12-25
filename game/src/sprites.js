// Procedural character, portrait, sail-cart, boat and animal art. No bitmaps anywhere.

import { COLORS, FONT_SANS, FONT_SERIF, SPRITE_SCALE } from './config.js';
import { clamp, lerp, hash2, TAU, wrapAngle } from './rng.js';
import {
  fillRoundRect, strokeRoundRect, drawGlow, rgba, drawText, drawFlame, drawIcon, drawShardShape,
} from './draw-utils.js';

export const HERO_LOOK = {
  name: 'Wren', role: 'Lantern-Keeper', skin: '#efb88c', hair: '#7e4b32', outfit: '#2f6b62',
  accent: '#ef7f55', hat: 'keeper', accessory: 'satchel', build: 'normal',
};

export function facingFromAngle(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (Math.abs(c) >= Math.abs(s)) return c >= 0 ? 'right' : 'left';
  return s >= 0 ? 'down' : 'up';
}

export function lanternWorldPos(player) {
  const facing = player.facing ?? facingFromAngle(player.facingAngle ?? 0);
  const side = facing === 'left' ? -1 : 1;
  const scale = player.spriteScale ?? SPRITE_SCALE.player;
  const swing = Math.sin((player.walkPhase ?? 0) * 2 + 0.8) * 0.34 * (player.moveAmount ?? 0);
  const lx = side * 23 + swing * 10;
  const ly = -25 + Math.abs(swing) * 5;
  return { x: player.x + lx * scale, y: player.y + ly * scale, side };
}

let SHADOW_SPRITE = null;

function shadowSprite() {
  if (SHADOW_SPRITE !== null) return SHADOW_SPRITE;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    SHADOW_SPRITE = false;
    return SHADOW_SPRITE;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.createRadialGradient !== 'function') {
    SHADOW_SPRITE = false;
    return SHADOW_SPRITE;
  }
  const grad = ctx.createRadialGradient(48, 48, 4.8, 48, 48, 48);
  grad.addColorStop(0, 'rgba(8, 23, 26, 1)');
  grad.addColorStop(0.56, 'rgba(8, 23, 26, 0.72)');
  grad.addColorStop(1, 'rgba(8, 23, 26, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(48, 48, 48, 0, TAU);
  ctx.fill();
  SHADOW_SPRITE = canvas;
  return SHADOW_SPRITE;
}

export function drawSoftShadow(ctx, x, y, rx, ry, shadow, strength = 1, rot = 0) {
  if (!shadow) return;
  const dx = (shadow.dx ?? 18) * 0.56 * strength;
  const dy = (shadow.dy ?? 10) * 0.56 * strength;
  const alpha = (shadow.alpha ?? 0.24) * strength;
  ctx.save();
  ctx.translate(x + dx, y + dy);
  if (rot) ctx.rotate(rot);
  ctx.scale(Math.max(1, rx), Math.max(1, ry));
  const sprite = shadowSprite();
  if (sprite) {
    const prevAlpha = ctx.globalAlpha ?? 1;
    ctx.globalAlpha = prevAlpha * Math.max(0, Math.min(1, alpha));
    ctx.drawImage(sprite, -1, -1, 2, 2);
    ctx.globalAlpha = prevAlpha;
    ctx.restore();
    return;
  }
  const grad = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  grad.addColorStop(0, `rgba(8, 23, 26, ${alpha})`);
  grad.addColorStop(0.56, `rgba(8, 23, 26, ${alpha * 0.72})`);
  grad.addColorStop(1, 'rgba(8, 23, 26, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawLeg(ctx, x, y, width, height, color, boot, lift = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lift);
  fillRoundRect(ctx, -width / 2, 0, width, height, width * 0.42, color);
  fillRoundRect(ctx, -width * 0.68, height - 6, width * 1.42, 8, 3.5, boot);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(-width * 0.22, 2, width * 0.28, height - 9);
  ctx.restore();
}

function drawHandLantern(ctx, hx, hy, swing, time, glow = 0.25) {
  const cx = hx + swing * 15;
  const cy = hy + 15 - Math.abs(swing) * 3;
  ctx.save();
  // Warm atmosphere even in daylight; the additive pass adds the large night halo.
  drawGlow(ctx, cx, cy + 2, 28, '#ffd16b', 0.22 + glow * 0.22);
  ctx.strokeStyle = '#6a4a2c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.quadraticCurveTo(hx + swing * 10, hy + 7, cx, cy - 9);
  ctx.stroke();
  // Handle loop.
  ctx.strokeStyle = '#7d562f';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy - 9, 4.8, Math.PI, 0);
  ctx.stroke();
  // Brass body with glowing glass.
  fillRoundRect(ctx, cx - 6.6, cy - 6, 13.2, 16.5, 4, '#f5b64f');
  fillRoundRect(ctx, cx - 4.4, cy - 4.2, 8.8, 12.5, 3, '#fff0a8');
  fillRoundRect(ctx, cx - 2.2, cy - 2, 4.4, 8.5, 2, '#ffffff');
  ctx.fillStyle = '#8b562b';
  fillRoundRect(ctx, cx - 7.5, cy - 8.8, 15, 4.2, 2, '#8b562b');
  fillRoundRect(ctx, cx - 7, cy + 9, 14, 4.2, 2, '#8b562b');
  ctx.beginPath();
  ctx.arc(cx, cy + 15, 2.6, 0, TAU);
  ctx.fillStyle = '#8b562b';
  ctx.fill();
  ctx.restore();
}

function drawKeeperHead(ctx, hy, facing, bob, time, look = HERO_LOOK, detail = 'hero') {
  const skin = look.skin ?? '#efb88c';
  const hair = look.hair ?? '#7e4b32';
  const hat = look.hat ?? (detail === 'hero' ? 'keeper' : 'none');
  const accent = look.accent ?? COLORS.gold;
  const headR = detail === 'hero' ? 11.4 : 10.6;
  const hx = facing === 'left' ? -1.6 : facing === 'right' ? 1.6 : 0;
  const y = hy + bob;
  ctx.save();
  // neck
  fillRoundRect(ctx, hx - 4.2, y + 8, 8.4, 8, 3, skin);
  // hair mass behind head
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(hx - 1.8, y - 2.8, headR + 1.7, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + 1, y + 4, headR + 0.6, headR * 0.86, 0, 0, TAU);
  ctx.fill();
  // face
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(hx + (facing === 'left' ? -1 : facing === 'right' ? 1 : 0), y + 1.2, headR, 0, TAU);
  ctx.fill();
  if (facing !== 'up') {
    ctx.fillStyle = 'rgba(255, 208, 172, 0.44)';
    if (facing === 'down') {
      ctx.beginPath();
      ctx.arc(hx - 5.5, y + 4.2, 2.3, 0, TAU);
      ctx.arc(hx + 5.5, y + 4.2, 2.3, 0, TAU);
      ctx.fill();
    }
    // eyes
    ctx.fillStyle = '#302722';
    if (facing === 'down') {
      ctx.beginPath();
      ctx.arc(hx - 3.8, y + 0.7, 1.45, 0, TAU);
      ctx.arc(hx + 3.8, y + 0.7, 1.45, 0, TAU);
      ctx.fill();
    } else {
      const dir = facing === 'right' ? 1 : -1;
      ctx.beginPath();
      ctx.arc(hx + dir * 4.2, y + 0.8, 1.42, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx + dir * 0.6, y + 0.8, 1.2, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(104, 48, 34, 0.82)';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (facing === 'down') {
      ctx.arc(hx, y + 4.2, 2.9, 0.25, Math.PI - 0.25);
    } else {
      const dir = facing === 'right' ? 1 : -1;
      ctx.moveTo(hx + dir * 1.5, y + 4.9);
      ctx.quadraticCurveTo(hx + dir * 4, y + 5.8, hx + dir * 5.6, y + 4.4);
    }
    ctx.stroke();
  }
  // fringe over forehead
  ctx.fillStyle = hair;
  ctx.beginPath();
  if (facing === 'down') {
    ctx.moveTo(hx - headR, y - 2.5);
    ctx.quadraticCurveTo(hx - 7, y - 8.5, hx - 1, y - 9.5);
    ctx.quadraticCurveTo(hx + 6, y - 9, hx + headR, y - 3.2);
    ctx.quadraticCurveTo(hx + 4, y - 5.2, hx + 1.5, y - 2.4);
    ctx.quadraticCurveTo(hx - 3, y - 5.5, hx - headR, y - 2.5);
    ctx.fill();
  } else if (facing === 'right') {
    ctx.beginPath();
    ctx.moveTo(hx - 10, y - 4);
    ctx.quadraticCurveTo(hx - 3, y - 13, hx + 8, y - 6);
    ctx.quadraticCurveTo(hx + 3, y - 6, hx + 1, y - 2);
    ctx.quadraticCurveTo(hx - 4, y - 5, hx - 10, y - 4);
    ctx.fill();
  } else if (facing === 'left') {
    ctx.beginPath();
    ctx.moveTo(hx + 10, y - 4);
    ctx.quadraticCurveTo(hx + 3, y - 13, hx - 8, y - 6);
    ctx.quadraticCurveTo(hx - 3, y - 6, hx - 1, y - 2);
    ctx.quadraticCurveTo(hx + 4, y - 5, hx + 10, y - 4);
    ctx.fill();
  }

  // Hats and hairpieces.
  if (hat === 'keeper') {
    ctx.fillStyle = '#37695c';
    ctx.beginPath();
    ctx.ellipse(hx, y - 8.4, 12.6, 6.3, -0.12, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#4f8a76';
    ctx.beginPath();
    ctx.ellipse(hx - 2, y - 11, 8.3, 4.5, -0.18, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#f4ca69';
    ctx.beginPath();
    ctx.arc(hx + 7.2, y - 8.4, 2.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#d6a94d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx + 7.2, y - 8.4);
    ctx.lineTo(hx + 10.8, y - 15.2);
    ctx.stroke();
    ctx.fillStyle = '#ef8d67';
    ctx.beginPath();
    ctx.ellipse(hx + 11.6, y - 15, 2.8, 1.5, -0.5, 0, TAU);
    ctx.fill();
  } else if (hat === 'wide') {
    ctx.fillStyle = look.hatColor ?? '#8d6a42';
    ctx.beginPath();
    ctx.ellipse(hx, y - 7, 17.5, 5.2, 0, 0, TAU);
    ctx.fill();
    fillRoundRect(ctx, hx - 8.5, y - 16, 17, 10, 5, look.hatColor ?? '#8d6a42');
    ctx.fillStyle = accent;
    ctx.fillRect(hx - 8, y - 9, 16, 2.4);
  } else if (hat === 'straw') {
    ctx.fillStyle = '#e6c56e';
    ctx.beginPath();
    ctx.ellipse(hx, y - 7.2, 16.5, 5.4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2d789';
    ctx.beginPath();
    ctx.ellipse(hx, y - 12, 9.2, 8, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#b65f45';
    ctx.fillRect(hx - 9, y - 10.4, 18, 2.5);
  } else if (hat === 'cap') {
    ctx.fillStyle = look.hatColor ?? '#405063';
    ctx.beginPath();
    ctx.arc(hx, y - 6.4, 11, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = look.hatColor ?? '#405063';
    ctx.beginPath();
    ctx.ellipse(hx + (facing === 'left' ? -7 : 7), y - 6.2, 8, 2.7, facing === 'left' ? 0.16 : -0.16, 0, TAU);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(hx, y - 15.6, 1.8, 0, TAU);
    ctx.fill();
  } else if (hat === 'beanie') {
    ctx.fillStyle = look.hatColor ?? accent;
    ctx.beginPath();
    ctx.arc(hx, y - 6, 11.5, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 248, 225, 0.64)';
    ctx.fillRect(hx - 11, y - 7.8, 22, 3.2);
    ctx.fillStyle = '#f7e8c5';
    ctx.beginPath();
    ctx.arc(hx, y - 18.5, 3.6, 0, TAU);
    ctx.fill();
  } else if (hat === 'kerchief') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(hx - 12.5, y - 3);
    ctx.quadraticCurveTo(hx - 8, y - 15.5, hx + 1, y - 13);
    ctx.quadraticCurveTo(hx + 10, y - 12.5, hx + 12.5, y - 3);
    ctx.lineTo(hx + 7, y + 5);
    ctx.lineTo(hx, y - 2);
    ctx.lineTo(hx - 7, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.24);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx - 8, y - 7);
    ctx.lineTo(hx + 8, y - 7);
    ctx.stroke();
  } else if (hat === 'hood') {
    ctx.fillStyle = look.outfit ?? '#355d4e';
    ctx.beginPath();
    ctx.arc(hx, y - 1, 14.5, Math.PI * 0.86, Math.PI * 2.14);
    ctx.quadraticCurveTo(hx + 12, y + 15, hx, y + 10);
    ctx.quadraticCurveTo(hx - 12, y + 15, hx - 14.8, y + 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.arc(hx - 4, y - 6, 6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawKeeper(ctx, player, info) {
  const time = info.time ?? 0;
  const shadow = info.shadow ?? { dx: 26, dy: 13, alpha: 0.24 };
  const facing = player.facing ?? facingFromAngle(player.facingAngle ?? 0.3);
  const move = clamp(player.moveAmount ?? 0, 0, 1);
  const phase = player.walkPhase ?? 0;
  const sprint = player.sprinting ? 1 : 0;
  const scale = player.spriteScale ?? SPRITE_SCALE.player;
  const stride = Math.sin(phase) * (6.6 + sprint * 2.8) * move;
  const bob = Math.abs(Math.cos(phase)) * (2 + sprint) * move + Math.sin(time * 2.1) * 0.55 * (1 - move);
  const sideView = facing === 'left' || facing === 'right';
  const look = HERO_LOOK;
  const side = facing === 'left' ? -1 : 1;
  const cloakTail = sideView ? -Math.sign(Math.cos(player.facingAngle ?? 0)) * (3 + sprint * 4) * move : 0;
  const armSwing = Math.sin(phase + Math.PI) * (4.5 + sprint * 2) * move;
  const lanternSwing = Math.sin(phase * 2 + 0.8) * (0.22 + sprint * 0.12) * move + Math.sin(time * 1.7) * 0.045;
  const lanternSide = facing === 'left' ? -1 : 1;

  // Soft contact shadow and a warm pool under the lantern.
  drawSoftShadow(ctx, player.x, player.y + 2, 27 + sprint * 3, 11.2, shadow, 1.05);
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.scale(scale, scale);

  // Back-of-cloak silhouette.
  ctx.fillStyle = '#25554f';
  ctx.beginPath();
  ctx.moveTo(-13.5, -45 - bob);
  ctx.quadraticCurveTo(-21, -33, -20 + cloakTail, -5);
  ctx.quadraticCurveTo(-8 + cloakTail, 1, cloakTail, -1);
  ctx.quadraticCurveTo(10 + cloakTail, 1, 20 + cloakTail, -5);
  ctx.quadraticCurveTo(21, -33, 13.5, -45 - bob);
  ctx.closePath();
  ctx.fill();
  // Lit side of the cloak.
  ctx.fillStyle = '#3c7e70';
  ctx.beginPath();
  ctx.moveTo(-12, -43 - bob);
  ctx.quadraticCurveTo(-17, -30, -14 + cloakTail, -8);
  ctx.quadraticCurveTo(-4 + cloakTail, -2, -1 + cloakTail, -5);
  ctx.quadraticCurveTo(-7, -28, -7, -42 - bob);
  ctx.closePath();
  ctx.fill();

  // Legs and boots.
  ctx.save();
  ctx.translate(0, -bob);
  if (sideView) {
    drawLeg(ctx, stride * 0.72, -19, 7.2, 18, '#563d32', '#3b2b28', -stride * 0.036);
    drawLeg(ctx, -stride * 0.72, -19, 7.2, 18, '#684b3a', '#3b2b28', stride * 0.036);
  } else {
    drawLeg(ctx, -5.2, -19 + stride * 0.26, 7.2, 18, '#60463a', '#3b2b28', stride * 0.022);
    drawLeg(ctx, 5.2, -19 - stride * 0.26, 7.2, 18, '#563d32', '#3b2b28', -stride * 0.022);
  }
  ctx.restore();

  // Front coat, tunic and belt.
  ctx.save();
  ctx.translate(0, -bob);
  ctx.fillStyle = '#e6cf9d';
  ctx.beginPath();
  ctx.moveTo(-8.5, -43);
  ctx.lineTo(8.5, -43);
  ctx.lineTo(10, -17);
  ctx.lineTo(-10, -17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#397469';
  ctx.beginPath();
  ctx.moveTo(-13, -42);
  ctx.quadraticCurveTo(-16, -28, -15 + cloakTail, -9);
  ctx.lineTo(-7 + cloakTail, -7);
  ctx.quadraticCurveTo(-7, -26, -7.5, -42);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(13, -42);
  ctx.quadraticCurveTo(16, -28, 15 + cloakTail, -9);
  ctx.lineTo(7 + cloakTail, -7);
  ctx.quadraticCurveTo(7, -26, 7.5, -42);
  ctx.closePath();
  ctx.fill();
  // Flame-gold clasp and hem trim.
  ctx.fillStyle = '#f3c765';
  ctx.beginPath();
  ctx.arc(0, -41, 2.6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#e5b85e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-19.5 + cloakTail, -6.2);
  ctx.quadraticCurveTo(cloakTail, 0, 19.5 + cloakTail, -6.2);
  ctx.stroke();
  // Belt and satchel.
  fillRoundRect(ctx, -11, -27, 22, 4.5, 2, '#60432e');
  ctx.fillStyle = '#f0c760';
  ctx.fillRect(-1.8, -27, 3.6, 4.5);
  const bagX = facing === 'left' ? 10 : facing === 'right' ? -11 : facing === 'up' ? 0 : 10;
  if (facing === 'up') {
    fillRoundRect(ctx, -9.5, -39, 19, 15, 5, '#8f623a');
    fillRoundRect(ctx, -12, -45, 24, 7.5, 3.5, '#d8c59b');
    ctx.strokeStyle = '#6c4b31';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-9, -42);
    ctx.lineTo(9, -42);
    ctx.stroke();
  } else {
    fillRoundRect(ctx, bagX - 5.5, -24, 11, 12.5, 4, '#8f623a');
    fillRoundRect(ctx, bagX - 4.6, -26, 9.2, 5, 2.5, '#c99558');
    ctx.fillStyle = '#f1c965';
    ctx.beginPath();
    ctx.arc(bagX, -20.5, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Scarf: bright coral ribbon and trailing tail.
  ctx.save();
  ctx.translate(0, -bob);
  const tailDirX = sideView ? -side * (9 + move * 7 + sprint * 5) : (facing === 'up' ? -6 : 6);
  const tailDirY = sideView ? 7 : 12;
  ctx.strokeStyle = '#d96448';
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, -42);
  ctx.quadraticCurveTo(0, -38.2, 9, -42);
  ctx.stroke();
  ctx.strokeStyle = '#f08561';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(sideView ? side * 5 : (facing === 'up' ? 4 : -5), -41);
  ctx.quadraticCurveTo(tailDirX * 0.55, -38 + tailDirY * 0.2, tailDirX, -36 + tailDirY);
  ctx.stroke();
  ctx.strokeStyle = '#f8b477';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sideView ? side * 5 : -5, -41.4);
  ctx.quadraticCurveTo(tailDirX * 0.55, -38.5 + tailDirY * 0.2, tailDirX + 1, -35.5 + tailDirY);
  ctx.stroke();
  ctx.restore();

  // Rear arm.
  ctx.save();
  ctx.translate(0, -bob);
  const rearX = sideView ? -side * 8 : -12;
  ctx.strokeStyle = '#2e675e';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rearX, -39);
  ctx.quadraticCurveTo(rearX - 3 + armSwing * 0.35, -30, rearX - 1 + armSwing * 0.7, -22);
  ctx.stroke();
  ctx.fillStyle = '#efb88c';
  ctx.beginPath();
  ctx.arc(rearX + armSwing * 0.7, -20.5, 3.4, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Lantern arm, hand and hanging lantern.
  const handX = lanternSide * 20 + lanternSwing * 8;
  const handY = -26 - bob + Math.abs(lanternSwing) * 3;
  ctx.save();
  ctx.translate(0, -bob);
  ctx.strokeStyle = '#3a776b';
  ctx.lineWidth = 7.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(lanternSide * 11, -39);
  ctx.quadraticCurveTo(lanternSide * 18, -34, lanternSide * 20, -27);
  ctx.stroke();
  ctx.fillStyle = '#efb88c';
  ctx.beginPath();
  ctx.arc(handX, -25.5, 3.6, 0, TAU);
  ctx.fill();
  drawHandLantern(ctx, handX, -25.5, lanternSwing, time, info.lighting?.lamps ?? 0);
  ctx.restore();

  // Head, hair and keeper cap.
  drawKeeperHead(ctx, -52, facing, -bob, time, look, 'hero');

  // Sprint speed ribbons.
  if (sprint && move > 0.25) {
    ctx.save();
    ctx.translate(0, -bob);
    ctx.strokeStyle = `rgba(255, 225, 160, ${0.22 + move * 0.26})`;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    const sx = sideView ? -side : 0;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(sx * (13 + i * 3), -38 + i * 12);
      ctx.lineTo(sx * (30 + i * 5), -35 + i * 12);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawPlayer(ctx, player, info) {
  if (player.hidden) return;
  drawKeeper(ctx, player, info);
}

export function drawNpc(ctx, npc, info) {
  const time = info.time ?? 0;
  const shadow = info.shadow ?? { dx: 20, dy: 11, alpha: 0.22 };
  const pal = npc.palette;
  const facing = npc.facing ?? 'down';
  const move = clamp(npc.moveAmount ?? 0, 0, 1);
  const phase = npc.walkPhase ?? 0;
  const stride = Math.sin(phase) * 5.6 * move;
  const bob = Math.abs(Math.cos(phase)) * 1.8 * move + Math.sin(time * 1.9 + (npc.phaseSeed ?? 0)) * 0.45 * (1 - move);
  const sideView = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;
  const widthScale = npc.build === 'stout' ? 1.16 : npc.build === 'slim' ? 0.9 : 1.0;
  const scale = npc.spriteScale ?? SPRITE_SCALE.npc;

  drawSoftShadow(ctx, npc.x, npc.y + 1, 20.5 * widthScale, 9.1, shadow, 0.92);
  ctx.save();
  ctx.translate(npc.x, npc.y);
  ctx.scale(scale * widthScale, scale);

  // Back cloak or coat silhouette.
  ctx.fillStyle = pal.outfit;
  ctx.beginPath();
  ctx.moveTo(-11, -43 - bob);
  ctx.quadraticCurveTo(-17, -28, -16, -5);
  ctx.quadraticCurveTo(0, 0, 16, -5);
  ctx.quadraticCurveTo(17, -28, 11, -43 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 244, 214, 0.14)';
  ctx.beginPath();
  ctx.moveTo(-10, -41 - bob);
  ctx.quadraticCurveTo(-14, -27, -12, -8);
  ctx.quadraticCurveTo(-2, -4, -1, -9);
  ctx.quadraticCurveTo(-6, -27, -6, -41 - bob);
  ctx.closePath();
  ctx.fill();

  // Legs.
  ctx.save();
  ctx.translate(0, -bob);
  if (sideView) {
    drawLeg(ctx, stride * 0.65, -17, 6.6, 16, '#4c4037', '#302a29', -stride * 0.035);
    drawLeg(ctx, -stride * 0.65, -17, 6.6, 16, '#5a4a3d', '#302a29', stride * 0.035);
  } else {
    drawLeg(ctx, -4.6, -17 + stride * 0.25, 6.6, 16, '#54463c', '#302a29', stride * 0.022);
    drawLeg(ctx, 4.6, -17 - stride * 0.25, 6.6, 16, '#4c4037', '#302a29', -stride * 0.022);
  }

  // Apron / satchel and accent trim.
  if (npc.accessory === 'apron') {
    fillRoundRect(ctx, -7.5, -35, 15, 24, 3.5, pal.accent);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(-5.8, -32, 3, 17);
    ctx.strokeStyle = col(pal.accent, -0.22);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -27);
    ctx.lineTo(7, -27);
    ctx.stroke();
  } else if (npc.accessory === 'satchel') {
    const bagX = sideView ? -side * 8 : facing === 'up' ? 0 : 9;
    fillRoundRect(ctx, bagX - 5, -23, 10, 11.5, 3.6, '#87603c');
    fillRoundRect(ctx, bagX - 4, -25, 8.4, 4.6, 2.2, '#c7975b');
    ctx.strokeStyle = '#6b4b30';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bagX - (bagX > 0 ? 9 : -9), -39);
    ctx.lineTo(bagX, -24);
    ctx.stroke();
  }
  if (npc.accessory === 'scarf') {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.5, -41.5);
    ctx.quadraticCurveTo(0, -37.8, 8.5, -41.5);
    ctx.stroke();
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(sideView ? side * 4 : 5, -40.4);
    ctx.quadraticCurveTo((sideView ? -side : -1) * 9, -36, (sideView ? -side : -1) * (12 + move * 4), -28 + move * 2);
    ctx.stroke();
  }
  // Coat front stripe and buttons.
  ctx.strokeStyle = col(pal.outfit, 0.22);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(facing === 'up' ? 7 : -7, -39);
  ctx.quadraticCurveTo(facing === 'up' ? 9 : -9, -26, facing === 'up' ? 8 : -8, -8);
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    ctx.arc(facing === 'up' ? 6 : -5, -32 + b * 8, 1.3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Rear arm.
  ctx.save();
  ctx.translate(0, -bob);
  const armSwing = Math.sin(phase + Math.PI) * 3.8 * move;
  const rearX = sideView ? -side * 7 : -10.5;
  ctx.strokeStyle = col(pal.outfit, -0.12);
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rearX, -38);
  ctx.quadraticCurveTo(rearX - 2 + armSwing * 0.3, -29, rearX - 1 + armSwing * 0.7, -21);
  ctx.stroke();
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.arc(rearX + armSwing * 0.7, -19.5, 3.1, 0, TAU);
  ctx.fill();
  // Front arm.
  const frontX = sideView ? side * 7 : 10.5;
  ctx.strokeStyle = pal.outfit;
  ctx.lineWidth = 6.3;
  ctx.beginPath();
  ctx.moveTo(frontX, -38);
  ctx.quadraticCurveTo(frontX + 2 + armSwing * 0.3, -29, frontX + 1 + armSwing * 0.7, -21);
  ctx.stroke();
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.arc(frontX + 1 + armSwing * 0.7, -19.5, 3.1, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Head and hat.
  const look = { ...pal, hat: npc.hat, accent: pal.accent };
  drawKeeperHead(ctx, -49, facing, -bob, time, look, 'npc');
  ctx.restore();
}

function col(hex, amount) {
  if (!hex || !hex.startsWith('#')) return hex || '#333333';
  let body = hex.slice(1);
  if (body.length === 3) body = body.split('').map((c) => c + c).join('');
  const v = parseInt(body, 16);
  const r = clamp(((v >> 16) & 255) + amount * 255, 0, 255) | 0;
  const g = clamp(((v >> 8) & 255) + amount * 255, 0, 255) | 0;
  const b = clamp((v & 255) + amount * 255, 0, 255) | 0;
  return `rgb(${r}, ${g}, ${b})`;
}

export function drawPortrait(ctx, look, x, y, size, time = 0, options = {}) {
  const r = size / 2;
  const skin = look.skin ?? '#e8b38a';
  const hair = look.hair ?? '#6f4634';
  const outfit = look.outfit ?? '#3b7568';
  const accent = look.accent ?? '#f0c15e';
  const hat = look.hat ?? 'none';
  const female = look.build === 'slim' || look.hat === 'kerchief';
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  // Warm painted backdrop.
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.55, r * 0.08, x, y, r * 1.2);
  grad.addColorStop(0, options.bgLight ?? '#527d71');
  grad.addColorStop(0.58, options.bg ?? '#294e4c');
  grad.addColorStop(1, '#152f33');
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, size, size);
  // Soft background halo.
  ctx.fillStyle = 'rgba(255, 219, 148, 0.10)';
  ctx.beginPath();
  ctx.arc(x, y - r * 0.08, r * 0.74, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 227, 167, 0.18)';
  ctx.lineWidth = Math.max(1, size * 0.015);
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + 0.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
    ctx.lineTo(x + Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98);
    ctx.stroke();
  }
  // Shoulders.
  ctx.fillStyle = outfit;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.98, r * 0.86, r * 0.64, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.28, y + r * 0.86, r * 0.38, r * 0.44, -0.2, 0, TAU);
  ctx.fill();
  if (look.accessory === 'apron' || look.accessory === 'scarf') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.42, y + r * 0.57);
    ctx.quadraticCurveTo(x, y + r * 0.78, x + r * 0.42, y + r * 0.57);
    ctx.lineTo(x + r * 0.2, y + r * 0.78);
    ctx.lineTo(x, y + r * 0.65);
    ctx.lineTo(x - r * 0.2, y + r * 0.78);
    ctx.closePath();
    ctx.fill();
  }
  // Neck.
  fillRoundRect(ctx, x - r * 0.14, y + r * 0.26, r * 0.28, r * 0.4, r * 0.1, col(skin, -0.07));
  // Hair behind.
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.08, r * 0.52, r * 0.58, 0, 0, TAU);
  ctx.fill();
  if (female) {
    ctx.beginPath();
    ctx.ellipse(x - r * 0.38, y + r * 0.25, r * 0.2, r * 0.42, 0.12, 0, TAU);
    ctx.ellipse(x + r * 0.38, y + r * 0.25, r * 0.2, r * 0.42, -0.12, 0, TAU);
    ctx.fill();
  }
  // Face.
  const fy = y - r * 0.06;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(x, fy, r * 0.42, r * 0.5, 0, 0, TAU);
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.arc(x - r * 0.41, fy + r * 0.02, r * 0.085, 0, TAU);
  ctx.arc(x + r * 0.41, fy + r * 0.02, r * 0.085, 0, TAU);
  ctx.fill();
  // Cheeks.
  ctx.fillStyle = 'rgba(222, 104, 86, 0.22)';
  ctx.beginPath();
  ctx.arc(x - r * 0.24, fy + r * 0.14, r * 0.105, 0, TAU);
  ctx.arc(x + r * 0.24, fy + r * 0.14, r * 0.105, 0, TAU);
  ctx.fill();
  // Eyes and brows.
  const blink = Math.sin(time * 0.9 + (look.seed ?? 1)) > 0.985;
  ctx.fillStyle = '#2d2622';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    if (blink) {
      ctx.strokeStyle = '#2d2622';
      ctx.lineWidth = Math.max(1.2, r * 0.035);
      ctx.moveTo(x + dir * r * 0.18 - r * 0.06, fy - r * 0.02);
      ctx.lineTo(x + dir * r * 0.18 + r * 0.06, fy - r * 0.02);
      ctx.stroke();
    } else {
      ctx.arc(x + dir * r * 0.18, fy - r * 0.02, r * 0.052, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      ctx.beginPath();
      ctx.arc(x + dir * r * 0.18 - r * 0.016, fy - r * 0.038, r * 0.016, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2d2622';
    }
    ctx.strokeStyle = hair;
    ctx.lineWidth = Math.max(1.4, r * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + dir * r * 0.1, fy - r * 0.14);
    ctx.quadraticCurveTo(x + dir * r * 0.19, fy - r * 0.18, x + dir * r * 0.28, fy - r * 0.13);
    ctx.stroke();
  }
  // Nose and smile.
  ctx.strokeStyle = 'rgba(112, 67, 45, 0.62)';
  ctx.lineWidth = Math.max(1.2, r * 0.03);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.01, fy + r * 0.02);
  ctx.quadraticCurveTo(x - r * 0.06, fy + r * 0.12, x + r * 0.02, fy + r * 0.14);
  ctx.stroke();
  ctx.strokeStyle = '#7ea78f';
  ctx.strokeStyle = '#7e4634';
  ctx.lineWidth = Math.max(1.6, r * 0.045);
  ctx.beginPath();
  ctx.arc(x, fy + r * 0.15, r * 0.15, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // Hair fringe.
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.43, fy - r * 0.16);
  ctx.quadraticCurveTo(x - r * 0.34, fy - r * 0.56, x, fy - r * 0.54);
  ctx.quadraticCurveTo(x + r * 0.34, fy - r * 0.56, x + r * 0.43, fy - r * 0.16);
  ctx.quadraticCurveTo(x + r * 0.22, fy - r * 0.32, x + r * 0.08, fy - r * 0.18);
  ctx.quadraticCurveTo(x - r * 0.12, fy - r * 0.36, x - r * 0.26, fy - r * 0.2);
  ctx.quadraticCurveTo(x - r * 0.36, fy - r * 0.25, x - r * 0.43, fy - r * 0.16);
  ctx.fill();

  // Hat shapes, matching the world sprite's silhouette.
  if (hat === 'wide') {
    ctx.fillStyle = look.hatColor ?? '#8c6b42';
    ctx.beginPath();
    ctx.ellipse(x, fy - r * 0.38, r * 0.78, r * 0.19, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, fy - r * 0.56, r * 0.42, r * 0.3, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(x - r * 0.4, fy - r * 0.43, r * 0.8, r * 0.09);
  } else if (hat === 'straw') {
    ctx.fillStyle = '#e5c46e';
    ctx.beginPath();
    ctx.ellipse(x, fy - r * 0.38, r * 0.82, r * 0.22, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f1d88c';
    ctx.beginPath();
    ctx.ellipse(x, fy - r * 0.54, r * 0.42, r * 0.32, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#b96249';
    ctx.fillRect(x - r * 0.4, fy - r * 0.45, r * 0.8, r * 0.1);
  } else if (hat === 'cap') {
    ctx.fillStyle = look.hatColor ?? '#455568';
    ctx.beginPath();
    ctx.arc(x, fy - r * 0.28, r * 0.47, Math.PI, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + r * 0.28, fy - r * 0.3, r * 0.46, r * 0.13, -0.12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x, fy - r * 0.72, r * 0.075, 0, TAU);
    ctx.fill();
  } else if (hat === 'beanie') {
    ctx.fillStyle = look.hatColor ?? accent;
    ctx.beginPath();
    ctx.arc(x, fy - r * 0.28, r * 0.5, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 247, 221, 0.72)';
    ctx.fillRect(x - r * 0.48, fy - r * 0.36, r * 0.96, r * 0.14);
    ctx.fillStyle = '#f7e8c5';
    ctx.beginPath();
    ctx.arc(x, fy - r * 0.84, r * 0.14, 0, TAU);
    ctx.fill();
  } else if (hat === 'kerchief') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, fy - r * 0.18);
    ctx.quadraticCurveTo(x - r * 0.34, fy - r * 0.72, x + r * 0.08, fy - r * 0.58);
    ctx.quadraticCurveTo(x + r * 0.48, fy - r * 0.56, x + r * 0.55, fy - r * 0.18);
    ctx.quadraticCurveTo(x + r * 0.26, fy - r * 0.34, x, fy - r * 0.22);
    ctx.quadraticCurveTo(x - r * 0.24, fy - r * 0.34, x - r * 0.55, fy - r * 0.18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = r * 0.035;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.36, fy - r * 0.38);
    ctx.quadraticCurveTo(x, fy - r * 0.48, x + r * 0.38, fy - r * 0.38);
    ctx.stroke();
  } else if (hat === 'hood') {
    ctx.fillStyle = outfit;
    ctx.beginPath();
    ctx.arc(x, fy - r * 0.04, r * 0.61, Math.PI * 0.82, Math.PI * 2.18);
    ctx.quadraticCurveTo(x + r * 0.5, y + r * 0.72, x, y + r * 0.55);
    ctx.quadraticCurveTo(x - r * 0.5, y + r * 0.72, x - r * 0.61, y + r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.2, fy - r * 0.3, r * 0.26, r * 0.34, -0.2, 0, TAU);
    ctx.fill();
  } else if (hat === 'keeper') {
    ctx.fillStyle = '#37695c';
    ctx.beginPath();
    ctx.ellipse(x, fy - r * 0.38, r * 0.56, r * 0.26, -0.12, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#4f8a76';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.08, fy - r * 0.5, r * 0.36, r * 0.2, -0.18, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#f5cb6b';
    ctx.beginPath();
    ctx.arc(x + r * 0.31, fy - r * 0.39, r * 0.09, 0, TAU);
    ctx.fill();
  }
  // Vignette inside portrait + rim.
  const vg = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
  vg.addColorStop(0, 'rgba(6, 18, 20, 0)');
  vg.addColorStop(1, 'rgba(6, 18, 20, 0.4)');
  ctx.fillStyle = vg;
  ctx.fillRect(x - r, y - r, size, size);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = options.border ?? 'rgba(255, 222, 157, 0.74)';
  ctx.lineWidth = Math.max(1.8, size * 0.026);
  ctx.beginPath();
  ctx.arc(x, y, r - 1, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(11, 30, 30, 0.48)';
  ctx.lineWidth = Math.max(1, size * 0.018);
  ctx.beginPath();
  ctx.arc(x, y, r + 1.5, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

export function drawCart(ctx, cart, info) {
  const time = info.time ?? 0;
  const shadow = info.shadow ?? { dx: 34, dy: 15, alpha: 0.25 };
  const speed = cart.speed ?? 0;
  const driving = Boolean(cart.driving ?? cart.occupied);
  const speedRatio = clamp(Math.abs(speed) / 465, 0, 1);
  const heading = cart.heading ?? 0;
  const sailColor = cart.sail ?? cart.sailColor ?? '#f2d287';
  const trim = cart.trim ?? cart.trimColor ?? '#c85e42';
  const scale = cart.scale ?? 1.0;
  const sailOpen = cart.sailOpen ?? (driving ? 0.85 + speedRatio * 0.15 : 0.34);
  const bob = Math.sin(time * 7 + (cart.bouncePhase ?? 0)) * (0.6 + speedRatio * 1.1) * (driving ? 1 : 0.2);
  const wheelSpin = cart.wheelAngle ?? time * (2 + speedRatio * 12);
  const flapping = Math.sin(time * 9.5 + (cart.sailPhase ?? 0)) * (2.2 + speedRatio * 1.8);
  const mastLean = -Math.sin(time * 2.3 + (cart.sailPhase ?? 0)) * 1.8;

  // Long cart shadow, plus a smaller wheel shadow.
  drawSoftShadow(ctx, cart.x, cart.y + 4, 52 * scale + speedRatio * 8, 23 * scale, shadow, 1.15, heading);
  ctx.save();
  ctx.translate(cart.x, cart.y + bob);
  ctx.rotate(heading);
  ctx.scale(scale, scale);

  // Far-side wheels.
  for (const wx of [-24, 24]) {
    drawWheel(ctx, wx, -23, 14, false, wheelSpin);
  }

  // Hull: a shallow wooden sail-cart with brass fittings.
  ctx.fillStyle = 'rgba(10, 25, 25, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 48, 21, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#6e482f';
  ctx.beginPath();
  ctx.moveTo(-45, -16);
  ctx.quadraticCurveTo(-51, 0, -43, 17);
  ctx.quadraticCurveTo(0, 24, 44, 16);
  ctx.quadraticCurveTo(52, 2, 43, -15);
  ctx.quadraticCurveTo(0, -22, -45, -16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a26e41';
  ctx.beginPath();
  ctx.moveTo(-41, -12);
  ctx.quadraticCurveTo(-45, 0, -38, 12);
  ctx.quadraticCurveTo(0, 18, 38, 12);
  ctx.quadraticCurveTo(45, 2, 38, -11);
  ctx.quadraticCurveTo(0, -17, -41, -12);
  ctx.closePath();
  ctx.fill();
  // Plank seams.
  ctx.strokeStyle = 'rgba(78, 48, 29, 0.64)';
  ctx.lineWidth = 1.7;
  for (const py of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.moveTo(-38, py);
    ctx.quadraticCurveTo(0, py + 3, 39, py);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(245, 207, 137, 0.42)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-39, -11);
  ctx.quadraticCurveTo(0, -16, 39, -10);
  ctx.stroke();
  // Cargo roll, crate, rope and brass bow ring.
  fillRoundRect(ctx, -35, -13, 20, 17, 4, '#87603c');
  ctx.strokeStyle = '#5d402c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-31, -12);
  ctx.lineTo(-28, 3);
  ctx.moveTo(-21, -12);
  ctx.lineTo(-18, 3);
  ctx.stroke();
  ctx.fillStyle = '#e6d3a7';
  ctx.beginPath();
  ctx.ellipse(-25, 5, 11, 4.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f0c25e';
  ctx.beginPath();
  ctx.arc(41, -4, 3.1, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#7c532e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(43, -4, 5.2, Math.PI * 0.4, Math.PI * 1.6);
  ctx.stroke();
  // Tiller at rear.
  ctx.strokeStyle = '#69462d';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-43, -6);
  ctx.quadraticCurveTo(-56, -13, -58, -2);
  ctx.stroke();

  // Near-side wheels with rotating brass spokes.
  for (const wx of [-24, 24]) {
    drawWheel(ctx, wx, 21, 15.5, true, wheelSpin);
  }
  ctx.restore();

  // Upright mast, billowing sail, pennant and seated keeper.
  const localSideX = -10;
  const localForward = 8;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const mx = cart.x + (localForward * cos - localSideX * sin) * scale;
  const my = cart.y + bob + (localForward * sin + localSideX * cos) * scale - 5 * scale;
  // Stable upright mast height, slightly leaning with speed and wind.
  const mastH = (108 + sailOpen * 16) * scale;
  const topX = mx + mastLean * scale * 0.7;
  const topY = my - mastH;
  const trailingSide = cos >= 0 ? -1 : 1;
  const sailBulge = trailingSide * (26 + sailOpen * 30 + speedRatio * 10) * scale;
  const sailHalfH = (58 + sailOpen * 24) * scale;

  // Soft sail shadow shape on the ground / air volume.
  ctx.save();
  ctx.fillStyle = 'rgba(12, 27, 30, 0.12)';
  ctx.beginPath();
  ctx.moveTo(mx, my - 8);
  ctx.quadraticCurveTo(mx + sailBulge * 0.8 + (shadow.dx ?? 24) * 0.4, my - mastH * 0.55, topX + sailBulge * 0.5, topY + 12);
  ctx.lineTo(mx, topY + 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Mast.
  ctx.strokeStyle = '#5b3d2a';
  ctx.lineWidth = 5.5 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mx, my + 4);
  ctx.quadraticCurveTo(mx + mastLean * scale * 0.35, my - mastH * 0.5, topX, topY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(231, 190, 121, 0.66)';
  ctx.lineWidth = 1.4 * scale;
  ctx.beginPath();
  ctx.moveTo(mx - 1, my + 2);
  ctx.quadraticCurveTo(mx + mastLean * scale * 0.35 - 1, my - mastH * 0.5, topX - 1, topY + 3);
  ctx.stroke();

  if (sailOpen > 0.12) {
    const topX1 = topX - 4;
    const topY1 = topY + 15 * scale;
    const clewY = my - 26 * scale;
    const bellyX = topX + sailBulge + flapping * scale;
    const bellyMidY = my - mastH * 0.47;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(topX1, topY1);
    ctx.quadraticCurveTo(topX + sailBulge * 0.42 - flapping * 0.5, topY + sailHalfH * 0.22, bellyX, bellyMidY);
    ctx.quadraticCurveTo(topX + sailBulge * 0.88 + flapping, my - 44 * scale, mx + sailBulge * 0.26, clewY);
    ctx.quadraticCurveTo(mx + sailBulge * 0.09, my - 54 * scale, mx + 2, topY1 + sailHalfH * 0.48);
    ctx.closePath();
    const grad = ctx.createLinearGradient(mx, topY, mx + sailBulge, my);
    grad.addColorStop(0, col(sailColor, 0.12));
    grad.addColorStop(0.58, sailColor);
    grad.addColorStop(1, col(sailColor, -0.16));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = col(trim, -0.12);
    ctx.lineWidth = 2.6 * scale;
    ctx.stroke();

    // Cloth panels and trim stripes clipped to the sail.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = rgba(trim, 0.92);
    ctx.beginPath();
    ctx.moveTo(topX1, topY1 + sailHalfH * 0.32);
    ctx.quadraticCurveTo(topX + sailBulge * 0.5, bellyMidY - 8 * scale, mx + sailBulge * 0.36, clewY - 10 * scale);
    ctx.lineTo(mx + sailBulge * 0.36, clewY - 1 * scale);
    ctx.quadraticCurveTo(topX + sailBulge * 0.5, bellyMidY + 3 * scale, topX1, topY1 + sailHalfH * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(68, 44, 29, 0.24)';
    ctx.lineWidth = 1.4 * scale;
    for (let i = 1; i < 4; i++) {
      const sy = topY1 + (sailHalfH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(mx - 4, sy);
      ctx.quadraticCurveTo(bellyX * 0.6 + mx * 0.4, sy + 4, bellyX + 6, sy + 14);
      ctx.stroke();
    }
    // Emblem: a little sun-lantern.
    const ex = topX + sailBulge * 0.46;
    const ey = my - mastH * 0.5;
    ctx.fillStyle = 'rgba(255, 236, 183, 0.88)';
    ctx.beginPath();
    ctx.arc(ex, ey, 11 * scale, 0, TAU);
    ctx.fill();
    drawFlame(ctx, ex, ey + 1.5 * scale, 7 * scale, time, 0.9, trim);
    ctx.restore();

    // Gaff spar and swinging boom.
    ctx.strokeStyle = '#5b3d2a';
    ctx.lineWidth = 3.2 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(topX, topY + 13 * scale);
    ctx.lineTo(bellyX * 0.88 + topX * 0.12, topY + 15 * scale + flapping * 0.5);
    ctx.moveTo(mx + 2, my - 25 * scale);
    ctx.lineTo(mx + sailBulge * 0.24, clewY + 1 * scale);
    ctx.stroke();
    // Sheet rope.
    ctx.strokeStyle = 'rgba(241, 222, 172, 0.74)';
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.moveTo(topX, topY + 3);
    ctx.quadraticCurveTo(mx + sailBulge * 0.52, my - 26, mx - 6, my - 10);
    ctx.stroke();
    ctx.restore();
  }

  // Pennant at the masthead.
  const flagWave = Math.sin(time * 8 + (cart.sailPhase ?? 0)) * 3.2;
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(topX, topY - 2);
  ctx.quadraticCurveTo(topX - trailingSide * 16 * scale, topY - 8 + flagWave, topX - trailingSide * 33 * scale, topY - 1 + flagWave * 1.4);
  ctx.quadraticCurveTo(topX - trailingSide * 15 * scale, topY + 7 + flagWave, topX, topY + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd16b';
  ctx.beginPath();
  ctx.arc(topX, topY - 1.5, 3.2 * scale, 0, TAU);
  ctx.fill();

  // Seated keeper (drawn after the mast but in front of the hull).
  if (driving) {
    const riderX = cart.x + (-6 * cos + 2 * sin) * scale;
    const riderY = cart.y + bob + (-6 * sin + 2 * cos) * scale - 10 * scale;
    const riderFacing = cos >= 0 ? 'right' : 'left';
    ctx.save();
    ctx.translate(riderX, riderY);
    ctx.scale(0.86 * scale, 0.86 * scale);
    // Coat torso.
    ctx.fillStyle = '#2f6b62';
    ctx.beginPath();
    ctx.moveTo(-10 + Math.cos(heading) * 2, -27);
    ctx.quadraticCurveTo(0, -34, 11, -27);
    ctx.lineTo(14, 2);
    ctx.quadraticCurveTo(0, 9, -15, 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e7cf9c';
    ctx.beginPath();
    ctx.moveTo(-3, -27);
    ctx.lineTo(6, -27);
    ctx.lineTo(7, 1);
    ctx.lineTo(-3, 2);
    ctx.closePath();
    ctx.fill();
    // Scarf streaming behind.
    ctx.strokeStyle = '#e27251';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -26);
    ctx.quadraticCurveTo(-16 - Math.sin(time * 5) * 2, -24, -23 - speedRatio * 5, -18 + Math.sin(time * 7) * 2.5);
    ctx.stroke();
    ctx.strokeStyle = '#f18a62';
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    ctx.moveTo(-7, -26);
    ctx.quadraticCurveTo(0, -23, 8, -26);
    ctx.stroke();
    // Arm to tiller.
    ctx.strokeStyle = '#3a776b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-5, -21);
    ctx.quadraticCurveTo(-14, -15, -20, -7);
    ctx.stroke();
    ctx.fillStyle = '#efb88c';
    ctx.beginPath();
    ctx.arc(-21, -6, 3, 0, TAU);
    ctx.fill();
    drawKeeperHead(ctx, -37, riderFacing, -Math.abs(bob) * 0.4, time, HERO_LOOK, 'hero');
    ctx.restore();
  } else {
    // Folded blanket on an empty cart seat.
    ctx.save();
    ctx.translate(mx, my - 7 * scale);
    fillRoundRect(ctx, -13 * scale, -4 * scale, 26 * scale, 9 * scale, 4 * scale, '#d8bd89');
    ctx.strokeStyle = 'rgba(120, 87, 52, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-8 * scale, -3 * scale);
    ctx.lineTo(-8 * scale, 4 * scale);
    ctx.moveTo(5 * scale, -3 * scale);
    ctx.lineTo(5 * scale, 4 * scale);
    ctx.stroke();
    ctx.restore();
  }
}

function drawWheel(ctx, x, y, radius, near, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = near ? '#342a26' : '#27211f';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#9a7046';
  ctx.lineWidth = radius * 0.22;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(242, 204, 140, 0.72)';
  ctx.lineWidth = radius * 0.07;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.82, Math.PI * 0.8, Math.PI * 1.55);
  ctx.stroke();
  ctx.rotate(angle);
  ctx.strokeStyle = near ? '#d0a468' : '#79603e';
  ctx.lineWidth = Math.max(1.2, radius * 0.12);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.18, Math.sin(a) * radius * 0.18);
    ctx.lineTo(Math.cos(a) * radius * 0.78, Math.sin(a) * radius * 0.78);
    ctx.stroke();
  }
  ctx.fillStyle = '#eac46f';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#6e492d';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawBoat(ctx, boat, info) {
  const time = info.time ?? 0;
  const phase = boat.phase ?? 0;
  const scale = boat.scale ?? 1;
  const heading = boat.heading ?? 0;
  const bob = Math.sin(time * 1.15 + phase) * 2.1;
  const rock = Math.sin(time * 0.95 + phase * 1.7) * 0.035;
  const sailColor = boat.sail ?? '#ef825d';
  const trim = boat.trim ?? '#fff0c2';
  ctx.save();
  // Water shadow / dark hull reflection.
  ctx.save();
  ctx.translate(boat.x, boat.y + 10);
  ctx.rotate(heading);
  ctx.fillStyle = 'rgba(8, 36, 44, 0.25)';
  ctx.beginPath();
  ctx.ellipse(4, 5, 34 * scale, 10 * scale, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Hull.
  ctx.save();
  ctx.translate(boat.x, boat.y + bob);
  ctx.rotate(heading + rock);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#704a31';
  ctx.beginPath();
  ctx.moveTo(-30, -10);
  ctx.quadraticCurveTo(-25, 13, 0, 14);
  ctx.quadraticCurveTo(26, 12, 34, -8);
  ctx.quadraticCurveTo(6, -17, -30, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b17a47';
  ctx.beginPath();
  ctx.moveTo(-25, -8);
  ctx.quadraticCurveTo(-20, 8, 0, 9);
  ctx.quadraticCurveTo(21, 8, 28, -7);
  ctx.quadraticCurveTo(5, -12, -25, -8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 224, 170, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.quadraticCurveTo(4, -13, 27, -7);
  ctx.stroke();
  // Floating wake ribbon at the bow.
  ctx.strokeStyle = 'rgba(236, 252, 246, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(29, -8);
  ctx.quadraticCurveTo(39 + Math.sin(time * 2 + phase) * 3, -5, 42, 1);
  ctx.stroke();
  ctx.restore();

  // Upright sail.
  const mx = boat.x + Math.cos(heading) * 2 * scale;
  const my = boat.y + bob + Math.sin(heading) * 2 * scale - 8 * scale;
  const flap = Math.sin(time * 5.2 + phase) * 2.4;
  const side = Math.cos(heading) >= 0 ? 1 : -1;
  ctx.strokeStyle = '#5a3e2b';
  ctx.lineWidth = 3.4 * scale;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx + flap * 0.25, my - 68 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mx + 1, my - 62 * scale);
  ctx.quadraticCurveTo(mx + side * (26 * scale + flap), my - 44 * scale, mx + side * 28 * scale, my - 10 * scale);
  ctx.quadraticCurveTo(mx + side * 12 * scale, my - 12 * scale, mx + flap * 0.4, my - 57 * scale);
  ctx.closePath();
  ctx.fillStyle = sailColor;
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2 * scale;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(98, 61, 39, 0.44)';
  ctx.lineWidth = 1.1 * scale;
  ctx.beginPath();
  ctx.moveTo(mx + 2, my - 53 * scale);
  ctx.lineTo(mx + side * 23 * scale, my - 11 * scale);
  ctx.stroke();
  ctx.fillStyle = '#ffd16b';
  ctx.beginPath();
  ctx.arc(mx + 1, my - 70 * scale, 3.1 * scale, 0, TAU);
  ctx.fill();
  // Tiny bow lantern.
  drawGlow(ctx, boat.x + Math.cos(heading) * 27 * scale, boat.y + bob + Math.sin(heading) * 11 * scale - 8, 18 * scale, '#ffd16b', 0.22);
  ctx.fillStyle = '#ffd776';
  ctx.beginPath();
  ctx.arc(boat.x + Math.cos(heading) * 27 * scale, boat.y + bob + Math.sin(heading) * 11 * scale - 8, 2.8 * scale, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawSheep(ctx, sheep, info) {
  const shadow = info.shadow ?? { dx: 16, dy: 8, alpha: 0.2 };
  const time = info.time ?? 0;
  const phase = sheep.walkPhase ?? 0;
  const move = clamp(sheep.moveAmount ?? 0, 0, 1);
  const bob = Math.sin(phase * 2) * 1.2 * move + Math.sin(time * 2 + (sheep.phase ?? 0)) * 0.35;
  const facingLeft = Math.cos(sheep.heading ?? 0) < 0;
  const scale = (sheep.scale ?? 1) * 1.05;
  drawSoftShadow(ctx, sheep.x, sheep.y + 1, 20 * scale, 8 * scale, shadow, 0.82);
  ctx.save();
  ctx.translate(sheep.x, sheep.y + bob);
  ctx.scale((facingLeft ? -1 : 1) * scale, scale);
  // Legs.
  ctx.strokeStyle = '#4b4139';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  const legSwing = Math.sin(phase) * 3.2 * move;
  for (const [lx, sw] of [[-10, legSwing], [8, -legSwing], [-5, -legSwing], [12, legSwing]]) {
    ctx.beginPath();
    ctx.moveTo(lx, -10);
    ctx.lineTo(lx + sw, 1);
    ctx.stroke();
  }
  // Woolly body: overlapping cloud lobes.
  const wool = sheep.wool ?? '#f5edd9';
  ctx.fillStyle = col(wool, -0.16);
  ctx.beginPath();
  ctx.ellipse(-3, -20, 20, 14.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = wool;
  const lobes = [[-18, -20, 9], [-11, -29, 10], [0, -31, 10.5], [11, -28, 9.5], [17, -20, 9], [7, -17, 11], [-8, -17, 11]];
  for (const [x, y, r] of lobes) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  for (const [x, y, r] of [[-12, -29, 5.2], [1, -33, 5.8], [12, -29, 4.8]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  // Head and ears.
  ctx.fillStyle = '#3e3b38';
  ctx.beginPath();
  ctx.ellipse(22, -21, 8.8, 9.4, -0.14, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(17, -28, 5.2, 2.8, -0.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f3e7cd';
  ctx.beginPath();
  ctx.arc(21, -29, 4.4, 0, TAU);
  ctx.arc(18, -27, 3.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.beginPath();
  ctx.arc(25, -22, 1.5, 0, TAU);
  ctx.fill();
  // Lost-lamb gold ribbon and bell.
  if (sheep.lost) {
    ctx.strokeStyle = '#ffd16b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(13, -12);
    ctx.quadraticCurveTo(8, -5, 5, -11);
    ctx.stroke();
    ctx.fillStyle = '#ffcf61';
    ctx.beginPath();
    ctx.arc(9, -6, 3.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#9c672f';
    ctx.beginPath();
    ctx.arc(9, -5, 1.1, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  if (sheep.lost) {
    drawGlow(ctx, sheep.x, sheep.y - 28 * scale, 40 * scale, '#ffd16b', 0.18 + 0.08 * Math.sin(time * 2 + (sheep.phase ?? 0)));
  }
}

export function drawDuck(ctx, duck, info) {
  const time = info.time ?? 0;
  const phase = duck.phase ?? 0;
  const bob = Math.sin(time * 2.1 + phase) * 1.1;
  const scale = duck.scale ?? 1;
  const facingLeft = Math.cos(duck.heading ?? 0) < 0;
  // Wake rings.
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 250, 244, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(duck.x, duck.y + 5, 15 + Math.sin(time * 1.8 + phase) * 2.5, 5.2, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(duck.x, duck.y + bob);
  ctx.scale((facingLeft ? -1 : 1) * scale, scale);
  // Body.
  ctx.fillStyle = '#e7ddc2';
  ctx.beginPath();
  ctx.ellipse(0, -4, 12, 7.2, -0.08, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f6efda';
  ctx.beginPath();
  ctx.ellipse(-2, -6, 9, 4.8, -0.08, 0, TAU);
  ctx.fill();
  // Wing.
  ctx.fillStyle = '#b8ad91';
  ctx.beginPath();
  ctx.ellipse(-4, -5.5, 6.5, 3.6, 0.15, 0, TAU);
  ctx.fill();
  // Head and bill.
  ctx.fillStyle = '#2f7b6e';
  ctx.beginPath();
  ctx.arc(9, -12, 4.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#e7a348';
  ctx.beginPath();
  ctx.moveTo(12.5, -11.6);
  ctx.lineTo(18.5, -10.4);
  ctx.lineTo(12.8, -8.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.arc(10.6, -13, 1.1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawBird(ctx, bird, info) {
  const flap = Math.sin((bird.phase ?? 0) + (info.time ?? 0) * 7.2) * 0.7;
  const size = bird.size ?? 8;
  ctx.save();
  ctx.translate(bird.x, bird.y);
  ctx.rotate(bird.heading ?? 0);
  ctx.strokeStyle = bird.color ?? 'rgba(32, 50, 52, 0.82)';
  ctx.lineWidth = Math.max(1.4, size * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-size, -size * 0.1 - flap * size * 0.55);
  ctx.quadraticCurveTo(-size * 0.42, -size * 0.35 + flap * size * 0.1, 0, 0);
  ctx.quadraticCurveTo(size * 0.42, -size * 0.35 + flap * size * 0.1, size, -size * 0.1 - flap * size * 0.55);
  ctx.stroke();
  ctx.restore();
}

export function drawShard(ctx, shard, info) {
  const time = info.time ?? 0;
  const bob = Math.sin(time * 2 + (shard.phase ?? 0)) * 5;
  const pulse = 0.76 + 0.24 * Math.sin(time * 2.7 + (shard.phase ?? 0));
  ctx.save();
  drawGlow(ctx, shard.x, shard.y - 28 + bob, 44, '#8ff2df', 0.38 * pulse);
  drawSoftShadow(ctx, shard.x, shard.y + 2, 13, 5.5, info.shadow ?? { dx: 10, dy: 6, alpha: 0.18 }, 0.75);
  ctx.translate(shard.x, shard.y - 28 + bob);
  ctx.rotate(Math.sin(time * 1.2 + (shard.phase ?? 0)) * 0.16);
  drawShardShape(ctx, 0, 0, 17, '#9cf2e1', time);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(-4, -8, 2.2, 0, TAU);
  ctx.fill();
  // Tiny orbiting sparks.
  for (let i = 0; i < 3; i++) {
    const a = time * 1.2 + i * 2.1 + (shard.phase ?? 0);
    ctx.fillStyle = 'rgba(224, 255, 247, 0.82)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 25, Math.sin(a) * 15, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
