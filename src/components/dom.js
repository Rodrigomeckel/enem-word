// Helper mínimo de DOM. NUNCA usa innerHTML com texto de usuário (evita XSS):
// strings viram nós de texto.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'for') el.htmlFor = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k.startsWith('aria-') || k === 'role' || k === 'tabindex' || k.startsWith('data-')) el.setAttribute(k, v === true ? 'true' : v);
    else if (k in el) {
      try { el[k] = v; } catch { el.setAttribute(k, v); }
    } else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Troca o conteúdo de `el`. Ignora null/false (replaceChildren(null) escreveria o texto "null"). */
export const fill = (el, ...nodes) => {
  el.replaceChildren(...nodes.flat(Infinity).filter((n) => n != null && n !== false).map((n) => (n instanceof Node ? n : document.createTextNode(String(n)))));
  return el;
};

export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Anuncia texto para leitores de tela. */
export function announce(msg) {
  const live = document.getElementById('live');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => { live.textContent = msg; }, 30);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
