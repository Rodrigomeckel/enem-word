// Mundo privado em que o jogador está (escolhido no lobby). Fica na aba (sessionStorage): recarregar não faz perder.
import { store } from '../store.js';

const KEY = 'enemworld:world:v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clean = (w) => (w && typeof w.id === 'string' && UUID.test(w.id)
  ? { id: w.id, nome: String(w.nome || '').slice(0, 30), owner: String(w.owner || '').slice(0, 20), isOwner: !!w.isOwner }
  : null);

export function readStoredWorld() {
  try { return clean(JSON.parse(sessionStorage.getItem(KEY))); } catch { return null; }
}

export function selectWorld(w) {
  const c = clean(w);
  try { if (c) sessionStorage.setItem(KEY, JSON.stringify(c)); else sessionStorage.removeItem(KEY); } catch { /* sem sessionStorage */ }
  store.set({ world: c });
  return c;
}

export const clearWorld = () => selectWorld(null);
