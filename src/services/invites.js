// Avisos de convite de mundo: quem é convidado vê uma notificação NA HORA, em qualquer tela do jogo.
// Tempo real: Supabase Realtime (postgres_changes em world_invites, só os convites feitos para a própria pessoa — ver
// supabase/05-mundos.sql). Plano B: consulta a cada 60 s e quando a aba volta a ficar visível.
import { store } from '../store.js';
import { ONLINE } from '../config.js';
import { showInviteBanner } from '../components/invite-banner.js';
import * as social from './social.js';

let current = null;

/** Convites que ainda não foram mostrados. */
export const newInvites = (seen, list) => list.filter((i) => !seen.has(i.id));

/**
 * @param {object} o
 * @param {object} [o.api]     funções sociais (injetável)
 * @param {object} [o.sb]      cliente Supabase (para o Realtime; sem ele só consulta de tempos em tempos)
 * @param {string} o.userId
 * @param {function} [o.onNew] (convites, { initial }) => void   chamado só para convites ainda não vistos
 */
export function startInviteWatcher({ api = social, sb = api.supa?.(), userId, onNew, pollMs = ONLINE.invitePollMs }) {
  let stopped = false;
  let first = true;
  let seen = new Set();
  let timer = null; let debounce = null; let channel = null;

  const refresh = async () => {
    if (stopped) return;
    let list;
    try { list = await api.myWorldInvites(); } catch { return; } // sem conexão ou SQL ainda não instalado: tenta no próximo ciclo
    if (stopped) return;
    const ids = new Set(list.map((i) => i.id));
    const fresh = newInvites(seen, list);
    const changed = fresh.length > 0 || [...seen].some((id) => !ids.has(id));
    seen = ids;
    store.set({ worldInvites: list.length, ...(changed ? { inviteTick: (store.state.inviteTick || 0) + 1 } : {}) });
    if (first) { first = false; if (list.length) onNew?.(list, { initial: true }); } // ao entrar: um único aviso resumido
    else if (fresh.length) onNew?.(fresh, { initial: false });
  };
  const soon = () => { clearTimeout(debounce); debounce = setTimeout(refresh, 250); };
  const onVisible = () => { if (document.visibilityState === 'visible') soon(); };

  if (sb && userId) {
    try {
      channel = sb.channel(`invites:${userId}`);
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'world_invites', filter: `invited_user=eq.${userId}` }, soon).subscribe();
    } catch { channel = null; }
  }
  timer = setInterval(refresh, pollMs);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
  refresh();

  const ctl = {
    refresh,
    stop() {
      stopped = true;
      clearInterval(timer); clearTimeout(debounce);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
      if (channel) { try { sb.removeChannel(channel); } catch { /* ignora */ } channel = null; }
      if (current === ctl) current = null;
    },
  };
  current = ctl;
  return ctl;
}

/** Atualiza já (depois de aceitar/recusar no lobby). */
export const refreshInvites = () => current?.refresh();

/** Liga os avisos enquanto houver uma conta logada no modo Supabase. */
export function initInviteNotifications({ navigate, api = social }) {
  let ctl = null;
  let uid = null;
  const sync = () => {
    const u = store.state.backendKind === 'supabase' ? store.state.user?.id ?? null : null;
    if (u === uid) return;
    ctl?.stop(); ctl = null; uid = u;
    if (!u) { store.set({ worldInvites: 0 }); return; }
    ctl = startInviteWatcher({
      api, userId: u,
      onNew: (list, { initial }) => showInviteBanner({ invites: list, initial, inWorld: !!store.state.inWorld, onView: () => navigate('/lobby') }),
    });
  };
  store.subscribe(sync);
  sync();
}
