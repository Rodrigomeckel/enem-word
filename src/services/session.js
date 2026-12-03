// Ciclo de vida da sessão: inicialização, login/cadastro/logout e configurações do usuário.
import { initBackend, getBackend } from './backend.js';
import { store, DEFAULT_SETTINGS } from '../store.js';
import { STORAGE_KEYS } from '../config.js';

function readLocalSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || '{}');
  } catch {
    return {};
  }
}

export function applySettingsToDom(settings = store.state.settings) {
  document.documentElement.classList.toggle('reduce-motion', !!settings.reduceMotion);
}

export async function bootstrap() {
  const backend = await initBackend();
  store.set({ backendKind: backend.kind, settings: { ...DEFAULT_SETTINGS, ...readLocalSettings() } });
  applySettingsToDom();
  if (await backend.getUser()) await refreshProfile();
  store.set({ ready: true });
  return backend;
}

/** Recarrega o perfil do usuário logado (e suas configurações). */
export async function refreshProfile() {
  const backend = getBackend();
  const profile = await backend.loadProfile();
  const remote = (await backend.getSettings?.()) || {};
  const settings = { ...store.state.settings, ...remote };
  store.set({ profile, user: { id: profile.id, email: profile.email }, settings });
  applySettingsToDom(settings);
  return profile;
}

export async function register(form) {
  const res = await getBackend().signUp(form);
  if (res.needsConfirmation) return res;
  await refreshProfile();
  return res;
}

export async function login(form) {
  await getBackend().signIn(form);
  return refreshProfile();
}

export async function logout() {
  await getBackend().signOut();
  store.set({ user: null, profile: null });
}

export async function saveAvatar(avatar) {
  const profile = await getBackend().saveAvatar(avatar);
  store.set({ profile });
  return profile;
}

/** Atualiza configurações (persistência imediata local + best-effort no backend). */
export function updateSettings(patch) {
  const settings = { ...store.state.settings, ...patch };
  store.set({ settings });
  applySettingsToDom(settings);
  try { localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings)); } catch { /* ignora */ }
  if (store.state.user) getBackend().saveSettings?.(settings).catch(() => {});
}
