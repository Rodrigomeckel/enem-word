// Importador de questões oficiais do ENEM para o banco (só administradores, modo Supabase).
// Busca na API do ENEM pelo navegador e grava pela função SQL admin_import_questions (supabase/03-import-oficiais.sql).
import { h } from './dom.js';
import { modal, toast } from './ui.js';
import { getBackend } from '../services/backend.js';
import { EnemApi } from '../services/enem-api.js';

export async function openImportOfficial() {
  const backend = getBackend();
  if (backend.kind !== 'supabase') { toast('A importação é só para o modo online (Supabase).', 4000, 'bad'); return; }

  const info = h('p', { class: 'pl-note' }, 'Carregando provas disponíveis…');
  const list = h('div', { class: 'pl-list' });
  const bar = h('progress', { max: 100, value: 0, hidden: true, style: 'width:100%;height:14px' });
  const status = h('p', { class: 'pl-note' });
  const go = h('button', { class: 'btn btn-yellow', type: 'button', disabled: true }, 'Importar selecionadas');
  const body = h('div', null,
    h('p', { class: 'pl-note' }, 'Traz questões oficiais do ENEM (Inep, via enem.dev) para o seu banco, com gabarito protegido no servidor. Repetir a importação não duplica.'),
    info, list, bar, status, go);
  const m = modal({ title: 'Importar questões oficiais', wide: true, body });

  const api = new EnemApi({ timeoutMs: 20000 });
  const checks = new Map();
  let running = false;
  try {
    const [exams, count, byYear] = await Promise.all([api.listExams(), backend.officialCount(), backend.officialByYear()]);
    info.textContent = `Questões oficiais já no banco: ${count}. A API tem ${exams.length} provas (${exams.at(-1).year}–${exams[0].year}); cada uma leva cerca de 30 s. Provas que você ainda não importou já vêm marcadas:`;
    exams.forEach((e) => {
      const have = byYear.get(e.year) || 0;
      const box = h('input', { type: 'checkbox', checked: have === 0 });
      checks.set(e.year, box);
      list.append(h('label', { class: 'pl-row' }, box, h('span', { class: 'pl-main' }, h('b', null, `ENEM ${e.year}`), h('small', null, have ? `${have} questões já no banco` : 'ainda não importada'))));
    });
    const all = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => checks.forEach((b) => { b.checked = true; }) }, 'Marcar todas');
    const none = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => checks.forEach((b) => { b.checked = false; }) }, 'Desmarcar');
    list.before(h('div', { class: 'pl-actions wrap', style: 'margin:0 0 8px' }, all, none));
    list.style.maxHeight = '45vh'; list.style.overflowY = 'auto';
    go.disabled = false;
  } catch (err) {
    info.textContent = `Não consegui falar com a API do ENEM: ${err.message}. Confira a internet e tente de novo.`;
    return;
  }

  go.addEventListener('click', async () => {
    if (running) return;
    const years = [...checks].filter(([, b]) => b.checked).map(([y]) => y);
    if (!years.length) { toast('Escolha ao menos uma prova.', 3000, 'bad'); return; }
    running = true; go.disabled = true; bar.hidden = false; bar.removeAttribute('value');
    try {
      const { found, saved, rejected = {}, failed = [] } = await backend.importOfficial({
        years, api,
        onProgress: (p) => { status.textContent = p.phase === 'pronto' ? '' : `${p.phase === 'buscando' ? 'Buscando' : 'Salvando'} ${p.year}… ${p.found} encontradas · ${p.saved} novas no banco`; },
      });
      bar.hidden = true;
      const motivos = { sem_gabarito: 'anuladas/sem gabarito', alternativa_vazia: 'alternativa vazia', alternativas_invalidas: 'alternativas inválidas', sem_texto: 'sem enunciado', disciplina_desconhecida: 'disciplina desconhecida' };
      const descartes = Object.entries(rejected).map(([k, n]) => `${n} ${motivos[k] || k}`).join(', ');
      status.textContent = `Pronto! ${found} questões encontradas, ${saved} novas salvas${found - saved ? ` (${found - saved} já estavam no banco)` : ''}.`
        + (descartes ? ` Descartadas: ${descartes}.` : '')
        + (failed.length ? ` Falhou em: ${failed.map((f) => `${f.year} (${f.message})`).join('; ')} — tente de novo.` : '');
      toast(`✅ ${saved} questões oficiais importadas!`, 5000);
    } catch (err) {
      bar.hidden = true;
      status.textContent = `Parou com erro: ${err.message}`;
      toast(err.message, 6000, 'bad');
    } finally { running = false; go.disabled = false; }
  });
  return m;
}
