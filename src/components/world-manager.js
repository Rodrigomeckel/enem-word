// Mundos privados: criar o meu, convidar amigos (cadeiras clicáveis), aceitar convites e entrar em mundos de amigos.
// Cada componente recebe `api` (padrão: services/social.js) para poder ser testado sem banco.
import { h, fill } from './dom.js';
import { modal, toast, confirmDialog } from './ui.js';
import { portrait } from './avatar-view.js';
import { openPlayersPanel } from './online-panel.js';
import { clearWorld } from '../services/world-session.js';
import * as social from '../services/social.js';

const MAX = social.WORLD_MAX_PLAYERS;      // 4 jogadores no total
const MAX_GUESTS = social.WORLD_MAX_GUESTS; // dono + 3 convidados

/** Dependências "vazias" para o painel de jogadores funcionar fora do mapa (só amigos/pedidos/bloqueios). */
export const lobbyDeps = () => ({
  presence: { enabled: false, peers: new Map(), invisible: false, blockLocal() {}, unblockLocal() {}, async setInvisible() {}, diag: () => ({}) },
  engine: { world: { rooms: [] }, walkToTile() {} },
});
export const openFriendsPanel = () => openPlayersPanel({ ...lobbyDeps(), lobby: true, title: 'Amigos', start: { tab: 'friends' } });

async function run(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  try { await fn(); } catch (err) { toast(err.message || 'Algo deu errado.', 4800, 'bad'); } finally { btn.disabled = false; }
}
/** Botão com tratamento de erro; `big` = tamanho grande (fácil de tocar no celular). */
function button(label, cls, fn, { big = false } = {}) {
  const b = h('button', { class: `btn ${big ? 'btn-lg wm-big' : 'btn-sm'} ${cls}`, type: 'button' }, label);
  b.addEventListener('click', () => run(b, fn));
  return b;
}

const dot = (online) => h('span', { class: `wm-dot${online ? ' on' : ''}`, title: online ? 'no mundo agora' : 'fora do mundo', 'aria-label': online ? 'no mundo agora' : 'fora do mundo' });
const chip = (text, cls = '') => h('span', { class: `wm-chip ${cls}` }, text);

/** Uma "cadeira" do mundo: avatar grande, nome e estado. */
function seat({ user, label, cls = '', corner = null, online = null }) {
  return h('div', { class: `wm-seat ${cls}` },
    corner,
    h('div', { class: 'wm-seat-av' }, portrait(user.avatar, 3), online === null ? null : dot(online)),
    h('b', null, user.username),
    h('small', null, label));
}
const seatFree = (onClick, hint = 'toque para convidar') => h('button', { class: 'wm-seat wm-free', type: 'button', onclick: onClick, 'aria-label': 'Vaga livre: convidar um amigo' },
  h('span', { class: 'wm-plus', 'aria-hidden': 'true' }, '＋'), h('b', null, 'Vaga livre'), h('small', null, hint));
const cornerX = (label, fn) => { const b = h('button', { class: 'wm-x', type: 'button', 'aria-label': label, title: label }, '✕'); b.addEventListener('click', () => run(b, fn)); return b; };

