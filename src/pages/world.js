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
import { navigate, parseHash } from '../router.js';
import { levelInfo } from '../data/levels.js';
import { fmtNum } from '../utils/format.js';
import { updateSettings, logout } from '../services/session.js';
import { beginQuiz, startRecommended, consumeMood, savePlayerPos, takePlayerPos } from '../services/quiz-flow.js';
import { sfx } from '../services/sfx.js';
import { createWorldPresence } from '../services/presence.js';
import { createChatDock } from '../components/chat-dock.js';
import { openPlayersPanel } from '../components/online-panel.js';
import { getBackend } from '../services/backend.js';
import * as social from '../services/social.js';
import { ONLINE } from '../config.js';
import { openImportOfficial } from '../components/import-official.js';
import { openShop } from '../components/shop.js';
import { openMyWorldModal } from '../components/world-manager.js';
import { clearWorld } from '../services/world-session.js';
import { openSupport, supportAvailable, supportUnread } from '../services/support.js';

let recoverTries = 0; // remontagens automáticas seguidas (zera quando o mundo desenha direito)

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
    // toque/clique em outro jogador abre o cartão dele (multiplayer)
    onRemoteClick: (id) => { const name = presence.peerName(id); if (name) openPlayers({ username: name }); },
  });

  const ctx = {
    engine,
    navigate,
    toast,
    startQuiz: (o) => beginQuiz(o),
    openQuizSetup: (o) => openQuizSetup(o),
    startRecommended,
    openMap: () => openDestinations(),
    openShop: () => openShop(),
  };

  // ───────── multiplayer (só no modo Supabase) ─────────
  const roomNameOf = (id) => engine.world.rooms.find((r) => r.id === id)?.name || '';
  const peersBadge = h('span', { class: 'badge-count', hidden: true }, '0');
  let friendIds = new Set();
  let warnedOffline = false;
  const chat = createChatDock({
    onSend: (text) => social.sendMessage(text),
    onOpenPlayer: (username, messageId) => openPlayers({ username, messageId }),
    onError: (msg) => toast(msg, 4200, 'bad'),
    onClose: () => canvas.focus({ preventScroll: true }),
  });
  const myWorld = store.state.world; // mundo privado escolhido no lobby (null = explorando sozinho)
  const presence = createWorldPresence({
    backend: getBackend(),
    engine,
    profile,
    worldId: myWorld?.id ?? null,
    onKicked: (msg) => { clearWorld(); toast(msg || 'Você não faz mais parte deste mundo.', 6500, 'bad'); navigate('/lobby', { replace: true }); },
    getRoomName: roomNameOf,
    onPeers: (peers) => { peersBadge.textContent = String(peers.length); peersBadge.hidden = peers.length === 0; },
    onChat: (msg) => chat.push(msg),
    onEnter: (peer) => { if (friendIds.has(peer.id)) toast(`⭐ ${peer.username} entrou no mundo`); },
    onStatus: (status, detail) => {
      playersBtn?.classList.toggle('off', status === 'offline');
      if (status === 'offline' && !warnedOffline) { warnedOffline = true; toast(detail || 'Sem conexão com o mundo online. Tentando reconectar…', 5000, 'bad'); }
      if (status === 'online') { if (warnedOffline) toast('Conectado de novo! 🟢'); warnedOffline = false; }
    },
  });
  const loadFriendIds = () => social.listFriends().then((l) => { friendIds = new Set(l.map((f) => f.userId)); }).catch(() => {});

  function openPlayers(start) {
    if (!presence.enabled) return;
    openPlayersPanel({ presence, engine, start, title: myWorld ? `Jogadores — ${myWorld.nome}` : 'Jogadores' });
  }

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
  const playersBtn = presence.enabled
    ? h('button', { class: 'btn btn-pink btn-icon has-badge', type: 'button', 'aria-label': 'Jogadores online', title: 'Jogadores online', onclick: () => openPlayers() }, '👥', peersBadge)
    : null;
  const chatBtn = presence.enabled && ONLINE.chat.enabled
    ? h('button', { class: 'btn btn-orange btn-icon', type: 'button', 'aria-label': 'Conversar (Enter)', title: 'Conversar (Enter)', onclick: () => chat.open() }, '💬')
    : null;
  const tr = h('div', { class: 'hud-tr' },
    playersBtn, chatBtn,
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
  if (presence.enabled && ONLINE.chat.enabled) world.append(chat.el);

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

  // Enter abre o chat (quando não está digitando nem há janela aberta)
  const onEnterKey = (e) => {
    if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!presence.enabled || !ONLINE.chat.enabled || chat.isOpen) return;
    if (document.querySelector('.overlay') || dialog) return;
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target?.tagName || '')) return;
    e.preventDefault();
    chat.open();
  };
  window.addEventListener('keydown', onEnterKey);

  // ───────── store → HUD / motor ─────────
  const unsub = store.subscribe((s, patch) => {
    if (patch.profile) { drawHud(s.profile); engine.setAvatar(s.profile.avatar); presence.refresh({ avatar: s.profile.avatar, xp: s.profile.xp }); }
    if (patch.settings) {
      engine.setReduceMotion(s.settings.reduceMotion);
      soundBtn.textContent = s.settings.sound ? '🔊' : '🔇';
      soundBtn.setAttribute('aria-pressed', String(s.settings.sound));
    }
  });

  // ───────── pausa quando há modal/diálogo ─────────
  let dialog = null;
  const syncPause = () => engine.setPaused(!!document.querySelector('.overlay, #enemSupportHost') || !!dialog);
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
  let supportNew = 0; // respostas do suporte ainda não lidas (aparece no item do menu)
  const refreshSupport = () => { supportUnread().then((n) => { supportNew = n; }); };
  if (supportAvailable()) refreshSupport();
  function openMenu() {
    const go = (to, m) => () => { m.close(); navigate(to); };
    let m;
    const items = [
      ['btn-yellow', '👤', 'Meu perfil', () => navigate('/profile')],
      ['btn-orange', '🏆', 'Ranking', () => navigate('/ranking')],
      ['btn-pink', '🛍️', 'Ir à Lojinha', () => engine.travelTo('loja')],
      ...(presence.enabled ? [['btn-pink', '👥', 'Jogadores online', () => openPlayers()]] : []),
      ...(getBackend().kind === 'supabase' && store.state.worldInvites > 0 ? [['btn-mint', '✉️', `Convites de mundo (${store.state.worldInvites})`, () => navigate('/lobby')]] : []),
      ...(getBackend().kind === 'supabase' ? [['btn-yellow', '🌍', myWorld ? 'Trocar de mundo' : 'Jogar com amigos', () => navigate('/lobby')]] : []),
      ...(getBackend().kind === 'supabase' && myWorld?.isOwner ? [['btn-mint', '🛠️', 'Gerenciar meu mundo', () => openMyWorldModal({ username: store.state.profile?.username, avatar: store.state.profile?.avatar })]] : []),
      ['btn-sky', '📚', 'Banco de questões', () => navigate('/bank')],
      ['btn-mint', '📝', 'Montar simulado', () => openQuizSetup({ mode: 'simulado' })],
      ['btn-pink', '🎨', 'Meu personagem', () => navigate('/create')],
      ...(store.state.profile?.role === 'admin' && getBackend().kind === 'supabase' ? [['btn-yellow', '📊', 'Painel administrativo', () => { try { sessionStorage.setItem('enemMaster.next', 'admin'); } catch (e) {} location.href = 'index.html'; }]] : []),
      ...(store.state.profile?.role === 'admin' && getBackend().kind === 'supabase' ? [['btn-yellow', '🛠️', 'Importar questões oficiais', () => openImportOfficial()]] : []),
      ...(supportAvailable() ? [['btn-sky', '🛟', supportNew > 0 ? `Suporte (${supportNew} resposta${supportNew > 1 ? 's' : ''})` : 'Suporte', () => openSupport({ onClose: refreshSupport })]] : []),
      ['btn-ghost', '⚙️', 'Configurações', () => openSettings()],
      ['btn-ghost', '🏠', 'Tela inicial', () => navigate('/')],
      ['btn-red', '🚪', 'Sair da conta', async () => { presence.stop(); await logout(); navigate('/', { replace: true }); }],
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
    const blurb = { biblioteca: 'Estudos e conteúdos', laboratorio: 'Ciências da Natureza', matematica: 'Questões de Matemática', escola: 'Pátio principal', humanas: 'História, Geografia, Filosofia…', linguagens: 'Português, Literatura, Inglês', arena: 'Simulados e desafios', hall: 'Ranking dos estudantes', redacao: 'Escreva e corrija redações', loja: 'Acessórios para o personagem' };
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
  // Vigia: se o mundo não desenhou nenhum quadro (ou o loop caiu), monta a tela de novo sozinho (até 2 vezes).
  const recover = () => {
    if (recoverTries >= 2) { toast('Não consegui abrir o mundo. Recarregue a página (puxe para baixo ou toque em ↻).', 9000, 'bad'); return; }
    recoverTries++;
    console.warn('[ENEM WORLD] mundo sem imagem — remontando a tela', recoverTries);
    navigate('/world');
  };
  offs.push(engine.on('crash', recover));
  const watchdog = setTimeout(() => { if (engine.frames === 0) recover(); else recoverTries = 0; }, 1500);
  if (presence.enabled) {
    presence.start(); loadFriendIds();
    store.set({ inWorld: true }); // dentro de um mundo: aceitar outro convite exige sair antes
    setTimeout(() => toast(`🌍 ${myWorld.nome} — você, ${myWorld.isOwner ? 'dono do mundo' : `convidado de ${myWorld.owner}`}`, 4200), 800);
  } else if (store.state.backendIssue) {
    const why = store.state.backendIssue === 'schema'
      ? 'Faltam as tabelas do jogo no Supabase: rode supabase/schema.sql (depois seed.sql e 02-online.sql) no SQL Editor e recarregue.'
      : `Não consegui conectar ao Supabase (${store.state.backendIssueDetail || 'erro de rede'}). Confira a internet e recarregue.`;
    setTimeout(() => toast(`Modo local: outros jogadores não aparecem. ${why}`, 12000, 'bad'), 1200);
  } else if (store.state.backendKind === 'supabase') {
    setTimeout(() => toast('🚶 Você está explorando sozinho. Para jogar com amigos: Menu → Jogar com amigos.', 6000), 1200);
  }
    const mood = consumeMood();
  if (mood) setTimeout(() => (mood === 'cheer' ? engine.celebrate() : engine.sadFace()), 500);
  if (query.open === 'setup') setTimeout(() => openQuizSetup({ mode: 'enem' }), 350);

  return () => {
    clearTimeout(watchdog);
    document.body.classList.remove('in-world');
    // indo fazer prova/redação: continua "online" (com a atividade) só na lista; qualquer outro destino: sai do mundo
    const next = parseHash().path;
    presence.stop({ away: next === '/quiz' ? 'simulado' : next === '/essay' ? 'redacao' : undefined });
    window.removeEventListener('keydown', onEnterKey);
    store.set({ inWorld: false });
    chat.destroy();
    const snap = engine.snapshot();
    savePlayerPos({ x: engine.player.x, y: engine.player.y, dir: snap.dir });
    engine.stop();
    offs.forEach((f) => f());
    unsub();
    mo.disconnect();
    dialog?.close();
  };
}
