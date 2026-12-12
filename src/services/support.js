// Suporte (ENEM World): abre a tela compartilhada support/support.js — mensagens prontas + resposta do administrador.
// Só existe online (Supabase); no modo local o botão nem aparece.
import { getBackend } from './backend.js';
import * as social from './social.js';
import { toast } from '../components/ui.js';

let loading = null;
function loadScript() {
  if (window.EnemSupport) return Promise.resolve();
  loading = loading || new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'support/support.js';
    sc.onload = res;
    sc.onerror = () => { loading = null; rej(new Error('suporte')); };
    document.head.appendChild(sc);
  });
  return loading;
}

export function supportAvailable() {
  try { return getBackend().kind === 'supabase'; } catch { return false; }
}

/** Respostas novas do suporte que o usuário ainda não leu (0 se algo falhar). */
export async function supportUnread() {
  const sb = social.supa();
  if (!sb) return 0;
  try { await loadScript(); return await window.EnemSupport.unread(sb); } catch { return 0; }
}

export async function openSupport({ onClose } = {}) {
  const sb = social.supa();
  if (!sb) { toast('O suporte só funciona com o jogo online.', 4200); return; }
  try { await loadScript(); } catch { toast('Não foi possível abrir o suporte agora.', 4200, 'bad'); return; }
  window.EnemSupport.open({ client: sb, app: 'world', theme: 'dark', accent: '#ffd23f', accentInk: '#1a1440', onClose });
}