/** Formulário para quem ainda não tem mundo: explica o que é, mostra as 4 vagas e pede só o nome. */
export function createWorldForm({ api = social, username = '', avatar = {}, onCreated }) {
  const input = h('input', { class: 'input wm-input', id: 'wm-name', type: 'text', maxLength: 30, placeholder: `Mundo de ${username || 'você'}`, autocomplete: 'off' });
  const count = h('span', { class: 'wm-count', 'aria-hidden': 'true' }, '0/30');
  input.addEventListener('input', () => { count.textContent = `${input.value.length}/30`; });
  const go = button('✨ Criar meu mundo', 'btn-yellow wm-go', async () => {
    await api.createWorld(input.value.trim() || null);
    toast('🌍 Seu mundo foi criado! Agora convide seus amigos.');
    await onCreated?.();
  }, { big: true });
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

// ───────────────────────── convidar amigo (janela própria, botões grandes) ─────────────────────────
export function openInviteModal({ world: w, api = social, reload }) {
  const guests = w.members.filter((m) => m.role === 'guest').length;
  let left = Math.max(0, MAX_GUESTS - guests - w.invites.length);
  const sent = new Set();
  let friends = null;
  let loadError = null;
  const body = h('div', { class: 'wm-im' });
  const m = modal({ title: 'Convidar amigo', body });

  const dots = () => h('div', { class: 'wm-dots', role: 'img', 'aria-label': `${left} vagas livres de ${MAX_GUESTS}` },
    Array.from({ length: MAX_GUESTS }, (_, i) => h('span', { class: `wm-dotv${i < MAX_GUESTS - left ? ' used' : ''}` })),
    h('b', null, left > 0 ? `${left} ${left === 1 ? 'vaga livre' : 'vagas livres'}` : 'Mundo completo'));

  async function invite(username, userId) {
    const r = await api.inviteToWorld(username);
    if (userId) sent.add(userId);
    left = Math.max(0, left - 1);
    toast(`✉️ Convite enviado para ${r.username}! Ele(a) recebe um aviso na tela.`, 4200);
    draw();
    reload?.();
  }

  function draw() {
    const input = h('input', { class: 'input wm-input', type: 'text', maxLength: 20, placeholder: 'Usuário do amigo', 'aria-label': 'Usuário do amigo', autocomplete: 'off', autocapitalize: 'off' });
    const send = button('Convidar', 'btn-yellow', async () => { const n = input.value.trim(); if (n) { await invite(n); input.value = ''; } });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send.click(); });
    send.disabled = left === 0;

    const rows = (friends || []).map((f) => {
      const done = sent.has(f.userId);
      const act = done ? h('button', { class: 'btn btn-ghost wm-big', type: 'button', disabled: true }, '✉️ Enviado')
        : left === 0 ? h('button', { class: 'btn btn-ghost wm-big', type: 'button', disabled: true }, 'Sem vagas')
          : button('Convidar', 'btn-mint', () => invite(f.username, f.userId), { big: true });
      return h('div', { class: `wm-frow${done ? ' sent' : ''}` }, portrait(f.avatar, 3),
        h('div', { class: 'wm-who' }, h('b', null, f.username), h('small', null, f.online ? '🟢 online agora' : '⚪ offline')), act);
    });

    fill(body,
      h('p', { class: 'wm-im-intro' }, `Quem você convidar recebe um aviso na tela e escolhe entrar em “${w.nome}”. Só amigos podem ser convidados.`),
      dots(),
      friends === null && !loadError ? h('p', { class: 'pl-empty' }, 'Carregando seus amigos…') : null,
      loadError ? h('p', { class: 'pl-empty' }, loadError) : null,
      rows.length ? h('div', { class: 'wm-flist' }, rows) : null,
      friends && !rows.length ? h('div', { class: 'wm-nofriends' },
        h('p', null, sent.size ? 'Todos os seus amigos já foram convidados.' : 'Você ainda não tem amigos para convidar.'),
        h('p', { class: 'pl-note' }, 'Adicione um amigo pelo usuário dele: depois que ele aceitar o pedido, volte aqui.'),
        button('👥 Adicionar amigo', 'btn-yellow', () => { m.close(); openFriendsPanel(); }, { big: true })) : null,
      h('div', { class: 'wm-by-user' }, h('label', { class: 'wm-label' }, 'Ou digite o usuário'), h('div', { class: 'wm-by-row' }, input, send)));
  }

  draw();
  (async () => {
    try {
      const taken = new Set([...w.members.map((x) => x.userId), ...w.invites.map((i) => i.userId)]);
      friends = (await api.listFriends()).filter((f) => !taken.has(f.userId));
    } catch (err) { loadError = err.message; friends = []; }
    draw();
  })();
  return m;
}

// ───────────────────────── opções do mundo (renomear / excluir) ─────────────────────────
export function openWorldOptions({ world: w, api = social, reload }) {
  const input = h('input', { class: 'input wm-input', type: 'text', maxLength: 30, value: w.nome, 'aria-label': 'Nome do mundo' });
  const body = h('div', { class: 'wm-opts' },
    h('label', { class: 'wm-label' }, 'Nome do mundo'),
    h('div', { class: 'wm-by-row' }, input, button('Salvar', 'btn-mint', async () => { await api.renameMyWorld(input.value.trim()); toast('Nome atualizado!'); m.close(); await reload?.(); })),
    h('div', { class: 'wm-danger' },
      h('b', null, 'Zona de perigo'),
      h('p', { class: 'pl-note' }, 'Excluir apaga o mundo, tira todos que estão dentro e cancela os convites. Dá para criar um novo depois.'),
      button('🗑️ Excluir meu mundo', 'btn-red', async () => {
        if (await confirmDialog({ title: 'Excluir o seu mundo?', message: 'Todos que estão dentro saem agora e não dá para desfazer.', yes: 'Excluir', danger: true })) {
          await api.deleteMyWorld(); toast('Seu mundo foi excluído.'); m.close(); await reload?.();
        }
      }, { big: true })));
  const m = modal({ title: 'Opções do mundo', body });
  return m;
}

