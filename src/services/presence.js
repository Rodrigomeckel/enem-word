// Presença multiplayer: mostra no mundo os outros jogadores cadastrados que estão online.
//
// Duas camadas (por isso é robusto):
//   1. BANCO (sempre): a cada ~3 s o jogo chama world_heartbeat (diz onde estou) e world_peers (quem está no meu mundo e
//      onde). É isso que faz os jogadores APARECEREM — funciona mesmo se o Realtime estiver mal configurado, e o servidor
//      já filtra invisíveis e bloqueios nos dois sentidos. Nome, avatar e XP vêm do banco (ninguém se passa por outro).
//   2. REALTIME (suavização): canal `world:<shard>` com Broadcast de posição ~5×/s só enquanto se move. Sem ele, os
//      jogadores se movem em passos de 3 s; com ele, o movimento fica fluido.
//   3. Chat: postgres_changes em world_messages, em canal separado (o servidor valida e filtra antes de gravar).
//
// Tudo que chega pela rede é tratado como NÃO CONFIÁVEL: valida tipos, limita coordenadas.
import { ONLINE } from '../config.js';
import { sanitizeAvatar } from '../data/avatar-parts.js';
import * as socialApi from './social.js';

const DIRS = new Set(['up', 'down', 'left', 'right']);
const POSES = new Set(['idle', 'study', 'cheer', 'interact']);
const ACTIVITIES = new Set(['walking', 'studying', 'simulado', 'redacao', 'idle']);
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

/** Linha de world_peers → jogador seguro (ou null). Sem posição ainda? usa `fallback`. */
export function cleanPeer(row, bounds, fallback) {
  if (!row || typeof row.userId !== 'string' || typeof row.username !== 'string' || !NAME_RE.test(row.username)) return null;
  const pos = cleanPos({ x: num(row.x) ?? fallback.x, y: num(row.y) ?? fallback.y, dir: row.dir, pose: 'idle', room: row.room }, bounds);
  if (!pos) return null;
  return {
    id: row.userId, username: row.username, avatar: sanitizeAvatar(row.avatar),
    xp: Math.max(0, Math.floor(num(row.xp) ?? 0)),
    activity: ACTIVITIES.has(row.activity) ? row.activity : 'walking',
    ...pos,
  };
}

