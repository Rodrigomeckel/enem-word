// Gera supabase/seed.sql a partir de src/data/questions.js.
// Uso: node scripts/generate-seed.mjs  → escreve supabase/seed.sql
import { writeFileSync, mkdirSync } from 'node:fs';
import { QUESTIONS } from '../src/data/questions.js';

const esc = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const out = ['-- Gerado por scripts/generate-seed.mjs — não edite à mão.', 'begin;'];
for (const q of QUESTIONS) {
  out.push(`insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (${q.id}, ${esc(q.area)}, ${esc(q.materia)}, ${esc(q.assunto)}, ${q.ano ?? 'null'}, ${esc(q.dificuldade)}, ${esc(q.tipo)}, ${esc(q.fonte)}, ${esc(q.enunciado)}, ${esc(q.imagem)}, ${esc(JSON.stringify(q.alternativas))}::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;`);
  out.push(`insert into public.question_keys (question_id, resposta, explicacao) values (${q.id}, ${esc(q.resposta)}, ${esc(q.explicacao)})
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;`);
}
out.push(`select setval(pg_get_serial_sequence('public.questions','id'), (select max(id) from public.questions));`, 'commit;');
mkdirSync(new URL('../supabase/', import.meta.url), { recursive: true });
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), out.join('\n') + '\n');
console.log(`✔ ${QUESTIONS.length} questões → supabase/seed.sql`);
