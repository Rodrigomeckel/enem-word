// Estado global mínimo, observável. Sem dependências.

const reduceMotionDefault =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DEFAULT_SETTINGS = {
  sound: true,
  music: false,
  reduceMotion: reduceMotionDefault,
};

const state = {
  ready: false,
  user: null, // { id, email }
  profile: null, // ver services/*-backend.js (_profile)
  settings: { ...DEFAULT_SETTINGS },
  backendKind: 'local',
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
