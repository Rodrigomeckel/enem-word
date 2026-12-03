// Banco de questões: filtros, lista paginada e atalhos para treinar/criar simulado.
import { h } from '../components/dom.js';
import { getBackend } from '../services/backend.js';
import { beginQuiz } from '../services/quiz-flow.js';
import { openQuizSetup } from '../components/quiz-setup.js';
import { AREAS, DIFICULDADES, TIPO_LABEL, areaById } from '../data/areas.js';

const PAGE = 12;

export function mount(root) {
  const f = { area: '', materia: '', dificuldade: '', tipo: '', ano: '', status: '', search: '' };
  const backend = getBackend();
  let offset = 0;
  let total = 0;
  let answered = {};
  let seq = 0;
  let debounce = null;

  const list = h('div', { class: 'bk-list', 'aria-live': 'polite' });
  const count = h('span', { class: 'hint' });
  const more = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => load(false) }, 'Carregar mais');
  const materiaSel = h('select', { class: 'select', id: 'bk-mat', onchange: (e) => { f.materia = e.target.value; load(true); } });
  const anoSel = h('select', { class: 'select', id: 'bk-ano', onchange: (e) => { f.ano = e.target.value; load(true); } }, h('option', { value: '' }, 'Todos'));

  const sel = (id, label, opts, key, extra) => h('div', { class: 'field' }, h('label', { for: id }, label),
    h('select', { class: 'select', id, onchange: (e) => { f[key] = e.target.value; extra?.(); load(true); } },
      opts.map(([v, l]) => h('option', { value: v }, l))));

  function fillMaterias() {
    const mats = f.area ? areaById(f.area).materias : AREAS.flatMap((a) => a.materias);
    materiaSel.replaceChildren(h('option', { value: '' }, 'Todas'), ...mats.map((m) => h('option', { value: m }, m)));
    f.materia = '';
  }

  const card = (q) => {
    const st = !(q.id in answered) ? '⬜' : answered[q.id] ? '✅' : '❌';
    const a = areaById(q.area);
    return h('article', { class: 'bk-q' },
      h('span', { class: 'bk-st', title: st === '⬜' ? 'Não respondida' : st === '✅' ? 'Acertou' : 'Errou' }, st),
      h('div', null,
        h('div', { class: 'bk-meta' },
          h('span', { class: 'chip' }, `${a?.icone ?? ''} ${q.materia}`),
          h('span', { class: `chip ${q.dificuldade === 'Fácil' ? 'mint' : q.dificuldade === 'Difícil' ? 'red' : 'yellow'}` }, q.dificuldade),
          h('span', { class: `chip ${q.tipo === 'oficial' ? 'sky' : 'pink'}` }, q.tipo === 'oficial' ? `🏛️ ${TIPO_LABEL.oficial}${q.ano ? ` · ${q.ano}` : ''}` : `✏️ ${TIPO_LABEL.treino}`)),
        h('p', { class: 'bk-t' }, q.enunciado)),
      h('button', { class: 'btn btn-mint btn-sm', type: 'button', onclick: () => beginQuiz({ mode: 'treino', questions: [q], title: `QUESTÃO #${q.id}` }) }, 'Praticar'));
  };

  async function load(reset) {
    const my = ++seq;
    if (reset) { offset = 0; list.replaceChildren(); answered = await backend.getAnswered(); }
    try {
      const res = await backend.queryQuestions(f, { limit: PAGE, offset });
      if (my !== seq) return;
      total = res.total;
      res.rows.forEach((q) => list.append(card(q)));
      offset += res.rows.length;
      count.textContent = `${total} questão(ões) encontradas`;
      more.hidden = offset >= total;
      if (!total) list.replaceChildren(h('p', { class: 'empty' }, 'Nenhuma questão com esses filtros. 🔎'));
    } catch (err) {
      list.replaceChildren(h('p', { class: 'empty' }, `Erro ao carregar: ${err.message}`));
    }
  }

  const filters = h('div', { class: 'bk-filters' },
    h('div', { class: 'field' }, h('label', { for: 'bk-q' }, 'Buscar'), h('input', { class: 'input', id: 'bk-q', type: 'search', placeholder: 'palavra-chave…', oninput: (e) => { f.search = e.target.value; clearTimeout(debounce); debounce = setTimeout(() => load(true), 250); } })),
    sel('bk-area', 'Área', [['', 'Todas'], ...AREAS.map((a) => [a.id, `${a.icone} ${a.nome}`])], 'area', fillMaterias),
    h('div', { class: 'field' }, h('label', { for: 'bk-mat' }, 'Matéria'), materiaSel),
    sel('bk-dif', 'Dificuldade', [['', 'Todas'], ...DIFICULDADES.map((d) => [d, d])], 'dificuldade'),
    sel('bk-tipo', 'Origem', [['', 'Todas'], ['treino', TIPO_LABEL.treino], ['oficial', TIPO_LABEL.oficial]], 'tipo'),
    h('div', { class: 'field' }, h('label', { for: 'bk-ano' }, 'Ano'), anoSel),
    sel('bk-st', 'Situação', [['', 'Todas'], ['unanswered', 'Não respondidas'], ['answered', 'Respondidas'], ['correct', 'Acertadas'], ['wrong', 'Erradas']], 'status'));

  root.append(h('div', { class: 'inner' }, h('div', { class: 'inner-wrap' },
    h('header', { class: 'inner-head' },
      h('a', { class: 'btn btn-ghost btn-sm', href: '#/world' }, '← Mundo'),
      h('h1', null, '📚 Banco de questões')),
    h('section', { class: 'panel' }, filters,
      h('div', { class: 'bk-bar' }, count,
        h('div', { class: 'chips' },
          h('button', { class: 'btn btn-mint btn-sm', type: 'button', onclick: () => beginQuiz({ ...f, mode: 'treino', n: 5 }) }, '⚡ Treino rápido (5)'),
          h('button', { class: 'btn btn-yellow btn-sm', type: 'button', onclick: () => openQuizSetup({ ...f, mode: 'simulado' }) }, '📝 Montar simulado')))),
    h('section', { class: 'panel' }, list, h('div', { style: { textAlign: 'center', marginTop: '14px' } }, more)))));

  fillMaterias();
  backend.facets().then(({ anos }) => anos.forEach((a) => anoSel.append(h('option', { value: String(a) }, String(a)))));
  load(true);
}
