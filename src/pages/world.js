// Página do mundo virtual: canvas + HUD + diálogos + controles de toque.
import { h, announce } from '../components/dom.js';
import { GameEngine } from '../game/engine.js';
import { runAction } from '../game/actions.js';
import { portrait } from '../components/avatar-view.js';
import { createJoystick } from '../components/joystick.js';
import { openDialog } from '../components/dialog.js';
import { modal, toast } from '../components/ui.js';
import { openQuizSetup } from '../components/quiz-setup.js';
import { openSettings } from '../components/settings.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { levelInfo } from '../data/levels.js';
import { fmtNum } from '../utils/format.js';
import { updateSettings, logout } from '../services/session.js';
import { beginQuiz, startRecommended, consumeMood, savePlayerPos, takePlayerPos } from '../services/quiz-flow.js';
import { sfx } from '../services/sfx.js';

export function mount(root, { query }) {
  document.body.classList.add('in-world');
  const profile = store.state.profile;

  const canvas = h('canvas', {
    class: 'world-canvas', tabindex: 0, role: 'application',
    'aria-label': 'Mundo virtual do ENEM WORLD. Use as setas ou WASD para andar e E para interagir. Se preferir, abra o botão Atividades para ir direto a qualquer lugar.',
  });
  const world = h('div', { class: 'world' }, canvas, h('div', { class: 'world-vignette' }));
  root.append(world);

  // ───────── motor ─────────
  const engine = new GameEngine(canvas, {
    avatar: profile.avatar,
    name: profile.username,
    reduceMotion: store.state.settings.reduceMotion,
    onInteract: (t) => {
      if (t.kind === 'object') runAction(t.action, ctx);
      else openNpc(t.npc);
    },
  });

  const ctx = {
    engine,
    navigate,
    toast,
    startQuiz: (o) => beginQuiz(o),
    openQuizSetup: (o) => openQuizSetup(o),
    startRecommended,
    openMap: () => openDestinations(),
  };

  // ───────── HUD ─────────
  const hudHost = h('button', { class: 'hud-tl', type: 'button', 'aria-label': 'Abrir meu perfil', onclick: () => navigate('/profile') });
  function drawHud(p) {
    const lvl = levelInfo(p.xp);
    const bar = h('div', { class: 'bar' }, h('i', { style: { width: `${Math.round(lvl.progress * 100)}%` } }));
    hudHost.replaceChildren(
      portrait(p.avatar, 4),
      h('div', { class: 'hud-info' },
        h('div', { class: 'hud-top' }, h('span', { class: 'hud-name' }, p.username), h('span', { class: 'coin' }, `🪙 ${fmtNum(p.coins)}`)),
        h('div', { class: 'hud-level' }, `Nv ${lvl.level} · ${lvl.title}`),
        bar,
        h('div', { class: 'hud-sub' }, h('span', null, `${fmtNum(p.xp)} XP`), h('span', null, lvl.max ? 'NÍVEL MÁX' : `próx. ${fmtNum(lvl.nextXp)}`))));
  }
  drawHud(profile);

  const soundBtn = h('button', { class: 'btn btn-ghost btn-icon', type: 'button', 'aria-label': 'Som', 'aria-pressed': String(store.state.settings.sound), onclick: () => updateSettings({ sound: !store.state.settings.sound }) },
    store.state.settings.sound ? '🔊' : '🔇');
  const tr = h('div', { class: 'hud-tr' },
    h('button', { class: 'btn btn-sky btn-icon', type: 'button', 'aria-label': 'Destinos e mapa', title: 'Destinos', onclick: () => openDestinations() }, '🗺️'),
    h('button', { class: 'btn btn-mint btn-icon', type: 'button', 'aria-label': 'Atividades', title: 'Atividades', onclick: () => openActivities() }, '📋'),
    soundBtn,
    h('button', { class: 'btn btn-yellow btn-icon', type: 'button', 'aria-label': 'Menu', title: 'Menu', onclick: () => openMenu() }, '☰'));

  const hint = h('div', { class: 'hint-bar' },
    h('span', null, h('kbd', null, 'WASD'), ' / ', h('kbd', null, '←↑↓→'), ' andar'),
    h('span', null, h('kbd', null, 'E'), ' interagir'),
    h('span', null, '🖱️ clique para ir'));
  setTimeout(() => hint.classList.add('hide'), 10000);

  const joystick = createJoystick((x, y) => engine.setAxis(x, y));
  const actIcon = h('span', null, '⚡');
  const actLabel = h('small', null, '');
  const actBtn = h('button', { class: 'act-btn', type: 'button', 'aria-label': 'Interagir', onclick: () => engine.interact() }, actIcon, actLabel);
  world.append(hudHost, tr, hint, joystick, actBtn);

  const setTouch = (on) => world.classList.toggle('touch', on);
  setTouch(window.matchMedia('(pointer: coarse)').matches);

  // ───────── eventos do motor ─────────
  const offs = [];
  let banner = null;
  offs.push(engine.on('room', (room) => {
    if (!room) return;
    banner?.remove();
    banner = h('div', { class: 'room-banner', 'aria-hidden': 'true' }, h('span', null, room.icon), h('span', null, room.name.toUpperCase()));
    world.append(banner);
    announce(`Você entrou em: ${room.name}`);
    const b = banner;
    setTimeout(() => b.remove(), 2900);
  }));
  offs.push(engine.on('prompt', (t) => {
    actBtn.classList.toggle('on', !!t);
    if (t) {
      actIcon.textContent = t.icon;
      actLabel.textContent = t.prompt || t.label;
      announce(`Perto de ${t.label}. Pressione E para ${t.prompt || 'interagir'}.`);
    }
  }));
  offs.push(engine.on('mode', (m) => setTouch(m === 'touch')));
  offs.push(engine.on('step', () => sfx.step()));
  offs.push(engine.on('interact', () => sfx.open()));
  offs.push(engine.on('toast', (m) => toast(m)));
  offs.push(engine.on('menu', () => { if (!document.querySelector('.overlay')) openMenu(); }));

  // ───────── store → HUD / motor ─────────
  const unsub = store.subscribe((s, patch) => {
    if (patch.profile) { drawHud(s.profile); engine.setAvatar(s.profile.avatar); }
    if (patch.settings) {
      engine.setReduceMotion(s.settings.reduceMotion);
      soundBtn.textContent = s.settings.sound ? '🔊' : '🔇';
      soundBtn.setAttribute('aria-pressed', String(s.settings.sound));
    }
  });

  // ───────── pausa quando há modal/diálogo ─────────
  let dialog = null;
  const syncPause = () => engine.setPaused(!!document.querySelector('.overlay') || !!dialog);
  const mo = new MutationObserver(syncPause);
  mo.observe(document.body, { childList: true });

  function openNpc(key) {
    if (dialog) return;
    dialog = openDialog(world, key, {
      onAction: (a) => runAction(a, ctx),
      onClose: () => { dialog = null; syncPause(); canvas.focus({ preventScroll: true }); },
    });
    syncPause();
  }

  // ───────── menus ─────────
  function openMenu() {
    const go = (to, m) => () => { m.close(); navigate(to); };
    let m;
    const items = [
      ['btn-yellow', '👤', 'Meu perfil', () => navigate('/profile')],
      ['btn-orange', '🏆', 'Ranking', () => navigate('/ranking')],
      ['btn-sky', '📚', 'Banco de questões', () => navigate('/bank')],
      ['btn-mint', '📝', 'Montar simulado', () => openQuizSetup({ mode: 'simulado' })],
      ['btn-pink', '🎨', 'Meu personagem', () => navigate('/create')],
      ['btn-ghost', '⚙️', 'Configurações', () => openSettings()],
      ['btn-ghost', '🏠', 'Tela inicial', () => navigate('/')],
      ['btn-red', '🚪', 'Sair da conta', async () => { await logout(); navigate('/', { replace: true }); }],
    ];
    m = modal({
      title: 'Menu',
      body: h('div', { class: 'menu-list' }, items.map(([cls, ico, label, fn]) => h('button', { class: `btn ${cls}`, type: 'button', onclick: () => { m.close(); fn(); } }, h('span', { class: 'emoji' }, ico), label))),
    });
    return m;
  }

  function openDestinations() {
    const W = 640;
    const H = Math.round((W * engine.worldH) / engine.worldW);
    const mini = h('canvas', { class: 'minimap', width: W, height: H, role: 'img', 'aria-label': 'Mapa do mundo. Clique em um lugar para ir até lá.' });
    const c = mini.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(engine.bg, 0, 0, W, H);
    const k = W / engine.worldW;
    c.font = '800 13px Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    engine.world.rooms.forEach((r) => {
      const label = `${r.icon} ${r.name.replace('Sala de ', '')}`;
      const x = (r.x + r.w / 2) * 32 * k; const y = (r.y + r.h / 2) * 32 * k;
      const w = c.measureText(label).width + 14;
      c.fillStyle = 'rgba(18,15,46,.82)'; c.beginPath(); c.roundRect(x - w / 2, y - 11, w, 22, 8); c.fill();
      c.fillStyle = '#ffd23f'; c.fillText(label, x, y);
    });
    c.fillStyle = '#ff5d73'; c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.arc(engine.player.x * k, engine.player.y * k, 6, 0, Math.PI * 2); c.fill(); c.stroke();
    mini.addEventListener('click', (e) => {
      const r = mini.getBoundingClientRect();
      const tx = Math.floor(((e.clientX - r.left) / r.width) * engine.world.w);
      const ty = Math.floor(((e.clientY - r.top) / r.height) * engine.world.h);
      m.close();
      engine.walkToTile(tx, ty);
    });
    const blurb = { biblioteca: 'Estudos e conteúdos', laboratorio: 'Ciências da Natureza', matematica: 'Questões de Matemática', escola: 'Pátio principal', humanas: 'História, Geografia, Filosofia…', linguagens: 'Português, Literatura, Inglês', arena: 'Simulados e desafios', hall: 'Ranking dos estudantes' };
    const list = h('div', { class: 'dest-grid' }, engine.world.rooms.map((r) => h('button', {
      class: 'dest', type: 'button', onclick: () => { m.close(); engine.travelTo(r.id); },
    }, h('span', { class: 'ico' }, r.icon), h('span', null, r.name, h('small', null, blurb[r.id] || '')))));
    const m = modal({ title: 'Destinos', wide: true, body: h('div', null, mini, list) });
  }

  function openActivities() {
    const groups = new Map();
    engine.getInteractables().forEach((t) => {
      const key = t.roomName || 'Mundo';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    });
    let m;
    const body = h('div', null, [...groups].map(([room, items]) => h('section', { class: 'act-group' },
      h('h3', null, room.toUpperCase()),
      h('div', { class: 'act-list' }, items.map((t) => h('button', {
        class: 'dest', type: 'button', onclick: () => { m.close(); engine.goTo(t.id); },
      }, h('span', { class: 'ico' }, t.icon), h('span', null, t.label, h('small', null, t.prompt))))))));
    m = modal({ title: 'Atividades', wide: true, body });
  }

  // ───────── iniciar ─────────
  const back = takePlayerPos();
  if (back) engine.setPlayerPos(back.x, back.y, back.dir);
  engine.start();
  canvas.focus({ preventScroll: true });
  const mood = consumeMood();
  if (mood) setTimeout(() => (mood === 'cheer' ? engine.celebrate() : engine.sadFace()), 500);
  if (query.open === 'setup') setTimeout(() => openQuizSetup({ mode: 'enem' }), 350);

  return () => {
    document.body.classList.remove('in-world');
    const snap = engine.snapshot();
    savePlayerPos({ x: engine.player.x, y: engine.player.y, dir: snap.dir });
    engine.stop();
    offs.forEach((f) => f());
    unsub();
    mo.disconnect();
    dialog?.close();
  };
}
