// Gerenciar mundos privados: criar o meu, convidar amigos, remover, excluir; aceitar convites e entrar em mundos de amigos.
// Cada componente recebe `api` (padrão: services/social.js) para poder ser testado sem banco.
import { h, fill } from './dom.js';
import { modal, toast, confirmDialog } from './ui.js';
import { portrait } from './avatar-view.js';
import * as social from '../services/social.js';

const MAX = social.WORLD_MAX_PLAYERS;      // 4 jogadores no total
const MAX_GUESTS = social.WORLD_MAX_GUESTS; // dono + 3 convidados

function runner() {
  return async (btn, fn) => {
    if (btn.disabled) return;
    btn.disabled = true;
    try { await fn(); } catch (err) { toast(err.message || 'Algo deu errado.', 4800, 'bad'); } finally { btn.disabled = false; }
  };
}
const run = runner();
const button = (label, cls, fn) => { const b = h('button', { class: `btn btn-sm ${cls}`, type: 'button' }, label); b.addEventListener('click', () => run(b, fn)); return b; };

const dot = (online) => h('span', { class: `wm-dot${online ? ' on' : ''}`, title: online ? 'no mundo agora' : 'fora do mundo', 'aria-label': online ? 'no mundo agora' : 'fora do mundo' });

function slot({ user, status, extra, cls = '' }) {
  return h('div', { class: `wm-slot ${cls}` },
    portrait(user.avatar, 2),
    h('div', { class: 'wm-who' }, h('b', null, user.username), h('small', null, status)),
    extra || null);
}
const emptySlot = () => h('div', { class: 'wm-slot wm-free' }, h('span', { class: 'wm-plus', 'aria-hidden': 'true' }, '＋'), h('div', { class: 'wm-who' }, h('b', null, 'Vaga livre'), h('small', null, 'convide um amigo')));

/** Formulário para quem ainda não tem mundo: explica o que é, mostra as 4 vagas e pede só o nome. */
export function createWorldForm({ api = social, username = '', avatar = {}, onCreated }) {
  const input = h('input', { class: 'input wm-input', id: 'wm-name', type: 'text', maxLength: 30, placeholder: `Mundo de ${username || 'você'}`, autocomplete: 'off' });
  const count = h('span', { class: 'wm-count', 'aria-hidden': 'true' }, '0/30');
  input.addEventListener('input', () => { count.textContent = `${input.value.length}/30`; });
  const go = button('✨ Criar meu mundo', 'btn-yellow btn-lg wm-go', async () => {
    await api.createWorld(input.value.trim() || null);
    toast('🌍 Seu mundo foi criado! Agora convide seus amigos.');
    await onCreated?.();
  });
  go.classList.remove('btn-sm'); // botão principal em tamanho grande
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  const perks = [
    ['🔒', 'Só vocês', 'entra quem você convidar'],
    ['👥', `Até ${MAX} jogadores`, `você + ${MAX_GUESTS} amigos`],
    ['💬', 'Chat e mapa privados', 'sem desconhecidos'],
  ];
  return h('article', { class: 'wm-card wm-new wm-hero' },
    h('div', { class: 'wm-hero-text' },
      h('div', { class: 'wm-badge', 'aria-hidden': 'true' }, '🌍'),
      h('h3', null, 'Crie o seu mundo'),
      h('p', { class: 'wm-lead' }, 'Uma sala só sua para estudar e conversar com os amigos que você convidar.'),
      h('ul', { class: 'wm-perks' }, perks.map(([icon, title, desc]) =>
        h('li', null, h('span', { class: 'wm-perk-i', 'aria-hidden': 'true' }, icon), h('div', null, h('b', null, title), h('small', null, desc)))))),
    h('div', { class: 'wm-hero-form' },
      h('label', { class: 'wm-label', for: 'wm-name' }, 'Dê um nome ao seu mundo'),
      h('div', { class: 'wm-input-wrap' }, input, count),
      go,
      h('p', { class: 'wm-hint' }, 'Cada pessoa pode criar um único mundo. Dá para mudar o nome depois.'),
      h('div', { class: 'wm-preview' },
        h('span', { class: 'wm-preview-label' }, 'Como vai ficar'),
        h('div', { class: 'wm-preview-slots', 'aria-hidden': 'true' },
          h('div', { class: 'wm-mini owner' }, portrait(avatar, 3), h('b', null, username || 'Você')),
          [1, 2, 3].map(() => h('div', { class: 'wm-mini wm-free' }, h('span', { class: 'wm-plus' }, '＋'), h('b', null, 'amigo')))))));
}

