// Presença multiplayer: mostra no mundo os outros jogadores cadastrados que estão online.
//
// Como funciona (detalhes em supabase/02-online.sql e README):
//   1. world_heartbeat (RPC) diz em qual "mundo" (shard, até 30 pessoas) o jogador entra e o marca como online.
//   2. Canal PRIVADO do Realtime `world:<shard>`:
//        • Presence  → quem está no mundo (usuário, avatar, XP, sala). Entrou/saiu = sync.
//        • Broadcast → posição (x, y, dir, pose) ~5×/s só enquanto se move; parado, reenvia de tempos em tempos.
//        • postgres_changes em world_messages → chat (o servidor valida, filtra e limita antes de gravar).
//   3. A engine já interpola os remotos (engine.upsertRemote / removeRemote).
//
// Tudo que chega pela rede é tratado como NÃO CONFIÁVEL: valida tipos, limita coordenadas, higieniza avatar.
import { ONLINE } from '../config.js';
import { sanitizeAvatar } from '../data/avatar-parts.js';
import * as socialApi from './social.js';

const DIRS = new Set(['up', 'down', 'left', 'right']);
const POSES = new Set(['idle', 'study', 'cheer', 'interact']);
const NAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Posição recebida pela rede → objeto seguro (ou null se inválida). */
export function cleanPos(p, bounds) {
  if (!p || typeof p !== 'object') return null;
  const x = num(p.x); const y = num(p.y);
  if (x === null || y === null) return null;
  return {
    x: clamp(x, 0, bounds.w), y: clamp(y, 0, bounds.h),
    dir: DIRS.has(p.dir) ? p.dir : 'down',
    // "walk" é derivado do movimento no cliente que recebe; parado, vira idle
    pose: POSES.has(p.pose) ? p.pose : 'idle',
    room: typeof p.room === 'string' ? p.room.slice(0, 40) : null,
  };
}

/** Metadados de presença (username, avatar…) → objeto seguro (ou null). */
export function cleanMeta(meta, bounds, fallback) {
  if (!meta || typeof meta !== 'object' || typeof meta.username !== 'string' || !NAME_RE.test(meta.username)) return null;
  const pos = cleanPos({ x: meta.x ?? fallback.x, y: meta.y ?? fallback.y, dir: meta.dir, pose: 'idle', room: meta.room }, bounds);
  if (!pos) return null;
  return {
    username: meta.username,
    avatar: sanitizeAvatar(meta.avatar),
    xp: Math.max(0, Math.floor(num(meta.xp) ?? 0)),
    activity: meta.activity === 'studying' ? 'studying' : 'walking',
    ...pos,
  };
}

/** Atividade que vai para o banco (lista "online") a partir do snapshot da engine. */
export function activityOf(snapshot) {
  if (snapshot?.pose === 'study') return 'studying';
  if (snapshot?.pose === 'walk') return 'walking';
  return 'idle';
}
const coarse = (a) => (a === 'studying' ? 'studying' : 'walking');

export function describeActivity(peer) {
  const where = peer.roomName ? ` na ${peer.roomName.toLowerCase()}` : '';
  if (peer.activity === 'simulado') return 'Fazendo um simulado';
  if (peer.activity === 'redacao') return 'Escrevendo uma redação';
  if (peer.activity === 'studying') return `Estudando${where}`;
  if (peer.activity === 'idle') return `Parado${where}`;
  return `Caminhando${where}`;
}

export class NullPresence {
  enabled = false;
  status = 'local';
  peers = new Map();
  async start() {}
  stop() {}
  refresh() {}
  async setInvisible() {}
  blockLocal() {}
  unblockLocal() {}
  peerName() { return null; }
  diag() { return { status: 'offline', error: 'modo local' }; }
  async reconnect() {}
}

