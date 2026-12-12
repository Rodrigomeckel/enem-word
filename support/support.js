/* Suporte — ENEM Master / ENEM World (o mesmo arquivo serve aos dois).
   Como funciona: o usuário NÃO digita nada. Ele escolhe uma mensagem pronta e envia; o administrador responde por escrito
   (painel → Suporte) e o usuário lê a resposta aqui. Depois disso só pode mandar outra mensagem pronta ("Ainda estou com o problema"...).
   Segurança: a página só chama funções support_* do banco (supabase/08-suporte.sql); quem manda é o servidor.

   Uso:  EnemSupport.open({ client: supabaseClient, app: 'master' | 'world', theme: 'dark' | 'light' | 'auto' })
         EnemSupport.unread(client) → Promise<number>   (respostas novas ainda não lidas — para o "pontinho" do botão) */
(function () {
  'use strict';
  if (window.EnemSupport) return;

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (v) => {
    const d = new Date(v); if (isNaN(d)) return '';
    const s = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
    if (s < 60) return 'agora';
    if (s < 3600) return 'há ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'há ' + Math.floor(s / 3600) + ' h';
    if (s < 86400 * 7) return 'há ' + Math.floor(s / 86400) + ' d';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };
  const full = (v) => { const d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
  const STATUS = { open: ['Aguardando resposta', 'wait'], answered: ['Respondido', 'ok'], closed: ['Encerrado', 'off'] };

  const CSS = `
:host{all:initial;position:fixed;inset:0;z-index:2147483000;display:block;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  --bg:#ffffff;--panel:#f3f5fb;--line:#dfe4f2;--ink:#0f1836;--muted:#66708f;--acc:#4a67f5;--acc-ink:#fff;--ok:#1f9d6b;--warn:#d98b00;--bad:#d6414f;--me:#e6ecff;color:var(--ink)}
:host(.dark){--bg:#15112f;--panel:#1d1845;--line:#33296b;--ink:#f1eeff;--muted:#a9a2d6;--me:#2a2468}
*{box-sizing:border-box}[hidden]{display:none!important}
.scrim{position:absolute;inset:0;background:rgba(5,8,22,.62);display:grid;place-items:center;padding:12px}
.sheet{width:min(520px,100%);max-height:min(720px,100%);height:100%;display:flex;flex-direction:column;background:var(--bg);border:1px solid var(--line);border-radius:18px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.4)}
@media (min-width:700px){.sheet{height:auto;min-height:480px}}
header{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line)}
header h2{margin:0;font-size:17px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib{width:38px;height:38px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font-size:18px;cursor:pointer;display:grid;place-items:center;padding:0}
.ib:hover{filter:brightness(.97)}
main{flex:1;overflow:auto;padding:14px;display:grid;gap:12px;align-content:start;overscroll-behavior:contain}
.note{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;color:var(--muted);font-size:13.5px}
.btn{border:0;border-radius:12px;padding:12px 16px;font:700 15px system-ui,sans-serif;background:var(--acc);color:var(--acc-ink);cursor:pointer;min-height:46px}
.btn:disabled{opacity:.55;cursor:default}
.btn.ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}
.btn.block{width:100%}
button:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
.tk{display:grid;gap:4px;text-align:left;width:100%;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:14px;padding:12px;cursor:pointer;font:inherit}
.tk:hover{background:var(--panel)}
.tk .r{display:flex;gap:8px;align-items:center;justify-content:space-between}
.tk b{font-size:15px}.tk small{color:var(--muted)}
.tk .pv{color:var(--muted);font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chip{display:inline-block;font:700 11.5px system-ui,sans-serif;padding:2px 9px;border-radius:99px;border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.chip.wait{color:var(--warn);border-color:var(--warn)}.chip.ok{background:var(--ok);color:#fff;border-color:transparent}.chip.off{opacity:.8}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--bad);margin-right:6px}
h3{margin:6px 0 0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.opt{display:block;width:100%;text-align:left;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:12px;padding:12px 14px;font:600 15px system-ui,sans-serif;cursor:pointer}
.opt:hover{border-color:var(--acc);background:var(--panel)}
.grp{display:grid;gap:8px}
.quote{background:var(--panel);border-left:4px solid var(--acc);border-radius:0 12px 12px 0;padding:12px 14px;font-size:16px;word-break:break-word}
.msgs{display:grid;gap:10px}
.m{max-width:86%;padding:10px 12px;border-radius:14px;word-break:break-word;white-space:pre-wrap}
.m small{display:block;margin-top:4px;font-size:11.5px;opacity:.7}
.m.user{justify-self:end;background:var(--me);border-bottom-right-radius:4px}
.m.admin{justify-self:start;background:var(--acc);color:var(--acc-ink);border-bottom-left-radius:4px}
.m.admin b{display:block;font-size:12px;opacity:.85;margin-bottom:2px}
footer{padding:12px 14px;border-top:1px solid var(--line);display:grid;gap:8px}
.empty{text-align:center;color:var(--muted);padding:26px 8px}
.err{padding:12px;border-radius:12px;border:1px solid var(--bad);color:var(--bad)}
.sp{width:26px;height:26px;border:3px solid var(--line);border-top-color:var(--acc);border-radius:50%;animation:sp .8s linear infinite;margin:30px auto}
@keyframes sp{to{transform:rotate(360deg)}}
.toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:12px;font-weight:600;max-width:calc(100% - 24px)}
@media (prefers-reduced-motion:reduce){.sp{animation:none}}
`;

  let HOST = null, SH = null, sb = null, opts = null, prevOverflow = '', poll = null, escKey = null, lastFocus = null;
  let view = { name: 'list' }, cacheNew = null, cacheFu = null, seq = 0;

  const $ = (s) => SH.querySelector(s);

  async function rpc(name, args) {
    const { data, error } = await sb.rpc(name, args || {});
    if (error) {
      const m = (error.message || '') + ' ' + (error.code || '');
      if (/does not exist|schema cache|PGRST202|42883/i.test(m)) throw new Error('O suporte ainda não foi instalado no banco (rode supabase/08-suporte.sql no SQL Editor).');
      if (/JWT|42501|Você precisa entrar/i.test(m) && !/Acesso restrito/.test(m)) throw new Error('Sua sessão expirou. Entre de novo para falar com o suporte.');
      throw new Error(error.message || 'Erro inesperado. Tente de novo.');
    }
    return data;
  }

  function toast(msg) {
    if (!SH) return;
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    SH.appendChild(t); setTimeout(() => t.remove(), 3500);
  }

  function shell(title, back) {
    SH.querySelector('.root').innerHTML = `<div class="scrim" data-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="stt">
      <header>${back ? '<button class="ib" data-back aria-label="Voltar">←</button>' : ''}<h2 id="stt">${esc(title)}</h2><button class="ib" data-close aria-label="Fechar">✕</button></header>
      <main id="body" tabindex="-1"><div class="sp" role="status" aria-label="Carregando"></div></main><footer id="foot" hidden></footer></div></div>`;
    $('[data-close]').onclick = close;
    $('[data-scrim]').addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) close(); });
    if (back) $('[data-back]').onclick = back;
    $('[data-close]').focus();
  }
  const body = (html) => { const b = $('#body'); if (b) b.innerHTML = html; return b; };
  const fail = (e) => body(`<div class="err" role="alert">${esc(e.message)}</div><button class="btn ghost block" data-retry>Tentar de novo</button>`) && ($('[data-retry]').onclick = () => go(view.name, view));
  const stopPoll = () => { clearInterval(poll); poll = null; };
  const startPoll = (ms, fn) => { stopPoll(); poll = setInterval(() => { if (!document.hidden) fn(); }, ms); };

  /* ───────── tela: meus chamados ───────── */
  async function vList() {
    const my = ++seq;
    shell('Suporte', null);
    const draw = async (first) => {
      let rows; try { rows = await rpc('support_my_tickets'); } catch (e) { if (first && my === seq) fail(e); return; }
      if (my !== seq || !SH) return;
      body(`<div class="note">Aqui você envia uma <b>mensagem pronta</b> e o suporte responde por escrito. Não é um chat aberto: ninguém além do suporte vê o seu chamado.</div>
        <button class="btn block" data-new>＋ Novo chamado</button>
        <h3>Meus chamados</h3>
        ${rows.length ? rows.map((t) => { const st = STATUS[t.status] || STATUS.open; return `<button class="tk" data-id="${t.id}">
            <div class="r"><b>${t.user_unread ? '<span class="dot" title="Resposta nova"></span>' : ''}${esc(t.subject)}</b><span class="chip ${st[1]}">${st[0]}</span></div>
            <div class="pv">${t.last_sender === 'admin' ? '<b>Suporte:</b> ' : 'Você: '}${esc(t.last_body)}</div><small>${t.user_unread ? 'Resposta nova · ' : ''}${when(t.updated_at)}</small></button>`; }).join('')
          : '<div class="empty">Você ainda não abriu nenhum chamado.</div>'}`);
      $('[data-new]').onclick = () => go('new');
      SH.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => go('thread', { id: +b.dataset.id }));
    };
    await draw(true);
    startPoll(20000, () => draw(false));
  }

  /* ───────── tela: escolher a mensagem pronta ───────── */
  async function vNew() {
    stopPoll(); const my = ++seq;
    shell('Novo chamado', () => go('list'));
    try { cacheNew = cacheNew || await rpc('support_templates_list', { p_kind: 'new' }); } catch (e) { if (my === seq) fail(e); return; }
    if (my !== seq || !SH) return;
    const groups = []; cacheNew.forEach((t) => { let g = groups.find((x) => x.c === t.category); if (!g) groups.push(g = { c: t.category, items: [] }); g.items.push(t); });
    body(`<div class="note">Escolha o assunto que mais combina com o seu caso. A mensagem é enviada pronta, e o suporte responde por aqui.</div>` +
      groups.map((g) => `<h3>${esc(g.c)}</h3><div class="grp">${g.items.map((t) => `<button class="opt" data-t="${esc(t.id)}">${esc(t.label)}</button>`).join('')}</div>`).join(''));
    SH.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => go('confirm', { t: cacheNew.find((x) => x.id === b.dataset.t) }));
  }

  /* ───────── tela: conferir e enviar ───────── */
  function vConfirm(v) {
    stopPoll(); ++seq;
    shell('Enviar ao suporte', () => go('new'));
    body(`<div class="note">Esta mensagem será enviada ao suporte:</div>
      <div class="quote"><b>${esc(v.t.label)}</b><br>${esc(v.t.body)}</div>
      <div class="note">Junto vão o seu usuário, o app (${opts.app === 'world' ? 'ENEM World' : 'ENEM Master'}) e o tipo de aparelho/navegador, para ajudar a achar o problema.</div>
      <button class="btn block" data-send>Enviar chamado</button><button class="btn ghost block" data-cancel>Escolher outra</button>`);
    $('[data-cancel]').onclick = () => go('new');
    const send = $('[data-send]');
    send.onclick = async () => {
      send.disabled = true; send.textContent = 'Enviando…';
      try {
        const r = await rpc('support_open', { p_template: v.t.id, p_app: opts.app, p_client: String(navigator.userAgent || '').slice(0, 200) });
        go('thread', { id: r.id, sent: true });
      } catch (e) { send.disabled = false; send.textContent = 'Enviar chamado'; toast(e.message); }
    };
  }

  /* ───────── tela: conversa de um chamado ───────── */
  async function vThread(v) {
    const my = ++seq;
    shell('Chamado', () => go('list'));
    try { cacheFu = cacheFu || await rpc('support_templates_list', { p_kind: 'followup' }); } catch (e) { cacheFu = []; }
    let last = '';
    const draw = async (first) => {
      let d; try { d = await rpc('support_thread', { p_ticket: v.id }); } catch (e) { if (first && my === seq) fail(e); return; }
      if (my !== seq || !SH) return;
      const sig = JSON.stringify([d.ticket.status, d.messages.length]); if (sig === last && !first) return; last = sig;
      const k = d.ticket, st = STATUS[k.status] || STATUS.open, lastMsg = d.messages[d.messages.length - 1];
      $('#stt').textContent = k.subject;
      const main = body(`<div><span class="chip ${st[1]}">${st[0]}</span> <small style="color:var(--muted)">aberto ${full(k.created_at)}</small></div>
        <div class="msgs">${d.messages.map((m) => `<div class="m ${m.sender}">${m.sender === 'admin' ? '<b>Suporte</b>' : ''}${esc(m.body)}<small>${full(m.created_at)}</small></div>`).join('')}</div>
        ${k.status !== 'closed' && lastMsg && lastMsg.sender === 'user' ? '<div class="note">Recebemos a sua mensagem. O suporte vai responder por aqui; volte mais tarde.</div>' : ''}
        ${v.sent && d.messages.length === 1 ? '<div class="note">✅ Chamado enviado! Você será avisado aqui quando o suporte responder.</div>' : ''}`);
      main.scrollTop = main.scrollHeight;
      const foot = $('#foot');
      if (k.status === 'closed') {
        foot.hidden = false; foot.innerHTML = '<div class="note">Este chamado foi encerrado.</div><button class="btn block" data-new2>Abrir novo chamado</button>';
        $('[data-new2]').onclick = () => go('new');
      } else {
        foot.hidden = !cacheFu.length;
        foot.innerHTML = cacheFu.length ? `<div class="note" style="padding:6px 10px">Responder com uma mensagem pronta:</div>${cacheFu.map((t) => `<button class="opt" data-f="${esc(t.id)}">${esc(t.label)}</button>`).join('')}` : '';
        foot.querySelectorAll('[data-f]').forEach((b) => b.onclick = async () => {
          foot.querySelectorAll('button').forEach((x) => x.disabled = true);
          try { await rpc('support_reply', { p_ticket: k.id, p_template: b.dataset.f }); last = ''; await draw(false); }
          catch (e) { toast(e.message); foot.querySelectorAll('button').forEach((x) => x.disabled = false); }
        });
      }
    };
    await draw(true);
    startPoll(15000, () => draw(false));
  }

  function go(name, extra) {
    view = Object.assign({ name }, extra || {});
    if (!SH) return;
    if (name === 'new') return vNew();
    if (name === 'confirm') return vConfirm(view);
    if (name === 'thread') return vThread(view);
    return vList();
  }

  function close() {
    stopPoll(); seq++;
    if (escKey) document.removeEventListener('keydown', escKey, true);
    if (HOST) HOST.remove();
    HOST = SH = null; escKey = null;
    document.body.style.overflow = prevOverflow;
    try { lastFocus && lastFocus.focus && lastFocus.focus(); } catch (e) { /* ignora */ }
    const cb = opts && opts.onClose; opts = null;
    if (cb) try { cb(); } catch (e) { /* ignora */ }
  }

  function open(o) {
    if (HOST) return;
    if (!o || !o.client) { console.error('EnemSupport.open precisa de { client }'); return; }
    sb = o.client; opts = { app: o.app === 'world' ? 'world' : 'master', onClose: o.onClose };
    cacheNew = cacheFu = null;
    lastFocus = document.activeElement;
    prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    HOST = document.createElement('div'); HOST.id = 'enemSupportHost';
    const dark = o.theme === 'dark' || (o.theme !== 'light' && (document.documentElement.classList.contains('dark') || (!document.documentElement.classList.contains('light') && matchMedia('(prefers-color-scheme: dark)').matches && o.theme === 'auto')));
    HOST.className = dark ? 'dark' : '';
    SH = HOST.attachShadow({ mode: 'open' });
    const acc = o.accent ? `:host{--acc:${o.accent};--acc-ink:${o.accentInk || '#fff'}}` : '';
    SH.innerHTML = `<style>${CSS}${acc}</style><div class="root"></div>`;
    document.body.appendChild(HOST);
    escKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', escKey, true);
    go('list');
  }

  async function unread(client) {
    try { const { data, error } = await client.rpc('support_unread'); return error ? 0 : Number(data) || 0; } catch (e) { return 0; }
  }

  window.EnemSupport = { open, close, unread };
})();
