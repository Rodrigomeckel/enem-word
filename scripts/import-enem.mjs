// Importa questões OFICIAIS do ENEM (API enem.dev) e gera supabase/seed-enem.sql.
// Necessário no modo Supabase: lá o servidor corrige as respostas, então o gabarito precisa estar no banco.
// Uso: node scripts/import-enem.mjs [--years 2023,2022] [--out supabase/seed-enem.sql] [--max 400]
import { writeFileSync, mkdirSync } from 'node:fs';
import { EnemApi, normalizeQuestion } from '../src/services/enem-api.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []));
const api = new EnemApi({ timeoutMs: 20000 });
const exams = await api.listExams();
const years = args.years ? args.years.split(',').map(Number) : exams.slice(0, 3).map((e) => e.year);
const max = Number(args.max) || 1000;
const out = new URL(`../${args.out || 'supabase/seed-enem.sql'}`, import.meta.url);

const esc = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const questions = new Map();
for (const year of years) {
  const exam = exams.find((e) => e.year === year);
  if (!exam) { console.warn(`⚠ prova ${year} não existe na API`); continue; }
  for (const language of exam.languages.length ? exam.languages : [undefined]) {
    for (let offset = 0; ; offset += 50) {
      const { total, questions: page } = await api.page(year, { offset, limit: 50, language });
      for (const raw of page) { const q = normalizeQuestion(raw, exam); if (q) questions.set(q.id, q); }
      if (!page.length || offset + 50 >= total) break;
    }
  }
  console.log(`✔ ${year}: ${[...questions.values()].filter((q) => q.ano === year).length} questões utilizáveis`);
}

const sql = ['-- Gerado por scripts/import-enem.mjs — questões oficiais do ENEM (Inep, via enem.dev).', 'begin;'];
for (const q of [...questions.values()].slice(0, max)) {
  sql.push(`with ins as (
  insert into public.questions (external_id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
  values (${esc(q.id)}, ${esc(q.area)}, ${esc(q.materia)}, ${esc(q.assunto)}, ${q.ano}, 'Não classificada', 'oficial', ${esc(q.fonte)}, ${esc(q.enunciado)}, ${esc(q.imagem)}, ${esc(JSON.stringify(q.alternativas))}::jsonb, true)
  on conflict (external_id) do nothing returning id)
insert into public.question_keys (question_id, resposta, explicacao) select id, ${esc(q.resposta)}, '' from ins;`);
}
sql.push('commit;');
mkdirSync(new URL('../supabase/', import.meta.url), { recursive: true });
writeFileSync(out, sql.join('\n') + '\n');
console.log(`✔ ${Math.min(questions.size, max)} questões → ${out.pathname}`);
