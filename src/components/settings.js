// Modal de configurações: som, música e redução de animações (acessibilidade).
import { h } from './dom.js';
import { modal } from './ui.js';
import { store } from '../store.js';
import { updateSettings } from '../services/session.js';
import { sfx } from '../services/sfx.js';

const ROWS = [
  ['sound', '🔊 Efeitos sonoros', 'Cliques, acertos, erros e recompensas.'],
  ['music', '🎵 Música ambiente', 'Melodia suave de fundo.'],
  ['reduceMotion', '🐢 Reduzir animações', 'Menos movimento: câmera fixa, sem partículas e sem NPCs andando.'],
];

export function openSettings() {
  const list = h('div');
  const draw = () => list.replaceChildren(...ROWS.map(([key, title, desc]) => {
    const on = !!store.state.settings[key];
    return h('div', { class: 'switch' },
      h('div', null, h('b', null, title), h('small', null, desc)),
      h('button', {
        type: 'button', class: 'toggle', role: 'switch', 'aria-checked': String(on), 'aria-label': title,
        onclick: () => { updateSettings({ [key]: !on }); if (key !== 'reduceMotion') sfx.click(); draw(); },
      }));
  }));
  draw();
  return modal({ title: 'Configurações', body: list, actions: [{ label: 'Pronto', cls: 'btn-yellow' }] });
}
