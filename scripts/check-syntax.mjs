// Verifica a sintaxe de todos os módulos (sem bundler/linters).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(m?js)$/.test(f)) files.push(p);
  }
})(new URL('../', import.meta.url).pathname + 'src');
for (const d of ['scripts', 'tests']) {
  try { (function walk(x) { for (const f of readdirSync(x)) if (/\.mjs$/.test(f)) files.push(join(x, f)); })(new URL(`../${d}`, import.meta.url).pathname); } catch {}
}
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { bad++; console.error(`✖ ${f}\n${r.stderr}`); }
}
console.log(bad ? `${bad} arquivo(s) com erro.` : `✔ ${files.length} arquivos OK`);
process.exit(bad ? 1 : 0);
