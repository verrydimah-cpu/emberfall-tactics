// All drawing for Emberfall Tactics: a fixed 1280x720 canvas, dusk palette,
// every sprite (terrain, trees, ruins, units, portraits) drawn procedurally.

import { COLS, ROWS, TERRAIN, CLASSES, MISSIONS } from './data.js';
import { tileHash } from './random.js';

export const W = 1280;
export const H = 720;
export const TILE = 54;
export const BOARD_X = 18;
export const BOARD_Y = 104;
export const PANEL_X = 790;
export const PANEL_W = 472;

export const tileCenter = (x, y) => ({
  x: BOARD_X + x * TILE + TILE / 2,
  y: BOARD_Y + y * TILE + TILE / 2,
});

const INK = '#f3e9d2';
const DIM = '#c9b896';
const GOLD = '#e8b64c';
const PANEL = 'rgba(30,20,48,0.92)';
const PANEL_EDGE = 'rgba(232,182,76,0.45)';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill = PANEL) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 14, color = INK, bold = false, align = 'left', font = 'system-ui, sans-serif' } = {}) {
  ctx.font = `${bold ? '700 ' : ''}${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function wrapText(ctx, str, x, y, maxWidth, lineHeight, opts = {}) {
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size ?? 14}px ${opts.font ?? 'system-ui, sans-serif'}`;
    if (ctx.measureText(test).width > maxWidth && line) {
      text(ctx, line, x, cy, opts);
      line = word;
      cy += lineHeight;
    } else line = test;
  }
  if (line) text(ctx, line, x, cy, opts);
  return cy + lineHeight;
}