/** Cartão do MEU mundo: vagas, convites, entrar, convidar, renomear e excluir. */
export function myWorldCard(w, { api = social, reload, onEnter }) {
  const guests = w.members.filter((m) => m.role === 'guest').length;
  const left = Math.max(0, MAX_GUESTS - guests - w.invites.length);
  const slots = [
    ...w.members.map((m) => slot({
      user: m, cls: m.role === 'owner' ? 'owner' : '',
      status: m.role === 'owner' ? '⭐ dono' : 'convidado',
      extra: h('div', { class: 'wm-side' }, dot(m.online),
        m.role === 'guest' ? button('✖', 'btn-ghost', async () => {
          if (await confirmDialog({ title: `Remover ${m.username}?`, message: 'Essa pessoa deixa de ter acesso ao seu mundo (você pode convidá-la de novo depois).', yes: 'Remover', danger: true })) {
            await api.kickFromWorld(m.userId); toast(`${m.username} foi removido do seu mundo.`); await reload();
          }
        }) : null),
    })),
    ...w.invites.map((i) => slot({
      user: i, cls: 'pending', status: 'convite enviado…',
      extra: h('div', { class: 'wm-side' }, button('Cancelar', 'btn-ghost', async () => { await api.cancelWorldInvite(i.id); await reload(); })),
    })),
  ];
  while (slots.length < MAX) slots.push(emptySlot());

  // ── convidar ──
  const invitePanel = h('div', { class: 'wm-invite', hidden: true });
  async function openInvite() {
    invitePanel.hidden = !invitePanel.hidden;
    if (invitePanel.hidden) return;
    fill(invitePanel, h('p', { class: 'pl-note' }, 'Carregando amigos…'));
    try {
      const taken = new Set([...w.members.map((m) => m.userId), ...w.invites.map((i) => i.userId)]);
      const friends = (await api.listFriends()).filter((f) => !taken.has(f.userId));
      const input = h('input', { class: 'input', type: 'text', maxLength: 20, placeholder: 'ou digite o usuário de um amigo', 'aria-label': 'Usuário do amigo', autocomplete: 'off', autocapitalize: 'off' });
      const send = button('Convidar', 'btn-yellow', async () => {
        const name = input.value.trim();
        if (!name) return;
        const r = await api.inviteToWorld(name);
        toast(`Convite enviado para ${r.username}! ✉️`);
        await reload();
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send.click(); });
      fill(invitePanel,
        left === 0 ? h('p', { class: 'pl-note' }, 'Seu mundo está completo (4 jogadores). Remova alguém para convidar outra pessoa.') : null,
        friends.length
          ? h('div', { class: 'pl-list' }, friends.map((f) => h('div', { class: 'pl-row' },
            h('div', { class: 'pl-open' }, portrait(f.avatar, 2), h('span', { class: 'pl-main' }, h('b', null, f.username), h('small', null, f.online ? '🟢 online' : '⚪ offline'))),
            h('div', { class: 'pl-actions' }, button('Convidar', 'btn-yellow', async () => {
              const r = await api.inviteToWorld(f.username);
              toast(`Convite enviado para ${r.username}! ✉️`);
              await reload();
            })))))
          : h('p', { class: 'pl-note' }, 'Você ainda não tem amigos para convidar. Adicione um amigo pelo usuário dele (botão 👥 Amigos) — só amigos podem ser convidados.'),
        h('div', { class: 'pl-add' }, input, send));
    } catch (err) { fill(invitePanel, h('p', { class: 'pl-note' }, err.message)); }
  }

  // ── renomear ──
  const renameRow = h('div', { class: 'pl-add', hidden: true });
  const nameInput = h('input', { class: 'input', type: 'text', maxLength: 30, value: w.nome, 'aria-label': 'Novo nome do mundo' });
  renameRow.append(nameInput, button('Salvar nome', 'btn-mint', async () => { await api.renameMyWorld(nameInput.value.trim()); toast('Nome atualizado!'); await reload(); }));

  return h('article', { class: 'wm-card mine' },
    h('header', { class: 'wm-head' },
      h('div', null, h('h3', null, `🌍 ${w.nome}`), h('p', { class: 'pl-note' }, `${w.members.length}/${MAX} jogadores${w.invites.length ? ` · ${w.invites.length} convite(s) pendente(s)` : ''} · ${left > 0 ? `dá para convidar mais ${left}` : 'mundo completo'}`)),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': 'Renomear o mundo', title: 'Renomear', onclick: () => { renameRow.hidden = !renameRow.hidden; if (!renameRow.hidden) nameInput.focus(); } }, '✏️')),
    renameRow,
    h('div', { class: 'wm-slots' }, slots),
    h('div', { class: 'pl-actions wrap' },
      onEnter ? button('🎮 Entrar no meu mundo', 'btn-yellow', async () => onEnter(w)) : null,
      button('➕ Convidar amigo', 'btn-mint', openInvite),
      button('🗑️ Excluir mundo', 'btn-ghost', async () => {
        if (await confirmDialog({ title: 'Excluir o seu mundo?', message: 'Todos que estão dentro saem agora, os convites somem e não dá para desfazer. Você poderá criar um mundo novo depois.', yes: 'Excluir', danger: true })) {
          await api.deleteMyWorld(); toast('Seu mundo foi excluído.'); await reload();
        }
      })),
    invitePanel);
}

/** Cartão de um mundo de amigo em que fui aceito. */
export function guestWorldCard(w, { api = social, reload, onEnter }) {
  return h('article', { class: 'wm-card guest' },
    h('header', { class: 'wm-head' }, h('div', null, h('h3', null, `🌍 ${w.nome}`), h('p', { class: 'pl-note' }, `de ${w.owner.username} · ${w.members.length}/${MAX} jogadores · ${w.members.filter((m) => m.online).length} no mundo agora`))),
    h('div', { class: 'wm-slots compact' }, w.members.map((m) => slot({ user: m, cls: m.role === 'owner' ? 'owner' : '', status: m.role === 'owner' ? '⭐ dono' : 'convidado', extra: h('div', { class: 'wm-side' }, dot(m.online)) }))),
    h('div', { class: 'pl-actions wrap' },
      onEnter ? button('🎮 Entrar', 'btn-yellow', async () => onEnter(w)) : null,
      button('Sair deste mundo', 'btn-ghost', async () => {
        if (await confirmDialog({ title: `Sair de ${w.nome}?`, message: 'Você deixa de ter acesso. O dono pode convidar você de novo.', yes: 'Sair', danger: true })) {
          await api.leaveWorld(w.id); toast('Você saiu do mundo.'); await reload();
        }
      })));
}

/** Convite recebido. */
export function inviteCard(inv, { api = social, reload }) {
  return h('article', { class: 'wm-card invite' },
    h('div', { class: 'wm-slot' }, portrait(inv.ownerAvatar, 2),
      h('div', { class: 'wm-who' }, h('b', null, `${inv.ownerUsername} convidou você`), h('small', null, `para o mundo “${inv.worldNome}”`))),
    h('div', { class: 'pl-actions wrap' },
      button('✅ Aceitar', 'btn-mint', async () => { await api.respondWorldInvite(inv.id, true); toast(`Agora você pode entrar em ${inv.worldNome}! 🌍`); await reload(); }),
      button('Recusar', 'btn-ghost', async () => { await api.respondWorldInvite(inv.id, false); await reload(); })));
}

/** Janela "Meu mundo" para abrir de dentro do jogo (dono gerencia sem sair do mapa). */
export async function openMyWorldModal({ api = social, username = '', avatar = {} } = {}) {
  const body = h('div', null, h('p', { class: 'pl-empty' }, 'Carregando…'));
  const m = modal({ title: 'Meu mundo', wide: true, body });
  async function reload() {
    try {
      const mine = (await api.myWorlds()).find((w) => w.isOwner);
      fill(body, mine ? myWorldCard(mine, { api, reload }) : createWorldForm({ api, username, avatar, onCreated: reload }));
    } catch (err) { fill(body, h('p', { class: 'pl-empty' }, err.message)); }
  }
  await reload();
  return m;
}
