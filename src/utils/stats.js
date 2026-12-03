import { AREAS } from '../data/areas.js';
import { pct } from './format.js';

/** stats = { [materia]: { area, answered, correct } } → desempenho por área. */
export function areaBreakdown(stats = {}) {
  return AREAS.map((a) => {
    let answered = 0;
    let correct = 0;
    for (const s of Object.values(stats)) {
      if (s.area === a.id) {
        answered += s.answered || 0;
        correct += s.correct || 0;
      }
    }
    return { ...a, answered, correct, percent: pct(correct, answered), hasData: answered > 0 };
  });
}

/** Matérias ordenadas por desempenho (apenas com amostra mínima). */
export function materiaBreakdown(stats = {}, minAnswered = 1) {
  return Object.entries(stats)
    .filter(([, s]) => (s.answered || 0) >= minAnswered)
    .map(([materia, s]) => ({ materia, area: s.area, answered: s.answered, correct: s.correct, percent: pct(s.correct, s.answered) }))
    .sort((a, b) => b.percent - a.percent || b.answered - a.answered);
}

/**
 * Recomendação de estudo: a matéria mais fraca (mín. 2 respostas); sem dados, null.
 * Retorna { materia, area, percent, message }.
 */
export function recommendation(stats = {}) {
  const list = materiaBreakdown(stats, 2);
  if (!list.length) return null;
  const weakest = list[list.length - 1];
  const areaName = AREAS.find((a) => a.id === weakest.area)?.nome || weakest.area;
  return {
    materia: weakest.materia,
    area: weakest.area,
    percent: weakest.percent,
    message: weakest.percent >= 80
      ? `Seu menor desempenho está em ${weakest.materia} (${weakest.percent}%), mas está ótimo! Continue praticando.`
      : `Você está tendo dificuldade em ${areaName}. Recomendamos estudar ${weakest.materia}.`,
  };
}
