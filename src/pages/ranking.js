// Hall da Fama: ranking geral/semanal/mensal com pódio.
import { h } from '../components/dom.js';
import { avatarView, portrait } from '../components/avatar-view.js';
import { getBackend } from '../services/backend.js';
import { store } from '../store.js';
import { levelInfo } from '../data/levels.js';
import { fmtNum } from '../utils/format.js';

const PERIODS = [['week', 'Semanal'], ['month', 'Mensal'], ['all', 'Geral']];
const SORTS = [
  ['xp', 'XP'], ['answered', 'Questões respondidas'], ['accuracy', 'Taxa de acertos'],
  ['simulados', 'Simulados concluídos'], ['streak', 'Sequência de estudos'],
];

const valueOf = (r, sort) => ({
  xp: [`${fmtNum(r.xp)} XP`, `${r.answered} resp. · ${r.accuracy}%`],
  answered: [`${fmtNum(r.answered)}`, 'questões'],
  accuracy: [`${r.accuracy}%`, `${r.answered} resp.`],
  simulados: [`${r.simulados}`, 'simulados'],
  streak: [`${r.streak} d`, 'sequência'],
}[sort]);

export function mount(root) {
  let period = 'all';
  let sort = 'xp';
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Período' });
  const podium = h('div', { class: 'podium' });
  const list = h('div', { class: 'rank-list', 'aria-live': 'polite' });
  const note = h('p', { class: 'hint' });
  const views = [];

  const sortSel = h('select', { class: 'select', id: 'rk-sort', onchange: (e) => { sort = e.target.value; load(); } },
    SORTS.map(([v, l]) => h('option', { value: v }, l)));

  function drawTabs() {
    tabs.replaceChildren(...PERIODS.map(([id, label]) => h('button', {
      type: 'button', role: 'tab', class: `tab${period === id ? ' on' : ''}`, 'aria-selected': String(period === id),
      onclick: () => { period = id; drawTabs(); load(); },
    }, label)));
  }

  async function load() {
    list.replaceChildren(h('p', { class: 'empty' }, 'Carregando…'));
    try {
      const rows = await getBackend().leaderboard({ period, sort, limit: 50 });
      draw(rows);
    } catch (err) {
      list.replaceChildren(h('p', { class: 'empty' }, `Não foi possível carregar o ranking: ${err.message}`));
    }
  }

  function draw(rows) {
    if (!rows.length) {
      podium.replaceChildren();
      list.replaceChildren(h('p', { class: 'empty' }, period === 'all' ? 'Ainda não há jogadores no ranking.' : 'Ninguém pontuou neste período ainda. Seja o primeiro! 🚀'));
      return;
    }
    const top = rows.slice(0, 3);
    const order = [top[1], top[0], top[2]].filter(Boolean);
    podium.replaceChildren(...order.map((r) => {
      const [v] = valueOf(r, sort);
      const av = avatarView(r.avatar, { scale: 6, pose: r.rank === 1 ? 'cheer' : 'idle', label: r.username });
      return h('div', { class: `pod p${r.rank}` },
        av.el, h('b', null, r.username), r.isMe && h('span', { class: 'chip yellow' }, 'Você'),
        h('span', { class: 'val' }, v), h('div', { class: 'pod-block' }, String(r.rank)));
    }));
    list.replaceChildren(...rows.slice(3).map((r) => {
      const [v, sub] = valueOf(r, sort);
      const lv = levelInfo(r.totalXp ?? 0);
      return h('div', { class: `rk-row${r.isMe ? ' me' : ''}` },
        h('span', { class: 'rk-pos' }, `${r.rank}º`), portrait(r.avatar, 3),
        h('div', { class: 'rk-name' }, h('b', null, r.username, r.isMe && h('span', { class: 'chip yellow' }, 'Você'), r.demo && h('span', { class: 'chip' }, 'demo')), h('small', null, `Nível ${lv.level} · ${lv.title}`)),
        h('div', { class: 'rk-val' }, h('b', null, v), h('small', null, sub)));
    }));
    const me = rows.find((r) => r.isMe);
    note.textContent = me ? `Sua posição: ${me.rank}º lugar.` : store.state.user ? 'Você ainda não aparece neste ranking — responda questões para subir!' : 'Entre na sua conta para aparecer no ranking.';
  }

  const demoNote = store.state.backendKind === 'local' ? h('p', { class: 'hint' }, '🧪 Modo local: jogadores marcados como "demo" são fictícios, só para a demonstração.') : null;

  root.append(h('div', { class: 'inner' }, h('div', { class: 'inner-wrap' },
    h('header', { class: 'inner-head' },
      h('a', { class: 'btn btn-ghost btn-sm', href: store.state.user ? '#/world' : '#/' }, '← Voltar'),
      h('h1', null, '🏆 Hall da Fama')),
    h('section', { class: 'panel' },
      h('div', { class: 'rk-controls' }, tabs, h('div', { class: 'field' }, h('label', { for: 'rk-sort' }, 'Ordenar por'), sortSel)),
      podium, note),
    h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, 'Classificação'), list, demoNote))));
  drawTabs();
  load();
  return () => views.forEach((v) => v?.destroy?.());
}
