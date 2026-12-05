// Arte dos objetos do mundo. Cada tipo define:
//   top   : altura extra (em tiles) desenhada acima da pegada (ex.: estante alta)
//   draw  : arte estática (cacheada em um canvas por objeto)
//   live  : (opcional) camada animada desenhada a cada quadro
// Para criar um objeto novo: adicione uma entrada em ART e use `type` no world-map.js.

import { T, makeCanvas, R, RR, ellipse, softShadow, shade, text, rngFor } from './draw-utils.js';

const BOOK_COLORS = ['#e94f4f', '#ff9f43', '#ffd23f', '#4fe3a1', '#3fb6ff', '#6c63ff', '#d96bff', '#f2f2f2', '#2b8a6e', '#c0392b'];
const WOOD = { d: '#5a3a1f', m: '#8a5a30', l: '#b97a45', hi: '#d39a63' };

function shelfBooks(ctx, rng, x, y, w, h, variant) {
  let cx = x;
  while (cx < x + w - 3) {
    const bw = 3 + Math.floor(rng() * 3);
    const bh = h - 2 - Math.floor(rng() * 5);
    const col = BOOK_COLORS[(Math.floor(rng() * BOOK_COLORS.length) + variant) % BOOK_COLORS.length];
    if (rng() < 0.12) { cx += 4; continue; } // vão
    R(ctx, col, cx, y + h - bh, bw, bh);
    R(ctx, 'rgba(255,255,255,.28)', cx, y + h - bh, 1, bh);
    R(ctx, 'rgba(0,0,0,.25)', cx + bw - 1, y + h - bh, 1, bh);
    if (rng() < 0.4) R(ctx, 'rgba(255,255,255,.6)', cx + 1, y + h - bh + 3, bw - 2, 1);
    cx += bw;
  }
}

const GOOD_COLORS = ['#ff5fa2', '#ffd23f', '#4fe3a1', '#3fb6ff', '#d96bff', '#ff9f43', '#e94f4f'];
/** Mercadorias coloridas numa prateleira da lojinha (caixas de presente, chapéus, frascos e sacolas). */
function shopGoods(ctx, rng, x, y, w, h) {
  let cx = x + 1;
  const base = y + h;
  while (cx < x + w - 8) {
    const kind = Math.floor(rng() * 4);
    const col = GOOD_COLORS[Math.floor(rng() * GOOD_COLORS.length)];
    if (kind === 0) { // caixa de presente
      R(ctx, col, cx, base - 9, 8, 9); R(ctx, shade(col, -0.25), cx, base - 2, 8, 2);
      R(ctx, '#fff', cx + 3, base - 9, 2, 9); R(ctx, '#fff', cx, base - 5, 8, 2);
      cx += 11;
    } else if (kind === 1) { // chapéu
      R(ctx, col, cx + 1, base - 9, 6, 6); R(ctx, shade(col, -0.25), cx - 1, base - 3, 10, 3); R(ctx, '#fff', cx + 1, base - 6, 6, 1);
      cx += 11;
    } else if (kind === 2) { // frasco
      R(ctx, '#e9f6ff', cx + 2, base - 12, 3, 4); ellipse(ctx, col, cx + 3.5, base - 4.5, 4, 4.5);
      R(ctx, 'rgba(255,255,255,.55)', cx + 1, base - 7, 1, 3);
      cx += 10;
    } else { // sacola
      R(ctx, col, cx, base - 11, 7, 11); R(ctx, shade(col, -0.25), cx, base - 11, 7, 2);
      R(ctx, '#fff', cx + 2, base - 13, 1, 3); R(ctx, '#fff', cx + 4, base - 13, 1, 3);
      cx += 10;
    }
  }
}

