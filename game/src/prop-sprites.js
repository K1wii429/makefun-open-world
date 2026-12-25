// Hand-drawn procedural world props: layered buildings, mills, shrines, mountains, trees, ruins and camp life.

import { COLORS, FONT_SANS, FONT_SERIF } from './config.js';
import { clamp, lerp, hash2, TAU } from './rng.js';
import {
  fillRoundRect, strokeRoundRect, drawGlow, rgba, drawText, drawFlame, drawIcon, drawShardShape, measureText,
} from './draw-utils.js';
import { drawSoftShadow } from './sprites.js';

const PLASTERS = ['#f0debb', '#ecd7ae', '#dfdac9', '#f1d7b6', '#dbd5c5', '#ead9b7', '#d7c8ae', '#e5d8b4', '#f0d2b2', '#e7c59f'];
const DARK_WOOD = '#5a3d2c';
const MID_WOOD = '#8c603b';
const LIGHT_WOOD = '#c28f57';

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

function isLit(info, id) {
  return Boolean(info.state?.litBeacons?.has(id));
}

function soft(ctx, prop, info, rx, ry, strength = 1) {
  drawSoftShadow(ctx, prop.x + 2, prop.y + 3, rx, ry, info.shadow ?? { dx: 26, dy: 13, alpha: 0.24 }, strength);
}

