// Canvas de avatar reutilizável (criação de personagem, HUD, ranking, perfil, quiz).
// Todos os avatares animados compartilham UM timer; canvases removidos do DOM saem sozinhos.
import { drawAvatarTo, drawPortraitTo } from '../game/avatar-renderer.js';
import { h } from './dom.js';
import { store } from '../store.js';

const views = new Set();
let timer = null;

function tick() {
  const reduced = store.state.settings.reduceMotion;
  for (const v of [...views]) {
    if (!v.el.isConnected) { views.delete(v); continue; }
    if (reduced && v.opts.pose !== 'static') { if (!v.drawn) v.render(0); continue; }
    v.render(v.frame++);
  }
  if (!views.size && timer) { clearInterval(timer); timer = null; }
}

function ensureTimer() {
  if (!timer) timer = setInterval(tick, 160);
}

/**
 * avatarView(avatar, { scale, pose, dir, animate })
 * → { el, set(avatar, opts) }
 */
export function avatarView(avatar, { scale = 6, pose = 'idle', dir = 'down', animate = true, label = 'Seu personagem' } = {}) {
  const el = h('canvas', { class: 'avatar-canvas', role: 'img', 'aria-label': label });
  const v = {
    el, frame: 0, drawn: false, avatar, opts: { scale, pose, dir },
    render(frame) {
      const f = v.opts.pose === 'walk' ? frame % 4 : frame % 2;
      drawAvatarTo(el, v.avatar, { dir: v.opts.dir, frame: f, pose: v.opts.pose }, v.opts.scale);
      v.drawn = true;
    },
    set(next, opts = {}) {
      if (next) v.avatar = next;
      Object.assign(v.opts, opts);
      v.render(v.frame);
    },
  };
  v.render(0);
  if (animate) { views.add(v); ensureTimer(); }
  return v;
}

/** Retrato estático (cabeça e ombros). */
export function portrait(avatar, scale = 4, cls = '') {
  const el = h('canvas', { class: `portrait ${cls}`, role: 'img', 'aria-hidden': 'true' });
  drawPortraitTo(el, avatar, scale);
  return el;
}