// ───────────────────────── cartões ─────────────────────────
/** Cartão do MEU mundo: cadeiras (toque numa vaga livre para convidar), entrar, convidar, opções. */
export function myWorldCard(w, { api = social, reload, onEnter }) {
  const guests = w.members.filter((m) => m.role === 'guest').length;
  const free = Math.max(0, MAX - w.members.length - w.invites.length);
  const invite = () => openInviteModal({ world: w, api, reload });
  const seats = [
    ...w.members.map((m) => seat({
      user: m, cls: m.role === 'owner' ? 'owner' : '', online: m.online,
      label: m.role === 'owner' ? '⭐ dono' : 'convidado',
      corner: m.role === 'guest' ? cornerX(`Remover ${m.username}`, async () => {
        if (await confirmDialog({ title: `Remover ${m.username}?`, message: 'Essa pessoa deixa de ter acesso ao seu mundo (você pode convidá-la de novo depois).', yes: 'Remover', danger: true })) {
          await api.kickFromWorld(m.userId); toast(`${m.username} foi removido do seu mundo.`); await reload();
        }
      }) : null,
    })),
    ...w.invites.map((i) => seat({
      user: i, cls: 'pending', label: '✉️ aguardando…',
      corner: cornerX(`Cancelar convite de ${i.username}`, async () => { await api.cancelWorldInvite(i.id); toast('Convite cancelado.'); await reload(); }),
    })),
    ...Array.from({ length: free }, () => seatFree(invite)),
  ];
  return h('article', { class: 'wm-card wm-mine' },
    h('header', { class: 'wm-head' },
      h('div', { class: 'wm-title' }, h('span', { class: 'wm-kicker' }, 'Meu mundo'), h('h3', null, w.nome)),
      h('div', { class: 'wm-chips' }, chip(`👥 ${w.members.length}/${MAX}`), w.invites.length ? chip(`✉️ ${w.invites.length} pendente${w.invites.length > 1 ? 's' : ''}`, 'warn') : null, guests === 0 && !w.invites.length ? chip('só você por enquanto', 'soft') : null)),
    h('div', { class: 'wm-seats' }, seats),
    h('div', { class: 'wm-actions' },
      onEnter ? button('🎮 Entrar no meu mundo', 'btn-yellow wm-wide', async () => onEnter(w), { big: true }) : null,
      h('div', { class: 'wm-actions-row' },
        button('➕ Convidar', 'btn-mint', async () => invite(), { big: true }),
        button('⚙️ Opções', 'btn-ghost', async () => openWorldOptions({ world: w, api, reload }), { big: true }))));
}

/** Cartão de um mundo de amigo em que fui aceito. */
export function guestWorldCard(w, { api = social, reload, onEnter }) {
  const online = w.members.filter((m) => m.online).length;
  return h('article', { class: 'wm-card wm-guest' },
    h('header', { class: 'wm-head' },
      h('div', { class: 'wm-title' }, h('span', { class: 'wm-kicker' }, `Mundo de ${w.owner.username}`), h('h3', null, w.nome)),
      h('div', { class: 'wm-chips' }, chip(`👥 ${w.members.length}/${MAX}`), online ? chip(`🟢 ${online} no mundo`, 'ok') : chip('ninguém agora', 'soft'))),
    h('div', { class: 'wm-seats' }, w.members.map((m) => seat({ user: m, cls: m.role === 'owner' ? 'owner' : '', online: m.online, label: m.role === 'owner' ? '⭐ dono' : 'convidado' }))),
    h('div', { class: 'wm-actions' },
      onEnter ? button('🎮 Entrar neste mundo', 'btn-yellow wm-wide', async () => onEnter(w), { big: true }) : null,
      button('Sair deste mundo', 'btn-ghost wm-wide', async () => {
        if (await confirmDialog({ title: `Sair de ${w.nome}?`, message: 'Você deixa de ter acesso. O dono pode convidar você de novo.', yes: 'Sair', danger: true })) {
          await api.leaveWorld(w.id); toast('Você saiu do mundo.'); await reload();
        }
      }, { big: true })));
}

