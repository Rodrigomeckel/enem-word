// Criação/edição do personagem, com pré-visualização em tempo real.
import { h } from '../components/dom.js';
import { avatarView } from '../components/avatar-view.js';
import { navigate } from '../router.js';
import { store } from '../store.js';
import { saveAvatar } from '../services/session.js';
import { toast, withBusy } from '../components/ui.js';
import { sfx } from '../services/sfx.js';
import {
  BODIES, HAIR_STYLES, TOPS, BOTTOMS, ACCESSORIES, SKIN_TONES, HAIR_COLORS, CLOTH_COLORS,
  sanitizeAvatar, randomAvatar, PREMIUM_ACCESSORIES, isPremiumAccessory,
} from '../data/avatar-parts.js';
import { shopItem } from '../data/shop-items.js';

const POSES = [
  ['idle', 'Parado'], ['walk', 'Andando'], ['interact', 'Interagindo'],
  ['cheer', 'Comemorando'], ['sad', 'Triste'], ['study', 'Estudando'],
];
const DIRS = ['down', 'right', 'up', 'left'];
const TABS = [['body', '🧍 Corpo'], ['hair', '💇 Cabelo'], ['clothes', '👕 Roupas'], ['acc', '🎧 Acessórios']];

export function mount(root, { query }) {
  const profile = store.state.profile;
  const first = query.first === '1';
  const next = query.next && query.next.startsWith('/') ? query.next : '/world';
  let a = sanitizeAvatar(profile.avatar);
  // peças da Lojinha que esta conta já comprou (as outras nem aparecem aqui)
  const boughtAccessories = () => PREMIUM_ACCESSORIES.filter((o) => (profile.inventory || []).some((id) => shopItem(id)?.acc === o.id));
  let dir = 'down';
  let pose = 'idle';
  let tab = 'body';

  const small = window.matchMedia('(max-width: 760px)').matches;
  const view = avatarView(a, { scale: small ? 9 : 14, pose, dir, label: 'Pré-visualização do personagem' });
  const controls = h('div', { class: 'create-controls-body' });
  const poseBox = h('div', { class: 'chips', role: 'group', 'aria-label': 'Animação' });

  const set = (patch) => { a = sanitizeAvatar({ ...a, ...patch }); view.set(a); drawControls(); };

  const swatches = (colors, key, label) => h('div', { class: 'swatches', role: 'group', 'aria-label': label },
    colors.map((c, i) => h('button', {
      type: 'button', class: `swatch${a[key] === i ? ' on' : ''}`, style: { background: c },
      'aria-label': `${label} ${i + 1}`, 'aria-pressed': String(a[key] === i),
      onclick: () => set({ [key]: i }),
    })));

  const options = (list, key, label) => h('div', { class: 'chips', role: 'group', 'aria-label': label },
    list.map((o) => h('button', {
      type: 'button', class: `chip-btn${a[key] === o.id ? ' on' : ''}`, 'aria-pressed': String(a[key] === o.id),
      onclick: () => set({ [key]: o.id }),
    }, o.nome)));

  const section = (title, ...kids) => h('section', { class: 'create-sec' }, h('h3', { class: 'label' }, title), ...kids);

  function drawControls() {
    const body = {
      body: [
        section('Corpo', options(BODIES, 'body', 'Corpo')),
        section('Tom de pele', swatches(SKIN_TONES, 'skin', 'Tom de pele')),
      ],
      hair: [
        section('Estilo', options(HAIR_STYLES, 'hair', 'Estilo de cabelo')),
        section('Cor do cabelo', swatches(HAIR_COLORS, 'hairColor', 'Cor do cabelo')),
      ],
      clothes: [
        section('Parte de cima', options(TOPS, 'top', 'Parte de cima')),
        section('Cor da parte de cima', swatches(CLOTH_COLORS, 'topColor', 'Cor da roupa')),
        section('Parte de baixo', options(BOTTOMS, 'bottom', 'Parte de baixo')),
        section('Cor da parte de baixo', swatches(CLOTH_COLORS, 'bottomColor', 'Cor da roupa de baixo')),
      ],
      acc: [
        section('Acessórios', h('div', null,
          h('div', { class: 'chips', role: 'group', 'aria-label': 'Acessórios' },
            [...ACCESSORIES, ...boughtAccessories()].map((o) => {
              const on = a.accessories.includes(o.id);
              return h('button', {
                type: 'button', class: `chip-btn${on ? ' on' : ''}`, 'aria-pressed': String(on),
                onclick: () => set({ accessories: on ? a.accessories.filter((x) => x !== o.id) : [...a.accessories, o.id] }),
              }, isPremiumAccessory(o.id) ? `🛍️ ${o.nome}` : o.nome);
            })),
          h('p', { class: 'pl-note', style: { marginTop: '10px' } }, boughtAccessories().length ? '🛍️ = comprado na Lojinha. Tem mais lá!' : 'Quer mais? Compre acessórios novos na Lojinha do mundo com as suas moedas. 🛍️'))),
        section('Cor dos acessórios', swatches(CLOTH_COLORS, 'accColor', 'Cor do acessório')),
      ],
    }[tab];
    controls.replaceChildren(...body);

    tabsEl.replaceChildren(...TABS.map(([id, label]) => h('button', {
      type: 'button', role: 'tab', class: `tab${tab === id ? ' on' : ''}`, 'aria-selected': String(tab === id),
      onclick: () => { tab = id; drawControls(); },
    }, label)));

    poseBox.replaceChildren(...POSES.map(([id, label]) => h('button', {
      type: 'button', class: `chip-btn${pose === id ? ' on' : ''}`, 'aria-pressed': String(pose === id),
      onclick: () => { pose = id; view.set(null, { pose }); drawControls(); },
    }, label)));
  }

  const tabsEl = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Categorias de personalização' });

  const turn = (d) => {
    dir = DIRS[(DIRS.indexOf(dir) + d + 4) % 4];
    view.set(null, { dir });
  };

  const saveBtn = h('button', {
    class: 'btn btn-yellow btn-lg', type: 'button',
    onclick: () => withBusy(saveBtn, async () => {
      try {
        await saveAvatar(a);
        sfx.reward();
        toast(first ? 'Personagem criado! Bem-vindo ao mundo! 🌎' : 'Visual salvo! ✨', 3500, 'good');
        navigate(first ? next : '/profile', { replace: true });
      } catch (err) { toast(`Não foi possível salvar: ${err.message}`, 5000, 'bad'); }
    }),
  }, h('span', { class: 'emoji' }, '💾'), first ? 'Entrar no mundo' : 'Salvar');

  const page = h('div', { class: 'create' },
    h('header', { class: 'create-head' },
      h('a', { class: 'btn btn-ghost btn-sm', href: first ? '#/' : '#/profile' }, '← Voltar'),
      h('h1', { class: 'panel-title', style: { margin: 0 } }, first ? 'Crie seu personagem' : 'Meu personagem')),
    h('div', { class: 'create-grid' },
      h('section', { class: 'panel create-stage', 'aria-label': 'Pré-visualização' },
        h('div', { class: 'stage-spot' }, h('div', { class: 'stage-floor' }), view.el),
        h('div', { class: 'stage-name' }, profile.username),
        h('div', { class: 'stage-turn' },
          h('button', { class: 'btn btn-ghost btn-icon', type: 'button', 'aria-label': 'Girar para a esquerda', onclick: () => turn(-1) }, '◀'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { a = randomAvatar(); view.set(a); drawControls(); sfx.reward(); } }, '🎲 Aleatório'),
          h('button', { class: 'btn btn-ghost btn-icon', type: 'button', 'aria-label': 'Girar para a direita', onclick: () => turn(1) }, '▶')),
        poseBox),
      h('section', { class: 'panel create-controls', 'aria-label': 'Personalização' },
        tabsEl, controls,
        h('div', { class: 'create-save' }, saveBtn))),
  );
  root.append(page);
  drawControls();
}
