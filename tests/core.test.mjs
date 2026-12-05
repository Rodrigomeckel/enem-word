import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalBackend } from '../src/services/local-backend.js';
import { QuizSession } from '../src/services/quiz-session.js';
import { levelInfo } from '../src/data/levels.js';
import { evaluateAchievements } from '../src/data/achievements.js';
import { QUESTIONS } from '../src/data/questions.js';
import { buildWorld, WORLD_W, WORLD_H } from '../src/data/world-map.js';
import { sanitizeAvatar } from '../src/data/avatar-parts.js';
import { nextStreak, effectiveStreak } from '../src/utils/progression.js';
import { recommendation } from '../src/utils/stats.js';
import { weekStart, fmtClock, fmtDuration } from '../src/utils/format.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
async function fresh(now) {
  const b = await new LocalBackend({ storage: mem(), now }).init();
  await b.signUp({ email: 'a@b.com', password: '123456', username: 'tester' });
  return b;
}

test('banco de questões é consistente', () => {
  const ids = new Set();
  for (const q of QUESTIONS) {
    assert.ok(!ids.has(q.id)); ids.add(q.id);
    assert.equal(q.alternativas.length, 5, `q${q.id}`);
    assert.ok('ABCDE'.includes(q.resposta));
    assert.ok(q.explicacao.length > 10);
    assert.equal(q.tipo, 'treino');
    assert.equal(new Set(q.alternativas).size, 5, `alternativas repetidas q${q.id}`);
  }
  for (const a of ['Linguagens', 'Humanas', 'Matemática', 'Natureza']) assert.ok(QUESTIONS.filter((q) => q.area === a).length >= 5);
});

test('níveis', () => {
  assert.equal(levelInfo(0).title, 'Calouro');
  assert.equal(levelInfo(100).level, 2);
  assert.equal(levelInfo(99).level, 1);
  assert.equal(levelInfo(10000).max, true);
});

test('questões públicas não vazam gabarito', async () => {
  const b = await fresh();
  const { rows } = await b.queryQuestions({}, { limit: 100 });
  assert.ok(rows.length > 20);
  rows.forEach((r) => { assert.equal(r.resposta, undefined); assert.equal(r.explicacao, undefined); });
});

test('responder: XP, moedas, streak, uma recompensa por questão/dia', async () => {
  const b = await fresh();
  const [q] = await b.pickQuestions({}, 1);
  const correct = QUESTIONS.find((x) => x.id === q.id).resposta;
  const r1 = await b.answer({ question: q, choice: correct });
  assert.equal(r1.correct, true);
  assert.equal(r1.xp, 25); assert.equal(r1.coins, 5);
  assert.equal(r1.profile.xp, 25); assert.equal(r1.profile.coins, 5);
  assert.equal(r1.profile.streak, 1);
  const r2 = await b.answer({ question: q, choice: correct });
  assert.equal(r2.xp, 0); assert.equal(r2.rewarded, false);
  assert.equal(r2.profile.xp, 25);
});

test('errar dá só 2 de XP e 1 moeda', async () => {
  const b = await fresh();
  const [q] = await b.pickQuestions({}, 1);
  const wrong = 'ABCDE'.split('').find((l) => l !== QUESTIONS.find((x) => x.id === q.id).resposta);
  const r = await b.answer({ question: q, choice: wrong });
  assert.equal(r.correct, false); assert.equal(r.xp, 2); assert.equal(r.coins, 1);
  assert.equal(r.profile.xp, 2); assert.equal(r.profile.coins, 1);
  const again = await b.answer({ question: q, choice: wrong }); // mesma questão no mesmo dia: nada de novo
  assert.equal(again.xp, 0); assert.equal(again.coins, 0);
});