/** Dusk sky, far floating isles, early stars — behind everything. */
export function drawSky(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#191030');
  g.addColorStop(0.45, '#3d1e44');
  g.addColorStop(0.78, '#7a3049');
  g.addColorStop(1, '#b3542e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Stars fading in up top.
  for (let i = 0; i < 90; i++) {
    const sx = tileHash(i, 7, 3) * W;
    const sy = tileHash(i, 13, 5) * 300;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
    ctx.fillStyle = `rgba(255,240,210,${(0.55 - sy / 700) * tw})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  // Low sun glow on the horizon.
  const sun = ctx.createRadialGradient(1160, 700, 10, 1160, 700, 380);
  sun.addColorStop(0, 'rgba(255,170,80,0.45)');
  sun.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,217,160,0.9)';
  ctx.beginPath(); ctx.arc(1160, 706, 24, 0, Math.PI * 2); ctx.fill();
  // Far floating isles (silhouettes with lantern dots).
  const isles = [[120, 560, 130], [330, 640, 90], [640, 600, 150], [900, 560, 80], [1180, 470, 110], [60, 430, 70]];
  for (const [ix, iy, iw] of isles) {
    const bob = Math.sin(t * 0.4 + ix) * 4;
    ctx.fillStyle = 'rgba(26,16,44,0.85)';
    ctx.beginPath();
    ctx.moveTo(ix - iw / 2, iy + bob);
    ctx.lineTo(ix + iw / 2, iy + bob);
    ctx.lineTo(ix + iw * 0.18, iy + bob + iw * 0.42);
    ctx.lineTo(ix - iw * 0.1, iy + bob + iw * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,90,0.9)';
    ctx.fillRect(ix - 2, iy + bob - 6, 4, 5);
  }
  // Drifting cloud bands.
  ctx.fillStyle = 'rgba(255,180,140,0.07)';
  for (let i = 0; i < 5; i++) {
    const cx = ((tileHash(i, 3, 9) * 1600 + t * (6 + i * 2)) % 1600) - 160;
    const cy = 90 + i * 120 + tileHash(i, 5, 1) * 40;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 190, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 90, cy + 8, 130, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// Terrain tiles
// ---------------------------------------------------------------------------

const TILE_BASE = {
  '.': ['#5d6b3f', '#55663a'],
  f: ['#42582f', '#3a5029'],
  '^': ['#77683f', '#6d5f38'],
  '~': ['#2c4a6e', '#27435f'],
  R: ['#6b5f52', '#60544a'],
  e: ['#2e1c16', '#281812'],
  S: ['#6d6242', '#635838'],
  '=': ['#2c4a6e', '#27435f'],
};

function pine(ctx, x, y, s, tone) {
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(x - 1.5 * s, y, 3 * s, 6 * s);
  for (let i = 0; i < 3; i++) {
    const w = (13 - i * 3.4) * s;
    const ty = y - i * 7 * s;
    ctx.fillStyle = i === 2 ? '#4d7a3a' : tone;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, ty);
    ctx.lineTo(x + w / 2, ty);
    ctx.lineTo(x, ty - 11 * s);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,170,80,0.35)';
  ctx.beginPath();
  ctx.moveTo(x, y - 25 * s);
  ctx.lineTo(x + 3.4 * s, y - 14 * s);
  ctx.lineTo(x, y - 14 * s);
  ctx.closePath(); ctx.fill();
}

function flame(ctx, x, y, s, t, seed) {
  const flick = 0.8 + 0.35 * Math.sin(t * 11 + seed * 17) + 0.15 * Math.sin(t * 23 + seed * 7);
  const h = 16 * s * flick;
  const layers = [['rgba(255,90,30,0.85)', 1], ['rgba(255,150,50,0.9)', 0.66], ['rgba(255,220,130,0.95)', 0.36]];
  for (const [color, k] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - 6 * s * k, y);
    ctx.quadraticCurveTo(x - 5 * s * k, y - h * 0.55 * k, x + Math.sin(t * 7 + seed) * 2.4 * s, y - h * k);
    ctx.quadraticCurveTo(x + 5 * s * k, y - h * 0.55 * k, x + 6 * s * k, y);
    ctx.closePath(); ctx.fill();
  }
}

export function drawTile(ctx, state, x, y, t) {
  const ch = state.grid[y][x];
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const h1 = tileHash(x, y, 1);
  const [c1, c2] = TILE_BASE[ch] ?? TILE_BASE['.'];
  ctx.fillStyle = h1 > 0.5 ? c1 : c2;
  ctx.fillRect(px, py, TILE, TILE);
  // Warm dusk wash, stronger toward the sun corner.
  ctx.fillStyle = `rgba(255,140,60,${0.04 + (x / COLS) * 0.05 + (y / ROWS) * 0.03})`;
  ctx.fillRect(px, py, TILE, TILE);

  if (ch === '~' || ch === '=') {
    ctx.strokeStyle = 'rgba(170,210,240,0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 15 + Math.sin(t * 1.6 + x * 1.3 + i * 2.1) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6 + (i % 2) * 8, wy);
      ctx.quadraticCurveTo(px + 20, wy - 4, px + 34, wy);
      ctx.quadraticCurveTo(px + 44, wy + 3, px + 50, wy);
      ctx.stroke();
    }
    if (ch === '=') {
      ctx.fillStyle = '#7a5a36';
      ctx.fillRect(px, py + 8, TILE, TILE - 16);
      ctx.fillStyle = '#8a683e';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 2 + i * 13, py + 9, 11, TILE - 18);
      ctx.strokeStyle = '#54391e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py + 8); ctx.lineTo(px + TILE, py + 8);
      ctx.moveTo(px, py + TILE - 8); ctx.lineTo(px + TILE, py + TILE - 8);
      ctx.stroke();
    }
  } else if (ch === 'f') {
    pine(ctx, px + 15 + h1 * 8, py + 38, 1.3, '#35502a');
    pine(ctx, px + 37 - h1 * 6, py + 45, 1.05, '#2f4725');
    pine(ctx, px + 27, py + 24, 0.85, '#3c5a2f');
  } else if (ch === '^') {
    ctx.fillStyle = '#8a7a4c';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 46); ctx.lineTo(px + 27, py + 10); ctx.lineTo(px + 50, py + 46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a08a56';
    ctx.beginPath();
    ctx.moveTo(px + 27, py + 10); ctx.lineTo(px + 50, py + 46); ctx.lineTo(px + 27, py + 46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(px + 21, py + 19); ctx.lineTo(px + 27, py + 10); ctx.lineTo(px + 33, py + 19);
    ctx.lineTo(px + 29, py + 22); ctx.lineTo(px + 25, py + 20);
    ctx.closePath(); ctx.fill();
  } else if (ch === 'R') {
    ctx.fillStyle = '#8d7f6e';
    ctx.fillRect(px + 8, py + 14, 9, 32);
    ctx.fillRect(px + 36, py + 22, 9, 24);
    ctx.fillStyle = '#a3947f';
    ctx.fillRect(px + 6, py + 10, 13, 6);
    ctx.fillRect(px + 34, py + 18, 13, 6);
    ctx.fillStyle = '#77685a';
    ctx.beginPath();
    ctx.ellipse(px + 27, py + 44, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,24,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 18); ctx.lineTo(px + 14, py + 34);
    ctx.moveTo(px + 40, py + 26); ctx.lineTo(px + 38, py + 42);
    ctx.stroke();
  } else if (ch === 'e') {
    // Cracked black earth, glowing lava seams, living flames.
    ctx.strokeStyle = 'rgba(255,110,40,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 40);
    ctx.lineTo(px + 20, py + 30); ctx.lineTo(px + 30, py + 38); ctx.lineTo(px + 46, py + 26);
    ctx.moveTo(px + 14, py + 12); ctx.lineTo(px + 26, py + 22); ctx.lineTo(px + 42, py + 16);
    ctx.stroke();
    const glow = ctx.createRadialGradient(px + 27, py + 30, 2, px + 27, py + 30, 34);
    glow.addColorStop(0, 'rgba(255,120,40,0.4)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 6, py - 6, TILE + 12, TILE + 12);
    flame(ctx, px + 18 + h1 * 8, py + 42, 1.05, t, x * 3 + y);
    flame(ctx, px + 38 - h1 * 6, py + 46, 0.75, t, x + y * 5);
    flame(ctx, px + 28, py + 30, 0.55, t, x * 7 + y * 2);
  } else if (ch === 'S') {
    // The Lantern Shrine: stone ring + a great hanging lantern.
    ctx.strokeStyle = 'rgba(232,182,76,0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px + 27, py + 30, 19, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#4a3a26';
    ctx.fillRect(px + 24, py + 6, 6, 16);
    const glow = ctx.createRadialGradient(px + 27, py + 32, 2, px + 27, py + 32, 40);
    glow.addColorStop(0, 'rgba(255,200,100,0.65)');
    glow.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 12, py - 8, TILE + 24, TILE + 24);
    drawLantern(ctx, px + 27, py + 32, 1.5, t);
  } else {
    // Ashen grass: speckles, tufts, the odd stone or ember fleck.
    for (let i = 0; i < 7; i++) {
      const sx = px + 5 + tileHash(x, y, 10 + i) * 44;
      const sy = py + 6 + tileHash(x, y, 30 + i) * 42;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,170,90,0.5)' : 'rgba(30,40,22,0.35)';
      ctx.fillRect(sx, sy, 2.4, 2.4);
    }
    if (h1 > 0.72) {
      ctx.fillStyle = '#7d7466';
      ctx.beginPath(); ctx.ellipse(px + 14 + h1 * 24, py + 40, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (h1 < 0.3) pine(ctx, px + 44, py + 30, 0.55, '#3c5a2f');
  }

  ctx.strokeStyle = 'rgba(20,12,30,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

/** A hanging paper lantern with a warm core. */
export function drawLantern(ctx, x, y, s, t) {
  const sway = Math.sin(t * 1.8 + x * 0.05) * 1.6 * s;
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath(); ctx.moveTo(x, y - 13 * s); ctx.lineTo(x + sway, y - 7 * s); ctx.stroke();
  const g = ctx.createRadialGradient(x + sway, y, 1, x + sway, y, 10 * s);
  g.addColorStop(0, '#fff3c8');
  g.addColorStop(0.55, '#ffbe5a');
  g.addColorStop(1, '#e07a2e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x + sway, y, 7.5 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,60,20,0.55)';
  ctx.lineWidth = 1;
  for (const k of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.ellipse(x + sway, y, Math.abs(7.5 * s * Math.cos(k * 1.4)) + 0.5, 9 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#5a3a1a';
  ctx.fillRect(x + sway - 4 * s, y - 10.5 * s, 8 * s, 2.4 * s);
  ctx.fillRect(x + sway - 4 * s, y + 8.4 * s, 8 * s, 2.4 * s);
}

/** Cliff underside so the board reads as a floating isle. */
export function drawBoardBase(ctx) {
  const bw = COLS * TILE;
  const bh = ROWS * TILE;
  ctx.fillStyle = 'rgba(10,6,20,0.45)';
  ctx.beginPath();
  ctx.ellipse(BOARD_X + bw / 2, BOARD_Y + bh + 58, bw * 0.42, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(0, BOARD_Y + bh, 0, BOARD_Y + bh + 46);
  g.addColorStop(0, '#4a3049');
  g.addColorStop(1, '#241631');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(BOARD_X, BOARD_Y + bh);
  ctx.lineTo(BOARD_X + bw, BOARD_Y + bh);
  ctx.lineTo(BOARD_X + bw - 90, BOARD_Y + bh + 34);
  ctx.lineTo(BOARD_X + bw * 0.55, BOARD_Y + bh + 48);
  ctx.lineTo(BOARD_X + 130, BOARD_Y + bh + 36);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(BOARD_X - 1, BOARD_Y - 1, bw + 2, bh + 2);
}

// ---------------------------------------------------------------------------
// Class icons + unit figures
// ---------------------------------------------------------------------------

export function drawIcon(ctx, icon, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  switch (icon) {
    case 'shield':
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(7, -5); ctx.lineTo(7, 2);
      ctx.quadraticCurveTo(7, 7, 0, 9);
      ctx.quadraticCurveTo(-7, 7, -7, 2);
      ctx.lineTo(-7, -5); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 9); ctx.stroke();
      break;
    case 'bow':
      ctx.beginPath(); ctx.arc(-2, 0, 8, -1.25, 1.25); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(3.4, -7.4); ctx.lineTo(3.4, 7.4);
      ctx.moveTo(-7, 0); ctx.lineTo(7, 0);
      ctx.moveTo(4, -2.6); ctx.lineTo(7.4, 0); ctx.lineTo(4, 2.6);
      ctx.stroke();
      break;
    case 'flame':
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.quadraticCurveTo(6, -2, 5, 3);
      ctx.quadraticCurveTo(4, 8, 0, 8);
      ctx.quadraticCurveTo(-4, 8, -5, 3);
      ctx.quadraticCurveTo(-6, -2, -2, -5);
      ctx.quadraticCurveTo(-2, -1, 1, 0);
      ctx.quadraticCurveTo(0, -5, 0, -9);
      ctx.fill();
      break;
    case 'cross':
      ctx.fillRect(-2, -8, 4, 16);
      ctx.fillRect(-6, -3, 12, 4);
      break;
    case 'dagger':
      ctx.beginPath();
      ctx.moveTo(5, -8); ctx.lineTo(7, -6); ctx.lineTo(-1, 3); ctx.lineTo(-3, 1);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(0, 5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, 3); ctx.lineTo(-6, 7); ctx.stroke();
      break;
    case 'leaf':
      ctx.beginPath();
      ctx.moveTo(-6, 7);
      ctx.quadraticCurveTo(-7, -6, 7, -7);
      ctx.quadraticCurveTo(6, 6, -6, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,40,26,0.7)';
      ctx.beginPath(); ctx.moveTo(-6, 7); ctx.quadraticCurveTo(0, 0, 6, -6); ctx.stroke();
      break;
    case 'imp':
      ctx.beginPath();
      ctx.moveTo(-6, 4); ctx.lineTo(-8, -6); ctx.lineTo(-2, -1);
      ctx.lineTo(2, -1); ctx.lineTo(8, -6); ctx.lineTo(6, 4);
      ctx.quadraticCurveTo(0, 8, -6, 4);
      ctx.fill();
      break;
    case 'fist':
      rr(ctx, -6, -3, 12, 10, 3); ctx.fill();
      for (let i = 0; i < 3; i++) { rr(ctx, -6 + i * 4.4, -8, 3.6, 6, 1.6); ctx.fill(); }
      break;
    case 'ghost':
      ctx.beginPath();
      ctx.arc(0, -2, 7, Math.PI, 0);
      ctx.lineTo(7, 8); ctx.lineTo(3.5, 5); ctx.lineTo(0, 8); ctx.lineTo(-3.5, 5); ctx.lineTo(-7, 8);
      ctx.closePath(); ctx.fill();
      break;
    case 'eye':
      ctx.beginPath();
      ctx.moveTo(-8, 0); ctx.quadraticCurveTo(0, -7, 8, 0); ctx.quadraticCurveTo(0, 7, -8, 0);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'crown':
      ctx.beginPath();
      ctx.moveTo(-8, 6); ctx.lineTo(-8, -4); ctx.lineTo(-3, 1); ctx.lineTo(0, -8);
      ctx.lineTo(3, 1); ctx.lineTo(8, -4); ctx.lineTo(8, 6);
      ctx.closePath(); ctx.fill();
      break;
    default:
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/**
 * A unit figure standing at (cx, cy) — cy is the feet. s scales the ~44px
 * tall figure. Heroes carry a lit lantern; the ash-born have ember eyes.
 */
export function drawFigure(ctx, unit, cx, cy, s, t, opts = {}) {
  const hero = unit.side === 'hero';
  const bob = opts.still ? 0 : Math.sin(t * 2.4 + unit.id * 1.9) * 1.3 * s;
  const lunge = opts.lunge ?? 0;
  const lx = cx + (opts.lungeX ?? 0) * lunge;
  const ly = cy + (opts.lungeY ?? 0) * lunge + bob;
  const big = unit.boss ? 1.52 : unit.kind === 'brute' ? 1.2 : 1;
  if (unit.boss) {
    const aura = ctx.createRadialGradient(cx, cy - 30 * s, 4, cx, cy - 30 * s, 52 * s);
    aura.addColorStop(0, 'rgba(255,110,40,0.5)');
    aura.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(cx, cy - 30 * s, 52 * s, 0, Math.PI * 2); ctx.fill();
  }
  const u = s * big;

  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(12,8,20,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 3 * s, 15 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = hero ? 'rgba(120,200,255,0.85)' : 'rgba(255,90,70,0.85)';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath(); ctx.ellipse(cx, cy + 3 * s, 16 * u, 6 * u, 0, 0, Math.PI * 2); ctx.stroke();

  ctx.save();
  ctx.translate(lx, ly);
  if (opts.flip) ctx.scale(-1, 1);
  if (opts.flash > 0) ctx.globalAlpha = 1;

  // Cloak / robe.
  ctx.fillStyle = unit.cloth;
  ctx.beginPath();
  ctx.moveTo(-11 * u, 0);
  ctx.quadraticCurveTo(-13 * u, -22 * u, -7 * u, -30 * u);
  ctx.lineTo(7 * u, -30 * u);
  ctx.quadraticCurveTo(13 * u, -22 * u, 11 * u, 0);
  ctx.quadraticCurveTo(0, 3 * u, -11 * u, 0);
  ctx.fill();
  // Chest plate / tunic in class colour.
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(-7 * u, -30 * u);
  ctx.lineTo(7 * u, -30 * u);
  ctx.lineTo(5.5 * u, -14 * u);
  ctx.lineTo(-5.5 * u, -14 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-5.5 * u, -16.5 * u, 11 * u, 2.4 * u);
  // Class icon on the chest.
  drawIcon(ctx, unit.icon, 0, -23 * u, 0.62 * u, 'rgba(26,16,10,0.75)');

  // Hood sits behind the head so the face stays visible.
  if (unit.kind === 'archer' || unit.kind === 'rogue' || unit.kind === 'wraith') {
    ctx.fillStyle = unit.cloth;
    ctx.beginPath();
    ctx.moveTo(-10.5 * u, -26 * u);
    ctx.quadraticCurveTo(-12 * u, -46 * u, 0, -48 * u);
    ctx.quadraticCurveTo(12 * u, -46 * u, 10.5 * u, -26 * u);
    ctx.quadraticCurveTo(0, -31 * u, -10.5 * u, -26 * u);
    ctx.fill();
    ctx.strokeStyle = unit.color;
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    ctx.arc(0, -37 * u, 9.6 * u, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  // Head.
  ctx.fillStyle = unit.skin;
  ctx.beginPath(); ctx.arc(0, -37 * u, 8 * u, 0, Math.PI * 2); ctx.fill();
  // Hair / hood / helm per kind.
  ctx.fillStyle = unit.hair;
  if (unit.kind === 'knight') {
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(0, -38.5 * u, 8.6 * u, Math.PI, 0); ctx.fill();
    ctx.fillRect(-8.6 * u, -39 * u, 17.2 * u, 2.6 * u);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(0, -47 * u); ctx.quadraticCurveTo(7 * u, -44 * u, 8 * u, -38 * u);
    ctx.lineTo(3 * u, -38 * u); ctx.quadraticCurveTo(2 * u, -43 * u, 0, -47 * u);
    ctx.fill();
  } else if (unit.kind === 'archer' || unit.kind === 'rogue' || unit.kind === 'wraith') {
    // Hair fringe under the hood rim.
    ctx.fillStyle = unit.hair;
    ctx.beginPath(); ctx.arc(0, -40.5 * u, 7.6 * u, Math.PI, 0); ctx.fill();
  } else if (unit.kind === 'imp') {
    ctx.beginPath();
    ctx.moveTo(-7 * u, -41 * u); ctx.lineTo(-13 * u, -50 * u); ctx.lineTo(-3 * u, -44 * u);
    ctx.moveTo(7 * u, -41 * u); ctx.lineTo(13 * u, -50 * u); ctx.lineTo(3 * u, -44 * u);
    ctx.fill();
  } else if (unit.boss) {
    // Crown of living flame.
    for (let i = -2; i <= 2; i++) {
      flame(ctx, i * 5.4 * u, -43 * u, 0.85 * u, t, i * 3 + 1);
    }
    ctx.fillStyle = '#2c1408';
    ctx.fillRect(-9 * u, -45 * u, 18 * u, 3.4 * u);
  } else {
    ctx.beginPath(); ctx.arc(0, -39 * u, 8.2 * u, Math.PI, 0); ctx.fill();
    if (unit.kind === 'pyromancer' || unit.kind === 'cleric') {
      ctx.fillRect(-8.2 * u, -40 * u, 3.4 * u, 12 * u);
      ctx.fillRect(4.8 * u, -40 * u, 3.4 * u, 12 * u);
    }
    if (unit.kind === 'warden') {
      ctx.strokeStyle = unit.hair;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(-6 * u, -43 * u); ctx.quadraticCurveTo(-11 * u, -50 * u, -8 * u, -54 * u);
      ctx.moveTo(6 * u, -43 * u); ctx.quadraticCurveTo(11 * u, -50 * u, 8 * u, -54 * u);
      ctx.stroke();
    }
  }
  // Eyes.
  ctx.fillStyle = hero ? '#241812' : '#ffd23c';
  ctx.beginPath();
  ctx.arc(-3 * u, -36.5 * u, 1.25 * u, 0, Math.PI * 2);
  ctx.arc(3 * u, -36.5 * u, 1.25 * u, 0, Math.PI * 2);
  ctx.fill();
  if (!hero) {
    ctx.fillStyle = 'rgba(255,120,40,0.5)';
    ctx.beginPath(); ctx.arc(0, -36.5 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill();
  }

  // Weapon / tool in the right hand.
  ctx.save();
  ctx.translate(11 * u, -22 * u);
  ctx.rotate(opts.weaponAngle ?? -0.35);
  ctx.strokeStyle = '#d8dce4';
  ctx.fillStyle = '#d8dce4';
  ctx.lineWidth = 2.4 * u;
  ctx.lineCap = 'round';
  if (unit.kind === 'knight' || unit.kind === 'rogue') {
    const len = unit.kind === 'knight' ? 20 : 13;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len * u); ctx.stroke();
    ctx.strokeStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(-4 * u, -3 * u); ctx.lineTo(4 * u, -3 * u); ctx.stroke();
  } else if (unit.kind === 'archer' || unit.kind === 'cinder') {
    ctx.strokeStyle = '#6e4a26';
    ctx.beginPath(); ctx.arc(0, -6 * u, 11 * u, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,210,0.8)';
    ctx.lineWidth = 1 * u;
    ctx.beginPath();
    ctx.moveTo(4 * u, -16 * u); ctx.lineTo(4 * u, 4 * u);
    ctx.stroke();
  } else if (unit.kind === 'pyromancer' || unit.kind === 'cleric' || unit.kind === 'hexer' || unit.boss) {
    ctx.strokeStyle = '#5a3d20';
    ctx.beginPath(); ctx.moveTo(0, 6 * u); ctx.lineTo(0, -18 * u); ctx.stroke();
    const orbColor = unit.kind === 'cleric' ? '#ffe9a8' : unit.kind === 'hexer' ? '#c9a0e8' : '#ff8a3c';
    const og = ctx.createRadialGradient(0, -21 * u, 0.5, 0, -21 * u, 7 * u);
    og.addColorStop(0, '#ffffff');
    og.addColorStop(0.4, orbColor);
    og.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = og;
    ctx.beginPath(); ctx.arc(0, -21 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
  } else if (unit.kind === 'warden') {
    ctx.strokeStyle = '#4d6b3a';
    ctx.beginPath(); ctx.moveTo(0, 6 * u); ctx.lineTo(2 * u, -16 * u); ctx.stroke();
    drawIcon(ctx, 'leaf', 4 * u, -19 * u, 0.8 * u, '#6fbf73');
  } else if (unit.kind === 'brute') {
    ctx.fillStyle = unit.skin;
    ctx.beginPath(); ctx.arc(2 * u, -8 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a3f47';
    ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.arc(2 * u, -8 * u, 6.5 * u, 0.4, 2.4); ctx.stroke();
  } else if (unit.kind === 'imp' || unit.kind === 'wraith') {
    ctx.strokeStyle = unit.skin;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(i * 3 * u - 3 * u, -4 * u);
      ctx.lineTo(i * 3.6 * u - 4 * u, -11 * u);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Knight's shield on the left arm.
  if (unit.kind === 'knight') {
    ctx.fillStyle = '#9aa2b0';
    ctx.beginPath();
    ctx.moveTo(-17 * u, -30 * u); ctx.lineTo(-8 * u, -30 * u); ctx.lineTo(-8 * u, -16 * u);
    ctx.quadraticCurveTo(-12.5 * u, -10 * u, -17 * u, -16 * u);
    ctx.closePath(); ctx.fill();
    drawIcon(ctx, 'shield', -12.5 * u, -21 * u, 0.7 * u, GOLD);
  }

  // Heroes carry the lantern that gives the company its name.
  if (hero) {
    const sway = Math.sin(t * 2 + unit.id) * 1.5 * u;
    ctx.strokeStyle = '#3a2a18';
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    ctx.moveTo(-11 * u, -24 * u);
    ctx.lineTo(-15 * u + sway, -17 * u);
    ctx.stroke();
    drawLantern(ctx, -15 * u + sway, -11 * u, 0.62 * u, t);
  }
  ctx.restore();

  if (opts.flash > 0) {
    ctx.fillStyle = `rgba(255,240,220,${opts.flash * 0.55})`;
    ctx.beginPath(); ctx.ellipse(cx, cy - 22 * u, 15 * u, 24 * u, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (opts.ghost) {
    ctx.fillStyle = 'rgba(160,200,230,0.25)';
    ctx.beginPath(); ctx.ellipse(cx, cy - 22 * u, 16 * u, 25 * u, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/** HP bar + status pips above a unit on the board. */
export function drawUnitHud(ctx, unit, cx, cy) {
  const w = 40;
  const x = cx - w / 2;
  const y = cy - 58 * (unit.boss ? 1.3 : 1);
  ctx.fillStyle = 'rgba(16,10,26,0.78)';
  rr(ctx, x - 2, y - 2, w + 4, 9, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'hero' ? (frac > 0.35 ? '#5ec46a' : '#e8b64c') : '#e05252';
  if (frac > 0) { rr(ctx, x, y, w * frac, 5, 2); ctx.fill(); }
  // Status pips: guard shield, rooted, cursed.
  let px = x;
  const pip = (icon, color) => {
    ctx.fillStyle = 'rgba(16,10,26,0.8)';
    ctx.beginPath(); ctx.arc(px + 6, y + 14, 7, 0, Math.PI * 2); ctx.fill();
    drawIcon(ctx, icon, px + 6, y + 14, 0.55, color);
    px += 15;
  };
  if (unit.guard > 0) pip('shield', '#9fd0ff');
  if (unit.rooted) pip('leaf', '#6fbf73');
  if (unit.cursed > 0) pip('eye', '#c9a0e8');
  if (unit.cd === 0 && unit.side === 'hero') {
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(x + w + 1, y + 2.5, 3, 0, Math.PI * 2); ctx.fill();
  }
}

/** Big bust portrait for panels and cards. */
export function drawPortrait(ctx, unit, x, y, w, h, t) {
  ctx.save();
  rr(ctx, x, y, w, h, 8);
  ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#4a2c50');
  g.addColorStop(1, '#8a4632');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,190,110,0.25)';
  ctx.beginPath(); ctx.arc(x + w * 0.78, y + h * 0.3, w * 0.34, 0, Math.PI * 2); ctx.fill();
  drawFigure(ctx, unit, x + w / 2, y + h * 1.1, h / 58, t, { still: true });
  ctx.restore();
  rr(ctx, x, y, w, h, 8);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Battle HUD
// ---------------------------------------------------------------------------

export const BTN = {
  attack: { x: PANEL_X + 16, y: 272, w: 214, h: 42 },
  ability: { x: PANEL_X + 242, y: 272, w: 214, h: 42 },
  wait: { x: PANEL_X + 16, y: 322, w: 214, h: 42 },
  undo: { x: PANEL_X + 242, y: 322, w: 214, h: 42 },
  endTurn: { x: PANEL_X + 16, y: 592, w: PANEL_W - 32, h: 44 },
  mute: { x: 1188, y: 10, w: 34, h: 32 },
  help: { x: 1228, y: 10, w: 34, h: 32 },
};

export function drawButton(ctx, rect, label, { enabled = true, active = false, primary = false, sub = null, icon = null } = {}) {
  const g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  if (!enabled) { g.addColorStop(0, '#3a3049'); g.addColorStop(1, '#2e263e'); }
  else if (primary) { g.addColorStop(0, '#c98a2e'); g.addColorStop(1, '#9a621c'); }
  else if (active) { g.addColorStop(0, '#7a4a6e'); g.addColorStop(1, '#5c3654'); }
  else { g.addColorStop(0, '#4a3a63'); g.addColorStop(1, '#382c4e'); }
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = active ? GOLD : 'rgba(232,182,76,0.4)';
  ctx.lineWidth = active ? 2 : 1.2;
  ctx.stroke();
  const color = enabled ? INK : '#8a7f96';
  let tx = rect.x + rect.w / 2;
  if (icon) {
    drawIcon(ctx, icon, rect.x + 22, rect.y + rect.h / 2, 1, enabled ? GOLD : '#8a7f96');
    tx = rect.x + rect.w / 2 + 12;
  }
  text(ctx, label, tx, rect.y + rect.h / 2 - (sub ? 8 : 0), { size: 15, bold: true, color, align: 'center' });
  if (sub) text(ctx, sub, tx, rect.y + rect.h / 2 + 11, { size: 11, color: enabled ? DIM : '#6e637c', align: 'center' });
}

function objectiveText(state) {
  const m = state.mission;
  if (m.objective === 'rout') return 'Objective: rout every ash-born foe';
  if (m.objective === 'survive') return `Objective: survive to round ${m.surviveTurns + 1} (now ${state.round})`;
  if (m.objective === 'seize') return 'Objective: end a hero’s turn on the Lantern Shrine';
  return 'Objective: slay the Emberlord';
}

export function drawTopBar(ctx, view) {
  const { state, score } = view;
  panel(ctx, 18, 8, W - 36, 38);
  drawLantern(ctx, 44, 27, 0.85, view.t);
  text(ctx, 'EMBERFALL TACTICS', 62, 27, { size: 16, bold: true, color: GOLD, font: 'Georgia, serif' });
  text(ctx, state.mission.name, 300, 27, { size: 15, bold: true });
  text(ctx, objectiveText(state), 640, 27, { size: 13.5, color: DIM, align: 'center' });
  text(ctx, `Round ${state.round}`, 1010, 27, { size: 15, bold: true, align: 'center' });
  text(ctx, `Score ${score}`, 1115, 27, { size: 14, color: DIM, align: 'center' });
  drawButton(ctx, BTN.mute, view.muted ? '✕' : '♪', { enabled: true });
  drawButton(ctx, BTN.help, '?', { enabled: true });
}

export function drawTurnOrder(ctx, view) {
  const { state, t } = view;
  panel(ctx, 18, 52, W - 36, 44);
  text(ctx, 'TURN ORDER', 32, 74, { size: 11, bold: true, color: DIM });
  const order = [];
  for (let i = 0; i < state.queue.length; i++) {
    const u = state.units.find((x) => x.id === state.queue[(state.turnPos + i) % state.queue.length]);
    if (u && u.alive) order.push(u);
  }
  let x = 122;
  order.forEach((u, i) => {
    const active = i === 0;
    const w = active ? 118 : 86;
    if (x + w > W - 30) return;
    rr(ctx, x, 58, w, 32, 7);
    ctx.fillStyle = active ? 'rgba(232,182,76,0.28)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = active ? GOLD : u.side === 'hero' ? 'rgba(120,200,255,0.5)' : 'rgba(255,90,70,0.5)';
    ctx.lineWidth = active ? 2 : 1.2;
    ctx.stroke();
    drawIcon(ctx, u.icon, x + 17, 74, 0.95, u.color);
    text(ctx, u.name.split(' ').pop(), x + 30, 68, { size: active ? 13 : 11.5, bold: active });
    // mini HP
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + 30, 79, w - 38, 5);
    ctx.fillStyle = u.side === 'hero' ? '#5ec46a' : '#e05252';
    ctx.fillRect(x + 30, 79, (w - 38) * frac, 5);
    if (active) text(ctx, '▶', x + w - 12, 68, { size: 11, color: GOLD, align: 'center' });
    x += w + 7;
  });
  void t;
}

function statCell(ctx, label, value, x, y) {
  text(ctx, label, x, y, { size: 10.5, color: DIM, bold: true });
  text(ctx, String(value), x + 44, y, { size: 14, bold: true });
}

export function drawSidePanel(ctx, view) {
  const { state, t } = view;
  const unit = view.panelUnit;
  panel(ctx, PANEL_X, BOARD_Y, PANEL_W, 540);
  if (!unit) {
    text(ctx, 'Select a lantern-knight', PANEL_X + PANEL_W / 2, BOARD_Y + 60, { size: 16, color: DIM, align: 'center' });
    return;
  }
  // Unit card.
  drawPortrait(ctx, unit, PANEL_X + 16, BOARD_Y + 12, 104, 128, t);
  const tx = PANEL_X + 134;
  text(ctx, unit.name, tx, BOARD_Y + 26, { size: 22, bold: true, font: 'Georgia, serif' });
  text(ctx, `${unit.title}${unit.side === 'hero' ? ' · Lv ' + unit.level : ''}`, tx, BOARD_Y + 48, { size: 13, color: unit.color, bold: true });
  const terr = TERRAIN[state.grid[unit.y][unit.x]];
  text(ctx, `On: ${terr.name}${terr.cover ? ` (cover ${terr.cover})` : ''}${terr.high ? ' (+range)' : ''}`,
    tx, BOARD_Y + 68, { size: 12, color: DIM });
  // HP bar.
  const hpW = PANEL_W - 134 - 16;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  rr(ctx, tx, BOARD_Y + 80, hpW, 16, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const hg = ctx.createLinearGradient(tx, 0, tx + hpW, 0);
  hg.addColorStop(0, unit.side === 'hero' ? '#3f9e4d' : '#b03a3a');
  hg.addColorStop(1, unit.side === 'hero' ? '#6fd67a' : '#e05252');
  ctx.fillStyle = hg;
  if (frac > 0) { rr(ctx, tx, BOARD_Y + 80, hpW * frac, 16, 4); ctx.fill(); }
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, tx + hpW / 2, BOARD_Y + 88, { size: 12, bold: true, align: 'center' });
  // Stats grid.
  const sy = BOARD_Y + 114;
  statCell(ctx, 'ATK', unit.atk, tx, sy);
  statCell(ctx, 'DEF', unit.def + (unit.guard > 0 ? '+4' : ''), tx + 104, sy);
  statCell(ctx, 'MOVE', unit.move, tx + 208, sy);
  statCell(ctx, 'RANGE', `${unit.range[0]}–${unit.range[1]}`, tx, sy + 24);
  statCell(ctx, 'SPD', unit.speed, tx + 104, sy + 24);
  statCell(ctx, 'ACC', unit.acc + (unit.cursed > 0 ? '−25' : ''), tx + 208, sy + 24);

  // Action buttons (only meaningful for the active hero; main sets states).
  const b = view.buttons;
  drawButton(ctx, BTN.attack, 'Attack', b.attack);
  drawButton(ctx, BTN.ability, unit.ability.name, {
    ...b.ability,
    sub: unit.cd > 0 ? `cooldown ${unit.cd}` : 'ready',
    icon: unit.icon,
  });
  drawButton(ctx, BTN.wait, 'Wait', b.wait);
  drawButton(ctx, BTN.undo, 'Undo Move', b.undo);

  // Preview / info box.
  panel(ctx, PANEL_X + 16, 374, PANEL_W - 32, 66, 'rgba(20,14,36,0.9)');
  if (view.preview) {
    const p = view.preview;
    text(ctx, `${unit.name} → ${p.targetName}`, PANEL_X + 30, 392, { size: 14, bold: true });
    text(ctx, `Damage ${p.dmg}${p.lethal ? '  ·  LETHAL' : ''}`, PANEL_X + 30, 414, {
      size: 15, bold: true, color: p.lethal ? '#ff8a6a' : GOLD,
    });
    text(ctx, `Hit ${p.acc}%${p.flank ? '  ·  flanked +2' : ''}${p.note ? '  ·  ' + p.note : ''}`,
      PANEL_X + PANEL_W - 30, 414, { size: 14, color: DIM, align: 'right' });
    text(ctx, `Target HP ${p.targetHp}/${p.targetMaxHp}`, PANEL_X + PANEL_W - 30, 392, { size: 12.5, color: DIM, align: 'right' });
  } else if (view.abilityInfo) {
    text(ctx, unit.ability.name, PANEL_X + 30, 390, { size: 14, bold: true, color: GOLD });
    wrapText(ctx, unit.ability.desc, PANEL_X + 30, 408, PANEL_W - 60, 16, { size: 12.5, color: DIM });
  } else {
    wrapText(ctx, view.hint ?? '', PANEL_X + 30, 392, PANEL_W - 60, 17, { size: 13, color: DIM });
  }

  // Battle log.
  text(ctx, 'BATTLE LOG', PANEL_X + 16, 456, { size: 11, bold: true, color: DIM });
  const lines = state.log.slice(-7);
  lines.forEach((entry, i) => {
    const color = entry.tone === 'good' ? '#9fe8a8' : entry.tone === 'bad' ? '#ff9a8a' : DIM;
    text(ctx, entry.text, PANEL_X + 16, 476 + i * 16.5, { size: 12.5, color });
  });

  drawButton(ctx, BTN.endTurn, view.endTurnLabel ?? 'End Turn  (Space)', { ...b.endTurn, primary: true });
}

export function drawHintBar(ctx, view) {
  panel(ctx, 18, 656, COLS * TILE, 46);
  text(ctx, view.message ?? '', 34, 672, { size: 14.5, bold: true, color: GOLD });
  text(ctx, 'Click tile: move · Click foe: attack · Tab: next knight · Arrows/WASD + Enter: cursor · Esc: cancel · H: help',
    34, 691, { size: 11.5, color: DIM });
}

// ---------------------------------------------------------------------------
// Board: highlights, units, effects
// ---------------------------------------------------------------------------

export function drawBoard(ctx, view) {
  const { state, t } = view;
  drawBoardBase(ctx);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, t);

  // Movement range (blue) with cost pips on the fringe.
  if (view.reachable) {
    for (const node of view.reachable.values()) {
      if (node.cost === 0) continue;
      const px = BOARD_X + node.x * TILE;
      const py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(80,160,255,0.26)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,215,255,0.8)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
    }
  }
  // Ability area-of-effect preview (ember orange).
  if (view.aoeTiles) {
    for (const { x, y } of view.aoeTiles) {
      const px = BOARD_X + x * TILE;
      const py = BOARD_Y + y * TILE;
      ctx.fillStyle = `rgba(255,110,40,${0.4 + 0.14 * Math.sin(t * 6)})`;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#ffb060';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // Path preview dots.
  if (view.pathPreview?.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const step of view.pathPreview.slice(1)) {
      const c = tileCenter(step.x, step.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Attackable targets (red pulsing brackets).
  if (view.targetIds) {
    for (const id of view.targetIds) {
      const u = state.units.find((x) => x.id === id);
      if (!u || !u.alive) continue;
      const px = BOARD_X + u.x * TILE;
      const py = BOARD_Y + u.y * TILE;
      const pulse = 3 + Math.sin(t * 5) * 1.6;
      ctx.strokeStyle = '#ff5040';
      ctx.lineWidth = 3.4;
      const L = 13;
      for (const [cx, cy, sx, sy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * pulse, cy + sy * (pulse + L));
        ctx.lineTo(cx + sx * pulse, cy + sy * pulse);
        ctx.lineTo(cx + sx * (pulse + L), cy + sy * pulse);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,60,40,0.16)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    }
  }
  // Healable allies (green brackets) during Mend targeting.
  if (view.allyIds) {
    for (const id of view.allyIds) {
      const u = state.units.find((x) => x.id === id);
      if (!u || !u.alive) continue;
      const px = BOARD_X + u.x * TILE;
      const py = BOARD_Y + u.y * TILE;
      ctx.fillStyle = `rgba(90,220,120,${0.2 + 0.1 * Math.sin(t * 6)})`;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#6fd67a';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // Selected / active unit ring + hover cursor.
  const ring = (x, y, color, width) => {
    const c = tileCenter(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + TILE / 2 - 7, 24, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  };
  if (view.activeUnit?.alive) ring(view.activeUnit.x, view.activeUnit.y, GOLD, 3);
  if (view.hoverTile) {
    const px = BOARD_X + view.hoverTile.x * TILE;
    const py = BOARD_Y + view.hoverTile.y * TILE;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  if (view.cursorTile) {
    const px = BOARD_X + view.cursorTile.x * TILE;
    const py = BOARD_Y + view.cursorTile.y * TILE;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.setLineDash([]);
  }

  // Units sorted by row so lower ones overlap correctly.
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const anim = view.anim?.get(u.id);
    const c = anim ? { x: anim.x, y: anim.y } : tileCenter(u.x, u.y);
    const feetY = c.y + TILE / 2 - 6;
    drawFigure(ctx, u, c.x, feetY, 1.0, t, {
      lunge: anim?.lunge ?? 0, lungeX: anim?.lungeX ?? 0, lungeY: anim?.lungeY ?? 0,
      flash: anim?.flash ?? 0, flip: u.side === 'enemy',
      weaponAngle: anim?.weaponAngle,
    });
    if (!anim?.hideHud) drawUnitHud(ctx, u, c.x, feetY);
    if (view.activeUnit?.id === u.id) {
      const bounce = Math.abs(Math.sin(t * 4)) * 5;
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      const ay = feetY - 66 * (u.boss ? 1.3 : 1) - bounce;
      ctx.moveTo(c.x - 7, ay); ctx.lineTo(c.x + 7, ay); ctx.lineTo(c.x, ay + 9);
      ctx.closePath(); ctx.fill();
    }
  }

  drawFx(ctx, view);
}

export function drawFx(ctx, view) {
  const fx = view.fx;
  if (!fx) return;
  for (const p of fx.projectiles) {
    const x = p.x + (p.tx - p.x) * p.t;
    const y = p.y + (p.ty - p.y) * p.t - Math.sin(p.t * Math.PI) * 46;
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(255,176,96,0.55)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.strokeStyle = '#fff3c8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
      ctx.fillStyle = '#ffb060';
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(5, -4.5); ctx.lineTo(5, 4.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, 13);
      g.addColorStop(0, '#fff3c8');
      g.addColorStop(0.45, p.kind === 'holy' ? '#ffe9a8' : '#ff8a3c');
      g.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const p of fx.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of fx.floaters) {
    const k = f.t / f.life;
    ctx.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    text(ctx, f.text, f.x, f.y - k * 44, {
      size: f.big ? 26 : 19, bold: true, color: f.color, align: 'center', font: 'Georgia, serif',
    });
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Title + campaign screens
// ---------------------------------------------------------------------------

export function drawTitle(ctx, view) {
  const { t } = view;
  // The great isle the company stands on.
  ctx.fillStyle = '#3d4a2e';
  ctx.beginPath();
  ctx.ellipse(640, 560, 470, 92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1c3e';
  ctx.beginPath();
  ctx.moveTo(190, 585); ctx.lineTo(1090, 585); ctx.lineTo(820, 700); ctx.lineTo(640, 716); ctx.lineTo(450, 695);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 9; i++) {
    pine(ctx, 250 + i * 98 + tileHash(i, 2, 4) * 30, 545 + (i % 3) * 16, 1.5, '#2f4725');
  }
  // Hero lineup with lanterns.
  view.heroes.forEach((u, i) => {
    const x = 330 + i * 124;
    const y = 598 - Math.abs(i - 2.5) * 7;
    drawFigure(ctx, u, x, y, 1.55, t, {});
    text(ctx, u.name, x, y + 20, { size: 14, bold: true, align: 'center', color: INK });
    text(ctx, CLASSES[u.kind].name, x, y + 38, { size: 11.5, align: 'center', color: DIM });
  });
  // Title block.
  text(ctx, 'EMBERFALL', 640, 118, { size: 84, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
  text(ctx, 'T A C T I C S', 640, 178, { size: 40, bold: true, align: 'center', color: INK, font: 'Georgia, serif' });
  text(ctx, 'Lanterns of the Ashen Isles', 640, 222, { size: 21, align: 'center', color: '#ffb98a', font: 'Georgia, serif' });
  drawLantern(ctx, 330, 128, 1.7, t);
  drawLantern(ctx, 950, 128, 1.7, t + 1.3);
  wrapText(ctx, 'Lead six lantern-knights across floating isles where the ember-fire spreads tile to tile each round — the terrain itself is fighting. Use cover, high ground and the flames against the ash-born.',
    640, 262, 760, 21, { size: 15.5, color: DIM, align: 'center' });
  const pulse = 0.72 + 0.28 * Math.sin(t * 3.2);
  ctx.globalAlpha = pulse;
  text(ctx, 'Click or press Enter to light the lanterns', 640, 330, { size: 20, bold: true, align: 'center', color: INK });
  ctx.globalAlpha = 1;
  text(ctx, '5-mission campaign · 6 classes · spreading fire · enemy AI · H for help · M to mute',
    640, 362, { size: 13, align: 'center', color: DIM });
}

export const CAMPAIGN_NODES = [
  { x: 170, y: 520 }, { x: 350, y: 392 }, { x: 545, y: 478 }, { x: 685, y: 322 }, { x: 800, y: 196 },
];
export const BEGIN_BTN = { x: 948, y: 596, w: 300, h: 52 };

export function drawCampaign(ctx, view) {
  const { t, progress, selected } = view;
  text(ctx, 'THE ASHEN ISLES', 40, 52, { size: 34, bold: true, color: GOLD, font: 'Georgia, serif' });
  text(ctx, 'Choose the next isle to relight. Stars and levels carry through the campaign.',
    40, 86, { size: 14.5, color: DIM });
  // Path between isles.
  ctx.strokeStyle = 'rgba(232,182,76,0.55)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  CAMPAIGN_NODES.forEach((n, i) => (i === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  CAMPAIGN_NODES.forEach((n, i) => {
    const done = progress.stars[i] > 0;
    const unlocked = i === 0 || progress.stars[i - 1] > 0;
    const bob = Math.sin(t * 0.8 + i * 1.7) * 4;
    // Isle body.
    ctx.fillStyle = unlocked ? '#4d5c36' : '#3a3448';
    ctx.beginPath(); ctx.ellipse(n.x, n.y + bob, 74, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = unlocked ? '#33244a' : '#241c33';
    ctx.beginPath();
    ctx.moveTo(n.x - 74, n.y + bob + 6); ctx.lineTo(n.x + 74, n.y + bob + 6);
    ctx.lineTo(n.x + 16, n.y + bob + 62); ctx.lineTo(n.x - 20, n.y + bob + 52);
    ctx.closePath(); ctx.fill();
    pine(ctx, n.x - 34, n.y + bob - 8, 1.15, unlocked ? '#35502a' : '#2c2838');
    pine(ctx, n.x + 40, n.y + bob - 4, 0.9, unlocked ? '#2f4725' : '#262233');
    if (i === 4) flame(ctx, n.x, n.y + bob - 16, 1.6, t, 9);
    else drawLantern(ctx, n.x, n.y + bob - 26, 1.25, t + i);
    if (selected === i) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(n.x, n.y + bob, 86, 34, 0, 0, Math.PI * 2); ctx.stroke();
    }
    text(ctx, MISSIONS[i].name, n.x, n.y + bob + 84, {
      size: 15, bold: true, align: 'center', color: unlocked ? INK : '#7a7089',
    });
    if (done) {
      for (let s = 0; s < 3; s++) {
        text(ctx, '★', n.x - 22 + s * 22, n.y + bob + 106, {
          size: 19, align: 'center', color: s < progress.stars[i] ? GOLD : 'rgba(255,255,255,0.22)',
        });
      }
    } else if (!unlocked) {
      text(ctx, 'locked', n.x, n.y + bob + 104, { size: 12, align: 'center', color: '#7a7089' });
    }
  });
  // Roster + mission panel.
  panel(ctx, 928, 104, 334, 556);
  text(ctx, 'THE LANTERN COMPANY', 948, 130, { size: 13, bold: true, color: DIM });
  view.heroes.forEach((u, i) => {
    const y = 152 + i * 52;
    drawPortrait(ctx, u, 948, y, 44, 44, t);
    text(ctx, `${u.name} · ${CLASSES[u.kind].name}`, 1004, y + 12, { size: 14.5, bold: true });
    const p = progress.heroes[i];
    text(ctx, `Lv ${p.level} · XP ${p.xp}/100`, 1004, y + 31, { size: 12, color: DIM });
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(1130, y + 25, 110, 7);
    ctx.fillStyle = GOLD;
    ctx.fillRect(1130, y + 25, 110 * Math.min(1, p.xp / 100), 7);
  });
  const m = MISSIONS[selected];
  text(ctx, m.name, 948, 486, { size: 19, bold: true, color: GOLD, font: 'Georgia, serif' });
  wrapText(ctx, m.brief, 948, 512, 296, 18, { size: 13.5, color: INK });
  const unlocked = selected === 0 || progress.stars[selected - 1] > 0;
  drawButton(ctx, BEGIN_BTN, unlocked ? 'Begin Mission' : 'Locked — finish the previous isle',
    { enabled: unlocked, primary: true });
}

// ---------------------------------------------------------------------------
// Overlays: victory/defeat, level-up choice, help
// ---------------------------------------------------------------------------

export const OVERLAY_BTN = { x: 490, y: 520, w: 300, h: 52 };
export const UPGRADE_CARDS = [0, 1, 2].map((i) => ({ x: 290 + i * 245, y: 330, w: 225, h: 190 }));

export function drawEndOverlay(ctx, view) {
  const { state, t, result } = view;
  ctx.fillStyle = 'rgba(14,8,26,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 340, 130, 600, 450);
  const win = state.over === 'victory';
  drawLantern(ctx, 640, 205, 2.1, t);
  text(ctx, win ? 'THE LANTERN BURNS AGAIN' : 'THE LANTERNS GO DARK', 640, 268, {
    size: 33, bold: true, align: 'center', color: win ? GOLD : '#ff9a8a', font: 'Georgia, serif',
  });
  text(ctx, state.mission.name, 640, 302, { size: 16, align: 'center', color: DIM });
  if (win) {
    for (let s = 0; s < 3; s++) {
      text(ctx, '★', 580 + s * 60, 352, {
        size: 46, align: 'center', color: s < result.stars ? GOLD : 'rgba(255,255,255,0.18)',
      });
    }
  }
  const rows = [
    ['Rounds', state.round],
    ['Foes turned to ash', state.kills],
    ['Knights standing', `${result.heroesAlive} / 6`],
    ['Score', result.score],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, 480, 402 + i * 27, { size: 15, color: DIM });
    text(ctx, String(value), 800, 402 + i * 27, { size: 15, bold: true, align: 'right' });
  });
  drawButton(ctx, OVERLAY_BTN, win ? 'Continue' : 'Return to the Isles', { primary: true });
}

export function drawLevelUp(ctx, view) {
  const { t, hero, choices } = view;
  ctx.fillStyle = 'rgba(14,8,26,0.78)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'LEVEL UP!', 640, 150, { size: 44, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
  drawPortrait(ctx, hero, 596, 186, 88, 104, t);
  text(ctx, `${hero.name} the ${CLASSES[hero.kind].name} reaches level ${hero.level + 1} — choose a blessing:`,
    640, 312, { size: 16.5, align: 'center' });
  choices.forEach((choice, i) => {
    const card = UPGRADE_CARDS[i];
    panel(ctx, card.x, card.y, card.w, card.h, 'rgba(38,26,58,0.97)');
    drawLantern(ctx, card.x + card.w / 2, card.y + 52, 1.5, t + i);
    text(ctx, choice.name, card.x + card.w / 2, card.y + 108, { size: 19, bold: true, align: 'center', color: GOLD });
    wrapText(ctx, choice.desc, card.x + card.w / 2, card.y + 136, card.w - 36, 17,
      { size: 13.5, color: DIM, align: 'center' });
    text(ctx, `press ${i + 1}`, card.x + card.w / 2, card.y + card.h - 20, { size: 11.5, color: DIM, align: 'center' });
  });
}

export function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(14,8,26,0.82)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 240, 70, 800, 580);
  text(ctx, 'HOW TO PLAY', 640, 112, { size: 30, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
  const colX = [285, 665];
  const left = [
    ['Your turn', 'Units act in initiative order (top bar). On a knight’s turn: click a blue tile to move, then click a red-bracketed foe to attack — or use their signature ability. Undo Move refunds the move before you act.'],
    ['Controls', 'Mouse, or Arrows/WASD + Enter for the cursor. Tab cycles knights, Space ends the turn, Esc cancels, H help, M mute.'],
    ['Flanking', 'A foe with your ally beside them is flanked: +2 damage, and Vex’s Backstab ignores armour entirely.'],
  ];
  const right = [
    ['Terrain', 'Emberwood: cover 25. Ruins: cover 35, +2 DEF. High ground: +1 range and +10 accuracy for shooters. Cloudsea cannot be crossed.'],
    ['The fire', 'Burning ember tiles wound whoever stands in them each round and spread to grass and forest. Ignis lights them on purpose; the Emberlord rains them on you.'],
    ['Campaign', 'Five isles, four objectives. Knights gain XP for kills and victories; level-ups grant a chosen blessing. Stars reward speed and keeping everyone alive.'],
  ];
  const drawCol = (items, x) => {
    let y = 152;
    for (const [head, body] of items) {
      text(ctx, head, x, y, { size: 16, bold: true, color: GOLD });
      y = wrapText(ctx, body, x, y + 24, 335, 18, { size: 13.5, color: INK }) + 14;
    }
  };
  drawCol(left, colX[0]);
  drawCol(right, colX[1]);
  text(ctx, 'Click anywhere or press H / Esc to close', 640, 618, { size: 13.5, color: DIM, align: 'center' });
  void view;
}
