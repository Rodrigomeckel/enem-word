import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { WorldPresence, cleanPos, cleanMeta, activityOf, describeActivity, NullPresence, leaveNow } from '../src/services/presence.js';
import { ONLINE } from '../src/config.js';

const bounds = { w: 1000, h: 800 };
const ME = '00000000-0000-0000-0000-00000000000a';
const BIA = '00000000-0000-0000-0000-00000000000b';
const CAIO = '00000000-0000-0000-0000-00000000000c';

/* ───────── doubles: engine, canal do Realtime e API social ───────── */
function fakeEngine() {
  const remotes = new Map();
  const handlers = {};
  const said = [];
  return {
    worldW: bounds.w, worldH: bounds.h, remotes, handlers, said,
    player: { x: 100, y: 120, say: (t) => said.push(['me', t]) },
    snap: { x: 100, y: 120, dir: 'down', pose: 'idle', room: 'escola' },
    snapshot() { return this.snap; },
    on(evt, fn) { handlers[evt] = fn; return () => delete handlers[evt]; },
    upsertRemote(i) {
      const r = remotes.get(i.id) || { id: i.id, say: (t) => said.push([i.id, t]) };
      Object.assign(r, Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined)));
      remotes.set(i.id, r);
    },
    removeRemote(id) { remotes.delete(id); },
  };
}
function fakeSb() {
  const sb = { channels: [], removed: [] };
  sb.channel = (name, opts) => {
    const ch = {
      name, opts, state: 'joined', sent: [], tracked: [], handlers: {}, pstate: {},
      on(type, filter, cb) { (ch.handlers[`${type}:${filter.event}`] ||= []).push(cb); return ch; },
      subscribe(cb) { ch.statusCb = cb; return ch; },
      track(meta) { ch.tracked.push(meta); return Promise.resolve('ok'); },
      send(msg) { ch.sent.push(msg); return Promise.resolve('ok'); },
      presenceState() { return ch.pstate; },
      fire(type, event, payload) { (ch.handlers[`${type}:${event}`] || []).forEach((f) => f(payload)); },
    };
    sb.channels.push(ch);
    return ch;
  };
  sb.removeChannel = (ch) => sb.removed.push(ch.name);
  return sb;
}
function fakeApi(over = {}) {
  const calls = [];
  return {
    calls,
    heartbeat: async (room, act) => { calls.push(['hb', room, act]); return { shard: 'main-1', invisible: false, muted: false }; },
    leave: async () => { calls.push(['leave']); },
    listBlocked: async () => [],
    setInvisible: async (v) => { calls.push(['inv', v]); },
    // o servidor é quem diz quem é cada um (id → perfil público); ids "id-N" viram user00N
    fetchProfiles: async (ids) => ids.filter((id) => !String(id).startsWith('fake-')).map((id) => ({ userId: id, username: NAMES[id] || `user${String(id).replace(/\D/g, '').padStart(3, '0')}`, avatar: {}, xp: 5 })),
    watchToken: async () => {}, unwatchToken() {}, leaveBeacon() {},
    ...over,
  };
}
const NAMES = { [BIA]: 'bia', [CAIO]: 'caio' };
const tick = () => new Promise((r) => setImmediate(r));
const sync = async (ch) => { ch.fire('presence', 'sync'); await tick(); await tick(); };
const live = [];
after(async () => { live.forEach((p) => p.stop()); await leaveNow({ leave: async () => {} }); }); // encerra timers (senão o runner não termina)

async function setup(over = {}) {
  const sb = fakeSb(); const engine = fakeEngine(); const api = fakeApi(over.api);
  const events = { peers: [], chat: [], status: [], enter: [] };
  const p = new WorldPresence({
    sb, engine, api, profile: { id: ME, username: 'ana', avatar: {}, xp: 10 },
    onPeers: (l) => events.peers.push(l.map((x) => x.username)), onChat: (m) => events.chat.push(m),
    onStatus: (s) => events.status.push(s), onEnter: (x) => events.enter.push(x.username), getRoomName: (id) => id,
  });
  live.push(p);
  await p.start();
  const ch = sb.channels.find((c) => c.name.startsWith('world:'));
  const chatCh = sb.channels.find((c) => c.name.startsWith('chat:'));
  ch.statusCb('SUBSCRIBED');
  return { p, sb, engine, api, ch, chatCh, events };
}
const meta = (username, extra = {}) => ({ username, avatar: {}, xp: 5, room: 'escola', activity: 'walking', x: 50, y: 60, dir: 'left', ...extra });

