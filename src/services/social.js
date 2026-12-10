// API social do ENEM WORLD (jogadores online, amigos, chat, bloqueio, denúncia).
// Fino invólucro das funções SQL de supabase/02-online.sql. Só existe no modo Supabase.
import { getBackend } from './backend.js';
import { SUPABASE, ONLINE } from '../config.js';
import { sanitizeAvatar } from '../data/avatar-parts.js';

/** Cliente Supabase (ou null no modo local). */
export function supa() {
  try {
    const b = getBackend();
    return b.kind === 'supabase' ? b.sb : null;
  } catch { return null; }
}

export const isOnlineCapable = () => ONLINE.enabled && !!supa();

function friendly(err) {
  const msg = String(err?.message || err || '');
  let out;
  if (/PGRST202|42883|could not find the function|schema cache/i.test(`${err?.code} ${msg}`)) {
    out = 'O módulo online ainda não foi instalado no banco (rode supabase/02-online.sql e supabase/05-mundos.sql).';
  } else if (/failed to fetch|networkerror|load failed/i.test(msg)) out = 'Sem conexão. Tente de novo.';
  else if (/JWT|not authenticated|permission denied/i.test(msg)) out = 'Sua sessão expirou. Entre de novo.';
  else out = msg || 'Algo deu errado.';
  const e = new Error(out);
  e.code = err?.code; // WD001 = "você não pode estar neste mundo" (o jogo volta ao lobby)
  return e;
}

async function call(name, args) {
  const sb = supa();
  if (!sb) throw new Error('Recurso disponível só com a conta online.');
  const { data, error } = await sb.rpc(name, args);
  if (error) throw friendly(error);
  return data;
}

const person = (r) => ({ userId: r.user_id, username: r.username, avatar: sanitizeAvatar(r.avatar), xp: r.xp ?? 0 });

// ───── presença ─────
export const heartbeat = (room, activity = 'walking', x = null, y = null, dir = null, worldId = null) =>
  call('world_heartbeat', { p_room: room ?? null, p_activity: activity, p_x: x, p_y: y, p_dir: dir, p_world: worldId });

/** Quem está no meu mundo agora (o servidor já tira bloqueados nos dois sentidos e invisíveis). */
export async function worldPeers() {
  const rows = (await call('world_peers')) || [];
  return rows.map((r) => ({ ...person(r), room: r.room, activity: r.activity, x: r.x, y: r.y, dir: r.dir }));
}
export const leave = () => call('world_leave').catch(() => {});
export const setInvisible = (value) => call('set_invisible', { p_value: !!value });
export const onlineCount = () => call('online_count');

export async function listOnline(limit = 100) {
  const rows = (await call('list_online_players', { p_limit: limit })) || [];
  return rows.map((r) => ({ ...person(r), room: r.room, activity: r.activity, inMyWorld: r.in_my_world, isFriend: r.is_friend }));
}

export async function getPlayerCard(username) {
  const c = await call('get_player_card', { p_username: username });
  return {
    userId: c.user_id, username: c.username, avatar: sanitizeAvatar(c.avatar), xp: c.xp, answered: c.answered,
    accuracy: Number(c.accuracy), simulados: c.simulados, streak: c.streak, relation: c.relation,
    isMe: !!c.is_me, online: !!c.online, room: c.room, activity: c.activity,
  };
}

/** Perfis públicos confirmados no servidor (usuário, avatar, XP) — nunca confie no que o cliente de outro jogador anuncia. */
export async function fetchProfiles(ids) {
  const sb = supa();
  if (!sb || !ids.length) return [];
  const { data, error } = await sb.from('public_profiles').select('id,username,avatar,xp').in('id', ids.slice(0, 60));
  if (error) throw friendly(error);
  return (data || []).map((r) => ({ userId: r.id, username: r.username, avatar: sanitizeAvatar(r.avatar), xp: r.xp ?? 0 }));
}

