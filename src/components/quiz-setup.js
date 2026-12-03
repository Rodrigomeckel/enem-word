// Modal "Monte seu simulado".
import { h } from './dom.js';
import { modal } from './ui.js';
import { AREAS, DIFICULDADES, areaById } from '../data/areas.js';
import { SIMULADO, ENEM_API } from '../config.js';
import { getBackend } from '../services/backend.js';
import { beginQuiz } from '../services/quiz-flow.js';
import { sfx } from '../services/sfx.js';

const MODES = [
  { id: 'treino', icon: '✏️', name: 'Treino', desc: 'Corrige na hora, com explicação.' },
  { id: 'simulado', icon: '📝', name: 'Simulado', desc: 'Corrige no final, com cronômetro.' },
  { id: 'enem', icon: '🏟️', name: 'Simulado ENEM', desc: 'Questões balanceadas por área.' },
];

export function openQuizSetup(preset = {}) {
  const st = {
    mode: preset.mode || 'treino', area: preset.area || '', materia: preset.materia || '',
    dificuldade: preset.dificuldade || '', status: preset.status || '', n: preset.n || 10, timed: true,
  };
  const backend = getBackend();
  const countEl = h('p', { class: 'hint', 'aria-live': 'polite' });
  const modeBox = h('div', { class: 'mode-grid', role: 'radiogroup', 'aria-label': 'Tipo de prova' });
  const nBox = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Quantidade de questões' });
  const timedRow = h('div', { class: 'switch' });
  const materiaSel = h('select', { class: 'select', id: 'qs-materia' });

  const sel = (id, label, options, key, onChange) => {
    const s = h('select', { class: 'select', id, onchange: (e) => { st[key] = e.target.value; onChange?.(); refresh(); } },
      options.map(([v, l]) => h('option', { value: v, selected: st[key] === v }, l)));
    return h('div', { class: 'field' }, h('label', { for: id }, label), s);
  };

  const fillMaterias = () => {
    const mats = st.area ? areaById(st.area).materias : AREAS.flatMap((a) => a.materias);
    materiaSel.replaceChildren(h('option', { value: '' }, 'Todas as matérias'),
      ...mats.map((m) => h('option', { value: m, selected: st.materia === m }, m)));
    if (!mats.includes(st.materia)) st.materia = '';
  };
  materiaSel.addEventListener('change', (e) => { st.materia = e.target.value; refresh(); });

  const areaField = sel('qs-area', 'Área', [['', 'Todas as áreas'], ...AREAS.map((a) => [a.id, `${a.icone} ${a.nome}`])], 'area', fillMaterias);
  const diffField = sel('qs-dif', 'Dificuldade', [['', 'Qualquer'], ...DIFICULDADES.map((d) => [d, d])], 'dificuldade');
  const statusField = sel('qs-status', 'Mostrar', [['', 'Todas'], ['unanswered', 'Ainda não respondidas'], ['wrong', 'As que errei']], 'status');

  let seq = 0;
  async function refresh() {
    modeBox.replaceChildren(...MODES.map((m) => h('button', {
      type: 'button', class: `mode-card${st.mode === m.id ? ' on' : ''}`, role: 'radio', 'aria-checked': String(st.mode === m.id),
      onclick: () => { st.mode = m.id; sfx.click(); refresh(); },
    }, h('span', { class: 'mode-ico', 'aria-hidden': 'true' }, m.icon), h('b', null, m.name), h('small', null, m.desc))));
    nBox.replaceChildren(...SIMULADO.presets.map((n) => h('button', {
      type: 'button', class: `chip-btn${st.n === n ? ' on' : ''}`, role: 'radio', 'aria-checked': String(st.n === n),
      onclick: () => { st.n = n; refresh(); },
    }, String(n))));
    timedRow.replaceChildren(
      h('div', null, h('b', null, 'Cronômetro'), h('small', null, `${SIMULADO.secondsPerQuestion / 60} min por questão`)),
      h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-checked': String(st.timed), 'aria-label': 'Cronômetro', onclick: () => { st.timed = !st.timed; refresh(); } }));
    timedRow.hidden = st.mode === 'treino';

    const my = ++seq;
    try {
      const { total } = await backend.queryQuestions(filters(), { limit: 1 });
      if (my === seq) {
        // Com a API do ENEM ligada, o banco local é só cache/fallback: não bloqueia o botão por causa dele.
        const viaApi = ENEM_API.enabled && !!backend.enem;
        const relaxed = viaApi && (st.materia || st.dificuldade);
        countEl.textContent = viaApi
          ? `🌐 Questões oficiais sorteadas da API do ENEM${relaxed ? ' (ela filtra só por área — matéria e dificuldade podem variar)' : ''}.`
          : total
            ? `📦 ${total} questão(ões) disponíveis${st.n > total ? ` — vamos usar ${total}` : ''}.`
            : '😕 Nenhuma questão com esses filtros.';
        startBtn.disabled = !viaApi && total === 0;
      }
    } catch { countEl.textContent = ''; }
  }
  const filters = () => ({ area: st.area, materia: st.materia, dificuldade: st.dificuldade, status: st.status });

  const startBtn = h('button', {
    class: 'btn btn-yellow btn-lg', type: 'button', autofocus: true,
    onclick: async () => {
      startBtn.disabled = true;
      const ok = await beginQuiz({ ...filters(), mode: st.mode, n: st.n, timed: st.timed });
      if (ok) m.close('start'); else startBtn.disabled = false;
    },
  }, h('span', { class: 'emoji' }, '🎮'), 'Começar');

  fillMaterias();
  const body = h('div', null,
    h('div', { class: 'label' }, 'Tipo de prova'), modeBox,
    h('div', { class: 'grid-2', style: { marginTop: '14px' } }, areaField, h('div', { class: 'field' }, h('label', { for: 'qs-materia' }, 'Matéria'), materiaSel)),
    h('div', { class: 'grid-2' }, diffField, statusField),
    h('div', { class: 'label' }, 'Quantidade'), nBox, timedRow, countEl,
  );
  const m = modal({ title: 'Monte seu simulado', body, actions: [{ label: 'Cancelar', cls: 'btn-ghost' }] });
  m.el.querySelector('.modal-actions').append(startBtn);
  refresh();
  return m;
}
