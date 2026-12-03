// Diálogo de NPC em balão na parte de baixo da tela (efeito "máquina de escrever").
import { h } from './dom.js';
import { avatarView } from './avatar-view.js';
import { NPCS } from '../data/npcs.js';
import { store } from '../store.js';
import { sfx } from '../services/sfx.js';

/**
 * openDialog(host, npcKey, { onAction(action), onClose() }) → { close() }
 * `host` é o elemento (posição relativa à tela) onde o diálogo é inserido.
 */
export function openDialog(host, npcKey, { onAction, onClose }) {
  const npc = NPCS[npcKey];
  if (!npc) return { close() {} };
  const reduce = store.state.settings.reduceMotion;
  const view = avatarView(npc.avatar, { scale: 6, pose: 'idle', dir: 'down', label: npc.name });
  const textEl = h('p', { class: 'dialog-text', 'aria-live': 'polite' });
  const optsEl = h('div', { class: 'dialog-opts' });
  const box = h('div', { class: 'dialog panel', role: 'dialog', 'aria-label': `Conversa com ${npc.name}` },
    h('div', { class: 'dialog-who' }, view.el, h('div', { class: 'dialog-name' }, npc.name)),
    h('div', null, textEl, optsEl));
  host.append(box);

  let timer = null;
  let closed = false;
  const full = npc.lines.join(' ');

  const close = (cb) => {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    window.removeEventListener('keydown', onKey, true);
    box.remove();
    onClose?.();
    cb?.();
  };

  const showOptions = () => {
    optsEl.replaceChildren(...npc.options.map((o, i) => h('button', {
      class: `btn ${i === 0 ? 'btn-yellow' : 'btn-ghost'}`, type: 'button',
      onclick: () => close(() => o.action && onAction?.(o.action)),
    }, o.label, ' ', h('kbd', null, String(i + 1)))));
    optsEl.querySelector('button')?.focus();
  };

  // digitação
  let i = 0;
  if (reduce) { textEl.textContent = full; showOptions(); } else {
    timer = setInterval(() => {
      i += 1;
      textEl.textContent = full.slice(0, i);
      if (i % 3 === 0) sfx.hover();
      if (i >= full.length) { clearInterval(timer); showOptions(); }
    }, 24);
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    const n = Number(e.key);
    if (n >= 1 && n <= npc.options.length && optsEl.children.length) { e.preventDefault(); optsEl.children[n - 1].click(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !optsEl.children.length) {
      e.preventDefault();
      clearInterval(timer);
      textEl.textContent = full;
      showOptions();
    }
  }
  window.addEventListener('keydown', onKey, true);
  box.addEventListener('pointerdown', () => { if (!optsEl.children.length) { clearInterval(timer); textEl.textContent = full; showOptions(); } });
  return { close: () => close() };
}