// Depois de sair do mundo para uma prova/redação, continua "online" (com a atividade) só no banco.
let awayTimer = null;
const stopAway = () => { if (awayTimer) { clearInterval(awayTimer); awayTimer = null; } };
function startAway(api, activity) {
  stopAway();
  awayTimer = setInterval(() => api.heartbeat(null, activity).catch(() => {}), ONLINE.heartbeatMs);
}

/** Sai do status online agora (logout). */
export async function leaveNow(api = socialApi) {
  stopAway();
  try { await api.leave(); } catch { /* ignora */ }
}

export class WorldPresence {
  /**
   * @param {object} o
   * @param {object} o.sb       cliente Supabase
   * @param {object} o.engine   GameEngine (upsertRemote/removeRemote/snapshot/on/player/remotes/worldW/worldH)
   * @param {object} o.profile  { id, username, avatar, xp }
   * @param {function} [o.onPeers]   (peers[]) => void
   * @param {function} [o.onChat]    ({id,userId,username,body,at,mine}) => void
   * @param {function} [o.onStatus]  (status, detail) => void   'connecting' | 'online' | 'offline' | 'invisible'
   * @param {function} [o.onEnter]   (peer) => void  alguém entrou no mundo
   * @param {function} [o.getRoomName] (roomId) => nome da sala
   * @param {object} [o.api]    funções sociais (injetável para testes)
   */
  constructor({ sb, engine, profile, onPeers, onChat, onStatus, onEnter, getRoomName, api = socialApi }) {
    this.enabled = true;
    this.sb = sb; this.engine = engine; this.profile = profile; this.api = api;
    this.onPeers = onPeers; this.onChat = onChat; this.onStatus = onStatus; this.onEnter = onEnter;
    this.getRoomName = getRoomName;
    this.peers = new Map();
    this._pending = new Set();
    this.chatChannel = null;
    this.lastError = null;
    this.mode = 'private'; // 'private' (recomendado) | 'public' (plano B se as políticas do Realtime não foram instaladas)
    this.chatOk = false;
    this.blocked = new Set();
    this.status = 'connecting';
    this.shard = null;
    this.invisible = false;
    this.muted = false;
    this.channel = null;
    this._stopped = true;
    this._retries = 0;
    this._timers = {};
    this._offs = [];
    this._lastSent = 0;
    this._tracked = { room: undefined, activity: undefined };
    this._epoch = 0;
  }

  peerName(id) { return this.peers.get(id)?.username ?? null; }

  async start() {
    if (!this._stopped) return;
    this._stopped = false;
    stopAway();
    this._setStatus('connecting');
    await this.api.watchToken?.();
    try { (await this.api.listBlocked()).forEach((b) => this.blocked.add(b.userId)); } catch { /* sem bloqueios carregados */ }
    if (this._stopped) return;

    this._offs.push(this.engine.on('state', (s) => this._onState(s)));
    if (typeof window !== 'undefined') {
      const hide = () => this.api.leaveBeacon?.();
      const show = (e) => { if (e.persisted) this._reconnect(); };
      const vis = () => { if (document.visibilityState === 'visible') this._wake(); };
      window.addEventListener('pagehide', hide);
      window.addEventListener('pageshow', show);
      document.addEventListener('visibilitychange', vis);
      this._offs.push(() => {
        window.removeEventListener('pagehide', hide);
        window.removeEventListener('pageshow', show);
        document.removeEventListener('visibilitychange', vis);
      });
    }
    this._timers.hb = setInterval(() => this._beat(), ONLINE.heartbeatMs);
    await this._connect();
  }

  _snap() { return this.engine.snapshot(); }
  _bounds() { return { w: this.engine.worldW, h: this.engine.worldH }; }

  _setStatus(status, detail) {
    const eff = status === 'online' && this.invisible ? 'invisible' : status;
    if (eff === this.status && !detail) return;
    this.status = eff;
    this.onStatus?.(eff, detail);
  }

