import test from 'node:test';
import assert from 'node:assert/strict';
import { SupabaseBackend } from '../src/services/supabase-backend.js';

// Construtor de consultas falso, "thenable" como o do PostgREST: só vira resposta quando recebe await.
function fakeSb(rows) {
  const log = [];
  const builder = (table) => {
    const q = { table, ops: [] };
    const chain = new Proxy({}, {
      get(_, op) {
        if (op === 'then') return (res, rej) => { log.push(q); return Promise.resolve({ data: rows[table] || [], count: (rows[table] || []).length, error: null }).then(res, rej); };
        return (...args) => { q.ops.push([op, ...args]); return chain; };
      },
    });
    return chain;
  };
  const rpcCalls = [];
  const rpc = async (name, args) => { rpcCalls.push([name, args]); return { data: name === 'official_question_count' ? 7 : (args?.p_items?.length ?? 0), error: null }; };
  return { from: builder, rpc, rpcCalls, log };
}
const Q = (id, area) => ({ id, area, materia: 'm', assunto: null, ano: 2023, dificuldade: 'Média', tipo: 'oficial', fonte: 'f', enunciado: 'e', imagem_url: null, alternativas: ['a', 'b', 'c', 'd', 'e'] });

test('pickQuestions funciona com o construtor do Supabase (regressão: "qb.limit is not a function")', async () => {
  const b = new SupabaseBackend({});
  b.sb = fakeSb({ questions: [Q(1, 'Matemática'), Q(2, 'Humanas'), Q(3, 'Matemática')] });
  const out = await b.pickQuestions({ area: 'Matemática' }, 2);
  assert.ok(out.length > 0 && out.length <= 2);
  assert.ok(out.every((q) => q.alternativas.length === 5));
  const ops = b.sb.log.flatMap((q) => q.ops.map((o) => o[0]));
  assert.ok(ops.includes('limit'));
  assert.ok(b.sb.log[0].ops.some((o) => o[0] === 'eq' && o[1] === 'area' && o[2] === 'Matemática'));
});

test('queryQuestions (banco de questões) também aplica filtros, ordem e paginação', async () => {
  const b = new SupabaseBackend({});
  b.sb = fakeSb({ questions: [Q(1, 'Matemática')] });
  const r = await b.queryQuestions({ area: 'Matemática', ano: 2023, search: 'x' }, { limit: 10, offset: 0 });
  assert.equal(r.rows.length, 1);
  const ops = b.sb.log[0].ops.map((o) => o[0]);
  for (const op of ['eq', 'ilike', 'order', 'range']) assert.ok(ops.includes(op), op);
});

// ───────── questões oficiais ─────────
const raw = (index, extra = {}) => ({
  index, year: 2023, discipline: 'matematica', context: `Enunciado ${index}`, correctAlternative: 'B',
  alternatives: ['A', 'B', 'C', 'D', 'E'].map((l) => ({ letter: l, text: `alt ${l}`, isCorrect: l === 'B' })), ...extra,
});
function fakeEnemApi(pages) {
  return {
    listExams: async () => [{ year: 2023, languages: [] }, { year: 2022, languages: [] }],
    page: async (year, { offset = 0, limit = 50 } = {}) => ({ total: (pages[year] || []).length, questions: (pages[year] || []).slice(offset, offset + limit) }),
  };
}