/** Atividade que vai para o banco (lista "online") a partir do snapshot da engine. */
export function activityOf(snapshot) {
  if (snapshot?.pose === 'study') return 'studying';
  if (snapshot?.pose === 'walk') return 'walking';
  return 'idle';
}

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
function startAway(api, activity, worldId) {
  stopAway();
  awayTimer = setInterval(() => api.heartbeat(null, activity, null, null, null, worldId).catch(() => {}), ONLINE.heartbeatMs);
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
   * @param {string} o.worldId  mundo privado em que o jogador está (o servidor confere se ele é membro)
   * @param {function} [o.onKicked] (mensagem) => void  você não faz mais parte do mundo (removido ou mundo excluído)
   * @param {object} [o.api]    funções sociais (injetável para testes)
   */
  constructor({ sb, engine, profile, worldId, onPeers, onChat, onStatus, onEnter, onKicked, getRoomName, api = socialApi }) {
    this.enabled = true;
    this.sb = sb; this.engine = engine; this.profile = profile; this.api = api; this.worldId = worldId;
    this.onKicked = onKicked;
    this.onPeers = onPeers; this.onChat = onChat; this.onStatus = onStatus; this.onEnter = onEnter;
    this.getRoomName = getRoomName;
    this.peers = new Map();
    this.blocked = new Set();
    this.status = 'connecting';
    this.shard = null;
    this.invisible = false;
    this.muted = false;
    this.channel = null;       // Realtime: posições (suavização)
    this.chatChannel = null;   // Realtime: chat
    this.rtMode = 'private';   // 'private' (recomendado) | 'public' (plano B)
    this.rtOk = false;
    this.chatOk = false;
    this.lastError = null;
    this.lastSyncAt = 0;
    this._fails = 0;
    this._stopped = true;
    this._syncing = false;
    this._retries = 0;
    this._timers = {};
    this._offs = [];
    this._lastSent = 0;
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

    this._offs.push(this.engine.on('state', () => this._sendPos(false)));
    if (typeof window !== 'undefined') {
      const hide = () => this.api.leaveBeacon?.();
      const show = (e) => { if (e.persisted) this.reconnect(); };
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

  /** Estado para o painel de diagnóstico. */
  diag() {
    return {
      status: this.status, shard: this.shard, mode: this.rtMode, rtOk: this.rtOk, chatOk: this.chatOk,
      error: this.lastError, peers: this.peers.size, invisible: this.invisible, lastSyncAt: this.lastSyncAt,
    };
  }

  reconnect() { this._retries = 0; clearTimeout(this._timers.retry); return this._connect(); }

  async _connect() {
    if (this._stopped) return;
    const epoch = ++this._epoch;
    this._closeRealtime();
    clearInterval(this._timers.sync);
    const ok = await this._sync(epoch, true);
    if (!ok || this._stopped || epoch !== this._epoch) return;
    this._openRealtime(epoch);
    this._timers.sync = setInterval(() => this._sync(epoch, false), ONLINE.syncMs);
  }

  // ───── camada 1: banco (quem está aqui e onde) ─────
  async _sync(epoch, first) {
    if (this._stopped || epoch !== this._epoch) return false;
    if (this._syncing) return true;
    this._syncing = true;
    try {
      const s = this._snap();
      const hb = await this.api.heartbeat(s.room, activityOf(s), s.x, s.y, s.dir, this.worldId);
      if (this._stopped || epoch !== this._epoch) return false;
      const moved = this.shard !== null && hb.shard !== this.shard;
      this.shard = hb.shard; this.invisible = !!hb.invisible; this.muted = !!hb.muted;
      const rows = await this.api.worldPeers();
      if (this._stopped || epoch !== this._epoch) return false;
      if (moved) { this._clearPeers(); this._closeRealtime(); }
      this._reconcile(rows);
      if (moved) this._openRealtime(epoch); // o servidor mudou meu mundo (ficou ausente): canais do novo mundo
      this.lastSyncAt = Date.now(); this.lastError = null; this._fails = 0; this._retries = 0;
      this._setStatus('online');
      return true;
    } catch (err) {
      if (this._stopped || epoch !== this._epoch) return false;
      if (err.code === 'WD001') { // removido do mundo, mundo excluído ou sem mundo: não adianta tentar de novo
        const msg = err.message;
        this.stop();
        this.onKicked?.(msg);
        return false;
      }
      this.lastError = err.message;
      this._fails++;
      if (first) { this._setStatus('offline', err.message); this._scheduleRetry(); }
      else if (this._fails === 3) this._setStatus('offline', err.message);
      return false;
    } finally {
      this._syncing = false;
    }
  }

  _reconcile(rows) {
    const bounds = this._bounds();
    const fallback = { x: this.engine.player.x, y: this.engine.player.y };
    const now = performance.now();
    const seen = new Set();
    for (const row of rows) {
      const peer = cleanPeer(row, bounds, fallback);
      if (!peer || peer.id === this.profile.id || this.blocked.has(peer.id)) continue;
      const known = this.peers.get(peer.id);
      if (!known && this.peers.size >= ONLINE.maxRemotes) continue;
      seen.add(peer.id);
      peer.roomName = this.getRoomName?.(peer.room) || '';
      if (!known) {
        this.peers.set(peer.id, { ...peer, _rtAt: -Infinity }); // nunca recebeu posição pelo Realtime
        this.engine.upsertRemote({ id: peer.id, name: peer.username, avatar: peer.avatar, x: peer.x, y: peer.y, dir: peer.dir, pose: 'idle' });
        this.onEnter?.(peer);
      } else {
        const fresh = now - known._rtAt < ONLINE.rtFreshMs; // Realtime atualizou há pouco: ele é mais preciso
        Object.assign(known, { ...peer, _rtAt: known._rtAt, ...(fresh ? { x: known.x, y: known.y } : {}) });
        const info = { id: peer.id, name: peer.username, avatar: peer.avatar };
        if (!fresh) Object.assign(info, { x: peer.x, y: peer.y, dir: peer.dir, pose: 'idle' });
        this.engine.upsertRemote(info);
      }
    }
    for (const id of [...this.peers.keys()]) {
      if (!seen.has(id)) { this.peers.delete(id); this.engine.removeRemote(id); }
    }
    this.onPeers?.([...this.peers.values()]);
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

  _wake() {
    if (this._stopped) return;
    this._sync(this._epoch, false);
    if (!this.channel || this.channel.state !== 'joined') this._openRealtime(this._epoch);
    else this._sendPos(true);
  }

  // ───── camada 2: Realtime (movimento fluido) + chat ─────
  async _openRealtime(epoch) {
    if (this._stopped || epoch !== this._epoch || !this.shard) return;
    this._closeRealtime();
    // canais privados exigem o token do usuário já entregue ao Realtime antes de entrar
    try { await this.sb.realtime?.setAuth?.(); } catch { /* o supabase-js também faz isso sozinho */ }
    if (this._stopped || epoch !== this._epoch) return;

    const ch = this.sb.channel(`world:${this.shard}`, {
      config: { private: this.rtMode === 'private', broadcast: { self: false, ack: false } },
    });
    ch.on('broadcast', { event: 'pos' }, ({ payload }) => this._onPos(payload));
    this.channel = ch;
    ch.subscribe((status, err) => {
      if (this._stopped || epoch !== this._epoch || this.channel !== ch) return;
      if (status === 'SUBSCRIBED') {
        this.rtOk = true;
        this._sendPos(true);
        clearInterval(this._timers.keep);
        this._timers.keep = setInterval(() => this._sendPos(true), ONLINE.posKeepaliveMs);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.rtOk = false;
        console.warn('[ENEM WORLD] Realtime do mundo falhou (os jogadores continuam aparecendo pelo banco)', this.rtMode, status, err);
        if (this.rtMode === 'private' && ONLINE.allowPublicFallback) {
          this.rtMode = 'public';           // políticas do canal privado ausentes: tenta o público
          this._openRealtime(epoch);
        } else {
          clearTimeout(this._timers.rt);
          this._timers.rt = setTimeout(() => this._openRealtime(epoch), 10000);
        }
      }
    });

    // chat em canal SEPARADO: se ele falhar (tabela fora da publicação, RLS…), o resto continua funcionando
    if (ONLINE.chat.enabled) {
      const cc = this.sb.channel(`chat:${this.shard}`);
      cc.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'world_messages', filter: `shard=eq.${this.shard}` },
        ({ new: row }) => this._onMessage(row));
      this.chatChannel = cc;
      cc.subscribe((status, err) => {
        if (this._stopped || epoch !== this._epoch || this.chatChannel !== cc) return;
        this.chatOk = status === 'SUBSCRIBED';
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('[ENEM WORLD] chat indisponível', status, err);
      });
    }
  }

  _closeRealtime() {
    clearInterval(this._timers.keep);
    clearTimeout(this._timers.rt);
    for (const key of ['channel', 'chatChannel']) {
      const ch = this[key];
      this[key] = null;
      if (ch) { try { this.sb.removeChannel(ch); } catch { /* ignora */ } }
    }
    this.rtOk = false;
    this.chatOk = false;
  }

  _sendPos(force) {
    if (this._stopped || !this.channel || this.invisible || this.channel.state !== 'joined') return;
    const now = performance.now();
    const gap = this.peers.size > ONLINE.crowded ? ONLINE.posCrowdedMs : ONLINE.posMinMs;
    if (!force && now - this._lastSent < gap) return;
    this._lastSent = now;
    const s = this._snap();
    this.channel.send({ type: 'broadcast', event: 'pos', payload: { id: this.profile.id, x: s.x, y: s.y, dir: s.dir, pose: s.pose, room: s.room } });
  }

  _onPos(payload) {
    const id = payload?.id;
    const peer = typeof id === 'string' ? this.peers.get(id) : null;
    if (!peer) return; // só aceita posição de quem o banco diz que está no meu mundo
    const pos = cleanPos(payload, this._bounds());
    if (!pos) return;
    peer.x = pos.x; peer.y = pos.y; peer.room = pos.room; peer._rtAt = performance.now();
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

  /** Avatar/XP vêm do banco a cada sincronização: nada a fazer (mantido por compatibilidade). */
  refresh(profile) { this.profile = { ...this.profile, ...profile }; }

  async setInvisible(value) {
    await this.api.setInvisible(value);
    this.invisible = !!value;
    await this.reconnect(); // as regras do canal são checadas ao entrar: reentra para valer na hora
  }

  /** Bloqueio feito agora: some do mundo e do chat sem esperar. */
  blockLocal(userId) {
    this.blocked.add(userId);
    if (this.peers.delete(userId)) { this.engine.removeRemote(userId); this.onPeers?.([...this.peers.values()]); }
  }

  unblockLocal(userId) { this.blocked.delete(userId); this._sync(this._epoch, false); }

  /** @param {{away?: 'simulado'|'redacao'}} [opts]  away: continua online no banco enquanto faz prova/redação */
  stop({ away } = {}) {
    if (this._stopped) return;
    this._stopped = true;
    this._epoch++;
    Object.values(this._timers).forEach((t) => { clearInterval(t); clearTimeout(t); });
    this._timers = {};
    this._offs.forEach((f) => f());
    this._offs = [];
    this._closeRealtime();
    this._clearPeers();
    this.api.unwatchToken?.();
    if (away) {
      this.api.heartbeat(null, away, null, null, null, this.worldId).catch(() => {});
      startAway(this.api, away, this.worldId);
    } else {
      this.api.leave();
    }
  }
}

/** Cria a presença certa: real no modo Supabase, "nula" no modo local. */
export function createWorldPresence(opts) {
  const sb = socialApi.supa();
  // sem mundo escolhido (ou modo local) o jogador explora sozinho: nenhuma conexão com o banco
  if (!ONLINE.enabled || !sb || !opts.worldId) return new NullPresence();
  return new WorldPresence({ sb, ...opts });
}
