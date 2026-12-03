// Motor de questões — independente de interface (testável em Node).
//
// mode 'treino'  : corrige cada questão na hora (feedback imediato + explicação).
// mode 'simulado': respostas ficam guardadas; correção e recompensas ao finalizar.
// mode 'enem'    : igual ao simulado, com questões balanceadas por área.

import { pct } from '../utils/format.js';
import { AREAS } from '../data/areas.js';

export class QuizSession {
  constructor({ backend, questions, mode = 'treino', title = 'Treino', seconds = null, now = () => Date.now() }) {
    if (!questions?.length) throw new Error('Nenhuma questão disponível para este filtro.');
    this.backend = backend;
    this.mode = mode;
    this.kind = mode === 'treino' ? 'treino' : 'simulado';
    this.title = title;
    this.limitSeconds = seconds;
    this.now = now;
    this.items = questions.map((q) => ({ q, choice: null, marked: false, result: null }));
    this.idx = 0;
    this.startedAt = now();
    this.finishedAt = null;
    this.xp = 0;
    this.coins = 0;
    this.bonus = false;
    this.profile = null;
    this.summary = null;
    this.busy = false;
  }

  get total() { return this.items.length; }
  get current() { return this.items[this.idx]; }
  get answeredCount() { return this.items.filter((i) => i.choice).length; }
  get isFinished() { return !!this.finishedAt; }

  elapsed() { return Math.floor(((this.finishedAt ?? this.now()) - this.startedAt) / 1000); }
  remaining() { return this.limitSeconds == null ? null : Math.max(0, this.limitSeconds - this.elapsed()); }
  timeUp() { return this.limitSeconds != null && this.remaining() === 0; }

  go(i) { if (i >= 0 && i < this.total) this.idx = i; return this.idx; }
  next() { return this.go(this.idx + 1); }
  prev() { return this.go(this.idx - 1); }

  choose(letter) {
    const it = this.current;
    if (this.isFinished || it.result) return false; // já corrigida
    it.choice = it.choice === letter && this.kind === 'simulado' ? null : letter; // simulado permite desmarcar
    return true;
  }

  toggleMark() { this.current.marked = !this.current.marked; return this.current.marked; }

  /** Treino: corrige a questão atual. */
  async check() {
    const it = this.current;
    if (this.kind !== 'treino' || !it.choice || it.result || this.busy) return null;
    this.busy = true;
    try {
      const res = await this.backend.answer({ question: it.q, choice: it.choice, mode: 'treino' });
      it.result = {
        questionId: it.q.id, choice: it.choice, correct: res.correct, resposta: res.resposta,
        explicacao: res.explicacao, xp: res.xp, coins: res.coins, rewarded: res.rewarded,
      };
      this.xp += res.xp;
      this.coins += res.coins;
      this.profile = res.profile;
      return { ...it.result, profile: res.profile };
    } finally {
      this.busy = false;
    }
  }

  /** Encerra a sessão e devolve o resumo. */
  async finish() {
    if (this.isFinished) return this.summary;
    if (this.busy) throw new Error('Aguarde a correção terminar.');
    this.busy = true;
    try {
      const seconds = this.elapsed();
      if (this.kind === 'simulado') {
        const out = await this.backend.finishSimulado({
          answers: this.items.map((i) => ({ question: i.q, choice: i.choice })),
          seconds,
          titulo: this.title,
        });
        this.items.forEach((it, i) => { it.result = out.results[i]; });
        this.xp = out.totals.xp;
        this.coins = out.totals.coins;
        this.bonus = out.totals.bonus;
        this.profile = out.profile;
      }
      this.finishedAt = this.now();
      this.summary = buildSummary(this.items, this.elapsed(), this.xp, this.coins, this.bonus);
      return this.summary;
    } finally {
      this.busy = false;
    }
  }
}

export function buildSummary(items, seconds, xp = 0, coins = 0, bonus = false) {
  const answered = items.filter((i) => i.choice).length;
  const correct = items.filter((i) => i.result?.correct).length;
  const byArea = {};
  for (const it of items) {
    const a = (byArea[it.q.area] ||= { total: 0, answered: 0, correct: 0 });
    a.total += 1;
    if (it.choice) a.answered += 1;
    if (it.result?.correct) a.correct += 1;
  }
  const ranked = AREAS.filter((a) => byArea[a.id])
    .map((a) => ({ id: a.id, nome: a.nome, icone: a.icone, ...byArea[a.id], percent: pct(byArea[a.id].correct, byArea[a.id].total) }))
    .sort((x, y) => y.percent - x.percent);
  return {
    total: items.length,
    answered,
    correct,
    wrong: answered - correct,
    blank: items.length - answered,
    percent: pct(correct, items.length),
    seconds,
    xp,
    coins,
    bonus,
    byArea: ranked,
    best: ranked[0] || null,
    worst: ranked.length > 1 ? ranked[ranked.length - 1] : null,
  };
}
