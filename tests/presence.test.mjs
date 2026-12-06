import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { WorldPresence, cleanPos, cleanPeer, activityOf, describeActivity, NullPresence, leaveNow } from '../src/services/presence.js';
import { ONLINE } from '../src/config.js';

const bounds = { w: 1000, h: 800 };
const ME = '00000000-0000-0000-0000-00000000000a';
const BIA = '00000000-0000-0000-0000-00000000000b';
const CAIO = '00000000-0000-0000-0000-00000000000c';
const WORLD = '11111111-2222-3333-4444-555555555555';
const tick = () => new Promise((r) => setImmediate(r));

/* ───────── doubles: engine, Realtime e API social ───────── */
function fakeEngine() {
  const remotes = new Map(); const handlers = {}; const said = [];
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
      name, opts, state: 'joined', sent: [], handlers: {},
      on(type, filter, cb) { (ch.handlers[`${type}:${filter.event}`] ||= []).push(cb); return ch; },
      subscribe(cb) { ch.statusCb = cb; return ch; },
      send(msg) { ch.sent.push(msg); return Promise.resolve('ok'); },
      fire(type, event, payload) { (ch.handlers[`${type}:${event}`] || []).forEach((f) => f(payload)); },
    };
    sb.channels.push(ch);
    return ch;
  };
  sb.removeChannel = (ch) => sb.removed.push(ch.name);
  return sb;
}
const row = (userId, username, extra = {}) => ({ userId, username, avatar: {}, xp: 5, room: 'escola', activity: 'walking', x: 50, y: 60, dir: 'left', ...extra });
function fakeApi(over = {}) {
  const api = {
    calls: [], rows: [], shard: 'main-1', invisible: false,
    async heartbeat(room, act, x, y, dir, worldId) { api.calls.push(['hb', room, act, x, y, dir, worldId]); return { shard: api.shard, invisible: api.invisible, muted: false }; },
    async worldPeers() { return api.rows; },
    async leave() { api.calls.push(['leave']); },
    listBlocked: async () => [], setInvisible: async (v) => { api.calls.push(['inv', v]); },
    watchToken: async () => {}, unwatchToken() {}, leaveBeacon() {},
    ...over,
  };
  return api;
}
const live = [];
after(async () => { live.forEach((p) => p.stop()); await leaveNow({ leave: async () => {} }); }); // encerra timers

async function setup(over = {}) {
  const sb = fakeSb(); const engine = fakeEngine(); const api = fakeApi(over.api);
  const events = { peers: [], chat: [], status: [], enter: [], kicked: [] };
  const p = new WorldPresence({
    sb, engine, api, worldId: WORLD, profile: { id: ME, username: 'ana', avatar: {}, xp: 10 },
    onKicked: (m) => events.kicked.push(m),
    onPeers: (l) => events.peers.push(l.map((x) => x.username)), onChat: (m) => events.chat.push(m),
    onStatus: (s, d) => events.status.push([s, d]), onEnter: (x) => events.enter.push(x.username), getRoomName: (id) => id,
  });
  live.push(p);
  await p.start();
  await tick(); await tick();
  const world = () => sb.channels.find((c) => c.name.startsWith('world:'));
  const chat = () => sb.channels.find((c) => c.name.startsWith('chat:'));
  return { p, sb, engine, api, events, world, chat };
}
const sync = async (p) => { await p._sync(p._epoch, false); };

/* ───────── funções puras ───────── */
test('cleanPos limita coordenadas e rejeita lixo', () => {
  assert.deepEqual(cleanPos({ x: -50, y: 99999, dir: 'up', pose: 'study', room: 'lab' }, bounds), { x: 0, y: 800, dir: 'up', pose: 'study', room: 'lab' });
  assert.equal(cleanPos({ x: 'a', y: 1 }, bounds), null);
  assert.equal(cleanPos({ x: NaN, y: 1 }, bounds), null);
  assert.equal(cleanPos(null, bounds), null);
  const c = cleanPos({ x: 1, y: 2, dir: 'sideways', pose: 'walk', room: 'x'.repeat(200) }, bounds);
  assert.equal(c.dir, 'down'); assert.equal(c.pose, 'idle'); assert.equal(c.room.length, 40);
});
test('cleanPeer valida usuário, usa posição reserva e higieniza', () => {
  const fb = { x: 7, y: 8 };
  assert.equal(cleanPeer(row(BIA, '<img src=x>'), bounds, fb), null);
  assert.equal(cleanPeer(row(BIA, 'ab'), bounds, fb), null);
  assert.equal(cleanPeer({ username: 'bia' }, bounds, fb), null);
  const m = cleanPeer(row(BIA, 'bia_01', { xp: -9, avatar: 'lixo', activity: 'hackeando', x: null, y: null, dir: null }), bounds, fb);
  assert.equal(m.xp, 0); assert.equal(m.activity, 'walking'); assert.equal(typeof m.avatar, 'object');
  assert.deepEqual([m.x, m.y, m.dir], [7, 8, 'down']);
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
  assert.equal(n.enabled, false); assert.equal(n.peerName('x'), null); assert.equal(n.diag().status, 'offline');
});