test('simulado: correção no fim, bônus, resumo por área', async () => {
  const b = await fresh();
  const qs = await b.pickQuestions({}, 8, { balanced: true });
  const s = new QuizSession({ backend: b, questions: qs, mode: 'simulado', title: 'T', seconds: 600 });
  qs.forEach((q, i) => { s.go(i); if (i < 6) s.choose(QUESTIONS.find((x) => x.id === q.id).resposta); });
  s.go(7); s.choose('A'); s.choose('A'); // desmarca
  assert.equal(s.current.choice, null);
  const sum = await s.finish();
  assert.equal(sum.correct, 6); assert.equal(sum.blank, 2); assert.equal(sum.bonus, true);
  assert.equal(b._me().simulados, 1);
  assert.equal(sum.xp, 6 * 25 + 50);
  assert.ok(sum.best && sum.worst);
  s.items.forEach((it) => assert.ok(it.result.resposta));
});

test('treino: check() corrige e bloqueia nova escolha', async () => {
  const b = await fresh();
  const qs = await b.pickQuestions({ area: 'Matemática' }, 3);
  const s = new QuizSession({ backend: b, questions: qs, mode: 'treino' });
  assert.equal(await s.check(), null);
  s.choose('A');
  const res = await s.check();
  assert.ok(res.explicacao);
  assert.equal(s.choose('B'), false);
});

test('ranking semanal/mensal/geral e filtro por status', async () => {
  const b = await fresh();
  const all = await b.leaderboard({ period: 'all' });
  assert.equal(all[0].username, 'Luna_demo'); assert.equal(all[0].rank, 1);
  const week = await b.leaderboard({ period: 'week' });
  assert.ok(week.length >= 1);
  const [q] = await b.pickQuestions({}, 1);
  await b.answer({ question: q, choice: 'A' });
  const un = await b.queryQuestions({ status: 'unanswered' }, { limit: 100 });
  assert.equal(un.total, QUESTIONS.length - 1);
});

test('auth: duplicados, senha errada, persistência', async () => {
  const st = mem();
  const b = await new LocalBackend({ storage: st }).init();
  await b.signUp({ email: 'x@y.com', password: 'abcdef', username: 'xuser' });
  await assert.rejects(() => b.signUp({ email: 'x@y.com', password: 'abcdef', username: 'outro' }), /e-mail/i);
  await assert.rejects(() => b.signUp({ email: 'z@y.com', password: 'abcdef', username: 'XUSER' }), /apelido/i);
  await b.signOut();
  await assert.rejects(() => b.signIn({ email: 'x@y.com', password: 'errada1' }), /incorretos/);
  const b2 = await new LocalBackend({ storage: st }).init();
  await b2.signIn({ email: 'x@y.com', password: 'abcdef' });
  assert.equal((await b2.loadProfile()).username, 'xuser');
});

test('streak', () => {
  assert.equal(nextStreak(null, '2026-12-01'), 1);
  assert.equal(nextStreak('2026-11-30', '2026-12-01', 3), 4);
  assert.equal(nextStreak('2026-12-01', '2026-12-01', 3), 3);
  assert.equal(nextStreak('2026-11-20', '2026-12-01', 3), 1);
  assert.equal(effectiveStreak(5, '2026-11-20', '2026-12-01'), 0);
});

test('conquistas e recomendação', () => {
  assert.deepEqual(evaluateAchievements({ answered: 1, correct: 1, xp: 25, stats: {} }).sort(), ['primeira-questao', 'primeiro-acerto']);
  const rec = recommendation({ Funções: { area: 'Matemática', answered: 4, correct: 1 }, Biologia: { area: 'Natureza', answered: 4, correct: 4 } });
  assert.equal(rec.materia, 'Funções');
  assert.equal(recommendation({}), null);
});

test('avatar sanitize e formatação', () => {
  const a = sanitizeAvatar({ body: 'x', skin: 99, accessories: ['oculos', 'bomba', 'oculos'] });
  assert.equal(a.body, 'masc'); assert.equal(a.skin, 2); assert.deepEqual(a.accessories, ['oculos']);
  assert.equal(weekStart('2026-12-01'), '2026-11-30'); // terça → segunda
  assert.equal(fmtClock(5025), '01:23:45');
  assert.equal(fmtDuration(3 * 3600 + 12 * 60), '3h12');
});

