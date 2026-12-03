// Correção gramatical via LanguageTool. Isomórfico (sem DOM) e com `fetchFn` injetável para testes.
// Formato de resposta usado: { matches:[{ message, shortMessage, offset, length, replacements:[{value}],
//   rule:{ id, issueType, category:{ id, name } } }] }  — offsets relativos ao texto enviado.
import { GRAMMAR_API } from '../config.js';

/** Divide em blocos ≤ max, quebrando em fronteiras de parágrafo/frase. Devolve [{ text, start }]. */
export function chunkText(text, max = GRAMMAR_API.chunkChars) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + max);
    if (end < text.length) {
      const window = text.slice(start, end);
      const cut = Math.max(window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf('? '), window.lastIndexOf('! '));
      if (cut > max * 0.4) end = start + cut + 1;
    }
    chunks.push({ text: text.slice(start, end), start });
    start = end;
  }
  return chunks;
}

const CATEGORY_LABEL = {
  TYPOS: 'Ortografia', GRAMMAR: 'Gramática', PUNCTUATION: 'Pontuação', CASING: 'Maiúsculas/minúsculas',
  TYPOGRAPHY: 'Tipografia', STYLE: 'Estilo', REDUNDANCY: 'Redundância', COLLOCATIONS: 'Expressões',
  CONFUSED_WORDS: 'Palavras confundidas', SEMANTICS: 'Sentido', MISC: 'Outros', COMPOUNDING: 'Palavras compostas',
  PT_AGREEMENT_REPLACE: 'Concordância', PT_BARBARISMS_REPLACE: 'Estrangeirismo', PT_PT_REPLACE: 'Variante (pt-PT)',
};

/** Tipos que contam como erro de norma culta (estilo/sugestão não entram na nota estimada). */
export const isHardError = (issue) => !['style', 'locale-violation', 'whitespace', 'duplication'].includes(issue.type) && issue.category !== 'STYLE' && issue.category !== 'REDUNDANCY';

export function normalizeMatch(m, base, text) {
  const offset = base + Number(m.offset);
  const length = Math.max(1, Number(m.length) || 1);
  return {
    offset,
    length,
    text: text.slice(offset, offset + length),
    message: String(m.message || m.shortMessage || 'Possível erro.'),
    short: String(m.shortMessage || ''),
    ruleId: String(m.rule?.id || ''),
    type: String(m.rule?.issueType || ''),
    category: String(m.rule?.category?.id || ''),
    categoryLabel: CATEGORY_LABEL[m.rule?.category?.id] || m.rule?.category?.name || 'Outros',
    replacements: (m.replacements || []).slice(0, 4).map((r) => String(r.value)).filter((v) => v !== undefined),
  };
}

async function post(url, params, { fetchFn = globalThis.fetch, timeoutMs = GRAMMAR_API.timeoutMs } = {}) {
  if (typeof fetchFn !== 'function') throw new Error('fetch indisponível');
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams(params).toString(),
      signal: ctl?.signal,
    });
    if (res.status === 429) throw new Error('O corretor está com muitos pedidos. Aguarde um minuto e tente de novo.');
    if (!res.ok) throw new Error(`O corretor gramatical respondeu ${res.status}.`);
    return await res.json();
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('O corretor demorou demais para responder. Tente novamente.');
    throw err;
  } finally { if (timer) clearTimeout(timer); }
}

/**
 * Corrige o texto inteiro. Devolve issues ordenadas por posição, sem sobreposição.
 * Lança Error (mensagem amigável) se a API falhar — a UI decide o que mostrar.
 */
export async function checkGrammar(text, opts = {}) {
  const url = opts.url || GRAMMAR_API.url;
  const language = opts.language || GRAMMAR_API.language;
  const issues = [];
  for (const chunk of chunkText(text, opts.chunkChars)) {
    if (!chunk.text.trim()) continue;
    const data = await post(url, { text: chunk.text, language, enabledOnly: 'false' }, opts);
    for (const m of data?.matches || []) issues.push(normalizeMatch(m, chunk.start, text));
  }
  issues.sort((a, b) => a.offset - b.offset || b.length - a.length);
  // remove sobreposições (mantém a primeira) para o destaque ficar legível
  const out = [];
  let end = -1;
  for (const i of issues) if (i.offset >= end) { out.push(i); end = i.offset + i.length; }
  return out;
}