// ───── amigos ─────
export async function listFriends() {
  const rows = (await call('list_friends')) || [];
  return rows.map((r) => ({ ...person(r), online: r.online, room: r.room, activity: r.activity }));
}
export async function listRequests() {
  const rows = (await call('list_friend_requests')) || [];
  return rows.map((r) => ({ id: r.id, ...person(r), direction: r.direction }));
}
export const sendFriendRequest = (username) => call('send_friend_request', { p_username: username });
export const respondRequest = (id, accept) => call('respond_friend_request', { p_id: id, p_accept: !!accept });
export const removeFriend = (userId) => call('remove_friend', { p_user: userId });

// ───── mundos privados (supabase/05-mundos.sql): 1 por conta, dono + até 3 amigos ─────
export const WORLD_MAX_PLAYERS = 4;
export const WORLD_MAX_GUESTS = 3;

const world = (w) => ({
  id: w.id, nome: w.nome, isOwner: !!w.is_owner,
  owner: { userId: w.owner?.user_id, username: w.owner?.username, avatar: sanitizeAvatar(w.owner?.avatar) },
  members: (w.members || []).map((m) => ({ userId: m.user_id, username: m.username, avatar: sanitizeAvatar(m.avatar), role: m.role, online: !!m.online })),
  invites: (w.invites || []).map((i) => ({ id: i.id, userId: i.user_id, username: i.username, avatar: sanitizeAvatar(i.avatar) })),
});
export async function myWorlds() { return ((await call('my_worlds')) || []).map(world); }
export async function myWorldInvites() {
  const rows = (await call('my_world_invites')) || [];
  return rows.map((r) => ({
    id: r.id, worldId: r.world_id, worldNome: r.world_nome, ownerUsername: r.owner_username, ownerAvatar: sanitizeAvatar(r.owner_avatar),
    members: (r.members || []).map((m) => ({ username: m.username, avatar: sanitizeAvatar(m.avatar), role: m.role })), // quem já está no mundo
  }));
}
export const createWorld = (nome) => call('create_world', { p_nome: nome || null });
export const renameMyWorld = (nome) => call('rename_my_world', { p_nome: nome });
export const deleteMyWorld = () => call('delete_my_world');
export const inviteToWorld = (username) => call('world_invite', { p_username: username });
export const cancelWorldInvite = (id) => call('cancel_world_invite', { p_id: id });
export const respondWorldInvite = (id, accept) => call('respond_world_invite', { p_id: id, p_accept: !!accept });
export const leaveWorld = (worldId) => call('leave_world', { p_world: worldId });
export const kickFromWorld = (userId) => call('kick_world_member', { p_user: userId });

// ───── bloqueio e denúncia ─────
export const blockUser = (userId) => call('block_user', { p_user: userId });
export const unblockUser = (userId) => call('unblock_user', { p_user: userId });
export async function listBlocked() {
  const rows = (await call('list_blocked')) || [];
  return rows.map(person);
}
export const reportPlayer = (userId, reason, details = null, messageId = null) =>
  call('report_player', { p_user: userId, p_reason: reason, p_details: details, p_message_id: messageId });
export const REPORT_REASONS = [
  ['ofensivo', 'Linguagem ofensiva'], ['assedio', 'Assédio ou ameaça'], ['spam', 'Spam'],
  ['nome_inadequado', 'Nome inadequado'], ['outro', 'Outro motivo'],
];

// ───── chat ─────
export const sendMessage = (body) => call('send_world_message', { p_body: body });

// ───── saída ao fechar a aba ─────
// pagehide não espera promessas: guardamos o token e usamos fetch com keepalive.
let token = null;
let unsubAuth = null;
export async function watchToken() {
  const sb = supa();
  if (!sb) return;
  try { token = (await sb.auth.getSession()).data.session?.access_token || null; } catch { /* ignora */ }
  unsubAuth?.();
  const { data } = sb.auth.onAuthStateChange((_e, session) => { token = session?.access_token || null; });
  unsubAuth = () => data.subscription.unsubscribe();
}
export function unwatchToken() { unsubAuth?.(); unsubAuth = null; }

export function leaveBeacon() {
  if (!token || !SUPABASE.url) return;
  try {
    fetch(`${SUPABASE.url}/rest/v1/rpc/world_leave`, {
      method: 'POST', keepalive: true,
      headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch { /* ignora */ }
}
