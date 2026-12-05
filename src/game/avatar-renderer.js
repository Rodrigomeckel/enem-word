// Renderizador procedural de avatares (pixel art). Zero imagens: tudo é desenhado em um canvas
// lógico de 16x26 px, ganha contorno e é cacheado por (avatar, direção, quadro, pose).
//
// Poses: idle | walk | interact | cheer | sad | study      Direções: down | up | left | right

import { SKIN_TONES, HAIR_COLORS, CLOTH_COLORS, sanitizeAvatar } from '../data/avatar-parts.js';

export const SPRITE_W = 18; // 16 + contorno
export const SPRITE_H = 28; // 26 + contorno
const OUTLINE = '#1a1530';

// ───── cores ─────
function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(h, amt) {
  const [r, g, b] = hex(h);
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const f = (c) => Math.round((t - c) * p + c).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

// ───── cache ─────
const cache = new Map();
const MAX_CACHE = 900;

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function avatarKey(a) {
  return [a.body, a.skin, a.hair, a.hairColor, a.top, a.topColor, a.bottom, a.bottomColor, a.accColor, a.accessories.join('.')].join('|');
}

/** Sprite (SPRITE_W x SPRITE_H) pronto para drawImage. */
export function getAvatarSprite(avatar, { dir = 'down', frame = 0, pose = 'idle' } = {}) {
  const a = sanitizeAvatar(avatar);
  const key = `${avatarKey(a)}#${dir}#${frame}#${pose}`;
  let c = cache.get(key);
  if (c) return c;

  // 1) corpo em 16x26
  const body = makeCanvas(16, 26);
  const bctx = body.getContext('2d');
  const flip = dir === 'left';
  if (flip) {
    bctx.translate(16, 0);
    bctx.scale(-1, 1);
  }
  paint(bctx, a, flip ? 'right' : dir, frame, pose);

  // 2) contorno de 1px (silhueta tingida deslocada nas 4 direções)
  const tint = makeCanvas(16, 26);
  const tctx = tint.getContext('2d');
  tctx.drawImage(body, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = OUTLINE;
  tctx.fillRect(0, 0, 16, 26);

  c = makeCanvas(SPRITE_W, SPRITE_H);
  const ctx = c.getContext('2d');
  [[0, 1], [2, 1], [1, 0], [1, 2]].forEach(([dx, dy]) => ctx.drawImage(tint, dx, dy));
  ctx.drawImage(body, 1, 1);

  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

/** Desenha o sprite em um canvas visível, ampliado em `scale` (sem suavização). */
export function drawAvatarTo(canvas, avatar, opts = {}, scale = 6) {
  const ctx = canvas.getContext('2d');
  const sprite = getAvatarSprite(avatar, opts);
  canvas.width = SPRITE_W * scale;
  canvas.height = SPRITE_H * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
}

/** Retrato (cabeça e ombros) para HUD/ranking. */
export function drawPortraitTo(canvas, avatar, scale = 4) {
  const ctx = canvas.getContext('2d');
  const sprite = getAvatarSprite(avatar, { dir: 'down', frame: 0, pose: 'idle' });
  canvas.width = 14 * scale;
  canvas.height = 15 * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(sprite, 2, 0, 14, 15, 0, 0, canvas.width, canvas.height);
}

// ───── desenho do corpo ─────
const SHOE = '#23232f';
const SOLE = '#e8e8f0';
const EYE = '#1c1c28';

function paint(ctx, a, dir, frame, pose) {
  const r = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  const skin = SKIN_TONES[a.skin];
  const skinD = shade(skin, -0.14);
  const hair = HAIR_COLORS[a.hairColor];
  const hairD = shade(hair, -0.28);
  const hairL = shade(hair, 0.22);
  const tc = CLOTH_COLORS[a.topColor];
  const tcD = shade(tc, -0.2);
  const bc = CLOTH_COLORS[a.bottomColor];
  const bcD = shade(bc, -0.2);
  const ac = CLOTH_COLORS[a.accColor];
  const acD = shade(ac, -0.25);
  const fem = a.body === 'fem';
  const has = (id) => a.accessories.includes(id);

  const side = dir === 'right';
  const back = dir === 'up';
  const walking = pose === 'walk';
  const cheer = pose === 'cheer';
  const sad = pose === 'sad';
  const study = pose === 'study';
  const interact = pose === 'interact';

  // deslocamentos
  let uy = 0; // corpo superior
  if (walking) uy = frame % 2 === 1 ? -1 : 0;
  else if (pose === 'idle') uy = frame % 2 === 1 ? 1 : 0;
  else if (cheer) uy = frame % 2 === 1 ? -3 : -1;
  const hy = sad ? 1 : 0; // cabeça cai quando triste
  const legL = walking && frame === 0 ? 1 : 0; // perna levantada
  const legR = walking && frame === 2 ? 1 : 0;
  const swing = walking ? [1, 0, -1, 0][frame % 4] : 0; // balanço dos braços

  // ───────── capa (atrás do corpo; de costas ela cobre o tronco — ver mais abaixo) ─────────
  if (has('capa') && !back) {
    if (side) { r(2, 12 + uy, 5, 9, acD); r(2, 12 + uy, 5, 1, ac); r(2, 20, 5, 1, shade(ac, -0.45)); }
    else { r(3, 12 + uy, 10, 9, acD); r(3, 12 + uy, 1, 9, ac); r(12, 12 + uy, 1, 9, ac); r(3, 20, 10, 1, shade(ac, -0.45)); }
  }

  // ───────── pernas / calçados ─────────
  const legX = side ? [5, 8] : [4, 9];
  const legW = side ? 3 : 3;
  const bottom = a.bottom;
  const skirt = bottom === 'saia';
  const shorts = bottom === 'shorts';
  const legsTop = 21;
  const drawLeg = (x, lift, off = 0) => {
    const xx = x + off;
    const end = 24 - lift; // fim da perna (exclusivo)
    if (bottom === 'calca') r(xx, legsTop, legW, end - legsTop, bc);
    else if (shorts) {
      r(xx, legsTop, legW, 1 + (cheer ? 0 : 0), bc);
      r(xx, legsTop + 1, legW, end - legsTop - 1, skin);
    } else r(xx + (skirt ? 1 : 0), legsTop + 1, legW - (skirt ? 2 : 0), end - legsTop - 1, skin);
    // calçado
    r(xx, 24 - lift, legW, 1, SHOE);
    r(xx, 25 - lift, legW, 1, SOLE);
  };
  let offL = 0;
  let offR = 0;
  if (side && walking) {
    offL = [1, 0, -1, 0][frame % 4];
    offR = -offL;
  }
  const lift = cheer && frame % 2 === 1 ? 1 : 0;
  drawLeg(legX[0], legL + lift, offL);
  drawLeg(legX[1], legR + lift, offR);

  // ───────── mochila (atrás do corpo) ─────────
  if (has('mochila') && (back || side)) {
    if (back) r(3, 12 + uy, 10, 8, ac), r(3, 12 + uy, 10, 1, shade(ac, 0.2)), r(5, 16 + uy, 6, 3, acD);
    else r(2, 12 + uy, 4, 8, ac), r(2, 12 + uy, 4, 1, shade(ac, 0.2)), r(3, 16 + uy, 2, 3, acD);
  }

  // ───────── quadril / bermuda / saia ─────────
  const hipsX = side ? 5 : 4;
  const hipsW = side ? 6 : 8;
  if (skirt) {
    r(hipsX - 1, 19 + uy, hipsW + 2, 3, bc);
    r(hipsX - 1, 21, hipsW + 2, 1, bcD);
    for (let x = hipsX; x < hipsX + hipsW; x += 2) r(x, 20 + uy, 1, 1, bcD);
  } else {
    r(hipsX, 19 + uy, hipsW, 21 - (19 + uy), bc);
    r(hipsX, 20, hipsW, 1, bcD);
  }

  // ───────── tronco ─────────
  const tx = side ? 5 : 4;
  const tw = side ? 6 : 8;
  r(tx, 12 + uy, tw, 7 - (uy > 0 ? 0 : 0), tc);
  r(tx, 18 + uy, tw, 1, tcD); // barra
  const topType = a.top;
  if (!back) {
    if (topType === 'camisa') {
      if (!side) {
        r(6, 12 + uy, 2, 1, '#f4f4fa');
        r(8, 12 + uy, 2, 1, '#f4f4fa');
        r(7, 13 + uy, 2, 5, tcD);
        r(8, 14 + uy, 1, 1, '#f4f4fa');
        r(8, 16 + uy, 1, 1, '#f4f4fa');
      } else r(9, 12 + uy, 2, 1, '#f4f4fa'), r(9, 13 + uy, 1, 5, tcD);
    } else if (topType === 'moletom') {
      r(tx + 1, 12 + uy, tw - 2, 1, tcD);
      if (!side) r(6, 16 + uy, 4, 2, tcD);
    } else if (topType === 'jaqueta') {
      r(tx + 1, 12 + uy, tw - 2, 1, shade(tc, -0.35));
      if (!side) {
        r(7, 13 + uy, 1, 6, tcD);
        r(8, 13 + uy, 1, 6, '#e1e1f0');
        r(5, 16 + uy, 1, 1, tcD);
        r(10, 16 + uy, 1, 1, tcD);
      } else r(9, 13 + uy, 1, 6, '#e1e1f0');
    }
  } else if (topType === 'moletom') {
    r(5, 12 + uy, 6, 3, tcD); // capuz nas costas
  }

  // ───────── braços ─────────
  const long = topType !== 'camiseta';
  const sleeveEnd = { camiseta: 14, camisa: 16, moletom: 18, jaqueta: 18 }[topType];
  const cuff = topType === 'moletom' || topType === 'jaqueta';
  const armDraw = (x, y0, len) => {
    // len: comprimento total; manga cobre até sleeveEnd
    for (let i = 0; i < len; i++) {
      const yy = y0 + i;
      const col = yy < sleeveEnd + uy ? tc : skin;
      r(x, yy, 2, 1, cuff && yy === sleeveEnd + uy - 1 ? tcD : col);
    }
  };
  const armLen = 6;
  if (!side) {
    let lY = 12 + uy + (walking ? swing : 0);
    let rY = 12 + uy - (walking ? swing : 0);
    let lLen = armLen;
    let rLen = armLen;
    if (interact) { rY = 8 + uy + (frame % 2 ? 0 : 1); rLen = 6; }
    if (cheer) { lY = 8 + uy; rY = 8 + uy; }
    if (study) { lY = 14 + uy; rY = 14 + uy; lLen = 4; rLen = 4; }
    armDraw(2, lY, lLen);
    armDraw(12, rY, rLen);
    if (study) { r(4, 15 + uy, 1, 2, skin); r(11, 15 + uy, 1, 2, skin); }
    if (has('relogio') && !back) {
      r(2, Math.min(lY + lLen - 2, 17 + uy), 2, 1, '#2b2b3a');
      r(3, Math.min(lY + lLen - 2, 17 + uy), 1, 1, '#9be7ff');
    }
  } else {
    let aY = 12 + uy;
    let ax = 7 + swing;
    if (interact) { aY = 9 + uy; ax = 9; }
    if (cheer) { aY = 8 + uy; ax = 8; }
    if (study) { aY = 14 + uy; ax = 9; }
    armDraw(ax, aY, interact || cheer ? 6 : study ? 4 : armLen);
    if (has('relogio')) {
      r(ax, aY + (interact || cheer ? 4 : 4), 2, 1, '#2b2b3a');
      r(ax + 1, aY + 4, 1, 1, '#9be7ff');
    }
  }

  // livro (pose de estudo)
  if (study && !back) {
    const bx = side ? 8 : 5;
    r(bx, 14 + uy, 6, 4, '#f6f6ff');
    r(bx, 14 + uy, 6, 1, '#4a6cd6');
    r(bx + (frame % 2 ? 2 : 3), 15 + uy, 1, 3, '#c7cbe6');
    r(bx, 17 + uy, 6, 1, '#4a6cd6');
  }

  // mochila (frente: alças)
  if (has('mochila') && !back && !side) {
    r(5, 12 + uy, 1, 6, ac);
    r(10, 12 + uy, 1, 6, ac);
    r(3, 15 + uy, 1, 4, acD);
    r(12, 15 + uy, 1, 4, acD);
  }

  // capa (de costas: cobre o tronco) e gola/fecho (de frente)
  if (has('capa')) {
    if (back) {
      r(3, 12 + uy, 10, 9, ac); r(3, 12 + uy, 10, 1, shade(ac, 0.22)); r(3, 20, 10, 1, shade(ac, -0.45));
      r(6, 14 + uy, 1, 6, acD); r(9, 14 + uy, 1, 6, acD);
    } else if (!side) { r(5, 12 + uy, 6, 1, ac); r(7, 12 + uy, 2, 1, '#ffd23f'); }
  }
  // gravata borboleta
  if (has('gravata') && !back) {
    if (side) { r(8, 12 + uy, 3, 2, ac); r(9, 12 + uy, 1, 2, acD); }
    else { r(5, 12 + uy, 2, 2, ac); r(9, 12 + uy, 2, 2, ac); r(7, 12 + uy, 2, 2, acD); r(5, 12 + uy, 1, 1, shade(ac, 0.3)); r(10, 12 + uy, 1, 1, shade(ac, 0.3)); }
  }

  // ───────── pescoço e cabeça ─────────
  r(7, 12 + uy + hy - 0, 2, 1, skinD);
  const hx = 4;
  const headY = 4 + uy + hy;
  // orelhas
  if (!back && !side) { r(3, headY + 4, 1, 2, skin); r(12, headY + 4, 1, 2, skin); }
  r(hx, headY, 8, 8, skin);
  if (fem) { r(hx, headY + 7, 1, 1, 'rgba(0,0,0,0)'); }
  r(hx + 1, headY + 7, 6, 1, skinD); // queixo (sombra suave)

  // ───────── rosto ─────────
  if (!back) {
    const ey = headY + (study ? 5 : 4); // olhos
    const happy = cheer;
    const mouthY = headY + 6;
    const mouthCol = fem ? '#c2556b' : shade(skin, -0.38);
    if (!side) {
      if (happy) {
        [[5, 1], [6, 0], [9, 0], [10, 1]].forEach(([x, d]) => r(x, ey + d, 1, 1, EYE));
        r(7, mouthY, 2, 2, '#7a1f33');
      } else {
        r(6, ey, 1, 2, EYE);
        r(9, ey, 1, 2, EYE);
        if (fem) { r(5, ey - 1, 1, 1, EYE); r(10, ey - 1, 1, 1, EYE); }
        if (sad) {
          r(5, ey - 2, 1, 1, EYE); r(6, ey - 3, 1, 1, EYE);
          r(9, ey - 3, 1, 1, EYE); r(10, ey - 2, 1, 1, EYE);
          r(7, mouthY, 2, 1, mouthCol);
          r(6, mouthY + 1, 1, 1, mouthCol); r(9, mouthY + 1, 1, 1, mouthCol);
          r(5, mouthY - 1, 1, 1, '#6ec6ff');
        } else {
          r(7, mouthY, 2, 1, mouthCol);
          if (!fem) r(5, ey - 2, 2, 1, hairD), r(9, ey - 2, 2, 1, hairD);
        }
      }
      if (fem && !sad) { r(5, mouthY - 1, 1, 1, 'rgba(255,120,140,.45)'); r(10, mouthY - 1, 1, 1, 'rgba(255,120,140,.45)'); }
      if (has('oculos')) {
        r(5, ey - 1, 3, 3, 'rgba(160,220,255,.35)');
        r(8, ey - 1, 3, 3, 'rgba(160,220,255,.35)');
        ctx.strokeStyle = acD;
        ctx.lineWidth = 1;
        ctx.strokeRect(5.5, ey - 0.5, 2, 2);
        ctx.strokeRect(8.5, ey - 0.5, 2, 2);
        r(7, ey, 2, 1, acD);
      }
      if (has('oculos_sol')) {
        r(4, ey - 1, 3, 2, '#15151f'); r(9, ey - 1, 3, 2, '#15151f'); r(7, ey - 1, 2, 1, '#15151f');
        r(3, ey - 1, 1, 1, '#15151f'); r(12, ey - 1, 1, 1, '#15151f');
        r(4, ey - 1, 1, 1, '#6a6a8f'); r(9, ey - 1, 1, 1, '#6a6a8f');
      }
    } else {
      // perfil (olhando para a direita)
      if (happy) { r(9, ey + 1, 1, 1, EYE); r(10, ey, 1, 1, EYE); }
      else {
        r(10, ey, 1, 2, EYE);
        if (fem) r(10, ey - 1, 1, 1, EYE);
        if (sad) r(10, ey - 2, 1, 1, EYE);
      }
      r(11, headY + 5, 1, 1, skinD); // nariz
      r(10, mouthY, 1, 1, mouthCol);
      if (has('oculos')) {
        r(9, ey - 1, 3, 3, 'rgba(160,220,255,.35)');
        ctx.strokeStyle = acD;
        ctx.lineWidth = 1;
        ctx.strokeRect(9.5, ey - 0.5, 2, 2);
        r(5, ey, 4, 1, acD);
      }
      if (has('oculos_sol')) {
        r(9, ey - 1, 3, 2, '#15151f'); r(5, ey - 1, 4, 1, '#15151f'); r(9, ey - 1, 1, 1, '#6a6a8f');
      }
    }
  }

  // ───────── cabelo ─────────
  paintHair(r, a.hair, dir, { hair, hairD, hairL, headY, uy, hy });

  // ───────── acessórios na cabeça ─────────
  if (has('fones')) {
    r(4, headY - 1, 8, 1, acD);
    r(3, headY + 2, 1, 1, acD);
    r(12, headY + 2, 1, 1, acD);
    if (!side) { r(2, headY + 3, 2, 4, ac); r(12, headY + 3, 2, 4, ac); r(3, headY + 4, 1, 2, shade(ac, 0.25)); r(12, headY + 4, 1, 2, shade(ac, 0.25)); }
    else { r(5, headY + 3, 3, 4, ac); r(6, headY + 4, 1, 2, shade(ac, 0.25)); }
  }
  if (has('bone')) {
    r(4, headY - 1, 8, 3, ac);
    r(4, headY - 1, 8, 1, shade(ac, 0.2));
    r(3, headY + 1, 10, 1, acD);
    if (!back && !side) r(4, headY + 2, 8, 1, acD); // aba
    if (side) r(10, headY + 1, 4, 1, acD);
    if (back) r(6, headY + 1, 4, 1, acD);
  }

  // ───────── acessórios da lojinha (cabeça) ─────────
  if (has('laco')) { // laço rosa na lateral da cabeça
    const bx = side ? 4 : 10; const by = headY - 1;
    r(bx, by, 3, 3, '#ff5fa2'); r(bx + 1, by + 1, 1, 1, '#c92a74'); r(bx, by, 1, 1, '#ff9ccb');
  }
  if (has('orelhas')) { // orelhas de gatinho na cor do cabelo
    const ear = (x, flip) => { // x = canto esquerdo da orelha; flip = orelha direita (ponta para fora)
      r(x, headY - 1, 3, 1, hair);
      r(x + (flip ? 1 : 0), headY - 2, 2, 1, hair);
      r(x + (flip ? 2 : 0), headY - 3, 1, 1, hair);
      if (!back) r(x + 1, headY - 1, 1, 1, '#ff9ab8');
    };
    if (side) { r(6, headY - 1, 3, 1, hair); r(7, headY - 2, 2, 1, hair); r(8, headY - 3, 1, 1, hair); r(7, headY - 1, 1, 1, '#ff9ab8'); }
    else { ear(4, false); ear(9, true); }
  }
  if (has('aureola')) { // auréola flutuando acima da cabeça
    r(5, headY - 4, 6, 1, '#fff3a0'); r(4, headY - 3, 1, 1, '#ffd23f'); r(11, headY - 3, 1, 1, '#ffd23f'); r(5, headY - 2, 6, 1, '#ffd23f');
  }
  if (has('capelo')) { // capelo de formatura com borla dourada
    const cap = '#23233a'; const capL = '#3a3a5c'; const gold = '#ffd23f';
    if (side) {
      r(5, headY - 3, 7, 1, capL); r(3, headY - 2, 11, 1, cap); r(5, headY - 1, 7, 2, cap); r(3, headY - 2, 11, 1, capL);
      r(3, headY - 2, 1, 4, gold);
    } else {
      r(4, headY - 3, 8, 1, capL); r(2, headY - 2, 12, 1, cap); r(4, headY - 1, 8, 2, cap); r(2, headY - 2, 12, 1, capL);
      r(7, headY - 4, 2, 1, gold); r(13, headY - 2, 1, 4, gold); r(13, headY + 2, 1, 1, '#c79a0a');
    }
  }
  if (has('coroa')) { // coroa de ouro com joia
    const g = '#ffd23f'; const gD = '#c79a0a';
    if (side) {
      r(5, headY - 1, 7, 2, g); r(5, headY, 7, 1, gD); r(5, headY - 2, 1, 1, g); r(8, headY - 3, 1, 2, g); r(11, headY - 2, 1, 1, g); r(9, headY, 1, 1, '#e94f4f');
    } else {
      r(4, headY - 1, 8, 2, g); r(4, headY, 8, 1, gD); r(4, headY - 2, 1, 1, g); r(7, headY - 3, 2, 2, g); r(11, headY - 2, 1, 1, g);
      r(5, headY - 1, 1, 1, shade(g, 0.4)); if (!back) r(7, headY, 2, 1, '#e94f4f');
    }
  }
}

function paintHair(r, style, dir, { hair, hairD, hairL, headY, hy }) {
  const back = dir === 'up';
  const side = dir === 'right';
  const hY = headY; // topo da cabeça
  const tex = (x, y, w, h) => {
    // textura de fios (pixels escuros alternados)
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if ((xx + yy) % 3 === 0) r(x + xx, y + yy, 1, 1, hairD);
  };

  if (back) {
    const full = { curto: 7, liso: 10, longo: 13, cacheado: 8, crespo: 8, rabo: 7, coque: 7 }[style] ?? 7;
    r(4, hY - 1, 8, full, hair);
    r(5, hY - 1, 6, 1, hairL);
    if (style === 'longo' || style === 'liso') r(3, hY + 2, 1, full - 3, hair), r(12, hY + 2, 1, full - 3, hair);
    if (style === 'cacheado') { r(3, hY - 2, 10, 8, hair); tex(3, hY - 2, 10, 8); }
    if (style === 'crespo') { r(2, hY - 3, 12, 11, hair); tex(2, hY - 3, 12, 11); }
    if (style === 'rabo') { r(6, hY + 5, 4, 7, hair); r(6, hY + 5, 4, 1, '#ff5d73'); r(7, hY + 6, 2, 5, hairD); }
    if (style === 'coque') { r(6, hY - 3, 4, 3, hair); r(6, hY - 3, 4, 1, hairL); }
    return;
  }

  if (side) {
    const cap = () => { r(4, hY - 1, 8, 3, hair); r(5, hY - 1, 6, 1, hairL); r(4, hY + 2, 4, 3, hair); r(10, hY + 1, 2, 1, hair); };
    switch (style) {
      case 'curto': cap(); r(4, hY + 5, 2, 1, hair); break;
      case 'liso': cap(); r(3, hY + 2, 4, 8, hair); break;
      case 'longo': cap(); r(2, hY + 2, 5, 13, hair); r(2, hY + 2, 1, 13, hairD); break;
      case 'cacheado': r(3, hY - 2, 9, 5, hair); r(3, hY + 3, 4, 4, hair); tex(3, hY - 2, 9, 9); break;
      case 'crespo': r(2, hY - 3, 10, 7, hair); r(2, hY + 4, 4, 4, hair); tex(2, hY - 3, 10, 11); break;
      case 'rabo': cap(); r(2, hY + 3, 3, 8, hair); r(3, hY + 2, 2, 1, '#ff5d73'); r(2, hY + 8, 2, 2, hairD); break;
      case 'coque': cap(); r(3, hY - 3, 4, 4, hair); r(3, hY - 3, 4, 1, hairL); break;
      default: cap();
    }
    return;
  }

  // frente
  const cap = () => {
    r(4, hY - 1, 8, 4, hair);
    r(5, hY - 2, 6, 1, hair);
    r(5, hY - 1, 3, 1, hairL);
    r(4, hY + 3, 1, 2, hair);
    r(11, hY + 3, 1, 2, hair);
    r(8, hY + 2, 1, 1, hairD); // repartido
  };
  switch (style) {
    case 'curto': cap(); break;
    case 'liso': cap(); r(3, hY + 1, 1, 9, hair); r(12, hY + 1, 1, 9, hair); r(3, hY + 1, 1, 1, hairD); break;
    case 'longo':
      cap();
      r(3, hY, 1, 13, hair); r(12, hY, 1, 13, hair);
      r(3, hY + 5, 1, 8, hairD); r(12, hY + 5, 1, 8, hairD);
      break;
    case 'cacheado':
      r(3, hY - 2, 10, 5, hair); r(4, hY - 3, 8, 1, hair);
      r(3, hY + 3, 1, 4, hair); r(12, hY + 3, 1, 4, hair);
      tex(3, hY - 3, 10, 6);
      r(5, hY + 3, 6, 1, hair); // franja
      break;
    case 'crespo':
      r(2, hY - 3, 12, 6, hair); r(3, hY - 4, 10, 1, hair);
      r(2, hY + 3, 2, 5, hair); r(12, hY + 3, 2, 5, hair);
      tex(2, hY - 4, 12, 7);
      break;
    case 'rabo': cap(); r(12, hY + 1, 1, 1, '#ff5d73'); r(13, hY + 2, 1, 6, hair); r(13, hY + 3, 1, 5, hairD); break;
    case 'coque': cap(); r(6, hY - 4, 4, 3, hair); r(6, hY - 4, 4, 1, hairL); break;
    default: cap();
  }
}