/* ───────── camada do banco: é ela que faz os jogadores aparecerem ───────── */
test('envia minha posição ao banco e fica online', async () => {
  const { api, p, events } = await setup();
  assert.deepEqual(api.calls[0], ['hb', 'escola', 'idle', 100, 120, 'down', WORLD]);
  assert.equal(p.status, 'online');
  assert.ok(events.status.some(([s]) => s === 'online'));
});
test('JOGADORES APARECEM só pelo banco, mesmo com o Realtime quebrado', async () => {
  const { api, p, engine, world, events } = await setup();
  world().statusCb('CHANNEL_ERROR', new Error('Unauthorized'));   // privado falha → plano B
  await tick(); await tick();
  const w2 = p.sb.channels.filter((c) => c.name.startsWith('world:')).at(-1);
  w2.statusCb('CHANNEL_ERROR', new Error('sem acesso público'));  // público também falha
  api.rows = [row(BIA, 'bia', { x: 300, y: 400 }), row(CAIO, 'caio')];
  await sync(p);
  assert.deepEqual([...engine.remotes.keys()].sort(), [BIA, CAIO]);
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y], [300, 400]);
  assert.equal(engine.remotes.get(BIA).name, 'bia');
  assert.deepEqual(events.enter.sort(), ['bia', 'caio']);
  assert.equal(p.status, 'online');
  assert.equal(p.diag().rtOk, false);
  assert.equal(p.diag().peers, 2);
});
test('a cada sincronização o outro jogador anda; quem sai some; ignora a si mesmo', async () => {
  const { api, p, engine } = await setup();
  api.rows = [row(BIA, 'bia', { x: 10, y: 10 }), row(ME, 'ana')];
  await sync(p);
  assert.deepEqual([...engine.remotes.keys()], [BIA]);
  api.rows = [row(BIA, 'bia', { x: 90, y: 40, dir: 'right' }), row(CAIO, 'caio')];
  await sync(p);
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y, engine.remotes.get(BIA).dir], [90, 40, 'right']);
  api.rows = [row(CAIO, 'caio')];
  await sync(p);
  assert.deepEqual([...engine.remotes.keys()], [CAIO]);
});
test('nome e avatar vêm do banco: dados inválidos são descartados', async () => {
  const { api, p, engine } = await setup();
  api.rows = [row(BIA, '<script>alert(1)</script>'), row(CAIO, 'caio')];
  await sync(p);
  assert.deepEqual([...engine.remotes.keys()], [CAIO]);
});
test('respeita o máximo de jogadores desenhados', async () => {
  const { api, p, engine } = await setup();
  api.rows = Array.from({ length: ONLINE.maxRemotes + 10 }, (_, i) => row(`id-${i}`, `user${String(i).padStart(3, '0')}`));
  await sync(p);
  assert.equal(engine.remotes.size, ONLINE.maxRemotes);
});
test('bloqueados não aparecem no mundo nem no chat', async () => {
  const { api, p, engine, chat, events } = await setup({ api: { listBlocked: async () => [{ userId: CAIO }] } });
  api.rows = [row(BIA, 'bia'), row(CAIO, 'caio')];
  await sync(p);
  assert.deepEqual([...engine.remotes.keys()], [BIA]);
  chat().fire('postgres_changes', 'INSERT', { new: { id: 1, user_id: CAIO, username: 'caio', body: 'oi' } });
  assert.equal(events.chat.length, 0);
  p.blockLocal(BIA);
  assert.equal(engine.remotes.size, 0);
});
test('mudar de mundo (servidor reatribui) limpa os jogadores e reabre os canais', async () => {
  const { api, p, engine, sb } = await setup();
  api.rows = [row(BIA, 'bia')];
  await sync(p);
  assert.equal(engine.remotes.size, 1);
  api.shard = 'main-2'; api.rows = [row(CAIO, 'caio')];
  await sync(p); await tick(); await tick();
  assert.deepEqual([...engine.remotes.keys()], [CAIO]);
  assert.ok(sb.channels.some((c) => c.name === 'world:main-2'));
  assert.ok(sb.removed.includes('world:main-1'));
});
test('falha do banco: aviso na primeira vez, e recupera sozinho depois', async () => {
  let fail = true;
  const { p, events, engine, api } = await setup({ api: { worldPeers: async () => { if (fail) throw new Error('O módulo online ainda não foi instalado'); return [row(BIA, 'bia')]; } } });
  assert.equal(p.status, 'offline');
  assert.match(events.status.at(-1)[1], /módulo online/);
  assert.equal(engine.remotes.size, 0);
  fail = false;
  await p.reconnect(); await tick();
  assert.equal(p.status, 'online');
  assert.equal(engine.remotes.size, 1);
  assert.ok(api.calls.length >= 2);
});