test('importOfficial busca as provas, normaliza e grava em lotes pelo RPC de administrador', async () => {
  const b = new SupabaseBackend({});
  b.sb = fakeSb({});
  const pages = { 2023: Array.from({ length: 120 }, (_, i) => raw(i + 1)) };
  pages[2023].push(raw(500, { discipline: 'desconhecida' }), raw(501, { correctAlternative: '' , alternatives: raw(1).alternatives.map((a) => ({ ...a, isCorrect: false })) }));
  const progress = [];
  const r = await b.importOfficial({ years: [2023], api: fakeEnemApi(pages), onProgress: (p) => progress.push(p.phase) });
  assert.equal(r.found, 120);                                  // inutilizáveis (disciplina desconhecida / sem gabarito) ficam de fora
  const calls = b.sb.rpcCalls.filter(([n]) => n === 'admin_import_questions');
  assert.equal(calls.length, 3);                               // 50 + 50 + 22
  assert.ok(calls.every(([, a]) => a.p_items.length <= 50));
  const item = calls[0][1].p_items[0];
  assert.deepEqual(Object.keys(item).sort(), ['alternativas', 'ano', 'area', 'assunto', 'enunciado', 'external_id', 'fonte', 'imagem_url', 'materia', 'resposta']);
  assert.equal(item.external_id, 'enem-2023-1'); assert.equal(item.resposta, 'B'); assert.equal(item.alternativas.length, 5);
  assert.ok(progress.includes('buscando') && progress.at(-1) === 'pronto');
  assert.equal(await b.officialCount(), 7);
});

test('importOfficial ignora anos que a API não tem e propaga erro de permissão', async () => {
  const b = new SupabaseBackend({});
  b.sb = fakeSb({});
  const none = await b.importOfficial({ years: [1999], api: fakeEnemApi({}) });
  assert.deepEqual(none, { found: 0, saved: 0, rejected: {}, failed: [] });
  b.sb.rpc = async () => ({ data: null, error: { message: 'Apenas administradores podem importar questões.' } });
  await assert.rejects(() => b.importOfficial({ years: [2023], api: fakeEnemApi({ 2023: [raw(1)] }) }), /administradores/);
});

test('importOfficial: falha da API num ano não derruba os outros e é relatada', async () => {
  const b = new SupabaseBackend({});
  b.sb = fakeSb({});
  const api = fakeEnemApi({ 2023: [raw(1), raw(2)] });
  const basePage = api.page.bind(api);
  api.page = async (year, o) => { if (year === 2022) throw new Error('API do ENEM respondeu 500'); return basePage(year, o); };
  const r = await b.importOfficial({ years: [2022, 2023], api });
  assert.equal(r.found, 2);
  assert.deepEqual(r.failed, [{ year: 2022, message: 'API do ENEM respondeu 500' }]);
});

test('pickQuestions: sem oficial para a matéria, relaxa matéria/dificuldade e segue com oficiais da área', async () => {
  const b = new SupabaseBackend({});
  const calls = [];
  b._pick = async (f) => { calls.push(f); return f.materia ? [] : (f.tipo === 'oficial' ? [{ id: 1 }] : []); };
  const out = await b.pickQuestions({ area: 'Natureza', materia: 'Física', dificuldade: 'Fácil' }, 5);
  assert.deepEqual(out, [{ id: 1 }]);
  assert.equal(b.lastRelaxed, true);
  assert.deepEqual(calls.map((c) => [c.tipo, !!c.materia, !!c.dificuldade]), [['oficial', true, true], ['oficial', false, false]]);
});

test('pickQuestions: sem nenhuma oficial, cai no treino (sem marcar como relaxado)', async () => {
  const b = new SupabaseBackend({});
  const calls = [];
  b._pick = async (f) => { calls.push(f.tipo || 'qualquer'); return f.tipo ? [] : [{ id: 9 }]; };
  const out = await b.pickQuestions({ area: 'Humanas' }, 5);
  assert.deepEqual(out, [{ id: 9 }]);
  assert.equal(b.lastRelaxed, false);
  assert.deepEqual(calls, ['oficial', 'qualquer']);
});

test('officialByYear devolve mapa ano→total e tolera a função SQL ausente', async () => {
  const b = new SupabaseBackend({});
  b.sb = { rpc: async () => ({ data: [{ ano: 2023, total: 180 }, { ano: 2019, total: 90 }], error: null }) };
  const m = await b.officialByYear();
  assert.equal(m.get(2023), 180); assert.equal(m.get(2019), 90);
  b.sb = { rpc: async () => ({ data: null, error: { message: 'Could not find the function' } }) };
  assert.equal((await b.officialByYear()).size, 0);
});
