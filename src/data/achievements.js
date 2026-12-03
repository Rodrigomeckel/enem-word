// Conquistas declarativas (serializáveis → espelham a tabela `achievements`).
// criterio.type: answered | correct | correct_area | simulados | streak | xp

export const ACHIEVEMENTS = [
  { id: 'primeira-questao', icone: '🏆', nome: 'Primeira Questão', descricao: 'Respondeu sua primeira questão.', criterio: { type: 'answered', value: 1 } },
  { id: 'primeiro-acerto', icone: '✅', nome: 'Na Mosca', descricao: 'Acertou sua primeira questão.', criterio: { type: 'correct', value: 1 } },
  { id: 'sete-dias', icone: '🔥', nome: '7 Dias', descricao: 'Estudou durante 7 dias seguidos.', criterio: { type: 'streak', value: 7 } },
  { id: 'genio-matematica', icone: '🧠', nome: 'Gênio da Matemática', descricao: 'Acertou 100 questões de Matemática.', criterio: { type: 'correct_area', area: 'Matemática', value: 100 } },
  { id: 'maratonista', icone: '📚', nome: 'Maratonista', descricao: 'Completou 10 simulados.', criterio: { type: 'simulados', value: 10 } },
  { id: 'escritor', icone: '✍️', nome: 'Pena Afiada', descricao: 'Escreveu e corrigiu sua primeira redação.', criterio: { type: 'essays', value: 1 } },
  { id: 'mestre-enem', icone: '👑', nome: 'Mestre do ENEM', descricao: 'Conquistou 10.000 XP.', criterio: { type: 'xp', value: 10000 } },
];

function satisfied(c, p) {
  switch (c.type) {
    case 'answered': return (p.answered || 0) >= c.value;
    case 'correct': return (p.correct || 0) >= c.value;
    case 'simulados': return (p.simulados || 0) >= c.value;
    case 'streak': return Math.max(p.streak || 0, p.bestStreak || 0) >= c.value;
    case 'essays': return (p.essays || 0) >= c.value;
    case 'xp': return (p.xp || 0) >= c.value;
    case 'correct_area': {
      let total = 0;
      for (const s of Object.values(p.stats || {})) if (s.area === c.area) total += s.correct || 0;
      return total >= c.value;
    }
    default: return false;
  }
}

/** Retorna os ids de conquistas que o perfil já merece (inclusive as já desbloqueadas). */
export function evaluateAchievements(profile) {
  return ACHIEVEMENTS.filter((a) => satisfied(a.criterio, profile)).map((a) => a.id);
}

export const achievementById = (id) => ACHIEVEMENTS.find((a) => a.id === id);
