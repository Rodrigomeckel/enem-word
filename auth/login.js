/* ENEM Master — login com Supabase.
   - Entrar com usuário (ou e-mail) + senha
   - Criar conta em 2 etapas (nome/usuário → e-mail/senha)
   - Continuar com Google
   - Recuperar senha
   Depende de: assets/vendor/supabase.js (window.supabase) e das funções do app (enterApp, applyName, showToast, toggleTheme). */
(function () {
  'use strict';

  // A chave "publishable" é pública por design: quem protege os dados é a RLS (supabase/01-login.sql).
  const CFG = {
    url: 'https://tklnuxmyirzsybladkoc.supabase.co',
    key: 'sb_publishable_vma3Kmvvwf_7677ez_hPNA_fi9dAhNY',
    // Cadastro sem e-mail: o Supabase Auth exige um e-mail, então cada conta recebe um interno
    // (usuario@dominio). Nenhuma mensagem é enviada para ele. Use um domínio seu, se tiver.
    emailDomain: 'enemmaster.app',
  };

  const root = document.getElementById('view-login');
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => Array.from(root.querySelectorAll(s));

  let sb = null;          // cliente Supabase
  let session = null;     // sessão atual
  const GAME_URL = 'enem-word.html';
  const NEXT_KEY = 'enemMaster.next';
  let pendingView = null; // tela que o usuário queria abrir antes de ser mandado ao login ('game' = ENEM World)
  // guarda o destino também no navegador: o login com Google recarrega a página e a variável se perderia
  const saveNext = (v) => { try { v ? sessionStorage.setItem(NEXT_KEY, v) : sessionStorage.removeItem(NEXT_KEY); } catch (e) {} };
  const readNext = () => { try { return sessionStorage.getItem(NEXT_KEY); } catch (e) { return null; } };
  const qs = new URLSearchParams(location.search);
  const wantsGame = qs.get('login') === 'game';   // veio do jogo sem sessão
  const wantsAdmin = qs.get('login') === 'admin'; // veio do painel administrativo sem sessão
  // O painel não tem página própria: é carregado sob demanda, DENTRO do index, e só para quem é admin.
  // (A proteção real está no banco — funções admin_* recusam quem não é admin —, não em esconder a URL.)
  let adminLoading = null;
  function openAdminPanel() {
    if (!window.EnemAdmin) {
      adminLoading = adminLoading || new Promise((res, rej) => {
        const sc = document.createElement('script'); sc.src = 'admin/admin.js';
        sc.onload = res; sc.onerror = () => { adminLoading = null; rej(new Error('painel')); };
        document.head.appendChild(sc);
      });
      return adminLoading.then(() => window.EnemAdmin.open(sb)).catch(() => { if (typeof showToast === 'function') showToast('Não foi possível abrir o painel.', 'info'); });
    }
    return window.EnemAdmin.open(sb);
  }
  window.openAdminPanel = openAdminPanel;

  // Suporte: mensagens prontas + resposta do administrador (support/support.js, banco: supabase/08-suporte.sql)
  let supportLoading = null;
  function paintSupportBadge(n) {
    document.querySelectorAll('[data-support-badge]').forEach((b) => { b.textContent = n > 9 ? '9+' : String(n); b.hidden = !n; });
  }
  async function refreshSupportBadge() {
    if (!session || !sb || !window.EnemSupport) return;
    paintSupportBadge(await window.EnemSupport.unread(sb));
  }
  function loadSupport() {
    if (window.EnemSupport) return Promise.resolve();
    supportLoading = supportLoading || new Promise((res, rej) => {
      const sc = document.createElement('script'); sc.src = 'support/support.js';
      sc.onload = res; sc.onerror = () => { supportLoading = null; rej(new Error('suporte')); };
      document.head.appendChild(sc);
    });
    return supportLoading;
  }
  window.openSupport = function () {
    if (!session) { pendingView = 'dashboard'; saveNext('dashboard'); showLogin('home'); return; }
    return loadSupport()
      .then(() => window.EnemSupport.open({ client: sb, app: 'master', theme: 'auto', onClose: refreshSupportBadge }))
      .catch(() => { if (typeof showToast === 'function') showToast('Não foi possível abrir o suporte agora.', 'info'); });
  };
  // "pontinho" vermelho no botão quando o suporte respondeu (confere ao entrar e a cada 2 min)
  setInterval(() => { if (!document.hidden) loadSupport().then(refreshSupportBadge).catch(() => {}); }, 120000);
  const bounced = wantsGame && qs.has('r');        // o jogo acabou de nos mandar de volta
  const ACC_KEY = 'enemMaster.hasAccount';          // este navegador já entrou numa conta alguma vez?
  const hasAccount = () => { try { return localStorage.getItem(ACC_KEY) === '1'; } catch (e) { return true; } };
  // quem vem do jogo sem conta cadastrada cai direto na tela de criar conta
  const gameLoginScreen = () => (hasAccount() ? 'home' : 'signup');
  let interactive = false;                         // true depois que a pessoa entra de fato (formulário/Google)
  const authUrl = location.hash + location.search;
  let inRecovery = /type=recovery/.test(authUrl);   // chegou pelo link "esqueci minha senha"
  let oauthPending = /access_token=|refresh_token=|[?&]code=/.test(authUrl) && !inRecovery; // voltou do Google / confirmação de e-mail

  /* ───────── "Lembrar-me": local (persiste) x sessão (some ao fechar a aba) ───────── */
  const REMEMBER_KEY = 'enemMaster.remember';
  const remember = () => { try { return localStorage.getItem(REMEMBER_KEY) !== '0'; } catch (e) { return true; } };
  const setRemember = (v) => { try { localStorage.setItem(REMEMBER_KEY, v ? '1' : '0'); } catch (e) {} };
  const authStorage = {
    getItem(k) { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch (e) { return null; } },
    setItem(k, v) {
      try {
        const [use, other] = remember() ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
        use.setItem(k, v); other.removeItem(k);
      } catch (e) {}
    },
    removeItem(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {} },
  };

  /* ───────── utilidades de UI ───────── */
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.600 5.100A10.500 10.500 0 0112 5c6.400 0 10 7 10 7a17 17 0 01-3.200 4.100M6.300 6.300C3.500 8.100 2 12 2 12s3.600 7 10 7c1.700 0 3.200-.4 4.500-1.100M9.900 9.900a3 3 0 004.200 4.200"/></svg>';

  function showMsg(el, text, kind) {
    if (!el) return;
    el.textContent = text;
    el.className = 'lg-msg show ' + (kind || 'bad');
    if ((kind || 'bad') === 'bad') { el.classList.remove('lg-shake'); void el.offsetWidth; el.classList.add('lg-shake'); }
  }
  function clearMsgs() { $$('.lg-msg').forEach((m) => { m.className = 'lg-msg'; m.textContent = ''; }); }
  function loading(btn, on) { if (!btn) return; btn.classList.toggle('is-loading', on); btn.disabled = on ? true : btn.dataset.keepDisabled === '1'; }

  function setScreen(name) {
    root.dataset.screen = name;
    clearMsgs();
    root.scrollTop = 0;
    const first = { home: null, signup: '#lgName', recovery: '#lgRecPass' }[name];
    if (first && !matchMedia('(pointer:coarse)').matches) setTimeout(() => { const el = $(first); if (el) el.focus(); }, 60);
  }

  // ao reabrir o login (ex.: depois de sair da conta) não deixa senha nem dados antigos nos campos
  function resetForms() {
    $$('input[type="text"],input[type="email"],input[type="password"]').forEach((i) => { i.value = ''; });
    $$('[data-eye]').forEach((b) => { b.innerHTML = EYE; b.setAttribute('aria-label', 'Mostrar senha'); b.parentElement.querySelector('input').type = 'password'; });
    acc.classList.remove('open'); toggleBtn.setAttribute('aria-expanded', 'false');
    nickHint.className = 'lg-hint'; nickHint.textContent = NICK_DEFAULT; nickState = null;
    const fin = $('#lgFinish'); fin.dataset.keepDisabled = '1'; fin.disabled = true;
    clearMsgs();
  }

  function showLogin(screen) {
    if (!root.classList.contains('active')) resetForms();
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    root.classList.add('active');
    document.body.dataset.view = 'login';
    setScreen(screen || 'home');
  }

  /* ───────── mensagens de erro em português ───────── */
  const FRIENDLY = [
    [/invalid login credentials/i, 'Usuário ou senha incorretos.'],
    [/user already registered|already been registered/i, 'Este e-mail já está cadastrado.'],
    [/email not confirmed/i, 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).'],
    [/password should be at least|weak.?password/i, 'A senha precisa ter pelo menos 6 caracteres.'],
    [/database error saving new user/i, 'Não foi possível criar a conta. Esse usuário pode já estar em uso.'],
    [/rate limit|too many/i, 'Muitas tentativas. Aguarde um instante e tente de novo.'],
    [/unable to validate email|invalid.*email/i, 'Esse e-mail não parece válido.'],
    [/same.*password|different from the old/i, 'A nova senha precisa ser diferente da atual.'],
    [/failed to fetch|networkerror|load failed/i, 'Sem conexão com o servidor. Verifique sua internet e tente de novo.'],
    [/provider is not enabled|unsupported provider/i, 'O login com Google ainda não foi ativado no Supabase.'],
    [/signups? not allowed|signup.*disabled/i, 'Novos cadastros estão desativados no Supabase.'],
  ];
  function friendly(err) {
    const msg = (err && (err.message || err.msg || err.error_description)) || String(err || '');
    const hit = FRIENDLY.find(([re]) => re.test(msg));
    return new Error(hit ? hit[1] : (msg || 'Algo deu errado. Tente novamente.'));
  }
  const needSb = () => { if (!sb) throw new Error('Não foi possível carregar o login. Recarregue a página.'); };

  /* ───────── usuário → e-mail ───────── */
  const USER_RE = /^[A-Za-z0-9_]{3,20}$/;
  const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  async function resolveEmail(idOrEmail) {
    const v = idOrEmail.trim();
    if (v.includes('@')) return v;
    const { data, error } = await sb.rpc('email_for_username', { p_username: v });
    if (error) throw friendly(error);
    return data || null;
  }
  async function usernameFree(u) {
    try {
      const { data, error } = await sb.rpc('username_available', { p_username: u });
      if (error) return null; // função ainda não criada → não bloqueia
      return data === true;
    } catch (e) { return null; }
  }

  /* ───────── depois de autenticar ───────── */
  async function loadProfile(user) {
    let nome = null, username = null, role = null;
    try {
      const { data } = await sb.from('profiles').select('nome,username,role').eq('id', user.id).maybeSingle();
      if (data) { nome = data.nome; username = data.username; role = data.role; }
    } catch (e) {}
    const meta = user.user_metadata || {};
    nome = nome || meta.nome || meta.full_name || meta.name || username || (user.email || '').split('@')[0] || 'Estudante';
    return { nome, username, role };
  }

  async function onSignedIn(user, fromEvent) {
    try { localStorage.setItem(ACC_KEY, '1'); } catch (e) {}
    const prof = await loadProfile(user);
    try {
      state.name = String(prof.nome).slice(0, 40);
      if (typeof applyName === 'function') applyName();
      const av = document.querySelector('#view-app header [title="Perfil"]');
      if (av && prof.username) av.title = 'Perfil · @' + prof.username;
    } catch (e) {}
    if (inRecovery) return;
    syncAdminLinks(prof.role === 'admin');
    loadSupport().then(refreshSupportBadge).catch(() => {});
    if (prof.role === 'admin' && readNext() === 'admin' && !root.classList.contains('active')) {   // vindo do jogo
      saveNext(null); openAdminPanel(); return;
    }
    const loginOpen = root.classList.contains('active');
    if (loginOpen || oauthPending) {
      oauthPending = false;
      const isAdmin = prof.role === 'admin';
      // administradores que entram pelo login normal caem direto no painel
      const target = pendingView || readNext() || (isAdmin && interactive ? 'admin' : 'dashboard');
      pendingView = null; saveNext(null);
      history.replaceState(null, '', location.pathname);
      if (target === 'game') {
        // se o jogo já nos devolveu uma vez com sessão ativa, não entra em loop
        if (bounced && !interactive) {
          enterApp('landing');
          if (typeof showToast === 'function') showToast('Não foi possível abrir o ENEM World agora. Tente de novo em instantes.', 'info');
          return;
        }
        location.href = GAME_URL;
        return;
      }
      if (target === 'admin') {
        enterApp('dashboard');
        if (isAdmin) { openAdminPanel(); return; }
        if (typeof showToast === 'function') showToast('Esta área é só para administradores.', 'info');
        return;
      }
      enterApp(target);
      if (typeof showToast === 'function') showToast('Olá, ' + String(prof.nome).split(' ')[0] + '!', 'success');
    }
  }

  /* ───────── cliente Supabase ───────── */
  function boot() {
    if (!window.supabase || !window.supabase.createClient) { console.error('supabase-js não carregou'); return; }
    sb = window.supabase.createClient(CFG.url, CFG.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: authStorage },
    });
    sb.auth.onAuthStateChange((event, s) => {
      session = s || null;
      // Importante: não chamar o Supabase direto aqui dentro (pode travar o lock de auth) → adia.
      if (event === 'PASSWORD_RECOVERY') { inRecovery = true; setTimeout(() => showLogin('recovery'), 0); return; }
      if (event === 'SIGNED_OUT') { return; }
      if (s && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) setTimeout(() => onSignedIn(s.user, event), 0);
    });

    if (wantsGame) { pendingView = 'game'; saveNext('game'); showLogin(gameLoginScreen()); }
    else if (wantsAdmin) { pendingView = 'admin'; saveNext('admin'); showLogin('home'); }

    const p = new URLSearchParams((location.hash || '').replace(/^#/, '') || location.search);
    const oauthErr = p.get('error_description');
    if (oauthErr) {
      history.replaceState(null, '', location.pathname);
      showLogin('home');
      showMsg($('#lgMsgHome'), friendly({ message: oauthErr.replace(/\+/g, ' ') }).message);
    }
  }

  /* ───────── atalho "Painel administrativo" (só aparece para administradores) ───────── */
  function syncAdminLinks(isAdmin) {
    document.querySelectorAll('[data-admin-link]').forEach((n) => n.remove());
    if (!isAdmin) return;
    document.querySelectorAll('[onclick="authLogout()"]').forEach((btn) => {
      const a = btn.cloneNode(true);
      a.removeAttribute('id');
      a.setAttribute('data-admin-link', '');
      a.setAttribute('onclick', 'openAdminPanel()');
      // troca só o texto do rótulo, preservando ícone/estrutura do botão original
      const walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
      let n, done = false;
      while ((n = walker.nextNode())) {
        if (/\S/.test(n.nodeValue) && !done) { n.nodeValue = n.nodeValue.replace(/\S[\s\S]*\S|\S/, 'Painel administrativo'); done = true; }
        else if (/\S/.test(n.nodeValue)) n.nodeValue = 'Gerenciar o ENEM Master e o ENEM World';
      }
      btn.parentNode.insertBefore(a, btn);
    });
  }

  /* ───────── navegação: o app só abre com sessão ───────── */
  const originalEnterApp = window.enterApp;
  window.enterApp = function (id, ...rest) {
    if (id === 'login') { showLogin('home'); return; }
    if (id !== 'landing' && !session) { pendingView = id; saveNext(id); showLogin('home'); return; }
    return originalEnterApp.call(this, id, ...rest);
  };

  // botão "Jogar com ENEM World": entra no login primeiro; com sessão, vai direto para o jogo
  window.playGame = function () {
    if (session) { location.href = GAME_URL; return; }
    pendingView = 'game'; saveNext('game');
    showLogin(gameLoginScreen());
  };

  window.authLogout = async function () {
    try { if (sb) await sb.auth.signOut(); } catch (e) {}
    session = null; inRecovery = false; paintSupportBadge(0);
    enterApp('landing');
    if (typeof showToast === 'function') showToast('Você saiu da conta.', 'info');
  };

  /* ───────── tela: login ───────── */
  const acc = $('#lgFormAcc'), toggleBtn = $('#lgToggleForm');
  function setForm(open) {
    acc.classList.toggle('open', open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    if (open && !matchMedia('(pointer:coarse)').matches) setTimeout(() => $('#lgUser').focus(), 280);
  }
  toggleBtn.addEventListener('click', () => setForm(!acc.classList.contains('open')));

  $('#lgLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#lgMsgLogin'), btn = $('#lgLoginBtn');
    msg.className = 'lg-msg';
    const id = $('#lgUser').value.trim(), pw = $('#lgPass').value;
    if (!id || !pw) return showMsg(msg, 'Informe seu usuário e sua senha.');
    setRemember($('#lgRemember').checked);
    interactive = true;
    loading(btn, true);
    try {
      needSb();
      const user = id.replace(/^@/, '');
      if (!USER_RE.test(user)) throw new Error('Digite o seu username (3 a 20 caracteres: letras, números e _).');
      // 1) e-mail interno montado a partir do username (não depende de nada no banco)
      let r = await sb.auth.signInWithPassword({ email: fakeEmail(user), password: pw });
      // 2) contas antigas (e-mail real / Google): procura o e-mail do username no banco
      if (r.error && /invalid login credentials/i.test(r.error.message)) {
        let alt = null;
        try { alt = await resolveEmail(user); } catch (e) {}
        if (alt && alt.toLowerCase() !== fakeEmail(user)) r = await sb.auth.signInWithPassword({ email: alt, password: pw });
      }
      if (r.error) throw friendly(r.error);
      // sucesso → onAuthStateChange(SIGNED_IN) → onSignedIn() abre o app
    } catch (ex) { showMsg(msg, ex.message); } finally { loading(btn, false); }
  });

  $('#lgGoSignup').addEventListener('click', () => setScreen('signup'));
  $('#lgBackLanding').addEventListener('click', () => enterApp('landing'));
  $$('[data-back-home]').forEach((b) => b.addEventListener('click', () => setScreen('home')));

  $('#lgGoogle').addEventListener('click', async () => {
    const btn = $('#lgGoogle');
    setRemember(true);
    interactive = true;
    loading(btn, true);
    try {
      needSb();
      if (location.protocol === 'file:') throw new Error('O login com Google precisa que o site esteja em http(s) — use "node scripts/serve.mjs" ou publique o site.');
      // consulta pública: se o Google não estiver ativo no painel, o Supabase mostraria uma página de erro crua
      try {
        const r = await fetch(CFG.url + '/auth/v1/settings', { headers: { apikey: CFG.key } });
        const cfg = r.ok ? await r.json() : null;
        if (cfg && cfg.external && cfg.external.google === false) throw new Error('O login com Google ainda não está ativado no Supabase (Authentication → Sign In / Providers → Google).');
      } catch (ex) { if (/Google ainda/.test(ex.message)) throw ex; }
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (error) throw friendly(error);
    } catch (ex) { showMsg($('#lgMsgHome'), ex.message); loading(btn, false); }
  });

  /* ───────── tela: criar conta (uma etapa: nome, usuário e senha) ───────── */
  $('#lgSignupBack').addEventListener('click', () => setScreen('home'));

  // disponibilidade do usuário (enquanto digita)
  const nickHint = $('#lgNickHint');
  const NICK_DEFAULT = '3 a 20 caracteres: letras, números e _';
  let nickTimer = 0, nickState = null; // true livre | false em uso | null desconhecido
  $('#lgNick').addEventListener('input', () => {
    clearTimeout(nickTimer); nickState = null;
    const v = $('#lgNick').value.trim();
    nickHint.className = 'lg-hint';
    if (!v) { nickHint.textContent = NICK_DEFAULT; return; }
    if (!USER_RE.test(v)) { nickHint.textContent = NICK_DEFAULT + '.'; nickHint.classList.add('bad'); return; }
    nickHint.textContent = 'Verificando…';
    nickTimer = setTimeout(async () => {
      if (!sb) return;
      const free = await usernameFree(v);
      if ($('#lgNick').value.trim() !== v) return;
      nickState = free;
      if (free === true) { nickHint.textContent = '@' + v + ' está disponível ✓'; nickHint.className = 'lg-hint ok'; }
      else if (free === false) { nickHint.textContent = 'Esse usuário já está em uso.'; nickHint.className = 'lg-hint bad'; }
      else nickHint.textContent = NICK_DEFAULT;
    }, 450);
  });

  const fakeEmail = (u) => u.toLowerCase() + '@' + CFG.emailDomain;
  function signupValid() {
    return $('#lgName').value.trim().length >= 2 && USER_RE.test($('#lgNick').value.trim()) && $('#lgNewPass').value.length >= 6 && nickState !== false;
  }
  function syncFinish() { const b = $('#lgFinish'), ok = signupValid(); b.dataset.keepDisabled = ok ? '0' : '1'; b.disabled = !ok; }
  ['#lgName', '#lgNick', '#lgNewPass'].forEach((x) => $(x).addEventListener('input', syncFinish));
  $('#lgNick').addEventListener('input', () => setTimeout(syncFinish, 600)); // depois da checagem de disponibilidade

  $('#lgSignupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#lgMsgSignup'), btn = $('#lgFinish');
    const nome = $('#lgName').value.trim().replace(/\s+/g, ' '), username = $('#lgNick').value.trim(), pw = $('#lgNewPass').value;
    if (nome.length < 2) return showMsg(msg, 'Digite seu nome.');
    if (!USER_RE.test(username)) return showMsg(msg, 'O username deve ter de 3 a 20 caracteres: letras, números ou _.');
    if (pw.length < 6) return showMsg(msg, 'A senha precisa ter pelo menos 6 caracteres.');
    setRemember(true);
    interactive = true;
    loading(btn, true);
    try {
      needSb();
      const free = nickState !== null ? nickState : await usernameFree(username);
      if (free === false) throw new Error('Esse usuário já está em uso. Escolha outro.');
      const { data, error } = await sb.auth.signUp({ email: fakeEmail(username), password: pw, options: { data: { nome, username } } });
      if (error) throw friendly(error);
      if (data.session) return; // entrou: onAuthStateChange abre o app
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('Esse usuário já está em uso. Escolha outro.');
      // sem sessão = "Confirm email" ainda está ligado no Supabase
      throw new Error('Conta criada, mas o Supabase está exigindo confirmação por e-mail. Desative "Confirm email" em Authentication → Sign In / Providers → Email.');
    } catch (ex) { showMsg(msg, ex.message); } finally { loading(btn, false); btn.disabled = btn.dataset.keepDisabled === '1'; }
  });

  $('#lgRecoveryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#lgMsgRecovery'), btn = $('#lgRecBtn'), pw = $('#lgRecPass').value;
    if (pw.length < 6) return showMsg(msg, 'A senha precisa ter pelo menos 6 caracteres.');
    loading(btn, true);
    try {
      needSb();
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) throw friendly(error);
      inRecovery = false;
      const { data } = await sb.auth.getUser();
      if (data && data.user) await onSignedIn(data.user); // abre o app (a tela de login está ativa)
      if (typeof showToast === 'function') showToast('Senha atualizada!', 'success');
    } catch (ex) { showMsg(msg, ex.message); } finally { loading(btn, false); }
  });

  /* ───────── olho da senha, tema ───────── */
  $$('[data-eye]').forEach((b) => {
    b.innerHTML = EYE;
    b.addEventListener('click', () => {
      const input = b.parentElement.querySelector('input'), show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.innerHTML = show ? EYE_OFF : EYE;
      b.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
    });
  });

  const themeBtn = $('#lgTheme');
  const syncTheme = () => { themeBtn.textContent = document.documentElement.classList.contains('dark') ? '☀️' : '🌙'; };
  themeBtn.addEventListener('click', () => { if (typeof toggleTheme === 'function') toggleTheme(); });
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  syncTheme();

  // botão "Sair" também no menu do celular
  const mobileNav = document.getElementById('mobileNav');
  if (mobileNav) {
    const b = document.createElement('button');
    b.className = 'navlink text-left px-3 py-2.5 rounded-lg flex items-center gap-2 hover:bg-ink/5 dark:hover:bg-white/5';
    b.innerHTML = '<span>⎋</span><span>Sair da conta</span>';
    b.onclick = () => { window.authLogout(); document.getElementById('mobileNav').classList.add('hidden'); };
    mobileNav.appendChild(b);
  }

  boot();
})();
