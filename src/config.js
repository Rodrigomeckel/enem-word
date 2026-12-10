// Configuração central. Tudo que é "regra de negócio ajustável" mora aqui.

export const APP = {
  name: 'ENEM WORLD',
  tagline: 'Estude. Jogue. Evolua.',
  version: '0.1.0',
};

// Preencha para usar Supabase (Auth + Postgres). Vazio => modo local (localStorage).
// A anon key é pública por design; a segurança vem das políticas RLS (supabase/schema.sql).
export const SUPABASE = {
  url: 'https://tklnuxmyirzsybladkoc.supabase.co',
  anonKey: 'sb_publishable_vma3Kmvvwf_7677ez_hPNA_fi9dAhNY',
  // ESM CDN usado só quando o Supabase está configurado (carregamento sob demanda).
  sdkUrl: 'https://esm.sh/@supabase/supabase-js@2.58.0',
};

// Recompensas. ATENÇÃO: mantenha em sincronia com as funções SQL (supabase/schema.sql),
// pois no modo Supabase quem calcula XP é o servidor.
// Recompensa por resposta (1ª vez no dia por questão). ERRAR dá pouco: 2 XP e 1 moeda; ACERTAR dá bem mais.
// Atenção: o servidor (supabase/schema.sql → _apply_answer) usa os mesmos números — mude os dois juntos.
export const REWARDS = {
  wrong: { xp: 2, coins: 1 },
  correct: { xp: 25, coins: 5 },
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

// Multiplayer online (Supabase Realtime + supabase/02-online.sql). Só funciona no modo Supabase; no modo local some da tela.
export const ONLINE = {
  enabled: true,
  syncMs: 3000,         // a cada quantos ms o jogo diz ao banco onde está e pergunta quem está no mundo (é isso que faz os jogadores aparecerem)
  heartbeatMs: 30000,   // só enquanto você faz prova/redação fora do mundo: mantém "online" na lista
  rtFreshMs: 1500,      // posição vinda do Realtime vale por este tempo; depois disso a do banco assume
  posMinMs: 200,        // intervalo mínimo entre envios de posição (≈5 por segundo, só enquanto se move)
  posCrowdedMs: 320,    // idem quando o mundo tem mais de `crowded` jogadores (economiza mensagens do Realtime)
  crowded: 15,
  posKeepaliveMs: 8000, // parado: reenvia a posição de tempos em tempos (quem acabou de entrar também te vê)
  maxRemotes: 30,       // máximo de jogadores desenhados (igual à capacidade de um mundo em supabase/02-online.sql)
  retryMaxMs: 30000,
  invitePollMs: 60000,  // plano B dos avisos de convite (o Realtime avisa na hora; isto só confere de vez em quando)
  // Se as políticas do canal privado (02-online.sql) não estiverem instaladas, usa um canal público para o mundo aparecer mesmo assim.
  // Mais seguro: coloque false depois de rodar o 02-online.sql com sucesso.
  allowPublicFallback: true,
  chat: { enabled: true, maxLen: 160, bubbleSeconds: 6, logSize: 40 },
};
