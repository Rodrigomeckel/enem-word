// Banco de questões em memória: questões de treino (estáticas) + questões oficiais do ENEM
// baixadas sob demanda da API e guardadas em cache local (para uso offline e menos requisições).
import { QUESTIONS } from './questions.js';
import { ENEM_API, STORAGE_KEYS } from '../config.js';

const byId = new Map(QUESTIONS.map((q) => [q.id, q]));
let storage = null;

function persist() {
  if (!storage) return;
  const official = [...byId.values()].filter((q) => q.tipo === 'oficial');
  // Mantém só as mais recentes dentro do limite (localStorage é pequeno).
  let keep = official.slice(-ENEM_API.cacheMax);
  while (keep.length) {
    try { storage.setItem(STORAGE_KEYS.official, JSON.stringify(keep)); return; } catch { keep = keep.slice(Math.ceil(keep.length / 2)); }
  }
}

export const bank = {
  /** Liga o armazenamento e carrega o cache de oficiais. */
  attachStorage(s) {
    storage = s;
    try {
      const cached = JSON.parse(s.getItem(STORAGE_KEYS.official) || '[]');
      for (const q of cached) if (q?.tipo === 'oficial' && q.id && !byId.has(q.id)) byId.set(q.id, q);
    } catch { /* cache corrompido: ignora */ }
  },
  all: () => [...byId.values()],
  official: () => [...byId.values()].filter((q) => q.tipo === 'oficial'),
  get: (id) => byId.get(id),
  /** Remove oficiais da memória (uso em testes). */
  clearOfficial() { for (const q of this.official()) byId.delete(q.id); },
  /** Registra questões oficiais novas; devolve quantas eram inéditas. */
  addOfficial(list) {
    let added = 0;
    for (const q of list) if (!byId.has(q.id)) { byId.set(q.id, q); added++; }
    if (added) persist();
    return added;
  },
};
