// Análise local da redação (sem rede): contagens, estrutura e uma ESTIMATIVA da Competência 1.
// Importante: a API gramatical só avalia a norma culta (Competência 1 do ENEM). As demais competências
// (tema, argumentação, coesão, proposta de intervenção) aqui são apenas indicadores de estrutura.

import { isHardError } from '../services/grammar.js';

const WORDS_PER_LINE = 9; // folha oficial: ~8–12 palavras por linha manuscrita

export const countWords = (t) => (String(t).match(/[\p{L}\p{N}'’-]+/gu) || []).length;
export const paragraphsOf = (t) => String(t).split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
export const estimateLines = (t) => Math.ceil(countWords(t) / WORDS_PER_LINE);

const CONNECTIVES = ['portanto', 'logo', 'assim', 'ademais', 'além disso', 'outrossim', 'entretanto', 'contudo', 'todavia', 'porém', 'dessa forma', 'desse modo', 'diante disso', 'por conseguinte', 'em suma', 'por fim', 'nesse sentido', 'haja vista', 'tendo em vista', 'dado que', 'visto que', 'ou seja', 'por exemplo', 'sobretudo', 'consequentemente', 'em primeiro lugar', 'ademais'];
const INTERVENTION = {
  agente: /\b(governo|minist[eé]rio|estado|poder p[uú]blico|escolas?|m[ií]dia|ong|sociedade|fam[ií]lia|congresso|prefeituras?|secretaria)/i,
  acao: /\b(deve|devem|cabe|cabem|[eé] necess[aá]rio|[eé] preciso|promover|criar|implementar|investir|ampliar|fiscalizar|garantir|incentivar)/i,
  meio: /\b(por meio de|mediante|atrav[eé]s de|com o aux[ií]lio|por interm[eé]dio|via|a partir de|com a)/i,
  finalidade: /\b(a fim de|com o intuito|com o objetivo|para que|de modo a|com a finalidade|visando)/i,
};

/** Estimativa da C1 (0–200) pela densidade de erros de norma culta por 100 palavras. */
export function estimateC1(issues, words) {
  if (words < 30) return { score: 0, density: 0, errors: 0 };
  const errors = issues.filter(isHardError).length;
  const density = (errors / words) * 100;
  const score = density <= 1 ? 200 : density <= 2 ? 160 : density <= 3.5 ? 120 : density <= 5 ? 80 : density <= 8 ? 40 : 0;
  return { score, density: Math.round(density * 10) / 10, errors };
}

export function analyzeStructure(text) {
  const words = countWords(text);
  const paras = paragraphsOf(text);
  const lower = String(text).toLowerCase();
  const connectives = [...new Set(CONNECTIVES.filter((c) => lower.includes(c)))];
  const last = paras[paras.length - 1] || '';
  const intervention = Object.fromEntries(Object.entries(INTERVENTION).map(([k, re]) => [k, re.test(last)]));
  const freq = new Map();
  for (const w of lower.match(/[\p{L}]{6,}/gu) || []) freq.set(w, (freq.get(w) || 0) + 1);
  const repeated = [...freq.entries()].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w, n]) => ({ word: w, n }));
  const lines = estimateLines(text);
  const checks = [
    { ok: lines >= 7 && lines <= 30, label: `Tamanho: ~${lines} linhas (a folha do ENEM aceita de 7 a 30)` },
    { ok: paras.length >= 4, label: `Estrutura: ${paras.length} parágrafo(s) — o modelo clássico usa 4 (introdução, 2 de desenvolvimento, conclusão)` },
    { ok: connectives.length >= 4, label: `Conectivos: ${connectives.length} diferentes (use pelo menos 4–6 para a coesão)` },
    { ok: Object.values(intervention).every(Boolean), label: `Proposta de intervenção no último parágrafo: ${Object.entries(intervention).map(([k, v]) => `${v ? '✓' : '✗'} ${k}`).join(' · ')}` },
    { ok: repeated.length === 0, label: repeated.length ? `Repetições: ${repeated.map((r) => `"${r.word}" ×${r.n}`).join(', ')}` : 'Sem repetição excessiva de palavras' },
  ];
  return { words, lines, paragraphs: paras.length, connectives, intervention, repeated, checks };
}
