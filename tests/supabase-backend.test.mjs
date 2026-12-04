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
  return { from: builder, log };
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
