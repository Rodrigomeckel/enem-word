// Roteador por hash (#/rota?x=1). Simples, sem dependências, com guarda de autenticação.
import { store } from './store.js';
import { announce } from './components/dom.js';

const routes = new Map();
let current = null; // { cleanup }
let token = 0;

/** register('/world', { page: () => import('./pages/world.js'), auth: true, title: 'Mundo' }) */
export function register(path, def) {
  routes.set(path, def);
}

export function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(qs)) };
}

export function navigate(path, { replace = false } = {}) {
  const target = `#${path}`;
  if (location.hash === target) { render(); return; }
  if (replace) location.replace(target);
  else location.hash = target;
}

export const back = (fallback = '/') => (history.length > 1 ? history.back() : navigate(fallback));

async function render() {
  const my = ++token;
  const { path, query } = parseHash();
  const def = routes.get(path) || routes.get('/');
  const root = document.getElementById('app');

  // Com Supabase, o login é feito no site (index.html); o jogo só recebe a sessão.
  if (store.state.backendKind === 'supabase' && !store.state.user && (def.auth || (def.name === 'auth' && query.mode !== 'recovery'))) {
    location.replace('index.html?login=game&r=1');
    return;
  }
  if (def.auth && !store.state.user) {
    navigate(`/auth?next=${encodeURIComponent(location.hash.replace(/^#/, ''))}`, { replace: true });
    return;
  }

  // Primeira vez no jogo (conta criada no site, personagem ainda não): vai direto para a criação do personagem.
  if (def.auth && def.name !== 'create' && store.state.profile?.hasCharacter === false) {
    navigate(`/create?first=1&next=${encodeURIComponent(location.hash.replace(/^#/, '') || '/lobby')}`, { replace: true });
    return;
  }

  try { current?.cleanup?.(); } catch (err) { console.error(err); }
  current = null;
  root.replaceChildren();
  document.title = def.title ? `${def.title} — ENEM WORLD` : 'ENEM WORLD — Estude. Jogue. Evolua.';

  let mod;
  try { mod = await def.page(); } catch (err) { console.error(err); if (my === token) showError(root, 'Não consegui carregar esta tela. Confira a internet.'); return; }
  if (my !== token) return; // navegação mais nova venceu
  const main = document.createElement('main');
  main.id = 'main';
  main.className = `page page-${def.name || 'x'}`;
  main.tabIndex = -1;
  root.append(main);
  let cleanup;
  try {
    cleanup = await mod.mount(main, { query, path });
  } catch (err) {
    // antes: a tela ficava "meio montada" (HUD sem mundo = tela preta) sem nenhum aviso
    console.error(err);
    document.body.classList.remove('in-world');
    if (my === token) showError(root, 'Algo deu errado ao abrir esta tela.');
    return;
  }
  if (my !== token) { cleanup?.(); return; }
  current = { cleanup };
  if (def.announce !== false) announce(def.title || 'ENEM WORLD');
  if (!def.keepFocus) main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function showError(root, msg) {
  const box = document.createElement('div');
  box.className = 'panel';
  box.style.cssText = 'max-width:420px;margin:20vh auto 0;padding:24px;text-align:center;display:grid;gap:14px';
  const p = document.createElement('p'); p.textContent = msg;
  const again = document.createElement('button'); again.className = 'btn btn-yellow'; again.type = 'button'; again.textContent = '↻ Tentar de novo';
  again.onclick = () => render();
  const home = document.createElement('button'); home.className = 'btn btn-ghost'; home.type = 'button'; home.textContent = '🏠 Tela inicial';
  home.onclick = () => navigate('/');
  box.append(p, again, home);
  root.replaceChildren(box);
}

export function start() {
  window.addEventListener('hashchange', render);
  return render();
}
