// Pano de fundo "vitrine": o próprio mundo, com personagens passeando sozinhos.
import { h } from './dom.js';
import { GameEngine } from '../game/engine.js';
import { randomAvatar } from '../data/avatar-parts.js';
import { store } from '../store.js';

/** → { el, stop() }. O elemento deve ser inserido pela página (ocupa a tela toda). */
export function createBackdrop({ zoom = 2.5, dim = false } = {}) {
  const canvas = h('canvas', { class: 'backdrop-canvas', 'aria-hidden': 'true' });
  const wrap = h('div', { class: `backdrop${dim ? ' dim' : ''}` }, canvas, h('div', { class: 'backdrop-vignette' }));
  const engine = new GameEngine(canvas, {
    demo: true,
    zoom,
    avatar: store.state.profile?.avatar || randomAvatar(),
    name: '',
    reduceMotion: store.state.settings.reduceMotion,
  });
  // só inicia quando já estiver no DOM (precisa medir o canvas)
  requestAnimationFrame(() => { if (wrap.isConnected) engine.start(); });
  return { el: wrap, stop: () => engine.stop() };
}
