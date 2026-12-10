// Lobby: escolha seu mundo antes de entrar no mapa. Mundos são privados (você + até 3 amigos).
// Com o modo local (sem Supabase) não há multiplayer: vai direto ao mapa.
import { h, fill } from '../components/dom.js';
import { navigate } from '../router.js';
import { store } from '../store.js';
import { toast } from '../components/ui.js';
import { createWorldForm, myWorldCard, guestWorldCard, inviteCard, openFriendsPanel } from '../components/world-manager.js';
import { selectWorld, clearWorld } from '../services/world-session.js';
import { refreshInvites } from '../services/invites.js';
import * as social from '../services/social.js';

export function mount(root, { api = social } = {}) {
  if (store.state.backendKind !== 'supabase') { navigate('/world', { replace: true }); return undefined; }

  const body = h('div', { class: 'lobby-body' }, h('p', { class: 'pl-empty' }, 'Carregando seus mundos…'));
  let poll = null;
  let unsubTick = null;
  let dead = false;
  let seq = 0;

  const enter = (w) => {
    selectWorld({ id: w.id, nome: w.nome, owner: w.owner.username, isOwner: w.isOwner });
    navigate('/world');
  };

  async function load(silent = false) {
    const my = ++seq;
    if (!silent) fill(body, h('p', { class: 'pl-empty' }, 'Carregando seus mundos…'));
    try {
      const [worlds, invites] = await Promise.all([api.myWorlds(), api.myWorldInvites()]);
      if (dead || my !== seq) return;
      store.set({ worldInvites: invites.length });
      render(worlds, invites);
    } catch (err) {
      if (dead || my !== seq) return;
      fill(body, h('div', { class: 'pl-empty' }, h('p', null, err.message), h('button', { class: 'btn btn-yellow btn-sm', type: 'button', onclick: () => load() }, 'Tentar de novo')));
    }
  }
  const reload = async () => { await load(true); refreshInvites(); };

  function render(worlds, invites) {
    const mine = worlds.find((w) => w.isOwner);
    const guest = worlds.filter((w) => !w.isOwner);
    const cur = store.state.world;
    fill(body,
      cur ? h('div', { class: 'wm-resume' },
        h('span', null, `Você estava em “${cur.nome}”.`),
        h('div', { class: 'wm-resume-btns' },
          h('button', { class: 'btn btn-mint btn-sm', type: 'button', onclick: () => navigate('/world') }, 'Continuar'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { await api.leave?.(); clearWorld(); toast('Você saiu do mundo.'); load(true); } }, 'Sair do mundo'))) : null,
      invites.length ? h('section', null, h('h2', { class: 'pl-h' }, `✉️ Convites recebidos (${invites.length})`), h('div', { class: 'wm-list' }, invites.map((i) => inviteCard(i, { api, reload, inWorld: !!store.state.inWorld })))) : null,
      h('section', null, h('h2', { class: 'pl-h' }, 'Meu mundo'),
        mine ? myWorldCard(mine, { api, reload, onEnter: enter }) : createWorldForm({ api, username: store.state.profile?.username, avatar: store.state.profile?.avatar, onCreated: reload })),
      guest.length ? h('section', null, h('h2', { class: 'pl-h' }, 'Mundos de amigos'), h('div', { class: 'wm-list' }, guest.map((w) => guestWorldCard(w, { api, reload, onEnter: enter })))) : null,
      h('p', { class: 'pl-note wm-foot' }, 'Cada mundo é privado e comporta até 4 jogadores. Só você e quem você convidar entram, veem e conversam por lá.'));
  }

  const solo = () => { clearWorld(); navigate('/world'); };
  const page = h('div', { class: 'inner' }, h('div', { class: 'inner-wrap wm-wrap' },
    h('header', { class: 'inner-head' },
      h('a', { class: 'btn btn-ghost btn-sm', href: '#/' }, '← Início'),
      h('h1', null, '🌍 Escolha seu mundo'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: openFriendsPanel }, '👥 Amigos')),
    body,
    h('div', { class: 'wm-solo' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: solo }, '🚶 Explorar sozinho (sem multiplayer)'))));
  root.append(page);

  load();
  poll = setInterval(() => load(true), 8000);
  // convite novo (ou cancelado) → a lista se atualiza na hora, sem esperar o ciclo
  unsubTick = store.subscribe((_s, patch) => { if ('inviteTick' in patch) load(true); });
  return () => { dead = true; clearInterval(poll); unsubTick?.(); };
}
