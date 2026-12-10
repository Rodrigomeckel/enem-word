// Backend Supabase (Auth + Postgres). Mesmo contrato do LocalBackend.
//
// Segurança: o navegador NUNCA recebe gabarito e NUNCA escreve XP/moedas diretamente.
// A correção e as recompensas acontecem nas funções SQL `record_answer` e `record_simulado`
// (security definer) — veja supabase/schema.sql.

import { dayKey } from '../utils/format.js';
import { effectiveStreak } from '../utils/progression.js';
import { sanitizeAvatar } from '../data/avatar-parts.js';
import { selectQuestions } from '../utils/question-filter.js';
import { EnemApi, normalizeQuestion } from './enem-api.js';

const COLS = 'id,area,materia,assunto,ano,dificuldade,tipo,fonte,enunciado,imagem_url,alternativas';

const FRIENDLY = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/user already registered/i, 'Este e-mail já está cadastrado.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar.'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 6 caracteres.'],
  [/duplicate key.*username|profiles_username/i, 'Este apelido já está em uso.'],
  [/rate limit/i, 'Muitas tentativas. Aguarde um instante e tente de novo.'],
];
function friendly(err) {
  const msg = err?.message || String(err);
  const hit = FRIENDLY.find(([re]) => re.test(msg));
  return new Error(hit ? hit[1] : msg);
}
const ok = ({ data, error }) => {
  if (error) throw friendly(error);
  return data;
};
const toQuestion = (r) => ({
  id: r.id, area: r.area, materia: r.materia, assunto: r.assunto, ano: r.ano,
  dificuldade: r.dificuldade, tipo: r.tipo, fonte: r.fonte, enunciado: r.enunciado,
  imagem: r.imagem_url || null, alternativas: r.alternativas,
});

export class SupabaseBackend {
  constructor(cfg) {
    this.kind = 'supabase';
    this.cfg = cfg;
    this.sb = null;
    this.cache = null; // último perfil carregado
  }