test('mapa: salas conectadas ao spawn (BFS)', () => {
  const w = buildWorld();
  const block = Array.from({ length: WORLD_H }, () => Array(WORLD_W).fill(false));
  w.tiles.forEach((row, y) => row.forEach((t, x) => { if (t.k === 'void' || t.k === 'wall') block[y][x] = true; }));
  w.objects.filter((o) => o.blocks).forEach((o) => { for (let yy = o.y; yy < o.y + o.h; yy++) for (let xx = o.x; xx < o.x + o.w; xx++) block[yy][xx] = true; });
  const seen = new Set([`${w.spawn.x},${w.spawn.y}`]); const q = [[w.spawn.x, w.spawn.y]];
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x+dx, ny = y+dy; if (nx<0||ny<0||nx>=WORLD_W||ny>=WORLD_H||block[ny][nx]||seen.has(`${nx},${ny}`)) continue; seen.add(`${nx},${ny}`); q.push([nx, ny]); } }
  assert.ok(!block[w.spawn.y][w.spawn.x]);
  // todo objeto interativo precisa de um tile livre e alcançável adjacente
  for (const o of w.objects.filter((o) => o.action)) {
    let reach = false;
    for (let yy = o.y - 1; yy <= o.y + o.h; yy++) for (let xx = o.x - 1; xx <= o.x + o.w; xx++) if (seen.has(`${xx},${yy}`)) reach = true;
    assert.ok(reach, `objeto inalcançável: ${o.id} (${o.x},${o.y})`);
  }
  for (const n of w.npcs) assert.ok(seen.has(`${n.x},${n.y}`), `npc fora do mapa: ${n.id}`);
});

// ───────── questões oficiais (API do ENEM) ─────────
import { bank } from '../src/data/question-store.js';
import { normalizeQuestion, EnemApi } from '../src/services/enem-api.js';

const rawQ = (over = {}) => ({
  index: 7, discipline: 'matematica', language: null, year: 2022, title: 'Questão 07 - ENEM 2022',
  context: 'Um texto base.\n\n![](https://exemplo.com/fig.png)', alternativesIntroduction: 'Qual é o valor?',
  files: [], correctAlternative: 'C',
  alternatives: ['A', 'B', 'C', 'D', 'E'].map((l) => ({ letter: l, text: `alt ${l}`, file: null, isCorrect: l === 'C' })),
  ...over,
});

test('API ENEM: normaliza questão oficial e rotula como oficial', () => {
  const q = normalizeQuestion(rawQ());
  assert.equal(q.tipo, 'oficial');
  assert.equal(q.ano, 2022);
  assert.equal(q.area, 'Matemática');
  assert.equal(q.resposta, 'C');
  assert.equal(q.id, 'enem-2022-7');
  assert.deepEqual(q.imagens, ['https://exemplo.com/fig.png']);
  assert.ok(q.enunciado.includes('Qual é o valor?') && !q.enunciado.includes('!['));
  assert.match(q.fonte, /ENEM 2022/);
});

test('API ENEM: descarta anuladas, sem texto nas alternativas e imagens inseguras', () => {
  assert.equal(normalizeQuestion(rawQ({ correctAlternative: null, alternatives: rawQ().alternatives.map((a) => ({ ...a, isCorrect: false })) })), null);
  assert.equal(normalizeQuestion(rawQ({ alternatives: rawQ().alternatives.map((a, i) => (i === 1 ? { ...a, text: '' } : a)) })), null);
  assert.equal(normalizeQuestion(rawQ({ discipline: 'xyz' })), null);
  assert.deepEqual(normalizeQuestion(rawQ({ context: 'ok', files: ['http://inseguro.com/a.png', 'javascript:alert(1)'] })).imagens, []);
  assert.equal(normalizeQuestion(rawQ({ discipline: 'linguagens', language: 'ingles' })).materia, 'Inglês');
});