  async _connect() {
    if (this._stopped) return;
    const epoch = ++this._epoch;
    this._closeChannel();
    try {
      const snap = this._snap();
      const hb = await this.api.heartbeat(snap.room, activityOf(snap));
      if (this._stopped || epoch !== this._epoch) return;
      this.shard = hb.shard; this.invisible = !!hb.invisible; this.muted = !!hb.muted;
    } catch (err) {
      if (this._stopped || epoch !== this._epoch) return;
      this._setStatus('offline', err.message);
      this._scheduleRetry();
      return;
    }

    // canais privados exigem o token do usuário já entregue ao Realtime antes de entrar
    try { await this.sb.realtime?.setAuth?.(); } catch { /* o supabase-js também faz isso sozinho */ }
    if (this._stopped || epoch !== this._epoch) return;

    const ch = this.sb.channel(`world:${this.shard}`, {
      config: { private: this.mode === 'private', presence: { key: this.profile.id }, broadcast: { self: false, ack: false } },
    });
    ch.on('presence', { event: 'sync' }, () => this._syncPresence());
    ch.on('broadcast', { event: 'pos' }, ({ payload }) => this._onPos(payload));
    this.channel = ch;
    ch.subscribe((status, err) => {
      if (this._stopped || epoch !== this._epoch) return;
      if (status === 'SUBSCRIBED') {
        this._retries = 0;
        this.lastError = null;
        this._setStatus('online');
        if (!this.invisible) this._track();
        this._sendPos(true);
        clearInterval(this._timers.keep);
        this._timers.keep = setInterval(() => this._sendPos(true), ONLINE.posKeepaliveMs);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.lastError = `${status}${err?.message ? `: ${err.message}` : ''}`;
        console.warn('[ENEM WORLD] canal do mundo falhou', this.mode, status, err);
        if (this.mode === 'private' && ONLINE.allowPublicFallback) {
          // políticas do Realtime ausentes/recusadas: tenta o canal público (funciona, mas qualquer um com a chave pública pode escutar posições)
          this.mode = 'public';
          this._reconnect();
          return;
        }
        this._setStatus('offline', err?.message || 'Sem conexão com o mundo online. Tentando reconectar…');
        this._scheduleRetry();
      }
    });

    // chat em canal SEPARADO: se ele falhar (tabela fora da publicação, RLS…), posições e presença continuam funcionando
    if (ONLINE.chat.enabled) {
      const cc = this.sb.channel(`chat:${this.shard}`);
      cc.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'world_messages', filter: `shard=eq.${this.shard}` },
        ({ new: row }) => this._onMessage(row));
      this.chatChannel = cc;
      cc.subscribe((status, err) => {
        if (this._stopped || epoch !== this._epoch) return;
        this.chatOk = status === 'SUBSCRIBED';
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('[ENEM WORLD] chat indisponível', status, err);
      });
    }
  }

  /** Estado para o painel de diagnóstico. */
  diag() {
    return { status: this.status, shard: this.shard, mode: this.mode, error: this.lastError, peers: this.peers.size, chatOk: this.chatOk, invisible: this.invisible };
  }

  reconnect() { return this._reconnect(); }

  _closeChannel() {
    clearInterval(this._timers.keep);
    for (const key of ['channel', 'chatChannel']) {
      const ch = this[key];
      this[key] = null;
      if (ch) { try { this.sb.removeChannel(ch); } catch { /* ignora */ } }
    }
    this.chatOk = false;
    this._clearPeers();
  }

  _clearPeers() {
    const had = this.peers.size;
    for (const id of this.peers.keys()) this.engine.removeRemote(id);
    this.peers.clear();
    if (had) this.onPeers?.([]);
  }

  _scheduleRetry() {
    if (this._stopped) return;
    clearTimeout(this._timers.retry);
    const wait = Math.min(ONLINE.retryMaxMs, 1000 * 2 ** this._retries++);
    this._timers.retry = setTimeout(() => this._connect(), wait);
  }

  _reconnect() { this._retries = 0; clearTimeout(this._timers.retry); return this._connect(); }

  _wake() {
    if (this._stopped) return;
    if (!this.channel || this.channel.state !== 'joined') this._reconnect();
    else { this._beat(); this._sendPos(true); }
  }

  async _beat() {
    if (this._stopped) return;
    try {
      const snap = this._snap();
      const hb = await this.api.heartbeat(snap.room, activityOf(snap));
      if (this._stopped) return;
      this.muted = !!hb.muted;
      if (hb.shard !== this.shard) await this._connect(); // ficou muito tempo ausente: o servidor escolheu outro mundo
    } catch { /* o próximo batimento tenta de novo */ }
  }

  // ───── meu estado → rede ─────
  _track() {
    if (!this.channel || this.invisible) return;
    const s = this._snap();
    this._tracked = { room: s.room, activity: coarse(activityOf(s)) };
    this.channel.track({
      username: this.profile.username, avatar: this.profile.avatar, xp: this.profile.xp,
      room: s.room, activity: this._tracked.activity, x: s.x, y: s.y, dir: s.dir,
    }).catch?.(() => {});
  }

  _onState(s) {
    if (this._stopped || !this.channel || this.invisible || this.status !== 'online') return;
    // mudou de sala ou de "estudando/andando": atualiza a presença (evento raro) e o banco logo em seguida
    if (s.room !== this._tracked.room || coarse(activityOf(s)) !== this._tracked.activity) { this._track(); this._beatSoon(); }
    this._sendPos(false);
  }

  _beatSoon() {
    clearTimeout(this._timers.soon);
    this._timers.soon = setTimeout(() => this._beat(), 1500);
  }

  _sendPos(force) {
    if (!this.channel || this.invisible || this.channel.state !== 'joined') return;
    const now = performance.now();
    const gap = this.peers.size > ONLINE.crowded ? ONLINE.posCrowdedMs : ONLINE.posMinMs;
    if (!force && now - this._lastSent < gap) return;
    this._lastSent = now;
    const s = this._snap();
    this.channel.send({ type: 'broadcast', event: 'pos', payload: { id: this.profile.id, x: s.x, y: s.y, dir: s.dir, pose: s.pose, room: s.room } });
  }

  /** Avatar/XP mudaram (ex.: ganhou XP): atualiza a presença. */
  refresh(profile) {
    this.profile = { ...this.profile, ...profile };
    if (this.channel && this.status === 'online') this._track();
  }

  async setInvisible(value) {
    await this.api.setInvisible(value);
    this.invisible = !!value;
    await this._reconnect(); // as regras do canal são checadas ao entrar: reentra para valer na hora
  }

  // ───── rede → mundo ─────
  // Quem entra é CONFIRMADO no servidor (public_profiles): usuário, avatar e XP vêm do banco, nunca do que o
  // outro cliente anuncia — assim ninguém se passa por outra pessoa. A presença só diz "quem está aqui" e onde.
  _syncPresence() {
    if (!this.channel) return;
    const state = this.channel.presenceState();
    const bounds = this._bounds();
    const fallback = { x: this.engine.player.x, y: this.engine.player.y };
    const live = new Map();
    for (const [key, metas] of Object.entries(state)) {
      if (key === this.profile.id || this.blocked.has(key)) continue;
      const meta = cleanMeta(Array.isArray(metas) ? metas[metas.length - 1] : metas, bounds, fallback);
      if (meta) live.set(key, meta);
    }
    // quem saiu
    for (const id of [...this.peers.keys()]) {
      if (!live.has(id)) { this.peers.delete(id); this.engine.removeRemote(id); }
    }
    // quem chegou: pede confirmação ao servidor (em lote)
    const fresh = [...live.keys()].filter((id) => !this.peers.has(id) && !this._pending.has(id))
      .slice(0, Math.max(0, ONLINE.maxRemotes - this.peers.size));
    if (fresh.length) this._admit(fresh);
    this.onPeers?.([...this.peers.values()]);
  }

  async _admit(ids) {
    ids.forEach((id) => this._pending.add(id));
    const epoch = this._epoch;
    try {
      const profs = new Map((await this.api.fetchProfiles(ids)).map((p) => [p.userId, p]));
      if (this._stopped || epoch !== this._epoch || !this.channel) return;
      const state = this.channel.presenceState();
      for (const id of ids) {
        const prof = profs.get(id);
        const metas = state[id];
        if (!prof || !metas || this.blocked.has(id) || this.peers.size >= ONLINE.maxRemotes) continue; // não é conta real / já saiu
        const meta = cleanMeta({ ...(Array.isArray(metas) ? metas[metas.length - 1] : metas), username: prof.username }, this._bounds(), { x: this.engine.player.x, y: this.engine.player.y });
        if (!meta) continue;
        const peer = { id, ...meta, avatar: prof.avatar, xp: prof.xp, roomName: this.getRoomName?.(meta.room) || '' };
        this.peers.set(id, peer);
        this.engine.upsertRemote({ id, name: peer.username, avatar: peer.avatar, x: peer.x, y: peer.y, dir: peer.dir, pose: 'idle' });
        this.onEnter?.(peer);
      }
      this.onPeers?.([...this.peers.values()]);
    } catch {
      // sem confirmação não desenha ninguém; tenta de novo daqui a pouco
      clearTimeout(this._timers.admitRetry);
      this._timers.admitRetry = setTimeout(() => this._syncPresence(), 3000);
    } finally {
      ids.forEach((id) => this._pending.delete(id));
    }
  }

  _onPos(payload) {
    const id = payload?.id;
    const peer = typeof id === 'string' ? this.peers.get(id) : null;
    if (!peer) return; // só aceita posição de quem está na lista de presença
    const pos = cleanPos(payload, this._bounds());
    if (!pos) return;
    peer.x = pos.x; peer.y = pos.y; peer.room = pos.room;
    peer.roomName = this.getRoomName?.(pos.room) || '';
    this.engine.upsertRemote({ id, x: pos.x, y: pos.y, dir: pos.dir, pose: pos.pose });
  }

  _onMessage(row) {
    if (!row || typeof row.body !== 'string' || typeof row.user_id !== 'string') return;
    if (this.blocked.has(row.user_id)) return;
    const mine = row.user_id === this.profile.id;
    const body = row.body.slice(0, ONLINE.chat.maxLen);
    const msg = { id: row.id, userId: row.user_id, username: String(row.username || '').slice(0, 20), body, at: row.created_at, mine };
    const who = mine ? this.engine.player : this.engine.remotes.get(row.user_id);
    who?.say(body, ONLINE.chat.bubbleSeconds);
    this.onChat?.(msg);
  }

  /** Bloqueio feito agora: some do mundo e do chat sem esperar. */
  blockLocal(userId) {
    this.blocked.add(userId);
    if (this.peers.delete(userId)) { this.engine.removeRemote(userId); this.onPeers?.([...this.peers.values()]); }
  }

  unblockLocal(userId) { this.blocked.delete(userId); this._syncPresence(); }

  /** @param {{away?: 'simulado'|'redacao'}} [opts]  away: continua online no banco enquanto faz prova/redação */
  stop({ away } = {}) {
    if (this._stopped) return;
    this._stopped = true;
    this._epoch++;
    Object.values(this._timers).forEach((t) => { clearInterval(t); clearTimeout(t); });
    this._timers = {};
    this._offs.forEach((f) => f());
    this._offs = [];
    this._closeChannel();
    this.api.unwatchToken?.();
    if (away) {
      this.api.heartbeat(null, away).catch(() => {});
      startAway(this.api, away);
    } else {
      this.api.leave();
    }
  }
}

/** Cria a presença certa: real no modo Supabase, "nula" no modo local. */
export function createWorldPresence(opts) {
  const sb = socialApi.supa();
  if (!ONLINE.enabled || !sb) return new NullPresence();
  return new WorldPresence({ sb, ...opts });
}
