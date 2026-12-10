import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// sessionStorage de mentira (o Node não tem)
const store = new Map();
globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { selectWorld, clearWorld, readStoredWorld } = await import('../src/services/world-session.js');
const { store: appStore } = await import('../src/store.js');
const social = await import('../src/services/social.js');
const { createWorldPresence, NullPresence } = await import('../src/services/presence.js');

const ID = '11111111-2222-3333-4444-555555555555';
const sql = (f) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8');

test('mundo escolhido fica na aba e sobrevive a recarregar', () => {
  assert.equal(readStoredWorld(), null);
  selectWorld({ id: ID, nome: 'Turma do ENEM', owner: 'ana', isOwner: true });
  assert.deepEqual(appStore.state.world, { id: ID, nome: 'Turma do ENEM', owner: 'ana', isOwner: true });
  assert.deepEqual(readStoredWorld(), { id: ID, nome: 'Turma do ENEM', owner: 'ana', isOwner: true });
  clearWorld();
  assert.equal(readStoredWorld(), null);
  assert.equal(appStore.state.world, null);
});

test('mundo escolhido é higienizado: id que não é UUID é descartado e textos são cortados', () => {
  assert.equal(selectWorld({ id: 'main-1', nome: 'x' }), null);
  assert.equal(selectWorld({ id: "'; drop table worlds; --" }), null);
  const w = selectWorld({ id: ID, nome: 'n'.repeat(80), owner: 'o'.repeat(80), isOwner: 1 });
  assert.equal(w.nome.length, 30); assert.equal(w.owner.length, 20); assert.equal(w.isOwner, true);
  store.set('enemworld:world:v1', '{lixo');
  assert.equal(readStoredWorld(), null);
  clearWorld();
});

test('sem mundo escolhido (ou sem Supabase) o jogador explora sozinho: presença nula, nenhuma conexão', () => {
  const p = createWorldPresence({ worldId: null });
  assert.ok(p instanceof NullPresence);
  assert.equal(p.enabled, false);
  assert.ok(createWorldPresence({ worldId: ID }) instanceof NullPresence); // modo local não tem Supabase
});

test('limites dos mundos: 4 jogadores = dono + 3 convidados', () => {
  assert.equal(social.WORLD_MAX_PLAYERS, 4);
  assert.equal(social.WORLD_MAX_GUESTS, 3);
});

test('05-mundos.sql: regras no servidor (um mundo por conta, só amigos, 3 convidados, 4 jogadores, entrada só de membro)', () => {
  const s = sql('05-mundos.sql');
  assert.match(s, /owner_id uuid not null unique references public\.profiles/);                 // 1 mundo por conta
  assert.match(s, /\) >= 4 then\s+raise exception 'Este mundo já está cheio/);                    // 4 jogadores
  assert.match(s, /if v_count >= 3 then/);                                                        // 3 convidados
  assert.match(s, /_relation\(uid, t\.id\) <> 'friend'/);                                         // só amigos
  assert.match(s, /_is_world_member\(v_world, uid\)/);                                            // entrada só de membro
  assert.match(s, /errcode = 'WD001'/);
  for (const t of ['worlds', 'world_members', 'world_invites']) assert.match(s, new RegExp(`revoke all on .*public\\.${t}`));
});

test('02-online.sql NÃO recria a entrada sem convite nem a lista pública (rodar o 02 de novo não desfaz os mundos privados)', () => {
  const s02 = sql('02-online.sql');
  assert.ok(!/function public\.world_heartbeat/.test(s02), '02 não pode definir world_heartbeat');
  assert.ok(!/function public\.list_online_players/.test(s02), '02 não pode definir list_online_players');
  const s05 = sql('05-mundos.sql');
  assert.match(s05, /function public\.world_heartbeat/);
  assert.match(s05, /function public\.list_online_players/);
});

test('o jogo continua passando o mundo pelas chamadas e trata os erros do servidor', () => {
  const src = readFileSync(new URL('../src/services/social.js', import.meta.url), 'utf8');
  assert.match(src, /p_world: worldId/);
  assert.match(src, /e\.code = err\?\.code/);
});

test('telas do lobby: nenhuma classe CSS colide com as do site (ex.: "create" tem min-height de tela inteira) e nada escreve "null" na tela', () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const sources = ['components/world-manager.js', 'components/invite-banner.js', 'pages/lobby.js'].map(read).join('\n');
  const siteCss = ['styles/base.css', 'styles/pages.css'].map(read).join('\n');
  const used = new Set([...sources.matchAll(/class: [`'"]([^`'"]+)[`'"]/g)].flatMap((m) => m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)).filter((c) => /^[a-z][a-z0-9-]*$/.test(c) && !c.startsWith('btn') && !c.startsWith('pl-') && !c.startsWith('wm-')));
  for (const c of used) {
    if (['inner', 'inner-wrap', 'inner-head', 'input', 'lobby-body', 'tabs', 'tab'].includes(c)) continue; // classes do site usadas de propósito
    assert.ok(!new RegExp(`\\.${c}\\b`).test(siteCss), `a classe "${c}" já existe no CSS do site: use o prefixo wm-`);
  }
  // replaceChildren(null) escreve o texto "null": use fill() de components/dom.js
  assert.ok(!/replaceChildren\(/.test(sources), 'use fill() em vez de replaceChildren() nas telas do lobby');
});

test('nenhuma tela usa "algo.length && h(...)": com lista vazia isso devolve 0 e o 0 aparece escrito na tela', async () => {
  const { readdirSync } = await import('node:fs');
  const dirs = ['components', 'pages'];
  const bad = [];
  for (const d of dirs) {
    for (const f of readdirSync(new URL(`../src/${d}/`, import.meta.url)).filter((x) => x.endsWith('.js'))) {
      const src = readFileSync(new URL(`../src/${d}/${f}`, import.meta.url), 'utf8');
      src.split('\n').forEach((line, i) => { if (/\.length\s*&&\s*(h\(|\[)/.test(line)) bad.push(`${d}/${f}:${i + 1}`); });
    }
  }
  assert.deepEqual(bad, [], `use "cond ? h(...) : null": ${bad.join(', ')}`);
});

// ───────── 06-ajustes.sql ─────────
import { readFileSync as _rf } from 'node:fs';
test('06-ajustes.sql: um mundo de amigo por pessoa, chat de 1 minuto e importação automática agendada', () => {
  const s = _rf(new URL('../supabase/06-ajustes.sql', import.meta.url), 'utf8');
  assert.match(s, /WD003/);
  assert.match(s, /create trigger world_members_guest_limit before insert on public\.world_members/);
  assert.doesNotMatch(s, />= 10/);                                        // o antigo limite de 10 mundos de convidado saiu
  assert.match(s, /created_at > now\(\) - interval '1 minute'/);          // leitura do chat
  assert.match(s, /created_at < now\(\) - interval '1 minute'/);          // apagamento
  assert.match(s, /cron\.schedule\('enem-limpa-chat'/);
  assert.match(s, /cron\.schedule\('enem-auto-import'/);
  assert.match(s, /revoke all on function public\.auto_import_enem\(integer\) from public, anon, authenticated/);
});
