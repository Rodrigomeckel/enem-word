// Painel "Jogadores": quem está online, amigos, pedidos, bloqueados, modo invisível e cartão do jogador.
import { h } from './dom.js';
import { modal, toast, confirmDialog } from './ui.js';
import { portrait } from './avatar-view.js';
import { levelInfo } from '../data/levels.js';
import { fmtNum } from '../utils/format.js';
import * as social from '../services/social.js';
import { describeActivity } from '../services/presence.js';
import { store } from '../store.js';

const TABS = [['online', '🟢 Online'], ['friends', '⭐ Amigos'], ['requests', '✉️ Pedidos'], ['more', '⚙️ Mais']];

/**
 * @param {object} o
 * @param {object} o.presence  WorldPresence
 * @param {object} o.engine    GameEngine
 * @param {{tab?:string, username?:string, messageId?:number}} [o.start]  abrir já em uma aba ou no cartão de alguém
 * @param {boolean} [o.lobby]  aberto fora do mapa (lobby): sem invisível/diagnóstico
 * @param {string} [o.title]
 */
export function openPlayersPanel({ presence, engine, start = {}, lobby = false, title = 'Jogadores' }) {
  let tab = start.tab || 'online';
  let card = start.username ? { username: start.username, messageId: start.messageId ?? null } : null;
  let seq = 0;
  let poll = null;
  const root = h('div', { class: 'pl' });
  const m = modal({ title, wide: true, body: root, onClose: () => clearInterval(poll) });

  const roomName = (id) => engine.world.rooms.find((r) => r.id === id)?.name || '';
  const lvl = (xp) => levelInfo(xp).level;
  const where = (p) => describeActivity({ activity: p.activity, roomName: roomName(p.room) });
  const fail = (err) => toast(err.message || 'Algo deu errado.', 4200, 'bad');
  const run = async (btn, fn) => {
    if (btn.disabled) return;
    btn.disabled = true;
    try { await fn(); } catch (err) { fail(err); } finally { btn.disabled = false; }
  };
  const btn = (label, cls, fn) => { const b = h('button', { class: `btn btn-sm ${cls}`, type: 'button' }, label); b.addEventListener('click', () => run(b, fn)); return b; };

  const empty = (text) => h('p', { class: 'pl-empty' }, text);
  const row = (p, sub, ...actions) => h('div', { class: 'pl-row' },
    h('button', { class: 'pl-open', type: 'button', onclick: () => openCard(p.username) },
      portrait(p.avatar, 2), h('span', { class: 'pl-main' }, h('b', null, p.username), h('small', null, sub))),
    actions.length ? h('div', { class: 'pl-actions' }, actions) : null);

  function draw(...nodes) { root.replaceChildren(...nodes.filter(Boolean)); }

  function tabs() {
    return h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([id, label]) => h('button', {
      class: `tab${tab === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(tab === id),
      onclick: () => { tab = id; card = null; load(); },
    }, label)));
  }

  // ───────── abas ─────────
  async function load(silent = false) {
    const my = ++seq;
    if (card) { await loadCard(my); return; }
    if (!silent) draw(tabs(), empty('Carregando…'));
    try {
      let body;
      if (tab === 'online') {
        const list = await social.listOnline();
        body = list.length
          ? h('div', { class: 'pl-list' }, list.map((p) => row(p, `Nv ${lvl(p.xp)} · ${where(p)}${p.inMyWorld ? '' : ' · em outro mundo'}`, p.isFriend ? h('span', { class: 'pl-tag' }, '⭐ amigo') : null)))
          : empty('Ninguém mais online agora. Chame os amigos para estudar juntos! 🎒');
      } else if (tab === 'friends') {
        const list = await social.listFriends();
        body = h('div', null, addFriendForm(), list.length
          ? h('div', { class: 'pl-list' }, list.map((p) => row(p, p.online ? `🟢 ${where(p)}` : '⚪ offline')))
          : empty('Você ainda não tem amigos por aqui. Toque em alguém no mundo ou digite um usuário acima.'));
      } else if (tab === 'requests') {
        const list = await social.listRequests();
        const incoming = list.filter((r) => r.direction === 'in');
        const outgoing = list.filter((r) => r.direction === 'out');
        body = h('div', null,
          h('h3', { class: 'pl-h' }, `Recebidos (${incoming.length})`),
          incoming.length ? h('div', { class: 'pl-list' }, incoming.map((r) => row(r, 'quer ser seu amigo',
            btn('Aceitar', 'btn-mint', async () => { await social.respondRequest(r.id, true); toast(`${r.username} agora é seu amigo! ⭐`); load(); }),
            btn('Recusar', 'btn-ghost', async () => { await social.respondRequest(r.id, false); load(); })))) : empty('Nenhum pedido novo.'),
          h('h3', { class: 'pl-h' }, `Enviados (${outgoing.length})`),
          outgoing.length ? h('div', { class: 'pl-list' }, outgoing.map((r) => row(r, 'aguardando resposta',
            btn('Cancelar', 'btn-ghost', async () => { await social.removeFriend(r.userId); load(); })))) : empty('Nenhum pedido pendente.'));
      } else {
        body = await moreTab();
      }
      if (my === seq) draw(tabs(), body);
    } catch (err) {
      if (my === seq) draw(tabs(), empty(err.message));
    }
  }

  function addFriendForm() {
    const input = h('input', { class: 'input', type: 'text', maxLength: 20, placeholder: 'Usuário do amigo', 'aria-label': 'Usuário do amigo', autocomplete: 'off', autocapitalize: 'off' });
    const go = btn('Enviar pedido', 'btn-yellow', async () => {
      const name = input.value.trim();
      if (!name) return;
      const r = await social.sendFriendRequest(name);
      input.value = '';
      toast(r.status === 'accepted' ? `${r.username} agora é seu amigo! ⭐` : `Pedido enviado para ${r.username}. ✉️`);
      load();
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
    return h('div', { class: 'pl-add' }, input, go);
  }

  async function moreTab() {
    const blocked = await social.listBlocked();
    const invBtn = h('button', { class: `btn btn-sm ${presence.invisible ? 'btn-mint' : 'btn-ghost'}`, type: 'button' }, presence.invisible ? 'Voltar a aparecer' : 'Ficar invisível');
    invBtn.addEventListener('click', () => run(invBtn, async () => {
      await presence.setInvisible(!presence.invisible);
      toast(presence.invisible ? 'Agora você está invisível. 👻' : 'Você voltou a aparecer. 👋');
      load();
    }));
    return h('div', null,
      lobby ? null : h('div', { class: 'pl-card-box' },
        h('h3', { class: 'pl-h' }, '👻 Modo invisível'),
        h('p', { class: 'pl-note' }, presence.invisible
          ? 'Você está invisível: vê os outros jogadores, mas ninguém vê você, nem pode conversar com você pelo chat.'
          : 'Quer estudar sem ser visto? Invisível, você vê os outros, mas ninguém vê você e o chat fica desligado para você.'),
        invBtn),
      lobby ? null : diagBox(),
      h('h3', { class: 'pl-h' }, `🚫 Bloqueados (${blocked.length})`),
      blocked.length ? h('div', { class: 'pl-list' }, blocked.map((p) => row(p, 'bloqueado',
        btn('Desbloquear', 'btn-ghost', async () => { await social.unblockUser(p.userId); presence.unblockLocal(p.userId); load(); }))))
        : empty('Você não bloqueou ninguém.'));
  }

  function diagBox() {
    const d = presence.diag?.() || {};
    const names = { online: '🟢 conectado', invisible: '👻 conectado (invisível)', offline: '🔴 sem conexão', connecting: '🟡 conectando…' };
    const ago = d.lastSyncAt ? `${Math.max(0, Math.round((Date.now() - d.lastSyncAt) / 1000))} s atrás` : 'ainda não';
    const lines = [
      `Conexão: ${names[d.status] || d.status} · última atualização: ${ago}`,
      `Mundo: ${d.shard || '—'} · jogadores que você está vendo: ${d.peers ?? 0}`,
      `Movimento fluido (Realtime): ${d.rtOk ? `ok (canal ${d.mode === 'public' ? 'público — rode o 02-online.sql para o privado' : 'privado'})` : 'indisponível — os jogadores aparecem, mas se movem em passos de 3 s'} · chat: ${d.chatOk ? 'ok' : 'indisponível'}`,
    ];
    if (d.error) lines.push(`Último erro: ${d.error}`);
    return h('div', { class: 'pl-card-box' }, h('h3', { class: 'pl-h' }, '🔧 Diagnóstico'),
      ...lines.map((l) => h('p', { class: 'pl-note' }, l)),
      btn('Reconectar', 'btn-ghost', async () => { await presence.reconnect(); toast('Reconectando…'); load(); }));
  }

  // ───────── cartão do jogador ─────────
  function openCard(username, messageId = null) { card = { username, messageId }; load(); }

  async function loadCard(my) {
    draw(empty('Carregando…'));
    try {
      const c = await social.getPlayerCard(card.username);
      if (my !== seq) return;
      draw(cardView(c));
    } catch (err) {
      if (my !== seq) return;
      draw(h('div', null, backBtn(), empty(err.message)));
    }
  }

  const backBtn = () => h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { card = null; load(); } }, '← Voltar');
  const reload = () => { load(); };

  function cardView(c) {
    const stats = h('div', { class: 'pl-stats' },
      stat('XP', fmtNum(c.xp)), stat('Acertos', `${c.accuracy}%`), stat('Questões', fmtNum(c.answered)),
      stat('Simulados', fmtNum(c.simulados)), stat('Sequência', `${c.streak} 🔥`));
    const info = c.isMe ? 'Este é você!' : c.online ? `🟢 ${where(c)}` : '⚪ offline';
    const acts = [];
    const remote = presence.peers.get(c.userId);
    if (!c.isMe) {
      if (remote && c.online) acts.push(btn('🏃 Ir até lá', 'btn-sky', async () => { m.close(); engine.walkToTile(Math.floor(remote.x / 32), Math.floor(remote.y / 32)); }));
      if (c.relation === 'friend' && store.state.world?.isOwner) {
        acts.push(btn('🌍 Convidar para meu mundo', 'btn-mint', async () => { const r = await social.inviteToWorld(c.username); toast(`Convite enviado para ${r.username}! ✉️`); }));
      }
      if (c.relation === 'none') acts.push(btn('➕ Adicionar amigo', 'btn-yellow', async () => { const r = await social.sendFriendRequest(c.username); toast(r.status === 'accepted' ? `${c.username} agora é seu amigo! ⭐` : 'Pedido enviado! ✉️'); reload(); }));
      if (c.relation === 'pending_in') acts.push(btn('✅ Aceitar pedido', 'btn-mint', async () => { await social.sendFriendRequest(c.username); toast(`${c.username} agora é seu amigo! ⭐`); reload(); }));
      if (c.relation === 'pending_out') acts.push(btn('Cancelar pedido', 'btn-ghost', async () => { await social.removeFriend(c.userId); reload(); }));
      if (c.relation === 'friend') acts.push(btn('Remover amigo', 'btn-ghost', async () => {
        if (await confirmDialog({ title: 'Remover amigo', message: `Remover ${c.username} dos seus amigos?`, yes: 'Remover', danger: true })) { await social.removeFriend(c.userId); reload(); }
      }));
      if (c.relation === 'blocked') acts.push(btn('Desbloquear', 'btn-mint', async () => { await social.unblockUser(c.userId); presence.unblockLocal(c.userId); reload(); }));
      else acts.push(btn('🚫 Bloquear', 'btn-ghost', async () => {
        if (await confirmDialog({ title: `Bloquear ${c.username}?`, message: 'Vocês deixam de se ver no chat e ele(a) some do seu mundo. A amizade, se existir, é desfeita.', yes: 'Bloquear', danger: true })) {
          await social.blockUser(c.userId); presence.blockLocal(c.userId); toast(`${c.username} foi bloqueado.`); reload();
        }
      }));
    }
    const reportBox = h('div', { class: 'pl-report', hidden: true });
    if (!c.isMe) acts.push(btn('🚩 Denunciar', 'btn-ghost', async () => { reportBox.hidden = !reportBox.hidden; if (!reportBox.hidden) reportBox.querySelector('select').focus(); }));
    const sel = h('select', { class: 'select', 'aria-label': 'Motivo da denúncia' }, social.REPORT_REASONS.map(([v, l]) => h('option', { value: v }, l)));
    const details = h('textarea', { class: 'input', rows: 2, maxLength: 300, placeholder: 'Quer contar o que aconteceu? (opcional)', 'aria-label': 'Detalhes da denúncia' });
    reportBox.append(sel, details, btn('Enviar denúncia', 'btn-red', async () => {
      await social.reportPlayer(c.userId, sel.value, details.value.trim() || null, card.messageId);
      toast('Denúncia enviada. Obrigado por cuidar da comunidade! 💙'); reportBox.hidden = true;
    }));
    return h('div', { class: 'pl-card' },
      backBtn(),
      h('div', { class: 'pl-hero' }, portrait(c.avatar, 5),
        h('div', null, h('h3', null, c.username), h('p', { class: 'pl-note' }, `Nv ${lvl(c.xp)} · ${levelInfo(c.xp).title}`), h('p', { class: 'pl-note' }, info))),
      stats, h('div', { class: 'pl-actions wrap' }, acts), reportBox);
  }
  const stat = (k, v) => h('div', { class: 'pl-stat' }, h('b', null, v), h('small', null, k));

  load();
  // atualiza listas enquanto o painel está aberto
  poll = setInterval(() => { if (!card && tab !== 'more') load(true); }, 15000);
  return m;
}
