// Ponto de entrada: inicializa sessão/backend, registra rotas e inicia o roteador.
import { bootstrap } from './services/session.js';
import { getBackend } from './services/backend.js';
import { register, start, navigate } from './router.js';
import { store } from './store.js';
import { sfx } from './services/sfx.js';
import { toast } from './components/ui.js';
import { initInviteNotifications } from './services/invites.js';

const lazy = (path) => () => import(path);

register('/', { name: 'home', title: 'Início', page: lazy('./pages/home.js'), announce: false });
register('/auth', { name: 'auth', title: 'Entrar', page: lazy('./pages/auth.js') });
register('/create', { name: 'create', title: 'Meu personagem', page: lazy('./pages/create.js'), auth: true });
register('/lobby', { name: 'lobby', title: 'Escolha seu mundo', page: lazy('./pages/lobby.js'), auth: true });
register('/world', { name: 'world', title: 'Mundo', page: lazy('./pages/world.js'), auth: true, keepFocus: true });
register('/quiz', { name: 'quiz', title: 'Prova', page: lazy('./pages/quiz.js'), auth: true, keepFocus: true });
register('/profile', { name: 'profile', title: 'Perfil', page: lazy('./pages/profile.js'), auth: true });
register('/ranking', { name: 'ranking', title: 'Ranking', page: lazy('./pages/ranking.js') });
register('/essay', { name: 'essay', title: 'Redação', page: lazy('./pages/essay.js'), auth: true });
register('/bank', { name: 'bank', title: 'Banco de questões', page: lazy('./pages/bank.js'), auth: true });

async function main() {
  try {
    await bootstrap();
  } catch (err) {
    console.error(err);
    toast('Falha ao iniciar. Recarregue a página.', 8000, 'bad');
  }

  // sons de interface em qualquer botão do jogo
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('.btn, .chip-btn, .mode-card, .opt, .tab')) sfx.click();
  }, true);

  // eventos de autenticação do Supabase (recuperação de senha, logout em outra aba)
  getBackend().onAuthChange?.((event) => {
    if (event === 'PASSWORD_RECOVERY') navigate('/auth?mode=recovery');
    if (event === 'SIGNED_OUT' && store.state.user) {
      store.set({ user: null, profile: null });
      if (store.state.backendKind === 'supabase') location.replace('index.html'); else navigate('/');
    }
  });

  initInviteNotifications({ navigate }); // avisa na hora quando alguém convida para um mundo
  await start();
  const boot = document.getElementById('boot');
  boot?.classList.add('done');
  setTimeout(() => boot?.remove(), 500);
}

main();
