// Sala de prova: treino (correção imediata) e simulado (correção no final).
import { h } from '../components/dom.js';
import { avatarView } from '../components/avatar-view.js';
import { confirmDialog, modal, toast } from '../components/ui.js';
import { navigate } from '../router.js';
import { store } from '../store.js';
import { levelInfo } from '../data/levels.js';
import { LETTERS, TIPO_LABEL, areaById } from '../data/areas.js';
import { fmtClock, fmtDuration, fmtNum } from '../utils/format.js';
import { getActiveQuiz, clearActiveQuiz, beginQuiz, startRecommended, setReturnMood } from '../services/quiz-flow.js';
import { applyProfileUpdate } from '../services/progress.js';
import { sfx } from '../services/sfx.js';

// Alternativa que é só uma figura vem como `![](https://…)`: desenha a imagem em vez do texto.
function optContent(text) {
  const m = /^!\[[^\]]*]\((https:\/\/[^)\s]+)\)$/.exec(String(text));
  return m ? h('img', { class: 'opt-img', src: m[1], alt: 'Alternativa em imagem', loading: 'lazy', referrerpolicy: 'no-referrer' }) : text;
}


export function mount(root) {
  const s = getActiveQuiz();
  if (!s) { navigate('/world', { replace: true }); return; }

  const isTreino = s.kind === 'treino';
  const events = []; // nível / conquistas acumulados (resumo final)
  let ended = false;
  let clockTimer = null;

  // ───────── cabeçalho ─────────
  const counter = h('span', { class: 'qt-count' });
  const clock = h('span', { class: 'qt-clock', role: 'timer', 'aria-label': 'Cronômetro' });
  const xpChip = h('span', { class: 'chip yellow', 'aria-live': 'polite' }, '+0 XP');
  const exitBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: leave }, '← Sair');
  const top = h('header', { class: 'quiz-top' }, exitBtn,
    h('div', { class: 'qt-title' }, h('h1', null, s.title), counter),
    h('div', { class: 'qt-right' }, xpChip, clock));

  // ───────── lateral ─────────
  const me = store.state.profile;
  const view = avatarView(me.avatar, { scale: 6, pose: 'study', label: 'Seu personagem' });
  const lvlName = h('b'); const lvlBar = h('i'); const lvlText = h('small');
  const scoreEl = h('div', { class: 'score' });
  const mapEl = h('div', { class: 'qmap', role: 'group', 'aria-label': 'Mapa de questões' });
  const side = h('aside', { class: 'quiz-side' },
    h('div', { class: 'panel side-me' },
      h('div', { class: 'side-av' }, view.el),
      h('div', { class: 'side-info' }, h('span', { class: 'nick' }, me.username), lvlName, h('div', { class: 'bar' }, lvlBar), lvlText)),
    h('div', { class: 'panel' }, h('div', { class: 'panel-title' }, 'Placar'), scoreEl),
    !isTreino || s.total > 1 ? h('div', { class: 'panel' }, h('div', { class: 'panel-title' }, 'Questões'), mapEl) : null);

  function drawSide() {
    const p = store.state.profile;
    const l = levelInfo(p.xp);
    lvlName.textContent = `Nv ${l.level} · ${l.title}`;
    lvlBar.style.width = `${Math.round(l.progress * 100)}%`;
    lvlText.textContent = `${fmtNum(p.xp)} XP · 🪙 ${fmtNum(p.coins)}`;
    const done = s.items.filter((i) => i.result).length;
    const right = s.items.filter((i) => i.result?.correct).length;
    scoreEl.replaceChildren(
      isTreino
        ? h('div', null, h('span', { class: 'big' }, `${right}/${done}`), h('small', null, 'acertos'))
        : h('div', null, h('span', { class: 'big' }, `${s.answeredCount}/${s.total}`), h('small', null, 'respondidas')),
      h('div', null, h('span', { class: 'big' }, `+${s.xp}`), h('small', null, 'XP na prova')));
    xpChip.textContent = `+${s.xp} XP`;
    mapEl.replaceChildren(...s.items.map((it, i) => {
      const st = it.result ? (it.result.correct ? 'right' : 'wrong') : it.choice ? 'ans' : '';
      const label = `Questão ${i + 1}${it.choice ? ', respondida' : ''}${it.marked ? ', marcada' : ''}`;
      return h('button', {
        type: 'button', class: `qn ${st}${i === s.idx ? ' cur' : ''}${it.marked ? ' mark' : ''}`, 'aria-label': label, 'aria-current': i === s.idx ? 'true' : null,
        onclick: () => { s.go(i); draw(); },
      }, String(i + 1));
    }));
  }

  // ───────── folha da questão ─────────
  const sheet = h('article', { class: 'sheet' });
  const feedback = h('div', { class: 'feedback', role: 'status', 'aria-live': 'assertive' });
  const prevBtn = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { s.prev(); draw(); } }, '◀ Anterior');
  const markBtn = h('button', { class: 'btn btn-orange', type: 'button', onclick: () => { s.toggleMark(); draw(); } }, '🚩 Marcar');
  const mainBtn = h('button', { class: 'btn btn-yellow', type: 'button' });
  const nav = h('footer', { class: 'quiz-nav' }, prevBtn, !isTreino && markBtn, mainBtn);

  function drawSheet() {
    const it = s.current;
    const q = it.q;
    const area = areaById(q.area);
    const done = !!it.result;
    const tipo = q.tipo === 'oficial'
      ? h('span', { class: 'chip sky' }, `🏛️ ${TIPO_LABEL.oficial}${q.ano ? ` · ${q.ano}` : ''}`)
      : h('span', { class: 'chip pink' }, `✏️ ${TIPO_LABEL.treino}`);
    const opts = h('div', { class: 'opts', role: 'radiogroup', 'aria-label': 'Alternativas' },
      q.alternativas.map((text, i) => {
        const L = LETTERS[i];
        const sel = it.choice === L;
        let cls = '';
        if (done) {
          if (L === it.result.resposta) cls = 'correct';
          else if (sel) cls = 'wrong';
          else cls = 'dim';
        } else if (sel) cls = 'on';
        return h('button', {
          type: 'button', class: `opt ${cls}`, role: 'radio', 'aria-checked': String(sel), disabled: done && false,
          onclick: () => { if (!done && !s.isFinished) { s.choose(L); sfx.click(); draw(); } },
        }, h('span', { class: 'opt-l' }, done && cls === 'correct' ? '✓' : done && cls === 'wrong' ? '✗' : L), h('span', { class: 'opt-t' }, optContent(text)));
      }));
    sheet.replaceChildren(
      h('div', { class: 'sheet-meta' },
        h('span', { class: 'chip', style: { borderColor: area?.cor } }, `${area?.icone ?? ''} ${q.area}`),
        h('span', { class: 'chip' }, q.materia),
        h('span', { class: `chip ${q.dificuldade === 'Fácil' ? 'mint' : q.dificuldade === 'Difícil' ? 'red' : 'yellow'}` }, q.dificuldade),
        tipo, it.marked && h('span', { class: 'chip red' }, '🚩 marcada')),
      h('p', { class: 'enunciado' }, q.enunciado),
      ...(q.imagens?.length ? q.imagens : q.imagem ? [q.imagem] : []).map((src, i) => h('img', { class: 'q-img', src, alt: `Imagem ${i + 1} da questão`, loading: 'lazy', referrerpolicy: 'no-referrer' })),
      opts,
      h('p', { class: 'fonte' }, `Fonte: ${q.fonte}`),
      feedback);
  }

  function drawFeedback() {
    const r = s.current.result;
    if (!r) { feedback.replaceChildren(); feedback.className = 'feedback'; return; }
    const ok = r.correct;
    feedback.className = `feedback show ${ok ? 'good' : 'bad'}`;
    feedback.replaceChildren(...[
      h('div', { class: 'fb-head' },
        h('span', { class: 'fb-title' }, ok ? '✨ CORRETO!' : '❌ INCORRETO'),
        r.xp ? h('span', { class: 'fb-xp' }, `+${r.xp} XP`) : h('span', { class: 'chip' }, 'já respondida hoje · sem XP extra'),
        r.coins ? h('span', { class: 'fb-coin' }, `+${r.coins} 🪙`) : null),
      !ok && h('p', { class: 'fb-ans' }, `Resposta correta: ${r.resposta}`),
      r.explicacao ? h('p', { class: 'fb-exp' }, h('b', null, 'Explicação: '), r.explicacao) : h('p', { class: 'fb-exp' }, 'Gabarito oficial do Inep. A prova original não traz explicação comentada.'),
    ].filter(Boolean));
  }

  function drawNav() {
    const last = s.idx === s.total - 1;
    prevBtn.disabled = s.idx === 0;
    markBtn.textContent = s.current.marked ? '🚩 Desmarcar' : '🚩 Marcar';
    mainBtn.onclick = null;
    if (isTreino) {
      if (!s.current.result) {
        mainBtn.textContent = '✔ Responder';
        mainBtn.className = 'btn btn-mint';
        mainBtn.disabled = !s.current.choice;
        mainBtn.onclick = doCheck;
      } else if (last) {
        mainBtn.textContent = '🏁 Finalizar';
        mainBtn.className = 'btn btn-yellow';
        mainBtn.disabled = false;
        mainBtn.onclick = () => finish();
      } else {
        mainBtn.textContent = 'Próxima ▶';
        mainBtn.className = 'btn btn-yellow';
        mainBtn.disabled = false;
        mainBtn.onclick = () => { s.next(); draw(); };
      }
    } else if (last) {
      mainBtn.textContent = '🏁 Finalizar';
      mainBtn.className = 'btn btn-mint';
      mainBtn.disabled = false;
      mainBtn.onclick = () => finish();
    } else {
      mainBtn.textContent = 'Próxima ▶';
      mainBtn.className = 'btn btn-yellow';
      mainBtn.disabled = false;
      mainBtn.onclick = () => { s.next(); draw(); };
    }
  }

  function draw() {
    counter.textContent = `Questão ${s.idx + 1}/${s.total}`;
    drawSheet();
    drawFeedback();
    drawNav();
    drawSide();
    sheetWrap.scrollTo?.({ top: 0 });
  }

  // ───────── ações ─────────
  async function handleEvents(list) {
    for (const ev of list) {
      events.push(ev);
      if (ev.type === 'level') { sfx.levelUp(); toast(`🎉 NÍVEL ${ev.info.level}: ${ev.info.title}!`, 5000, 'good'); }
      if (ev.type === 'achievement') { sfx.reward(); toast(`${ev.achievement.icone} Conquista desbloqueada: ${ev.achievement.nome}`, 5000, 'good'); }
    }
  }

  function floatXp(text, ok) {
    const el = h('div', { class: `float-xp ${ok ? 'good' : 'bad'}` }, text);
    sheetWrap.append(el);
    setTimeout(() => el.remove(), 1500);
  }

  function react(pose) {
    view.set(null, { pose });
    setTimeout(() => view.set(null, { pose: 'study' }), 2200);
  }

  async function doCheck() {
    if (mainBtn.disabled) return;
    mainBtn.disabled = true;
    try {
      const r = await s.check();
      if (!r) return;
      r.correct ? sfx.correct() : sfx.wrong();
      if (r.xp) floatXp(`+${r.xp} XP`, r.correct);
      react(r.correct ? 'cheer' : 'sad');
      const evs = await applyProfileUpdate(r.profile);
      draw();
      if (!r.correct) feedback.parentElement?.classList.add('shake');
      setTimeout(() => sheet.classList.remove('shake'), 500);
      await handleEvents(evs);
      feedback.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      toast(`Erro ao corrigir: ${err.message}`, 5000, 'bad');
      mainBtn.disabled = false;
    }
  }

  async function finish(auto = false) {
    if (ended) return;
    if (!auto) {
      const blank = s.total - s.answeredCount;
      if (!isTreino && blank > 0) {
        const ok = await confirmDialog({ title: 'Finalizar simulado?', message: `Você deixou ${blank} questão(ões) em branco. Quer finalizar mesmo assim?`, yes: 'Finalizar', no: 'Continuar prova' });
        if (!ok) return;
      }
    }
    ended = true;
    clearInterval(clockTimer);
    mainBtn.disabled = true;
    try {
      const summary = await s.finish();
      if (!isTreino && s.profile) await handleEvents(await applyProfileUpdate(s.profile));
      else if (s.profile) store.set({ profile: store.state.profile });
      showResults(summary);
    } catch (err) {
      ended = false;
      mainBtn.disabled = false;
      toast(`Não foi possível finalizar: ${err.message}`, 6000, 'bad');
    }
  }

  async function leave() {
    if (ended) { done(); return; }
    const risk = !isTreino && s.answeredCount > 0;
    const ok = await confirmDialog({
      title: 'Sair da prova?',
      message: risk ? 'Suas respostas deste simulado ainda não foram corrigidas e serão perdidas.' : 'Você pode voltar ao mundo e começar outra quando quiser.',
      yes: 'Sair', no: 'Ficar', danger: risk,
    });
    if (ok) done();
  }

  function done(to = '/world') { clearActiveQuiz(); navigate(to); }

  // ───────── resultado ─────────
  function showResults(sum) {
    sfx.reward();
    setReturnMood(sum.percent >= 60 ? 'cheer' : 'sad');
    view.set(null, { pose: sum.percent >= 60 ? 'cheer' : 'sad' });
    const bestWorst = [];
    if (sum.best) bestWorst.push(h('div', { class: 'res-card mint' }, h('small', null, 'Melhor área'), h('b', null, `${sum.best.icone} ${sum.best.nome}`), h('span', null, `${sum.best.percent}%`)));
    if (sum.worst) bestWorst.push(h('div', { class: 'res-card pink' }, h('small', null, 'Área para melhorar'), h('b', null, `${sum.worst.icone} ${sum.worst.nome}`), h('span', null, `${sum.worst.percent}%`)));

    const wrongItems = s.items.filter((i) => !i.result?.correct).map((i) => i.q);
    const retry = wrongItems.length
      ? h('button', { class: 'btn btn-orange', type: 'button', onclick: () => beginQuiz({ mode: 'treino', questions: wrongItems, title: 'REFAZENDO ERRADAS' }) }, '🔁 Refazer as erradas')
      : null;

    const msg = sum.percent >= 80 ? 'Mandou muito bem! 🔥' : sum.percent >= 60 ? 'Bom resultado! Continue assim. 💪' : sum.percent >= 40 ? 'Está no caminho. Revise os erros! 📖' : 'Todo mestre já foi calouro. Bora revisar! 🌱';

    const review = h('div', { class: 'review' }, s.items.map((it, i) => reviewItem(it, i)));

    const res = h('section', { class: 'results' },
      h('div', { class: 'panel res-hero' },
        h('h2', { class: 'panel-title' }, '🎯 Seu resultado'),
        h('p', { class: 'res-msg' }, msg),
        h('div', { class: 'res-grid' },
          h('div', { class: 'res-card yellow' }, h('small', null, 'Acertos'), h('b', { class: 'huge' }, `${sum.correct}/${sum.total}`)),
          h('div', { class: 'res-card sky' }, h('small', null, 'Percentual'), h('b', { class: 'huge' }, `${sum.percent}%`)),
          h('div', { class: 'res-card' }, h('small', null, 'Tempo'), h('b', { class: 'huge' }, fmtDuration(sum.seconds))),
          h('div', { class: 'res-card orange' }, h('small', null, 'Recompensa'), h('b', null, `+${sum.xp} XP`), h('span', null, `+${sum.coins} 🪙`))),
        sum.blank ? h('p', { class: 'hint' }, `Em branco: ${sum.blank} · Erradas: ${sum.wrong}`) : null,
        !isTreino && !sum.bonus ? h('p', { class: 'hint' }, 'Bônus de simulado concluído exige ao menos 5 questões inéditas hoje.') : null,
        h('div', { class: 'res-grid two' }, bestWorst)),
      h('div', { class: 'panel' }, h('h3', { class: 'panel-title' }, 'Desempenho por área'),
        h('div', { class: 'area-bars' }, sum.byArea.map((a) => h('div', { class: 'area-row' },
          h('span', null, `${a.icone} ${a.nome}`),
          h('div', { class: 'bar mint' }, h('i', { style: { width: `${a.percent}%` } })),
          h('b', null, `${a.percent}%`))))),
      events.length ? h('div', { class: 'panel' }, h('h3', { class: 'panel-title' }, 'Conquistas e níveis'),
        h('div', { class: 'chips' }, events.map((e) => e.type === 'level' ? h('span', { class: 'chip yellow' }, `🎉 Nível ${e.info.level} — ${e.info.title}`) : h('span', { class: 'chip mint' }, `${e.achievement.icone} ${e.achievement.nome}`)))) : null,
      h('div', { class: 'res-actions' },
        h('button', { class: 'btn btn-yellow btn-lg', type: 'button', onclick: () => done() }, h('span', { class: 'emoji' }, '🌎'), 'Voltar ao mundo'),
        retry,
        h('button', { class: 'btn btn-sky', type: 'button', onclick: async () => { clearActiveQuiz(); await startRecommended(); } }, '📚 Estudar agora')),
      h('div', { class: 'panel' }, h('h3', { class: 'panel-title' }, 'Revisão das questões'), review));

    body.replaceChildren(res);
    nav.remove();
    counter.textContent = 'Finalizado';
    clock.textContent = '';
    exitBtn.textContent = '← Mundo';
    drawSide();
    window.scrollTo(0, 0);
  }

  function reviewItem(it, i) {
    const r = it.result;
    const status = !it.choice ? '⬜' : r?.correct ? '✅' : '❌';
    const det = h('details', { class: 'rv' },
      h('summary', null, h('span', { class: 'rv-n' }, `${status} ${i + 1}`), h('span', { class: 'rv-t' }, it.q.enunciado.length > 110 ? `${it.q.enunciado.slice(0, 110)}…` : it.q.enunciado), h('span', { class: 'chip' }, it.q.materia)),
      h('div', { class: 'rv-body' },
        h('p', { class: 'enunciado' }, it.q.enunciado),
        h('div', { class: 'opts static' }, it.q.alternativas.map((t, k) => {
          const L = LETTERS[k];
          const cls = L === r?.resposta ? 'correct' : it.choice === L ? 'wrong' : 'dim';
          return h('div', { class: `opt ${cls}` }, h('span', { class: 'opt-l' }, L), h('span', { class: 'opt-t' }, optContent(t)));
        })),
        h('p', { class: 'hint' }, it.choice ? `Sua resposta: ${it.choice} · Correta: ${r?.resposta}` : `Em branco · Correta: ${r?.resposta}`),
        h('p', { class: 'fb-exp' }, h('b', null, 'Explicação: '), r?.explicacao || '—'),
        h('p', { class: 'fonte' }, `Fonte: ${it.q.fonte}`)));
    return det;
  }

  // ───────── relógio ─────────
  function tickClock() {
    if (s.limitSeconds != null) {
      const rem = s.remaining();
      clock.textContent = `⏱️ ${fmtClock(rem)}`;
      clock.classList.toggle('low', rem <= 60);
      if (rem === 0 && !ended) { toast('⏰ Tempo esgotado! Finalizando…', 4000, 'bad'); finish(true); }
    } else clock.textContent = `⏱️ ${fmtClock(s.elapsed())}`;
  }

  // ───────── teclado ─────────
  const onKey = (e) => {
    if (ended || document.querySelector('.overlay') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toUpperCase();
    const idx = LETTERS.indexOf(k) >= 0 ? LETTERS.indexOf(k) : ['1', '2', '3', '4', '5'].indexOf(k);
    if (idx >= 0 && idx < s.current.q.alternativas.length) { s.choose(LETTERS[idx]); draw(); return; }
    if (e.key === 'ArrowRight' && !isTreino) { s.next(); draw(); } else if (e.key === 'ArrowLeft' && !isTreino) { s.prev(); draw(); } else if (k === 'M' && !isTreino) { s.toggleMark(); draw(); } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && !mainBtn.disabled) mainBtn.click();
  };
  window.addEventListener('keydown', onKey);
  const beforeUnload = (e) => { if (!ended && !isTreino && s.answeredCount) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);

  // ───────── montagem ─────────
  const sheetWrap = h('div', { class: 'sheet-wrap' }, sheet);
  const body = h('div', { class: 'quiz-body' }, h('div', { class: 'quiz-main' }, sheetWrap), side);
  root.append(h('div', { class: 'quiz' }, top, body, nav));
  document.body.classList.add('in-quiz');

  draw();
  tickClock();
  clockTimer = setInterval(tickClock, 1000);

  return () => {
    clearInterval(clockTimer);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('beforeunload', beforeUnload);
    document.body.classList.remove('in-quiz');
  };
}
