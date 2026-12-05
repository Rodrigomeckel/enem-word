// Backend local (localStorage). Serve para desenvolvimento/demonstração sem Supabase.
// Implementa o MESMO contrato do SupabaseBackend (ver docs no README).
// Aviso: contas locais NÃO são seguras (tudo fica no navegador). Produção = Supabase.

import { STORAGE_KEYS, REWARDS, ENEM_API, ESSAY } from '../config.js';
import { publicQuestion } from '../data/questions.js';
import { bank } from '../data/question-store.js';
import { EnemApi } from './enem-api.js';
import { DEFAULT_AVATAR, sanitizeAvatar, isPremiumAccessory } from '../data/avatar-parts.js';
import { SHOP_ITEMS, shopItem, itemForAccessory } from '../data/shop-items.js';
import { LETTERS } from '../data/areas.js';
import { dayKey, weekStart, monthStart, pct } from '../utils/format.js';
import { nextStreak, rewardFor, effectiveStreak, SIMULADO_MIN_FRESH } from '../utils/progression.js';
import { levelInfo } from '../data/levels.js';
import { filterQuestions, selectQuestions } from '../utils/question-filter.js';
import { randomAvatar } from '../data/avatar-parts.js';
import { mulberry32 } from '../utils/rng.js';

const byId = { get: (id) => bank.get(id) };

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function browserStorage() {
  try {
    const s = globalThis.localStorage;
    s.setItem('__t', '1');
    s.removeItem('__t');
    return s;
  } catch {
    return memoryStorage();
  }
}

const DEMO_PLAYERS = [
  ['Luna_demo', 4200, 310, 262, 9, 12],
  ['Theo_demo', 2600, 220, 170, 5, 6],
  ['Iris_demo', 1650, 150, 118, 3, 4],
  ['Caue_demo', 820, 90, 55, 1, 2],
  ['Maya_demo', 340, 40, 31, 0, 1],
];

const fail = (msg) => { throw new Error(msg); };
const uuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `u${Date.now()}${Math.random().toString(16).slice(2)}`);

