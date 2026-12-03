// Grade de colisão derivada do mapa (tiles + objetos que bloqueiam).
import { T } from './draw-utils.js';

export function buildCollision(world) {
  const { w, h } = world;
  const blocked = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = world.tiles[y][x].k;
      if (k === 'void' || k === 'wall') blocked[y * w + x] = 1;
    }
  }
  for (const o of world.objects) {
    if (!o.blocks) continue;
    for (let yy = o.y; yy < o.y + o.h; yy++) {
      for (let xx = o.x; xx < o.x + o.w; xx++) if (xx >= 0 && yy >= 0 && xx < w && yy < h) blocked[yy * w + xx] = 1;
    }
  }

  const isBlocked = (tx, ty) => tx < 0 || ty < 0 || tx >= w || ty >= h || blocked[ty * w + tx] === 1;

  /** Caixa (centro x,y; meia-largura hw; meia-altura hh) em px colide com tiles bloqueados? */
  const boxBlocked = (x, y, hw, hh) => {
    const x0 = Math.floor((x - hw) / T);
    const x1 = Math.floor((x + hw) / T);
    const y0 = Math.floor((y - hh) / T);
    const y1 = Math.floor((y + hh) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isBlocked(tx, ty)) return true;
    return false;
  };

  return { w, h, isBlocked, boxBlocked };
}
