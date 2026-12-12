// Motor do mundo virtual 2D (Canvas, sem dependências).
//
// Responsabilidades: loop, câmera, renderização com profundidade, movimentação com colisão,
// click-to-move (pathfinding), interação com objetos/NPCs e eventos para a UI.
//
// Eventos (engine.on): 'room' (sala|null) • 'prompt' (alvo|null, modo) • 'interact' (alvo)
//   'step' • 'toast' (msg) • 'state' (snapshot ~5 Hz, para presença multiplayer)

import { T, speechBubble, softShadow } from './draw-utils.js';
import { buildWorld, roomAt } from '../data/world-map.js';
import { buildBackground } from './tiles.js';
import { getObjectSprite, drawObjectLive, hasLive } from './objects.js';

// Telas que só "acordam" quando o jogador está perto (raio em px, ≈ 2,5 tiles).
const ONLY_NEAR = new Set(['computer']);
const NEAR_RADIUS = 80;
import { getAvatarSprite, SPRITE_W, SPRITE_H } from './avatar-renderer.js';
import { buildCollision } from './collision.js';
import { findPath, nearestFree } from './pathfinding.js';
import { Player, Npc, Student, RemotePlayer, dirFromVector } from './entities.js';
import { Input } from './input.js';
import { NPCS, STUDENT_CHATTER } from '../data/npcs.js';
import { randomAvatar } from '../data/avatar-parts.js';
import { mulberry32 } from '../utils/rng.js';

const HITBOX = { hw: 7, hh: 4 };
const RANGE_OBJECT = 30;
const RANGE_NPC = 46;
const CONFETTI = ['#ffd23f', '#ff7a45', '#4fe3a1', '#3fb6ff', '#d96bff', '#ff5d73'];

export class GameEngine {
  constructor(canvas, { avatar, name, reduceMotion = false, onInteract, onRemoteClick, demo = false, zoom = null } = {}) {
    this.canvas = canvas;
    this.demo = demo; // modo vitrine: o jogador passeia sozinho, sem HUD
    this.zoomOverride = zoom;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.onInteract = onInteract;
    this.onRemoteClick = onRemoteClick; // clique/toque em outro jogador (multiplayer)
    this.hoverRemote = null;
    this.reduceMotion = reduceMotion;

    this.world = buildWorld();
    this.col = buildCollision(this.world);
    this.bg = buildBackground(this.world);
    this.worldW = this.world.w * T;
    this.worldH = this.world.h * T;

    this.player = new Player({ name, avatar, tx: this.world.spawn.x, ty: this.world.spawn.y });
    this.npcs = this.world.npcs.map((def) => {
      if (def.kind === 'npc') {
        const data = NPCS[def.npc];
        return new Npc(def, data.avatar, data.name);
      }
      return new Student(def, randomAvatar(mulberry32(def.seed)));
    });
    this.remotes = new Map();

    // NPCs fixos ocupam seu tile: o caminho do jogador desvia deles.
    this._npcTiles = new Set(this.npcs.filter((n) => n.kind === 'npc').map((n) => n.ty * this.col.w + n.tx));
    this.pathBlocked = (x, y) => this.col.isBlocked(x, y) || this._npcTiles.has(y * this.col.w + x);

    this.targets = this._buildTargets();
    this.drawables = this.world.objects.filter((o) => o.layer !== 'floor' && o.type !== 'rug');
    this.motes = [];
    this.parts = [];

    this.input = new Input({
      onInteract: () => this.interact(),
      onMenu: () => this.emit('menu'),
      onAnyKey: () => this._setMode('keyboard'),
    });

    this.listeners = new Map();
    this.cam = { x: 0, y: 0 };
    this.zoom = 2;
    this.dpr = 1;
    this.cssW = 0;
    this.cssH = 0;
    this.t = 0;
    this.paused = false;
    this.running = false;
    this.mode = 'mouse'; // keyboard | mouse | touch
    this.path = [];
    this.pending = null;
    this.hover = null;
    this.nearest = null;
    this.room = null;
    this.clickMarker = null;
    this.stepClock = 0;
    this.stuck = 0;
    this.stateClock = 0;
    this.lastState = '';
    this._ptr = null;
    this._raf = 0;
    this.frames = 0; // quadros desenhados com sucesso (usado pelo vigia da página do mundo)
    this._bad = 0;
  }

