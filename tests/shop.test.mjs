import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalBackend } from '../src/services/local-backend.js';
import { SupabaseBackend } from '../src/services/supabase-backend.js';
import { SHOP_ITEMS, shopItem, itemForAccessory } from '../src/data/shop-items.js';
import { PREMIUM_ACCESSORIES, ACCESSORIES, sanitizeAvatar, isPremiumAccessory } from '../src/data/avatar-parts.js';
import { REWARDS } from '../src/config.js';
import { rewardFor } from '../src/utils/progression.js';
import { spliceCatalog } from '../scripts/gen-loja-sql.mjs';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
async function fresh(coins = 0) {
  const b = await new LocalBackend({ storage: mem() }).init();
  await b.signUp({ email: 'a@b.com', password: '123456', username: 'comprador' });
  b._me().coins = coins;
  return b;
}

test('recompensas: errar = 2 XP e 1 moeda; acertar = 25 XP e 5 moedas', () => {
  assert.deepEqual(rewardFor(false), { xp: 2, coins: 1 });
  assert.deepEqual(rewardFor(true), { xp: 25, coins: 5 });
  assert.deepEqual(REWARDS.wrong, { xp: 2, coins: 1 });
});

test('o SQL do servidor usa as mesmas recompensas do jogo', () => {
  const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  assert.match(sql, /v_xp := case when v_rew then case when v_ok then 25 else 2 end else 0 end;/);
  assert.match(sql, /v_coins := case when v_rew then case when v_ok then 5 else 1 end else 0 end;/);
});

test('catálogo: ids únicos, preços inteiros, cada item libera uma peça que existe no personagem (e vice-versa)', () => {
  assert.equal(new Set(SHOP_ITEMS.map((i) => i.id)).size, SHOP_ITEMS.length);
  for (const i of SHOP_ITEMS) {
    assert.ok(Number.isInteger(i.preco) && i.preco > 0, i.id);
    assert.ok(i.nome && i.icon && i.desc, i.id);
    assert.ok(isPremiumAccessory(i.acc), `${i.id}: acessório ${i.acc} não existe no avatar`);
  }
  for (const a of PREMIUM_ACCESSORIES) assert.ok(itemForAccessory(a.id), `${a.id} não está à venda`);
  assert.ok(!PREMIUM_ACCESSORIES.some((a) => ACCESSORIES.some((f) => f.id === a.id)), 'peça da loja repetida entre as gratuitas');
});

test('supabase/04-loja.sql tem exatamente o catálogo do jogo (rode `npm run gen:loja` se este teste falhar)', () => {
  const sql = readFileSync(new URL('../supabase/04-loja.sql', import.meta.url), 'utf8');
  assert.equal(spliceCatalog(sql), sql);
});

test('avatar: peças da loja são aceitas pelo sanitizador; lixo continua sendo descartado', () => {
  const a = sanitizeAvatar({ accessories: ['coroa', 'oculos', 'hacker', 7, 'coroa'] });
  assert.deepEqual(a.accessories, ['coroa', 'oculos']);
});

test('comprar: desconta moedas, guarda no inventário e aparece no perfil', async () => {
  const b = await fresh(100);
  const r = await b.buyItem('acc-laco');
  assert.equal(r.itemId, 'acc-laco'); assert.equal(r.preco, 40);
  assert.equal(r.profile.coins, 60);
  assert.deepEqual(r.profile.inventory, ['acc-laco']);
  assert.deepEqual((await b.loadProfile()).inventory, ['acc-laco']);
});

test('comprar: sem saldo, repetido e inexistente são recusados sem cobrar', async () => {
  const b = await fresh(50);
  await assert.rejects(() => b.buyItem('acc-coroa'), /faltam 250/);
  assert.equal((await b.loadProfile()).coins, 50);
  await b.buyItem('acc-laco');
  await assert.rejects(() => b.buyItem('acc-laco'), /já tem/);
  await assert.rejects(() => b.buyItem('acc-nao-existe'), /não encontrado/);
  assert.equal((await b.loadProfile()).coins, 10);
});

test('só veste o que comprou (loja) e acessórios gratuitos continuam livres', async () => {
  const b = await fresh(500);
  const base = (await b.loadProfile()).avatar;
  await assert.rejects(() => b.saveAvatar({ ...base, accessories: ['coroa'] }), /não comprou/);
  const free = await b.saveAvatar({ ...base, accessories: ['oculos', 'bone'] });
  assert.deepEqual(free.avatar.accessories, ['oculos', 'bone']);
  await b.buyItem('acc-coroa');
  const worn = await b.saveAvatar({ ...base, accessories: ['coroa', 'bone'] });
  assert.deepEqual(worn.avatar.accessories, ['coroa', 'bone']);
});

test('listShop devolve o catálogo no formato público', async () => {
  const b = await fresh();
  const list = await b.listShop();
  assert.equal(list.length, SHOP_ITEMS.length);
  assert.deepEqual(Object.keys(list[0]).sort(), ['acc', 'categoria', 'desc', 'icon', 'id', 'nome', 'preco']);
  assert.equal(shopItem(list[0].id).preco, list[0].preco);
});

// ───────── Supabase: o jogo só repassa; quem decide é o servidor ─────────
test('Supabase: listShop mapeia shop_items e buyItem chama o RPC buy_item', async () => {
  const b = new SupabaseBackend({});
  const calls = [];
  b.sb = {
    from: (t) => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [{ id: 'acc-laco', categoria: 'acessorio', nome: 'Laço', preco_moedas: 40, dados: { acc: 'laco', icon: '🎀', desc: 'x' } }], error: null }) }) }) }),
    rpc: async (name, args) => { calls.push([name, args]); return { data: { item_id: args.p_item_id, preco: 40, coins: 60 }, error: null }; },
  };
  const list = await b.listShop();
  assert.deepEqual(list, [{ id: 'acc-laco', categoria: 'acessorio', nome: 'Laço', preco: 40, acc: 'laco', icon: '🎀', desc: 'x' }]);
  b.loadProfile = async () => ({ coins: 60, inventory: ['acc-laco'] });
  const r = await b.buyItem('acc-laco');
  assert.deepEqual(calls, [['buy_item', { p_item_id: 'acc-laco' }]]);
  assert.equal(r.preco, 40); assert.equal(r.profile.coins, 60);
});

test('Supabase: erro do servidor na compra chega como mensagem em português', async () => {
  const b = new SupabaseBackend({});
  b.sb = { rpc: async () => ({ data: null, error: { message: 'Moedas insuficientes: faltam 240 moedas.' } }) };
  await assert.rejects(() => b.buyItem('acc-coroa'), /faltam 240/);
});
