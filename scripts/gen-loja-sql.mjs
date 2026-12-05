// Regenera o catálogo de supabase/04-loja.sql a partir de src/data/shop-items.js (fonte única dos preços).
// Uso: npm run gen:loja     (o teste tests/shop.test.mjs falha se o SQL e o catálogo ficarem diferentes)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SHOP_ITEMS } from '../src/data/shop-items.js';

export const BEGIN = '-- BEGIN CATALOGO (gerado por `npm run gen:loja` — não edite à mão)';
export const END = '-- END CATALOGO';
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

export function catalogBlock(items = SHOP_ITEMS) {
  const rows = items.map((i) => `  (${q(i.id)}, ${q(i.categoria)}, ${q(i.nome)}, ${i.preco}, ${q(JSON.stringify({ acc: i.acc, icon: i.icon, desc: i.desc }))}::jsonb)`);
  return `${BEGIN}
insert into public.shop_items (id, categoria, nome, preco_moedas, dados) values
${rows.join(',\n')}
on conflict (id) do update set categoria = excluded.categoria, nome = excluded.nome,
  preco_moedas = excluded.preco_moedas, dados = excluded.dados;   -- (não mexe em "ativo": desligue um item com update shop_items set ativo = false)
${END}`;
}

export function spliceCatalog(sql, items = SHOP_ITEMS) {
  const a = sql.indexOf('-- BEGIN CATALOGO'); const b = sql.indexOf(END);
  if (a < 0 || b < 0 || b < a) throw new Error('marcadores BEGIN/END CATALOGO não encontrados em 04-loja.sql');
  return sql.slice(0, a) + catalogBlock(items) + sql.slice(b + END.length);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = new URL('../supabase/04-loja.sql', import.meta.url);
  writeFileSync(path, spliceCatalog(readFileSync(path, 'utf8')));
  console.log(`✔ catálogo atualizado em supabase/04-loja.sql (${SHOP_ITEMS.length} itens)`);
}
