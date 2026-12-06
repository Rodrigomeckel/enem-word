// Cadastro, login, recuperação de senha e nova senha (retorno do e-mail de recuperação).
import { h } from '../components/dom.js';
import { createBackdrop } from '../components/backdrop.js';
import { navigate } from '../router.js';
import { store } from '../store.js';
import { register as signUp, login, refreshProfile } from '../services/session.js';
import { getBackend } from '../services/backend.js';
import { toast } from '../components/ui.js';

export function mount(root, { query }) {
  const backdrop = createBackdrop({ zoom: 2.5, dim: true });
  const local = store.state.backendKind === 'local';
  const next = query.next && query.next.startsWith('/') ? query.next : '/lobby';
  let mode = query.mode === 'recovery' ? 'recovery' : query.mode === 'register' ? 'register' : 'login';

  const card = h('div', { class: 'panel auth-card' });
  const wrap = h('div', { class: 'auth' }, backdrop.el, h('a', { class: 'btn btn-ghost btn-sm auth-back', href: '#/' }, '← Início'), card);
  root.append(wrap);

  function field(id, label, props) {
    return h('div', { class: 'field' }, h('label', { for: id }, label), h('input', { class: 'input', id, ...props }));
  }

  function render() {
    const err = h('div', { class: 'error-box', role: 'alert', hidden: true });
    const okBox = h('div', { class: 'ok-box', role: 'status', hidden: true });
    const showErr = (m) => { err.textContent = m; err.hidden = false; okBox.hidden = true; err.animate?.([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 200); };

    const titles = { login: 'Entrar', register: 'Criar conta', forgot: 'Recuperar senha', recovery: 'Nova senha' };
    const subs = {
      login: 'Bem-vindo de volta! Seu personagem está te esperando.',
      register: 'Crie sua conta e monte seu personagem.',
      forgot: local ? 'Modo local: defina uma nova senha para o e-mail cadastrado.' : 'Enviaremos um link para o seu e-mail.',
      recovery: 'Escolha uma nova senha para a sua conta.',
    };

    const f = {
      email: field('au-email', 'E-mail', { type: 'email', autocomplete: 'email', required: true, placeholder: 'voce@email.com' }),
      user: field('au-user', 'Apelido no jogo', { type: 'text', autocomplete: 'nickname', required: true, minLength: 3, maxLength: 20, pattern: '[A-Za-z0-9_]{3,20}', placeholder: 'ex.: Luna_42', title: '3 a 20 caracteres: letras, números e _' }),
      pass: field('au-pass', mode === 'forgot' || mode === 'recovery' ? 'Nova senha' : 'Senha', { type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true, minLength: 6, placeholder: 'mínimo 6 caracteres' }),
    };
    const fields = {
      login: [f.email, f.pass],
      register: [f.email, f.user, f.pass],
      forgot: local ? [f.email, f.pass] : [f.email],
      recovery: [f.pass],
    }[mode];

    const submit = h('button', { class: 'btn btn-yellow btn-lg btn-block', type: 'submit' }, mode === 'register' ? 'Criar conta' : mode === 'login' ? 'Entrar' : mode === 'forgot' ? (local ? 'Redefinir' : 'Enviar link') : 'Salvar senha');

    const form = h('form', {
      novalidate: false,
      onsubmit: async (e) => {
        e.preventDefault();
        err.hidden = true;
        submit.disabled = true;
        const v = (id) => form.querySelector(`#${id}`)?.value.trim() ?? '';
        try {
          const backend = getBackend();
          if (mode === 'login') {
            await login({ email: v('au-email'), password: form.querySelector('#au-pass').value });
            navigate(next, { replace: true });
          } else if (mode === 'register') {
            const res = await signUp({ email: v('au-email'), username: v('au-user'), password: form.querySelector('#au-pass').value });
            if (res.needsConfirmation) { okBox.textContent = '📬 Conta criada! Confirme seu e-mail para entrar.'; okBox.hidden = false; mode = 'login'; setTimeout(render, 2500); return; }
            toast('Conta criada! Agora monte seu personagem. 🎨', 4000, 'good');
            navigate(`/create?first=1&next=${encodeURIComponent(next)}`, { replace: true });
          } else if (mode === 'forgot') {
            await backend.resetPassword(v('au-email'), { newPassword: form.querySelector('#au-pass')?.value });
            if (local) { toast('Senha redefinida! Agora é só entrar. ✅', 4000, 'good'); mode = 'login'; render(); } else { okBox.textContent = '📬 Pronto! Se o e-mail existir, você receberá o link em instantes.'; okBox.hidden = false; }
          } else if (mode === 'recovery') {
            await backend.updatePassword(form.querySelector('#au-pass').value);
            await refreshProfile();
            toast('Senha atualizada! ✅', 4000, 'good');
            navigate('/lobby', { replace: true });
          }
        } catch (ex) { showErr(ex.message); } finally { submit.disabled = false; }
      },
    }, err, okBox, ...fields, submit);

    const tabs = (mode === 'login' || mode === 'register') && h('div', { class: 'tabs', role: 'tablist' },
      ['login', 'register'].map((m) => h('button', { type: 'button', role: 'tab', class: `tab${mode === m ? ' on' : ''}`, 'aria-selected': String(mode === m), onclick: () => { mode = m; render(); } }, m === 'login' ? 'Entrar' : 'Criar conta')));

    const links = h('div', { class: 'auth-links' },
      mode === 'login' && h('button', { class: 'link-btn', type: 'button', onclick: () => { mode = 'forgot'; render(); } }, 'Esqueci minha senha'),
      (mode === 'forgot') && h('button', { class: 'link-btn', type: 'button', onclick: () => { mode = 'login'; render(); } }, '← Voltar ao login'));

    card.replaceChildren(...[
      h('div', { class: 'auth-head' }, h('span', { class: 'auth-ico', 'aria-hidden': 'true' }, '🪪'), h('div', null, h('h1', { class: 'panel-title', style: { margin: 0 } }, titles[mode]), h('p', { class: 'hint' }, subs[mode]))),
      tabs, form, links,
      local && h('p', { class: 'hint local-note' }, {
        schema: '⚠️ O banco do jogo ainda não foi criado no Supabase, por isso esta tela de login local apareceu. No Supabase, abra o SQL Editor e rode supabase/schema.sql e depois supabase/seed.sql. Em seguida recarregue a página: o jogo passa a usar a conta do site.',
        load: '⚠️ Não foi possível carregar o Supabase (internet ou bloqueador de conteúdo). Recarregue a página; se continuar, desative o bloqueador para este site.',
      }[store.state.backendIssue] || '🧪 Modo local (demonstração): sua conta e seu progresso ficam salvos só neste navegador. Para salvar na nuvem, configure o Supabase (veja o README).'),
    ].filter(Boolean));
    requestAnimationFrame(() => form.querySelector('input')?.focus());
  }
  render();
  return () => backdrop.stop();
}
