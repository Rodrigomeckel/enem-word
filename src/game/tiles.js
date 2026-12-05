// Camada estática do mundo (pisos, paredes, sombras, luz). Desenhada UMA vez em um canvas
// offscreen; durante o jogo só recortamos a área visível (barato mesmo em celulares).
import { T, makeCanvas, R, shade, ellipse, rngFor } from './draw-utils.js';
import { hashStr } from '../utils/rng.js';

export const STYLES = {
  wood:  { a: '#b98350', b: '#a97641', line: '#8a5a30', wall: '#5b3f8c', wain: '#46306f', trim: '#e9b872', glow: '#ffd9a0' },
  lab:   { a: '#e6f4f2', b: '#cfe7e4', line: '#a9d3cf', wall: '#2e8fa8', wain: '#237689', trim: '#e8f7f7', glow: '#c6f5ff' },
  math:  { a: '#1f6f66', b: '#1a625a', line: '#3a9a8d', wall: '#2f6f5b', wain: '#245847', trim: '#ffd23f', glow: '#b8ffe0' },
  plaza: { a: '#cdbb9c', b: '#bfab8a', line: '#a28f6e', wall: '#d9805b', wain: '#b9634a', trim: '#fff1d6', glow: '#fff0c0' },
  human: { a: '#c97b4a', b: '#bb6e3f', line: '#9d5a31', wall: '#c2873d', wain: '#a06c2c', trim: '#ffe2a8', glow: '#ffe3a8' },
  lang:  { a: '#7b6bd6', b: '#7060cc', line: '#5f50b8', wall: '#d05a8e', wain: '#ae4474', trim: '#ffd3e6', glow: '#ffd9f0' },
  arena: { a: '#2d54a8', b: '#264a98', line: '#e9eefc', wall: '#2b3d8f', wain: '#1f2d70', trim: '#ff7a45', glow: '#cfe0ff' },
  fame:  { a: '#2b2050', b: '#251b45', line: '#d4a73a', wall: '#3b1f5e', wain: '#2c1747', trim: '#f2c14e', glow: '#ffe9a8' },
  essay: { a: '#efe3c0', b: '#e4d5a8', line: '#c9b783', wall: '#3b5aa8', wain: '#2d4688', trim: '#ffd23f', glow: '#fff3c4' },
  shop:  { a: '#f7ead8', b: '#efd9c1', line: '#dcbd9f', wall: '#e0577f', wain: '#b8406a', trim: '#ffe08a', glow: '#ffd2b0' },
  door:  { a: '#d7b27a', b: '#c9a36a', line: '#a98350', wall: '#5b3f8c', wain: '#46306f', trim: '#e9b872', glow: '#ffd9a0' },
};

const CAP = { base: '#241c44', hi: '#3b3066', lo: '#181233' };
const VOID = { base: '#17133a', dot: '#221d52', tuft: '#2a3b6a' };

const tileAt = (w, x, y) => (x < 0 || y < 0 || x >= w.w || y >= w.h ? { k: 'void', s: null } : w.tiles[y][x]);
const isFloor = (t) => t.k === 'floor' || t.k === 'door';

