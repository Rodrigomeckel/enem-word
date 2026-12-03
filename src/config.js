// Configuração central. Tudo que é "regra de negócio ajustável" mora aqui.

export const APP = {
  name: 'ENEM WORLD',
  tagline: 'Estude. Jogue. Evolua.',
  version: '0.1.0',
};

// Preencha para usar Supabase (Auth + Postgres). Vazio => modo local (localStorage).
// A anon key é pública por design; a segurança vem das políticas RLS (supabase/schema.sql).
export const SUPABASE = {
  url: '',
  anonKey: '',
  // ESM CDN usado só quando o Supabase está configurado (carregamento sob demanda).
  sdkUrl: 'https://esm.sh/@supabase/supabase-js@2',
};

// Recompensas. ATENÇÃO: mantenha em sincronia com as funções SQL (supabase/schema.sql),
// pois no modo Supabase quem calcula XP é o servidor.
export const REWARDS = {
  answered: { xp: 10, coins: 2 },
  correctBonus: { xp: 15, coins: 3 },
  simuladoDone: { xp: 50, coins: 25 },
};

export const STORAGE_KEYS = {
  db: 'enemworld:db:v1',
  settings: 'enemworld:settings:v1',
  official: 'enemworld:official:v1',
};

export const WORLD = { tile: 32 };

export const SIMULADO = {
  secondsPerQuestion: 180, // 3 min por questão (ENEM real: ~3,3 min)
  presets: [5, 10, 20, 45, 90],
};

export const TIMEZONE = 'America/Sao_Paulo';

// Questões oficiais do ENEM (API pública enem.dev). Se a API falhar, o jogo cai para as questões de treino.
export const ENEM_API = {
  enabled: true,
  baseUrl: 'https://api.enem.dev/v1',
  pageSize: 30,       // itens por requisição
  timeoutMs: 9000,
  cacheMax: 240,      // máximo de questões oficiais guardadas no navegador
};

// Redação: correção gramatical via LanguageTool (API pública, gratuita, ~20 req/min, 20 KB por pedido).
// Aponte `url` para uma instância própria se precisar de mais volume/privacidade.
export const GRAMMAR_API = {
  enabled: true,
  url: 'https://api.languagetool.org/v2/check',
  language: 'pt-BR',
  chunkChars: 9000,   // o texto é enviado em blocos (por parágrafo) abaixo do limite da API
  timeoutMs: 20000,
};

export const ESSAY = {
  minWords: 120,       // mínimo para contar como redação (XP)
  reward: { xp: 40, coins: 10 },
  maxChars: 20000,
  draftKey: 'enemworld:essay-draft:v1',
};