async function sha256(text) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class LocalBackend {
  constructor({ storage, now = () => new Date(), enem } = {}) {
    this.kind = 'local';
    this.storage = storage || browserStorage();
    this.now = now;
    // Só consulta a API no navegador (testes/Node ficam offline, a menos que se injete `enem`).
    this.enem = enem !== undefined ? enem : (ENEM_API.enabled && typeof window !== 'undefined' ? new EnemApi() : null);
    this.db = null;
    this.listeners = new Set();
  }

  // ───── infraestrutura ─────
  async init() {
    bank.attachStorage(this.storage);
    try {
      const raw = this.storage.getItem(STORAGE_KEYS.db);
      this.db = raw ? JSON.parse(raw) : null;
    } catch {
      this.db = null;
    }
    if (!this.db || this.db.v !== 1) this.db = { v: 1, users: {}, session: null };
    this._seedDemo();
    this._save();
    return this;
  }
  _save() {
    try { this.storage.setItem(STORAGE_KEYS.db, JSON.stringify(this.db)); } catch { /* cota cheia: ignora */ }
  }
  _today() { return dayKey(this.now()); }
  _emit(event) { this.listeners.forEach((fn) => fn(event)); }

  _seedDemo() {
    if (Object.values(this.db.users).some((u) => u.demo)) return;
    const today = this._today();
    DEMO_PLAYERS.forEach(([username, xp, answered, correct, streak, simulados], i) => {
      const id = `demo-${i}`;
      this.db.users[id] = {
        id, demo: true, email: `${id}@demo.local`, username,
        avatar: randomAvatar(mulberry32(100 + i)), settings: {},
        xp, coins: Math.round(xp / 6), answered, correct, simulados, streak, bestStreak: streak,
        lastStudy: today,
        xpByDay: { [today]: Math.round(xp * 0.2), [monthStart(today)]: Math.round(xp * 0.3) },
        stats: {}, answers: {}, achievements: {}, createdAt: this.now().toISOString(),
      };
    });
  }

  _me() {
    const id = this.db.session?.userId;
    return (id && this.db.users[id]) || null;
  }
  _need() { return this._me() || fail('Você precisa entrar para continuar.'); }

  _profile(u) {
    const today = this._today();
    return {
      id: u.id,
      username: u.username,
      email: u.email,
      avatar: sanitizeAvatar(u.avatar),
      xp: u.xp,
      coins: u.coins,
      answered: u.answered,
      correct: u.correct,
      simulados: u.simulados,
      essays: (u.essays || []).filter((e) => e.words >= ESSAY.minWords).length, // só contam redações completas
      streak: effectiveStreak(u.streak, u.lastStudy, today),
      bestStreak: u.bestStreak,
      lastStudy: u.lastStudy,
      role: 'player',
      stats: JSON.parse(JSON.stringify(u.stats)),
      achievements: Object.keys(u.achievements),
      inventory: Object.keys(u.inventory || {}),
      createdAt: u.createdAt,
      demo: !!u.demo,
    };
  }

  // ───── autenticação ─────
  async getUser() {
    const u = this._me();
    return u ? { id: u.id, email: u.email } : null;
  }

  async signUp({ email, password, username }) {
    email = String(email || '').trim().toLowerCase();
    username = String(username || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Informe um e-mail válido.');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) fail('Apelido: 3 a 20 caracteres (letras, números e _).');
    if (String(password || '').length < 6) fail('A senha precisa ter pelo menos 6 caracteres.');
    const users = Object.values(this.db.users);
    if (users.some((u) => u.email === email)) fail('Este e-mail já está cadastrado.');
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) fail('Este apelido já está em uso.');
    const salt = uuid();
    const u = {
      id: uuid(), email, username, salt, passHash: await sha256(salt + password),
      avatar: { ...DEFAULT_AVATAR }, settings: {},
      xp: 0, coins: 0, answered: 0, correct: 0, simulados: 0, streak: 0, bestStreak: 0, lastStudy: null,
      xpByDay: {}, stats: {}, answers: {}, achievements: {}, createdAt: this.now().toISOString(),
    };
    this.db.users[u.id] = u;
    this.db.session = { userId: u.id };
    this._save();
    this._emit('SIGNED_IN');
    return { profile: this._profile(u), needsConfirmation: false };
  }

  async signIn({ email, password }) {
    email = String(email || '').trim().toLowerCase();
    const u = Object.values(this.db.users).find((x) => x.email === email && !x.demo);
    if (!u || u.passHash !== (await sha256(u.salt + String(password || '')))) fail('E-mail ou senha incorretos.');
    this.db.session = { userId: u.id };
    this._save();
    this._emit('SIGNED_IN');
    return this._profile(u);
  }

  async signOut() {
    this.db.session = null;
    this._save();
    this._emit('SIGNED_OUT');
  }

  /** Local: não há e-mail; redefine direto (apenas demo). */
  async resetPassword(email, { newPassword } = {}) {
    email = String(email || '').trim().toLowerCase();
    const u = Object.values(this.db.users).find((x) => x.email === email && !x.demo);
    if (!u) fail('Não encontramos uma conta com esse e-mail.');
    if (String(newPassword || '').length < 6) fail('A nova senha precisa ter pelo menos 6 caracteres.');
    u.salt = uuid();
    u.passHash = await sha256(u.salt + newPassword);
    this._save();
    return { local: true };
  }

  async updatePassword(newPassword) {
    const u = this._need();
    if (String(newPassword || '').length < 6) fail('A nova senha precisa ter pelo menos 6 caracteres.');
    u.salt = uuid();
    u.passHash = await sha256(u.salt + newPassword);
    this._save();
  }

  onAuthChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  // ───── perfil ─────
  async loadProfile() { return this._profile(this._need()); }

  async saveAvatar(avatar) {
    const u = this._need();
    const next = sanitizeAvatar(avatar);
    // itens da lojinha só podem ser usados por quem comprou (o modo Supabase confere no servidor)
    const locked = next.accessories.filter((acc) => isPremiumAccessory(acc) && !(u.inventory || {})[itemForAccessory(acc)?.id]);
    if (locked.length) fail('Você ainda não comprou este item na lojinha.');
    u.avatar = next;
    this._save();
    return this._profile(u);
  }

  // ───── lojinha ─────
  async listShop() {
    return SHOP_ITEMS.map(({ id, categoria, nome, preco, acc, icon, desc }) => ({ id, categoria, nome, preco, acc, icon, desc }));
  }

  async buyItem(itemId) {
    const u = this._need();
    const it = shopItem(itemId);
    if (!it) fail('Item não encontrado.');
    u.inventory ||= {};
    if (u.inventory[it.id]) fail('Você já tem este item.');
    if (u.coins < it.preco) fail(`Moedas insuficientes: faltam ${it.preco - u.coins}.`);
    u.coins -= it.preco;
    u.inventory[it.id] = 1;
    this._save();
    return { itemId: it.id, preco: it.preco, profile: this._profile(u) };
  }

  async getSettings() { return { ...(this._me()?.settings || {}) }; }
  async saveSettings(settings) {
    const u = this._me();
    if (!u) return;
    u.settings = { ...settings };
    this._save();
  }

  // ───── questões ─────
  async queryQuestions(filters = {}, { limit = 20, offset = 0 } = {}) {
    const answered = await this.getAnswered();
    const all = filterQuestions(bank.all(), filters, answered);
    return { rows: all.slice(offset, offset + limit).map(publicQuestion), total: all.length };
  }

  async pickQuestions(filters = {}, count = 10, { balanced = false, rng } = {}) {
    const answered = await this.getAnswered();
    // Padrão: questões oficiais do ENEM (API). Pede mais ao serviço e só cai para treino se nada vier.
    let wantOfficial = filters.tipo !== 'treino' && this.enem;
    if (wantOfficial) {
      try {
        const areas = filters.area ? [filters.area] : balanced ? ['Linguagens', 'Humanas', 'Natureza', 'Matemática'] : [undefined];
        const per = Math.ceil(count / areas.length);
        const got = await Promise.all(areas.map((area) => this.enem.randomQuestions({ count: per, area, ano: filters.ano, rng })));
        bank.addOfficial(got.flat());
      } catch (err) {
        this.lastEnemError = err;
      }
    }
    this.lastRelaxed = false;
    let pool = filterQuestions(bank.all(), { ...filters, tipo: filters.tipo || 'oficial' }, answered);
    // A API do ENEM só classifica por área (e idioma): matéria específica e dificuldade não existem nela.
    // Em vez de cair nas questões de treino, relaxa esses dois filtros e segue com questões OFICIAIS da área.
    if (!pool.length && !filters.tipo && (filters.materia || filters.dificuldade) && bank.official().length) {
      const { materia, dificuldade, ...rest } = filters;
      pool = filterQuestions(bank.all(), { ...rest, tipo: 'oficial' }, answered);
      this.lastRelaxed = pool.length > 0;
    }
    if (!pool.length && !filters.tipo) pool = filterQuestions(bank.all(), filters, answered); // API fora do ar: treino
    return selectQuestions(pool, count, { balanced, rng }).map(publicQuestion);
  }

  async facets() {
    const all = bank.all();
    const anos = new Set(all.map((q) => q.ano).filter(Boolean));
    try { (await this.enem?.listExams())?.forEach((e) => anos.add(e.year)); } catch { /* sem rede */ }
    return { anos: [...anos].sort((a, b) => b - a), total: all.length };
  }

  async getAnswered() {
    const u = this._me();
    if (!u) return {};
    const map = {};
    for (const [id, a] of Object.entries(u.answers)) map[id] = a.correct;
    return map;
  }

  // ───── respostas ─────
  _alreadyRewardedToday(u, qid) {
    const a = u.answers[qid];
    return !!a && a.day === this._today();
  }

  _apply(u, q, choice) {
    const correct = choice === q.resposta;
    const rewarded = !this._alreadyRewardedToday(u, q.id);
    const r = rewarded ? rewardFor(correct) : { xp: 0, coins: 0 };
    const today = this._today();
    u.answered += 1;
    if (correct) u.correct += 1;
    const s = (u.stats[q.materia] ||= { area: q.area, answered: 0, correct: 0 });
    s.answered += 1;
    if (correct) s.correct += 1;
    u.answers[q.id] = { choice, correct, day: today, at: this.now().toISOString() };
    u.xp += r.xp;
    u.coins += r.coins;
    if (r.xp) u.xpByDay[today] = (u.xpByDay[today] || 0) + r.xp;
    u.streak = nextStreak(u.lastStudy, today, u.streak);
    u.lastStudy = today;
    u.bestStreak = Math.max(u.bestStreak, u.streak);
    return { correct, rewarded, xp: r.xp, coins: r.coins };
  }

  async answer({ question, choice }) {
    const u = this._need();
    const q = byId.get(question?.id) || fail('Questão não encontrada.');
    if (!LETTERS.includes(choice)) fail('Alternativa inválida.');
    const res = this._apply(u, q, choice);
    this._save();
    return { ...res, resposta: q.resposta, explicacao: q.explicacao, profile: this._profile(u) };
  }

  /** answers: [{ question, choice|null }] na ordem do simulado. */
  async finishSimulado({ answers }) {
    const u = this._need();
    const results = [];
    let xp = 0;
    let coins = 0;
    let fresh = 0;
    let correctCount = 0;
    for (const a of answers) {
      const q = byId.get(a.question.id) || fail('Questão não encontrada.');
      if (!a.choice) {
        results.push({ questionId: q.id, choice: null, correct: false, resposta: q.resposta, explicacao: q.explicacao, xp: 0, coins: 0 });
        continue;
      }
      if (!LETTERS.includes(a.choice)) fail('Alternativa inválida.');
      const r = this._apply(u, q, a.choice);
      xp += r.xp;
      coins += r.coins;
      if (r.rewarded) fresh += 1;
      if (r.correct) correctCount += 1;
      results.push({ questionId: q.id, choice: a.choice, correct: r.correct, resposta: q.resposta, explicacao: q.explicacao, xp: r.xp, coins: r.coins });
    }
    const bonus = fresh >= SIMULADO_MIN_FRESH;
    if (bonus) {
      const today = this._today();
      xp += REWARDS.simuladoDone.xp;
      coins += REWARDS.simuladoDone.coins;
      u.xp += REWARDS.simuladoDone.xp;
      u.coins += REWARDS.simuladoDone.coins;
      u.xpByDay[today] = (u.xpByDay[today] || 0) + REWARDS.simuladoDone.xp;
      u.simulados += 1;
    }
    this._save();
    return { results, totals: { total: answers.length, correct: correctCount, xp, coins, bonus }, profile: this._profile(u) };
  }

  // ───── redação ─────
  /** Salva a redação corrigida. XP só uma vez por dia e só se atingir o mínimo de palavras. */
  async saveEssay({ tema, texto, words, errors = 0, c1 = 0 }) {
    const u = this._need();
    u.essays ||= [];
    const today = this._today();
    const valid = words >= ESSAY.minWords;
    const rewarded = valid && !u.essays.some((e) => e.day === today && e.rewarded);
    const r = rewarded ? ESSAY.reward : { xp: 0, coins: 0 };
    u.essays.unshift({ id: `${Date.now()}`, day: today, at: this.now().toISOString(), tema: String(tema).slice(0, 200), texto: String(texto).slice(0, ESSAY.maxChars), words, errors, c1, rewarded });
    u.essays = u.essays.slice(0, 20);
    u.xp += r.xp; u.coins += r.coins;
    if (r.xp) u.xpByDay[today] = (u.xpByDay[today] || 0) + r.xp;
    u.streak = nextStreak(u.lastStudy, today, u.streak);
    u.lastStudy = today;
    u.bestStreak = Math.max(u.bestStreak, u.streak);
    this._save();
    return { rewarded, xp: r.xp, coins: r.coins, profile: this._profile(u) };
  }

  async listEssays() {
    const u = this._me();
    return (u?.essays || []).map(({ id, day, tema, words, errors, c1 }) => ({ id, day, tema, words, errors, c1 }));
  }

  async unlockAchievements(ids) {
    const u = this._need();
    const at = this.now().toISOString();
    ids.forEach((id) => { u.achievements[id] ||= at; });
    this._save();
  }

  // ───── ranking ─────
  async leaderboard({ period = 'all', sort = 'xp', limit = 50 } = {}) {
    const today = this._today();
    const from = period === 'week' ? weekStart(today) : period === 'month' ? monthStart(today) : null;
    const meId = this._me()?.id;
    let rows = Object.values(this.db.users).map((u) => {
      const periodXp = from ? Object.entries(u.xpByDay).reduce((s, [d, v]) => (d >= from ? s + v : s), 0) : u.xp;
      return {
        userId: u.id, username: u.username, avatar: sanitizeAvatar(u.avatar),
        xp: periodXp, totalXp: u.xp, level: levelInfo(u.xp).level,
        answered: u.answered, accuracy: pct(u.correct, u.answered), simulados: u.simulados,
        streak: effectiveStreak(u.streak, u.lastStudy, today), isMe: u.id === meId, demo: !!u.demo,
      };
    });
    if (from && sort === 'xp') rows = rows.filter((r) => r.xp > 0);
    const cmp = {
      xp: (a, b) => b.xp - a.xp,
      answered: (a, b) => b.answered - a.answered,
      accuracy: (a, b) => b.accuracy - a.accuracy || b.answered - a.answered,
      simulados: (a, b) => b.simulados - a.simulados,
      streak: (a, b) => b.streak - a.streak,
    }[sort] || ((a, b) => b.xp - a.xp);
    rows.sort((a, b) => cmp(a, b) || b.totalXp - a.totalXp);
    return rows.slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
  }
}