// ───── pisos ─────
function floorTile(ctx, st, style, tx, ty) {
  const S = STYLES[style] || STYLES.plaza;
  const h = hashStr(`${tx},${ty}`);
  const x0 = 0;
  const y0 = 0;
  R(ctx, S.a, x0, y0, T, T);
  switch (style) {
    case 'wood':
      for (let i = 0; i < 4; i++) {
        const y = i * 8;
        const tone = ((h >> (i * 2)) & 3) - 1;
        R(ctx, tone > 0 ? shade(S.a, 0.06) : tone < 0 ? S.b : S.a, 0, y, T, 8);
        R(ctx, S.line, 0, y, T, 1);
        const seam = ((tx * 7 + ty * 3 + i * 11) % 4) * 8 + 4;
        R(ctx, S.line, seam, y, 1, 8);
        R(ctx, shade(S.a, 0.16), 2, y + 3, 10, 1);
      }
      break;
    case 'lab':
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) R(ctx, (i + j) % 2 ? S.b : S.a, i * 16, j * 16, 16, 16);
      R(ctx, S.line, 0, 0, T, 1); R(ctx, S.line, 0, 0, 1, T); R(ctx, S.line, 16, 0, 1, T); R(ctx, S.line, 0, 16, T, 1);
      R(ctx, 'rgba(255,255,255,.55)', 3, 3, 5, 1);
      break;
    case 'math':
      R(ctx, S.b, 0, 0, T, T);
      for (let i = 0; i < T; i += 8) { R(ctx, 'rgba(255,255,255,.10)', i, 0, 1, T); R(ctx, 'rgba(255,255,255,.10)', 0, i, T, 1); }
      R(ctx, 'rgba(255,255,255,.22)', 0, 0, T, 1); R(ctx, 'rgba(255,255,255,.22)', 0, 0, 1, T);
      if (h % 9 === 0) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = 'bold 10px monospace'; ctx.fillText(['π', '∑', '√', '∞', 'x²'][h % 5], 8, 20); }
      break;
    case 'plaza': {
      R(ctx, S.a, 0, 0, T, T);
      const off = (ty % 2) * 8;
      for (let row = 0; row < 2; row++) {
        for (let c = -1; c < 3; c++) {
          const bx = c * 16 + (row % 2 ? 8 : 0) + off - (off ? 8 : 0);
          const tone = (hashStr(`${tx},${ty},${row},${c}`) % 3) - 1;
          R(ctx, tone > 0 ? shade(S.a, 0.07) : tone < 0 ? S.b : S.a, bx + 1, row * 16 + 1, 14, 14);
          R(ctx, S.line, bx, row * 16, 16, 1); R(ctx, S.line, bx, row * 16, 1, 16);
        }
      }
      break;
    }
    case 'human':
      R(ctx, S.b, 0, 0, T, T);
      ctx.fillStyle = S.a;
      ctx.beginPath(); ctx.moveTo(16, 2); ctx.lineTo(30, 16); ctx.lineTo(16, 30); ctx.lineTo(2, 16); ctx.closePath(); ctx.fill();
      R(ctx, S.line, 0, 0, T, 1); R(ctx, S.line, 0, 0, 1, T);
      R(ctx, shade(S.a, 0.25), 14, 14, 4, 4);
      break;
    case 'lang':
      R(ctx, S.b, 0, 0, T, T);
      for (let i = 0; i < T; i += 4) for (let j = 0; j < T; j += 4) if ((i + j + tx * 4 + ty * 4) % 8 === 0) R(ctx, S.a, i, j, 2, 2);
      R(ctx, 'rgba(255,255,255,.07)', 0, 0, T, 2);
      break;
    case 'arena': {
      R(ctx, (tx + ty) % 2 ? S.b : S.a, 0, 0, T, T);
      R(ctx, 'rgba(255,255,255,.05)', 0, 0, T, 1);
      const up = isFloor(tileAt(st, tx, ty - 1)) && tileAt(st, tx, ty - 1).s === 'arena';
      const dn = isFloor(tileAt(st, tx, ty + 1)) && tileAt(st, tx, ty + 1).s === 'arena';
      const lf = tileAt(st, tx - 1, ty).s === 'arena' && isFloor(tileAt(st, tx - 1, ty));
      const rt = tileAt(st, tx + 1, ty).s === 'arena' && isFloor(tileAt(st, tx + 1, ty));
      if (!up) R(ctx, S.line, 0, 3, T, 2);
      if (!dn) R(ctx, S.line, 0, T - 5, T, 2);
      if (!lf) R(ctx, S.line, 3, 0, 2, T);
      if (!rt) R(ctx, S.line, T - 5, 0, 2, T);
      break;
    }
    case 'fame':
      R(ctx, (tx + ty) % 2 ? S.b : S.a, 0, 0, T, T);
      R(ctx, 'rgba(212,167,58,.35)', 0, 0, T, 1); R(ctx, 'rgba(212,167,58,.35)', 0, 0, 1, T);
      if ((tx + ty) % 2 === 0) { ctx.fillStyle = 'rgba(212,167,58,.55)'; ctx.beginPath(); ctx.moveTo(16, 10); ctx.lineTo(22, 16); ctx.lineTo(16, 22); ctx.lineTo(10, 16); ctx.closePath(); ctx.fill(); }
      break;
    case 'essay': // piso de papel pautado
      R(ctx, (tx + ty) % 2 ? S.b : S.a, 0, 0, T, T);
      R(ctx, 'rgba(63,120,200,.28)', 0, 10, T, 1); R(ctx, 'rgba(63,120,200,.28)', 0, 22, T, 1);
      if (tx % 4 === 0) R(ctx, 'rgba(220,80,100,.35)', 6, 0, 1, T);
      break;
    case 'shop': // piso xadrez creme com brilho
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) R(ctx, (i + j + tx + ty) % 2 ? S.b : S.a, i * 16, j * 16, 16, 16);
      R(ctx, S.line, 0, 0, T, 1); R(ctx, S.line, 0, 0, 1, T);
      R(ctx, 'rgba(255,255,255,.6)', 3, 3, 4, 1);
      if (h % 7 === 0) { R(ctx, '#ffd2e4', 22, 20, 2, 2); R(ctx, '#ffd2e4', 21, 21, 4, 1); }
      break;
    case 'door':
      R(ctx, S.a, 0, 0, T, T);
      for (let i = 0; i < 4; i++) R(ctx, S.line, 0, i * 8, T, 1);
      R(ctx, 'rgba(255,255,255,.18)', 0, 0, T, 3);
      break;
    default:
      break;
  }
}

