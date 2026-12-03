// Joystick virtual (toque). Entrega um vetor normalizado ao motor; zona morta de 20%.
import { h } from './dom.js';

export function createJoystick(onVector) {
  const knob = h('i');
  const base = h('div', { class: 'joystick', 'aria-hidden': 'true' }, knob);
  let id = null;
  const R = 52;

  const move = (e) => {
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / R; const ny = dy / R;
    onVector(Math.hypot(nx, ny) < 0.2 ? 0 : nx, Math.hypot(nx, ny) < 0.2 ? 0 : ny);
  };
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    knob.style.transform = '';
    onVector(0, 0);
  };
  base.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId;
    base.setPointerCapture(id);
    move(e);
    e.preventDefault();
  });
  base.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
  return base;
}
