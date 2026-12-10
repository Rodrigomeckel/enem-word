// Toasts e modais acessíveis (foco preso, Esc fecha, foco devolvido).
import { h, announce } from './dom.js';
import { sfx } from '../services/sfx.js';

export function toast(msg, ms = 3600, kind = '') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = h('div', { class: `toast ${kind}`, role: 'status' }, msg);
  host.append(el);
  announce(String(msg));
  while (host.children.length > 3) host.firstChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }, ms);
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * modal({ title, body (Node), actions: [{label, cls, onClick, close=true}], wide, onClose, dismissible })
 * → { close(), el }
 */
export function modal({ title, body, actions = [], wide = false, onClose, dismissible = true }) {
  const opener = document.activeElement;
  let closed = false;
  const titleId = `m-${Math.random().toString(36).slice(2, 7)}`;

  const close = (reason) => {
    if (closed) return;
    closed = true;
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    opener?.focus?.();
    onClose?.(reason);
  };

  const head = h('div', { class: 'modal-head' },
    h('h2', { id: titleId }, title),
    dismissible && h('button', { class: 'btn btn-ghost btn-sm btn-icon', 'aria-label': 'Fechar', onclick: () => close('x') }, '✕'));
  const foot = actions.length ? h('div', { class: 'modal-actions' },
    actions.map((a) => h('button', {
      class: `btn ${a.cls || 'btn-ghost'}`,
      type: 'button',
      onclick: async (e) => {
        if (a.onClick) await a.onClick(e, api);
        if (a.close !== false) close(a.label);
      },
    }, a.label))) : null; // (usar "&&" aqui devolvia 0 com a lista vazia, e o 0 aparecia escrito na tela)

  const box = h('div', { class: `modal panel${wide ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    head, h('div', { class: 'modal-body' }, body), foot);
  const overlay = h('div', { class: 'overlay', onmousedown: (e) => { if (e.target === overlay && dismissible) close('backdrop'); } }, box);

  function onKey(e) {
    if (e.key === 'Escape' && dismissible) { e.stopPropagation(); close('esc'); return; }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  document.addEventListener('keydown', onKey, true);
  document.body.append(overlay);
  sfx.open();
  requestAnimationFrame(() => (box.querySelector('[autofocus]') || box.querySelector(FOCUSABLE))?.focus());
  const api = { close, el: box };
  return api;
}

export function confirmDialog({ title, message, yes = 'Confirmar', no = 'Cancelar', danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    modal({
      title,
      body: h('p', null, message),
      actions: [
        { label: no, cls: 'btn-ghost', onClick: () => { answer = false; } },
        { label: yes, cls: danger ? 'btn-red' : 'btn-yellow', onClick: () => { answer = true; } },
      ],
      onClose: () => resolve(answer),
    });
  });
}

/** Botão com estado de carregamento: executa `fn` e evita cliques duplicados. */
export async function withBusy(btn, fn) {
  if (btn.disabled) return;
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = '…';
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = label; }
}
