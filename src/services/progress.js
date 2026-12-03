// Pós-processamento de progresso: nível e conquistas (comum aos dois backends).
import { store } from '../store.js';
import { getBackend } from './backend.js';
import { levelInfo } from '../data/levels.js';
import { evaluateAchievements, achievementById } from '../data/achievements.js';

/**
 * Atualiza o perfil global e devolve eventos para a UI (toasts/sons):
 *  { type: 'level', info } | { type: 'achievement', achievement }
 */
export async function applyProfileUpdate(newProfile) {
  const prev = store.state.profile;
  const events = [];
  const before = levelInfo(prev?.xp ?? 0);
  const after = levelInfo(newProfile.xp);
  if (after.level > before.level) events.push({ type: 'level', info: after });

  const have = new Set(newProfile.achievements || []);
  const fresh = evaluateAchievements(newProfile).filter((id) => !have.has(id));
  let profile = newProfile;
  if (fresh.length) {
    try {
      await getBackend().unlockAchievements(fresh);
      profile = { ...newProfile, achievements: [...have, ...fresh] };
      fresh.forEach((id) => events.push({ type: 'achievement', achievement: achievementById(id) }));
    } catch (err) {
      console.warn('Falha ao registrar conquistas', err);
    }
  }
  store.set({ profile });
  return events;
}
