// Sala de Redação: tema, editor, envio de arquivo (.docx/.pdf/.txt), correção gramatical e análise.
import { h } from '../components/dom.js';
import { toast } from '../components/ui.js';
import { store } from '../store.js';
import { getBackend } from '../services/backend.js';
import { applyProfileUpdate } from '../services/progress.js';
import { checkGrammar, isHardError } from '../services/grammar.js';
import { extractEssayText } from '../services/essay-import.js';
import { sfx } from '../services/sfx.js';
import { ESSAY } from '../config.js';
import { ESSAY_THEMES, ESSAY_INSTRUCTIONS, randomTheme } from '../data/essay-themes.js';
import { countWords, paragraphsOf, estimateLines, estimateC1, analyzeStructure } from '../utils/essay-analysis.js';
import { fmtNum } from '../utils/format.js';

const loadDraft = () => { try { return JSON.parse(localStorage.getItem(ESSAY.draftKey) || 'null'); } catch { return null; } };
const saveDraft = (d) => { try { localStorage.setItem(ESSAY.draftKey, JSON.stringify(d)); } catch { /* sem storage */ } };

export function mount(root) {
  const draft = loadDraft();
  let theme = ESSAY_THEMES.find((t) => t.tema === draft?.tema) || randomTheme();
  let issues = [];
  let current = ''; // texto que foi corrigido (as marcações referem-se a ele)
  let busy = false;

  // ───────── tema ─────────
  const themeBox = h('div', { class: 'es-theme' });
  const themeSel = h('select', { class: 'select', id: 'es-theme-sel', 'aria-label': 'Escolher tema', onchange: (e) => { theme = ESSAY_THEMES[Number(e.target.value)]; drawTheme(); persist(); } },
    ESSAY_THEMES.map((t, i) => h('option', { value: String(i) }, `${t.tipo === 'oficial' ? `ENEM ${t.ano}` : 'Treino'} — ${t.tema.length > 60 ? `${t.tema.slice(0, 58)}…` : t.tema}`)));
  function drawTheme() {
    themeSel.value = String(ESSAY_THEMES.indexOf(theme));
    themeBox.replaceChildren(
      h('span', { class: `chip ${theme.tipo === 'oficial' ? 'sky' : 'pink'}` }, theme.tipo === 'oficial' ? `🏛️ Tema oficial · ENEM ${theme.ano}` : '✏️ Tema criado para treinamento'),
      h('h2', { class: 'es-theme-t' }, `“${theme.tema}”`));
  }

  // ───────── editor ─────────
  const ta = h('textarea', {
    class: 'es-text', id: 'es-text', rows: 18, maxlength: String(ESSAY.maxChars), spellcheck: 'false', lang: 'pt-BR',
    placeholder: 'Escreva sua redação aqui, cole um texto ou envie um arquivo (.docx, .pdf ou .txt)…',
    'aria-label': 'Texto da redação', oninput: () => { stats(); persist(); },
  });
  ta.value = draft?.texto || '';
  const cWords = h('b'); const cLines = h('b'); const cParas = h('b');
  const counters = h('div', { class: 'es-counters', 'aria-live': 'polite' },
    h('span', null, 'Palavras ', cWords), h('span', null, 'Linhas (≈) ', cLines), h('span', null, 'Parágrafos ', cParas));
  function stats() {
    const t = ta.value; const lines = estimateLines(t);
    cWords.textContent = fmtNum(countWords(t)); cLines.textContent = String(lines); cParas.textContent = String(paragraphsOf(t).length);
    cLines.className = t && (lines < 7 || lines > 30) ? 'warn' : '';
    checkBtn.disabled = busy || countWords(t) < 30;
  }
  let saveT = null;
  function persist() { clearTimeout(saveT); saveT = setTimeout(() => saveDraft({ tema: theme.tema, texto: ta.value }), 400); }

  const fileInput = h('input', { type: 'file', accept: '.docx,.pdf,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain', hidden: true, id: 'es-file',
    onchange: async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await importFile(f); } });
  async function importFile(file) {
    if (ta.value.trim() && !window.confirm('Substituir o texto atual pelo conteúdo do arquivo?')) return;
    uploadBtn.disabled = true; uploadBtn.textContent = '⏳ Lendo arquivo…';
    try {
      ta.value = (await extractEssayText(file)).slice(0, ESSAY.maxChars);
      toast(`📎 "${file.name}" carregado. Revise o texto e clique em Corrigir.`, 4200, 'good');
      stats(); persist(); clearResults();
    } catch (err) { toast(err.message, 6000, 'bad'); }
    finally { uploadBtn.disabled = false; uploadBtn.textContent = '📎 Enviar arquivo'; }
  }
  const uploadBtn = h('button', { class: 'btn btn-sky', type: 'button', onclick: () => fileInput.click() }, '📎 Enviar arquivo');
  const checkBtn = h('button', { class: 'btn btn-yellow btn-lg', type: 'button', onclick: () => correct() }, '✅ Corrigir redação');
  const clearBtn = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { if (!ta.value.trim() || window.confirm('Apagar todo o texto?')) { ta.value = ''; stats(); persist(); clearResults(); ta.focus(); } } }, 'Limpar');

  const dropHint = h('p', { class: 'hint' }, 'Dica: você também pode arrastar um arquivo .docx/.pdf para dentro da caixa de texto.');
  ta.addEventListener('dragover', (e) => { e.preventDefault(); ta.classList.add('drag'); });
  ta.addEventListener('dragleave', () => ta.classList.remove('drag'));
  ta.addEventListener('drop', async (e) => { e.preventDefault(); ta.classList.remove('drag'); const f = e.dataTransfer?.files?.[0]; if (f) await importFile(f); });

  // ───────── resultados ─────────
  const results = h('section', { class: 'es-results', 'aria-live': 'polite' });
  const history = h('section', { class: 'panel' });
  const clearResults = () => { issues = []; current = ''; results.replaceChildren(); };

  async function correct() {
    if (busy) return;
    const texto = ta.value.trim();
    if (countWords(texto) < 30) { toast('Escreva pelo menos 30 palavras para corrigir.', 3500, 'bad'); return; }
    busy = true; checkBtn.disabled = true; checkBtn.textContent = '⏳ Corrigindo…';
    current = texto;
    results.replaceChildren(h('div', { class: 'panel es-loading' }, h('span', { class: 'spinner' }), 'Analisando ortografia, gramática e pontuação…'));
    sfx.open();
    try {
      issues = await checkGrammar(texto);
      renderResults(null);
      await saveAndReward(texto);
    } catch (err) {
      issues = [];
      renderResults(err.message);
    } finally { busy = false; checkBtn.textContent = '✅ Corrigir redação'; stats(); }
  }

  async function saveAndReward(texto) {
    try {
      const words = countWords(texto);
      const c1 = estimateC1(issues, words);
      const r = await getBackend().saveEssay({ tema: theme.tema, texto, words, errors: c1.errors, c1: c1.score });
      const evs = await applyProfileUpdate(r.profile);
      if (r.xp) { sfx.reward(); toast(`✍️ Redação enviada! +${r.xp} XP · +${r.coins} 🪙`, 4500, 'good'); }
      else if (words >= ESSAY.minWords) toast('Redação salva. O XP de redação é liberado 1 vez por dia.', 4200);
      else toast(`Redação salva, mas só gera XP com ${ESSAY.minWords}+ palavras.`, 4500);
      for (const ev of evs) {
        if (ev.type === 'level') { sfx.levelUp(); toast(`🎉 NÍVEL ${ev.info.level}: ${ev.info.title}!`, 5000, 'good'); }
        if (ev.type === 'achievement') toast(`${ev.achievement.icone} Conquista desbloqueada: ${ev.achievement.nome}`, 5000, 'good');
      }
      loadHistory();
    } catch (err) { toast(`Não consegui salvar a redação: ${err.message}`, 5000, 'bad'); }
  }

  function annotated() {
    const parts = []; let pos = 0;
    issues.forEach((it, i) => {
      parts.push(current.slice(pos, it.offset));
      parts.push(h('mark', { class: `iss ${isHardError(it) ? 'hard' : 'soft'}`, id: `iss-${i}`, tabindex: '0', title: it.message, onclick: () => focusIssue(i) }, current.slice(it.offset, it.offset + it.length)));
      pos = it.offset + it.length;
    });
    parts.push(current.slice(pos));
    return h('div', { class: 'es-annot', role: 'document' }, parts);
  }
  function focusIssue(i) {
    document.querySelectorAll('.es-issue.on').forEach((e) => e.classList.remove('on'));
    const el = document.getElementById(`issue-${i}`);
    el?.classList.add('on'); el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** Aplica uma sugestão: altera o texto, reposiciona as demais marcações e atualiza o editor. */
  function apply(i, rep) {
    const it = issues[i];
    current = current.slice(0, it.offset) + rep + current.slice(it.offset + it.length);
    const delta = rep.length - it.length;
    issues = issues.filter((_, k) => k !== i).map((o) => (o.offset > it.offset ? { ...o, offset: o.offset + delta } : o));
    ta.value = current; stats(); persist();
    sfx.click();
    renderResults(null, true);
  }

  function renderResults(error, keepScroll) {
    const words = countWords(current);
    const st = analyzeStructure(current);
    const c1 = estimateC1(issues, words);
    const hard = issues.filter(isHardError);
    const card = (cls, label, value, sub) => h('div', { class: `res-card ${cls}` }, h('small', null, label), h('b', { class: 'huge' }, value), sub && h('small', null, sub));

    const errorBox = error ? h('div', { class: 'panel es-err', role: 'alert' },
      h('b', null, '⚠️ Correção gramatical indisponível'), h('p', null, error), h('p', { class: 'hint' }, 'A análise de estrutura abaixo funciona offline. Você pode tentar corrigir de novo em instantes.'),
      h('button', { class: 'btn btn-yellow btn-sm', type: 'button', onclick: () => correct() }, 'Tentar novamente')) : null;

    const list = issues.length ? h('div', { class: 'es-issues' }, issues.map((it, i) => h('div', { class: `es-issue${isHardError(it) ? '' : ' soft'}`, id: `issue-${i}`, onclick: () => document.getElementById(`iss-${i}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) },
      h('div', { class: 'es-issue-h' }, h('span', { class: 'chip' }, it.categoryLabel), h('code', null, it.text.length > 40 ? `${it.text.slice(0, 38)}…` : it.text)),
      h('p', null, it.message),
      it.replacements.length ? h('div', { class: 'es-reps' }, it.replacements.map((r) => h('button', { class: 'btn btn-mint btn-sm', type: 'button', onclick: (e) => { e.stopPropagation(); apply(i, r); } }, r === '' ? '(remover)' : r))) : null)))
      : !error && h('p', { class: 'empty' }, '🎉 Nenhum problema encontrado pelo corretor!');

    results.replaceChildren(
      ...(errorBox ? [errorBox] : []),
      !error && h('div', { class: 'panel' },
        h('h2', { class: 'panel-title' }, '🎯 Resultado da correção'),
        h('div', { class: 'res-grid' },
          card('yellow', 'Competência 1 (estim.)', `${c1.score}/200`, `${c1.errors} erro(s) · ${c1.density}/100 palavras`),
          card('sky', 'Palavras', fmtNum(words), `≈ ${st.lines} linhas`),
          card('mint', 'Sugestões', String(issues.length), `${hard.length} de norma culta`),
          card('pink', 'Parágrafos', String(st.paragraphs), `${st.connectives.length} conectivos`)),
        h('p', { class: 'hint' }, '⚠️ Estimativa automática só da Competência 1 (domínio da norma culta), baseada na quantidade de erros. Não é a nota oficial: as outras 4 competências (tema, argumentação, coesão e proposta de intervenção) precisam de avaliação humana.')),
      h('div', { class: 'panel' }, h('h2', { class: 'panel-title' }, '🧱 Estrutura (indicadores automáticos)'),
        h('ul', { class: 'es-checks' }, st.checks.map((c) => h('li', { class: c.ok ? 'ok' : 'no' }, h('span', null, c.ok ? '✔' : '✖'), c.label)))),
      !error && h('div', { class: 'panel' }, h('h2', { class: 'panel-title' }, '📝 Seu texto com marcações'), annotated(), h('p', { class: 'hint' }, 'Toque num trecho marcado para ver a explicação; use os botões verdes para aplicar a sugestão.')),
      !error && h('div', { class: 'panel' }, h('h2', { class: 'panel-title' }, `🔎 Sugestões do corretor (${issues.length})`), list),
    );
    if (!keepScroll) results.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  async function loadHistory() {
    try {
      const rows = await getBackend().listEssays();
      history.replaceChildren(h('h2', { class: 'panel-title' }, '📜 Minhas últimas redações'),
        rows.length ? h('div', { class: 'rank-list' }, rows.slice(0, 6).map((r) => h('div', { class: 'es-hist' }, h('b', null, r.tema), h('small', null, `${r.words} palavras · ${r.errors} erro(s) · C1 ≈ ${r.c1}/200`)))) : h('p', { class: 'hint' }, 'Nenhuma redação corrigida ainda.'));
    } catch { history.replaceChildren(); }
  }

  root.append(h('div', { class: 'inner' }, h('div', { class: 'inner-wrap' },
    h('header', { class: 'inner-head' },
      h('a', { class: 'btn btn-ghost btn-sm', href: '#/world' }, '← Mundo'),
      h('h1', null, '✍️ Sala de Redação'),
      h('span', { class: 'chip yellow' }, `+${ESSAY.reward.xp} XP por redação (1×/dia, ${ESSAY.minWords}+ palavras)`)),
    h('section', { class: 'panel es-top' },
      h('h2', { class: 'panel-title' }, '📌 Tema'),
      themeBox,
      h('div', { class: 'es-theme-actions' },
        h('button', { class: 'btn btn-pink btn-sm', type: 'button', onclick: () => { theme = randomTheme(theme.tema); drawTheme(); persist(); } }, '🎲 Sortear outro tema'),
        h('div', { class: 'field' }, h('label', { for: 'es-theme-sel', class: 'sr-only' }, 'Escolher tema'), themeSel)),
      h('ul', { class: 'es-instr' }, ESSAY_INSTRUCTIONS.map((t) => h('li', null, t)))),
    h('section', { class: 'panel' },
      h('h2', { class: 'panel-title' }, '✍️ Sua redação'),
      ta, counters,
      h('div', { class: 'es-actions' }, uploadBtn, clearBtn, checkBtn), fileInput, dropHint,
      h('p', { class: 'hint' }, '🔒 Ao corrigir, o texto é enviado ao serviço público LanguageTool (languagetool.org) para a análise gramatical.')),
    results, history)));

  drawTheme(); stats(); loadHistory();
}
