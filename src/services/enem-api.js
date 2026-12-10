// Cliente da API pública de questões do ENEM (enem.dev). Isomórfico: roda no navegador e no Node
// (scripts/import-enem.mjs). Nada aqui toca DOM ou localStorage.
//
// Formato esperado (API v1):
//   GET {base}/exams                       → [{ title, year, disciplines, languages }]
//   GET {base}/exams/{year}/questions?limit=&offset=&language=
//        → { metadata:{ limit, offset, total, hasMore }, questions:[{ index, discipline, language, year,
//            context, files[], correctAlternative, alternativesIntroduction,
//            alternatives:[{ letter, text, file, isCorrect }] }] }
// A normalização é tolerante: questões que não dá para exibir/corrigir com segurança são descartadas.

import { ENEM_API } from '../config.js';
import { LETTERS } from '../data/areas.js';
import { shuffle } from '../utils/rng.js';

const DISCIPLINE = {
  linguagens: { area: 'Linguagens', materia: 'Linguagens' },
  'ciencias-humanas': { area: 'Humanas', materia: 'Ciências Humanas' },
  'ciencias-natureza': { area: 'Natureza', materia: 'Ciências da Natureza' },
  matematica: { area: 'Matemática', materia: 'Matemática' },
};
const LANG_MATERIA = { ingles: 'Inglês', espanhol: 'Espanhol' };
// Posição aproximada de cada área na prova (180 itens) — só para sortear páginas mais perto da área pedida.
const AREA_SPAN = { Linguagens: [0, 50], Humanas: [45, 95], Natureza: [90, 140], Matemática: [135, 185] };

const IMG_MD = /!\[[^\]]*]\((https?:\/\/[^)\s]+)\)/g;
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);
const clean = (s) => String(s ?? '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/**
 * Converte uma questão da API para o formato do jogo; devolve null se não for utilizável.
 * `why` (opcional): objeto que recebe a contagem dos motivos de descarte (para o importador mostrar por que faltam questões).
 * Alternativa que na API é só uma figura vira o texto `![](https://…)`; o jogo desenha a imagem (ver optContent em pages/quiz.js).
 */
export function normalizeQuestion(raw, exam = {}, why = null) {
  const no = (k) => { if (why) why[k] = (why[k] || 0) + 1; return null; };
  if (!raw || typeof raw !== 'object') return no('invalida');
  const year = Number(raw.year ?? exam.year);
  const disc = DISCIPLINE[String(raw.discipline || '').toLowerCase()];
  if (!year) return no('sem_ano');
  if (!disc) return no('disciplina_desconhecida');

  const alts = Array.isArray(raw.alternatives) ? raw.alternatives : [];
  if (alts.length !== 5) return no('alternativas_invalidas');
  const byLetter = new Map(alts.map((a) => [String(a.letter || '').toUpperCase(), a]));
  if (!LETTERS.every((l) => byLetter.has(l))) return no('alternativas_invalidas');
  const alternativas = LETTERS.map((l) => {
    const a = byLetter.get(l);
    const t = clean(a.text);
    if (t) return t;
    const f = safeUrl(typeof a.file === 'string' ? a.file : a.file?.url);
    return f ? `![](${f})` : '';
  });
  if (alternativas.some((t) => !t)) return no('alternativa_vazia');

  let resposta = String(raw.correctAlternative || '').toUpperCase();
  if (!LETTERS.includes(resposta)) resposta = alts.find((a) => a.isCorrect)?.letter?.toUpperCase() || '';
  if (!LETTERS.includes(resposta)) return no('sem_gabarito'); // anulada / sem gabarito

  const images = [];
  const strip = (t) => String(t ?? '').replace(IMG_MD, (_, u) => { images.push(u); return ''; });
  const texto = [strip(raw.context), strip(raw.alternativesIntroduction)].map(clean).filter(Boolean).join('\n\n');
  if (!texto) return no('sem_texto');
  for (const f of Array.isArray(raw.files) ? raw.files : []) images.push(typeof f === 'string' ? f : f?.url);
  const imagens = [...new Set(images.map(safeUrl).filter(Boolean))];

  const lang = raw.language ? String(raw.language).toLowerCase() : null;
  const index = Number(raw.index);
  return {
    id: `enem-${year}-${index}${lang ? `-${lang}` : ''}`,
    area: disc.area,
    materia: (lang && LANG_MATERIA[lang]) || disc.materia,
    assunto: raw.title ? String(raw.title).slice(0, 120) : `Questão ${index}`,
    ano: year,
    dificuldade: 'Não classificada',
    tipo: 'oficial',
    fonte: `ENEM ${year}, questão ${index} — Inep (via enem.dev)`,
    enunciado: texto,
    imagem: imagens[0] || null,
    imagens,
    alternativas,
    resposta,
    explicacao: '',
  };
}

async function getJson(url, { fetchFn = globalThis.fetch, timeoutMs = ENEM_API.timeoutMs } = {}) {
  if (typeof fetchFn !== 'function') throw new Error('fetch indisponível');
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { headers: { Accept: 'application/json' }, signal: ctl?.signal });
    if (!res.ok) throw new Error(`API do ENEM respondeu ${res.status}`);
    return await res.json();
  } finally { if (timer) clearTimeout(timer); }
}

