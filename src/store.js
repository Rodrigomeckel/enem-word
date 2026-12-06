// Estado global mínimo, observável. Sem dependências.

export const DEFAULT_SETTINGS = {
  sound: true,
  music: false,
  reduceMotion: false, // só liga se o jogador escolher em Configurações (não herda mais do sistema)
};

const state = {
  ready: false,
  user: null, // { id, email }
  profile: null, // ver services/*-backend.js (_profile)
  settings: { ...DEFAULT_SETTINGS },
  backendKind: 'local',
  world: null, // mundo privado escolhido no lobby: { id, nome, owner, isOwner } (null = modo solo)
  backendIssueDetail: '',
  backendIssue: null, // 'schema' | 'load' quando o Supabase está configurado mas não pôde ser usado
};

const subs = new Set();

export const store = {
  get state() { return state; },
  set(patch) {
    Object.assign(state, patch);
    subs.forEach((fn) => fn(state, patch));
  },
  subscribe(fn) {
    subs.add(fn);
    return () => subs.delete(fn);
  },
};