function fakeFetch() {
  const calls = [];
  const fn = async (url) => {
    calls.push(String(url));
    const u = new URL(url);
    if (u.pathname.endsWith('/exams')) return { ok: true, json: async () => [{ year: 2022, languages: [] }, { year: 2021, languages: [] }] };
    const offset = Number(u.searchParams.get('offset'));
    const limit = Number(u.searchParams.get('limit'));
    const questions = Array.from({ length: limit }, (_, i) => rawQ({ index: offset + i + 1, year: Number(u.pathname.split('/')[3]), discipline: ['linguagens', 'ciencias-humanas', 'ciencias-natureza', 'matematica'][Math.floor((offset + i) / 45) % 4] }));
    return { ok: true, json: async () => ({ metadata: { total: 180, limit, offset }, questions }) };
  };
  return { fn, calls };
}

test('API ENEM: sorteia questões aleatórias da área pedida', async () => {
  const { fn } = fakeFetch();
  const api = new EnemApi({ fetchFn: fn, baseUrl: 'https://x.test/v1' });
  const qs = await api.randomQuestions({ count: 8, area: 'Matemática' });
  assert.ok(qs.length >= 8);
  assert.ok(qs.every((q) => q.area === 'Matemática' && q.tipo === 'oficial'));
});

test('backend local usa questões oficiais por padrão e corrige pelo gabarito oficial', async () => {
  const { fn } = fakeFetch();
  const b = await new LocalBackend({ storage: mem(), enem: new EnemApi({ fetchFn: fn, baseUrl: 'https://x.test/v1' }) }).init();
  await b.signUp({ email: 'o@b.com', password: '123456', username: 'oficial' });
  const picked = await b.pickQuestions({}, 6, { balanced: true });
  assert.equal(picked.length, 6);
  assert.ok(picked.every((q) => q.tipo === 'oficial'));
  assert.ok(picked.every((q) => !('resposta' in q)), 'gabarito não pode vazar para a UI');
  const r = await b.answer({ question: picked[0], choice: 'C' });
  assert.equal(r.correct, true);
  assert.equal(r.resposta, 'C');
  assert.equal(new Set(picked.map((q) => q.area)).size, 4, 'prova balanceada entre as 4 áreas');
});

test('sem API, o jogo cai para as questões de treino', async () => {
  bank.clearOfficial(); // simula navegador sem cache
  const down = async () => { throw new Error('offline'); };
  const b = await new LocalBackend({ storage: mem(), enem: new EnemApi({ fetchFn: down, baseUrl: 'https://x.test/v1' }) }).init();
  await b.signUp({ email: 'p@b.com', password: '123456', username: 'offline1' });
  const picked = await b.pickQuestions({}, 5);
  assert.equal(picked.length, 5);
  assert.ok(picked.every((q) => q.tipo === 'treino'));
});

// ───────── redação ─────────
import { deflateRawSync } from 'node:zlib';
import { checkGrammar, chunkText } from '../src/services/grammar.js';
import { extractDocxText } from '../src/services/essay-import.js';
import { estimateC1, analyzeStructure, countWords } from '../src/utils/essay-analysis.js';