// ───── paredes ─────
function wallFace(ctx, style, tx, ty, win) {
  const S = STYLES[style] || STYLES.plaza;
  R(ctx, S.wall, 0, 0, T, T);
  R(ctx, shade(S.wall, 0.22), 0, 0, T, 3);
  R(ctx, shade(S.wall, -0.18), 0, 3, T, 1);
  const brick = style === 'plaza';
  if (style === 'shop') { // toldo listrado rosa e creme
    for (let x = 0; x < T; x += 8) if (Math.floor((tx * T + x) / 8) % 2) R(ctx, '#fff1f5', x, 4, 8, 15);
  }
  for (let y = 5; y < 20; y += 5) {
    if (brick) {
      R(ctx, 'rgba(0,0,0,.14)', 0, y, T, 1);
      const off = ((y / 5) % 2) * 8;
      for (let x = off; x < T; x += 16) R(ctx, 'rgba(0,0,0,.14)', x, y - 5, 1, 5);
    } else if ((tx + y) % 2 === 0) R(ctx, 'rgba(255,255,255,.05)', 0, y, T, 4);
  }
  // lambri + rodapé
  R(ctx, S.wain, 0, 20, T, 12);
  R(ctx, S.trim, 0, 19, T, 2);
  R(ctx, shade(S.wain, -0.25), 0, 29, T, 3);
  R(ctx, 'rgba(255,255,255,.08)', 0, 22, T, 1);
  for (let x = 4; x < T; x += 8) R(ctx, 'rgba(0,0,0,.12)', x, 22, 1, 7);
  if (win) {
    R(ctx, '#f6f1e4', 5, 3, 22, 17);
    const g = ctx.createLinearGradient(0, 5, 0, 18);
    g.addColorStop(0, '#7fcbff'); g.addColorStop(1, '#d7f1ff');
    ctx.fillStyle = g; ctx.fillRect(7, 5, 18, 13);
    R(ctx, '#f6f1e4', 15, 5, 2, 13); R(ctx, '#f6f1e4', 7, 11, 18, 2);
    R(ctx, 'rgba(255,255,255,.7)', 9, 7, 4, 1);
    R(ctx, S.wain, 3, 19, 26, 2);
  }
}

function wallCap(ctx, tx, ty) {
  R(ctx, CAP.base, 0, 0, T, T);
  R(ctx, CAP.hi, 0, 0, T, 2);
  R(ctx, CAP.lo, 0, T - 3, T, 3);
  if ((tx + ty) % 2 === 0) R(ctx, 'rgba(255,255,255,.04)', 4, 8, 24, 14);
}

function voidTile(ctx, tx, ty) {
  R(ctx, VOID.base, 0, 0, T, T);
  const rng = rngFor(`v${tx},${ty}`);
  for (let i = 0; i < 5; i++) R(ctx, VOID.dot, Math.floor(rng() * 30), Math.floor(rng() * 30), 2, 2);
  if (rng() < 0.18) { R(ctx, VOID.tuft, Math.floor(rng() * 26) + 2, Math.floor(rng() * 24) + 4, 1, 3); R(ctx, VOID.tuft, Math.floor(rng() * 26) + 2, Math.floor(rng() * 24) + 4, 1, 2); }
  if (rng() < 0.05) { R(ctx, '#ffe9a8', Math.floor(rng() * 28) + 2, Math.floor(rng() * 28) + 2, 2, 2); }
}