export class EnemApi {
  constructor({ baseUrl = ENEM_API.baseUrl, fetchFn, timeoutMs } = {}) {
    this.base = baseUrl.replace(/\/$/, '');
    this.opts = { fetchFn, timeoutMs };
    this.exams = null;
    this.totals = new Map(); // `${year}:${lang}` → total
  }

  async listExams() {
    if (this.exams) return this.exams;
    const data = await getJson(`${this.base}/exams`, this.opts);
    const list = (Array.isArray(data) ? data : data?.exams || []).map((e) => ({ year: Number(e.year), languages: (e.languages || []).map((l) => l.value || l) })).filter((e) => e.year);
    if (!list.length) throw new Error('A API não devolveu provas.');
    // A lista da API pode demorar a mostrar a prova mais nova: testa os anos seguintes ao último listado (até o ano atual).
    const known = new Set(list.map((e) => e.year));
    const thisYear = new Date().getFullYear();
    const probes = [];
    for (let y = Math.max(2024, Math.max(...known) + 1); y <= thisYear; y++) if (!known.has(y)) probes.push(y);
    const found = await Promise.allSettled(probes.map(async (y) => {
      const { total, questions } = await this.page(y, { limit: 1, offset: 0 });
      return total > 0 || questions.length > 0 ? { year: y, languages: [] } : null;
    }));
    for (const r of found) if (r.status === 'fulfilled' && r.value) list.push(r.value);
    this.exams = list.sort((a, b) => b.year - a.year);
    return this.exams;
  }

  async page(year, { offset = 0, limit = ENEM_API.pageSize, language } = {}) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (language) qs.set('language', language);
    const data = await getJson(`${this.base}/exams/${year}/questions?${qs}`, this.opts);
    const total = Number(data?.metadata?.total);
    if (total) this.totals.set(`${year}:${language || ''}`, total);
    return { total: total || 0, questions: Array.isArray(data?.questions) ? data.questions : [] };
  }

  /**
   * Busca questões oficiais ALEATÓRIAS: sorteia prova (ano) e uma janela de páginas, normaliza e filtra por área.
   * Devolve um array de questões no formato do jogo (com gabarito — quem entrega à UI deve remover).
   */
  async randomQuestions({ count = 10, area, ano, rng = Math.random, maxRequests = 4 } = {}) {
    const exams = (await this.listExams()).filter((e) => !ano || e.year === Number(ano));
    if (!exams.length) return [];
    const out = new Map();
    const want = Math.max(count, 5);
    for (let i = 0; i < maxRequests && out.size < want; i++) {
      const exam = exams[Math.floor(rng() * exams.length)];
      const lang = exam.languages.length ? exam.languages[Math.floor(rng() * exam.languages.length)] : undefined;
      let total = this.totals.get(`${exam.year}:${lang || ''}`);
      if (!total) total = (await this.page(exam.year, { limit: 1, language: lang })).total || 180;
      const [lo, hi] = area ? AREA_SPAN[area] : [0, total];
      const size = ENEM_API.pageSize;
      const start = Math.max(0, Math.min(total - size, lo + Math.floor(rng() * Math.max(1, hi - lo - size + 1))));
      const { questions } = await this.page(exam.year, { offset: start, limit: size, language: lang });
      for (const raw of shuffle(questions, rng)) {
        const q = normalizeQuestion(raw, exam);
        if (q && (!area || q.area === area)) out.set(q.id, q);
      }
    }
    return [...out.values()];
  }
}
