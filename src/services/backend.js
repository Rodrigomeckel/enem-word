// Seleciona o backend em tempo de execução: Supabase (se configurado) ou local.
// O módulo do Supabase só é baixado quando necessário (lazy loading).
import { SUPABASE } from '../config.js';

let backend = null;
let issue = null; // por que o Supabase não foi usado (null = tudo certo ou não configurado)
export const getBackendIssue = () => issue;
let issueDetail = '';
export const getBackendIssueDetail = () => issueDetail;

export async function initBackend() {
  if (SUPABASE.url && SUPABASE.anonKey) {
    try {
      const { SupabaseBackend } = await import('./supabase-backend.js');
      const sbBackend = await new SupabaseBackend(SUPABASE).init();
      // Se o banco do jogo (supabase/schema.sql) ainda não foi criado, cai para o modo local em vez de quebrar.
      const probe = await sbBackend.sb.from('user_stats').select('user_id').limit(1);
      if (probe.error && /42P01|PGRST205|does not exist|schema cache/i.test(`${probe.error.code} ${probe.error.message}`)) {
        issue = 'schema';
        throw new Error('banco do jogo ainda não criado (rode supabase/schema.sql)');
      }
      backend = sbBackend;
      return backend;
    } catch (err) {
      issue = issue || 'load';
      issueDetail = String(err?.message || err || '').slice(0, 200);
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