const ART = {
  // ─────────────────────────── estante ───────────────────────────
  bookshelf: {
    top: 1,
    draw(ctx, o, top) {
      const W = o.w * T;
      const H = top + o.h * T;
      const rng = rngFor(o.id);
      softShadow(ctx, W / 2, H - 2, W / 2 - 2, 5, 0.25);
      RR(ctx, WOOD.d, 1, 2, W - 2, H - 4, 3);
      R(ctx, WOOD.m, 3, 5, W - 6, H - 22);
      const rows = [[7, 22], [31, 22]];
      rows.forEach(([ry, rh], i) => {
        R(ctx, '#2a1a0d', 5, ry, W - 10, rh);
        shelfBooks(ctx, rng, 6, ry + 1, W - 12, rh - 2, o.variant || i);
        R(ctx, WOOD.l, 4, ry + rh, W - 8, 3);
        R(ctx, WOOD.hi, 4, ry + rh, W - 8, 1);
      });
      // armário inferior
      R(ctx, WOOD.m, 3, H - 16, W - 6, 13);
      R(ctx, WOOD.d, 3, H - 16, W - 6, 1);
      for (let x = 3; x < W - 6; x += 16) { R(ctx, WOOD.d, x + 15, H - 15, 1, 12); R(ctx, '#e9b872', x + 12, H - 10, 2, 3); }
      R(ctx, WOOD.hi, 1, 2, W - 2, 2);
    },
  },

  // ─────────────────────────── quadros ───────────────────────────
  board: {
    top: 1,
    draw(ctx, o, top) {
      const W = o.w * T;
      const H = top + o.h * T;
      const rng = rngFor(o.id);
      const v = o.variant || 'cork';
      // console/ledge no chão
      R(ctx, WOOD.m, 2, H - 16, W - 4, 13);
      R(ctx, WOOD.hi, 2, H - 16, W - 4, 2);
      R(ctx, WOOD.d, 2, H - 4, W - 4, 2);
      softShadow(ctx, W / 2, H - 1, W / 2 - 3, 3, 0.22);
      const bx = 3; const by = 3; const bw = W - 6; const bh = 38;
      RR(ctx, v === 'chalk' ? '#7b5a35' : '#d9c7a3', bx - 1, by - 1, bw + 2, bh + 2, 3);
      if (v === 'cork') {
        R(ctx, '#c58a4a', bx + 2, by + 2, bw - 4, bh - 4);
        for (let i = 0; i < 40; i++) R(ctx, 'rgba(90,50,20,.25)', bx + 3 + rng() * (bw - 8), by + 3 + rng() * (bh - 8), 1, 1);
        for (let i = 0; i < Math.max(3, Math.floor(bw / 18)); i++) {
          const nx = bx + 6 + i * ((bw - 20) / Math.max(1, Math.floor(bw / 18))) + rng() * 4;
          const ny = by + 6 + rng() * 14;
          const col = ['#fff3a8', '#ffc2d8', '#c2f0ff', '#d6ffc2'][i % 4];
          R(ctx, col, nx, ny, 12, 14);
          R(ctx, '#e94f4f', nx + 5, ny + 1, 2, 2);
          R(ctx, 'rgba(0,0,0,.35)', nx + 2, ny + 6, 8, 1); R(ctx, 'rgba(0,0,0,.35)', nx + 2, ny + 9, 6, 1);
        }
      } else if (v === 'periodic') {
        R(ctx, '#1f2a4d', bx + 2, by + 2, bw - 4, bh - 4);
        const cols = Math.floor((bw - 8) / 7);
        for (let r = 0; r < 4; r++) for (let c = 0; c < cols; c++) {
          if (r < 2 && c > 0 && c < cols - 1 && rng() < 0.5) continue;
          R(ctx, ['#ff9f43', '#4fe3a1', '#3fb6ff', '#d96bff', '#ffd23f'][(r + c) % 5], bx + 5 + c * 7, by + 5 + r * 8, 6, 7);
        }
      } else if (v === 'chalk') {
        R(ctx, '#2f5d4b', bx + 2, by + 2, bw - 4, bh - 4);
        ctx.save(); ctx.globalAlpha = 0.9;
        text(ctx, 'f(x)=ax+b', bx + bw / 2, by + 11, { size: 9, col: '#f5f5e8', weight: 'normal' });
        text(ctx, 'Δ = b²−4ac', bx + bw / 2, by + 22, { size: 8, col: '#ffe9a8', weight: 'normal' });
        text(ctx, '∑ π √ x²', bx + bw / 2, by + 32, { size: 8, col: '#bfe8ff', weight: 'normal' });
        ctx.restore();
        R(ctx, '#f5f5e8', bx + 6, by + bh - 1, 8, 2);
      } else if (v === 'map') {
        R(ctx, '#3f8fd6', bx + 2, by + 2, bw - 4, bh - 4);
        ctx.fillStyle = '#6fcf7a';
        [[6, 8, 12, 10], [22, 6, 10, 14], [14, 22, 14, 9], [bw - 22, 10, 12, 12]].forEach(([x, y, w, h]) => { ctx.beginPath(); ctx.ellipse(bx + x + w / 2, by + y + h / 2, w / 2, h / 2, 0.4, 0, Math.PI * 2); ctx.fill(); });
        R(ctx, 'rgba(255,255,255,.35)', bx + 2, by + bh / 2, bw - 4, 1);
      } else if (v === 'poster') {
        R(ctx, '#6c4bd6', bx + 2, by + 2, bw - 4, bh - 4);
        R(ctx, '#ffd23f', bx + 8, by + 8, bw - 16, 16);
        R(ctx, '#e94f4f', bx + 8, by + 8, (bw - 16) / 2, 16);
        text(ctx, 'LEIA!', bx + bw / 2, by + 32, { size: 9, col: '#fff' });
      }
    },
  },

  // ─────────────────────────── mesa de estudos ───────────────────────────
  studytable: {
    top: 0.5,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + o.h * T;
      softShadow(ctx, W / 2, H - 6, W / 2 - 4, 8, 0.28);
      // cadeiras (atrás e à frente)
      RR(ctx, '#6c4bd6', 10, H - 22, 18, 14, 4); R(ctx, '#4d32a6', 10, H - 12, 18, 4);
      RR(ctx, '#6c4bd6', W - 28, H - 22, 18, 14, 4); R(ctx, '#4d32a6', W - 28, H - 12, 18, 4);
      // tampo
      RR(ctx, WOOD.m, 4, top + 2, W - 8, 34, 5);
      RR(ctx, WOOD.l, 4, top, W - 8, 28, 5);
      R(ctx, WOOD.hi, 8, top + 2, W - 16, 2);
      R(ctx, WOOD.d, 8, top + 36, 4, 12); R(ctx, WOOD.d, W - 12, top + 36, 4, 12);
      // livro aberto
      R(ctx, '#f6f6ff', 14, top + 8, 24, 14); R(ctx, '#c7cbe6', 25, top + 8, 2, 14);
      for (let i = 0; i < 3; i++) { R(ctx, '#9aa0c8', 17, top + 11 + i * 4, 6, 1); R(ctx, '#9aa0c8', 29, top + 11 + i * 4, 6, 1); }
      // xícara de lápis
      R(ctx, '#e94f4f', W - 28, top + 10, 8, 10); R(ctx, '#ffd23f', W - 27, top + 5, 1, 6); R(ctx, '#3fb6ff', W - 24, top + 4, 1, 7); R(ctx, '#4fe3a1', W - 22, top + 6, 1, 5);
      // abajur
      R(ctx, '#2b8a6e', 46, top + 12, 12, 3); R(ctx, '#2b8a6e', 51, top + 6, 2, 8);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(44, top + 8); ctx.lineTo(62, top + 8); ctx.lineTo(58, top); ctx.lineTo(48, top); ctx.closePath(); ctx.fill();
      // caderno
      R(ctx, '#ff9f43', 64, top + 12, 12, 10); R(ctx, '#fff', 66, top + 14, 8, 1);
    },
    live(ctx, o, t) {
      const x = o.x * T + 52; const y = o.y * T + 6; // luminária
      const a = 0.14 + Math.sin(t * 2) * 0.03;
      const g = ctx.createRadialGradient(x, y, 2, x, y, 38);
      g.addColorStop(0, `rgba(255,214,90,${a + 0.1})`); g.addColorStop(1, 'rgba(255,214,90,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 40, y - 40, 80, 80);
    },
  },

  // ─────────────────────────── computador ───────────────────────────
  computer: {
    top: 0.9,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + o.h * T;
      softShadow(ctx, W / 2, H - 3, W / 2 - 3, 4, 0.25);
      // mesa
      R(ctx, WOOD.l, 2, H - 18, W - 4, 8); R(ctx, WOOD.hi, 2, H - 18, W - 4, 2); R(ctx, WOOD.m, 2, H - 10, W - 4, 8);
      R(ctx, WOOD.d, 4, H - 4, 3, 3); R(ctx, WOOD.d, W - 7, H - 4, 3, 3);
      // monitor
      RR(ctx, '#d8d4e8', 6, 2, 36, 30, 4);
      RR(ctx, '#15112e', 9, 5, 30, 22, 2);
      R(ctx, '#b9b4d0', 20, 32 - 2, 8, 6); R(ctx, '#a9a4c4', 14, H - 20, 20, 3);
      // torre
      RR(ctx, '#cfcbe0', W - 18, H - 38, 14, 26, 2); R(ctx, '#4fe3a1', W - 14, H - 34, 3, 3); R(ctx, '#9a96b8', W - 16, H - 26, 10, 2);
      // teclado/mouse/caneca
      R(ctx, '#f2f2f8', 12, H - 14, 24, 5); for (let i = 0; i < 6; i++) R(ctx, '#bdb9d4', 13 + i * 4, H - 13, 3, 1);
      R(ctx, '#f2f2f8', 40, H - 13, 4, 6);
      R(ctx, '#ff9f43', W - 30, H - 26, 7, 8); R(ctx, '#ff9f43', W - 23, H - 24, 2, 4);
    },
    live(ctx, o, t) {
      const ox = o.x * T + 9;
      const oy = o.y * T - 0.9 * T + 5; // tela do monitor no sprite: (9,5) 30x22
      R(ctx, '#18314f', ox, oy, 30, 22);
      R(ctx, '#3fb6ff', ox, oy, 30, 3);
      text(ctx, 'ENEM', ox + 15, oy + 11, { size: 8, col: '#ffd23f' });
      const bars = Math.floor((t * 3) % 4);
      for (let i = 0; i < 3; i++) R(ctx, i === bars % 3 ? '#4fe3a1' : '#8ad8ff', ox + 3, oy + 15 + i * 2, 12 + ((i * 5 + Math.floor(t)) % 12), 1);
      if (Math.floor(t * 2) % 2 === 0) R(ctx, '#ffffff', ox + 22, oy + 15, 2, 5);
      R(ctx, 'rgba(255,255,255,.06)', ox, oy + (Math.floor(t * 10) % 21), 30, 2);
    },
  },

  // ─────────────────────────── plantas, bancos, etc. ───────────────────────────
  plant: {
    top: 0.7,
    draw(ctx, o, top) {
      const H = top + T;
      const rng = rngFor(o.id);
      softShadow(ctx, 16, H - 4, 11, 4, 0.28);
      const leaf = ['#2fa066', '#3fc283', '#1f8a56'];
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.42 + (rng() - 0.5) * 0.2;
        const len = 18 + rng() * 6;
        const bx = 16; const by = H - 12;
        ctx.strokeStyle = leaf[i % 3]; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + Math.cos(a) * len * 0.5, by + Math.sin(a) * len * 0.5 - 3, bx + Math.cos(a) * len, by + Math.sin(a) * len); ctx.stroke();
      }
      R(ctx, '#c4673a', 8, H - 14, 16, 12); R(ctx, '#e0875a', 8, H - 14, 16, 3); R(ctx, '#9d4a24', 10, H - 3, 12, 2);
      R(ctx, '#5a3a1f', 9, H - 14, 14, 2);
    },
  },
  bench: {
    top: 0.5,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + T;
      softShadow(ctx, W / 2, H - 5, W / 2 - 2, 5, 0.28);
      R(ctx, '#3a3a52', 6, H - 14, 3, 10); R(ctx, '#3a3a52', W - 9, H - 14, 3, 10);
      for (let i = 0; i < 3; i++) { R(ctx, i % 2 ? WOOD.m : WOOD.l, 2, H - 20 + i * 4, W - 4, 4); R(ctx, WOOD.hi, 2, H - 20 + i * 4, W - 4, 1); }
      R(ctx, WOOD.d, 2, top - 4 + 0, 3, 6);
      R(ctx, WOOD.l, 2, top - 2, W - 4, 3); R(ctx, WOOD.m, 2, top + 3, W - 4, 3);
    },
  },
  rug: { top: 0, draw() {} },

  // ─────────────────────────── laboratório ───────────────────────────
  labbench: {
    top: 0.6,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + T;
      const rng = rngFor(o.id);
      softShadow(ctx, W / 2, H - 2, W / 2 - 2, 4, 0.25);
      R(ctx, '#9fb8bf', 2, H - 16, W - 4, 14); R(ctx, '#b8d0d6', 2, H - 16, W - 4, 3);
      for (let x = 4; x < W - 6; x += 16) { R(ctx, '#7f9aa3', x + 15, H - 12, 1, 9); R(ctx, '#ffffff', x + 6, H - 9, 4, 2); }
      R(ctx, '#f1fbfb', 0, H - 20, W, 6); R(ctx, '#ffffff', 0, H - 20, W, 2); R(ctx, '#d3e6e8', 0, H - 15, W, 1);
      // frascos
      const liquids = ['#e94f4f', '#4fe3a1', '#3fb6ff', '#d96bff', '#ffd23f'];
      for (let i = 0; i < Math.floor(W / 24); i++) {
        const fx = 8 + i * 24 + rng() * 6; const col = liquids[(i + Math.floor(rng() * 4)) % 5];
        if (i % 2 === 0) { // erlenmeyer
          ctx.fillStyle = 'rgba(210,240,250,.85)'; ctx.beginPath(); ctx.moveTo(fx + 4, H - 38); ctx.lineTo(fx + 8, H - 38); ctx.lineTo(fx + 12, H - 21); ctx.lineTo(fx, H - 21); ctx.closePath(); ctx.fill();
          ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx + 2, H - 28); ctx.lineTo(fx + 10, H - 28); ctx.lineTo(fx + 12, H - 21); ctx.lineTo(fx, H - 21); ctx.closePath(); ctx.fill();
        } else { // tubos
          for (let k = 0; k < 3; k++) { R(ctx, 'rgba(210,240,250,.9)', fx + k * 5, H - 34, 3, 13); R(ctx, liquids[(i + k) % 5], fx + k * 5, H - 28, 3, 7); }
          R(ctx, '#7f9aa3', fx - 1, H - 22, 17, 2);
        }
      }
    },
  },
  labtable: {
    top: 0.6,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + o.h * T;
      softShadow(ctx, W / 2, H - 6, W / 2 - 4, 8, 0.3);
      R(ctx, '#7f9aa3', 8, H - 18, 5, 14); R(ctx, '#7f9aa3', W - 13, H - 18, 5, 14);
      RR(ctx, '#aac4cb', 3, top + 6, W - 6, o.h * T - 20, 5);
      RR(ctx, '#f1fbfb', 3, top, W - 6, o.h * T - 22, 5);
      R(ctx, '#ffffff', 8, top + 2, W - 16, 2);
      // microscópio
      R(ctx, '#2b2b3a', 14, top + 14, 14, 3); R(ctx, '#2b2b3a', 24, top + 3, 3, 13); R(ctx, '#4a4a68', 16, top + 6, 8, 3); R(ctx, '#9fb8bf', 17, top + 9, 4, 5);
      // béquer + bico de Bunsen
      R(ctx, 'rgba(210,240,250,.9)', 44, top + 6, 12, 14); R(ctx, '#4fe3a1', 44, top + 12, 12, 8);
      R(ctx, '#7f9aa3', 66, top + 12, 6, 8); R(ctx, '#ff9f43', 67, top + 8, 4, 5);
      R(ctx, '#e94f4f', 78, top + 10, 8, 10);
    },
  },

  // ─────────────────────────── mesas de aula ───────────────────────────
  desk: {
    top: 0.6,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + T;
      softShadow(ctx, W / 2, H - 4, W / 2 - 3, 5, 0.26);
      const writing = o.variant === 'writing';
      // cadeira
      RR(ctx, writing ? '#d05a8e' : '#3fb6ff', W / 2 - 8, top - 4, 16, 10, 3);
      R(ctx, WOOD.d, 3, H - 10, 3, 8); R(ctx, WOOD.d, W - 6, H - 10, 3, 8);
      RR(ctx, WOOD.l, 2, H - 20, W - 4, 10, 3); R(ctx, WOOD.hi, 4, H - 20, W - 8, 2); R(ctx, WOOD.m, 2, H - 12, W - 4, 3);
      R(ctx, '#f6f6ff', 10, H - 24, 16, 8); R(ctx, '#c7cbe6', 17, H - 24, 2, 8);
      R(ctx, '#e94f4f', W - 20, H - 24, 3, 7);
      if (writing) { R(ctx, '#2b8a6e', W - 14, H - 25, 8, 3); R(ctx, '#2b8a6e', W - 11, H - 30, 2, 6); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(W - 16, H - 30); ctx.lineTo(W - 4, H - 30); ctx.lineTo(W - 7, H - 35); ctx.lineTo(W - 13, H - 35); ctx.closePath(); ctx.fill(); }
    },
  },
  globe: {
    top: 0.7,
    draw(ctx, o, top) {
      const H = top + T;
      softShadow(ctx, 16, H - 4, 10, 4, 0.28);
      R(ctx, '#5a3a1f', 14, H - 16, 4, 12); R(ctx, '#8a5a30', 8, H - 7, 16, 4);
      const g = ctx.createRadialGradient(13, H - 30, 2, 16, H - 26, 14);
      g.addColorStop(0, '#9fe0ff'); g.addColorStop(1, '#2f7fd0');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(16, H - 26, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#58c26b';
      [[11, -31, 7, 5], [19, -26, 6, 8], [10, -22, 5, 4]].forEach(([x, y, w, h]) => { ctx.beginPath(); ctx.ellipse(x, H + y, w / 2, h / 2, 0.5, 0, Math.PI * 2); ctx.fill(); });
      ctx.strokeStyle = '#c9a36a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(16, H - 26, 15, Math.PI * 0.7, Math.PI * 1.7); ctx.stroke();
    },
  },

  // ─────────────────────────── arena / hall ───────────────────────────
  bigscreen: {
    top: 1,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + T;
      R(ctx, '#241c44', 2, H - 16, W - 4, 13); R(ctx, '#3b3066', 2, H - 16, W - 4, 2);
      for (let x = 8; x < W - 20; x += 22) { R(ctx, '#15112e', x, H - 12, 16, 6); R(ctx, '#ff7a45', x + 6, H - 10, 4, 2); }
      softShadow(ctx, W / 2, H - 1, W / 2 - 4, 3, 0.25);
      RR(ctx, '#15112e', 2, 2, W - 4, 44, 4);
      RR(ctx, '#ff7a45', 2, 2, W - 4, 3, 2);
      R(ctx, '#ffd23f', W - 10, 8, 3, 3);
    },
    live(ctx, o, t, reduced) {
      const x = o.x * T + 6; const y = o.y * T - T + 8;
      const w = o.w * T - 12; const h = 34;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#1f3f99'); g.addColorStop(1, '#6c3fd6');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      text(ctx, 'ARENA', x + w / 2, y + 11, { size: 11, col: '#ffd23f' });
      const msg = '  SIMULADO ENEM • 90 QUESTÕES • 4 ÁREAS • BOA PROVA!  ';
      const off = reduced ? 0 : (t * 28) % (msg.length * 6);
      ctx.font = 'bold 8px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#bfe8ff'; ctx.textBaseline = 'middle';
      ctx.fillText(msg + msg, x - off, y + 26);
      ctx.restore();
      R(ctx, `rgba(255,255,255,${0.05 + (reduced ? 0 : Math.sin(t * 3) * 0.02)})`, x, y, w, 8);
    },
  },
  podium: {
    top: 0.6,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + T;
      softShadow(ctx, W / 2, H - 2, W / 2, 4, 0.3);
      const step = (x, w, h, col, n) => { R(ctx, col, x, H - h - 2, w, h); R(ctx, shade(col, 0.3), x, H - h - 2, w, 3); R(ctx, shade(col, -0.25), x + w - 3, H - h - 2, 3, h); text(ctx, n, x + w / 2 - 1, H - h + 8, { size: 10, col: shade(col, -0.45) }); };
      step(2, 20, 14, '#c0c8d8', '2'); step(22, 20, 22, '#ffd23f', '1'); step(42, 20, 10, '#d08a4a', '3');
    },
  },
  banner: {
    top: 1,
    draw(ctx, o) {
      R(ctx, '#d4a73a', 3, 1, 26, 3);
      ctx.fillStyle = '#6c3fd6'; ctx.beginPath(); ctx.moveTo(6, 4); ctx.lineTo(26, 4); ctx.lineTo(26, 48); ctx.lineTo(16, 40); ctx.lineTo(6, 48); ctx.closePath(); ctx.fill();
      R(ctx, '#4d2aa8', 22, 4, 4, 42);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 4 : 9; ctx.lineTo(16 + Math.cos(a) * r, 22 + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
    },
  },
  trophy: {
    top: 0.8,
    draw(ctx, o, top) {
      const H = top + T;
      softShadow(ctx, 16, H - 4, 11, 4, 0.3);
      R(ctx, '#3b3066', 7, H - 14, 18, 11); R(ctx, '#5a4a9a', 7, H - 14, 18, 3);
      text(ctx, '1º', 16, H - 7, { size: 8, col: '#ffd23f' });
      R(ctx, '#d4a73a', 14, H - 22, 4, 8); R(ctx, '#d4a73a', 10, H - 24, 12, 3);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(8, H - 44); ctx.lineTo(24, H - 44); ctx.quadraticCurveTo(24, H - 26, 16, H - 24); ctx.quadraticCurveTo(8, H - 26, 8, H - 44); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d4a73a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(7, H - 38, 4, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(25, H - 38, 4, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
      R(ctx, '#fff3b0', 11, H - 41, 2, 10);
    },
    live(ctx, o, t, reduced) {
      if (reduced) return;
      const x = o.x * T; const y = o.y * T;
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.8 + i / 3) % 1;
        const sx = x + 6 + ((i * 11) % 20);
        const sy = y - 2 - p * 14;
        ctx.globalAlpha = 1 - p;
        R(ctx, '#fff6c2', sx, sy, 2, 2); R(ctx, '#fff6c2', sx - 1, sy + 0.5, 4, 1); R(ctx, '#fff6c2', sx + 0.5, sy - 1, 1, 4);
      }
      ctx.globalAlpha = 1;
    },
  },

  // ─────────────────────────── pátio ───────────────────────────
  fountain: {
    top: 0.6,
    draw(ctx, o, top) {
      const W = o.w * T; const H = top + o.h * T;
      softShadow(ctx, W / 2, H - 10, W / 2 - 2, 14, 0.25);
      // anel externo de pedra
      ctx.fillStyle = '#8b8fa8'; ctx.beginPath(); ctx.ellipse(W / 2, H - 38, W / 2 - 2, 38, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b8bcd4'; ctx.beginPath(); ctx.ellipse(W / 2, H - 44, W / 2 - 2, 38, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6f748f'; ctx.beginPath(); ctx.ellipse(W / 2, H - 44, W / 2 - 8, 32, 0, 0, Math.PI * 2); ctx.fill();
      // coluna central
      R(ctx, '#aab0c8', W / 2 - 5, H - 66, 10, 24); R(ctx, '#d8dcef', W / 2 - 5, H - 66, 3, 24);
      ctx.fillStyle = '#aab0c8'; ctx.beginPath(); ctx.ellipse(W / 2, H - 66, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    },
    live(ctx, o, t, reduced) {
      const cx = o.x * T + (o.w * T) / 2;
      const base = o.y * T - 0.6 * T; // topo do sprite
      const cy = base + 0.6 * T + o.h * T - 44; // centro da bacia
      const ph = reduced ? 0 : t;
      // água
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
      g.addColorStop(0, '#9fe6ff'); g.addColorStop(1, '#3fa7e0');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, o.w * T / 2 - 9, 31, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { const p = (ph * 0.5 + i / 3) % 1; ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.ellipse(cx, cy + 6, 10 + p * 30, 4 + p * 16, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1;
      // coluna + jato
      R(ctx, '#aab0c8', cx - 5, cy - 22, 10, 22); R(ctx, '#d8dcef', cx - 5, cy - 22, 3, 22);
      ctx.fillStyle = '#aab0c8'; ctx.beginPath(); ctx.ellipse(cx, cy - 22, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(210,240,255,.9)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const sway = Math.sin(ph * 3 + i) * 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy - 24); ctx.quadraticCurveTo(cx + i * 10 + sway, cy - 46 - Math.abs(i) * -4, cx + i * 16, cy - 14); ctx.stroke();
      }
      if (!reduced) for (let i = 0; i < 6; i++) {
        const p = (ph * 0.9 + i / 6) % 1; const a = (i / 6) * Math.PI * 2 + ph;
        ctx.globalAlpha = 1 - p; R(ctx, '#ffffff', cx + Math.cos(a) * 22 * p, cy - 30 + p * 26, 2, 2);
      }
      ctx.globalAlpha = 1;
    },
  },

  // ─────────────────────────── portas / placas ───────────────────────────
  door: {
    top: 1,
    draw(ctx, o, top) {
      const explore = o.variant === 'explore';
      softShadow(ctx, 16, top + 2, 12, 3, 0.2);
      // cabeçalho (placa)
      RR(ctx, explore ? '#15112e' : '#ffd23f', 3, 1, 26, 8, 2);
      text(ctx, explore ? 'EXPLORAR' : 'QUARTO', 16, 5.5, { size: 5.5, col: explore ? '#4fe3a1' : '#5a3a1f' });
      // batente + folha
      RR(ctx, explore ? '#cfd3e8' : '#f3e2b8', 3, 10, 26, top - 8, 2);
      if (explore) {
        R(ctx, '#15112e', 6, 13, 20, top - 14);
        R(ctx, '#4fe3a1', 6, 13, 20, 2);
        ctx.fillStyle = '#4fe3a1'; ctx.beginPath();
        ctx.moveTo(9, 21); ctx.lineTo(16, 21); ctx.lineTo(16, 18); ctx.lineTo(23, 24); ctx.lineTo(16, 30); ctx.lineTo(16, 27); ctx.lineTo(9, 27); ctx.closePath(); ctx.fill();
      } else {
        R(ctx, '#8a552a', 6, 13, 20, top - 14);
        R(ctx, '#a66a38', 6, 13, 20, 2);
        R(ctx, '#6b3f1f', 9, 17, 14, 6); R(ctx, '#6b3f1f', 9, 25, 14, 6);
        R(ctx, '#ffd23f', 21, 24, 3, 3);
      }
    },
    live(ctx, o, t, reduced) {
      if (o.variant !== 'explore' || reduced) return;
      ctx.fillStyle = `rgba(79,227,161,${0.14 + Math.sin(t * 3) * 0.06})`;
      ctx.fillRect(o.x * T + 6, o.y * T - T + 15, 20, T - 14);
    },
  },
  shopshelf: {
    top: 1,
    draw(ctx, o, top) {
      const W = o.w * T;
      const H = top + o.h * T;
      const rng = rngFor(`${o.id}-${o.variant}`);
      softShadow(ctx, W / 2, H - 2, W / 2 - 2, 5, 0.25);
      RR(ctx, '#7a3b5c', 1, 2, W - 2, H - 4, 3);              // moldura
      R(ctx, '#a8557f', 3, 5, W - 6, H - 22);
      [7, 31].forEach((ry) => {                                 // duas prateleiras com mercadorias
        R(ctx, '#3b1a2e', 5, ry, W - 10, 22);
        shopGoods(ctx, rng, 6, ry + 1, W - 12, 20);
        R(ctx, '#d98bb0', 4, ry + 22, W - 8, 3); R(ctx, '#f2b6d0', 4, ry + 22, W - 8, 1);
      });
      R(ctx, '#a8557f', 3, H - 16, W - 6, 13); R(ctx, '#7a3b5c', 3, H - 16, W - 6, 1);   // gavetas
      for (let x = 6; x < W - 6; x += 16) { R(ctx, '#7a3b5c', x, H - 14, 12, 9); R(ctx, '#ffd23f', x + 5, H - 10, 2, 2); }
      R(ctx, '#f2b6d0', 1, 2, W - 2, 2);
    },
  },
  shopsign: {
    top: 1,
    draw(ctx, o, top) {
      const W = o.w * T;
      const H = top + o.h * T;
      softShadow(ctx, W / 2, H - 1, W / 2 - 4, 3, 0.2);
      R(ctx, '#7a5a3a', 14, 2, 2, 10); R(ctx, '#7a5a3a', W - 16, 2, 2, 10);   // correntes
      RR(ctx, '#7a3b5c', 4, 11, W - 8, 34, 5);
      RR(ctx, '#ffe3ee', 7, 14, W - 14, 28, 3);
      text(ctx, 'LOJINHA', W / 2, 24, { size: 10, col: '#c2306f', weight: '900' });
      text(ctx, 'COMPRE AQUI', W / 2, 35, { size: 6, col: '#7a3b5c' });
    },
  },
  counter: {
    top: 0.6,
    draw(ctx, o, top) {
      const W = o.w * T;
      const H = top + o.h * T;
      softShadow(ctx, W / 2, H - 2, W / 2 - 3, 5, 0.28);
      R(ctx, '#7a3b5c', 2, top + 6, W - 4, T - 8);                       // corpo
      R(ctx, '#a8557f', 4, top + 9, W - 8, T - 14);
      for (let x = 8; x < W - 20; x += 20) { RR(ctx, '#8d4668', x, top + 11, 16, T - 19, 2); R(ctx, '#f2b6d0', x + 2, top + 13, 12, 1); }
      R(ctx, '#f2b6d0', 0, top + 1, W, 7); R(ctx, '#ffe3ee', 0, top + 1, W, 2); R(ctx, '#c97aa0', 0, top + 8, W, 2);   // tampo
      const rx = W - 36;                                                  // caixa registradora
      R(ctx, '#3b3066', rx, top - 9, 24, 11); R(ctx, '#5a4a9a', rx, top - 9, 24, 3);
      R(ctx, '#9be7ff', rx + 3, top - 6, 11, 4); text(ctx, '$', rx + 8, top - 4, { size: 5, col: '#14305a' });
      R(ctx, '#ffd23f', rx + 16, top - 6, 5, 2); R(ctx, '#ff7a45', rx + 16, top - 3, 5, 2);
      ellipse(ctx, '#ffd23f', 20, top - 1, 5, 3); R(ctx, '#c79a0a', 15, top - 1, 10, 1);   // sininho
      RR(ctx, '#ffffff', 44, top - 7, 22, 9, 2); text(ctx, 'PAGUE', 55, top - 2.5, { size: 5, col: '#c2306f' });   // plaquinha
    },
  },
  mannequin: {
    top: 1,
    draw(ctx, o, top) {
      const H = top + T;
      const cx = 16;
      const v = o.variant || 'crown';
      const col = { crown: '#e94f4f', cap: '#3fb6ff', ears: '#d96bff', halo: '#f2f2f2', shades: '#4fe3a1' }[v] || '#ff9f43';
      softShadow(ctx, cx, H - 3, 11, 3.5, 0.28);
      RR(ctx, '#5a3a1f', cx - 9, H - 7, 18, 5, 2);                       // base
      R(ctx, '#5a3a1f', cx - 1, H - 22, 2, 16);                          // haste
      RR(ctx, col, cx - 8, H - 44, 16, 24, 4);                           // tronco
      R(ctx, shade(col, 0.25), cx - 8, H - 44, 16, 3); R(ctx, shade(col, -0.25), cx - 8, H - 24, 16, 3);
      R(ctx, shade(col, -0.2), cx + 3, H - 41, 4, 18);
      R(ctx, '#d9c19a', cx - 2, H - 49, 4, 6);                           // pescoço
      ellipse(ctx, '#ecd7b0', cx, H - 55, 6, 7);                         // cabeça
      const hy = H - 55;
      if (v === 'crown') { R(ctx, '#ffd23f', cx - 6, hy - 8, 12, 4); [-6, -1, 4].forEach((dx) => R(ctx, '#ffd23f', cx + dx, hy - 11, 2, 3)); R(ctx, '#e94f4f', cx - 1, hy - 7, 2, 2); }
      if (v === 'cap') { R(ctx, '#3a3a5c', cx - 6, hy - 12, 12, 3); R(ctx, '#23233a', cx - 8, hy - 9, 16, 2); R(ctx, '#23233a', cx - 6, hy - 7, 12, 2); R(ctx, '#ffd23f', cx + 7, hy - 9, 1, 7); }
      if (v === 'ears') { [-6, 3].forEach((dx) => { R(ctx, '#2a2140', cx + dx, hy - 9, 3, 5); R(ctx, '#2a2140', cx + dx + (dx < 0 ? 0 : 1), hy - 11, 2, 2); R(ctx, '#ff9ab8', cx + dx + 1, hy - 7, 1, 2); }); }
      if (v === 'halo') { R(ctx, '#fff3a0', cx - 5, hy - 13, 10, 2); R(ctx, '#ffd23f', cx - 7, hy - 12, 2, 2); R(ctx, '#ffd23f', cx + 5, hy - 12, 2, 2); R(ctx, '#ffd23f', cx - 5, hy - 10, 10, 2); }
      if (v === 'shades') { R(ctx, '#15151f', cx - 6, hy - 1, 5, 3); R(ctx, '#15151f', cx + 1, hy - 1, 5, 3); R(ctx, '#15151f', cx - 1, hy - 1, 2, 1); }
    },
  },
  sign: {
    top: 0.7,
    draw(ctx, o, top) {
      const H = top + T;
      softShadow(ctx, 16, H - 4, 8, 3, 0.25);
      R(ctx, WOOD.d, 14, H - 26, 4, 22);
      const w = Math.max(28, o.text.length * 5 + 10);
      ctx.save();
      RR(ctx, '#241c44', 16 - w / 2 + 1, top - 10 + 1, w, 16, 3);
      RR(ctx, '#ffd23f', 16 - w / 2, top - 10, w, 16, 3);
      RR(ctx, '#2b1f5c', 16 - w / 2 + 2, top - 8, w - 4, 12, 2);
      text(ctx, o.text, 16, top - 1.5, { size: 6.5, col: '#ffd23f' });
      ctx.restore();
    },
  },
};

// Largura extra necessária (placas largas excedem 1 tile)
function spriteBox(o) {
  const art = ART[o.type];
  const top = (art?.top ?? 0) * T;
  let padX = 0;
  if (o.type === 'sign') padX = Math.max(0, Math.ceil(((o.text.length * 5 + 10) - T) / 2) + 2);
  return { top, padX, w: o.w * T + padX * 2, h: o.h * T + top };
}

const spriteCache = new Map();

/** Sprite estático do objeto + deslocamento para posicioná-lo no mundo. */
export function getObjectSprite(o) {
  let hit = spriteCache.get(o.id);
  if (hit) return hit;
  const art = ART[o.type];
  const box = spriteBox(o);
  const c = makeCanvas(box.w, box.h);
  const ctx = c.getContext('2d');
  if (art?.draw) {
    ctx.save();
    ctx.translate(box.padX, 0);
    art.draw(ctx, o, box.top);
    ctx.restore();
  }
  hit = { canvas: c, ox: o.x * T - box.padX, oy: o.y * T - box.top, w: box.w, h: box.h };
  spriteCache.set(o.id, hit);
  return hit;
}

export function drawObjectLive(ctx, o, t, reduced) {
  ART[o.type]?.live?.(ctx, o, t, reduced);
}
export const hasLive = (o) => !!ART[o.type]?.live;
export const knownObjectTypes = () => Object.keys(ART);