function rug(ctx, o) {
  const x = o.x * T;
  const y = o.y * T;
  const w = o.w * T;
  const h = o.h * T;
  const pal = [['#c4473a', '#f2c14e', '#8e2f27'], ['#3b6fd6', '#ffd23f', '#294f9c']][o.variant || 0];
  ctx.save();
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = pal[2]; ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 10); ctx.fill();
  ctx.fillStyle = pal[0]; ctx.beginPath(); ctx.roundRect(x + 8, y + 8, w - 16, h - 16, 7); ctx.fill();
  ctx.strokeStyle = pal[1]; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.beginPath(); ctx.roundRect(x + 13, y + 13, w - 26, h - 26, 4); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = pal[1];
  const cx = x + w / 2; const cy = y + h / 2;
  ctx.beginPath(); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx, cy + 12); ctx.lineTo(cx - 12, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal[0]; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Constrói o canvas estático do mundo inteiro. */
export function buildBackground(world) {
  const W = world.w * T;
  const H = world.h * T;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const tile = makeCanvas(T, T);
  const tctx = tile.getContext('2d');

  for (let ty = 0; ty < world.h; ty++) {
    for (let tx = 0; tx < world.w; tx++) {
      const t = world.tiles[ty][tx];
      tctx.clearRect(0, 0, T, T);
      if (t.k === 'void') voidTile(tctx, tx, ty);
      else if (t.k === 'floor') floorTile(tctx, world, t.s, tx, ty);
      else if (t.k === 'door') floorTile(tctx, world, 'door', tx, ty);
      else if (t.k === 'wall') {
        const south = tileAt(world, tx, ty + 1);
        const north = tileAt(world, tx, ty - 1);
        if (isFloor(south)) {
          let st = south.s === 'door' ? (north.s || 'plaza') : south.s;
          if (south.s === 'plaza' && isFloor(north) && north.s !== 'plaza') st = north.s;
          const win = ty === 1 && tx % 4 === 1 && isFloor(south);
          wallFace(tctx, st, tx, ty, win);
        } else wallCap(tctx, tx, ty);
      }
      ctx.drawImage(tile, tx * T, ty * T);
    }
  }

  // Caminhos e detalhes do pátio
  const plaza = world.rooms.find((r) => r.id === 'escola');
  if (plaza) {
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = '#fff3d6';
    [[7, 2], [20, 2], [33, 2], [28, 2], [36, 2]].forEach(([x, w]) => ctx.fillRect(x * T, plaza.y * T, w * T, plaza.h * T));
    ctx.fillRect(plaza.x * T, 13 * T, plaza.w * T, T);
    ctx.restore();
    // praça central ao redor da fonte
    const cx = 20.5 * T; const cy = 13.5 * T;
    ctx.save();
    ctx.strokeStyle = 'rgba(122,98,64,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 3.1 * T, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([10, 8]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 3.6 * T, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // tapetes (camada de chão)
  world.objects.filter((o) => o.type === 'rug').forEach((o) => rug(ctx, o));

  // oclusão ambiente: sombra projetada pelas paredes sobre o piso
  for (let ty = 0; ty < world.h; ty++) {
    for (let tx = 0; tx < world.w; tx++) {
      const t = world.tiles[ty][tx];
      if (!isFloor(t)) continue;
      const n = tileAt(world, tx, ty - 1);
      if (n.k === 'wall') {
        const g = ctx.createLinearGradient(0, ty * T, 0, ty * T + 14);
        g.addColorStop(0, 'rgba(15,8,40,.38)'); g.addColorStop(1, 'rgba(15,8,40,0)');
        ctx.fillStyle = g; ctx.fillRect(tx * T, ty * T, T, 14);
      }
      if (tileAt(world, tx - 1, ty).k === 'wall') {
        const g = ctx.createLinearGradient(tx * T, 0, tx * T + 8, 0);
        g.addColorStop(0, 'rgba(15,8,40,.28)'); g.addColorStop(1, 'rgba(15,8,40,0)');
        ctx.fillStyle = g; ctx.fillRect(tx * T, ty * T, 8, T);
      }
      if (tileAt(world, tx + 1, ty).k === 'wall') {
        const g = ctx.createLinearGradient((tx + 1) * T, 0, (tx + 1) * T - 8, 0);
        g.addColorStop(0, 'rgba(15,8,40,.28)'); g.addColorStop(1, 'rgba(15,8,40,0)');
        ctx.fillStyle = g; ctx.fillRect((tx + 1) * T - 8, ty * T, 8, T);
      }
    }
  }

  // iluminação: poças de luz quente por sala + feixes das janelas
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  world.rooms.forEach((r) => {
    const S = STYLES[r.style] || STYLES.plaza;
    const cx = (r.x + r.w / 2) * T;
    const cy = (r.y + r.h / 2) * T;
    const rad = Math.max(r.w, r.h) * T * 0.55;
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
    const [rr, gg, bb] = [parseInt(S.glow.slice(1, 3), 16), parseInt(S.glow.slice(3, 5), 16), parseInt(S.glow.slice(5, 7), 16)];
    g.addColorStop(0, `rgba(${rr},${gg},${bb},.20)`);
    g.addColorStop(1, `rgba(${rr},${gg},${bb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(r.x * T, r.y * T, r.w * T, r.h * T);
  });
  for (let tx = 0; tx < world.w; tx++) {
    const top = world.tiles[1][tx];
    if (top.k === 'wall' && isFloor(tileAt(world, tx, 2)) && tx % 4 === 1) {
      const x = tx * T;
      ctx.fillStyle = 'rgba(255,248,214,.10)';
      ctx.beginPath(); ctx.moveTo(x + 6, 2 * T); ctx.lineTo(x + 26, 2 * T); ctx.lineTo(x + 58, 5.2 * T); ctx.lineTo(x + 26, 5.2 * T); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();

  // "sombras" de móveis grandes ficam nos próprios sprites; aqui só um toque sob a fonte
  ellipse(ctx, "rgba(10,6,30,.18)", 20.5 * T, 14.5 * T, 1.75 * T, 0.8 * T);

  return canvas;
}
