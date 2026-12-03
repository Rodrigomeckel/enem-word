// Helpers de desenho 2D compartilhados pela arte do mundo.
import { hashStr, mulberry32 } from '../utils/rng.js';

export const T = 32; // tamanho do tile em px

export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** amt em [-1, 1]: negativo escurece, positivo clareia. */
export function shade(h, amt) {
  const [r, g, b] = hex(h);
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const f = (c) => Math.round((t - c) * p + c).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

export function R(ctx, col, x, y, w, h) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function RR(ctx, col, x, y, w, h, r = 3) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function ellipse(ctx, col, cx, cy, rx, ry) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export const softShadow = (ctx, cx, cy, rx, ry, a = 0.28) => ellipse(ctx, `rgba(10,6,30,${a})`, cx, cy, rx, ry);

/** Gerador determinístico por string (decoração estável entre recarregamentos). */
export const rngFor = (key) => mulberry32(hashStr(String(key)));

export function text(ctx, str, x, y, { size = 8, col = '#fff', align = 'center', weight = 'bold', font = 'monospace' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = col;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** Balão de fala com cauda (coordenadas em px de tela, âncora = ponta da cauda). */
export function speechBubble(ctx, str, ax, ay, { maxChars = 22, font = '600 13px Nunito, system-ui, sans-serif', bg = '#fffdf5', fg = '#241c44', border = '#241c44' } = {}) {
  const words = String(str).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) { lines.push(cur.trim()); cur = w; } else cur = `${cur} ${w}`;
  }
  if (cur.trim()) lines.push(cur.trim());
  ctx.font = font;
  const lh = 16;
  const w = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) + 18;
  const h = lines.length * lh + 12;
  const x = Math.round(ax - w / 2);
  const y = Math.round(ay - h - 8);
  ctx.save();
  ctx.fillStyle = 'rgba(10,6,30,.28)';
  ctx.beginPath(); ctx.roundRect(x + 2, y + 3, w, h, 8); ctx.fill();
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax - 6, y + h - 1); ctx.lineTo(ax, y + h + 7); ctx.lineTo(ax + 6, y + h - 1); ctx.closePath();
  ctx.fillStyle = bg; ctx.fill();
  ctx.beginPath(); ctx.moveTo(ax - 6, y + h); ctx.lineTo(ax, y + h + 7); ctx.lineTo(ax + 6, y + h); ctx.stroke();
  ctx.fillStyle = bg; ctx.fillRect(ax - 5, y + h - 2, 10, 3);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, ax, y + 6 + lh / 2 + i * lh));
  ctx.restore();
}
