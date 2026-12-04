// Chat do mundo: últimas mensagens no canto da tela + caixa de texto (Enter abre, Enter envia, Esc fecha).
// Texto de outros jogadores entra SEMPRE como nó de texto (h() não usa innerHTML) — sem risco de XSS.
import { h } from './dom.js';
import { ONLINE } from '../config.js';

export function createChatDock({ onSend, onOpenPlayer, onError, onClose }) {
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversa do mundo' });
  const input = h('input', {
    class: 'input chat-input', type: 'text', maxLength: ONLINE.chat.maxLen, autocomplete: 'off', enterKeyHint: 'send',
    placeholder: 'Diga algo ao mundo… (Enter envia · Esc fecha)', 'aria-label': 'Mensagem para o mundo',
  });
  const sendBtn = h('button', { class: 'btn btn-yellow btn-sm', type: 'button' }, 'Enviar');
  const bar = h('div', { class: 'chat-bar' }, input, sendBtn);
  const el = h('div', { class: 'chat-dock' }, log, bar);
  let busy = false;
  const timers = new Set();

  function open() {
    el.classList.add('typing');
    input.focus({ preventScroll: true });
  }
  function close() {
    el.classList.remove('typing');
    input.blur();
    onClose?.();
  }

  async function submit() {
    const text = input.value.trim();
    if (!text) { close(); return; }
    if (busy) return;
    busy = true; input.disabled = true; sendBtn.disabled = true;
    try {
      await onSend(text);
      input.value = '';
    } catch (err) {
      onError?.(err.message || 'Não foi possível enviar.');
    } finally {
      busy = false; input.disabled = false; sendBtn.disabled = false;
      input.focus({ preventScroll: true });
    }
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  sendBtn.addEventListener('click', submit);

  function push(msg) {
    const who = h('button', { class: 'chat-who', type: 'button', onclick: () => !msg.mine && onOpenPlayer?.(msg.username, msg.id) }, msg.mine ? 'Você' : msg.username);
    const row = h('div', { class: `chat-msg${msg.mine ? ' mine' : ''}` }, who, h('span', { class: 'chat-text' }, msg.body));
    log.append(row);
    while (log.children.length > ONLINE.chat.logSize) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    const t = setTimeout(() => { row.classList.add('old'); timers.delete(t); }, 14000);
    timers.add(t);
  }

  return {
    el, push, open, close,
    get isOpen() { return el.classList.contains('typing'); },
    destroy() { timers.forEach(clearTimeout); timers.clear(); el.remove(); },
  };
}
