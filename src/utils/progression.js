import { REWARDS } from '../config.js';
import { addDays } from './format.js';

/** XP/moedas de uma resposta (sem considerar a regra "uma vez por questão por dia"). */
export function rewardFor(correct) {
  const xp = REWARDS.answered.xp + (correct ? REWARDS.correctBonus.xp : 0);
  const coins = REWARDS.answered.coins + (correct ? REWARDS.correctBonus.coins : 0);
  return { xp, coins };
}

/** Sequência de estudos após estudar em `today`. */
export function nextStreak(lastStudy, today, streak = 0) {
  if (!lastStudy) return 1;
  if (lastStudy === today) return Math.max(streak, 1);
  if (lastStudy === addDays(today, -1)) return streak + 1;
  return 1;
}

/** Sequência "viva": se passou mais de um dia sem estudar, zera. */
export function effectiveStreak(streak, lastStudy, today) {
  if (!lastStudy) return 0;
  if (lastStudy === today || lastStudy === addDays(today, -1)) return streak;
  return 0;
}

/** Quantidade mínima de respostas inéditas (no dia) para o bônus de simulado. */
export const SIMULADO_MIN_FRESH = 5;
