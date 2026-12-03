// Busca em largura na grade (4 direções). O mapa é pequeno, então é rápida e previsível,
// e a ordem fixa dos vizinhos gera caminhos em "L" (mais naturais que escadinhas).

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * @param {(x:number,y:number)=>boolean} isBlocked
 * @param {{x:number,y:number}} start tile inicial
 * @param {(x:number,y:number)=>boolean} isGoal
 * @returns {{x:number,y:number}[]|null} caminho SEM o tile inicial (vazio se já está no objetivo)
 */
export function findPath(isBlocked, w, h, start, isGoal, maxNodes = 4000) {
  if (isGoal(start.x, start.y)) return [];
  const idx = (x, y) => y * w + x;
  const prev = new Int32Array(w * h).fill(-2);
  const queue = [idx(start.x, start.y)];
  prev[queue[0]] = -1;
  let head = 0;
  while (head < queue.length && head < maxNodes) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = idx(nx, ny);
      if (prev[ni] !== -2 || isBlocked(nx, ny)) continue;
      prev[ni] = cur;
      if (isGoal(nx, ny)) {
        const path = [];
        let c = ni;
        while (c !== -1 && c !== idx(start.x, start.y)) {
          const x = c % w;
          path.push({ x, y: (c - x) / w });
          c = prev[c];
        }
        return path.reverse();
      }
      queue.push(ni);
    }
  }
  return null;
}

/** Tile livre mais próximo de (x,y) (inclusive ele mesmo). */
export function nearestFree(isBlocked, w, h, x, y) {
  const p = findPath(() => false, w, h, { x, y }, (tx, ty) => !isBlocked(tx, ty));
  if (p === null) return null;
  return p.length ? p[p.length - 1] : { x, y };
}
