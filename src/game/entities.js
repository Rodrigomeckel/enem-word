// Entidades do mundo. Todas compartilham o mesmo modelo (posição em px do "chão", direção,
// pose, avatar) — é o que permitirá espelhar jogadores remotos no futuro (multiplayer).
import { T } from './draw-utils.js';

export const dirFromVector = (dx, dy, fallback = 'down') => {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return fallback;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
};

export class Entity {
  constructor({ id, kind, name = '', avatar, tx = 0, ty = 0, dir = 'down' }) {
    this.id = id;
    this.kind = kind; // player | npc | student | remote
    this.name = name;
    this.avatar = avatar;
    this.x = tx * T + T / 2;
    this.y = ty * T + T / 2;
    this.dir = dir;
    this.moving = false;
    this.animT = Math.random() * 3;
    this.tempPose = null; // { pose, until }
    this.bubble = null; // { text, until }
  }

  get tx() { return Math.floor(this.x / T); }
  get ty() { return Math.floor(this.y / T); }
  /** y da base do sprite (para ordenar por profundidade). */
  get baseY() { return this.y + 8; }

  setPose(pose, seconds = 1) {
    this.tempPose = { pose, until: this.animT + seconds };
  }

  say(text, seconds = 3.2) {
    this.bubble = { text, until: performance.now() + seconds * 1000 };
  }

  get pose() {
    if (this.tempPose && this.animT < this.tempPose.until) return this.tempPose.pose;
    return this.moving ? 'walk' : 'idle';
  }

  get frame() {
    const p = this.pose;
    if (p === 'walk') return Math.floor(this.animT * 9) % 4;
    if (p === 'cheer' || p === 'interact') return Math.floor(this.animT * 6) % 2;
    if (p === 'study') return Math.floor(this.animT * 1.5) % 2;
    return Math.floor(this.animT / 0.7) % 2;
  }

  tickAnim(dt, reduced) {
    this.animT += dt;
    if (this.bubble && performance.now() > this.bubble.until) this.bubble = null;
    if (reduced && !this.moving && this.pose === 'idle') this.animT = 0; // sem "respiração"
  }
}

export class Player extends Entity {
  constructor(opts) {
    super({ kind: 'player', id: 'me', ...opts });
    this.speed = 112; // px/s
  }
}

/** NPC fixo: encara o jogador quando perto e solta falas ocasionais. */
export class Npc extends Entity {
  constructor(def, avatar, name) {
    super({ id: def.id, kind: 'npc', name, avatar, tx: def.x, ty: def.y, dir: def.dir || 'down' });
    this.def = def;
    this.npcKey = def.npc;
    this.nextChat = 6 + Math.random() * 8;
  }
}

/** Aluno ambiente: caminha de um lado a outro dentro de um raio. */
export class Student extends Entity {
  constructor(def, avatar) {
    super({ id: def.id, kind: 'student', name: '', avatar, tx: def.x, ty: def.y });
    this.def = def;
    this.home = { x: def.x, y: def.y };
    this.radius = def.radius || 3;
    this.path = [];
    this.wait = 1 + Math.random() * 3;
    this.speed = 48;
    this.nextChat = 8 + Math.random() * 10;
  }
}

/** Jogador remoto (preenchido por services/presence.js no futuro). Interpola até o alvo. */
export class RemotePlayer extends Entity {
  constructor({ id, name, avatar, x = 0, y = 0, dir = 'down' }) {
    super({ id, kind: 'remote', name, avatar, dir });
    this.x = x;
    this.y = y;
    this.target = { x, y };
    this.remotePose = 'idle';
  }

  get pose() { return this.moving ? 'walk' : this.remotePose; }

  applyState({ x, y, dir, pose }) {
    this.target = { x, y };
    if (dir) this.dir = dir;
    if (pose) this.remotePose = pose;
  }

  step(dt) {
    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const d = Math.hypot(dx, dy);
    this.moving = d > 1.5;
    if (!this.moving) return;
    const k = Math.min(1, dt * 10);
    this.x += dx * k;
    this.y += dy * k;
    this.dir = dirFromVector(dx, dy, this.dir);
  }
}
