// Entrada: teclado (WASD/setas, E, Esc) + eixo virtual (joystick de toque).

const MOVE_KEYS = {
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
};

const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export class Input {
  constructor({ onInteract, onMenu, onAnyKey } = {}) {
    this.down = new Set();
    this.virtual = { x: 0, y: 0 };
    this.onInteract = onInteract;
    this.onMenu = onMenu;
    this.onAnyKey = onAnyKey;
    this.enabled = true;
    this._kd = (e) => this.#keydown(e);
    this._ku = (e) => this.#keyup(e);
    this._blur = () => this.down.clear();
  }

  attach() {
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('blur', this._blur);
  }

  detach() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    window.removeEventListener('blur', this._blur);
    this.down.clear();
  }

  #keydown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    const dir = MOVE_KEYS[e.key];
    if (dir) {
      if (!this.enabled) return;
      this.down.add(dir);
      this.onAnyKey?.();
      e.preventDefault();
      return;
    }
    const onButton = e.target?.tagName === 'BUTTON' || e.target?.tagName === 'A';
    if ((e.key === 'e' || e.key === 'E') && this.enabled && !e.repeat) {
      this.onInteract?.();
      this.onAnyKey?.();
    } else if (e.key === ' ' && this.enabled && !e.repeat && !onButton && e.target === document.body) {
      this.onInteract?.();
      e.preventDefault();
    } else if (e.key === 'Escape') this.onMenu?.();
  }

  #keyup(e) {
    const dir = MOVE_KEYS[e.key];
    if (dir) this.down.delete(dir);
  }

  setVirtual(x, y) {
    this.virtual.x = x;
    this.virtual.y = y;
  }

  /** Vetor de movimento normalizado (módulo ≤ 1). */
  axis() {
    if (!this.enabled) return { x: 0, y: 0 };
    let x = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0);
    let y = (this.down.has('down') ? 1 : 0) - (this.down.has('up') ? 1 : 0);
    if (x === 0 && y === 0) {
      x = this.virtual.x;
      y = this.virtual.y;
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  get active() {
    const a = this.axis();
    return a.x !== 0 || a.y !== 0;
  }
}
