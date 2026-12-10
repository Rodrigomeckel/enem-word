import test from 'node:test';
import assert from 'node:assert/strict';

const { store } = await import('../src/store.js');
const { startInviteWatcher, newInvites } = await import('../src/services/invites.js');

const inv = (id, owner = 'ana') => ({ id, worldId: `w${id}`, worldNome: `Mundo ${id}`, ownerUsername: owner, ownerAvatar: {}, members: [] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function fakeApi(initial = []) {
  const api = { list: initial, calls: 0, fail: false, supa: () => null,
    async myWorldInvites() { api.calls++; if (api.fail) throw new Error('Sem conexão. Tente de novo.'); return api.list; } };
  return api;
}
const start = (api, extra = {}) => {
  store.set({ worldInvites: 0, inviteTick: 0 });
  const got = [];
  const ctl = startInviteWatcher({ api, sb: null, userId: 'u1', pollMs: 1e9, onNew: (list, o) => got.push({ ids: list.map((i) => i.id), initial: o.initial }), ...extra });
  return { ctl, got };
};

test('newInvites separa só os convites que ainda não foram mostrados', () => {
  assert.deepEqual(newInvites(new Set([1, 2]), [inv(1), inv(2), inv(3)]).map((i) => i.id), [3]);
  assert.deepEqual(newInvites(new Set(), []), []);
});

test('ao entrar no jogo com convites pendentes: UM aviso resumido (não um por convite)', async () => {
  const api = fakeApi([inv(1), inv(2)]);
  const { ctl, got } = start(api);
  await wait(30);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0], { ids: [1, 2], initial: true });
  assert.equal(store.state.worldInvites, 2);
  ctl.stop();
});

test('convite novo → aviso só desse convite; repetir a consulta não avisa de novo', async () => {
  const api = fakeApi([]);
  const { ctl, got } = start(api);
  await wait(30);
  assert.equal(got.length, 0);
  const tick0 = store.state.inviteTick;
  api.list = [inv(7, 'fabi')];
  await ctl.refresh();
  assert.deepEqual(got, [{ ids: [7], initial: false }]);
  assert.equal(store.state.worldInvites, 1);
  assert.equal(store.state.inviteTick, tick0 + 1);       // as telas abertas se atualizam na hora
  await ctl.refresh(); await ctl.refresh();
  assert.equal(got.length, 1);                            // sem aviso repetido
  assert.equal(store.state.inviteTick, tick0 + 1);        // e sem atualização à toa
  api.list = [inv(7, 'fabi'), inv(8, 'caio')];
  await ctl.refresh();
  assert.deepEqual(got.at(-1), { ids: [8], initial: false });
  ctl.stop();
});

test('convite cancelado/aceito some: contador cai, telas atualizam, sem aviso', async () => {
  const api = fakeApi([inv(1), inv(2)]);
  const { ctl, got } = start(api);
  await wait(30);
  const tick = store.state.inviteTick;
  api.list = [inv(2)];
  await ctl.refresh();
  assert.equal(store.state.worldInvites, 1);
  assert.equal(store.state.inviteTick, tick + 1);
  assert.equal(got.length, 1);                            // só o resumo inicial
  ctl.stop();
});

test('falha de rede/SQL na consulta não quebra nem avisa; volta ao normal depois', async () => {
  const api = fakeApi([inv(1)]);
  api.fail = true;
  const { ctl, got } = start(api);
  await wait(30);
  assert.equal(got.length, 0);
  api.fail = false;
  await ctl.refresh();
  assert.deepEqual(got, [{ ids: [1], initial: true }]);
  ctl.stop();
});

test('Realtime: escuta só os convites feitos para esta pessoa e atualiza (com debounce); parar fecha o canal', async () => {
  const api = fakeApi([]);
  const handlers = []; const log = { removed: 0, subscribed: 0, name: null };
  const sb = {
    channel: (name) => { log.name = name; const ch = { on: (type, filter, cb) => { handlers.push({ type, filter, cb }); return ch; }, subscribe: () => { log.subscribed++; return ch; } }; return ch; },
    removeChannel: () => { log.removed++; },
  };
  store.set({ worldInvites: 0, inviteTick: 0 });
  const got = [];
  const ctl = startInviteWatcher({ api, sb, userId: 'u42', pollMs: 1e9, onNew: (l) => got.push(l.map((i) => i.id)) });
  await wait(30);
  assert.equal(log.name, 'invites:u42');
  assert.equal(log.subscribed, 1);
  assert.equal(handlers[0].type, 'postgres_changes');
  assert.equal(handlers[0].filter.table, 'world_invites');
  assert.equal(handlers[0].filter.filter, 'invited_user=eq.u42');
  const before = api.calls;
  api.list = [inv(5)];
  handlers[0].cb(); handlers[0].cb(); handlers[0].cb();   // rajada de eventos
  await wait(400);
  assert.equal(api.calls, before + 1);                    // uma só consulta
  assert.deepEqual(got, [[5]]);
  ctl.stop();
  assert.equal(log.removed, 1);
  api.list = [inv(5), inv(6)];
  handlers[0].cb(); await wait(400);
  assert.deepEqual(got, [[5]]);                           // parado: não reage mais
});

test('SQL: aceitar convite estando dentro de um mundo é recusado com WD002, e o convite chega por Realtime só para o destinatário', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../supabase/05-mundos.sql', import.meta.url), 'utf8');
  assert.match(s, /Você está dentro de um mundo agora\. Saia dele para aceitar este convite\.' using errcode = 'WD002'/);
  assert.match(s, /create policy "convites: destinatário lê" on public\.world_invites for select to authenticated using \(invited_user = auth\.uid\(\)\)/);
  assert.match(s, /alter publication supabase_realtime add table public\.world_invites/);
});