  // ───────────────────────── eventos ─────────────────────────
  on(evt, fn) {
    if (!this.listeners.has(evt)) this.listeners.set(evt, new Set());
    this.listeners.get(evt).add(fn);
    return () => this.listeners.get(evt)?.delete(fn);
  }

  emit(evt, ...args) {
    this.listeners.get(evt)?.forEach((fn) => fn(...args));
  }

  _setMode(m) {
    if (this.mode !== m) {
      this.mode = m;
      this.emit('mode', m);
    }
  }

  // ───────────────────────── ciclo de vida ─────────────────────────
  start() {
    if (this.running) return;
    this.running = true;
    this.input.attach();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.canvas);
    this._onMove = (e) => this._pointerMove(e);
    this._onDown = (e) => this._pointerDown(e);
    this._onUp = (e) => this._pointerUp(e);
    this._onLeave = () => { this.hover = null; this.hoverRemote = null; this.canvas.style.cursor = 'default'; };
    this.canvas.addEventListener('pointermove', this._onMove);
    this.canvas.addEventListener('pointerdown', this._onDown);
    this.canvas.addEventListener('pointerup', this._onUp);
    this.canvas.addEventListener('pointerleave', this._onLeave);
    this.resize();
    this._snapCamera();
    this._last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this._last) / 1000);
      this._last = now;
      // Um erro em UM quadro não pode matar o mundo: antes, qualquer exceção aqui parava o loop para sempre
      // (tela preta com o HUD ainda visível). Agora o quadro é pulado e o loop continua.
      try {
        this.update(dt);
        this.render();
        this.frames++;
        this._bad = 0;
      } catch (err) {
        this._bad++;
        if (this._bad <= 3) console.error('[ENEM WORLD] erro no loop do mundo', err);
        if (this._bad >= 90) { // ~1,5 s seguidos falhando: não adianta insistir; a página decide como se recuperar
          this.running = false;
          this.emit('crash', err);
          return;
        }
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
    this.input.detach();
    this._ro?.disconnect();
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerdown', this._onDown);
    this.canvas.removeEventListener('pointerup', this._onUp);
    this.canvas.removeEventListener('pointerleave', this._onLeave);
    // libera já a memória do quadro (no celular, telas de mundo empilhadas pesam: vitrine da tela inicial + mundo)
    try { this.canvas.width = 0; this.canvas.height = 0; } catch { /* ignora */ }
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, Math.round(r.width));
    this.cssH = Math.max(1, Math.round(r.height));
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    const target = this.cssW < 700 ? 12 : 22;
    this.zoom = Math.max(1, Math.min(4, Math.round((this.cssW / (T * target)) * 4) / 4));
    if (this.zoomOverride) this.zoom = this.zoomOverride * (this.cssW < 700 ? 0.7 : 1);
    if (this.cssH / this.zoom > this.worldH) this.zoom = this.cssH / this.worldH;
  }

  // ───────────────────────── API pública ─────────────────────────
  setPaused(p) {
    this.paused = p;
    this.input.enabled = !p;
    if (p) { this.input.setVirtual(0, 0); this.path = []; this.pending = null; }
  }

  setAxis(x, y) {
    this.input.setVirtual(x, y);
    if (x || y) this._setMode('touch');
  }

  setAvatar(a) { this.player.avatar = a; }
  setReduceMotion(v) { this.reduceMotion = v; }
  interact() { if (!this.paused && this.nearest) this._activate(this.nearest); }
  playPose(pose, seconds = 1.2) { this.player.setPose(pose, seconds); }

  /** Reposiciona o jogador (px do mundo) — usado ao voltar de uma prova. */
  setPlayerPos(x, y, dir) {
    const p = this.player;
    p.x = x; p.y = y;
    if (dir) p.dir = dir;
    this._snapCam = true; // câmera já nasce centrada, sem "voar" da origem
  }

  celebrate() {
    this.player.setPose('cheer', 1.8);
    this.burst(this.player.x, this.player.y - 22, 'confetti', 34);
  }

  sadFace() { this.player.setPose('sad', 1.8); }

  burst(x, y, kind = 'confetti', n = 24) {
    if (this.reduceMotion) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 30 + Math.random() * 70;
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0, max: 0.9 + Math.random() * 0.6,
        col: CONFETTI[i % CONFETTI.length], size: 2 + Math.random() * 2, kind,
      });
    }
  }

  /** Atividades acessíveis por lista (alternativa ao mouse/teclado dentro do canvas). */
  getInteractables() {
    return this.targets.map((t) => ({
      id: t.id, label: t.label, icon: t.icon, prompt: t.prompt, kind: t.kind,
      room: t.roomId, roomName: t.roomName,
    }));
  }

  /** Vai até o alvo e interage ao chegar. */
  goTo(targetId) {
    const t = this.targets.find((x) => x.id === targetId);
    if (t) this._approach(t);
    return !!t;
  }

  /** Caminha até um tile (usado pelo minimapa). */
  walkToTile(tx, ty) { return this._walkTo(tx, ty); }

  travelTo(roomId) {
    const r = this.world.rooms.find((x) => x.id === roomId);
    if (!r) return false;
    const goal = nearestFree(this.pathBlocked, this.col.w, this.col.h, Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2 + 1));
    return goal ? this._walkTo(goal.x, goal.y) : false;
  }

  upsertRemote(info) {
    let r = this.remotes.get(info.id);
    if (!r) { r = new RemotePlayer(info); this.remotes.set(info.id, r); }
    r.name = info.name ?? r.name;
    if (info.avatar) r.avatar = info.avatar;
    r.applyState(info);
  }

  removeRemote(id) { this.remotes.delete(id); }

  snapshot() {
    const p = this.player;
    return { x: Math.round(p.x), y: Math.round(p.y), dir: p.dir, pose: p.pose, room: this.room?.id ?? null };
  }

  // ───────────────────────── alvos ─────────────────────────
  _buildTargets() {
    const list = [];
    for (const o of this.world.objects) {
      if (!o.action) continue;
      const room = roomAt(this.world, o.x, o.y) || roomAt(this.world, o.x, o.y + 1);
      list.push({
        kind: 'object', id: o.id, obj: o, label: o.label, icon: o.icon, prompt: o.prompt, action: o.action,
        roomId: room?.id ?? null, roomName: room?.name ?? '',
        rect: { x: o.x * T, y: o.y * T, w: o.w * T, h: o.h * T },
      });
    }
    for (const n of this.npcs) {
      if (n.kind !== 'npc') continue;
      const data = NPCS[n.npcKey];
      const room = roomAt(this.world, n.tx, n.ty);
      list.push({
        kind: 'npc', id: n.id, ent: n, label: data.name, icon: '💬', prompt: 'Conversar', npc: n.npcKey,
        roomId: room?.id ?? null, roomName: room?.name ?? '',
      });
    }
    return list;
  }

  _distanceTo(t) {
    const p = this.player;
    if (t.kind === 'npc') return Math.hypot(t.ent.x - p.x, t.ent.y - p.y);
    const r = t.rect;
    const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
    const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
    return Math.hypot(dx, dy);
  }

  _inRange(t) { return this._distanceTo(t) <= (t.kind === 'npc' ? RANGE_NPC : RANGE_OBJECT); }

  _center(t) { return t.kind === 'npc' ? { x: t.ent.x, y: t.ent.y } : { x: t.rect.x + t.rect.w / 2, y: t.rect.y + t.rect.h / 2 }; }

  _anchor(t) {
    if (t.kind === 'npc') return { x: t.ent.x, y: t.ent.y + 8 - SPRITE_H * 2 - 4 };
    const s = getObjectSprite(t.obj);
    return { x: s.ox + s.w / 2, y: s.oy };
  }

  _findNearest() {
    const p = this.player;
    let best = null;
    let bestD = Infinity;
    for (const t of this.targets) {
      let d = this._distanceTo(t);
      if (d > (t.kind === 'npc' ? RANGE_NPC : RANGE_OBJECT)) continue;
      const c = this._center(t);
      const vx = c.x - p.x; const vy = c.y - p.y;
      const len = Math.hypot(vx, vy) || 1;
      const f = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[p.dir];
      if ((vx / len) * f[0] + (vy / len) * f[1] > 0.3) d -= 8; // prefere o que está à frente
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  _goalTiles(t) {
    const { w } = this.col;
    const goals = new Set();
    const add = (x, y) => { if (!this.pathBlocked(x, y)) goals.add(y * w + x); };
    if (t.kind === 'npc') {
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => add(t.ent.tx + dx, t.ent.ty + dy));
    } else {
      const o = t.obj;
      for (let x = o.x - 1; x <= o.x + o.w; x++) { add(x, o.y - 1); add(x, o.y + o.h); }
      for (let y = o.y; y < o.y + o.h; y++) { add(o.x - 1, y); add(o.x + o.w, y); }
    }
    return goals;
  }

  _approach(t) {
    if (this._inRange(t)) { this.path = []; this._activate(t); return true; }
    const goals = this._goalTiles(t);
    const p = this.player;
    const path = findPath(this.pathBlocked, this.col.w, this.col.h, { x: p.tx, y: p.ty }, (x, y) => goals.has(y * this.col.w + x));
    if (!path) { this.emit('toast', 'Não consegui chegar lá. 🚧'); return false; }
    this.path = path;
    this.pending = t;
    return true;
  }

  /** Modo vitrine: escolhe um ponto aleatório do pátio e caminha até ele. */
  _demoWander() {
    for (let i = 0; i < 8; i++) {
      const tx = 4 + Math.floor(Math.random() * 34);
      const ty = 11 + Math.floor(Math.random() * 5);
      if (!this.pathBlocked(tx, ty) && this._walkTo(tx, ty)) { this.clickMarker = null; return; }
    }
  }

  _walkTo(tx, ty) {
    const p = this.player;
    if (this.pathBlocked(tx, ty)) {
      const g = nearestFree(this.pathBlocked, this.col.w, this.col.h, tx, ty);
      if (!g) return false;
      tx = g.x; ty = g.y;
    }
    const path = findPath(this.pathBlocked, this.col.w, this.col.h, { x: p.tx, y: p.ty }, (x, y) => x === tx && y === ty);
    if (!path) return false;
    this.path = path;
    this.pending = null;
    this.clickMarker = { x: tx * T + T / 2, y: ty * T + T / 2, t: 0 };
    return true;
  }

  _activate(t) {
    const c = this._center(t);
    const p = this.player;
    p.dir = dirFromVector(c.x - p.x, c.y - p.y, p.dir);
    p.setPose('interact', 0.55);
    if (t.kind === 'npc') t.ent.dir = dirFromVector(p.x - t.ent.x, p.y - t.ent.y, t.ent.dir);
    this.emit('interact', t);
    this.onInteract?.(t);
  }

  // ───────────────────────── ponteiro ─────────────────────────
  _toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: this.cam.x + (e.clientX - r.left) / this.zoom, y: this.cam.y + (e.clientY - r.top) / this.zoom };
  }

  _hit(wx, wy) {
    let best = null;
    let bestY = -Infinity;
    for (const t of this.targets) {
      let hit = false;
      let base = 0;
      if (t.kind === 'npc') {
        const e = t.ent;
        hit = Math.abs(wx - e.x) <= 18 && wy >= e.y + 8 - SPRITE_H * 2 && wy <= e.y + 10;
        base = e.y + 1000; // NPC tem prioridade
      } else {
        const s = getObjectSprite(t.obj);
        hit = wx >= s.ox && wx <= s.ox + s.w && wy >= s.oy && wy <= s.oy + s.h;
        base = (t.obj.y + t.obj.h) * T;
      }
      if (hit && base > bestY) { best = t; bestY = base; }
    }
    return best;
  }

  /** Jogador remoto sob o ponto (mesma caixa de clique dos NPCs). O mais "à frente" vence. */
  _hitRemote(wx, wy) {
    let best = null;
    for (const r of this.remotes.values()) {
      if (Math.abs(wx - r.x) <= 18 && wy >= r.y + 8 - SPRITE_H * 2 && wy <= r.y + 10 && (!best || r.y > best.y)) best = r;
    }
    return best;
  }

  _pointerMove(e) {
    if (e.pointerType === 'touch') return;
    this._setMode('mouse');
    const w = this._toWorld(e);
    this.hover = this._hit(w.x, w.y);
    this.hoverRemote = this.onRemoteClick && !this.paused ? this._hitRemote(w.x, w.y) : null;
    this.canvas.style.cursor = this.hover || this.hoverRemote ? 'pointer' : 'default';
  }

  _pointerDown(e) {
    this._ptr = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch') this._setMode('touch');
  }

  _pointerUp(e) {
    if (!this._ptr || this.paused) return;
    const moved = Math.hypot(e.clientX - this._ptr.x, e.clientY - this._ptr.y);
    this._ptr = null;
    if (moved > 12) return;
    const w = this._toWorld(e);
    const other = this.onRemoteClick ? this._hitRemote(w.x, w.y) : null;
    if (other) { this.onRemoteClick(other.id); return; }
    const t = this._hit(w.x, w.y);
    if (t) { this._approach(t); return; }
    const tx = Math.floor(w.x / T);
    const ty = Math.floor(w.y / T);
    if (tx >= 0 && ty >= 0 && tx < this.col.w && ty < this.col.h) this._walkTo(tx, ty);
  }

  // ───────────────────────── atualização ─────────────────────────
  _move(e, dx, dy, solidNpcs = false) {
    const nx = e.x + dx;
    if (!this.col.boxBlocked(nx, e.y, HITBOX.hw, HITBOX.hh) && !(solidNpcs && this._hitsNpc(nx, e.y))) e.x = nx;
    const ny = e.y + dy;
    if (!this.col.boxBlocked(e.x, ny, HITBOX.hw, HITBOX.hh) && !(solidNpcs && this._hitsNpc(e.x, ny))) e.y = ny;
  }

  _hitsNpc(x, y) {
    for (const n of this.npcs) {
      if (n.kind !== 'npc') continue; // alunos ambiente não bloqueiam o jogador
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < 14 && d < Math.hypot(n.x - this.player.x, n.y - this.player.y) + 0.01) return true;
    }
    return false;
  }

  update(dt) {
    this.t += dt;
    const p = this.player;
    const reduced = this.reduceMotion;

    // — jogador —
    const a = this.input.axis();
    let vx = 0; let vy = 0;
    if ((a.x || a.y) && !this.paused) {
      this.path = []; this.pending = null;
      vx = a.x; vy = a.y;
    } else if (this.demo && !this.path.length) {
      this._demoWander();
    } else if (this.path.length) {
      const wp = this.path[0];
      const gx = wp.x * T + T / 2; const gy = wp.y * T + T / 2;
      const dx = gx - p.x; const dy = gy - p.y;
      const d = Math.hypot(dx, dy);
      if (d <= p.speed * dt + 0.5) {
        p.x = gx; p.y = gy;
        this.path.shift();
        if (!this.path.length && this.pending) {
          const t = this.pending; this.pending = null;
          if (this._inRange(t)) this._activate(t);
        }
      } else { vx = dx / d; vy = dy / d; }
    }
    const before = { x: p.x, y: p.y };
    p.moving = vx !== 0 || vy !== 0;
    if (p.moving) {
      this._move(p, vx * p.speed * dt, vy * p.speed * dt, true);
      p.dir = dirFromVector(vx, vy, p.dir);
      const moved = Math.hypot(p.x - before.x, p.y - before.y);
      this.stuck = moved < 0.01 && this.path.length ? this.stuck + dt : 0;
      if (this.stuck > 0.4) { this.path = []; this.pending = null; this.stuck = 0; }
      this.stepClock += dt;
      if (this.stepClock > 0.3) { this.stepClock = 0; this.emit('step'); if (!reduced) this._puff(p.x, p.y + 8); }
    } else this.stepClock = 0.2;
    p.tickAnim(dt, reduced);

    // — NPCs —
    for (const n of this.npcs) this._updateNpc(n, dt);
    this.remotes.forEach((r) => { r.step(dt); r.tickAnim(dt, reduced); });

    // — alvo mais próximo / sala —
    const near = this.paused || this.demo ? null : this._findNearest();
    if (near !== this.nearest) { this.nearest = near; this.emit('prompt', near, this.mode); }
    const room = roomAt(this.world, p.tx, p.ty);
    if ((room?.id ?? null) !== (this.room?.id ?? null)) { this.room = room; this.emit('room', room); }

    // — câmera —
    this._updateCamera(dt);

    // — partículas —
    this._updateParticles(dt);

    // — estado para presença —
    this.stateClock += dt;
    if (this.stateClock > 0.2) {
      this.stateClock = 0;
      const s = this.snapshot();
      const key = `${s.x},${s.y},${s.dir},${s.pose},${s.room}`;
      if (key !== this.lastState) { this.lastState = key; this.emit('state', s); }
    }
    if (this.clickMarker) { this.clickMarker.t += dt; if (this.clickMarker.t > 0.8) this.clickMarker = null; }
  }

  _updateNpc(n, dt) {
    const reduced = this.reduceMotion;
    const p = this.player;
    n.moving = false;
    const dist = Math.hypot(p.x - n.x, p.y - n.y);

    if (n.kind === 'npc') {
      if (dist < 110) n.dir = dirFromVector(p.x - n.x, p.y - n.y, n.dir);
      n.nextChat -= dt;
      if (n.nextChat <= 0) {
        n.nextChat = 10 + Math.random() * 10;
        if (dist < 220 && !n.bubble && !this.paused) {
          const lines = NPCS[n.npcKey].chatter;
          n.say(lines[Math.floor(Math.random() * lines.length)]);
        }
      }
    } else {
      if (!reduced && n.path.length) {
        const wp = n.path[0];
        const gx = wp.x * T + T / 2; const gy = wp.y * T + T / 2;
        const dx = gx - n.x; const dy = gy - n.y;
        const d = Math.hypot(dx, dy);
        if (Math.hypot(p.x - n.x, p.y - n.y) < 20) { /* espera o jogador passar */ }
        else if (d <= n.speed * dt + 0.5) { n.x = gx; n.y = gy; n.path.shift(); }
        else { n.x += (dx / d) * n.speed * dt; n.y += (dy / d) * n.speed * dt; n.dir = dirFromVector(dx, dy, n.dir); n.moving = true; }
      } else if (!reduced) {
        n.wait -= dt;
        if (n.wait <= 0) {
          n.wait = 2 + Math.random() * 4;
          const tx = n.home.x + Math.round((Math.random() * 2 - 1) * n.radius);
          const ty = n.home.y + Math.round((Math.random() * 2 - 1) * n.radius);
          if (!this.col.isBlocked(tx, ty)) {
            const path = findPath(this.col.isBlocked, this.col.w, this.col.h, { x: n.tx, y: n.ty }, (x, y) => x === tx && y === ty, 300);
            if (path && path.length < 12) n.path = path;
          }
        }
      }
      n.nextChat -= dt;
      if (n.nextChat <= 0) {
        n.nextChat = 12 + Math.random() * 14;
        if (dist < 200 && !n.bubble) n.say(STUDENT_CHATTER[Math.floor(Math.random() * STUDENT_CHATTER.length)]);
      }
    }
    n.tickAnim(dt, reduced);
  }

  /** Objetos "sob demanda" (ex.: computador) só animam com o jogador por perto. */
  _liveActive(o) {
    if (!ONLY_NEAR.has(o.type)) return true;
    const cx = (o.x + o.w / 2) * T; const cy = (o.y + o.h / 2) * T;
    const dx = this.player.x - cx; const dy = this.player.y - cy;
    return Math.hypot(dx, dy) < NEAR_RADIUS;
  }

  _updateCamera(dt) {
    const vw = this.cssW / this.zoom;
    const vh = this.cssH / this.zoom;
    const p = this.player;
    let tx = p.x - vw / 2;
    let ty = p.y - vh / 2 - 8;
    const m = T;
    tx = vw >= this.worldW + 2 * m ? (this.worldW - vw) / 2 : Math.max(-m, Math.min(this.worldW - vw + m, tx));
    ty = vh >= this.worldH + 2 * m ? (this.worldH - vh) / 2 : Math.max(-m, Math.min(this.worldH - vh + m, ty));
    const snap = this._snapCam && this.cssW > 0;
    if (snap) this._snapCam = false;
    const k = this.reduceMotion || snap ? 1 : 1 - Math.exp(-dt * 7);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
  }

  _snapCamera() {
    const prev = this.reduceMotion;
    this.reduceMotion = true;
    this._updateCamera(1);
    this.reduceMotion = prev;
  }

  _puff(x, y) {
    this.parts.push({ x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() - 0.5) * 10, vy: -8, life: 0, max: 0.4, col: 'rgba(255,255,255,.55)', size: 2, kind: 'puff' });
  }

  _updateParticles(dt) {
    const s = this.parts;
    for (let i = s.length - 1; i >= 0; i--) {
      const q = s[i];
      q.life += dt;
      if (q.life >= q.max) { s.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.kind === 'confetti') q.vy += 160 * dt;
    }
    if (this.reduceMotion) { this.motes.length = 0; return; }
    const vw = this.cssW / this.zoom; const vh = this.cssH / this.zoom;
    while (this.motes.length < 26) this.motes.push({ x: this.cam.x + Math.random() * vw, y: this.cam.y + Math.random() * vh, ph: Math.random() * 6, s: 1 + Math.random() });
    for (const m of this.motes) {
      m.x += Math.sin(this.t * 0.6 + m.ph) * 6 * dt;
      m.y -= (3 + m.s * 2) * dt;
      if (m.y < this.cam.y - 8 || m.x < this.cam.x - 8 || m.x > this.cam.x + vw + 8) {
        m.x = this.cam.x + Math.random() * vw;
        m.y = this.cam.y + vh + 4;
      }
    }
  }

  // ───────────────────────── renderização ─────────────────────────
  render() {
    const ctx = this.ctx;
    const s = this.dpr * this.zoom;
    const camX = Math.round(this.cam.x * s) / s;
    const camY = Math.round(this.cam.y * s) / s;
    const vw = this.cssW / this.zoom;
    const vh = this.cssH / this.zoom;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#17133a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(s, 0, 0, s, -camX * s, -camY * s);
    ctx.imageSmoothingEnabled = false;

    // fundo (recorta só a área visível)
    const sx = Math.max(0, Math.floor(camX));
    const sy = Math.max(0, Math.floor(camY));
    const sw = Math.min(this.worldW - sx, Math.ceil(vw) + 2);
    const sh = Math.min(this.worldH - sy, Math.ceil(vh) + 2);
    if (sw > 0 && sh > 0) ctx.drawImage(this.bg, sx, sy, sw, sh, sx, sy, sw, sh);

    // marcador de clique
    if (this.clickMarker) {
      const m = this.clickMarker;
      ctx.strokeStyle = `rgba(255,210,63,${1 - m.t / 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(m.x, m.y + 8, 6 + m.t * 14, 3 + m.t * 7, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // lista de profundidade
    const list = [];
    const pad = 80;
    const inView = (x0, y0, x1, y1) => x1 > camX - pad && x0 < camX + vw + pad && y1 > camY - pad && y0 < camY + vh + pad;
    for (const o of this.drawables) {
      const sp = getObjectSprite(o);
      if (!inView(sp.ox, sp.oy, sp.ox + sp.w, sp.oy + sp.h)) continue;
      list.push({ y: (o.y + o.h) * T, x: o.x * T, o, sp });
    }
    const addEnt = (e) => { if (inView(e.x - 20, e.y - 60, e.x + 20, e.y + 12)) list.push({ y: e.baseY, x: e.x, e }); };
    this.npcs.forEach(addEnt);
    this.remotes.forEach(addEnt);
    addEnt(this.player);
    list.sort((a, b) => a.y - b.y || a.x - b.x);

    const focus = this.hover || this.nearest;
    for (const it of list) {
      if (it.e) { this._drawEntity(ctx, it.e); continue; }
      const glow = focus && focus.kind === 'object' && focus.obj === it.o;
      if (glow) {
        ctx.save();
        ctx.shadowColor = this.hover === focus ? '#ffffff' : '#ffd23f';
        ctx.shadowBlur = 10 * this.dpr * (this.reduceMotion ? 1 : 0.7 + 0.3 * Math.sin(this.t * 5));
        ctx.drawImage(it.sp.canvas, it.sp.ox, it.sp.oy);
        ctx.restore();
      } else ctx.drawImage(it.sp.canvas, it.sp.ox, it.sp.oy);
      if (hasLive(it.o) && this._liveActive(it.o)) drawObjectLive(ctx, it.o, this.t, this.reduceMotion);
    }

    // partículas de mundo
    for (const q of this.parts) {
      const a = 1 - q.life / q.max;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = q.col;
      ctx.fillRect(Math.round(q.x), Math.round(q.y), q.size, q.size);
    }
    ctx.globalAlpha = 1;
    if (!this.reduceMotion) {
      ctx.globalCompositeOperation = 'lighter';
      for (const m of this.motes) {
        ctx.fillStyle = `rgba(255,236,180,${0.16 + 0.12 * Math.sin(this.t * 2 + m.ph)})`;
        ctx.fillRect(Math.round(m.x), Math.round(m.y), m.s, m.s);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // marcadores de objetos interativos próximos (bolinhas "!")
    if (!this.demo) this._drawMarkers(ctx);

    // ── camada de interface em px de tela ──
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const proj = (wx, wy) => ({ x: (wx - camX) * this.zoom, y: (wy - camY) * this.zoom });
    const tagged = [this.player, ...this.npcs.filter((n) => n.kind === 'npc'), ...this.remotes.values()];
    for (const e of tagged) {
      const pt = proj(e.x, e.y + 8 - SPRITE_H * 2);
      if (pt.x < -80 || pt.y < -80 || pt.x > this.cssW + 80 || pt.y > this.cssH + 80) continue;
      if (e.name && !this.demo) this._nameTag(ctx, e.name, pt.x, pt.y - 2, e.kind === 'player');
    }
    for (const e of [...this.npcs, ...this.remotes.values(), this.player]) {
      if (!e.bubble) continue;
      const pt = proj(e.x, e.y + 8 - SPRITE_H * 2);
      if (pt.x < -100 || pt.y < -100 || pt.x > this.cssW + 100 || pt.y > this.cssH + 100) continue;
      speechBubble(ctx, e.bubble.text, pt.x, pt.y - 18);
    }
    const tip = this.hover || this.nearest;
    if (tip && !this.paused) {
      const an = this._anchor(tip);
      const pt = proj(an.x, an.y);
      const hint = tip === this.hover && tip !== this.nearest
        ? (this.mode === 'touch' ? 'Toque para ir' : 'Clique para ir')
        : (this.mode === 'touch' ? 'Toque no botão ⚡' : 'Pressione E');
      this._tooltip(ctx, tip, hint, pt.x, pt.y);
    }
  }

  _drawEntity(ctx, e) {
    const sprite = getAvatarSprite(e.avatar, { dir: e.dir, frame: e.frame, pose: e.pose });
    const x = Math.round(e.x);
    const feet = Math.round(e.y + 8);
    softShadow(ctx, x, feet - 1, 9, 3.5, 0.32);
    ctx.drawImage(sprite, x - SPRITE_W, feet - SPRITE_H * 2 + 2, SPRITE_W * 2, SPRITE_H * 2);
  }

  _drawMarkers(ctx) {
    const p = this.player;
    for (const t of this.targets) {
      if (t === this.nearest || t === this.hover) continue;
      const c = this._center(t);
      if (Math.hypot(c.x - p.x, c.y - p.y) > 9 * T) continue;
      const an = this._anchor(t);
      const bob = this.reduceMotion ? 0 : Math.sin(this.t * 3 + c.x * 0.05) * 2;
      const x = Math.round(an.x);
      const y = Math.round(an.y - 8 + bob);
      ctx.fillStyle = '#1a1530';
      ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + 6, y); ctx.lineTo(x, y - 6); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = t.kind === 'npc' ? '#ff9f43' : '#ffd23f';
      ctx.beginPath(); ctx.moveTo(x, y + 4.5); ctx.lineTo(x + 4.5, y); ctx.lineTo(x, y - 4.5); ctx.lineTo(x - 4.5, y); ctx.closePath(); ctx.fill();
    }
  }

  _nameTag(ctx, name, x, y, me) {
    ctx.save();
    ctx.font = '700 11px Nunito, system-ui, sans-serif';
    const w = ctx.measureText(name).width + 12;
    ctx.fillStyle = me ? 'rgba(255,210,63,.95)' : 'rgba(26,21,48,.85)';
    ctx.beginPath(); ctx.roundRect(Math.round(x - w / 2), Math.round(y - 15), w, 15, 7); ctx.fill();
    ctx.fillStyle = me ? '#241c44' : '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, Math.round(x), Math.round(y - 7));
    ctx.restore();
  }

  _tooltip(ctx, t, hint, x, y) {
    ctx.save();
    ctx.font = '800 13px Nunito, system-ui, sans-serif';
    const title = `${t.icon} ${String(t.label).toUpperCase()}`;
    const w1 = ctx.measureText(title).width;
    ctx.font = '600 12px Nunito, system-ui, sans-serif';
    const sub = t.prompt ? `${t.prompt} — ${hint}` : hint;
    const w2 = ctx.measureText(sub).width;
    const w = Math.max(w1, w2) + 22;
    const h = 42;
    let bx = Math.round(x - w / 2);
    bx = Math.max(6, Math.min(this.cssW - w - 6, bx));
    const by = Math.max(6, Math.round(y - h - 12));
    ctx.fillStyle = 'rgba(10,6,30,.35)';
    ctx.beginPath(); ctx.roundRect(bx + 2, by + 3, w, h, 10); ctx.fill();
    ctx.fillStyle = '#241c44';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(bx, by, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 13px Nunito, system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title, bx + w / 2, by + 13);
    ctx.font = '600 12px Nunito, system-ui, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(sub, bx + w / 2, by + 30);
    ctx.restore();
  }
}
