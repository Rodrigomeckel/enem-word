// Tela inicial: o mundo ao fundo + logo + menu principal.
import { openSupport, supportAvailable } from '../services/support.js';
import { h } from '../components/dom.js';
import { createBackdrop } from '../components/backdrop.js';
import { portrait } from '../components/avatar-view.js';
import { navigate } from '../router.js';
import { store } from '../store.js';
import { levelInfo } from '../data/levels.js';
import { APP } from '../config.js';
import { updateSettings, logout } from '../services/session.js';
import { sfx } from '../services/sfx.js';

export function mount(root) {
  const backdrop = createBackdrop({ zoom: 2.5 });

  const go = (to) => {
    if (store.state.user) navigate(to);
    else navigate(`/auth?next=${encodeURIComponent(to)}`);
  };

  const menu = [
    { cls: 'btn-yellow btn-lg', icon: '🎮', label: 'Entrar no mundo', to: '/lobby' },
    { cls: 'btn-mint', icon: '📝', label: 'Fazer um simulado', to: '/world?open=setup' },
    { cls: 'btn-sky', icon: '📚', label: 'Estudar', to: '/bank' },
    { cls: 'btn-orange', icon: '🏆', label: 'Ranking', to: '/ranking', open: true },
    { cls: 'btn-pink', icon: '👤', label: 'Meu personagem', to: '/create' },
    ...(store.state.user && supportAvailable() ? [{ cls: 'btn-ghost', icon: '🛟', label: 'Suporte', support: true }] : []),
  ];

  const soundBtn = h('button', {
    class: 'btn btn-ghost btn-icon home-sound', type: 'button', 'aria-pressed': String(store.state.settings.sound),
    'aria-label': 'Som', title: 'Ligar/desligar som',
    onclick: () => {
      const on = !store.state.settings.sound;
      updateSettings({ sound: on });
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.textContent = on ? '🔊' : '🔇';
      if (on) sfx.click();
    },
  }, store.state.settings.sound ? '🔊' : '🔇');

  const p = store.state.profile;
  const lvl = p && levelInfo(p.xp);
  const user = p && h('div', { class: 'home-user' },
    portrait(p.avatar, 3),
    h('div', null, h('b', null, p.username), h('small', null, `Nível ${lvl.level} · ${lvl.title}`)),
    h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { await logout(); navigate('/', { replace: true }); } }, 'Sair'));

  const view = h('div', { class: 'home' },
    backdrop.el,
    h('div', { class: 'home-top' }, user || h('span'), soundBtn),
    h('div', { class: 'home-center' },
      h('div', { class: 'logo', 'aria-label': APP.name },
        h('span', { class: 'logo-cap', 'aria-hidden': 'true' }, '🎓'),
        h('h1', null, h('span', { class: 'logo-a' }, 'ENEM'), h('span', { class: 'logo-b' }, 'WORLD'))),
      h('p', { class: 'tagline' }, APP.tagline),
      h('nav', { class: 'home-menu', 'aria-label': 'Menu principal' },
        menu.map((m) => h('button', { class: `btn ${m.cls}`, type: 'button', onclick: () => (m.support ? openSupport() : m.open ? navigate(m.to) : go(m.to)) },
          h('span', { class: 'emoji', 'aria-hidden': 'true' }, m.icon), m.label))),
    ),
    h('footer', { class: 'home-foot' },
      h('span', null, 'Questões criadas para treinamento — não são provas oficiais do ENEM.'),
      h('span', null, `v${APP.version}`)),
  );
  root.append(view);
  return () => backdrop.stop();
}