/* ───────── camada Realtime: só suaviza ───────── */
test('abre canal privado world:<shard> e chat separado', async () => {
  const { world, chat, p } = await setup();
  assert.equal(world().name, 'world:main-1');
  assert.equal(world().opts.config.private, true);
  assert.ok(chat());
  world().statusCb('SUBSCRIBED');
  assert.equal(p.diag().rtOk, true);
  assert.equal(world().sent.at(-1).event, 'pos');
  assert.equal(world().sent.at(-1).payload.id, ME);
});
test('posição em tempo real: só de quem o banco listou; coordenadas limitadas', async () => {
  const { api, p, engine, world } = await setup();
  api.rows = [row(BIA, 'bia')];
  await sync(p);
  world().fire('broadcast', 'pos', { payload: { id: BIA, x: 300, y: 400, dir: 'right', pose: 'walk', room: 'lab' } });
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y, engine.remotes.get(BIA).dir], [300, 400, 'right']);
  assert.equal(engine.remotes.get(BIA).pose, 'idle');
  world().fire('broadcast', 'pos', { payload: { id: BIA, x: 1e9, y: -1e9 } });
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y], [1000, 0]);
  world().fire('broadcast', 'pos', { payload: { id: CAIO, x: 5, y: 5 } });
  world().fire('broadcast', 'pos', { payload: { id: { evil: 1 }, x: 5, y: 5 } });
  world().fire('broadcast', 'pos', {});
  assert.equal(engine.remotes.size, 1);
});
test('posição do Realtime recente vale mais que a do banco; depois a do banco assume', async () => {
  const { api, p, engine, world } = await setup();
  api.rows = [row(BIA, 'bia', { x: 10, y: 10 })];
  await sync(p);
  world().fire('broadcast', 'pos', { payload: { id: BIA, x: 500, y: 500, dir: 'up', pose: 'idle', room: 'escola' } });
  api.rows = [row(BIA, 'bia', { x: 480, y: 490 })];   // banco está ~3 s atrasado
  await sync(p);
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y], [500, 500]);
  p.peers.get(BIA)._rtAt = -Infinity;                         // Realtime ficou mudo
  await sync(p);
  assert.deepEqual([engine.remotes.get(BIA).x, engine.remotes.get(BIA).y], [480, 490]);
});
test('plano B: canal privado recusado → tenta o público e mostra no diagnóstico', async () => {
  const { sb, p, world } = await setup();
  world().statusCb('CHANNEL_ERROR', new Error('Unauthorized'));
  await tick(); await tick();
  const worlds = sb.channels.filter((c) => c.name.startsWith('world:'));
  assert.equal(worlds.length, 2);
  assert.equal(worlds[1].opts.config.private, false);
  assert.equal(p.diag().mode, 'public');
  worlds[1].statusCb('SUBSCRIBED');
  assert.equal(p.diag().rtOk, true);
});
test('falha do chat não derruba o mundo', async () => {
  const { p, world, chat, api, engine } = await setup();
  chat().statusCb('CHANNEL_ERROR', new Error('mismatch'));
  assert.equal(p.diag().chatOk, false);
  api.rows = [row(BIA, 'bia')];
  await sync(p);
  assert.equal(engine.remotes.size, 1);
  assert.equal(p.status, 'online');
  assert.equal(world().opts.config.private, true);
});
test('só envia posição no ritmo certo', async () => {
  const { world, engine } = await setup();
  world().statusCb('SUBSCRIBED');
  const base = world().sent.length;
  engine.handlers.state({}); engine.handlers.state({});
  assert.ok(world().sent.length - base <= 1);
});
test('chat: balão do remetente; limita tamanho; ignora lixo', async () => {
  const { api, p, engine, chat, events } = await setup();
  api.rows = [row(BIA, 'bia')];
  await sync(p);
  chat().fire('postgres_changes', 'INSERT', { new: { id: 7, user_id: BIA, username: 'bia', body: 'bora estudar!', created_at: 'x' } });
  chat().fire('postgres_changes', 'INSERT', { new: { id: 8, user_id: ME, username: 'ana', body: 'bora!' } });
  chat().fire('postgres_changes', 'INSERT', { new: { id: 9, user_id: BIA, username: 'bia', body: 'x'.repeat(500) } });
  chat().fire('postgres_changes', 'INSERT', { new: null });
  chat().fire('postgres_changes', 'INSERT', { new: { id: 10, user_id: BIA, body: 42 } });
  assert.equal(events.chat.length, 3);
  assert.equal(events.chat[2].body.length, ONLINE.chat.maxLen);
  assert.deepEqual(engine.said[0], [BIA, 'bora estudar!']);
  assert.deepEqual(engine.said[1], ['me', 'bora!']);
});
test('invisível: não envia posição pelo Realtime', async () => {
  const { p, world, engine } = await setup({ api: { invisible: true } });
  world()?.statusCb('SUBSCRIBED');
  engine.handlers.state({});
  assert.equal(world()?.sent.length ?? 0, 0);
  assert.equal(p.status, 'invisible');
});
test('stop: fecha canais, remove remotos e sai (ou fica "away" em prova/redação)', async () => {
  const a = await setup();
  a.api.rows = [row(BIA, 'bia')];
  await sync(a.p);
  a.p.stop();
  assert.deepEqual(a.sb.removed.sort(), ['chat:main-1', 'world:main-1']);
  assert.equal(a.engine.remotes.size, 0);
  assert.ok(a.api.calls.some((c) => c[0] === 'leave'));
  a.p.stop(); // idempotente

  const b = await setup();
  b.p.stop({ away: 'simulado' });
  assert.ok(b.api.calls.some((c) => c[0] === 'hb' && c[2] === 'simulado'));
  assert.ok(!b.api.calls.some((c) => c[0] === 'leave'));
  await leaveNow(b.api); // limpa o timer "away"
});

