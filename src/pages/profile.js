// Perfil do jogador: nível, estatísticas, gráficos, recomendações e conquistas.
import { h } from '../components/dom.js';
import { avatarView } from '../components/avatar-view.js';
import { navigate } from '../router.js';
import { store } from '../store.js';
import { levelInfo } from '../data/levels.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { areaBreakdown, materiaBreakdown, recommendation } from '../utils/stats.js';
import { fmtNum, pct } from '../utils/format.js';
import { logout, refreshProfile } from '../services/session.js';
import { startRecommended } from '../services/quiz-flow.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  kids.forEach((k) => el.append(k));
  return el;
};

/** Radar de 4 eixos (Linguagens ↑, Humanas →, Matemática ↓, Natureza ←). */
function radar(areas) {
  const C = 130; const R = 88;
  const order = ['Linguagens', 'Humanas', 'Matemática', 'Natureza'];
  const ang = [-90, 0, 90, 180].map((d) => (d * Math.PI) / 180);
  const pt = (i, v) => [C + Math.cos(ang[i]) * R * v, C + Math.sin(ang[i]) * R * v];
  const root = svg('svg', { viewBox: '0 0 260 260', class: 'radar', role: 'img', 'aria-label': `Desempenho por área: ${areas.map((a) => `${a.nome} ${a.percent}%`).join(', ')}` });
  [0.25, 0.5, 0.75, 1].forEach((r) => root.append(svg('polygon', { points: order.map((_, i) => pt(i, r).join(',')).join(' '), fill: 'none', stroke: '#4a3fa3', 'stroke-width': 1.5 })));
  order.forEach((_, i) => root.append(svg('line', { x1: C, y1: C, x2: pt(i, 1)[0], y2: pt(i, 1)[1], stroke: '#4a3fa3', 'stroke-width': 1.5 })));
  const vals = order.map((id) => (areas.find((a) => a.id === id)?.percent ?? 0) / 100);
  root.append(svg('polygon', { points: vals.map((v, i) => pt(i, Math.max(v, 0.03)).join(',')).join(' '), fill: 'rgba(79,227,161,.35)', stroke: '#4fe3a1', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  vals.forEach((v, i) => { const [x, y] = pt(i, Math.max(v, 0.03)); root.append(svg('circle', { cx: x, cy: y, r: 5, fill: '#ffd23f', stroke: '#0c0828', 'stroke-width': 2 })); });
  const labels = [['Linguagens', 130, 14, 'middle'], ['Humanas', 252, 134, 'end'], ['Matemática', 130, 252, 'middle'], ['Natureza', 8, 134, 'start']];
  labels.forEach(([t, x, y, a]) => { const el = svg('text', { x, y, 'text-anchor': a, fill: '#f4f1ff', 'font-size': 12, 'font-weight': 800, 'font-family': 'Nunito, sans-serif' }); el.textContent = t; root.append(el); });
  return root;
}

export function mount(root) {
  let p = store.state.profile;
  const lvl = levelInfo(p.xp);
  const view = avatarView(p.avatar, { scale: 8, pose: 'idle' });
  const areas = areaBreakdown(p.stats);
  const mats = materiaBreakdown(p.stats);
  const rec = recommendation(p.stats);
  const acc = pct(p.correct, p.answered);
  const got = new Set(p.achievements);

  const strong = mats.slice(0, 3);
  const weak = mats.length > 3 ? mats.slice(-3).reverse() : mats.slice().reverse().filter((m) => m.percent < 70).slice(0, 3);
  const matList = (list, empty) => list.length
    ? h('div', { class: 'rank-list' }, list.map((m) => h('div', { class: 'mat-row' }, h('span', null, m.materia), h('div', { class: 'bar mint' }, h('i', { style: { width: `${m.percent}%` } })), h('span', null, `${m.percent}%`))))
    : h('p', { class: 'hint' }, empty);

  const page = h('div', { class: 'inner' }, h('div', { class: 'inner-wrap' },
    h('header', { class: 'inner-head' },
      h('a', { class: 'btn btn-ghost btn-sm', href: '#/world' }, '← Mundo'),
      h('h1', null, 'Meu perfil'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { await logout(); navigate('/', { replace: true }); } }, 'Sair')),

    h('section', { class: 'panel pf-hero' },
      h('div', { class: 'pf-stage' }, view.el),
      h('div', { class: 'pf-info' },
        h('div', { class: 'pf-name' }, p.username),
        h('div', { class: 'pf-level' }, `Nível ${lvl.level} · ${lvl.title}`),
        h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': Math.round(lvl.progress * 100), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Progresso de nível' }, h('i', { style: { width: '0%' } })),
        h('div', { class: 'pf-xp-text' }, h('span', null, `${fmtNum(p.xp)} XP`), h('span', null, lvl.max ? 'Nível máximo!' : `faltam ${fmtNum(lvl.nextXp - p.xp)} XP para ${lvl.nextTitle}`)),
        h('div', { class: 'pf-actions' },
          h('span', { class: 'chip yellow' }, `🪙 ${fmtNum(p.coins)} moedas`),
          h('span', { class: 'chip pink' }, `🔥 ${p.streak} dia(s) seguidos`),
          h('a', { class: 'btn btn-pink btn-sm', href: '#/create' }, '🎨 Editar personagem')))),

    h('section', { class: 'stat-grid', 'aria-label': 'Estatísticas' },
      stat('y', 'Respondidas', fmtNum(p.answered)), stat('m', 'Acertadas', fmtNum(p.correct)),
      stat('s', 'Aproveitamento', `${acc}%`), stat('o', 'Simulados', fmtNum(p.simulados)),
      stat('', 'Melhor sequência', `${p.bestStreak} d`)),

    h('div', { class: 'pf-cols' },
      h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, '📊 Desempenho por área'),
        areas.some((a) => a.hasData) ? radar(areas) : h('p', { class: 'hint' }, 'Responda questões para ver seu radar de desempenho.'),
        h('div', { class: 'rank-list', style: { marginTop: '12px' } }, areas.map((a) => h('div', { class: 'mat-row' },
          h('span', null, `${a.icone} ${a.nome}`), h('div', { class: 'bar mint' }, h('i', { style: { width: `${a.percent}%` } })), h('span', null, a.hasData ? `${a.percent}%` : '—'))))),
      h('div', { style: { display: 'grid', gap: '18px', alignContent: 'start' } },
        h('section', { class: 'panel rec-card' }, h('h2', { class: 'panel-title' }, '🎯 Recomendação'),
          h('p', null, rec ? rec.message : 'Ainda não tenho dados suficientes. Responda algumas questões e eu digo onde você pode melhorar!'),
          h('button', { class: 'btn btn-yellow', type: 'button', onclick: () => startRecommended() }, h('span', { class: 'emoji' }, '📚'), 'Estudar agora')),
        h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, '💪 Pontos fortes'), matList(strong, 'Sem dados ainda.')),
        h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, '🧗 Para melhorar'), matList(weak, 'Nada crítico por enquanto — bom sinal!')))),

    h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, `🏆 Conquistas (${got.size}/${ACHIEVEMENTS.length})`),
      h('div', { class: 'ach-grid' }, ACHIEVEMENTS.map((a) => h('div', { class: `ach${got.has(a.id) ? '' : ' locked'}` },
        h('span', { class: 'ico' }, got.has(a.id) ? a.icone : '🔒'), h('div', null, h('b', null, a.nome), h('small', null, a.descricao)))))),
  ));

  root.append(page);
  requestAnimationFrame(() => { page.querySelector('.pf-info .bar > i').style.width = `${Math.round(lvl.progress * 100)}%`; });
  refreshProfile().catch(() => {}); // sincroniza em segundo plano
}

function stat(cls, label, value) {
  return h('div', { class: `stat ${cls}` }, h('small', null, label), h('b', null, value));
}