  async init() {
    const { createClient } = await import(/* webpackIgnore: true */ this.cfg.sdkUrl);
    this.sb = createClient(this.cfg.url, this.cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    return this;
  }

  // ───── autenticação ─────
  async getUser() {
    const { data } = await this.sb.auth.getSession();
    const u = data?.session?.user;
    return u ? { id: u.id, email: u.email } : null;
  }

  async signUp({ email, password, username }) {
    const data = ok(await this.sb.auth.signUp({ email, password, options: { data: { username } } }));
    if (!data.session) return { profile: null, needsConfirmation: true };
    return { profile: await this.loadProfile(), needsConfirmation: false };
  }

  async signIn({ email, password }) {
    ok(await this.sb.auth.signInWithPassword({ email, password }));
    return this.loadProfile();
  }

  async signOut() {
    this.cache = null;
    await this.sb.auth.signOut();
  }

  async resetPassword(email) {
    const redirectTo = `${location.origin}${location.pathname}`;
    ok(await this.sb.auth.resetPasswordForEmail(email, { redirectTo }));
    return { local: false };
  }

  async updatePassword(newPassword) {
    ok(await this.sb.auth.updateUser({ password: newPassword }));
  }

  /** cb(event, user). Eventos úteis: SIGNED_IN, SIGNED_OUT, PASSWORD_RECOVERY. */
  onAuthChange(cb) {
    const { data } = this.sb.auth.onAuthStateChange((event, session) => cb(event, session?.user || null));
    return () => data.subscription.unsubscribe();
  }

  // ───── perfil ─────
  _normalize(p, statsRows = [], achRows = [], invRows = []) {
    const stats = {};
    for (const r of statsRows) stats[r.materia] = { area: r.area, answered: r.answered, correct: r.correct };
    return {
      id: p.id,
      username: p.username,
      avatar: sanitizeAvatar(p.avatar),
      // conta nova tem avatar '{}' no banco: o personagem ainda não foi criado
      hasCharacter: !!(p.avatar && typeof p.avatar === 'object' && Object.keys(p.avatar).length),
      xp: p.xp,
      coins: p.coins,
      answered: p.questions_answered,
      correct: p.questions_correct,
      simulados: p.simulados_completed,
      essays: p.essays_written ?? 0,
      streak: effectiveStreak(p.streak, p.last_study_date, dayKey()),
      bestStreak: p.best_streak,
      lastStudy: p.last_study_date,
      role: p.role,
      stats,
      achievements: achRows.map((r) => r.achievement_id),
      inventory: invRows.map((r) => r.item_id),
      createdAt: p.created_at,
    };
  }

  async loadProfile() {
    const user = await this.getUser();
    if (!user) throw new Error('Você precisa entrar para continuar.');
    const [p, stats, ach, inv] = await Promise.all([
      this.sb.from('profiles').select('*').eq('id', user.id).single().then(ok),
      this.sb.from('user_stats').select('area,materia,answered,correct').eq('user_id', user.id).then(ok),
      this.sb.from('user_achievements').select('achievement_id').eq('user_id', user.id).then(ok),
      // inventário da lojinha: se o SQL 04-loja.sql ainda não foi rodado, segue sem itens em vez de quebrar o jogo
      this.sb.from('inventory').select('item_id').eq('user_id', user.id).then(({ data, error }) => (error ? [] : data)),
    ]);
    this.cache = { ...this._normalize(p, stats, ach, inv), email: user.email };
    return JSON.parse(JSON.stringify(this.cache));
  }

  async saveAvatar(avatar) {
    const user = await this.getUser();
    ok(await this.sb.from('profiles').update({ avatar: sanitizeAvatar(avatar) }).eq('id', user.id));
    return this.loadProfile();
  }

  // ───── lojinha (o servidor decide: preço, saldo e posse — ver supabase/04-loja.sql) ─────
  async listShop() {
    const rows = ok(await this.sb.from('shop_items').select('id,categoria,nome,preco_moedas,dados').eq('ativo', true).order('preco_moedas'));
    return rows.map((r) => ({ id: r.id, categoria: r.categoria, nome: r.nome, preco: r.preco_moedas, acc: r.dados?.acc ?? null, icon: r.dados?.icon ?? '🛍️', desc: r.dados?.desc ?? '' }));
  }

  async buyItem(itemId) {
    const r = ok(await this.sb.rpc('buy_item', { p_item_id: itemId }));
    return { itemId: r.item_id, preco: r.preco, profile: await this.loadProfile() };
  }

  async getSettings() {
    const user = await this.getUser();
    if (!user) return {};
    const { data } = await this.sb.from('user_settings').select('data').eq('user_id', user.id).maybeSingle();
    return data?.data || {};
  }

  async saveSettings(settings) {
    const user = await this.getUser();
    if (!user) return;
    await this.sb.from('user_settings').upsert({ user_id: user.id, data: settings, updated_at: new Date().toISOString() });
  }

  // ───── questões ─────
  async getAnswered() {
    const user = await this.getUser();
    if (!user) return {};
    const rows = ok(await this.sb.from('user_last_answers').select('question_id,correct').eq('user_id', user.id));
    const map = {};
    rows.forEach((r) => { map[r.question_id] = r.correct; });
    return map;
  }

  // SÍNCRONA de propósito: o construtor de consultas do Supabase é "thenable"; devolvê-lo de uma função async
  // o executaria na hora e entregaria a resposta (sem .limit/.order) — era o erro "qb.limit is not a function".
  _applyFilters(qb, f, answered) {
    if (f.area) qb = qb.eq('area', f.area);
    if (f.materia) qb = qb.eq('materia', f.materia);
    if (f.ano) qb = qb.eq('ano', Number(f.ano));
    if (f.dificuldade) qb = qb.eq('dificuldade', f.dificuldade);
    if (f.tipo) qb = qb.eq('tipo', f.tipo);
    if (f.search) qb = qb.ilike('enunciado', `%${String(f.search).replace(/[%_\\]/g, '\\$&')}%`);
    if (f.status && f.status !== 'all') {
      const ids = Object.keys(answered).map(Number);
      const correct = ids.filter((id) => answered[id] === true);
      const wrong = ids.filter((id) => answered[id] === false);
      if (f.status === 'answered') qb = ids.length ? qb.in('id', ids) : qb.in('id', [-1]);
      else if (f.status === 'correct') qb = correct.length ? qb.in('id', correct) : qb.in('id', [-1]);
      else if (f.status === 'wrong') qb = wrong.length ? qb.in('id', wrong) : qb.in('id', [-1]);
      else if (f.status === 'unanswered' && ids.length) qb = qb.not('id', 'in', `(${ids.join(',')})`);
    }
    return qb;
  }

  async queryQuestions(filters = {}, { limit = 20, offset = 0 } = {}) {
    const answered = filters.status && filters.status !== 'all' ? await this.getAnswered() : {};
    let qb = this.sb.from('questions').select(COLS, { count: 'exact' }).eq('ativa', true);
    qb = this._applyFilters(qb, filters, answered);
    const { data, count, error } = await qb.order('id').range(offset, offset + limit - 1);
    if (error) throw friendly(error);
    return { rows: data.map(toQuestion), total: count ?? data.length };
  }

  async pickQuestions(filters = {}, count = 10, opts = {}) {
    this.lastRelaxed = false;
    // Padrão: questões oficiais importadas do ENEM; se ainda não há nenhuma, usa as de treino.
    if (!filters.tipo) {
      const official = await this._pick({ ...filters, tipo: 'oficial' }, count, opts);
      if (official.length) return official;
      // As oficiais só são classificadas por área (matéria genérica, sem dificuldade): em vez de cair no treino,
      // relaxa esses dois filtros e segue com questões OFICIAIS da área (igual ao modo local).
      if (filters.materia || filters.dificuldade) {
        const { materia, dificuldade, ...rest } = filters;
        const relaxed = await this._pick({ ...rest, tipo: 'oficial' }, count, opts);
        if (relaxed.length) { this.lastRelaxed = true; return relaxed; }
      }
    }
    return this._pick(filters, count, opts);
  }

  // ───────── importação de questões oficiais (só administradores) ─────────
  /** Quantas questões oficiais já estão no banco. */
  async officialCount() { return Number(ok(await this.sb.rpc('official_question_count'))) || 0; }

  /** Mapa ano → quantas questões oficiais já estão no banco (vazio se a função SQL ainda não foi instalada). */
  async officialByYear() {
    try {
      const rows = ok(await this.sb.rpc('official_questions_by_year')) || [];
      return new Map(rows.map((r) => [Number(r.ano), Number(r.total)]));
    } catch { return new Map(); }
  }

  /**
   * Busca as provas na API do ENEM (no navegador) e grava no banco em lotes de 50 (função admin_import_questions).
   * @param {{years:number[], onProgress?:(p:{phase:string,year?:number,found:number,saved:number})=>void, api?:EnemApi}} o
   * @returns {{found:number, saved:number}}
   */
  async importOfficial({ years, onProgress = () => {}, api = new EnemApi({ timeoutMs: 20000 }) } = {}) {
    const exams = await api.listExams();
    let found = 0; let saved = 0;
    const rejected = {};   // motivo → quantas questões foram descartadas (ex.: sem_gabarito, alternativa_vazia)
    const failed = [];     // anos que deram erro (o importador segue para os outros em vez de parar tudo)
    const flush = async (batch) => {
      if (!batch.length) return;
      const items = batch.map((q) => ({
        external_id: q.id, area: q.area, materia: q.materia, assunto: q.assunto, ano: q.ano, fonte: q.fonte,
        enunciado: q.enunciado, imagem_url: q.imagem, alternativas: q.alternativas, resposta: q.resposta,
      }));
      saved += Number(ok(await this.sb.rpc('admin_import_questions', { p_items: items }))) || 0;
    };
    for (const year of years) {
      const exam = exams.find((e) => e.year === year);
      if (!exam) continue;
      let apiError = null;   // só falha da API do ENEM pula o ano; erro do banco (ex.: sem permissão) continua parando tudo
      for (const language of exam.languages.length ? exam.languages : [undefined]) {
        const seen = new Set();
        for (let offset = 0; ; offset += 50) {
          onProgress({ phase: 'buscando', year, found, saved });
          let page;
          try { page = await api.page(year, { offset, limit: 50, language }); } catch (err) { apiError = err; break; }
          const { total, questions } = page;
          const batch = [];
          for (const raw of questions) {
            const q = normalizeQuestion(raw, exam, rejected);
            if (q && !seen.has(q.id)) { seen.add(q.id); batch.push(q); }
          }
          found += batch.length;
          onProgress({ phase: 'salvando', year, found, saved });
          await flush(batch);
          onProgress({ phase: 'salvando', year, found, saved });
          if (!questions.length || offset + 50 >= total) break;
        }
        if (apiError) break;
      }
      if (apiError) failed.push({ year, message: apiError.message });
    }
    onProgress({ phase: 'pronto', found, saved });
    return { found, saved, rejected, failed };
  }

  async _pick(filters, count, { balanced = false, rng } = {}) {
    const answered = filters.status && filters.status !== 'all' ? await this.getAnswered() : {};
    let qb = this.sb.from('questions').select('id,area').eq('ativa', true);
    qb = this._applyFilters(qb, filters, answered);
    const pool = ok(await qb.limit(5000));
    const chosen = selectQuestions(pool, count, { balanced, rng });
    if (!chosen.length) return [];
    const rows = ok(await this.sb.from('questions').select(COLS).in('id', chosen.map((c) => c.id)));
    const byId = new Map(rows.map((r) => [r.id, toQuestion(r)]));
    return chosen.map((c) => byId.get(c.id)).filter(Boolean);
  }

  async facets() {
    const rows = ok(await this.sb.from('questions').select('ano').eq('ativa', true).not('ano', 'is', null).limit(5000));
    return { anos: [...new Set(rows.map((r) => r.ano))].sort((a, b) => b - a) };
  }

  // ───── respostas (correção no servidor) ─────
  async answer({ question, choice, mode = 'treino' }) {
    const r = ok(await this.sb.rpc('record_answer', { p_question_id: question.id, p_choice: choice, p_mode: mode }));
    // Mescla contadores devolvidos pelo servidor no cache local (evita um round-trip extra).
    const base = this.cache || (await this.loadProfile());
    const s = (base.stats[question.materia] ||= { area: question.area, answered: 0, correct: 0 });
    s.answered += 1;
    if (r.correct) s.correct += 1;
    const p = r.profile;
    Object.assign(base, {
      xp: p.xp, coins: p.coins, answered: p.questions_answered, correct: p.questions_correct,
      simulados: p.simulados_completed, streak: p.streak, bestStreak: p.best_streak, lastStudy: p.last_study_date,
    });
    this.cache = base;
    return {
      correct: r.correct, rewarded: r.rewarded, xp: r.xp, coins: r.coins,
      resposta: r.resposta, explicacao: r.explicacao, profile: JSON.parse(JSON.stringify(base)),
    };
  }

  async finishSimulado({ answers, seconds = 0, titulo = 'Simulado' }) {
    const payload = answers.filter((a) => a.choice).map((a) => ({ question_id: a.question.id, choice: a.choice }));
    const r = ok(await this.sb.rpc('record_simulado', { p_answers: payload, p_seconds: Math.round(seconds), p_titulo: titulo }));
    const byQ = new Map(r.results.map((x) => [x.question_id, x]));
    const results = answers.map((a) => {
      const hit = byQ.get(a.question.id);
      if (hit) return { questionId: a.question.id, choice: a.choice, correct: hit.correct, resposta: hit.resposta, explicacao: hit.explicacao, xp: hit.xp, coins: hit.coins };
      // questões em branco: pede o gabarito só para revisão
      return { questionId: a.question.id, choice: null, correct: false, resposta: null, explicacao: null, xp: 0, coins: 0 };
    });
    const missing = results.filter((x) => x.resposta === null).map((x) => x.questionId);
    if (missing.length) {
      const keys = await this.sb.rpc('reveal_answers', { p_question_ids: missing });
      if (!keys.error) {
        const km = new Map(keys.data.map((k) => [k.question_id, k]));
        results.forEach((x) => {
          const k = km.get(x.questionId);
          if (k) { x.resposta = k.resposta; x.explicacao = k.explicacao; }
        });
      }
    }
    const profile = await this.loadProfile();
    return { results, totals: { total: answers.length, correct: r.correct, xp: r.xp, coins: r.coins, bonus: r.bonus }, profile };
  }

  // ───── redação ─────
  async saveEssay({ tema, texto, words, errors = 0, c1 = 0 }) {
    const r = ok(await this.sb.rpc('record_essay', { p_tema: tema, p_texto: texto, p_words: words, p_errors: errors, p_c1: c1 }));
    const base = this.cache || (await this.loadProfile());
    const p = r.profile;
    Object.assign(base, {
      xp: p.xp, coins: p.coins, streak: p.streak, bestStreak: p.best_streak, lastStudy: p.last_study_date, essays: p.essays_written ?? base.essays,
    });
    this.cache = base;
    return { rewarded: r.rewarded, xp: r.xp, coins: r.coins, profile: JSON.parse(JSON.stringify(base)) };
  }

  async listEssays() {
    const user = await this.getUser();
    if (!user) return [];
    const rows = ok(await this.sb.from('essays').select('id,tema,words,errors,c1,day').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20));
    return rows;
  }

  async unlockAchievements(ids) {
    const user = await this.getUser();
    if (!user || !ids.length) return;
    await this.sb.from('user_achievements').upsert(
      ids.map((achievement_id) => ({ user_id: user.id, achievement_id })),
      { onConflict: 'user_id,achievement_id', ignoreDuplicates: true },
    );
  }

  // ───── ranking ─────
  async leaderboard({ period = 'all', sort = 'xp', limit = 50 } = {}) {
    const rows = ok(await this.sb.rpc('get_leaderboard', { p_period: period, p_sort: sort, p_limit: limit }));
    const me = (await this.getUser())?.id;
    return rows.map((r) => ({
      rank: Number(r.rank), userId: r.user_id, username: r.username, avatar: sanitizeAvatar(r.avatar),
      xp: Number(r.period_xp), totalXp: Number(r.total_xp), level: 0,
      answered: r.questions_answered, accuracy: Number(r.accuracy), simulados: r.simulados_completed,
      streak: effectiveStreak(r.streak, r.last_study_date, dayKey()), isMe: r.user_id === me, demo: false,
    }));
  }
}