/* ───────── funções puras ───────── */
test('cleanPos limita coordenadas e rejeita lixo', () => {
  assert.deepEqual(cleanPos({ x: -50, y: 99999, dir: 'up', pose: 'study', room: 'lab' }, bounds), { x: 0, y: 800, dir: 'up', pose: 'study', room: 'lab' });
  assert.equal(cleanPos({ x: 'a', y: 1 }, bounds), null);
  assert.equal(cleanPos({ x: NaN, y: 1 }, bounds), null);
  assert.equal(cleanPos(null, bounds), null);
  const c = cleanPos({ x: 1, y: 2, dir: 'sideways', pose: 'walk', room: 'x'.repeat(200) }, bounds);
  assert.equal(c.dir, 'down'); assert.equal(c.pose, 'idle'); assert.equal(c.room.length, 40);
});
test('cleanMeta só aceita usernames válidos e higieniza o resto', () => {
  const fb = { x: 1, y: 1 };
  assert.equal(cleanMeta({ username: '<img src=x>' }, bounds, fb), null);
  assert.equal(cleanMeta({ username: 'ab' }, bounds, fb), null);
  assert.equal(cleanMeta('x', bounds, fb), null);
  const m = cleanMeta({ username: 'bia_01', xp: -9, avatar: 'lixo', activity: 'hackeando' }, bounds, fb);
  assert.equal(m.username, 'bia_01'); assert.equal(m.xp, 0); assert.equal(m.activity, 'walking'); assert.equal(typeof m.avatar, 'object');
  assert.deepEqual([m.x, m.y], [1, 1]);
});
test('activityOf / describeActivity', () => {
  assert.equal(activityOf({ pose: 'study' }), 'studying');
  assert.equal(activityOf({ pose: 'walk' }), 'walking');
  assert.equal(activityOf({ pose: 'idle' }), 'idle');
  assert.equal(describeActivity({ activity: 'simulado' }), 'Fazendo um simulado');
  assert.equal(describeActivity({ activity: 'studying', roomName: 'Biblioteca' }), 'Estudando na biblioteca');
});
test('NullPresence (modo local) não faz nada e não quebra', async () => {
  const n = new NullPresence();
  await n.start(); n.stop({ away: 'simulado' }); n.refresh({}); await n.setInvisible(true);
  assert.equal(n.enabled, false); assert.equal(n.peerName('x'), null);
});

