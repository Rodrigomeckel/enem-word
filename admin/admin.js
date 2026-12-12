/* Painel administrativo — ENEM Master / ENEM World.
   Segurança: esta página não lê tabelas. Tudo passa por funções admin_* no banco (supabase/07-admin.sql),
   que recusam quem não é administrador. As checagens daqui são só conveniência de interface. */
(function () {
  'use strict';

  const CFG = {
    url: 'https://tklnuxmyirzsybladkoc.supabase.co',
    key: 'sb_publishable_vma3Kmvvwf_7677ez_hPNA_fi9dAhNY',
  };
  let SH = null, HOST = null;   // raiz isolada (Shadow DOM): o CSS do painel e o do app não se misturam
  const $ = (s, r) => (r || SH).querySelector(s);
  const $$ = (s, r) => Array.from((r || SH).querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('pt-BR');
  const num = (v) => nf.format(Number(v) || 0);
  const pct = (v) => (v == null ? '—' : num(v) + '%');
  const fmtDT = (v) => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }); };
  const fmtD = (v) => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }); };
  const ago = (v) => {
    if (!v) return 'nunca';
    const s = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 1000));
    if (s < 60) return 'há ' + s + ' s';
    if (s < 3600) return 'há ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'há ' + Math.floor(s / 3600) + ' h';
    return 'há ' + Math.floor(s / 86400) + ' d';
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /* ───────── sessão (mesma configuração do login do ENEM Master) ───────── */
  const remember = () => { try { return localStorage.getItem('enemMaster.remember') !== '0'; } catch (e) { return true; } };
  const authStorage = {
    getItem(k) { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch (e) { return null; } },
    setItem(k, v) { try { const [u, o] = remember() ? [localStorage, sessionStorage] : [sessionStorage, localStorage]; u.setItem(k, v); o.removeItem(k); } catch (e) {} },
    removeItem(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {} },
  };
  let sb = null, me = null;
  const TEMPLATE = `<div id="gate" class="gate" role="status">
  <div class="gate-box">
    <div class="spin" aria-hidden="true"></div>
    <p id="gateMsg">Verificando acesso…</p>
    <a id="gateLink" class="btn" href="#" hidden>Voltar ao ENEM Master</a>
  </div>
</div>

<div id="app" class="shell" hidden>
  <aside class="side" id="side">
    <div class="brand">
      <span class="brand-ic" aria-hidden="true">E</span>
      <span class="brand-t"><b>ENEM Master</b><small>Painel administrativo</small></span>
    </div>
    <nav class="nav" id="nav" aria-label="Seções do painel">
      <a href="#" data-v="visao"><svg viewBox="0 0 24 24"><path d="M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z"/></svg><span>Visão geral</span></a>
      <a href="#" data-v="usuarios"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.900 2.100 6.500 5.500M16 5a3.500 3.500 0 010 6.500M18 14.800c2 .7 3.200 2.500 3.500 5.200"/></svg><span>Usuários</span></a>
      <a href="#" data-v="online"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.500"/><path d="M7.800 7.800a6 6 0 000 8.400M16.200 7.800a6 6 0 010 8.400M4.900 4.900a10 10 0 000 14.200M19.100 4.900a10 10 0 010 14.200"/></svg><span>Online agora</span><em class="count" id="cOnline"></em></a>
      <a href="#" data-v="mundos"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.800 2.700 4 5.700 4 9s-1.200 6.300-4 9c-2.800-2.700-4-5.700-4-9s1.200-6.300 4-9z"/></svg><span>Mundos</span></a>
      <a href="#" data-v="moderacao"><svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.500-3.200 8-8 9-4.800-1-8-4.500-8-9V6z"/><path d="M12 8v4.500M12 15.500v.01"/></svg><span>Moderação</span><em class="count warn" id="cReports"></em></a>
      <a href="#" data-v="suporte"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/></svg><span>Suporte</span><em class="count warn" id="cSupport"></em></a>
      <a href="#" data-v="conteudo"><svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/></svg><span>Questões</span></a>
      <a href="#" data-v="economia"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M14.500 9.200c-.5-.8-1.400-1.200-2.500-1.200-1.500 0-2.500.8-2.500 1.900 0 2.800 5.200 1.300 5.200 4.100 0 1.100-1.100 2-2.700 2-1.200 0-2.200-.5-2.800-1.400M12 6.500V8M12 16v1.500"/></svg><span>Economia</span></a>
      <a href="#" data-v="auditoria"><svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7"/></svg><span>Auditoria</span></a>
    </nav>
    <div class="side-foot">
      <a class="foot-link" href="#" id="closeLink"><svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>Voltar ao ENEM Master</a>
      <a class="foot-link" href="enem-word.html"><svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="11" rx="4"/><path d="M8 10.500v4M6 12.500h4M16 11.500v.01M18 13.500v.01"/></svg>Ir ao ENEM World</a>
    </div>
  </aside>

  <div class="main">
    <header class="top">
      <button class="icon-btn menu-btn" id="menuBtn" aria-label="Abrir menu" hidden></button>
      <div class="top-t"><h1 id="pageTitle">Visão geral</h1><p id="pageSub" class="muted"></p></div>
      <div class="top-r">
        <span class="stamp" id="stamp" aria-live="polite"></span>
        <button class="btn ghost sm" id="refreshBtn" title="Atualizar agora"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-2.600-5.900M20 4v5h-5"/></svg><span>Atualizar</span></button>
        <button class="icon-btn" id="themeBtn" aria-label="Mudar tema" title="Mudar tema"><svg class="i-moon" viewBox="0 0 24 24"><path d="M20 14.500A8 8 0 019.500 4 8 8 0 1020 14.500z"/></svg><svg class="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/></svg></button>
        <div class="me" id="me"></div>
        <button class="btn ghost sm" id="logoutBtn">Sair</button>
      </div>
    </header>
    <main id="view" class="view" tabindex="-1"></main>
  </div>
</div>

<!-- gaveta de detalhes -->
<div id="scrim" class="scrim" hidden></div>
<aside id="drawer" class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawerTitle" hidden>
  <header><h2 id="drawerTitle">Detalhes</h2><button class="icon-btn" id="drawerClose" aria-label="Fechar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
  <div id="drawerBody" class="drawer-body"></div>
</aside>

<!-- confirmação -->
<div id="dlg" class="dlg" role="dialog" aria-modal="true" hidden>
  <div class="dlg-box">
    <h3 id="dlgTitle"></h3>
    <p id="dlgText" class="muted"></p>
    <div class="dlg-act"><button class="btn ghost" id="dlgNo">Cancelar</button><button class="btn" id="dlgYes">Confirmar</button></div>
  </div>
</div>
<div id="toasts" class="toasts" aria-live="polite"></div>

`;

  function gate(msg, link) {
    if (!SH) return;
    $('#gateMsg').textContent = msg;
    const a = $('#gateLink'); a.hidden = !link;
    if (link) a.textContent = link.t;
    $('.spin').hidden = !!link;
    $('#gate').hidden = false; $('#app').hidden = true;
  }

  async function rpc(name, args) {
    const { data, error } = await sb.rpc(name, args || {});
    if (error) {
      const m = error.message || 'Erro desconhecido';
      if (error.code === '42501' || /Acesso restrito/i.test(m)) { gate('Esta área é só para administradores.', { t: 'Voltar ao ENEM Master' }); }
      throw new Error(/does not exist|schema cache|PGRST202/i.test(error.message + error.code) ? 'Função ' + name + ' não encontrada. Rode supabase/07-admin.sql no SQL Editor.' : m);
    }
    return data;
  }

  /* ───────── interface: utilitários ───────── */
  function toast(msg, bad) {
    if (!SH) return;
    const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3800);
  }
  function confirmBox(title, text, yes, danger) {
    return new Promise((res) => {
      $('#dlgTitle').textContent = title; $('#dlgText').textContent = text;
      const y = $('#dlgYes'); y.textContent = yes || 'Confirmar'; y.className = 'btn' + (danger ? ' danger' : '');
      const d = $('#dlg'); d.hidden = false; y.focus();
      const done = (v) => { d.hidden = true; y.onclick = n.onclick = null; document.removeEventListener('keydown', kd); res(v); };
      const n = $('#dlgNo'); const kd = (e) => { if (e.key === 'Escape') done(false); };
      y.onclick = () => done(true); n.onclick = () => done(false); document.addEventListener('keydown', kd);
    });
  }
  async function act(fn, okMsg, after) {
    try { await fn(); toast(okMsg); if (after) await after(); }
    catch (e) { toast(e.message, true); }
  }
  const bar = (rows, labelK, valK, fmt) => {
    const max = Math.max(1, ...rows.map((r) => Number(r[valK]) || 0));
    return '<div class="bars">' + rows.map((r) => `<div class="bar"><span title="${esc(r[labelK])}">${esc(r[labelK])}</span><div class="t"><i style="width:${Math.max(2, (Number(r[valK]) || 0) / max * 100)}%"></i></div><b>${esc(fmt ? fmt(r[valK], r) : num(r[valK]))}</b></div>`).join('') + '</div>';
  };
  const kpi = (l, v, s, live) => `<div class="card kpi${live ? ' live' : ''}"><span class="l">${esc(l)}</span><span class="v">${esc(v)}</span><span class="s">${esc(s || '')}</span></div>`;
  const skeleton = '<div class="grid g-kpi"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';

  /* gráfico de linhas/áreas em SVG (sem dependências) */
  function lineChart(days, series) {
    const W = 760, H = 220, L = 36, R = 8, T = 10, B = 24;
    const max = Math.max(1, ...series.flatMap((s) => days.map((d) => Number(d[s.k]) || 0)));
    const nice = (m) => { const p = Math.pow(10, Math.floor(Math.log10(m))); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
    const top = nice(max);
    const x = (i) => L + (days.length < 2 ? 0 : i * (W - L - R) / (days.length - 1));
    const y = (v) => T + (H - T - B) * (1 - v / top);
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = top * i / 4, yy = y(v); g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end">${num(Math.round(v))}</text>`; }
    const step = Math.max(1, Math.ceil(days.length / 7));
    days.forEach((d, i) => { if (i % step === 0 || i === days.length - 1) { const dt = new Date(d.day + 'T12:00:00'); g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}</text>`; } });
    const lines = series.map((s) => {
      const pts = days.map((d, i) => `${x(i).toFixed(1)},${y(Number(d[s.k]) || 0).toFixed(1)}`).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="var(${s.c})" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }).join('');
    const hit = days.map((d, i) => `<rect x="${x(i) - (W - L - R) / Math.max(1, days.length - 1) / 2}" y="${T}" width="${(W - L - R) / Math.max(1, days.length - 1)}" height="${H - T - B}" fill="transparent"><title>${fmtD(d.day)} — ${series.map((s) => s.n + ': ' + num(d[s.k])).join(' · ')}</title></rect>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico diário">${g}${lines}${hit}</svg>` +
      `<div class="legend">${series.map((s) => `<span><i style="background:var(${s.c})"></i>${esc(s.n)}</span>`).join('')}</div>`;
  }

  /* ───────── roteamento ───────── */
  const VIEWS = {
    visao: { t: 'Visão geral', s: 'Resumo do ENEM Master e do ENEM World', f: vVisao, auto: 30 },
    usuarios: { t: 'Usuários', s: 'Contas, progresso e ações', f: vUsuarios },
    online: { t: 'Online agora', s: 'Jogadores ativos nos últimos 2 minutos', f: vOnline, auto: 10 },
    mundos: { t: 'Mundos', s: 'Mundos criados no ENEM World', f: vMundos, auto: 30 },
    moderacao: { t: 'Moderação', s: 'Denúncias e chat dos mundos', f: vModeracao },
    suporte: { t: 'Suporte', s: 'Chamados dos usuários (eles enviam mensagens prontas; só você escreve)', f: vSuporte, auto: 30 },
    conteudo: { t: 'Questões', s: 'Banco de questões e desempenho', f: vConteudo },
    economia: { t: 'Economia', s: 'XP, moedas e loja', f: vEconomia },
    auditoria: { t: 'Auditoria', s: 'Registro de ações administrativas', f: vAuditoria },
  };
  let wanted = 'visao', cur = null, timer = null, stampT = null, lastAt = 0, token = 0;

  function route() {
    const key = VIEWS[wanted] ? wanted : 'visao';
    cur = key; $('#side').classList.remove('open'); closeDrawer();
    $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === key));
    $('#pageTitle').textContent = VIEWS[key].t; $('#pageSub').textContent = VIEWS[key].s;
    load(true);
  }
  async function load(first) {
    const v = VIEWS[cur], my = ++token, view = $('#view');
    clearInterval(timer);
    if (first) view.innerHTML = skeleton;
    try {
      await v.f(view, first, () => my === token);
      if (my !== token) return;
      lastAt = Date.now(); stamp();
    } catch (e) {
      if (my !== token) return;
      if (first || !view.querySelector('.card')) view.innerHTML = `<div class="err">${esc(e.message)}</div>`;
      else toast(e.message, true);
    }
    if (v.auto && my === token) timer = setInterval(() => { if (!document.hidden && !$('#drawer').offsetParent) load(false); }, v.auto * 1000);
  }
  function stamp() { $('#stamp').textContent = lastAt ? 'Atualizado ' + ago(lastAt) : ''; }

  /* ───────── Visão geral ───────── */
  let range = 30;
  async function vVisao(view, first, ok) {
    const [o, ts] = await Promise.all([rpc('admin_overview'), rpc('admin_timeseries', { p_days: range })]);
    if (!ok()) return;
    $('#cOnline').textContent = o.online.now || '';
    $('#cReports').textContent = o.moderation.reports_open || '';
    const u = o.users, on = o.online, w = o.worlds, c = o.content, e = o.economy, so = o.social;
    const acts = Object.entries(on.by_activity || {}).map(([k, n]) => ({ k: k || '—', n })).sort((a, b) => b.n - a.n);
    view.innerHTML = `
      <div class="grid g-kpi">
        ${kpi('Online agora', num(on.now), `${num(on.in_world)} em mundos · ${num(on.invisible)} invisíveis`, true)}
        ${kpi('Contas', num(u.total), `${num(u.admins)} admin · ${num(u.never_studied)} nunca estudaram`)}
        ${kpi('Novas contas (7 dias)', num(u.new_7d), `${num(u.new_24h)} nas últimas 24 h · ${num(u.new_30d)} em 30 dias`)}
        ${kpi('Ativos hoje', num(u.active_today), `${num(u.active_7d)} em 7 dias · ${num(u.active_30d)} em 30`)}
        ${kpi('Mundos criados', num(w.total), `${num(w.active_now)} com gente agora · ${num(w.with_guests)} com convidados`)}
        ${kpi('Membros em mundos', num(w.members), `${num(w.pending_invites)} convites pendentes · ${num(w.full)} lotados`)}
        ${kpi('Questões respondidas', num(c.answers), `${num(c.answers_24h)} nas últimas 24 h · acerto ${pct(c.accuracy)}`)}
        ${kpi('Simulados / redações', num(c.simulados) + ' / ' + num(c.essays), `${num(c.simulados_7d)} / ${num(c.essays_7d)} nos últimos 7 dias`)}
        ${kpi('Denúncias abertas', num(o.moderation.reports_open), `${num(o.moderation.reports_total)} no total · ${num(so.muted_now)} silenciados`)}
        ${kpi('Banco de questões', num(c.questions), `${num(c.official)} oficiais · ${num(c.training)} de treino`)}
        ${kpi('Amizades', num(so.friendships), `${num(so.friend_requests)} pedidos · ${num(so.blocks)} bloqueios`)}
        ${kpi('Moedas / compras', num(e.coins_in_wallets) + ' / ' + num(e.purchases), `${num(e.coins_spent)} moedas gastas · ${num(e.xp_total)} XP total`)}
      </div>
      <div class="card">
        <div class="row-h"><div><h2>Atividade diária</h2><p class="sub" style="margin:0">Cadastros, usuários ativos e questões respondidas por dia</p></div>
          <div class="seg" id="rg">${[7, 30, 90].map((d) => `<button data-d="${d}" class="${d === range ? 'on' : ''}">${d} dias</button>`).join('')}</div></div>
        ${lineChart(ts, [{ k: 'active', n: 'Ativos', c: '--c1' }, { k: 'signups', n: 'Novas contas', c: '--c2' }, { k: 'simulados', n: 'Simulados', c: '--c3' }, { k: 'messages', n: 'Mensagens de chat', c: '--c5' }])}
      </div>
      <div class="card"><h2>Questões respondidas por dia</h2><p class="sub">Volume de estudo no ENEM Master</p>
        ${lineChart(ts, [{ k: 'answers', n: 'Respostas', c: '--c1' }])}</div>
      <div class="grid g-2">
        <div class="card"><h2>O que os jogadores online estão fazendo</h2><p class="sub">Atividade atual no ENEM World</p>
          ${acts.length ? bar(acts, 'k', 'n') : '<div class="empty">Ninguém online agora.</div>'}</div>
        <div class="card"><h2>Observação</h2><p class="sub">Sobre o que este painel enxerga</p>
          <p class="muted" style="margin:0">O progresso do <b>ENEM Master</b> (simulados, redações e planos) fica no navegador de cada pessoa e só chega ao banco quando a conta usa o ENEM World. Contas, mundos, chat, XP e moedas são lidos direto do banco.</p></div>
      </div>`;
    $('#rg').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; range = +b.dataset.d; load(false); };
  }

  /* ───────── Usuários ───────── */
  const U = { q: '', filter: 'all', sort: 'created_at', dir: 'desc', page: 0, size: 25 };
  async function vUsuarios(view, first, ok) {
    if (first || !$('#uTable')) {
      view.innerHTML = `<div class="card">
        <div class="tools"><input type="search" id="uQ" placeholder="Buscar por nickname, nome ou e-mail" value="${esc(U.q)}" aria-label="Buscar usuários">
          <div class="chips" id="uF">${[['all', 'Todos'], ['online', 'Online'], ['admin', 'Admins'], ['muted', 'Silenciados'], ['inactive', 'Nunca estudaram']].map(([k, l]) => `<button class="chip ${U.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
          <button class="btn ghost sm" id="uCsv">Exportar CSV</button></div>
        <div id="uTable"></div></div>`;
      $('#uQ').oninput = debounce((e) => { U.q = e.target.value; U.page = 0; fill(); }, 300);
      $('#uF').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; U.filter = b.dataset.f; U.page = 0; $$('#uF .chip').forEach((c) => c.classList.toggle('on', c === b)); fill(); };
      $('#uCsv').onclick = exportCsv;
    }
    await fill(ok);
  }
  const uArgs = (off, lim) => ({ p_search: U.q || null, p_filter: U.filter, p_sort: U.sort, p_dir: U.dir, p_limit: lim, p_offset: off });
  async function fill(ok) {
    const box = $('#uTable'); if (!box) return;
    const d = await rpc('admin_list_users', uArgs(U.page * U.size, U.size));
    if (ok && !ok()) return;
    const cols = [['username', 'Usuário'], ['xp', 'XP', 1], ['answered', 'Questões', 1], ['accuracy', 'Acerto', 1], ['simulados', 'Simulados', 1], ['essays', 'Redações', 1], ['streak', 'Sequência', 1], ['created_at', 'Criada em'], ['last_seen', 'Visto']];
    const ar = (k) => (U.sort === k ? (U.dir === 'asc' ? ' ▲' : ' ▼') : '');
    const pages = Math.max(1, Math.ceil(d.total / U.size));
    box.innerHTML = `<div class="tw"><table><thead><tr>${cols.map(([k, l, n]) => `<th class="s${n ? ' n' : ''}" data-s="${k}">${l}${ar(k)}</th>`).join('')}<th>Mundo</th></tr></thead><tbody>${
      d.rows.map((r) => `<tr class="click" data-id="${esc(r.id)}"><td><span class="dot ${r.online ? 'on' : ''}"></span><span class="nm" style="display:inline-grid"><b>${esc(r.username)}${r.role === 'admin' ? ' <span class="tag admin">admin</span>' : ''}${r.muted ? ' <span class="tag warn">silenciado</span>' : ''}</b><small>${esc(r.nome || '')}</small></span></td>
        <td class="n">${num(r.xp)}</td><td class="n">${num(r.answered)}</td><td class="n">${pct(r.accuracy)}</td><td class="n">${num(r.simulados)}</td><td class="n">${num(r.essays)}</td><td class="n">${num(r.streak)}</td><td>${fmtD(r.created_at)}</td><td>${r.online ? 'agora' : ago(r.last_seen)}</td><td>${esc(r.world || '—')}</td></tr>`).join('') || `<tr><td colspan="10" class="empty">Nenhum usuário encontrado.</td></tr>`}</tbody></table></div>
      <div class="pager"><span>${num(d.total)} usuário(s)</span><span><button class="btn ghost sm" id="pPrev" ${U.page <= 0 ? 'disabled' : ''}>Anterior</button> &nbsp;Página ${U.page + 1} de ${pages}&nbsp; <button class="btn ghost sm" id="pNext" ${U.page + 1 >= pages ? 'disabled' : ''}>Próxima</button></span></div>`;
    $$('#uTable th.s').forEach((th) => th.onclick = () => { const k = th.dataset.s; if (U.sort === k) U.dir = U.dir === 'asc' ? 'desc' : 'asc'; else { U.sort = k; U.dir = k === 'username' ? 'asc' : 'desc'; } U.page = 0; fill(); });
    $$('#uTable tbody tr.click').forEach((tr) => tr.onclick = () => openUser(tr.dataset.id));
    $('#pPrev').onclick = () => { U.page--; fill(); }; $('#pNext').onclick = () => { U.page++; fill(); };
  }
  async function exportCsv() {
    const btn = $('#uCsv'); btn.disabled = true;
    try {
      let rows = [], off = 0, total = 1;
      while (off < total && off < 10000) { const d = await rpc('admin_list_users', uArgs(off, 100)); total = d.total; rows = rows.concat(d.rows); if (!d.rows.length) break; off += 100; }
      const cell = (v) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
      const head = ['username', 'nome', 'email', 'role', 'xp', 'moedas', 'questoes', 'acerto_pct', 'simulados', 'redacoes', 'sequencia', 'criada_em', 'ultimo_acesso', 'mundo'];
      const csv = [head.join(',')].concat(rows.map((r) => [r.username, r.nome, r.email, r.role, r.xp, r.coins, r.answered, r.accuracy, r.simulados, r.essays, r.streak, r.created_at, r.last_seen, r.world].map(cell).join(','))).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'usuarios-enem-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(rows.length + ' usuários exportados.');
    } catch (e) { toast(e.message, true); } finally { btn.disabled = false; }
  }

  /* gaveta de usuário */
  function openDrawer(title) { $('#drawerTitle').textContent = title; $('#drawer').hidden = false; $('#scrim').hidden = false; $('#drawerBody').innerHTML = '<div class="skel"></div>'; $('#drawerClose').focus(); }
  function closeDrawer() { $('#drawer').hidden = true; $('#scrim').hidden = true; }
  async function openUser(id) {
    openDrawer('Usuário');
    const body = $('#drawerBody');
    try {
      const d = await rpc('admin_user_detail', { p_user: id });
      const p = d.profile, a = d.account || {}, s = d.status || {}, isMe = p.id === me.id;
      const acc = p.answered ? Math.round(100 * p.correct / p.answered) : null;
      $('#drawerTitle').textContent = '@' + p.username;
      body.innerHTML = `
        <div><h3 style="font-size:20px">${esc(p.nome || p.username)} ${p.role === 'admin' ? '<span class="tag admin">admin</span>' : ''} ${s.online ? '<span class="tag ok">online</span>' : ''} ${s.muted_until && new Date(s.muted_until) > new Date() ? '<span class="tag warn">silenciado até ' + fmtDT(s.muted_until) + '</span>' : ''}</h3>
          <div class="muted mono">${esc(a.email || '')} · ${esc(a.provider || '')}</div></div>
        <div class="kv">
          <div><small>XP / moedas</small><b>${num(p.xp)} / ${num(p.coins)}</b></div>
          <div><small>Sequência (melhor)</small><b>${num(p.streak)} (${num(p.best_streak)})</b></div>
          <div><small>Questões · acerto</small><b>${num(p.answered)} · ${pct(acc)}</b></div>
          <div><small>Simulados · redações</small><b>${num(p.simulados)} · ${num(p.essays)}</b></div>
          <div><small>Conta criada</small><b>${fmtDT(p.created_at)}</b></div>
          <div><small>Último login</small><b>${fmtDT(a.last_sign_in_at)}</b></div>
          <div><small>Visto no jogo</small><b>${s.last_seen ? (s.online ? 'agora' : ago(s.last_seen)) : 'nunca'}</b></div>
          <div><small>Atividade atual</small><b>${esc(s.online ? (s.activity || '—') : '—')}${s.world ? ' · ' + esc(s.world) : ''}</b></div>
          <div><small>Amigos · conquistas</small><b>${num(d.friends)} · ${num(d.achievements)}</b></div>
          <div><small>Compras na loja</small><b>${num(d.purchases?.count)} (${num(d.purchases?.coins)} moedas)</b></div>
          <div><small>Bloqueado por</small><b>${num(d.blocked_by)} pessoa(s)</b></div>
          <div><small>Denúncias feitas / recebidas</small><b>${num(d.reports_made)} / ${num((d.reports_received || []).length)}</b></div>
        </div>
        <div><p class="sec-t">Mundo</p>${d.owned_world ? `<b>${esc(d.owned_world.nome)}</b> · dono · ${num(d.owned_world.members)} membro(s) · criado em ${fmtD(d.owned_world.created_at)}` : d.guest_in ? `Convidado em <b>${esc(d.guest_in.nome)}</b> (dono: @${esc(d.guest_in.owner)})` : '<span class="muted">Sem mundo.</span>'}</div>
        <div><p class="sec-t">Questões por dia (14 dias)</p>${lineChart((d.answers_14d || []).map((x) => ({ day: x.day, n: x.n })), [{ k: 'n', n: 'Respostas', c: '--c1' }])}</div>
        <div><p class="sec-t">Desempenho por área</p>${(d.by_area || []).length ? bar((d.by_area || []).map((x) => ({ area: x.area, p: x.answered ? Math.round(100 * x.correct / x.answered) : 0, a: x.answered })), 'area', 'p', (v, r) => v + '% de ' + r.a) : '<span class="muted">Sem dados.</span>'}</div>
        <div><p class="sec-t">Últimos simulados</p>${(d.simulados || []).length ? `<div class="tw"><table><tbody>${d.simulados.map((x) => `<tr><td>${esc(x.titulo)}</td><td class="n">${num(x.acertos)}/${num(x.total)}</td><td>${fmtD(x.created_at)}</td></tr>`).join('')}</tbody></table></div>` : '<span class="muted">Nenhum.</span>'}</div>
        <div><p class="sec-t">Últimas redações</p>${(d.essays || []).length ? `<div class="tw"><table><tbody>${d.essays.map((x) => `<tr><td>${esc(x.tema)}</td><td class="n">${num(x.words)} palavras</td><td>${fmtD(x.created_at)}</td></tr>`).join('')}</tbody></table></div>` : '<span class="muted">Nenhuma.</span>'}</div>
        ${(d.reports_received || []).length ? `<div><p class="sec-t">Denúncias recebidas</p><div class="list">${d.reports_received.map((x) => `<div class="item"><div class="hd"><span class="tag">${esc(x.reason)}</span><span class="tag">${esc(x.status)}</span><span class="sp">${fmtDT(x.created_at)}</span></div>${x.message_body ? `<blockquote>${esc(x.message_body)}</blockquote>` : ''}</div>`).join('')}</div></div>` : ''}
        ${(d.messages || []).length ? `<div><p class="sec-t">Últimas mensagens no chat</p><div class="list">${d.messages.map((x) => `<div class="item"><blockquote>${esc(x.body)}</blockquote><div class="hd"><span class="muted">${fmtDT(x.created_at)}</span><span class="sp"><button class="btn ghost sm" data-delmsg="${esc(x.id)}">Apagar</button></span></div></div>`).join('')}</div></div>` : ''}
        <div><p class="sec-t">Ações</p>
          ${isMe ? '<p class="muted">Você não pode alterar a própria conta por aqui.</p>' : `<div class="actions">
            <button class="btn ghost sm" data-role="${p.role === 'admin' ? 'student' : 'admin'}">${p.role === 'admin' ? 'Remover admin' : 'Tornar admin'}</button>
            <button class="btn ghost sm" data-kick>Expulsar do jogo</button>
            ${[[15, '15 min'], [60, '1 h'], [1440, '24 h'], [10080, '7 dias']].map(([m, l]) => `<button class="btn ghost sm" data-mute="${m}">Silenciar ${l}</button>`).join('')}
            <button class="btn ghost sm" data-mute="0">Remover silêncio</button></div>`}</div>`;
      const refresh = async () => { await openUser(id); if (cur === 'usuarios') fill(); };
      $$('[data-role]', body).forEach((b) => b.onclick = async () => { if (await confirmBox('Alterar permissão', `${b.dataset.role === 'admin' ? 'Dar' : 'Remover'} acesso de administrador de @${p.username}?`, 'Confirmar', b.dataset.role !== 'admin')) act(() => rpc('admin_set_role', { p_user: id, p_role: b.dataset.role }), 'Permissão atualizada.', refresh); });
      $$('[data-mute]', body).forEach((b) => b.onclick = () => act(() => rpc('admin_set_mute', { p_user: id, p_minutes: +b.dataset.mute }), +b.dataset.mute ? 'Usuário silenciado.' : 'Silêncio removido.', refresh));
      const k = $('[data-kick]', body); if (k) k.onclick = async () => { if (await confirmBox('Expulsar do jogo', `Desconectar @${p.username} do ENEM World agora?`, 'Expulsar', true)) act(() => rpc('admin_kick', { p_user: id }), 'Jogador expulso.', refresh); };
      $$('[data-delmsg]', body).forEach((b) => b.onclick = () => act(() => rpc('admin_delete_message', { p_id: +b.dataset.delmsg }), 'Mensagem apagada.', refresh));
    } catch (e) { body.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  /* ───────── Online agora ───────── */
  async function vOnline(view, first, ok) {
    const rows = await rpc('admin_online');
    if (!ok()) return;
    $('#cOnline').textContent = rows.length || '';
    view.innerHTML = `<div class="grid g-kpi">${kpi('Online agora', num(rows.length), 'atualiza a cada 10 s', true)}${kpi('Em mundos', num(rows.filter((r) => r.world).length), '')}${kpi('Invisíveis', num(rows.filter((r) => r.invisible).length), '')}</div>
      <div class="card"><div class="tw"><table><thead><tr><th>Usuário</th><th>Onde</th><th>Atividade</th><th>Sala</th><th class="n">XP</th><th>Visto</th><th></th></tr></thead><tbody>${
        rows.map((r) => `<tr class="click" data-id="${esc(r.user_id)}"><td><span class="dot on"></span><b>${esc(r.username)}</b>${r.invisible ? ' <span class="tag">invisível</span>' : ''}${r.muted ? ' <span class="tag warn">silenciado</span>' : ''}</td><td>${esc(r.world || r.where_)}</td><td>${esc(r.activity || '—')}</td><td>${esc(r.room || '—')}</td><td class="n">${num(r.xp)}</td><td>${ago(r.last_seen)}</td><td><button class="btn ghost sm" data-k="${esc(r.user_id)}" data-n="${esc(r.username)}">Expulsar</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Ninguém online agora.</td></tr>'}</tbody></table></div></div>`;
    $$('#view tr.click').forEach((tr) => tr.onclick = (e) => { if (e.target.closest('button')) return; openUser(tr.dataset.id); });
    $$('#view [data-k]').forEach((b) => b.onclick = async () => { if (await confirmBox('Expulsar do jogo', `Desconectar @${b.dataset.n} agora?`, 'Expulsar', true)) act(() => rpc('admin_kick', { p_user: b.dataset.k }), 'Jogador expulso.', () => load(false)); });
  }

  /* ───────── Mundos ───────── */
  const W = { q: '' };
  async function vMundos(view, first, ok) {
    const all = await rpc('admin_worlds');
    if (!ok()) return;
    const q = W.q.toLowerCase();
    const rows = all.filter((w) => !q || (w.nome || '').toLowerCase().includes(q) || (w.owner || '').toLowerCase().includes(q));
    const active = all.filter((w) => w.online > 0).length;
    view.innerHTML = `<div class="grid g-kpi">${kpi('Mundos criados', num(all.length), '')}${kpi('Com jogadores agora', num(active), '', true)}${kpi('Com convidados', num(all.filter((w) => w.member_count > 1).length), '')}${kpi('Mensagens (24 h)', num(all.reduce((s, w) => s + Number(w.messages_24h), 0)), '')}</div>
      <div class="card"><div class="tools"><input type="search" id="wQ" placeholder="Buscar mundo ou dono" value="${esc(W.q)}" aria-label="Buscar mundos"></div>
      <div class="tw"><table><thead><tr><th>Mundo</th><th>Dono</th><th>Membros</th><th class="n">Online</th><th class="n">Msgs 24 h</th><th>Criado em</th><th>Última atividade</th><th></th></tr></thead><tbody>${
        rows.map((w) => `<tr><td><b>${esc(w.nome)}</b></td><td><a href="#" data-u="${esc(w.owner_id)}">@${esc(w.owner)}</a></td><td>${(w.members || []).map((m) => `<span title="${esc(m.role)}"><span class="dot ${m.online ? 'on' : ''}"></span>${esc(m.username)}</span>`).join(' &nbsp; ')}</td><td class="n">${num(w.online)}</td><td class="n">${num(w.messages_24h)}</td><td>${fmtD(w.created_at)}</td><td>${w.last_seen ? ago(w.last_seen) : '—'}</td><td><button class="btn danger sm" data-w="${esc(w.id)}" data-n="${esc(w.nome)}">Excluir</button></td></tr>`).join('') || '<tr><td colspan="8" class="empty">Nenhum mundo.</td></tr>'}</tbody></table></div></div>`;
    const qi = $('#wQ'); qi.oninput = debounce((e) => { W.q = e.target.value; load(false).then(() => { const n = $('#wQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250);
    $$('#view [data-u]').forEach((a) => a.onclick = (e) => { e.preventDefault(); openUser(a.dataset.u); });
    $$('#view [data-w]').forEach((b) => b.onclick = async () => { if (await confirmBox('Excluir mundo', `Excluir "${b.dataset.n}" e remover todos os membros? Não dá para desfazer.`, 'Excluir', true)) act(() => rpc('admin_delete_world', { p_world: b.dataset.w }), 'Mundo excluído.', () => load(false)); });
  }

  /* ───────── Moderação ───────── */
  const M = { st: 'open', q: '' };
  async function vModeracao(view, first, ok) {
    if (first || !$('#mRep')) {
      view.innerHTML = `<div class="card"><div class="row-h"><div><h2>Denúncias</h2></div><div class="chips" id="mSt">${[['open', 'Abertas'], ['reviewed', 'Resolvidas'], ['dismissed', 'Descartadas'], ['all', 'Todas']].map(([k, l]) => `<button class="chip ${M.st === k ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}</div></div><div id="mRep" class="list"></div></div>
        <div class="card"><div class="row-h"><div><h2>Chat dos mundos</h2><p class="sub" style="margin:0">Mensagens ficam 24 h no banco</p></div><input type="search" id="mQ" placeholder="Buscar texto ou usuário" value="${esc(M.q)}"></div><div id="mMsg" class="list"></div></div>`;
      $('#mSt').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; M.st = b.dataset.s; $$('#mSt .chip').forEach((c) => c.classList.toggle('on', c === b)); repFill(); };
      $('#mQ').oninput = debounce((e) => { M.q = e.target.value; msgFill(); }, 300);
    }
    await Promise.all([repFill(ok), msgFill(ok)]);
    try { const open = await rpc('admin_reports', { p_status: 'open', p_limit: 300 }); $('#cReports').textContent = open.length || ''; } catch (e) {}
  }
  async function repFill(ok) {
    const rows = await rpc('admin_reports', { p_status: M.st, p_limit: 100 });
    if (ok && !ok()) return; const box = $('#mRep'); if (!box) return;
    box.innerHTML = rows.map((r) => `<div class="item"><div class="hd"><b>@${esc(r.reported_name)}</b> <span class="muted">denunciado por @${esc(r.reporter_name)}</span><span class="tag">${esc(r.reason)}</span><span class="tag ${r.status === 'open' ? 'bad' : ''}">${esc(r.status)}</span>${r.reports_against > 1 ? `<span class="tag warn">${num(r.reports_against)} denúncias contra</span>` : ''}<span class="sp">${fmtDT(r.created_at)}</span></div>
      ${r.message_body ? `<blockquote>${esc(r.message_body)}</blockquote>` : ''}${r.details ? `<div class="muted">${esc(r.details)}</div>` : ''}
      <div class="act"><button class="btn ghost sm" data-u="${esc(r.reported)}">Ver usuário</button>
        ${r.status === 'open' ? `<button class="btn sm" data-r="${r.id}" data-s="reviewed">Resolver</button><button class="btn ghost sm" data-r="${r.id}" data-s="dismissed">Descartar</button>` : `<button class="btn ghost sm" data-r="${r.id}" data-s="open">Reabrir</button>`}
        <button class="btn ghost sm" data-m="${esc(r.reported)}">Silenciar 24 h</button></div></div>`).join('') || '<div class="empty">Nenhuma denúncia aqui.</div>';
    $$('[data-u]', box).forEach((b) => b.onclick = () => openUser(b.dataset.u));
    $$('[data-r]', box).forEach((b) => b.onclick = () => act(() => rpc('admin_resolve_report', { p_id: +b.dataset.r, p_status: b.dataset.s }), 'Denúncia atualizada.', () => vModeracao($('#view'), false, () => true)));
    $$('[data-m]', box).forEach((b) => b.onclick = async () => { if (await confirmBox('Silenciar jogador', 'Silenciar este jogador por 24 horas?', 'Silenciar', true)) act(() => rpc('admin_set_mute', { p_user: b.dataset.m, p_minutes: 1440 }), 'Jogador silenciado.'); });
  }
  async function msgFill(ok) {
    const rows = await rpc('admin_messages', { p_search: M.q || null, p_limit: 100 });
    if (ok && !ok()) return; const box = $('#mMsg'); if (!box) return;
    box.innerHTML = rows.map((m) => `<div class="item"><div class="hd"><b>@${esc(m.username)}</b><span class="muted">${esc(m.world || 'mundo removido')}</span><span class="sp">${fmtDT(m.created_at)}</span></div><blockquote>${esc(m.body)}</blockquote>
      <div class="act"><button class="btn ghost sm" data-u="${esc(m.user_id)}">Ver usuário</button><button class="btn danger sm" data-d="${esc(m.id)}">Apagar</button></div></div>`).join('') || '<div class="empty">Nenhuma mensagem.</div>';
    $$('[data-u]', box).forEach((b) => b.onclick = () => openUser(b.dataset.u));
    $$('[data-d]', box).forEach((b) => b.onclick = () => act(() => rpc('admin_delete_message', { p_id: +b.dataset.d }), 'Mensagem apagada.', () => msgFill()));
  }

  /* ───────── Suporte ───────── */
  const SP = { st: 'open', q: '' };
  const SP_ST = { open: ['Aguardando', 'bad'], answered: ['Respondido', 'ok'], closed: ['Encerrado', ''] };
  const CANNED = [
    'Olá! Já estamos verificando o seu caso e voltamos por aqui assim que tivermos novidades.',
    'Tente atualizar a página (ou fechar e abrir o app) e limpar o cache do navegador. Depois me diga se resolveu.',
    'Pronto, ajustamos o que era necessário. Entre de novo na sua conta e confira, por favor.',
    'Obrigado pelo aviso! Já anotamos e vamos corrigir nas próximas atualizações.'
  ];
  async function vSuporte(view, first, ok) {
    const counts = await rpc('admin_support_counts'); if (!ok()) return;
    $('#cSupport').textContent = counts.open || '';
    if (first || !$('#sList')) {
      view.innerHTML = `<div class="grid g-kpi">${kpi('Aguardando resposta', num(counts.open), 'chamados novos ou com mensagem nova', true)}${kpi('Respondidos', num(counts.answered), '')}${kpi('Encerrados', num(counts.closed), '')}</div>
        <div class="card"><div class="row-h"><div class="chips" id="sSt">${[['open', 'Aguardando'], ['answered', 'Respondidos'], ['closed', 'Encerrados'], ['all', 'Todos']].map(([k, l]) => `<button class="chip ${SP.st === k ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}</div>
          <input type="search" id="sQ" placeholder="Buscar usuário ou assunto" value="${esc(SP.q)}" aria-label="Buscar chamados"></div><div id="sList" class="list"></div></div>`;
      $('#sSt').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; SP.st = b.dataset.s; $$('#sSt .chip').forEach((c) => c.classList.toggle('on', c === b)); supFill(); };
      $('#sQ').oninput = debounce((e) => { SP.q = e.target.value; supFill(); }, 300);
    }
    await supFill(ok);
  }
  async function supFill(ok) {
    const rows = await rpc('admin_support_list', { p_status: SP.st, p_search: SP.q || null, p_limit: 150 });
    if (ok && !ok()) return; const box = $('#sList'); if (!box) return;
    box.innerHTML = rows.map((r) => { const st = SP_ST[r.status] || SP_ST.open; return `<div class="item"><div class="hd">${r.admin_unread && r.status !== 'closed' ? '<span class="dot on" title="Mensagem nova"></span>' : ''}<b>@${esc(r.username)}</b>${r.nome ? `<span class="muted">${esc(r.nome)}</span>` : ''}<span class="tag">${r.app === 'world' ? 'ENEM World' : 'ENEM Master'}</span><span class="tag ${st[1]}">${st[0]}</span><span class="sp">${ago(r.updated_at)}</span></div>
      <div><b>${esc(r.subject)}</b> <span class="muted">· ${esc(r.category)} · ${num(r.msgs)} msg</span></div>
      <blockquote>${r.last_sender === 'admin' ? '<b>Você/suporte:</b> ' : ''}${esc(r.last_body)}</blockquote>
      <div class="act"><button class="btn sm" data-k="${r.id}">${r.status === 'closed' ? 'Ver conversa' : 'Abrir e responder'}</button><button class="btn ghost sm" data-u="${esc(r.user_id)}">Ver usuário</button></div></div>`; }).join('') || '<div class="empty">Nenhum chamado aqui.</div>';
    $$('[data-k]', box).forEach((b) => b.onclick = () => openTicket(+b.dataset.k));
    $$('[data-u]', box).forEach((b) => b.onclick = () => openUser(b.dataset.u));
  }
  async function openTicket(id) {
    openDrawer('Chamado #' + id);
    const body = $('#drawerBody');
    try {
      const d = await rpc('admin_support_thread', { p_ticket: id });
      const t = d.ticket, st = SP_ST[t.status] || SP_ST.open, closed = t.status === 'closed';
      body.innerHTML = `<div><h3 style="font-size:18px;margin-bottom:6px">${esc(t.subject)}</h3><div class="actions"><span class="tag ${st[1]}">${st[0]}</span><span class="tag">${t.app === 'world' ? 'ENEM World' : 'ENEM Master'}</span><span class="tag">${esc(t.category)}</span></div></div>
        <div class="kv"><div><small>Usuário</small><b>@${esc(t.username)}</b>${t.nome ? `<small>${esc(t.nome)}</small>` : ''}</div><div><small>Aberto em</small><b>${fmtDT(t.created_at)}</b><small>conta desde ${fmtD(t.user_since)} · ${num(t.xp)} XP</small></div></div>
        ${t.client_info ? `<div class="muted mono" style="word-break:break-all;font-size:12px" title="Aparelho / navegador">📱 ${esc(t.client_info)}</div>` : ''}
        <div><p class="sec-t">Conversa</p><div class="thread">${d.messages.map((m) => `<div class="bub ${m.sender}"><b>${m.sender === 'admin' ? 'Suporte' + (m.author ? ' (@' + esc(m.author) + ')' : '') : '@' + esc(t.username)}</b>${esc(m.body)}<small>${fmtDT(m.created_at)}</small></div>`).join('')}</div>
          <p class="muted" style="font-size:12.5px;margin:8px 0 0">O usuário só envia mensagens prontas; você escreve livremente.</p></div>
        <div><p class="sec-t">${closed ? 'Chamado encerrado' : 'Sua resposta'}</p>
          ${closed ? '' : `<div class="chips canned">${CANNED.map((c, i) => `<button class="chip" data-c="${i}">${esc(c.slice(0, 28))}…</button>`).join('')}</div>
          <textarea id="sR" rows="5" maxlength="1000" style="width:100%;margin-top:8px" placeholder="Escreva a resposta ao usuário…" aria-label="Resposta"></textarea>
          <div class="muted" style="font-size:12px;text-align:right"><span id="sN">0</span>/1000</div>
          <div class="actions" style="margin-top:6px"><button class="btn" id="sSend">Enviar resposta</button><button class="btn ghost" id="sSendClose">Enviar e encerrar</button></div>`}
          <div class="actions" style="margin-top:10px">${closed ? '<button class="btn" id="sReopen">Reabrir chamado</button>' : '<button class="btn ghost sm" id="sClose">Encerrar sem responder</button>'}<button class="btn ghost sm" data-u="${esc(t.user_id)}">Ver usuário</button></div></div>`;
      const after = async () => { await openTicket(id); await supFill(); try { const c = await rpc('admin_support_counts'); $('#cSupport').textContent = c.open || ''; } catch (e) {} };
      const ta = $('#sR');
      if (ta) {
        ta.oninput = () => { $('#sN').textContent = ta.value.length; };
        $$('[data-c]', body).forEach((b) => b.onclick = () => { ta.value = CANNED[+b.dataset.c]; ta.oninput(); ta.focus(); });
        const send = (close) => () => { const v = ta.value.trim(); if (!v) { toast('Escreva a resposta.', true); return; } act(() => rpc('admin_support_reply', { p_ticket: id, p_body: v, p_close: close }), close ? 'Resposta enviada e chamado encerrado.' : 'Resposta enviada.', after); };
        $('#sSend').onclick = send(false); $('#sSendClose').onclick = send(true);
      }
      const cl = $('#sClose'); if (cl) cl.onclick = async () => { if (await confirmBox('Encerrar chamado', 'Encerrar sem responder? O usuário será avisado de que o chamado foi encerrado.', 'Encerrar')) act(() => rpc('admin_support_set_status', { p_ticket: id, p_status: 'closed' }), 'Chamado encerrado.', after); };
      const ro = $('#sReopen'); if (ro) ro.onclick = () => act(() => rpc('admin_support_set_status', { p_ticket: id, p_status: 'open' }), 'Chamado reaberto.', after);
      $$('[data-u]', body).forEach((b) => b.onclick = () => openUser(b.dataset.u));
    } catch (e) { body.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  /* ───────── Questões ───────── */
  async function vConteudo(view, first, ok) {
    const d = await rpc('admin_content'); if (!ok()) return;
    const qrow = (r, k) => `<tr><td>${esc(r.area || '—')}${r.materia ? ' · ' + esc(r.materia) : ''}${r.ano ? ' · ' + esc(r.ano) : ''}<div class="muted" style="white-space:normal;max-width:520px">${esc(r.enunciado)}</div></td><td class="n">${num(r.answers)}</td>${k ? `<td class="n">${pct(r.accuracy)}</td>` : ''}</tr>`;
    view.innerHTML = `<div class="card"><h2>Por área</h2><p class="sub">Questões ativas e desempenho dos usuários</p><div class="tw"><table><thead><tr><th>Área</th><th class="n">Oficiais</th><th class="n">Treino</th><th class="n">Respostas</th><th class="n">Acerto</th></tr></thead><tbody>${
      d.by_area.map((r) => `<tr><td>${esc(r.area)}</td><td class="n">${num(r.official)}</td><td class="n">${num(r.training)}</td><td class="n">${num(r.answers)}</td><td class="n">${pct(r.accuracy)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sem questões.</td></tr>'}</tbody></table></div></div>
      <div class="grid g-2"><div class="card"><h2>Oficiais por ano</h2><p class="sub">Provas importadas</p>${d.by_year.length ? bar(d.by_year.map((y) => ({ ano: String(y.ano), total: y.total })), 'ano', 'total') : '<div class="empty">Nenhuma ainda.</div>'}</div>
      <div class="card"><h2>Mais respondidas</h2><p class="sub">Top 10</p><div class="tw"><table><tbody>${d.most_answered.map((r) => qrow(r)).join('') || '<tr><td class="empty">Sem dados.</td></tr>'}</tbody></table></div></div></div>
      <div class="card"><h2>Mais difíceis</h2><p class="sub">Menor taxa de acerto (mínimo de 5 respostas)</p><div class="tw"><table><thead><tr><th>Questão</th><th class="n">Respostas</th><th class="n">Acerto</th></tr></thead><tbody>${d.hardest.map((r) => qrow(r, 1)).join('') || '<tr><td colspan="3" class="empty">Sem dados suficientes.</td></tr>'}</tbody></table></div></div>`;
  }

  /* ───────── Economia ───────── */
  async function vEconomia(view, first, ok) {
    const d = await rpc('admin_economy'); if (!ok()) return;
    view.innerHTML = `<div class="grid g-2"><div class="card"><h2>Ranking de XP</h2><p class="sub">Top 10</p><div class="tw"><table><thead><tr><th>#</th><th>Usuário</th><th class="n">XP</th><th class="n">Moedas</th><th class="n">Sequência</th></tr></thead><tbody>${
      d.top_xp.map((r, i) => `<tr class="click" data-id="${esc(r.id)}"><td>${i + 1}</td><td><b>${esc(r.username)}</b></td><td class="n">${num(r.xp)}</td><td class="n">${num(r.coins)}</td><td class="n">${num(r.streak)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sem dados.</td></tr>'}</tbody></table></div></div>
      <div class="card"><h2>Distribuição de níveis</h2><p class="sub">Quantas pessoas em cada nível</p>${bar(d.levels.map((l) => ({ l: 'Nível ' + l.level, n: l.n })), 'l', 'n')}</div></div>
      <div class="card"><h2>Loja</h2><p class="sub">Vendas por item</p><div class="tw"><table><thead><tr><th>Item</th><th>Categoria</th><th class="n">Preço</th><th class="n">Vendidos</th><th class="n">Moedas</th></tr></thead><tbody>${
      d.shop.map((r) => `<tr><td>${esc(r.nome)}</td><td>${esc(r.categoria)}</td><td class="n">${num(r.preco_moedas)}</td><td class="n">${num(r.sold)}</td><td class="n">${num(r.coins)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sem itens.</td></tr>'}</tbody></table></div></div>`;
    $$('#view tr.click').forEach((tr) => tr.onclick = () => openUser(tr.dataset.id));
  }

  /* ───────── Auditoria ───────── */
  const LABELS = { set_role: 'Alterou permissão', set_mute: 'Silenciou/liberou', kick: 'Expulsou do jogo', world_delete: 'Excluiu mundo', message_delete: 'Apagou mensagem', report_resolve: 'Atualizou denúncia', support_reply: 'Respondeu no suporte', support_closed: 'Encerrou chamado', support_open: 'Reabriu chamado' };
  async function vAuditoria(view, first, ok) {
    const rows = await rpc('admin_audit_log', { p_limit: 200 }); if (!ok()) return;
    view.innerHTML = `<div class="card"><div class="tw"><table><thead><tr><th>Quando</th><th>Admin</th><th>Ação</th><th>Alvo</th><th>Detalhes</th></tr></thead><tbody>${
      rows.map((r) => `<tr><td>${fmtDT(r.created_at)}</td><td>@${esc(r.admin || '?')}</td><td>${esc(LABELS[r.action] || r.action)}</td><td>${r.target ? '@' + esc(r.target) : '—'}</td><td class="mono" style="white-space:normal;max-width:420px">${esc(r.details && Object.keys(r.details).length ? JSON.stringify(r.details) : '')}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nenhuma ação registrada ainda.</td></tr>'}</tbody></table></div></div>`;
  }

  /* ───────── início ───────── */
  /* ───────── abrir / fechar (o painel vive DENTRO do index, sem página própria) ───────── */
  let escHandler = null;
  function close() {
    clearInterval(timer); clearInterval(stampT); token++;
    if (escHandler) document.removeEventListener('keydown', escHandler);
    if (HOST) HOST.remove();
    HOST = SH = null; me = null;
    document.body.style.overflow = prevOverflow;
  }
  let prevOverflow = '';

  async function open(client) {
    if (HOST) return;
    prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    HOST = document.createElement('div'); HOST.id = 'enemAdminHost';
    HOST.classList.toggle('dark', document.documentElement.classList.contains('dark'));
    SH = HOST.attachShadow({ mode: 'open' });
    SH.innerHTML = `<link rel="stylesheet" href="admin/admin.css"><div class="adm-wrap">${TEMPLATE}</div>`;
    document.body.appendChild(HOST);
    wanted = 'visao';
    try {
      if (client) sb = client;
      else {
        if (!window.supabase || !window.supabase.createClient) throw new Error('Não foi possível carregar o Supabase.');
        sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: authStorage } });
      }
      const back = (e) => { e.preventDefault(); close(); };
      $('#gateLink').onclick = back; $('#closeLink').onclick = back;
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { gate('Entre na sua conta para abrir o painel.', { t: 'Voltar ao ENEM Master' }); return; }
      const { data: prof, error } = await sb.from('profiles').select('id,username,nome,role').eq('id', session.user.id).maybeSingle();
      if (error || !prof) { gate('Não foi possível verificar sua conta. Tente de novo.', { t: 'Voltar ao ENEM Master' }); return; }
      if (prof.role !== 'admin') { gate('Esta área é só para administradores.', { t: 'Voltar ao ENEM Master' }); return; }
      me = prof;
      $('#me').textContent = '@' + prof.username;
      $('#gate').hidden = true; $('#app').hidden = false;

      $('#themeBtn').onclick = () => {
        if (typeof window.toggleTheme === 'function') window.toggleTheme();
        else {
          const dark = !document.documentElement.classList.contains('dark');
          document.documentElement.classList.toggle('dark', dark);
          try { const st = JSON.parse(localStorage.getItem('enemMaster.v1') || '{}'); st.theme = dark ? 'dark' : 'light'; localStorage.setItem('enemMaster.v1', JSON.stringify(st)); } catch (e) {}
        }
        setTimeout(() => HOST && HOST.classList.toggle('dark', document.documentElement.classList.contains('dark')), 60);
      };
      $('#refreshBtn').onclick = () => load(false);
      $('#logoutBtn').onclick = async () => { close(); if (typeof window.authLogout === 'function') window.authLogout(); else { try { await sb.auth.signOut(); } catch (e) {} location.reload(); } };
      const mb = $('#menuBtn'); mb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'; mb.hidden = false;
      mb.onclick = () => $('#side').classList.toggle('open');
      $('#drawerClose').onclick = closeDrawer; $('#scrim').onclick = closeDrawer;
      $('#nav').onclick = (e) => { const a = e.target.closest('a[data-v]'); if (!a) return; e.preventDefault(); wanted = a.dataset.v; route(); };
      escHandler = (e) => { if (e.key === 'Escape' && SH && !$('#drawer').hidden && $('#dlg').hidden) closeDrawer(); };
      document.addEventListener('keydown', escHandler);
      stampT = setInterval(stamp, 5000);
      route();
      rpc('admin_support_counts').then((c) => { if (SH) $('#cSupport').textContent = c.open || ''; }).catch(() => {});
      rpc('admin_overview').then((o) => { if (!SH) return; $('#cOnline').textContent = o.online.now || ''; $('#cReports').textContent = o.moderation.reports_open || ''; }).catch(() => {});
    } catch (e) { if (SH) gate('Erro ao abrir o painel: ' + e.message, { t: 'Voltar ao ENEM Master' }); }
  }
  window.EnemAdmin = { open, close };
})();
