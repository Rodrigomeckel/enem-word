import { AREA_IDS } from '../data/areas.js';
import { shuffle } from './rng.js';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * filters: { area, materia, ano, dificuldade, tipo, search, status }
 * status: all | answered | unanswered | correct | wrong  (usa answeredMap { [id]: correctBool })
 */
export function filterQuestions(list, filters = {}, answeredMap = {}) {
  const f = filters;
  const needle = f.search ? norm(f.search) : '';
  return list.filter((q) => {
    if (f.area && q.area !== f.area) return false;
    if (f.materia && q.materia !== f.materia) return false;
    if (f.ano && Number(q.ano) !== Number(f.ano)) return false;
    if (f.dificuldade && q.dificuldade !== f.dificuldade) return false;
    if (f.tipo && q.tipo !== f.tipo) return false;
    if (needle && !norm(`${q.enunciado} ${q.assunto} ${q.materia}`).includes(needle)) return false;
    const has = Object.prototype.hasOwnProperty.call(answeredMap, q.id);
    switch (f.status) {
      case 'answered': return has;
      case 'unanswered': return !has;
      case 'correct': return has && answeredMap[q.id] === true;
      case 'wrong': return has && answeredMap[q.id] === false;
      default: return true;
    }
  });
}

/**
 * Escolhe `count` itens do pool. balanced=true distribui igualmente entre as áreas
 * e mantém as áreas agrupadas (como os blocos da prova).
 */
export function selectQuestions(pool, count, { balanced = false, rng = Math.random } = {}) {
  if (!balanced) return shuffle(pool, rng).slice(0, count);
  const groups = AREA_IDS.map((id) => shuffle(pool.filter((q) => q.area === id), rng)).filter((g) => g.length);
  if (!groups.length) return [];
  const picked = groups.map(() => []);
  // distribui em rodadas para tolerar áreas com poucas questões
  let remaining = Math.min(count, groups.reduce((s, g) => s + g.length, 0));
  for (let round = 0; remaining > 0; round++) {
    let progressed = false;
    for (let g = 0; g < groups.length && remaining > 0; g++) {
      if (round < groups[g].length) {
        picked[g].push(groups[g][round]);
        remaining--;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return picked.flat();
}
