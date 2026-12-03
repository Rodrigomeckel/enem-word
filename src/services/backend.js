// Seleciona o backend em tempo de execução: Supabase (se configurado) ou local.
// O módulo do Supabase só é baixado quando necessário (lazy loading).
import { SUPABASE } from '../config.js';

let backend = null;

export async function initBackend() {
  if (SUPABASE.url && SUPABASE.anonKey) {
    try {
      const { SupabaseBackend } = await import('./supabase-backend.js');
      backend = await new SupabaseBackend(SUPABASE).init();
      return backend;
    } catch (err) {
      console.warn('[ENEM WORLD] Supabase indisponível, usando modo local.', err);
    }
  }
  const { LocalBackend } = await import('./local-backend.js');
  backend = await new LocalBackend().init();
  return backend;
}

export function getBackend() {
  if (!backend) throw new Error('Backend ainda não inicializado.');
  return backend;
}
