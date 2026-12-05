// Fluxo de quiz compartilhado: monta a sessão a partir de filtros e leva o jogador à tela de prova.
import { getBackend } from './backend.js';
import { QuizSession } from './quiz-session.js';
import { SIMULADO } from '../config.js';
import { navigate } from '../router.js';
import { toast } from '../components/ui.js';
import { recommendation } from '../utils/stats.js';
import { store } from '../store.js';
import { areaById } from '../data/areas.js';

let active = null;
export const getActiveQuiz = () => active;
export const clearActiveQuiz = () => { active = null; };

const TITLES = { treino: 'TREINO', simulado: 'SIMULADO', enem: 'SIMULADO ENEM' };

/**
 * opts: { mode: treino|simulado|enem, area, materia, dificuldade, status, n, timed, title, questions }
 * `questions` (opcional) usa uma lista pronta (ex.: "refazer erradas").
 */
export async function beginQuiz(opts = {}) {
  const mode = opts.mode || 'treino';
  const backend = getBackend();
  const filters = {};
  ['area', 'materia', 'dificuldade', 'status', 'ano', 'tipo'].forEach((k) => { if (opts[k]) filters[k] = opts[k]; });
  const wanted = Math.max(1, Math.min(200, Number(opts.n) || 10));

  let questions = opts.questions;
  if (!questions) {
    try {
      questions = await backend.pickQuestions(filters, wanted, { balanced: mode === 'enem' && !filters.area });
    } catch (err) {
      toast(`Não foi possível carregar as questões: ${err.message}`, 5000, 'bad');
      return false;
    }
  }
  if (!questions.length) {
    toast('Nenhuma questão encontrada com esses filtros. Tente ampliar a busca. 🔎', 4500, 'bad');
    return false;
  }
  if (!opts.questions && filters.tipo !== 'treino' && questions.some((q) => q.tipo !== 'oficial')) {
    toast(backend.kind === 'supabase'
      ? 'Seu banco ainda não tem questões oficiais do ENEM — usando questões de treino. (Administrador: Menu → Importar questões oficiais.) 📚'
      : 'Não consegui buscar questões oficiais agora (sem conexão com a API do ENEM). Usando questões de treino. 📡', 6500);
  } else if (!opts.questions && backend.lastRelaxed) {
    toast('A API do ENEM não separa por matéria nem dificuldade — sorteei questões oficiais da área escolhida. 🎯', 5200);
  } else if (!opts.questions && questions.length < wanted) {
    toast(`O banco tem só ${questions.length} questão(ões) com esse filtro — vamos com elas!`, 4200);
  }

  const timed = opts.timed ?? mode !== 'treino';
  const area = filters.area ? areaById(filters.area)?.nome : null;
  const title = opts.title || `${TITLES[mode]}${area && mode !== 'enem' ? ` · ${area}` : ''}`;
  active = new QuizSession({
    backend, questions, mode, title,
    seconds: timed && mode !== 'treino' ? questions.length * SIMULADO.secondsPerQuestion : null,
  });
  active.meta = { opts };
  navigate('/quiz');
  return true;
}

/** Treino na matéria mais fraca (ou treino geral, se ainda não há dados). */
export async function startRecommended() {
  const rec = recommendation(store.state.profile?.stats);
  if (!rec) {
    toast('Responda algumas questões primeiro para eu saber onde você precisa de reforço! 📚', 4500);
    return beginQuiz({ mode: 'treino', n: 5 });
  }
  toast(rec.message, 4500);
  return beginQuiz({ mode: 'treino', area: rec.area, materia: rec.materia, n: 5 });
}

// "Humor" do personagem ao voltar da prova para o mundo (comemora ou fica triste).
let mood = null;
export const setReturnMood = (m) => { mood = m; };
export const consumeMood = () => { const m = mood; mood = null; return m; };

// Posição do jogador no mundo: guardada ao sair e devolvida ao voltar (ex.: depois de uma prova).
let lastPos = null;
export const savePlayerPos = (pos) => { lastPos = pos; };
export const takePlayerPos = () => { const p = lastPos; lastPos = null; return p; };
