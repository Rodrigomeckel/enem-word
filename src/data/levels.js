// Níveis de jogador. O XP é a única fonte de verdade; o nível é sempre derivado.

export const LEVELS = [
  { level: 1, title: 'Calouro', xp: 0 },
  { level: 2, title: 'Estudante', xp: 100 },
  { level: 3, title: 'Aprendiz', xp: 300 },
  { level: 4, title: 'Veterano', xp: 700 },
  { level: 5, title: 'Mestre', xp: 1500 },
  { level: 6, title: 'Doutor', xp: 3000 },
  { level: 7, title: 'Lenda', xp: 6000 },
  { level: 8, title: 'Mestre do ENEM', xp: 10000 },
];

export function levelInfo(xp = 0) {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i].xp) idx = i;
  const cur = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const span = next ? next.xp - cur.xp : 1;
  return {
    level: cur.level,
    title: cur.title,
    xp,
    levelStartXp: cur.xp,
    nextXp: next ? next.xp : null,
    nextTitle: next ? next.title : null,
    intoLevel: xp - cur.xp,
    span: next ? span : 0,
    progress: next ? Math.min(1, (xp - cur.xp) / span) : 1,
    max: !next,
  };
}
