// Aviso "fulano convidou você para um mundo": aparece no topo de qualquer tela, com som e vibração leve.
import { h } from './dom.js';
import { sfx } from '../services/sfx.js';

let el = null;
let timer = null;

export function hideInviteBanner() {
  clearTimeout(timer);
  el?.remove();
  el = null;
}

/**
 * @param {{invites: {ownerUsername:string, worldNome:string}[], initial?: boolean, inWorld?: boolean, onView?: () => void}} o
 * inWorld: a pessoa está dentro de um mundo e precisa sair dele para aceitar → o aviso explica e o botão leva ao lobby.
 */
export function showInviteBanner({ invites, initial = false, inWorld = false, onView }) {
  if (!invites?.length) return;
  hideInviteBanner();
  const many = invites.length > 1;
  const first = invites[0];
  const title = many ? `Você tem ${invites.length} convites de mundo!` : `${first.ownerUsername} convidou você!`;
  const sub = many ? 'Toque para ver quem convidou.' : `para o mundo “${first.worldNome}”`;

  el = h('div', { class: 'inv-banner', role: 'alert' },
    h('div', { class: 'inv-env', 'aria-hidden': 'true' }, '✉️'),
    h('div', { class: 'inv-text' },
      h('b', null, title), h('span', null, sub),
      inWorld ? h('em', null, 'Você está em um mundo: saia dele para aceitar.') : null),
    h('div', { class: 'inv-actions' },
      h('button', { class: 'btn btn-mint btn-sm', type: 'button', onclick: () => { hideInviteBanner(); onView?.(); } }, inWorld ? 'Sair e ver convite' : 'Ver convite'),
      h('button', { class: 'btn btn-ghost btn-sm btn-icon', type: 'button', 'aria-label': 'Fechar aviso', onclick: hideInviteBanner }, '✕')));
  document.body.append(el);
  if (!initial) sfx.reward(); // ao abrir o jogo já com convites, aparece sem som
  try { navigator.vibrate?.([60, 40, 60]); } catch { /* sem vibração */ }
  timer = setTimeout(hideInviteBanner, 15000);
}