/* ───────── presença ───────── */
test('entra no shard do servidor, num canal privado, anunciando a si mesmo', async () => {
  const { ch, api, events, p } = await setup();
  assert.equal(ch.name, 'world:main-1');
  assert.equal(ch.opts.config.private, true);
  assert.equal(ch.opts.config.presence.key, ME);
  assert.deepEqual(api.calls[0], ['hb', 'escola', 'idle']);
  assert.equal(ch.tracked.length, 1);
  assert.equal(ch.tracked[0].username, 'ana');
  assert.equal(ch.sent[0].event, 'pos');
  assert.equal(p.status, 'online');
  assert.ok(events.status.includes('online'));
});
test('sync de presença cria e remove jogadores remotos (e ignora a si mesmo)', async () => {
  const { ch, engine, events } = await setup();
  ch.pstate = { [ME]: [meta('ana')], [BIA]: [meta('bia'), meta('bia', { x: 70 })], [CAIO]: [meta('caio')] };
  await sync(ch);
  assert.deepEqual([...engine.remotes.keys()].sort(), [BIA, CAIO]);
  assert.equal(engine.remotes.get(BIA).x, 70); // usa a presença mais recente
  assert.deepEqual(events.enter.sort(), ['bia', 'caio']);
  ch.pstate = { [ME]: [meta('ana')], [CAIO]: [meta('caio')] };
  await sync(ch);
  assert.deepEqual([...engine.remotes.keys()], [CAIO]);
  assert.deepEqual(events.peers.at(-1), ['caio']);
});
test('identidade vem do servidor: nome anunciado é ignorado e contas inexistentes não aparecem', async () => {
  const { ch, engine } = await setup();
  ch.pstate = {
    [BIA]: [meta('professor_caio')],                 // diz ser outra pessoa: vale o nome do banco ("bia")
    'fake-1': [meta('hacker01')],                    // não existe em public_profiles
  };
  await sync(ch);
  assert.equal(engine.remotes.get(BIA).name, 'bia');
  assert.equal(engine.remotes.has('fake-1'), false);
});
test('sem confirmação do servidor ninguém é desenhado (e tenta de novo)', async () => {
  const { ch, engine, p } = await setup({ api: { fetchProfiles: async () => { throw new Error('rede'); } } });
  ch.pstate = { [BIA]: [meta('bia')] };
  await sync(ch);
  assert.equal(engine.remotes.size, 0);
  assert.equal(p._pending.size, 0);
});
test('posição: só de quem está na presença; coordenadas limitadas; sem spoof de identidade inválida', async () => {
  const { ch, engine } = await setup();
  ch.pstate = { [BIA]: [meta('bia')] };
  await sync(ch);
  ch.fire('broadcast', 'pos', { payload: { id: BIA, x: 300, y: 400, dir: 'right', pose: 'walk', room: 'lab' } });
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y, engine.remotes.get(BIA).dir], [300, 400, 'right']);
  assert.equal(engine.remotes.get(BIA).pose, 'idle');
  ch.fire('broadcast', 'pos', { payload: { id: BIA, x: 1e9, y: -1e9 } });
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y], [1000, 0]);
  ch.fire('broadcast', 'pos', { payload: { id: CAIO, x: 5, y: 5 } });           // não está na presença
  ch.fire('broadcast', 'pos', { payload: { id: { evil: 1 }, x: 5, y: 5 } });    // id inválido
  ch.fire('broadcast', 'pos', {});
  assert.equal(engine.remotes.has(CAIO), false);
  assert.equal(engine.remotes.size, 1);
});
test('respeita o máximo de jogadores desenhados', async () => {
  const { ch, engine } = await setup();
  const st = {};
  for (let i = 0; i < ONLINE.maxRemotes + 10; i++) st[`id-${i}`] = [meta(`user${String(i).padStart(3, '0')}`)];
  ch.pstate = st;
  await sync(ch);
  assert.equal(engine.remotes.size, ONLINE.maxRemotes);
});
test('bloqueados não aparecem no mundo nem no chat', async () => {
  const { ch, chatCh, engine, events, p } = await setup({ api: { listBlocked: async () => [{ userId: CAIO }] } });
  ch.pstate = { [BIA]: [meta('bia')], [CAIO]: [meta('caio')] };
  await sync(ch);
  assert.deepEqual([...engine.remotes.keys()], [BIA]);
  chatCh.fire('postgres_changes', 'INSERT', { new: { id: 1, user_id: CAIO, username: 'caio', body: 'oi' } });
  assert.equal(events.chat.length, 0);
  p.blockLocal(BIA);
  assert.equal(engine.remotes.size, 0);
});
test('chat: mensagens viram balão do remetente; limita tamanho; ignora lixo', async () => {
  const { ch, chatCh, engine, events } = await setup();
  ch.pstate = { [BIA]: [meta('bia')] };
  await sync(ch);
  chatCh.fire('postgres_changes', 'INSERT', { new: { id: 7, user_id: BIA, username: 'bia', body: 'bora estudar!', created_at: 'x' } });
  chatCh.fire('postgres_changes', 'INSERT', { new: { id: 8, user_id: ME, username: 'ana', body: 'bora!' } });
  chatCh.fire('postgres_changes', 'INSERT', { new: { id: 9, user_id: BIA, username: 'bia', body: 'x'.repeat(500) } });
  chatCh.fire('postgres_changes', 'INSERT', { new: null });
  chatCh.fire('postgres_changes', 'INSERT', { new: { id: 10, user_id: BIA, body: 42 } });
  assert.equal(events.chat.length, 3);
  assert.equal(events.chat[0].mine, false); assert.equal(events.chat[1].mine, true);
  assert.equal(events.chat[2].body.length, ONLINE.chat.maxLen);
  assert.deepEqual(engine.said[0], [BIA, 'bora estudar!']);
  assert.deepEqual(engine.said[1], ['me', 'bora!']);
});
test('só envia posição quando está online e respeita o intervalo mínimo', async () => {
  const { ch, engine } = await setup();
  const base = ch.sent.length;
  engine.handlers.state({ x: 1, y: 1, dir: 'down', pose: 'walk', room: 'escola' });
  engine.handlers.state({ x: 2, y: 1, dir: 'down', pose: 'walk', room: 'escola' }); // dentro do intervalo
  assert.ok(ch.sent.length - base <= 1);
});
test('mudar de sala atualiza a presença', async () => {
  const { ch, engine } = await setup();
  const before = ch.tracked.length;
  engine.snap = { ...engine.snap, room: 'biblioteca' };
  engine.handlers.state({ ...engine.snap });
  assert.equal(ch.tracked.length, before + 1);
  assert.equal(ch.tracked.at(-1).room, 'biblioteca');
});
test('invisível: não anuncia nem envia posição', async () => {
  const { p, sb, engine } = await setup({ api: { heartbeat: async () => ({ shard: 'main-1', invisible: true, muted: false }) } });
  const ch = sb.channels.find((c) => c.name.startsWith('world:')); ch.statusCb('SUBSCRIBED');
  assert.equal(ch.tracked.length, 0);
  assert.equal(ch.sent.length, 0);
  engine.handlers.state({ x: 9, y: 9, dir: 'down', pose: 'walk', room: 'escola' });
  assert.equal(ch.sent.length, 0);
  assert.equal(p.status, 'invisible');
});
test('falha no servidor: fica offline e tenta de novo (sem canal aberto)', async () => {
  const sb = fakeSb(); const engine = fakeEngine();
  const api = fakeApi({ heartbeat: async () => { throw new Error('O módulo online ainda não foi instalado'); } });
  const st = [];
  const p = new WorldPresence({ sb, engine, api, profile: { id: ME, username: 'ana', avatar: {}, xp: 0 }, onStatus: (s, d) => st.push([s, d]) });
  live.push(p);
  await p.start();
  assert.equal(sb.channels.length, 0);
  assert.equal(p.status, 'offline');
  assert.match(st.at(-1)[1], /módulo online/);
  p.stop();
});
test('stop: fecha o canal, remove remotos e sai (ou fica "away" em prova/redação)', async () => {
  const a = await setup();
  a.ch.pstate = { [BIA]: [meta('bia')] }; await sync(a.ch);
  a.p.stop();
  assert.deepEqual(a.sb.removed.sort(), ['chat:main-1', 'world:main-1']);
  assert.equal(a.engine.remotes.size, 0);
  assert.ok(a.api.calls.some((c) => c[0] === 'leave'));
  a.p.stop(); // idempotente

  const b = await setup();
  b.p.stop({ away: 'simulado' });
  assert.ok(b.api.calls.some((c) => c[0] === 'hb' && c[2] === 'simulado'));
  assert.ok(!b.api.calls.some((c) => c[0] === 'leave'));
  await leaveNow(b.api); // limpa o timer "away" para o teste terminar
});

test('chat em canal separado: falha do chat não derruba o mundo', async () => {
  const { sb, p, ch, chatCh } = await setup();
  chatCh.statusCb('CHANNEL_ERROR', new Error('mismatch'));
  assert.equal(p.status, 'online');
  assert.equal(p.chatOk, false);
  assert.equal(ch.opts.config.private, true);
});
test('plano B: se o canal privado for recusado, tenta o público e mostra no diagnóstico', async () => {
  const { sb, p, ch } = await setup();
  ch.statusCb('CHANNEL_ERROR', new Error('Unauthorized'));
  await tick(); await tick();
  const worlds = sb.channels.filter((c) => c.name.startsWith('world:'));
  assert.equal(worlds.length, 2);
  assert.equal(worlds[1].opts.config.private, false);
  assert.equal(p.diag().mode, 'public');
  assert.match(p.diag().error, /Unauthorized/);
  worlds[1].statusCb('SUBSCRIBED');
  assert.equal(p.status, 'online');
});