function ellipseFill(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawWindow(ctx, x, y, w, h, lit, frame = '#6d4a30', shutter = '#3f706a') {
  ctx.save();
  if (shutter) {
    fillRoundRect(ctx, x - w / 2 - 4.5, y - h / 2 + 1, 4, h - 2, 1.5, shutter);
    fillRoundRect(ctx, x + w / 2 + 0.5, y - h / 2 + 1, 4, h - 2, 1.5, shutter);
  }
  fillRoundRect(ctx, x - w / 2 - 1.5, y - h / 2 - 1.5, w + 3, h + 3, 3, frame);
  const grad = ctx.createLinearGradient(x, y - h / 2, x, y + h / 2);
  if (lit) {
    grad.addColorStop(0, '#fff2b4');
    grad.addColorStop(0.5, '#ffd36f');
    grad.addColorStop(1, '#eaa44a');
  } else {
    grad.addColorStop(0, '#bfe3e0');
    grad.addColorStop(0.55, '#7cb3b8');
    grad.addColorStop(1, '#4a7c86');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.strokeStyle = 'rgba(84, 60, 42, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y - h / 2);
  ctx.lineTo(x, y + h / 2);
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x + w / 2, y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + 2, y - h / 2 + 2);
  ctx.lineTo(x - w * 0.08, y - h / 2 + 2);
  ctx.lineTo(x - w / 2 + 2, y + h * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlowerBox(ctx, x, y, w, lit) {
  fillRoundRect(ctx, x - w / 2, y, w, 5.5, 2, '#6b4c34');
  const colors = ['#f18f7c', '#ffdb7d', '#f5b2c2', '#fff0c0'];
  for (let i = 0; i < Math.floor(w / 5); i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(x - w / 2 + 3 + i * 5, y - 1 + (i % 2), 2.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4f8555';
    ctx.beginPath();
    ctx.arc(x - w / 2 + 5 + i * 5, y + 1.5, 2.4, 0, TAU);
    ctx.fill();
  }
}

function drawHouseBody(ctx, prop, info, clockhouse = false) {
  const w = prop.w ?? 110;
  const h = prop.h ?? 90;
  const variant = prop.variant ?? 0;
  const roof = prop.roof ?? '#b9543c';
  const lit = (info.lighting?.lamps ?? 0) > 0.2;
  const plaster = PLASTERS[variant % PLASTERS.length];
  const wallH = h * 0.54;
  const roofH = h * 0.6;
  const trim = variant % 3 === 0 ? '#584f46' : variant % 3 === 1 ? '#6d5038' : '#4a5a58';

  // Stone foundation and plaster wall.
  fillRoundRect(ctx, -w / 2, -wallH, w, wallH, 4, plaster);
  const wallGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  wallGrad.addColorStop(0, 'rgba(255, 246, 220, 0.26)');
  wallGrad.addColorStop(0.48, 'rgba(255, 246, 220, 0)');
  wallGrad.addColorStop(1, 'rgba(54, 46, 38, 0.18)');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(-w / 2, -wallH, w, wallH);
  fillRoundRect(ctx, -w / 2 - 2, -14, w + 4, 15, 3, '#b5aa96');
  ctx.strokeStyle = 'rgba(74, 67, 57, 0.46)';
  ctx.lineWidth = 1.4;
  for (let sx = -w / 2 + 12; sx < w / 2; sx += 22) {
    ctx.beginPath();
    ctx.moveTo(sx, -12);
    ctx.lineTo(sx, 0);
    ctx.stroke();
  }
  // Timber frame.
  ctx.strokeStyle = trim;
  ctx.lineWidth = 4;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 2, -wallH + 2);
  ctx.lineTo(w / 2 - 2, -wallH + 2);
  ctx.moveTo(-w / 2 + 3, -wallH + 2);
  ctx.lineTo(-w / 2 + 3, -12);
  ctx.moveTo(w / 2 - 3, -wallH + 2);
  ctx.lineTo(w / 2 - 3, -12);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (variant % 2 === 0) {
    ctx.moveTo(-w * 0.28, -wallH + 3);
    ctx.lineTo(-w * 0.28, -66);
    ctx.moveTo(w * 0.28, -wallH + 3);
    ctx.lineTo(w * 0.28, -66);
  } else {
    ctx.moveTo(-w * 0.36, -wallH + 3);
    ctx.lineTo(-w * 0.24, -wallH * 0.45);
    ctx.moveTo(w * 0.36, -wallH + 3);
    ctx.lineTo(w * 0.24, -wallH * 0.45);
  }
  ctx.stroke();

  // Chimney (drawn before the roof so it tucks behind the ridge).
  const chimney = prop.chimney !== false;
  if (chimney) {
    const cx = w * 0.23;
    fillRoundRect(ctx, cx - 7, -wallH - roofH * 0.9 - 12, 14, roofH * 0.8 + 24, 2.5, '#a07860');
    ctx.fillStyle = 'rgba(58, 42, 36, 0.34)';
    for (let by = -wallH - roofH * 0.9 - 8; by < -wallH - roofH * 0.25; by += 8) {
      ctx.fillRect(cx - 7, by, 14, 1.6);
      ctx.fillRect(cx - 1 + ((by / 8) % 2) * 6, by, 1.4, 8);
    }
    fillRoundRect(ctx, cx - 9.5, -wallH - roofH * 0.9 - 15, 19, 5, 2, '#725343');
    fillRoundRect(ctx, cx - 5, -wallH - roofH * 0.9 - 19, 10, 5, 2, '#5a4136');
  }

  // Roof: broad shingled trapezoid with highlights and a scalloped eave.
  const eaveY = -wallH + 4;
  const ridgeY = -wallH - roofH;
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 12, eaveY + 3);
  ctx.quadraticCurveTo(-w * 0.44, eaveY - 10, -w * 0.28, ridgeY);
  ctx.lineTo(w * 0.28, ridgeY);
  ctx.quadraticCurveTo(w * 0.44, eaveY - 10, w / 2 + 12, eaveY + 3);
  ctx.closePath();
  const roofGrad = ctx.createLinearGradient(0, ridgeY, 0, eaveY + 5);
  roofGrad.addColorStop(0, col(roof, 0.2));
  roofGrad.addColorStop(0.48, roof);
  roofGrad.addColorStop(1, col(roof, -0.2));
  ctx.fillStyle = roofGrad;
  ctx.fill();
  ctx.strokeStyle = col(roof, -0.32);
  ctx.lineWidth = 3.4;
  ctx.stroke();
  // Shingle courses.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 12, eaveY + 3);
  ctx.quadraticCurveTo(-w * 0.44, eaveY - 10, -w * 0.28, ridgeY);
  ctx.lineTo(w * 0.28, ridgeY);
  ctx.quadraticCurveTo(w * 0.44, eaveY - 10, w / 2 + 12, eaveY + 3);
  ctx.closePath();
  ctx.clip();
  for (let row = 1; row <= 5; row++) {
    const t = row / 6;
    const ry = ridgeY + roofH * t;
    const half = lerp(w * 0.28, w * 0.52, t);
    ctx.strokeStyle = 'rgba(46, 28, 25, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-half, ry);
    ctx.quadraticCurveTo(0, ry + 3.5, half, ry);
    ctx.stroke();
    const tiles = Math.round(half / 6);
    for (let i = -tiles; i < tiles; i++) {
      if ((i + row) % 2 === 0) {
        const tx = i * (half / tiles) + 3;
        ctx.strokeStyle = 'rgba(255, 239, 210, 0.15)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(tx, ry);
        ctx.lineTo(tx, ry + roofH / 6);
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = 'rgba(255, 241, 208, 0.16)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, eaveY - 4);
  ctx.lineTo(-w * 0.28, ridgeY + 3);
  ctx.lineTo(-w * 0.12, ridgeY + 3);
  ctx.lineTo(-w * 0.3, eaveY - 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = col(roof, 0.32);
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.28, ridgeY + 1);
  ctx.lineTo(w * 0.28, ridgeY + 1);
  ctx.stroke();

  // Dormer for larger houses.
  if (!clockhouse && (variant % 4 === 0 || prop.stories === 2)) {
    const dx = variant % 2 === 0 ? -w * 0.06 : w * 0.1;
    const dy = ridgeY + roofH * 0.45;
    ctx.fillStyle = plaster;
    ctx.beginPath();
    ctx.moveTo(dx - 12, dy + 8);
    ctx.lineTo(dx - 9, dy - 4);
    ctx.lineTo(dx, dy - 13);
    ctx.lineTo(dx + 9, dy - 4);
    ctx.lineTo(dx + 12, dy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col(roof, -0.1);
    ctx.beginPath();
    ctx.moveTo(dx - 15, dy - 4);
    ctx.lineTo(dx, dy - 17);
    ctx.lineTo(dx + 15, dy - 4);
    ctx.lineTo(dx + 9, dy - 6);
    ctx.lineTo(dx, dy - 12);
    ctx.lineTo(dx - 9, dy - 6);
    ctx.closePath();
    ctx.fill();
    fillRoundRect(ctx, dx - 5, dy - 4, 10, 11, 2, lit ? '#ffd57b' : '#78acb3');
    ctx.strokeStyle = '#5b4938';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(dx, dy - 4);
    ctx.lineTo(dx, dy + 7);
    ctx.moveTo(dx - 5, dy + 1);
    ctx.lineTo(dx + 5, dy + 1);
    ctx.stroke();
  }

  // Door, steps and wreath.
  const doorX = clockhouse ? 0 : (variant % 2 === 0 ? -w * 0.08 : w * 0.07);
  const doorW = 21;
  const doorH = 33;
  fillRoundRect(ctx, doorX - doorW / 2 - 3.5, -doorH - 4, doorW + 7, doorH + 5, 8, trim);
  fillRoundRect(ctx, doorX - doorW / 2, -doorH, doorW, doorH, 7, variant % 3 === 0 ? '#704a30' : variant % 3 === 1 ? '#4e6c70' : '#7c5034');
  ctx.strokeStyle = 'rgba(255, 228, 180, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(doorX, -doorH + 4);
  ctx.lineTo(doorX, -3);
  ctx.stroke();
  ctx.fillStyle = '#f1c965';
  ctx.beginPath();
  ctx.arc(doorX + doorW * 0.24, -doorH * 0.48, 1.9, 0, TAU);
  ctx.fill();
  ellipseFill(ctx, doorX, -doorH * 0.67, 6.3, 7.2, null);
  ctx.strokeStyle = '#4f8956';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(doorX, -doorH * 0.67, 6.2, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#e77767';
  ctx.beginPath();
  ctx.arc(doorX - 2, -doorH * 0.72, 1.6, 0, TAU);
  ctx.arc(doorX + 2, -doorH * 0.63, 1.6, 0, TAU);
  ctx.fill();
  fillRoundRect(ctx, doorX - 16, 1, 32, 7, 3, '#b9ad98');
  fillRoundRect(ctx, doorX - 20, 6, 40, 6, 3, '#9c9281');

  // Windows and flower boxes.
  const winY = -wallH * 0.66;
  const winPositions = w >= 112 ? [-w * 0.33, w * 0.33] : [variant % 2 === 0 ? w * 0.3 : -w * 0.3];
  for (let i = 0; i < winPositions.length; i++) {
    const wx = winPositions[i];
    if (Math.abs(wx - doorX) < 22) continue;
    drawWindow(ctx, wx, winY, 19, 21, lit, trim, variant % 2 === 0 ? '#3e7373' : '#8d5941');
    drawFlowerBox(ctx, wx, winY + 13, 25, lit);
  }
  if (prop.stories === 2) {
    drawWindow(ctx, -w * 0.22, -wallH * 1.28, 17, 18, lit, trim, '#8d5941');
    drawWindow(ctx, w * 0.24, -wallH * 1.28, 17, 18, lit, trim, '#3e7373');
  }

  // Awning and hanging shop sign.
  if (prop.awning) {
    ctx.save();
    ctx.translate(doorX, -doorH - 16);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? prop.awning : '#f8ebca';
      ctx.beginPath();
      ctx.moveTo(-22 + i * 7.4, -4);
      ctx.lineTo(-22 + (i + 1) * 7.4, -4);
      ctx.lineTo(-19 + (i + 1) * 7.4, 9);
      ctx.quadraticCurveTo(-18 + (i + 0.5) * 7.4, 12, -18 + i * 7.4, 9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#6c4d34';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-23, -4);
    ctx.lineTo(23, -4);
    ctx.stroke();
    ctx.restore();
  }
  if (prop.sign) {
    const label = String(prop.sign);
    const tw = measureText(ctx, label, 800, 9.5, FONT_SANS);
    const sw = tw + 14;
    const sx = w * 0.36;
    const sy = -wallH * 0.28;
    ctx.strokeStyle = '#5a3e2a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - sw * 0.32, sy - 10);
    ctx.lineTo(sx - sw * 0.32, sy - 1);
    ctx.moveTo(sx + sw * 0.32, sy - 10);
    ctx.lineTo(sx + sw * 0.32, sy - 1);
    ctx.stroke();
    fillRoundRect(ctx, sx - sw / 2, sy - 1, sw, 17, 5, '#f0dcaf');
    strokeRoundRect(ctx, sx - sw / 2, sy - 1, sw, 17, 5, '#7a5636', 1.8);
    drawText(ctx, label, sx, sy + 9, { size: 9.5, weight: 800, fill: '#493424', align: 'center', baseline: 'middle' });
  }

  // A small brass wall lantern by the door.
  ctx.strokeStyle = '#6a4a2e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(doorX + doorW / 2 + 8, -doorH - 4);
  ctx.lineTo(doorX + doorW / 2 + 13, -doorH - 8);
  ctx.lineTo(doorX + doorW / 2 + 13, -doorH - 3);
  ctx.stroke();
  fillRoundRect(ctx, doorX + doorW / 2 + 9, -doorH - 5, 8, 11, 3, '#ffd677');
  ctx.fillStyle = '#8a5a2f';
  ctx.fillRect(doorX + doorW / 2 + 8, -doorH - 7, 10, 2.6);
  ctx.fillRect(doorX + doorW / 2 + 8, -doorH + 5, 10, 2.6);
}

function drawHouse(ctx, prop, info) {
  soft(ctx, prop, info, (prop.w ?? 110) * 0.66, 22, 1.05);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  drawHouseBody(ctx, prop, info, false);
  ctx.restore();
}

function drawClockhouse(ctx, prop, info) {
  const w = prop.w ?? 154;
  const h = prop.h ?? 122;
  soft(ctx, prop, info, w * 0.72, 26, 1.15);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  drawHouseBody(ctx, { ...prop, w, h: h * 0.92, stories: 2 }, info, true);
  // Central clock tower rising through the roof.
  const baseY = -h * 0.72;
  const topY = -h * 1.46;
  const tw = 38;
  fillRoundRect(ctx, -tw / 2, topY, tw, baseY - topY + 2, 4, '#e6d0a9');
  const towerGrad = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0);
  towerGrad.addColorStop(0, 'rgba(255, 247, 222, 0.3)');
  towerGrad.addColorStop(1, 'rgba(53, 43, 36, 0.22)');
  ctx.fillStyle = towerGrad;
  ctx.fillRect(-tw / 2, topY, tw, baseY - topY + 1);
  ctx.strokeStyle = '#67503d';
  ctx.lineWidth = 3.2;
  ctx.strokeRect(-tw / 2 + 2, topY + 2, tw - 4, baseY - topY - 2);
  ctx.fillStyle = '#6a4e38';
  ctx.fillRect(-tw / 2 - 4, topY + 22, tw + 8, 4);
  ctx.fillRect(-tw / 2 - 4, baseY - 38, tw + 8, 4);
  // Clock face.
  const clockY = topY + 45;
  ctx.fillStyle = '#798176';
  ctx.beginPath();
  ctx.arc(0, clockY, 15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f7e9c6';
  ctx.beginPath();
  ctx.arc(0, clockY, 12, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#3e3f3a';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 8.6, clockY + Math.sin(a) * 8.6);
    ctx.lineTo(Math.cos(a) * 10.8, clockY + Math.sin(a) * 10.8);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2c3836';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, clockY);
  ctx.lineTo(4.5, clockY - 6.5);
  ctx.moveTo(0, clockY);
  ctx.lineTo(-5.5, clockY + 3.5);
  ctx.stroke();
  ctx.fillStyle = '#d7a84c';
  ctx.beginPath();
  ctx.arc(0, clockY, 2.1, 0, TAU);
  ctx.fill();
  // Bell niche below the clock.
  ctx.fillStyle = '#314b4a';
  ctx.beginPath();
  ctx.arc(0, topY + 74, 8.5, Math.PI, TAU);
  ctx.lineTo(8.5, topY + 84);
  ctx.lineTo(-8.5, topY + 84);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f0c664';
  ctx.beginPath();
  ctx.arc(0, topY + 77, 4.6, Math.PI, TAU);
  ctx.lineTo(5.3, topY + 82);
  ctx.lineTo(-5.3, topY + 82);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, topY + 84, 1.7, 0, TAU);
  ctx.fill();
  // Spire roof, finial and weathervane.
  ctx.beginPath();
  ctx.moveTo(-tw / 2 - 6, topY + 2);
  ctx.lineTo(0, topY - 42);
  ctx.lineTo(tw / 2 + 6, topY + 2);
  ctx.closePath();
  ctx.fillStyle = '#3e6760';
  ctx.fill();
  ctx.strokeStyle = '#234b48';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 228, 174, 0.4)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-4, topY - 2);
  ctx.lineTo(0, topY - 38);
  ctx.lineTo(0, topY - 58);
  ctx.lineTo(11, topY - 54);
  ctx.lineTo(0, topY - 50);
  ctx.stroke();
  ctx.fillStyle = '#ffd16b';
  ctx.beginPath();
  ctx.arc(0, topY - 57, 3.5, 0, TAU);
  ctx.fill();
  // Tall tower windows.
  drawWindow(ctx, 0, baseY - 45, 11, 15, (info.lighting?.lamps ?? 0) > 0.2, '#66503d', null);
  ctx.restore();
}

function drawWindmill(ctx, prop, info) {
  const time = info.time ?? 0;
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  const lit = prop.beaconId ? isLit(info, prop.beaconId) : false;
  const body = variant === 0 ? '#d8c9aa' : variant === 1 ? '#ead8ad' : '#b89a70';
  soft(ctx, prop, info, 62 * scale, 24 * scale, 1.12);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Base skirt and tapered tower.
  ctx.fillStyle = 'rgba(47, 35, 28, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 44, 14, 0, 0, TAU);
  ctx.fill();
  fillRoundRect(ctx, -36, -15, 72, 16, 5, '#85796a');
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.quadraticCurveTo(-29, -50, -23, -104);
  ctx.lineTo(23, -104);
  ctx.quadraticCurveTo(29, -50, 34, 0);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-34, 0, 34, 0);
  grad.addColorStop(0, col(body, 0.16));
  grad.addColorStop(0.48, body);
  grad.addColorStop(1, col(body, -0.22));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#74614f';
  ctx.lineWidth = 3.6;
  ctx.stroke();
  // Masonry courses.
  ctx.strokeStyle = 'rgba(95, 78, 61, 0.25)';
  ctx.lineWidth = 1.3;
  for (let y = -16; y > -100; y -= 10) {
    const half = 34 - ((-y) / 104) * 11;
    ctx.beginPath();
    ctx.moveTo(-half + 2, y);
    ctx.quadraticCurveTo(0, y + 2.5, half - 2, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#6c4d32';
  ctx.fillRect(-25, -78, 50, 4.5);
  ctx.fillRect(-31, -40, 62, 4.5);
  ctx.fillRect(-17, -103, 34, 5);
  // Door and warm windows.
  fillRoundRect(ctx, -9, -28, 18, 27, 7, '#5c3d2a');
  fillRoundRect(ctx, -6.5, -25, 13, 24, 6, '#7d5334');
  ctx.fillStyle = '#f0c965';
  ctx.beginPath();
  ctx.arc(4.2, -14, 1.6, 0, TAU);
  ctx.fill();
  drawWindow(ctx, 0, -56, 13, 16, (info.lighting?.lamps ?? 0) > 0.2, '#5e4a37', '#8e5d3f');
  drawWindow(ctx, -8, -88, 10, 12, (info.lighting?.lamps ?? 0) > 0.2, '#5e4a37', null);
  // Gallery.
  fillRoundRect(ctx, -31, -92, 62, 5, 2.5, '#60432e');
  for (let x = -28; x <= 28; x += 7) {
    ctx.strokeStyle = '#60432e';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(x, -92);
    ctx.lineTo(x, -100);
    ctx.stroke();
  }
  // Cap roof.
  ctx.beginPath();
  ctx.moveTo(-27, -104);
  ctx.quadraticCurveTo(-17, -122, 0, -139);
  ctx.quadraticCurveTo(17, -122, 27, -104);
  ctx.closePath();
  ctx.fillStyle = variant % 2 === 0 ? '#4f6e5c' : '#9e5941';
  ctx.fill();
  ctx.strokeStyle = 'rgba(31, 44, 39, 0.62)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 234, 189, 0.32)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-16, -110);
  ctx.quadraticCurveTo(-8, -124, 0, -134);
  ctx.stroke();

  // Rotating lattice sails.
  const hubY = -117;
  const spin = time * (variant % 2 === 0 ? 0.36 : -0.3) + variant * 1.3 + (prop.seed % 7) * 0.2;
  ctx.save();
  ctx.translate(0, hubY);
  ctx.rotate(spin);
  for (let blade = 0; blade < 4; blade++) {
    ctx.save();
    ctx.rotate((blade * Math.PI) / 2);
    // Spar and frame.
    ctx.strokeStyle = '#5d412d';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(78, 0);
    ctx.stroke();
    ctx.strokeStyle = '#6e4e34';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(22, -14);
    ctx.lineTo(76, -12);
    ctx.lineTo(76, 0);
    ctx.stroke();
    // Sail cloth.
    ctx.beginPath();
    ctx.moveTo(25, -1);
    ctx.lineTo(25, -12.5);
    ctx.quadraticCurveTo(46, -17, 74, -10);
    ctx.lineTo(74, -1);
    ctx.closePath();
    ctx.fillStyle = variant === 0 ? '#f3dfb3' : variant === 1 ? '#f5e7c4' : '#ead1a2';
    ctx.fill();
    ctx.strokeStyle = '#b68d5a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 93, 55, 0.5)';
    ctx.lineWidth = 1.3;
    for (let sx = 33; sx < 74; sx += 10) {
      ctx.beginPath();
      ctx.moveTo(sx, -2);
      ctx.lineTo(sx, -12);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Hub.
  ctx.fillStyle = '#5b402d';
  ctx.beginPath();
  ctx.arc(0, 0, 9.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#e9bb58';
  ctx.beginPath();
  ctx.arc(0, 0, 6.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#6b482f';
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, TAU);
  ctx.fill();
  ctx.restore();

  if (lit) {
    drawGlow(ctx, -25, -92, 34, '#ffd36b', 0.56 + 0.1 * Math.sin(time * 5));
    drawFlame(ctx, -25, -96, 10, time, 1, '#ffd36b');
    fillRoundRect(ctx, -31, -93, 12, 9, 3, '#ffd67a');
  } else if (prop.beaconId) {
    fillRoundRect(ctx, -31, -93, 12, 9, 3, '#756e5b');
  }
  ctx.restore();
}

function drawLighthouse(ctx, prop, info) {
  const time = info.time ?? 0;
  const scale = prop.scale ?? 1;
  const lit = isLit(info, 'harbor');
  soft(ctx, prop, info, 56 * scale, 22 * scale, 1.15);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Stone plinth.
  ellipseFill(ctx, 0, 3, 46, 14, 'rgba(39, 36, 32, 0.22)');
  fillRoundRect(ctx, -36, -17, 72, 19, 5, '#948b7c');
  ctx.fillStyle = 'rgba(255, 242, 211, 0.2)';
  for (let x = -30; x < 34; x += 13) ctx.fillRect(x, -15, 10, 4);
  // Tapered striped tower.
  ctx.beginPath();
  ctx.moveTo(-31, -15);
  ctx.quadraticCurveTo(-26, -74, -19, -144);
  ctx.lineTo(19, -144);
  ctx.quadraticCurveTo(26, -74, 31, -15);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-31, 0, 31, 0);
  grad.addColorStop(0, '#fff2d6');
  grad.addColorStop(0.42, '#f0dcb8');
  grad.addColorStop(0.72, '#d9c09b');
  grad.addColorStop(1, '#a78c73');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#cf644b';
  const bands = [-36, -78, -118];
  for (let i = 0; i < bands.length; i++) {
    const y = bands[i];
    ctx.beginPath();
    ctx.moveTo(-34, y);
    ctx.quadraticCurveTo(0, y + 7, 34, y);
    ctx.lineTo(34, y + 22);
    ctx.quadraticCurveTo(0, y + 29, -34, y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 206, 166, 0.2)';
    ctx.beginPath();
    ctx.moveTo(-29, y + 2);
    ctx.lineTo(-18, y + 4);
    ctx.lineTo(-15, y + 22);
    ctx.lineTo(-27, y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cf644b';
  }
  ctx.fillStyle = 'rgba(64, 47, 38, 0.18)';
  ctx.fillRect(10, -144, 14, 130);
  ctx.strokeStyle = 'rgba(85, 69, 56, 0.2)';
  ctx.lineWidth = 1.3;
  for (let y = -24; y > -140; y -= 11) {
    ctx.beginPath();
    ctx.moveTo(-28, y);
    ctx.quadraticCurveTo(0, y + 3, 28, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#725b48';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-31, -15);
  ctx.quadraticCurveTo(-26, -74, -19, -144);
  ctx.moveTo(31, -15);
  ctx.quadraticCurveTo(26, -74, 19, -144);
  ctx.stroke();
  // Arched door and tall windows.
  ctx.fillStyle = '#5b4d43';
  ctx.beginPath();
  ctx.moveTo(-9, -15);
  ctx.lineTo(-9, -35);
  ctx.quadraticCurveTo(0, -46, 9, -35);
  ctx.lineTo(9, -15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7a5a3f';
  ctx.beginPath();
  ctx.moveTo(-6, -15);
  ctx.lineTo(-6, -34);
  ctx.quadraticCurveTo(0, -42, 6, -34);
  ctx.lineTo(6, -15);
  ctx.closePath();
  ctx.fill();
  const wallLit = (info.lighting?.lamps ?? 0) > 0.22;
  for (const [wy, wx] of [[-62, -1], [-102, 2]]) {
    drawWindow(ctx, wx, wy, 11, 16, wallLit, '#59483b', null);
  }
  // Corbelled gallery and railing.
  fillRoundRect(ctx, -25, -151, 50, 7, 3, '#64564a');
  for (let x = -29; x <= 29; x += 7) {
    ctx.strokeStyle = '#4d453e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, -151);
    ctx.lineTo(x, -162);
    ctx.stroke();
  }
  ctx.strokeStyle = '#4d453e';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-29, -162);
  ctx.lineTo(29, -162);
  ctx.stroke();
  // Glass lantern room.
  fillRoundRect(ctx, -17, -183, 34, 31, 3, '#604d3f');
  fillRoundRect(ctx, -13.5, -180, 27, 25, 2, lit ? '#fff0a3' : '#9cc7c7');
  if (lit) {
    drawGlow(ctx, 0, -167, 42, '#ffd36b', 0.8);
    drawFlame(ctx, 0, -163, 14, time, 1, '#ffd36b');
  }
  ctx.strokeStyle = '#5d4638';
  ctx.lineWidth = 2;
  for (let x = -7; x <= 7; x += 7) {
    ctx.beginPath();
    ctx.moveTo(x, -180);
    ctx.lineTo(x, -155);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-14, -168);
  ctx.lineTo(14, -168);
  ctx.stroke();
  // Roof cone and finial.
  ctx.beginPath();
  ctx.moveTo(-23, -183);
  ctx.quadraticCurveTo(-14, -193, 0, -214);
  ctx.quadraticCurveTo(14, -193, 23, -183);
  ctx.closePath();
  ctx.fillStyle = '#b44f3e';
  ctx.fill();
  ctx.strokeStyle = '#703a34';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = '#f0c15d';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -212);
  ctx.lineTo(0, -228);
  ctx.stroke();
  ctx.fillStyle = '#ffd16b';
  ctx.beginPath();
  ctx.arc(0, -229, 3.4, 0, TAU);
  ctx.fill();
  // Little plaque and ivy at the foot.
  fillRoundRect(ctx, -17, -29, 34, 11, 3, '#e9d6ab');
  drawText(ctx, 'BELLWAKE', 0, -23, { size: 5.8, weight: 800, fill: '#4b3a2b', align: 'center', baseline: 'middle' });
  ctx.strokeStyle = '#4d8656';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(22 - i * 2, -16);
    ctx.quadraticCurveTo(28 - i * 3, -24 - i * 5, 20 - i * 4, -33 - i * 4);
    ctx.stroke();
  }
  ctx.fillStyle = '#f18f75';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(24 - i * 3, -22 - i * 4, 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawChapel(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const lit = (info.lighting?.lamps ?? 0) > 0.2;
  soft(ctx, prop, info, 52 * scale, 20 * scale, 1.0);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Stone nave.
  fillRoundRect(ctx, -38, -54, 76, 56, 5, '#bcc2bd');
  const g = ctx.createLinearGradient(-38, 0, 38, 0);
  g.addColorStop(0, 'rgba(255,255,244,0.32)');
  g.addColorStop(0.55, 'rgba(255,255,244,0)');
  g.addColorStop(1, 'rgba(34, 51, 63, 0.26)');
  ctx.fillStyle = g;
  ctx.fillRect(-38, -54, 76, 56);
  ctx.strokeStyle = 'rgba(69, 87, 94, 0.4)';
  ctx.lineWidth = 1.3;
  for (let y = -14; y > -52; y -= 10) {
    ctx.beginPath();
    ctx.moveTo(-36, y);
    ctx.lineTo(36, y);
    ctx.stroke();
  }
  // Snow-laden roof.
  ctx.beginPath();
  ctx.moveTo(-46, -52);
  ctx.lineTo(0, -100);
  ctx.lineTo(46, -52);
  ctx.closePath();
  ctx.fillStyle = '#eef3ea';
  ctx.fill();
  ctx.strokeStyle = '#7f9ca9';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = 'rgba(134, 169, 185, 0.44)';
  ctx.beginPath();
  ctx.moveTo(-46, -52);
  ctx.lineTo(0, -100);
  ctx.lineTo(10, -100);
  ctx.lineTo(-32, -52);
  ctx.closePath();
  ctx.fill();
  // Arched door and warm window.
  ctx.fillStyle = '#526976';
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(-10, -24);
  ctx.quadraticCurveTo(0, -37, 10, -24);
  ctx.lineTo(10, 2);
  ctx.closePath();
  ctx.fill();
  fillRoundRect(ctx, -7, -23, 14, 25, 7, lit ? '#ffd47a' : '#6d8d9a');
  drawWindow(ctx, 26, -31, 12, 17, lit, '#56646b', null);
  // Bell gable.
  ctx.fillStyle = '#c7cdc7';
  ctx.beginPath();
  ctx.moveTo(-15, -94);
  ctx.lineTo(0, -119);
  ctx.lineTo(15, -94);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#738893';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#334c5a';
  ctx.beginPath();
  ctx.arc(0, -103, 5.5, Math.PI, TAU);
  ctx.lineTo(5.5, -97);
  ctx.lineTo(-5.5, -97);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f1c45e';
  ctx.beginPath();
  ctx.arc(0, -100, 3.1, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#6f8792';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -119);
  ctx.lineTo(0, -135);
  ctx.moveTo(-6, -128);
  ctx.lineTo(6, -128);
  ctx.stroke();
  // Drifts.
  ellipseFill(ctx, -22, 4, 25, 8, '#edf2e9');
  ellipseFill(ctx, 26, 1, 19, 7, '#dfe9e6');
  ctx.restore();
}

function drawMarshShrine(ctx, prop, info) {
  const time = info.time ?? 0;
  const scale = prop.scale ?? 1;
  const lit = isLit(info, 'marsh');
  const glow = lit ? 1 : 0.18;
  // Water ripple and dark wooden round platform.
  ctx.save();
  ctx.strokeStyle = 'rgba(208, 244, 225, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(prop.x, prop.y + 6, 74 * scale + Math.sin(time * 1.2) * 3, 27 * scale, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(14, 30, 28, 0.34)';
  ctx.beginPath();
  ctx.ellipse(prop.x + 5, prop.y + 9, 70 * scale, 24 * scale, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Platform.
  ellipseFill(ctx, 0, 0, 66, 23, '#493527');
  ellipseFill(ctx, 0, -3, 62, 20, '#8f633e');
  ctx.strokeStyle = 'rgba(68, 43, 29, 0.62)';
  ctx.lineWidth = 1.6;
  for (let x = -48; x <= 48; x += 8) {
    const half = Math.sqrt(Math.max(0, 1 - (x * x) / (62 * 62))) * 20;
    ctx.beginPath();
    ctx.moveTo(x, -3 - half);
    ctx.lineTo(x, -3 + half);
    ctx.stroke();
  }
  // Curved timber posts forming a lantern arch.
  ctx.strokeStyle = '#4c3427';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-46, -6);
  ctx.bezierCurveTo(-54, -70, -34, -136, -8, -144);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(46, -6);
  ctx.bezierCurveTo(54, -70, 34, -136, 8, -144);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(223, 182, 117, 0.58)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-48, -8);
  ctx.bezierCurveTo(-56, -68, -36, -134, -10, -145);
  ctx.moveTo(44, -8);
  ctx.bezierCurveTo(52, -68, 32, -134, 6, -145);
  ctx.stroke();
  // Crossbar and hanging chains.
  ctx.strokeStyle = '#59402b';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-30, -126);
  ctx.quadraticCurveTo(0, -140, 30, -126);
  ctx.stroke();
  const sway = Math.sin(time * 1.35) * 0.05;
  ctx.save();
  ctx.translate(0, -132);
  ctx.rotate(sway);
  ctx.strokeStyle = '#9e7d50';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(0, 28);
  ctx.stroke();
  ctx.setLineDash([]);
  // Giant shrine lantern.
  drawGlow(ctx, 0, 50, lit ? 34 : 24, '#ffd86e', lit ? 0.28 : 0.12);
  ctx.strokeStyle = '#6b482b';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(0, 27, 8, Math.PI, 0);
  ctx.stroke();
  fillRoundRect(ctx, -16, 29, 32, 39, 9, '#8c582e');
  fillRoundRect(ctx, -12, 33, 24, 31, 7, lit ? '#ffe995' : '#668875');
  fillRoundRect(ctx, -7, 37, 12, 23, 5, lit ? '#fff9d8' : '#89aa9b');
  ctx.fillStyle = '#6a462a';
  fillRoundRect(ctx, -18, 26, 36, 7, 3.5, '#6a462a');
  fillRoundRect(ctx, -17, 65, 34, 7, 3.5, '#6a462a');
  if (lit) drawFlame(ctx, 0, 50, 12, time, 0.96, '#ffd86e');
  ctx.restore();
  // Side hanging lanterns on branching hooks.
  for (const side of [-1, 1]) {
    const lx = side * 44;
    const ly = -62 + Math.sin(time * 1.5 + side) * 2;
    ctx.strokeStyle = '#4e3527';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(side * 36, -76);
    ctx.quadraticCurveTo(side * 48, -70, lx, -66);
    ctx.lineTo(lx, ly - 8);
    ctx.stroke();
    drawGlow(ctx, lx, ly, lit ? 21 : 16, side === -1 ? '#ffd76c' : '#bfe98f', lit ? 0.24 : 0.13);
    fillRoundRect(ctx, lx - 6, ly - 8, 12, 16, 4, '#4d3a2b');
    fillRoundRect(ctx, lx - 4, ly - 6, 8, 12, 3, lit ? (side === -1 ? '#ffe48a' : '#ddf29f') : '#6f8c78');
  }
  // Moss, reeds, lily pads.
  ctx.strokeStyle = '#4a7854';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 9; i++) {
    const rx = -66 + i * 16;
    ctx.beginPath();
    ctx.moveTo(rx, 5);
    ctx.quadraticCurveTo(rx + 4, -11, rx - 2 + Math.sin(time + i) * 3, -22);
    ctx.stroke();
  }
  ellipseFill(ctx, -40, 13, 10, 4, '#4f8a5c');
  ellipseFill(ctx, 46, 15, 12, 4.5, '#4b7f57');
  ctx.restore();
}

function drawFrostShrine(ctx, prop, info) {
  const time = info.time ?? 0;
  const scale = prop.scale ?? 1;
  const lit = isLit(info, 'frostcap');
  soft(ctx, prop, info, 60 * scale, 21 * scale, 0.95);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  ellipseFill(ctx, 0, 2, 66, 21, '#d8e6e5');
  ellipseFill(ctx, 0, -1, 52, 15, '#eef4ee');
  // Ring of blue standing stones.
  const stones = [[-48, -28, -0.16, 0.92], [-27, -46, -0.06, 1.12], [28, -46, 0.08, 1.02], [49, -25, 0.15, 0.88]];
  for (const [sx, sy, rot, scall] of stones) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-10 * scall, 24);
    ctx.lineTo(-8 * scall, -18 * scall);
    ctx.lineTo(0, -30 * scall);
    ctx.lineTo(8 * scall, -17 * scall);
    ctx.lineTo(10 * scall, 24);
    ctx.closePath();
    const sg = ctx.createLinearGradient(-10, 0, 10, 0);
    sg.addColorStop(0, '#a9c8d6');
    sg.addColorStop(0.5, '#729bb1');
    sg.addColorStop(1, '#436c86');
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(37, 72, 94, 0.72)';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.fillStyle = '#f4f7f2';
    ctx.beginPath();
    ctx.moveTo(-9 * scall, -15 * scall);
    ctx.lineTo(0, -31 * scall);
    ctx.lineTo(9 * scall, -15 * scall);
    ctx.quadraticCurveTo(3, -11, 0, -17);
    ctx.quadraticCurveTo(-4, -10, -9 * scall, -15 * scall);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 211, 131, 0.76)';
    ctx.beginPath();
    ctx.arc(0, 1, 2.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // Central ice-crystal altar.
  fillRoundRect(ctx, -27, -16, 54, 17, 5, '#8eadbb');
  fillRoundRect(ctx, -21, -24, 42, 11, 4, '#bfd3d8');
  const crystalPoints = [[-13, -24], [-16, -58], [-5, -82], [0, -108], [7, -80], [15, -56], [12, -24]];
  ctx.beginPath();
  crystalPoints.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.closePath();
  const cg = ctx.createLinearGradient(-16, -90, 16, -25);
  cg.addColorStop(0, '#d8f1f3');
  cg.addColorStop(0.48, '#84bfd3');
  cg.addColorStop(1, '#3f7897');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = '#39647c';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.36)';
  ctx.beginPath();
  ctx.moveTo(-2, -102);
  ctx.lineTo(-12, -58);
  ctx.lineTo(-7, -28);
  ctx.lineTo(-1, -34);
  ctx.lineTo(-4, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(50, 101, 132, 0.36)';
  ctx.beginPath();
  ctx.moveTo(4, -96);
  ctx.lineTo(12, -57);
  ctx.lineTo(9, -27);
  ctx.lineTo(4, -30);
  ctx.closePath();
  ctx.fill();
  // Brazier bowl and flame.
  fillRoundRect(ctx, -17, -37, 34, 12, 5, '#b77b3f');
  fillRoundRect(ctx, -20, -39, 40, 6, 3, '#e3a858');
  if (lit) {
    drawGlow(ctx, 0, -54, 42, '#ffd36b', 0.32 + 0.05 * Math.sin(time * 6));
    drawFlame(ctx, 0, -53, 25, time, 1, '#ffd36b');
    drawFlame(ctx, -10, -47, 12, time + 1, 0.9, '#ffae62');
    drawFlame(ctx, 11, -46, 11, time + 2, 0.9, '#ffae62');
  } else {
    drawGlow(ctx, 0, -52, 28, '#b6e3f0', 0.25);
    drawShardShape(ctx, 0, -55, 13, '#aadbe8', time);
  }
  // Icicles and snow drifts.
  ellipseFill(ctx, -36, 7, 16, 6, '#f2f6f1');
  ellipseFill(ctx, 38, 8, 15, 5.5, '#e6efec');
  ctx.restore();
}

function drawRuinBrazier(ctx, prop, info) {
  const time = info.time ?? 0;
  const scale = prop.scale ?? 1;
  const lit = isLit(info, 'ruins');
  soft(ctx, prop, info, 56 * scale, 19 * scale, 1.0);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Sandstone steps.
  fillRoundRect(ctx, -46, -8, 92, 15, 4, '#a8734a');
  fillRoundRect(ctx, -37, -17, 74, 13, 4, '#c08c58');
  fillRoundRect(ctx, -29, -25, 58, 11, 4, '#d8a56c');
  // Broken back arches.
  ctx.strokeStyle = '#9e6c47';
  ctx.lineWidth = 12;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(-42, -17);
  ctx.lineTo(-42, -76);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(42, -17);
  ctx.lineTo(42, -62);
  ctx.stroke();
  ctx.strokeStyle = '#bb8555';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-42, -17);
  ctx.lineTo(-42, -75);
  ctx.moveTo(42, -17);
  ctx.lineTo(42, -61);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-42, -80);
  ctx.quadraticCurveTo(-25, -104, 0, -104);
  ctx.strokeStyle = '#b17c50';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(250, 209, 146, 0.48)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-39, -18);
  ctx.lineTo(-39, -74);
  ctx.moveTo(39, -18);
  ctx.lineTo(39, -59);
  ctx.moveTo(-40, -82);
  ctx.quadraticCurveTo(-24, -101, -3, -102);
  ctx.stroke();
  // Central bronze brazier on stone drum.
  fillRoundRect(ctx, -24, -42, 48, 20, 5, '#8f6848');
  fillRoundRect(ctx, -20, -47, 40, 11, 5, '#b47b47');
  ctx.fillStyle = '#e0a457';
  ctx.beginPath();
  ctx.ellipse(0, -49, 25, 10, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#6d4d33';
  ctx.beginPath();
  ctx.ellipse(0, -49, 20, 7.2, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 212, 140, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -50, 23, 8.5, 0, Math.PI, TAU);
  ctx.stroke();
  if (lit) {
    drawGlow(ctx, 0, -70, 44, '#ffc66b', 0.34 + 0.05 * Math.sin(time * 5.3));
    drawFlame(ctx, 0, -68, 27, time, 1, '#ffc766');
    drawFlame(ctx, -11, -58, 13, time + 0.8, 0.9, '#f08a4c');
    drawFlame(ctx, 12, -57, 12, time + 1.7, 0.9, '#f08a4c');
  } else {
    drawGlow(ctx, 0, -60, 28, '#ffc66b', 0.15);
    ctx.fillStyle = '#7e4d36';
    ctx.beginPath();
    ctx.ellipse(0, -57, 8, 4, 0, 0, TAU);
    ctx.fill();
  }
  // Fallen blocks and glyphs.
  fillRoundRect(ctx, 26, -12, 22, 11, 3, '#b98352');
  fillRoundRect(ctx, -50, -8, 16, 10, 3, '#a77249');
  ctx.strokeStyle = 'rgba(91, 57, 34, 0.48)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16, -34);
  ctx.lineTo(-8, -38);
  ctx.lineTo(-3, -33);
  ctx.lineTo(5, -37);
  ctx.lineTo(13, -33);
  ctx.stroke();
  ctx.restore();
}

function drawMistpineHeart(ctx, prop, info) {
  const time = info.time ?? 0;
  const scale = prop.scale ?? 1.2;
  const lit = isLit(info, 'mistpine') || true;
  soft(ctx, prop, info, 68 * scale, 25 * scale, 1.15);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  const sway = Math.sin(time * 0.7) * 0.018;
  // Roots and carved trunk.
  ctx.fillStyle = '#4a3528';
  ctx.beginPath();
  ctx.moveTo(-27, 2);
  ctx.quadraticCurveTo(-18, -7, -14, -20);
  ctx.lineTo(-17, -76);
  ctx.quadraticCurveTo(-48, -88, -57, -108);
  ctx.strokeStyle = '#4a3528';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(25, 2);
  ctx.quadraticCurveTo(17, -8, 14, -22);
  ctx.lineTo(16, -76);
  ctx.quadraticCurveTo(45, -88, 55, -104);
  ctx.stroke();
  ctx.fillStyle = '#5c4231';
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.quadraticCurveTo(-14, -28, -17, -74);
  ctx.lineTo(16, -74);
  ctx.quadraticCurveTo(14, -30, 22, 0);
  ctx.quadraticCurveTo(11, 6, 0, 2);
  ctx.quadraticCurveTo(-10, 7, -22, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(219, 177, 111, 0.25)';
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.quadraticCurveTo(-10, -31, -11, -70);
  ctx.lineTo(-4, -70);
  ctx.quadraticCurveTo(-4, -30, -8, -3);
  ctx.closePath();
  ctx.fill();
  // Spiral lantern rune in the bark.
  ctx.strokeStyle = '#f0c56b';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  for (let i = 0; i < 22; i++) {
    const a = i * 0.48;
    const r = 1 + i * 0.42;
    const x = Math.cos(a) * r * 0.72;
    const y = -37 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Layered ancient canopy.
  ctx.save();
  ctx.translate(0, -78);
  ctx.rotate(sway);
  const darkLeaves = ['#234e43', '#2f6450', '#3c7858', '#4c8a60'];
  const blobs = [[-42, -18, 30], [-18, -39, 35], [20, -41, 37], [47, -17, 31], [0, -68, 36], [30, -67, 29], [-33, -57, 29]];
  ctx.fillStyle = darkLeaves[0];
  for (const [x, y, r] of blobs) {
    ctx.beginPath();
    ctx.arc(x, y + 7, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = darkLeaves[1];
  for (const [x, y, r] of blobs) {
    ctx.beginPath();
    ctx.arc(x - 3, y - 2, r * 0.92, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = darkLeaves[2];
  for (const [x, y, r] of blobs) {
    ctx.beginPath();
    ctx.arc(x - 7, y - 9, r * 0.63, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(146, 180, 112, 0.7)';
  for (let i = 0; i < 13; i++) {
    const [x, y, r] = blobs[i % blobs.length];
    ctx.beginPath();
    ctx.ellipse(x - 12 + (i % 3) * 6, y - 14 - (i % 4) * 3, r * 0.25, r * 0.15, -0.5, 0, TAU);
    ctx.fill();
  }
  // Hanging golden seed lanterns and moss strands.
  for (let i = 0; i < 7; i++) {
    const hx = -46 + i * 15;
    const hy = -4 + (i % 3) * 9;
    ctx.strokeStyle = 'rgba(77, 112, 74, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx, -18);
    ctx.quadraticCurveTo(hx + 3, hy - 12, hx, hy);
    ctx.stroke();
    drawGlow(ctx, hx, hy + 4, 13, '#ffd16b', 0.35 + 0.12 * Math.sin(time * 2 + i));
    ctx.fillStyle = '#ffd16b';
    ctx.beginPath();
    ctx.arc(hx, hy + 4, 3.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // Mushroom rings and little lanterns around the roots.
  for (const [mx, my, color] of [[-27, 2, '#f5cf71'], [26, 4, '#f5cf71'], [-17, 8, '#ff9a7d'], [19, 10, '#f5cf71']]) {
    ctx.strokeStyle = '#efe2bd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx, my - 7);
    ctx.stroke();
    ellipseFill(ctx, mx, my - 8, 5.2, 3.1, '#e8745b');
    ctx.fillStyle = '#fff1c1';
    ctx.beginPath();
    ctx.arc(mx - 1.5, my - 9, 1.1, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawPeak(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  const time = info.time ?? 0;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Long blue shadow cast across the snowfield.
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#29485f';
  ctx.beginPath();
  ctx.moveTo(70, 4);
  ctx.lineTo(265, 25);
  ctx.lineTo(190, 52);
  ctx.lineTo(22, 24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Main mountain mass.
  const shapes = [
    [[-190, 10], [-147, -68], [-108, -54], [-66, -122], [-30, -104], [-4, -216], [29, -150], [57, -168], [101, -83], [145, -54], [184, 10]],
    [[-178, 10], [-128, -46], [-92, -96], [-48, -122], [-15, -184], [19, -132], [47, -152], [88, -76], [134, -68], [174, 10]],
    [[-184, 10], [-137, -78], [-96, -68], [-58, -141], [-24, -121], [4, -204], [36, -142], [69, -160], [112, -72], [152, -44], [178, 10]],
  ];
  const pts = shapes[variant % shapes.length];
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.closePath();
  const rock = ctx.createLinearGradient(-100, -180, 100, 20);
  if (variant % 2 === 0) {
    rock.addColorStop(0, '#9bb4bf');
    rock.addColorStop(0.42, '#6f8fa2');
    rock.addColorStop(1, '#405d76');
  } else {
    rock.addColorStop(0, '#aac2ca');
    rock.addColorStop(0.45, '#7897a8');
    rock.addColorStop(1, '#45637b');
  }
  ctx.fillStyle = rock;
  ctx.fill();
  ctx.strokeStyle = 'rgba(41, 70, 93, 0.64)';
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Shadowed eastern facets.
  ctx.fillStyle = 'rgba(35, 63, 86, 0.54)';
  ctx.beginPath();
  ctx.moveTo(-4, -205);
  ctx.lineTo(29, -146);
  ctx.lineTo(56, -163);
  ctx.lineTo(96, -82);
  ctx.lineTo(140, -50);
  ctx.lineTo(172, 8);
  ctx.lineTo(12, 8);
  ctx.lineTo(22, -104);
  ctx.lineTo(5, -143);
  ctx.closePath();
  ctx.fill();
  // Snow cap with long gullies.
  ctx.fillStyle = '#edf4f0';
  ctx.beginPath();
  ctx.moveTo(-4, -215);
  ctx.lineTo(-41, -126);
  ctx.lineTo(-67, -122);
  ctx.lineTo(-52, -99);
  ctx.lineTo(-26, -112);
  ctx.lineTo(-11, -88);
  ctx.lineTo(7, -123);
  ctx.lineTo(23, -119);
  ctx.lineTo(36, -145);
  ctx.lineTo(56, -166);
  ctx.lineTo(38, -114);
  ctx.lineTo(17, -106);
  ctx.lineTo(7, -74);
  ctx.lineTo(-12, -124);
  ctx.lineTo(-35, -144);
  ctx.lineTo(-19, -175);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(169, 200, 213, 0.62)';
  ctx.beginPath();
  ctx.moveTo(-4, -210);
  ctx.lineTo(-27, -154);
  ctx.lineTo(-10, -160);
  ctx.lineTo(4, -132);
  ctx.lineTo(16, -151);
  ctx.lineTo(31, -144);
  ctx.lineTo(42, -116);
  ctx.lineTo(52, -158);
  ctx.lineTo(37, -143);
  ctx.lineTo(26, -116);
  ctx.lineTo(10, -100);
  ctx.lineTo(8, -131);
  ctx.lineTo(-6, -146);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 248, 226, 0.78)';
  ctx.beginPath();
  ctx.moveTo(-4, -215);
  ctx.lineTo(-35, -141);
  ctx.lineTo(-16, -170);
  ctx.lineTo(-7, -148);
  ctx.lineTo(0, -185);
  ctx.lineTo(17, -147);
  ctx.lineTo(26, -124);
  ctx.lineTo(37, -143);
  ctx.lineTo(56, -166);
  ctx.closePath();
  ctx.fill();
  // Rock strata cracks.
  ctx.strokeStyle = 'rgba(37, 65, 87, 0.42)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-108, -49);
  ctx.lineTo(-78, -66);
  ctx.lineTo(-52, -58);
  ctx.moveTo(-59, -121);
  ctx.lineTo(-37, -98);
  ctx.lineTo(-21, -103);
  ctx.moveTo(61, -168);
  ctx.lineTo(79, -125);
  ctx.lineTo(96, -116);
  ctx.moveTo(118, -72);
  ctx.lineTo(130, -45);
  ctx.stroke();
  // Tiny wind-blown snow wisps at the peak.
  ctx.strokeStyle = `rgba(255, 250, 237, ${0.28 + 0.1 * Math.sin(time * 1.4 + prop.seed)})`;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-48, -193);
  ctx.quadraticCurveTo(-67, -197, -80, -188);
  ctx.moveTo(30, -178);
  ctx.quadraticCurveTo(50, -183, 68, -176);
  ctx.stroke();
  ctx.restore();
}

function drawCliff(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  const snow = variant === 1;
  const sand = variant === 3;
  soft(ctx, prop, info, 66 * scale, 20 * scale, 0.9);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  const base = sand ? '#aa7047' : snow ? '#738d9f' : '#7e867a';
  const light = sand ? '#d9a36c' : snow ? '#b9ced5' : '#b8b39e';
  const dark = sand ? '#754a36' : snow ? '#48677f' : '#545f5b';
  ctx.beginPath();
  ctx.moveTo(-76, 4);
  ctx.lineTo(-64, -34);
  ctx.lineTo(-38, -46);
  ctx.lineTo(-26, -80);
  ctx.lineTo(-4, -69);
  ctx.lineTo(16, -96);
  ctx.lineTo(43, -66);
  ctx.lineTo(66, -42);
  ctx.lineTo(78, 4);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-70, -80, 70, 0);
  grad.addColorStop(0, light);
  grad.addColorStop(0.45, base);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = col(dark, -0.12);
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Strata bands.
  ctx.strokeStyle = sand ? 'rgba(87, 48, 31, 0.48)' : snow ? 'rgba(45, 76, 102, 0.45)' : 'rgba(48, 59, 54, 0.42)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    const y = -18 - i * 22;
    ctx.beginPath();
    ctx.moveTo(-64 + i * 12, y);
    ctx.quadraticCurveTo(-20, y - 7, 16, y - 1);
    ctx.quadraticCurveTo(42, y + 5, 64 - i * 8, y - 2);
    ctx.stroke();
  }
  ctx.fillStyle = sand ? 'rgba(245, 202, 137, 0.36)' : 'rgba(255, 249, 231, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-63, -33);
  ctx.lineTo(-38, -45);
  ctx.lineTo(-26, -78);
  ctx.lineTo(-16, -72);
  ctx.lineTo(-28, -40);
  ctx.lineTo(-54, -28);
  ctx.closePath();
  ctx.fill();
  if (snow) {
    ctx.fillStyle = '#f0f5f0';
    ctx.beginPath();
    ctx.moveTo(-42, -44);
    ctx.lineTo(-27, -80);
    ctx.lineTo(-4, -68);
    ctx.lineTo(17, -96);
    ctx.lineTo(43, -66);
    ctx.lineTo(59, -49);
    ctx.quadraticCurveTo(28, -43, 6, -56);
    ctx.quadraticCurveTo(-18, -37, -42, -44);
    ctx.fill();
  }
  ctx.restore();
}

function drawTree(ctx, prop, info) {
  const time = info.time ?? 0;
  const variant = prop.variant ?? 0;
  const scale = prop.scale ?? 1;
  const seed = prop.seed ?? 1;
  const sway = Math.sin(time * 0.85 + seed * 0.001) * 0.016 + Math.sin(time * 1.8 + seed) * 0.006;
  const shadow = info.shadow ?? { dx: 30, dy: 14, alpha: 0.24 };
  const pine = variant === 2 || variant === 6;
  const dead = variant === 5;
  const willow = variant === 4;
  const birch = variant === 3;
  const acacia = variant === 7;
  const autumn = variant === 1;

  soft(ctx, prop, info, (pine ? 34 : willow ? 41 : 36) * scale, (pine ? 15 : 17) * scale, 0.92);

  const trunkColor = dead ? '#4d443b' : birch ? '#e7dfcb' : acacia ? '#73503a' : '#60442f';
  const trunkLight = dead ? '#726659' : birch ? '#f6efdc' : '#8e6541';
  const leafDark = variant === 6 ? '#3f6f73' : dead ? null : autumn ? '#9b4b32' : birch ? '#6e9a5c' : acacia ? '#72834d' : willow ? '#557a55' : '#32634c';
  const leafMid = variant === 6 ? '#6c999b' : dead ? null : autumn ? '#d4753c' : birch ? '#a2bd6b' : acacia ? '#a3a45c' : willow ? '#7b9c62' : '#4f8757';
  const leafLight = variant === 6 ? '#d9e8e2' : dead ? null : autumn ? '#f1b052' : birch ? '#d2d88e' : acacia ? '#d4c278' : willow ? '#a7b575' : '#86ad67';

  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);

  if (pine) {
    // Trunk and stacked triangular boughs.
    ctx.fillStyle = trunkColor;
    ctx.beginPath();
    ctx.moveTo(-7, 2);
    ctx.lineTo(-5, -58);
    ctx.lineTo(5, -58);
    ctx.lineTo(7, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = trunkLight;
    ctx.fillRect(-5, -52, 3, 50);
    const layers = variant === 6 ? 4 : 4;
    for (let layer = 0; layer < layers; layer++) {
      const y = -33 - layer * 26;
      const half = 37 - layer * 6.4;
      ctx.fillStyle = col(leafDark, layer * 0.035);
      ctx.beginPath();
      ctx.moveTo(0, y - 33);
      ctx.lineTo(half, y + 8);
      ctx.quadraticCurveTo(0, y + 2, -half, y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = col(leafMid, (layer % 2) * 0.05);
      ctx.beginPath();
      ctx.moveTo(0, y - 31);
      ctx.lineTo(half * 0.68, y + 1);
      ctx.quadraticCurveTo(half * 0.25, y - 4, 0, y - 9);
      ctx.lineTo(-half * 0.52, y + 2);
      ctx.closePath();
      ctx.fill();
      if (variant === 6) {
        ctx.fillStyle = 'rgba(244, 249, 245, 0.94)';
        ctx.beginPath();
        ctx.moveTo(0, y - 32);
        ctx.lineTo(half * 0.64, y - 2);
        ctx.quadraticCurveTo(half * 0.26, y - 7, 0, y - 12);
        ctx.quadraticCurveTo(-half * 0.24, y - 7, -half * 0.5, y + 1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,226,0.14)';
      ctx.beginPath();
      ctx.arc(-half * 0.28, y - 3, 3.5, 0, TAU);
      ctx.fill();
    }
  } else if (dead) {
    // Twisted bare trunks and branches.
    ctx.strokeStyle = trunkColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-6, 2);
    ctx.quadraticCurveTo(-11, -28, 0, -50);
    ctx.quadraticCurveTo(7, -68, 4, -88);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-3, -43);
    ctx.quadraticCurveTo(-24, -56, -30, -78);
    ctx.lineTo(-42, -90);
    ctx.moveTo(2, -55);
    ctx.quadraticCurveTo(20, -66, 25, -88);
    ctx.lineTo(37, -99);
    ctx.moveTo(4, -79);
    ctx.quadraticCurveTo(-6, -92, -14, -106);
    ctx.moveTo(20, -66);
    ctx.lineTo(35, -68);
    ctx.moveTo(-24, -58);
    ctx.lineTo(-37, -58);
    ctx.stroke();
    ctx.strokeStyle = trunkLight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.quadraticCurveTo(-11, -29, 0, -50);
    ctx.moveTo(-10, -46);
    ctx.quadraticCurveTo(-24, -58, -30, -78);
    ctx.stroke();
    // Moss whiskers.
    ctx.strokeStyle = 'rgba(106, 137, 86, 0.78)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const mx = -35 + i * 16;
      ctx.beginPath();
      ctx.moveTo(mx, -66 - (i % 2) * 12);
      ctx.quadraticCurveTo(mx + 3, -52, mx - 1, -41);
      ctx.stroke();
    }
    ellipseFill(ctx, -22, 2, 25, 6, 'rgba(69, 100, 68, 0.62)');
  } else {
    // Broadleaf / birch / willow / acacia trunks.
    ctx.fillStyle = trunkColor;
    const lean = willow ? -8 : acacia ? 5 : 0;
    ctx.beginPath();
    ctx.moveTo(-8, 3);
    ctx.quadraticCurveTo(-7 + lean * 0.15, -25, -5 + lean * 0.55, -53);
    ctx.lineTo(5 + lean * 0.55, -53);
    ctx.quadraticCurveTo(8 + lean * 0.1, -24, 9, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = trunkLight;
    ctx.beginPath();
    ctx.moveTo(-5, 1);
    ctx.quadraticCurveTo(-4, -25, -2 + lean * 0.5, -50);
    ctx.lineTo(1 + lean * 0.5, -50);
    ctx.quadraticCurveTo(0, -24, 1, 1);
    ctx.closePath();
    ctx.fill();
    if (birch) {
      ctx.strokeStyle = 'rgba(66, 61, 53, 0.7)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const y = -6 - i * 7;
        ctx.beginPath();
        ctx.moveTo(-5 + (i % 3) * 2, y);
        ctx.lineTo(3 + (i % 2) * 2, y - 1);
        ctx.stroke();
      }
    }
    // Upper branches.
    ctx.strokeStyle = trunkColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0 + lean * 0.5, -48);
    ctx.quadraticCurveTo(-18, -59, -26, -74);
    ctx.moveTo(2 + lean * 0.5, -50);
    ctx.quadraticCurveTo(18, -62, 27, -79);
    ctx.stroke();

    // Billowing canopy, gently swaying.
    ctx.save();
    ctx.translate(lean * 0.65, -76);
    ctx.rotate(sway);
    const jitter = (hash2(seed, 13, 7) - 0.5) * 8;
    const blobs = acacia
      ? [[-40, 17, 24], [-20, 3, 27], [8, -2, 30], [34, 8, 27], [48, 21, 21], [8, 22, 27], [-22, 25, 23]]
      : willow
        ? [[-34, -4, 27], [-8, -21, 31], [27, -12, 29], [38, 8, 24], [5, 3, 33], [-27, 14, 26]]
        : [[-30, 0, 26], [-8 + jitter, -21, 31], [24, -14, 30], [36, 7, 24], [10, 7, 34], [-17, 12, 28]];
    ctx.fillStyle = leafDark;
    for (const [x, y, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x + 2, y + 8, r, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = leafMid;
    for (const [x, y, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x - 2, y - 1, r * 0.93, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = leafLight;
    for (let i = 0; i < blobs.length; i++) {
      const [x, y, r] = blobs[i];
      ctx.beginPath();
      ctx.ellipse(x - r * 0.22, y - r * 0.28, r * 0.55, r * 0.4, -0.5 + (i % 3) * 0.2, 0, TAU);
      ctx.fill();
    }
    // Dappled leaf clusters and fruit.
    for (let i = 0; i < 10; i++) {
      const bx = -38 + ((i * 37 + seed) % 82);
      const by = -28 + ((i * 19 + seed) % 44);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 244, 184, 0.36)' : 'rgba(34, 82, 61, 0.26)';
      ctx.beginPath();
      ctx.ellipse(bx, by, 4.5, 2.6, i * 0.7, 0, TAU);
      ctx.fill();
    }
    if (autumn || variant === 0) {
      for (let i = 0; i < 8; i++) {
        const fx = -33 + ((i * 29 + seed) % 70);
        const fy = -26 + ((i * 17 + seed) % 42);
        ctx.fillStyle = autumn ? '#ffe28b' : '#f5c965';
        ctx.beginPath();
        ctx.arc(fx, fy, 2 + (i % 2), 0, TAU);
        ctx.fill();
      }
    }
    if (willow) {
      ctx.strokeStyle = 'rgba(115, 146, 86, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const hx = -45 + i * 6;
        const len = 22 + ((i * 13 + seed) % 24);
        const sw = Math.sin(time * 1.2 + i * 0.7 + seed) * 3;
        ctx.beginPath();
        ctx.moveTo(hx, 7 + (i % 3) * 4);
        ctx.quadraticCurveTo(hx + sw * 0.6, 7 + len * 0.55, hx + sw, 8 + len);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawRock(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  const snow = variant === 1;
  const sand = variant === 2 || variant === 3;
  soft(ctx, prop, info, 23 * scale, 9 * scale, 0.72);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  const base = sand ? '#a7734a' : snow ? '#839ba5' : '#838b80';
  const light = sand ? '#d7a06b' : snow ? '#c0d2d6' : '#bdb8a2';
  const dark = sand ? '#73503d' : snow ? '#536f85' : '#58635b';
  ctx.beginPath();
  ctx.moveTo(-22, 2);
  ctx.lineTo(-17, -13);
  ctx.lineTo(-7, -20);
  ctx.lineTo(6, -18);
  ctx.lineTo(15, -9);
  ctx.lineTo(23, 2);
  ctx.closePath();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(-18, -11);
  ctx.lineTo(-7, -19);
  ctx.lineTo(4, -16);
  ctx.lineTo(-5, -7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(6, -17);
  ctx.lineTo(15, -8);
  ctx.lineTo(22, 2);
  ctx.lineTo(6, 2);
  ctx.lineTo(1, -8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(45, 55, 52, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (snow) {
    ctx.fillStyle = '#f0f5f1';
    ctx.beginPath();
    ctx.moveTo(-17, -12);
    ctx.quadraticCurveTo(-8, -22, 6, -18);
    ctx.quadraticCurveTo(0, -13, -7, -14);
    ctx.quadraticCurveTo(-12, -10, -17, -12);
    ctx.fill();
  } else if (!sand) {
    ellipseFill(ctx, -13, -4, 8, 3.4, 'rgba(102, 137, 85, 0.68)');
    ellipseFill(ctx, 9, -2, 6, 2.5, 'rgba(96, 129, 83, 0.54)');
  }
  ctx.restore();
}

function drawBush(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  const time = info.time ?? 0;
  soft(ctx, prop, info, 20 * scale, 7 * scale, 0.6);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  const colors = variant === 1
    ? ['#7b5437', '#d28a43', '#efb75a']
    : variant === 2
      ? ['#394f41', '#63875e', '#8ea26e']
      : variant === 3
        ? ['#6c6042', '#a38f56', '#c8b270']
        : ['#345f47', '#578758', '#8eae6a'];
  const wobble = Math.sin(time * 1.3 + prop.seed) * 0.03;
  ctx.rotate(wobble);
  const blobs = [[-12, -8, 10], [-2, -15, 12], [12, -10, 11], [3, -5, 13], [18, -3, 8]];
  ctx.fillStyle = colors[0];
  for (const [x, y, r] of blobs) {
    ctx.beginPath();
    ctx.arc(x, y + 4, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = colors[1];
  for (const [x, y, r] of blobs) {
    ctx.beginPath();
    ctx.arc(x - 1, y, r * 0.9, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = colors[2];
  for (const [x, y, r] of blobs.slice(0, 4)) {
    ctx.beginPath();
    ctx.ellipse(x - 3, y - 4, r * 0.45, r * 0.28, -0.5, 0, TAU);
    ctx.fill();
  }
  if (variant !== 3) {
    ctx.fillStyle = '#f2c96e';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-10 + i * 8, -10 - (i % 2) * 5, 1.8, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawLamp(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  const glow = variant === 1 ? '#dbec8c' : variant === 2 ? '#b6e4f1' : '#ffd36b';
  const sway = Math.sin((info.time ?? 0) * 1.25 + prop.x * 0.01) * 0.035;
  soft(ctx, prop, info, 12 * scale, 5 * scale, 0.55);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#6a4b31';
  ctx.beginPath();
  ctx.ellipse(0, 1, 9, 4, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = variant === 2 ? '#5d707d' : '#63472f';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -39);
  ctx.quadraticCurveTo(0, -57, 13, -58);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(235, 194, 126, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-1, -2);
  ctx.lineTo(-1, -38);
  ctx.quadraticCurveTo(-1, -55, 11, -57);
  ctx.stroke();
  ctx.save();
  ctx.translate(13, -58);
  ctx.rotate(sway);
  ctx.strokeStyle = '#64472f';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.lineTo(0, 7);
  ctx.stroke();
  drawGlow(ctx, 0, 18, 25, glow, 0.25);
  fillRoundRect(ctx, -6.5, 7, 13, 18, 4, variant === 2 ? '#667f8d' : '#8c5a2e');
  fillRoundRect(ctx, -4.5, 9, 9, 14, 3, glow);
  fillRoundRect(ctx, -2.6, 11, 5.2, 5, 2, '#fffbe7');
  fillRoundRect(ctx, -7.5, 5, 15, 3.6, 2, '#6d492d');
  fillRoundRect(ctx, -7, 24, 14, 3.6, 2, '#6d492d');
  ctx.restore();
  // A tiny flower or snow tuft at the foot.
  if (variant === 1) {
    ctx.strokeStyle = '#537b58';
    ctx.lineWidth = 1.7;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-8 - i * 2, 1);
      ctx.quadraticCurveTo(-10 - i * 2, -7, -13 - i * 2, -11);
      ctx.stroke();
    }
  } else if (variant === 2) {
    ellipseFill(ctx, -6, 1, 10, 4, '#eef4ef');
  }
  ctx.restore();
}

function drawSign(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const label = String(prop.label ?? 'LANTERN VALE');
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate((prop.rot ?? 0) * 0.38);
  ctx.scale(scale, scale);
  soft(ctx, { x: 0, y: 2 }, info, 17, 5, 0.5);
  ctx.strokeStyle = '#63452e';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -62);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(228, 187, 121, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-1.5, -2);
  ctx.lineTo(-1.5, -59);
  ctx.stroke();
  ctx.fillStyle = '#5a3e2b';
  ctx.beginPath();
  ctx.ellipse(0, 1, 8, 3.2, 0, 0, TAU);
  ctx.fill();
  // Arrow board.
  const textW = measureText(ctx, label, 800, 11.4, FONT_SANS);
  const bw = textW + 28;
  const bh = 24;
  const bx = -12;
  const by = -84;
  ctx.save();
  ctx.shadowColor = 'rgba(8, 22, 23, 0.28)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + bw - 12, by);
  ctx.lineTo(bx + bw, by + bh / 2);
  ctx.lineTo(bx + bw - 12, by + bh);
  ctx.lineTo(bx, by + bh);
  ctx.lineTo(bx + 7, by + bh / 2);
  ctx.closePath();
  ctx.fillStyle = '#f0daa8';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#745035';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(bx + 6, by + 3.2);
  ctx.lineTo(bx + bw - 14, by + 3.2);
  ctx.stroke();
  drawText(ctx, label, bx + bw * 0.48, by + bh / 2 + 0.8, {
    size: 11.4, weight: 800, family: FONT_SANS, fill: '#453324', align: 'center', baseline: 'middle',
  });
  ctx.restore();
  ctx.restore();
}

function drawFence(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(prop.rot ?? 0);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(28, 39, 30, 0.24)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-22, 5);
  ctx.lineTo(24, 5);
  ctx.stroke();
  ctx.fillStyle = '#6c4c35';
  for (const px of [-20, 0, 20]) {
    fillRoundRect(ctx, px - 3, -25, 6, 29, 2, '#745137');
    ctx.fillStyle = 'rgba(238, 201, 139, 0.38)';
    ctx.fillRect(px - 2, -23, 2, 23);
    ctx.fillStyle = '#6c4c35';
  }
  ctx.strokeStyle = '#8a603e';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-23, -17);
  ctx.lineTo(23, -17);
  ctx.moveTo(-23, -6);
  ctx.lineTo(23, -6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240, 205, 146, 0.4)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-22, -18.2);
  ctx.lineTo(22, -18.2);
  ctx.stroke();
  ctx.restore();
}

function drawMarketStall(ctx, prop, info) {
  const colors = prop.colors ?? ['#c65f43', '#f6e6bd'];
  const scale = prop.scale ?? 1;
  const time = info.time ?? 0;
  soft(ctx, prop, info, 40 * scale, 14 * scale, 0.9);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Back posts and counter.
  ctx.strokeStyle = '#60432f';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.lineTo(-30, -54);
  ctx.moveTo(30, 0);
  ctx.lineTo(30, -54);
  ctx.stroke();
  fillRoundRect(ctx, -35, -24, 70, 29, 4, '#9d6f46');
  fillRoundRect(ctx, -35, -30, 70, 9, 3, '#e8d1a1');
  ctx.strokeStyle = 'rgba(83, 56, 35, 0.48)';
  ctx.lineWidth = 1.5;
  for (let x = -25; x < 30; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, -21);
    ctx.lineTo(x, 3);
    ctx.stroke();
  }
  // Goods: apples, loaves, bottles and pumpkins.
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = ['#de5d49', '#f0bd59', '#6aa594', '#e59a45'][i];
    ctx.beginPath();
    ctx.arc(-25 + i * 7.4, -27.5, 3.5, 0, TAU);
    ctx.fill();
  }
  ellipseFill(ctx, 7, -27, 8, 5, '#d9974e');
  ctx.strokeStyle = 'rgba(255, 230, 172, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(1, -29);
  ctx.quadraticCurveTo(7, -33, 13, -29);
  ctx.stroke();
  for (let i = 0; i < 2; i++) {
    fillRoundRect(ctx, 20 + i * 7, -33, 5, 11, 2, i === 0 ? '#5f9f8e' : '#e0a04d');
    ctx.fillStyle = '#f4e3b4';
    ctx.fillRect(21 + i * 7, -35, 3, 3);
  }
  // Scalloped striped awning.
  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.moveTo(-39, -53);
  ctx.lineTo(-31, -72);
  ctx.lineTo(31, -72);
  ctx.lineTo(39, -53);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const x0 = -39 + i * 9.75;
    const x1 = x0 + 9.75;
    ctx.fillStyle = i % 2 === 0 ? colors[0] : colors[1];
    ctx.beginPath();
    ctx.moveTo(lerp(-39, -31, (x0 + 39) / 78), -72);
    ctx.lineTo(lerp(-39, -31, (x1 + 39) / 78), -72);
    ctx.lineTo(x1, -53);
    ctx.lineTo(x0, -53);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x0, -53);
    ctx.lineTo(x1, -53);
    ctx.quadraticCurveTo((x0 + x1) / 2, -46, x0, -53);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(73, 48, 32, 0.68)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-39, -53);
  ctx.lineTo(-31, -72);
  ctx.lineTo(31, -72);
  ctx.lineTo(39, -53);
  ctx.closePath();
  ctx.stroke();
  // Hanging lanterns.
  for (const sx of [-30, 30]) {
    const lx = sx + (sx < 0 ? 5 : -5);
    const sway = Math.sin(time * 1.6 + sx) * 1.3;
    ctx.strokeStyle = '#5d402c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, -53);
    ctx.lineTo(lx + sway, -43);
    ctx.stroke();
    drawGlow(ctx, lx + sway, -37, 16, '#ffd36b', 0.26);
    fillRoundRect(ctx, lx - 4 + sway, -44, 8, 11, 3, '#ffd36e');
    ctx.fillStyle = '#85562f';
    ctx.fillRect(lx - 5 + sway, -46, 10, 2.6);
  }
  // Crate beside the stall.
  fillRoundRect(ctx, -52, -10, 18, 15, 3, '#a67849');
  ctx.strokeStyle = '#65472e';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-50, -8, 14, 11);
  ctx.restore();
}

function drawHarborBell(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const time = info.time ?? 0;
  const order = prop.order ?? 0;
  const sway = Math.sin(time * 1.15 + order * 1.7) * 0.025;
  soft(ctx, prop, info, 28 * scale, 10 * scale, 0.72);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // Timber frame.
  ctx.strokeStyle = '#5f412d';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(-20, -59);
  ctx.lineTo(20, -59);
  ctx.lineTo(20, 0);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-26, -62);
  ctx.lineTo(0, -76);
  ctx.lineTo(26, -62);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(230, 190, 120, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-21, -2);
  ctx.lineTo(-21, -58);
  ctx.moveTo(19, -2);
  ctx.lineTo(19, -58);
  ctx.stroke();
  ctx.strokeStyle = '#4b3426';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-22, -12);
  ctx.lineTo(22, -12);
  ctx.stroke();
  // Swinging bronze bell.
  ctx.save();
  ctx.translate(0, -58);
  ctx.rotate(sway);
  ctx.strokeStyle = '#5e442e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-15, 28);
  ctx.quadraticCurveTo(-12, 5, 0, 4);
  ctx.quadraticCurveTo(12, 5, 15, 28);
  ctx.quadraticCurveTo(19, 32, 20, 36);
  ctx.lineTo(-20, 36);
  ctx.quadraticCurveTo(-18, 31, -15, 28);
  ctx.closePath();
  const bg = ctx.createLinearGradient(-18, 8, 18, 34);
  bg.addColorStop(0, '#f6d47a');
  bg.addColorStop(0.4, '#c88d3d');
  bg.addColorStop(1, '#875327');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#6f4625';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = '#ffe9a5';
  ctx.beginPath();
  ctx.ellipse(-7, 14, 3, 8, -0.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#8a5b2e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-13, 26);
  ctx.quadraticCurveTo(0, 30, 14, 26);
  ctx.stroke();
  ctx.fillStyle = '#6e4828';
  ctx.beginPath();
  ctx.arc(0, 38, 4.2, 0, TAU);
  ctx.fill();
  ctx.restore();
  // Number plaque on the crossbar.
  fillRoundRect(ctx, -9, -19, 18, 15, 4, '#f0dbae');
  strokeRoundRect(ctx, -9, -19, 18, 15, 4, '#6e4d31', 1.8);
  drawText(ctx, String(order + 1), 0, -10.8, { size: 11, weight: 800, family: FONT_SERIF, fill: '#4d3523', align: 'center', baseline: 'middle' });
  ctx.restore();
}

function drawWaystation(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const time = info.time ?? 0;
  const colors = [['#ef7958', '#f6d788'], ['#5fb5a8', '#f6d788'], ['#e9b958', '#c45e43']][prop.variant % 3];
  soft(ctx, prop, info, 19 * scale, 6 * scale, 0.52);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#60432c';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -104);
  ctx.stroke();
  ctx.fillStyle = '#6b4b31';
  ctx.beginPath();
  ctx.ellipse(0, 1, 9, 3.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f0c55f';
  ctx.beginPath();
  ctx.arc(0, -107, 3.8, 0, TAU);
  ctx.fill();
  const wave = Math.sin(time * 5.8 + prop.seed) * 3.4;
  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.moveTo(2, -101);
  ctx.quadraticCurveTo(20, -108 + wave, 38, -98 + wave);
  ctx.quadraticCurveTo(25, -93 + wave * 0.5, 32, -84 + wave);
  ctx.quadraticCurveTo(16, -83, 2, -88);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colors[1];
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(3, -96);
  ctx.quadraticCurveTo(17, -99 + wave * 0.6, 32, -93 + wave * 0.8);
  ctx.stroke();
  // Small crate and board.
  fillRoundRect(ctx, -20, -10, 19, 13, 3, '#9f7246');
  ctx.strokeStyle = '#61442d';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-18, -8, 15, 9);
  fillRoundRect(ctx, -26, -42, 34, 17, 4, '#f0daaa');
  strokeRoundRect(ctx, -26, -42, 34, 17, 4, '#765235', 1.8);
  drawText(ctx, 'CART', -9, -33.2, { size: 8.2, weight: 800, fill: '#4c3626', align: 'center', baseline: 'middle' });
  ctx.restore();
}

function drawHive(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const time = info.time ?? 0;
  soft(ctx, prop, info, 14 * scale, 5 * scale, 0.48);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  fillRoundRect(ctx, -13, -4, 26, 6, 2, '#7a5837');
  fillRoundRect(ctx, -11, -13, 22, 11, 3, '#d8a946');
  fillRoundRect(ctx, -10, -24, 20, 12, 3, '#ecc05c');
  fillRoundRect(ctx, -8, -34, 16, 11, 4, '#f2cf70');
  ctx.fillStyle = '#8b5b2d';
  ctx.beginPath();
  ctx.arc(0, -30, 3.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(102, 69, 33, 0.52)';
  ctx.lineWidth = 1.3;
  for (const y of [-8, -19, -30]) {
    ctx.beginPath();
    ctx.moveTo(-10, y);
    ctx.lineTo(10, y);
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const a = time * (1.5 + i * 0.2) + i * 1.8 + prop.seed;
    const bx = Math.cos(a) * (16 + i * 3);
    const by = -24 + Math.sin(a * 1.3) * 13;
    ctx.fillStyle = '#3c3426';
    ctx.beginPath();
    ctx.arc(bx, by, 1.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 246, 196, 0.68)';
    ctx.beginPath();
    ctx.ellipse(bx + (Math.cos(a) > 0 ? 1.2 : -1.2), by - 1.3, 1.3, 0.8, 0.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawRuinColumn(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  soft(ctx, prop, info, 19 * scale, 6 * scale, 0.58);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(variant === 1 ? 0.05 : variant === 2 ? -0.06 : 0);
  ctx.scale(scale, scale);
  fillRoundRect(ctx, -17, -7, 34, 9, 2.5, '#a36e46');
  fillRoundRect(ctx, -13, -13, 26, 7, 2.5, '#c08956');
  const h = 58 + (variant % 3) * 11;
  fillRoundRect(ctx, -10, -h, 20, h - 11, 3, '#bd8854');
  ctx.fillStyle = 'rgba(255, 213, 150, 0.42)';
  ctx.fillRect(-7, -h + 5, 6, h - 18);
  ctx.fillStyle = 'rgba(83, 51, 32, 0.36)';
  ctx.fillRect(3, -h + 5, 6, h - 18);
  ctx.strokeStyle = 'rgba(92, 58, 36, 0.5)';
  ctx.lineWidth = 1.4;
  for (let x = -5; x <= 5; x += 5) {
    ctx.beginPath();
    ctx.moveTo(x, -h + 5);
    ctx.lineTo(x, -13);
    ctx.stroke();
  }
  // Broken top.
  ctx.fillStyle = '#d29c64';
  ctx.beginPath();
  ctx.moveTo(-11, -h + 2);
  ctx.lineTo(-5, -h - 3);
  ctx.lineTo(2, -h + 2);
  ctx.lineTo(8, -h - 5);
  ctx.lineTo(11, -h + 3);
  ctx.lineTo(9, -h + 8);
  ctx.lineTo(-10, -h + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(88, 56, 37, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, -h * 0.56);
  ctx.lineTo(1, -h * 0.49);
  ctx.lineTo(5, -h * 0.54);
  ctx.stroke();
  ctx.restore();
}

function drawTent(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const colors = prop.colors ?? ['#c9714e', '#f1d49a'];
  soft(ctx, prop, info, 36 * scale, 13 * scale, 0.86);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  // A-frame canvas.
  ctx.beginPath();
  ctx.moveTo(-35, 2);
  ctx.lineTo(0, -66);
  ctx.lineTo(35, 2);
  ctx.closePath();
  ctx.fillStyle = colors[1];
  ctx.fill();
  ctx.strokeStyle = 'rgba(67, 45, 33, 0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.moveTo(-22, -36);
  ctx.lineTo(0, -66);
  ctx.lineTo(35, 2);
  ctx.lineTo(17, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3f342d';
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(0, -31);
  ctx.lineTo(10, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e7cf9f';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(0, -31);
  ctx.lineTo(10, 2);
  ctx.stroke();
  // Ropes and pegs.
  ctx.strokeStyle = 'rgba(231, 207, 157, 0.78)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -66);
  ctx.lineTo(-50, 5);
  ctx.moveTo(0, -66);
  ctx.lineTo(50, 5);
  ctx.stroke();
  ctx.fillStyle = '#60432d';
  ctx.fillRect(-52, 2, 8, 3);
  ctx.fillRect(44, 2, 8, 3);
  // Pennant.
  ctx.fillStyle = '#f2c55e';
  ctx.beginPath();
  ctx.moveTo(0, -66);
  ctx.lineTo(0, -82);
  ctx.lineTo(15, -76);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawReeds(ctx, prop, info) {
  const time = info.time ?? 0;
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  const stems = 7;
  for (let i = 0; i < stems; i++) {
    const baseX = -12 + i * 4;
    const h = 19 + ((i * 7 + prop.seed) % 17);
    const sway = Math.sin(time * 1.45 + i * 0.65 + prop.x * 0.02) * 4.2;
    ctx.strokeStyle = i % 3 === 0 ? '#748f5b' : i % 3 === 1 ? '#557c59' : '#9c9c61';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, 1);
    ctx.quadraticCurveTo(baseX + sway * 0.35, -h * 0.55, baseX + sway, -h);
    ctx.stroke();
    if (variant === 1 || i % 2 === 0) {
      ctx.fillStyle = i % 3 === 0 ? '#87613c' : '#6e5239';
      ctx.beginPath();
      ctx.ellipse(baseX + sway * 0.86, -h + 2, 2.7, 6.2, sway * 0.035, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawMushrooms(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const variant = prop.variant ?? 0;
  const time = info.time ?? 0;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  const caps = variant === 0 ? ['#d86a55', '#f0c56f', '#d86a55'] : variant === 1 ? ['#f3dca4', '#d8b45e', '#f3dca4'] : ['#66b6a5', '#a9e0c9', '#66b6a5'];
  for (let i = 0; i < 4; i++) {
    const mx = -9 + i * 6;
    const my = i % 2 === 0 ? 0 : 3;
    const h = 6 + (i % 3) * 2.4;
    ctx.strokeStyle = '#efe3c2';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx, my - h);
    ctx.stroke();
    ctx.fillStyle = caps[i % caps.length];
    ctx.beginPath();
    ctx.ellipse(mx, my - h, 4.8 + (i % 2), 2.8 + (i % 2) * 0.3, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 248, 220, 0.88)';
    ctx.beginPath();
    ctx.arc(mx - 1.5, my - h - 0.4, 0.95, 0, TAU);
    ctx.arc(mx + 1.8, my - h + 0.3, 0.75, 0, TAU);
    ctx.fill();
    if (variant === 2) {
      drawGlow(ctx, mx, my - h - 2, 10, '#9ce8d2', 0.16 + 0.05 * Math.sin(time * 2 + i));
    }
  }
  ctx.restore();
}

function drawLily(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const time = info.time ?? 0;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  const bob = Math.sin(time * 1.3 + prop.seed) * 0.6;
  for (let i = 0; i < 3; i++) {
    const x = -8 + i * 8;
    const y = (i % 2) * 4 + bob;
    ctx.fillStyle = i === 1 ? '#5e9865' : '#4b875d';
    ctx.beginPath();
    ctx.ellipse(x, y, 8.5, 4.8, -0.15 + i * 0.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 222, 156, 0.38)';
    ctx.beginPath();
    ctx.ellipse(x - 2, y - 1, 4.4, 2.1, -0.15, 0, TAU);
    ctx.fill();
  }
  if (prop.variant === 1) {
    ctx.fillStyle = '#f4c6d2';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.256;
      ctx.beginPath();
      ctx.ellipse(-4 + Math.cos(a) * 3, -2 + Math.sin(a) * 2, 3.2, 1.6, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe187';
    ctx.beginPath();
    ctx.arc(-4, -2, 1.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawHayBale(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  soft(ctx, prop, info, 20 * scale, 7 * scale, 0.58);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  if (prop.variant % 2 === 0) {
    ctx.fillStyle = '#bd9743';
    ctx.beginPath();
    ctx.ellipse(0, -12, 18, 14, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e1bd5f';
    ctx.beginPath();
    ctx.ellipse(0, -14, 15, 12, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(129, 92, 38, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -14, 8, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#8b633a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(-8, -2);
    ctx.moveTo(8, -24);
    ctx.lineTo(8, -2);
    ctx.stroke();
  } else {
    fillRoundRect(ctx, -20, -26, 40, 26, 4, '#c29a45');
    fillRoundRect(ctx, -18, -29, 36, 25, 4, '#e1bd60');
    ctx.strokeStyle = 'rgba(126, 90, 36, 0.55)';
    ctx.lineWidth = 1.5;
    for (let x = -12; x <= 12; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, -27);
      ctx.lineTo(x, -5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#8b633a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, -29);
    ctx.lineTo(-9, -4);
    ctx.moveTo(9, -29);
    ctx.lineTo(9, -4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStump(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  soft(ctx, prop, info, 15 * scale, 6 * scale, 0.5);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  fillRoundRect(ctx, -12, -13, 24, 14, 4, '#5e4431');
  ellipseFill(ctx, 0, -13, 12, 5.5, '#d1b17d');
  ctx.strokeStyle = 'rgba(117, 80, 46, 0.58)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, -13, 8, 3.6, 0, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -13, 4, 1.8, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#5d8a57';
  ctx.beginPath();
  ctx.arc(-8, -7, 4.5, 0, TAU);
  ctx.arc(-11, -3, 3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawLog(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  soft(ctx, prop, info, 27 * scale, 8 * scale, 0.6);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(-0.08 + (prop.variant ?? 0) * 0.18);
  ctx.scale(scale, scale);
  fillRoundRect(ctx, -26, -14, 52, 15, 7, '#5e4430');
  fillRoundRect(ctx, -24, -17, 48, 14, 7, '#86613f');
  ellipseFill(ctx, 24, -10, 6, 7.6, '#c5a572');
  ctx.strokeStyle = 'rgba(100, 68, 40, 0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(24, -10, 3.4, 4.3, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#5e8d58';
  ctx.beginPath();
  ctx.ellipse(-13, -16, 11, 4, -0.05, 0, TAU);
  ctx.ellipse(5, -17, 9, 3.5, 0.05, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawScarecrow(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const time = info.time ?? 0;
  soft(ctx, prop, info, 20 * scale, 7 * scale, 0.58);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#66472e';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -57);
  ctx.moveTo(-25, -39);
  ctx.lineTo(25, -39 + Math.sin(time * 1.3 + prop.seed) * 1.2);
  ctx.stroke();
  // Shirt.
  ctx.fillStyle = prop.variant % 2 === 0 ? '#a86748' : '#5d7a78';
  ctx.beginPath();
  ctx.moveTo(-17, -48);
  ctx.lineTo(0, -55);
  ctx.lineTo(18, -46);
  ctx.lineTo(12, -25);
  ctx.lineTo(-12, -24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e3c46e';
  ctx.beginPath();
  ctx.moveTo(-8, -32);
  ctx.lineTo(9, -31);
  ctx.lineTo(6, -23);
  ctx.lineTo(-7, -24);
  ctx.closePath();
  ctx.fill();
  // Straw hands and head.
  ctx.strokeStyle = '#e6c567';
  ctx.lineWidth = 2.2;
  for (const sx of [-25, 25]) {
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(sx, -39);
      ctx.lineTo(sx + i * 2.4, -34 - Math.abs(i) * 1.2);
      ctx.stroke();
    }
  }
  ellipseFill(ctx, 0, -62, 10, 11, '#dec39a');
  ctx.fillStyle = '#6e4a31';
  ctx.beginPath();
  ctx.arc(-3, -64, 1.4, 0, TAU);
  ctx.arc(3.5, -64, 1.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#7d4e36';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-3, -57);
  ctx.lineTo(4, -58);
  ctx.stroke();
  // Straw hat.
  ctx.fillStyle = '#d5ad52';
  ctx.beginPath();
  ctx.ellipse(0, -70, 17, 4.8, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -76, 9.5, 7, 0, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = '#a74f3d';
  ctx.fillRect(-9, -74, 18, 2.5);
  ctx.restore();
}

function drawCactus(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  soft(ctx, prop, info, 12 * scale, 5 * scale, 0.48);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#4e7955';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -39);
  ctx.moveTo(-12, -22);
  ctx.lineTo(-12, -33);
  ctx.quadraticCurveTo(-12, -37, -1, -37);
  ctx.moveTo(12, -14);
  ctx.lineTo(12, -29);
  ctx.quadraticCurveTo(12, -34, 1, -34);
  ctx.stroke();
  ctx.strokeStyle = '#6e9b68';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-2, -2);
  ctx.lineTo(-2, -38);
  ctx.moveTo(-12, -24);
  ctx.lineTo(-12, -34);
  ctx.moveTo(11, -16);
  ctx.lineTo(11, -30);
  ctx.stroke();
  ctx.fillStyle = '#f3bd6d';
  ctx.beginPath();
  ctx.arc(0, -42, 3.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f5de8a';
  ctx.beginPath();
  ctx.arc(0, -42, 1.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawTrailFlag(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const time = info.time ?? 0;
  const wave = Math.sin(time * 5 + prop.seed) * 2.4;
  soft(ctx, prop, info, 10 * scale, 4 * scale, 0.4);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#667b88';
  ctx.lineWidth = 3.3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -59);
  ctx.stroke();
  ctx.fillStyle = '#c75f49';
  ctx.beginPath();
  ctx.moveTo(1, -58);
  ctx.quadraticCurveTo(13, -56 + wave, 25, -53 + wave * 1.2);
  ctx.lineTo(1, -43);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2d488';
  ctx.beginPath();
  ctx.arc(0, -62, 2.7, 0, TAU);
  ctx.fill();
  ellipseFill(ctx, 0, 1, 10, 4, '#eef3ef');
  ctx.restore();
}

function drawAqueduct(ctx, prop, info) {
  const w = prop.w ?? 466;
  const half = w / 2;
  soft(ctx, prop, info, half * 1.05, 30, 1.1);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  // Sand drift base.
  ellipseFill(ctx, 0, 5, half * 1.08, 26, 'rgba(180, 124, 77, 0.72)');
  ellipseFill(ctx, -40, 1, half * 0.94, 17, '#d09a61');
  // Arch columns.
  const colX = [-215, -129, -43, 43, 129, 208];
  const archH = 108;
  // Rear shadow wall under arches.
  ctx.fillStyle = 'rgba(77, 49, 36, 0.38)';
  ctx.beginPath();
  ctx.moveTo(-half, -12);
  ctx.lineTo(half - 24, -12);
  ctx.lineTo(half - 36, -archH - 22);
  ctx.lineTo(-half, -archH - 22);
  ctx.closePath();
  ctx.fill();
  // Each surviving bay: pier + arch ring + spandrel.
  for (let i = 0; i < colX.length; i++) {
    const x = colX[i];
    if (i === 4) continue; // broken bay
    const broken = i === 5;
    const topY = broken ? -archH * 0.7 : -archH - 8;
    fillRoundRect(ctx, x - 16, topY, 32, -topY + 2, 4, '#b37d50');
    fillRoundRect(ctx, x - 11, topY + 5, 8, -topY - 8, 3, 'rgba(245, 199, 131, 0.46)');
    fillRoundRect(ctx, x + 5, topY + 5, 9, -topY - 8, 3, 'rgba(86, 52, 34, 0.3)');
    fillRoundRect(ctx, x - 20, -12, 40, 14, 3, '#c48d59');
    if (i < colX.length - 1 && i !== 3) {
      const nx = colX[i + 1];
      const span = nx - x;
      const start = x + 14;
      const end = nx - 14;
      const mid = (start + end) / 2;
      const archTop = broken ? -82 : -104;
      ctx.strokeStyle = '#b77f51';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(start, -80);
      ctx.quadraticCurveTo(start + span * 0.06, archTop + 18, mid, archTop + 18);
      ctx.quadraticCurveTo(end - span * 0.06, archTop + 18, end, -80);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(239, 190, 123, 0.42)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(start, -84);
      ctx.quadraticCurveTo(start + span * 0.06, archTop + 12, mid, archTop + 12);
      ctx.quadraticCurveTo(end - span * 0.06, archTop + 12, end, -84);
      ctx.stroke();
    }
  }
  // Top channel; broken away over the fourth bay.
  ctx.fillStyle = '#a97049';
  ctx.beginPath();
  ctx.moveTo(-half, -136);
  ctx.lineTo(100, -136);
  ctx.lineTo(86, -112);
  ctx.lineTo(111, -108);
  ctx.lineTo(98, -91);
  ctx.lineTo(75, -102);
  ctx.lineTo(63, -115);
  ctx.lineTo(-half, -115);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d19b64';
  ctx.beginPath();
  ctx.moveTo(-half, -141);
  ctx.lineTo(93, -141);
  ctx.lineTo(86, -130);
  ctx.lineTo(-half, -130);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 153, 0.56)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-half + 5, -139);
  ctx.lineTo(86, -139);
  ctx.stroke();
  // Stone block seams.
  ctx.strokeStyle = 'rgba(85, 53, 34, 0.42)';
  ctx.lineWidth = 1.5;
  for (let x = -half + 14; x < 90; x += 27) {
    ctx.beginPath();
    ctx.moveTo(x, -137);
    ctx.lineTo(x, -116);
    ctx.stroke();
  }
  // Cracked right stub and rubble.
  ctx.fillStyle = '#b47d50';
  ctx.beginPath();
  ctx.moveTo(160, -102);
  ctx.lineTo(175, -120);
  ctx.lineTo(199, -112);
  ctx.lineTo(218, -128);
  ctx.lineTo(half, -105);
  ctx.lineTo(half, 0);
  ctx.lineTo(186, 0);
  ctx.lineTo(185, -54);
  ctx.lineTo(168, -72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(244, 197, 130, 0.4)';
  ctx.beginPath();
  ctx.moveTo(162, -103);
  ctx.lineTo(176, -118);
  ctx.lineTo(184, -111);
  ctx.lineTo(172, -96);
  ctx.closePath();
  ctx.fill();
  // Fallen blocks.
  fillRoundRect(ctx, 95, -14, 34, 16, 5, '#bd8655');
  fillRoundRect(ctx, 132, -9, 22, 12, 4, '#996443');
  fillRoundRect(ctx, -108, -4, 28, 12, 4, '#c38d59');
  ctx.restore();
}

function drawSunkenBelfry(ctx, prop, info) {
  const time = info.time ?? 0;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  // Water rings.
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(206, 242, 233, ${0.26 - i * 0.05})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 3, 42 + i * 17 + Math.sin(time * 1.1 + i) * 2, 12 + i * 5, 0, 0, TAU);
    ctx.stroke();
  }
  // Mossy broken tower top.
  fillRoundRect(ctx, -24, -28, 48, 35, 4, '#667d70');
  fillRoundRect(ctx, -20, -42, 40, 25, 5, '#809786');
  ctx.fillStyle = 'rgba(207, 226, 207, 0.34)';
  ctx.fillRect(-17, -39, 8, 34);
  ctx.strokeStyle = 'rgba(35, 65, 58, 0.5)';
  ctx.lineWidth = 2;
  for (let y = -22; y < 5; y += 9) {
    ctx.beginPath();
    ctx.moveTo(-22, y);
    ctx.lineTo(22, y);
    ctx.stroke();
  }
  // Arch opening and hanging bell silhouette.
  ctx.fillStyle = '#2e4e52';
  ctx.beginPath();
  ctx.moveTo(-12, 2);
  ctx.lineTo(-12, -19);
  ctx.quadraticCurveTo(0, -35, 12, -19);
  ctx.lineTo(12, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c59a4c';
  ctx.beginPath();
  ctx.moveTo(-8, -9);
  ctx.quadraticCurveTo(-7, -20, 0, -22);
  ctx.quadraticCurveTo(7, -20, 8, -9);
  ctx.lineTo(11, -5);
  ctx.lineTo(-11, -5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 224, 134, 0.5)';
  ctx.beginPath();
  ctx.arc(-9, -23, 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#517f61';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(-22 + i * 11, -42 + (i % 2) * 3, 7, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#4f8965';
  ctx.beginPath();
  ctx.ellipse(26, -3, 15, 6, 0.1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawTownWell(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  soft(ctx, prop, info, 25 * scale, 9 * scale, 0.72);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(scale, scale);
  ellipseFill(ctx, 0, 1, 24, 10, '#8c887c');
  ellipseFill(ctx, 0, -5, 22, 9, '#c0b6a1');
  ellipseFill(ctx, 0, -6, 16, 6, '#325f69');
  ellipseFill(ctx, -3, -7, 10, 3.4, '#77b4b2');
  ctx.strokeStyle = '#6b4b31';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.lineTo(-18, -49);
  ctx.moveTo(18, -8);
  ctx.lineTo(18, -49);
  ctx.stroke();
  ctx.fillStyle = '#a85b41';
  ctx.beginPath();
  ctx.moveTo(-25, -48);
  ctx.lineTo(0, -68);
  ctx.lineTo(25, -48);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#69392d';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = '#d3b87f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -50);
  ctx.lineTo(0, -24);
  ctx.stroke();
  fillRoundRect(ctx, -6, -28, 12, 10, 3, '#8b603b');
  ctx.fillStyle = '#6c4a30';
  ctx.fillRect(-5, -27, 10, 2);
  ctx.restore();
}

function drawBellTowerRuin(ctx, prop, info) {
  const scale = prop.scale ?? 1;
  const rot = prop.rot ?? -0.08;
  soft(ctx, prop, info, 38 * scale, 13 * scale, 0.85);
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  // Tower body with jagged top.
  ctx.beginPath();
  ctx.moveTo(-24, 2);
  ctx.lineTo(-20, -102);
  ctx.lineTo(-7, -114);
  ctx.lineTo(2, -97);
  ctx.lineTo(12, -107);
  ctx.lineTo(22, -88);
  ctx.lineTo(24, 2);
  ctx.closePath();
  const tg = ctx.createLinearGradient(-24, 0, 24, 0);
  tg.addColorStop(0, '#d39d62');
  tg.addColorStop(0.55, '#b27d50');
  tg.addColorStop(1, '#82573d');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = '#674432';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Brick seams and cracks.
  ctx.strokeStyle = 'rgba(86, 54, 36, 0.42)';
  ctx.lineWidth = 1.4;
  for (let y = -14; y > -94; y -= 11) {
    ctx.beginPath();
    ctx.moveTo(-21, y);
    ctx.lineTo(21, y);
    ctx.stroke();
  }
  // Tall arch windows.
  for (const ay of [-38, -78]) {
    ctx.fillStyle = '#443a34';
    ctx.beginPath();
    ctx.moveTo(-9, ay + 18);
    ctx.lineTo(-9, ay);
    ctx.quadraticCurveTo(0, ay - 14, 9, ay);
    ctx.lineTo(9, ay + 18);
    ctx.closePath();
    ctx.fill();
  }
  // Big bronze bell hanging in lower arch.
  ctx.strokeStyle = '#5a402b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, -26);
  ctx.stroke();
  ctx.fillStyle = '#c28e41';
  ctx.beginPath();
  ctx.moveTo(-14, -6);
  ctx.quadraticCurveTo(-10, -27, 0, -28);
  ctx.quadraticCurveTo(10, -27, 14, -6);
  ctx.lineTo(18, -1);
  ctx.lineTo(-18, -1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6b492a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f3cf7d';
  ctx.beginPath();
  ctx.ellipse(-6, -18, 2.7, 6, -0.15, 0, TAU);
  ctx.fill();
  // Sand at foot.
  ellipseFill(ctx, 5, 4, 33, 8, 'rgba(222, 170, 108, 0.75)');
  ctx.restore();
}

function drawProp(ctx, prop, info) {
  switch (prop.type) {
    case 'house': drawHouse(ctx, prop, info); break;
    case 'clockhouse': drawClockhouse(ctx, prop, info); break;
    case 'windmill': drawWindmill(ctx, prop, info); break;
    case 'lighthouse': drawLighthouse(ctx, prop, info); break;
    case 'chapel': drawChapel(ctx, prop, info); break;
    case 'marsh_shrine': drawMarshShrine(ctx, prop, info); break;
    case 'frost_shrine': drawFrostShrine(ctx, prop, info); break;
    case 'ruin_brazier': drawRuinBrazier(ctx, prop, info); break;
    case 'mistpine_heart': drawMistpineHeart(ctx, prop, info); break;
    case 'peak': drawPeak(ctx, prop, info); break;
    case 'cliff': drawCliff(ctx, prop, info); break;
    case 'tree': drawTree(ctx, prop, info); break;
    case 'rock': drawRock(ctx, prop, info); break;
    case 'bush': drawBush(ctx, prop, info); break;
    case 'lamp': drawLamp(ctx, prop, info); break;
    case 'sign': drawSign(ctx, prop, info); break;
    case 'fence': drawFence(ctx, prop, info); break;
    case 'market_stall': drawMarketStall(ctx, prop, info); break;
    case 'harbor_bell': drawHarborBell(ctx, prop, info); break;
    case 'waystation': drawWaystation(ctx, prop, info); break;
    case 'hive': drawHive(ctx, prop, info); break;
    case 'ruin_column': drawRuinColumn(ctx, prop, info); break;
    case 'tent': drawTent(ctx, prop, info); break;
    case 'reeds': drawReeds(ctx, prop, info); break;
    case 'mushrooms': drawMushrooms(ctx, prop, info); break;
    case 'lily': drawLily(ctx, prop, info); break;
    case 'hay_bale': drawHayBale(ctx, prop, info); break;
    case 'stump': drawStump(ctx, prop, info); break;
    case 'log': drawLog(ctx, prop, info); break;
    case 'scarecrow': drawScarecrow(ctx, prop, info); break;
    case 'cactus': drawCactus(ctx, prop, info); break;
    case 'trail_flag': drawTrailFlag(ctx, prop, info); break;
    case 'aqueduct': drawAqueduct(ctx, prop, info); break;
    case 'sunken_belfry': drawSunkenBelfry(ctx, prop, info); break;
    case 'town_well': drawTownWell(ctx, prop, info); break;
    case 'bell_tower_ruin': drawBellTowerRuin(ctx, prop, info); break;
    default:
      drawBush(ctx, prop, info);
  }
}

export { drawProp, drawTree };