/* ───────── mundos privados ───────── */
test('todo batimento informa o mundo escolhido (o servidor confere se a pessoa é membro)', async () => {
  const { api, p } = await setup();
  await sync(p); await sync(p);
  const hbs = api.calls.filter((c) => c[0] === 'hb');
  assert.ok(hbs.length >= 3);
  assert.ok(hbs.every((c) => c[6] === WORLD));
});

test('removido do mundo (WD001): para tudo, sai do canal e avisa o jogo para voltar ao lobby', async () => {
  const { api, p, sb, engine, events } = await setup();
  api.rows = [row(BIA, 'bia')];
  await sync(p);
  assert.equal(engine.remotes.size, 1);
  api.heartbeat = async () => { const e = new Error('Você não faz parte deste mundo (ou ele foi excluído).'); e.code = 'WD001'; throw e; };
  await sync(p);
  assert.equal(events.kicked.length, 1);
  assert.match(events.kicked[0], /não faz parte/);
  assert.equal(engine.remotes.size, 0);
  assert.ok(sb.removed.includes('world:main-1'));
  await sync(p);                     // depois de parar não insiste
  assert.equal(events.kicked.length, 1);
});

test('erro comum de rede NÃO expulsa do mundo', async () => {
  const { api, p, events } = await setup();
  api.heartbeat = async () => { throw new Error('Sem conexão. Tente de novo.'); };
  await sync(p); await sync(p); await sync(p);
  assert.equal(events.kicked.length, 0);
  assert.equal(p.status, 'offline');
});

test('prova/redação: o batimento "away" continua no mesmo mundo', async () => {
  const b = await setup();
  b.p.stop({ away: 'redacao' });
  const away = b.api.calls.filter((c) => c[0] === 'hb' && c[2] === 'redacao');
  assert.equal(away.length, 1);
  assert.equal(away[0][6], WORLD);
  await leaveNow(b.api);
});