/**
 * Convite recebido, em formato de "ingresso": quem convidou, o nome do mundo e as 4 vagas.
 * Se a pessoa estiver dentro de um mundo (inWorld, ou o servidor avisar com WD002), o aceite fica travado
 * com uma explicação e um botão "Sair do mundo atual".
 */
export function inviteCard(inv, { api = social, reload, inWorld = false }) {
  let blocked = inWorld;
  let otherWorld = null;   // já sou convidado do mundo de outro amigo (só é permitido um): { id, nome, ownerName }
  const box = h('article', { class: 'wm-ticket' });
  const decline = () => button('Agora não', 'btn-ghost wm-wide', async () => { await api.respondWorldInvite(inv.id, false); await reload(); }, { big: true });

  function draw() {
    const members = inv.members || [];
    const youSeat = h('div', { class: 'wm-tseat you' }, h('span', { class: 'wm-plus' }, '★'), h('small', null, 'você'));
    const freeCount = Math.max(0, MAX - members.length - 1);
    const accept = button('✅ Aceitar convite', 'btn-mint wm-wide', async () => {
      try {
        const r = await api.respondWorldInvite(inv.id, true);
        toast(`🌍 Pronto! Você já pode entrar em “${r?.nome || inv.worldNome}”.`, 5000);
        await reload();
      } catch (err) {
        if (err.code === 'WD003') {                 // só um mundo de amigo por pessoa: descobre qual para oferecer "Sair dele"
          const g = (await api.myWorlds()).find((w) => !w.isOwner);
          otherWorld = g ? { id: g.id, nome: g.nome, ownerName: g.owner?.username || '' } : { id: null, nome: 'outro mundo', ownerName: '' };
          draw(); return;
        }
        if (err.code !== 'WD002') throw err;
        blocked = true; draw();                     // o servidor disse: você está dentro de um mundo
      }
    }, { big: true });
    const leaveOther = button('🚪 Sair de ' + (otherWorld?.nome || 'outro mundo'), 'btn-yellow wm-wide', async () => {
      if (otherWorld?.id) await api.leaveWorld(otherWorld.id);
      otherWorld = null; draw();
      toast('Você saiu do outro mundo. Agora é só aceitar o convite! ✅', 4500);
    }, { big: true });
    const leave = button('🚪 Sair do mundo atual', 'btn-yellow wm-wide', async () => {
      await api.leave(); clearWorld(); blocked = false; draw();
      toast('Você saiu do mundo. Agora é só aceitar o convite! ✅', 4500);
    }, { big: true });

    fill(box,
      h('div', { class: 'wm-ribbon' }, '✉️ Convite de mundo'),
      h('div', { class: 'wm-ticket-main' },
        h('div', { class: 'wm-ticket-av' }, portrait(inv.ownerAvatar, 4)),
        h('div', { class: 'wm-ticket-text' },
          h('p', { class: 'wm-ticket-from' }, h('b', null, inv.ownerUsername), ' convidou você para o mundo'),
          h('h3', { class: 'wm-ticket-name' }, `🌍 ${inv.worldNome}`))),
      h('div', { class: 'wm-ticket-seats', role: 'img', 'aria-label': `${members.length} de ${MAX} vagas ocupadas, uma reservada para você` },
        members.slice(0, MAX - 1).map((m) => h('div', { class: 'wm-tseat' }, portrait(m.avatar, 2), h('small', null, m.username))),
        youSeat,
        Array.from({ length: freeCount }, () => h('div', { class: 'wm-tseat free' }, h('span', { class: 'wm-plus' }, '＋'), h('small', null, 'livre')))),
      h('p', { class: 'wm-ticket-count' }, `${members.length}/${MAX} jogadores · a sua vaga está reservada`),
      otherWorld
        ? h('div', { class: 'wm-warn', role: 'alert' },
          h('b', null, '🌍 Você já está no mundo de outro amigo'),
          h('p', null, `Cada pessoa pode ficar em apenas um mundo de amigo${otherWorld.ownerName ? ` (agora: o mundo de ${otherWorld.ownerName})` : ''}, além do próprio. Para aceitar este convite, saia do outro mundo.`),
          leaveOther, decline())
        : blocked
        ? h('div', { class: 'wm-warn', role: 'alert' },
          h('b', null, '🚪 Você está dentro de um mundo'),
          h('p', null, 'Para aceitar este convite, primeiro saia do mundo em que você está. É rapidinho!'),
          leave, decline())
        : h('div', { class: 'wm-ticket-actions' }, accept, decline()));
  }
  draw();
  return box;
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