function makeZip(name, content, compress = true) {
  const nameB = Buffer.from(name); const raw = Buffer.from(content);
  const data = compress ? deflateRawSync(raw) : raw;
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(compress ? 8 : 0, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameB.length, 26);
  const local = Buffer.concat([lh, nameB, data]);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(compress ? 8 : 0, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameB.length, 28); ch.writeUInt32LE(0, 42);
  const central = Buffer.concat([ch, nameB]);
  const eo = Buffer.alloc(22); eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(1, 8); eo.writeUInt16LE(1, 10); eo.writeUInt32LE(central.length, 12); eo.writeUInt32LE(local.length, 16);
  const b = Buffer.concat([local, central, eo]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

test('redação: lê texto de um .docx (comprimido ou não)', async () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>Olá, mundo &amp; cia.</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Segundo parágrafo</w:t></w:r><w:tab/><w:r><w:t>fim</w:t></w:r></w:p></w:body></w:document>';
  for (const compress of [true, false]) {
    const text = await extractDocxText(makeZip('word/document.xml', xml, compress));
    assert.equal(text, 'Olá, mundo & cia.\nSegundo parágrafo\tfim');
  }
  await assert.rejects(() => extractDocxText(makeZip('outro.xml', '<a/>')), /texto dentro/);
  await assert.rejects(() => extractDocxText(new ArrayBuffer(30)), /inválido/);
});

test('redação: correção gramatical (API simulada) mapeia posições entre blocos', async () => {
  const para = 'Eu fui na escola ontem. ';
  const text = (para.repeat(30) + '\n').repeat(3) + 'Elas gosta de estudar.';
  const calls = [];
  const fetchFn = async (url, init) => {
    const body = new URLSearchParams(init.body); calls.push(body.get('text').length);
    const t = body.get('text'); const i = t.indexOf('Elas gosta');
    const matches = i < 0 ? [] : [{ message: 'Erro de concordância.', shortMessage: 'Concordância', offset: i + 5, length: 5, replacements: [{ value: 'gostam' }], rule: { id: 'AGR', issueType: 'grammar', category: { id: 'GRAMMAR', name: 'Gramática' } } }];
    return { ok: true, status: 200, json: async () => ({ matches }) };
  };
  const issues = await checkGrammar(text, { fetchFn, chunkChars: 500, url: 'https://x.test' });
  assert.ok(calls.length > 1, 'texto longo é enviado em blocos');
  assert.equal(issues.length, 1);
  assert.equal(text.slice(issues[0].offset, issues[0].offset + issues[0].length), 'gosta');
  assert.deepEqual(issues[0].replacements, ['gostam']);
  assert.equal(chunkText('abc', 10).length, 1);
});

test('redação: erros de rede/limite viram mensagens amigáveis', async () => {
  await assert.rejects(() => checkGrammar('texto qualquer', { fetchFn: async () => ({ ok: false, status: 429 }) }), /muitos pedidos/);
  await assert.rejects(() => checkGrammar('texto qualquer', { fetchFn: async () => ({ ok: false, status: 500 }) }), /500/);
});

test('redação: estimativa da C1 e estrutura', () => {
  const hard = (n) => Array.from({ length: n }, () => ({ type: 'misspelling', category: 'TYPOS' }));
  assert.equal(estimateC1(hard(1), 300).score, 200);
  assert.equal(estimateC1(hard(9), 300).score, 120);
  assert.equal(estimateC1(hard(40), 300).score, 0);
  assert.equal(estimateC1([{ type: 'style', category: 'STYLE' }], 300).errors, 0, 'estilo não conta como erro');
  const essay = 'Introdução com tese.\n\nPrimeiro argumento. Ademais, outro ponto.\n\nSegundo argumento. Portanto, assim.\n\nDiante disso, o governo deve criar leis por meio de campanhas a fim de reduzir o problema.';
  const st = analyzeStructure(essay);
  assert.equal(st.paragraphs, 4);
  assert.ok(st.connectives.includes('ademais') && st.connectives.includes('diante disso'));
  assert.ok(st.intervention.agente && st.intervention.acao && st.intervention.meio && st.intervention.finalidade);
  assert.equal(countWords('Olá, mundo! É bom.'), 4);
});

test('redação: salvar dá XP uma vez por dia e só com o mínimo de palavras', async () => {
  const b = await fresh();
  const short = await b.saveEssay({ tema: 'T', texto: 'curto', words: 50, errors: 1, c1: 200 });
  assert.equal(short.rewarded, false);
  const r1 = await b.saveEssay({ tema: 'T', texto: 'x', words: 200, errors: 2, c1: 160 });
  assert.equal(r1.rewarded, true);
  assert.equal(r1.xp, 40);
  const r2 = await b.saveEssay({ tema: 'T', texto: 'x', words: 200, errors: 2, c1: 160 });
  assert.equal(r2.rewarded, false, 'só 1 recompensa por dia');
  assert.equal(r2.profile.essays, 2, 'redação curta não conta como escrita');
  assert.equal((await b.listEssays()).length, 3);
  assert.ok(evaluateAchievements(r2.profile).includes('escritor'));
});
