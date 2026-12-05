// Definição declarativa do mundo. Para criar novas salas/objetos basta editar este arquivo
// (e registrar a ação em game/actions.js, se for uma ação nova).
//
// Tipos de tile: void (bloqueado), wall, floor, door (caminhável).
// Objetos: footprint (x,y,w,h) em tiles; `blocks` define colisão; `action` torna interativo.

export const WORLD_W = 54;
export const WORLD_H = 26;
export const SPAWN = { x: 14, y: 14 }; // tile

const mathAction = (area, n = 10) => ({ id: 'quiz.start', params: { mode: 'treino', area, n } });

export function buildWorld() {
  const tiles = Array.from({ length: WORLD_H }, () => Array.from({ length: WORLD_W }, () => ({ k: 'void', s: null })));
  const rooms = [];

  function room(id, name, icon, x, y, w, h, style) {
    for (let yy = y - 1; yy <= y + h; yy++) {
      for (let xx = x - 1; xx <= x + w; xx++) {
        const edge = yy < y || yy >= y + h || xx < x || xx >= x + w;
        if (edge) {
          if (tiles[yy][xx].k === 'void') tiles[yy][xx] = { k: 'wall', s: style };
        } else {
          tiles[yy][xx] = { k: 'floor', s: style };
        }
      }
    }
    rooms.push({ id, name, icon, x, y, w, h, style });
  }

  // Salas superiores
  room('biblioteca', 'Biblioteca', '📚', 2, 2, 12, 7, 'wood');
  room('laboratorio', 'Laboratório', '🧪', 15, 2, 12, 7, 'lab');
  room('matematica', 'Sala de Matemática', '🧮', 28, 2, 12, 7, 'math');
  // Pátio central (a "Escola")
  room('escola', 'Escola — Pátio', '🏫', 2, 10, 38, 7, 'plaza');
  // Salas inferiores
  room('humanas', 'Sala de Humanas', '🌎', 2, 18, 12, 7, 'human');
  room('linguagens', 'Sala de Linguagens', '📝', 15, 18, 12, 7, 'lang');
  room('arena', 'Arena', '🏟️', 28, 18, 6, 7, 'arena');
  room('hall', 'Hall da Fama', '🏆', 35, 18, 5, 7, 'fame');

  // Ala leste: Sala de Redação (liga ao pátio por uma porta dupla)
  room('redacao', 'Sala de Redação', '✍️', 42, 10, 10, 7, 'essay');
  // Lojinha: abaixo da Redação, ligada ao Hall da Fama por uma porta dupla
  room('loja', 'Lojinha', '🛍️', 42, 18, 10, 7, 'shop');

  const door = (x, y) => { tiles[y][x] = { k: 'door', s: 'door' }; };
  [7, 8, 20, 21, 33, 34].forEach((x) => door(x, 9));
  [7, 8, 20, 21, 28, 29, 36, 37].forEach((x) => door(x, 17));
  [12, 13].forEach((y) => { door(40, y); door(41, y); });
  [20, 21].forEach((y) => { door(40, y); door(41, y); }); // Hall da Fama → Lojinha

  const objects = [];
  let n = 0;
  const add = (type, x, y, w = 1, h = 1, props = {}) => {
    objects.push({ id: `${type}-${n++}`, type, x, y, w, h, blocks: true, ...props });
  };

  // ── Biblioteca ──
  add('bookshelf', 2, 2, 2, 1, { variant: 0, label: 'Estante', icon: '📚', prompt: 'Estudar por matéria', action: { id: 'quiz.setup', params: { mode: 'treino' } } });
  add('bookshelf', 4, 2, 2, 1, { variant: 1 });
  add('board', 7, 2, 2, 1, { variant: 'cork', label: 'Quadro de avisos', icon: '📌', prompt: 'Ler dica de estudo', action: { id: 'tip.show' } });
  add('bookshelf', 10, 2, 2, 1, { variant: 2 });
  add('bookshelf', 12, 2, 2, 1, { variant: 3, label: 'Estante', icon: '📚', prompt: 'Treino rápido (5 questões)', action: { id: 'quiz.start', params: { mode: 'treino', n: 5 } } });
  add('studytable', 5, 5, 3, 2, { label: 'Mesa de estudos', icon: '✏️', prompt: 'Estudar (5 questões)', action: { id: 'study.sit' } });
  add('computer', 11, 5, 2, 1, { label: 'Computador', icon: '💻', prompt: 'Iniciar simulado', action: { id: 'quiz.setup', params: { mode: 'simulado' } } });
  add('plant', 2, 8);
  add('plant', 13, 8);
  add('rug', 3, 4, 8, 4, { blocks: false, variant: 0, layer: 'floor' });

  // ── Laboratório ──
  add('labbench', 16, 3, 3, 1, { label: 'Bancada', icon: '🧪', prompt: 'Questões de Natureza', action: mathAction('Natureza') });
  add('labbench', 23, 3, 3, 1, { label: 'Bancada', icon: '🔬', prompt: 'Questões de Natureza', action: mathAction('Natureza') });
  add('board', 20, 2, 2, 1, { variant: 'periodic' });
  add('labtable', 19, 5, 3, 2, {});
  add('plant', 15, 8);
  add('plant', 26, 8);

  // ── Sala de Matemática ──
  add('board', 30, 2, 6, 1, { variant: 'chalk', label: 'Lousa', icon: '🧮', prompt: 'Questões de Matemática', action: mathAction('Matemática') });
  [[29, 5], [36, 5], [29, 7], [36, 7]].forEach(([x, y]) => add('desk', x, y, 2, 1, { variant: 'student' }));
  add('plant', 28, 8);
  add('plant', 39, 8);

  // ── Sala de Humanas ──
  add('globe', 3, 19, 1, 1, { label: 'Globo', icon: '🌎', prompt: 'Questões de Humanas', action: mathAction('Humanas') });
  add('board', 5, 18, 2, 1, { variant: 'map' });
  add('bookshelf', 10, 18, 2, 1, { variant: 1, label: 'Estante', icon: '📚', prompt: 'Questões de Humanas', action: mathAction('Humanas', 5) });
  add('bookshelf', 12, 18, 2, 1, { variant: 2 });
  [[3, 22], [11, 22]].forEach(([x, y]) => add('desk', x, y, 2, 1, { variant: 'student' }));
  add('plant', 2, 24);
  add('plant', 13, 24);

  // ── Sala de Linguagens ──
  add('board', 16, 18, 2, 1, { variant: 'poster' });
  add('desk', 16, 20, 2, 1, { variant: 'writing', label: 'Escrivaninha', icon: '✍️', prompt: 'Questões de Linguagens', action: mathAction('Linguagens') });
  add('bookshelf', 23, 18, 2, 1, { variant: 3, label: 'Estante', icon: '📚', prompt: 'Questões de Linguagens', action: mathAction('Linguagens', 5) });
  add('bookshelf', 25, 18, 2, 1, { variant: 0 });
  add('plant', 15, 24);
  add('plant', 26, 24);

  // ── Arena ──
  add('bigscreen', 30, 18, 4, 1, { label: 'Telão', icon: '🏟️', prompt: 'Simulado ENEM por áreas', action: { id: 'quiz.setup', params: { mode: 'enem' } } });
  add('podium', 31, 23, 2, 1, {});

  // ── Hall da Fama ──
  add('trophy', 37, 21, 1, 1, { label: 'Troféu', icon: '🏆', prompt: 'Ver ranking', action: { id: 'nav', params: { to: '/ranking' } } });
  add('banner', 35, 18, 1, 1, {});
  add('banner', 39, 18, 1, 1, {});
  add('sign', 39, 19, 1, 1, { text: 'LOJINHA →' });
  add('plant', 35, 24);
  add('plant', 39, 24);

  // ── Sala de Redação ──
  add('board', 44, 10, 6, 1, { variant: 'poster', label: 'Quadro de temas', icon: '📌', prompt: 'Abrir a Sala de Redação', action: { id: 'nav', params: { to: '/essay' } } });
  add('desk', 45, 13, 2, 1, { variant: 'writing', label: 'Mesa de redação', icon: '✍️', prompt: 'Escrever redação', action: { id: 'nav', params: { to: '/essay' } } });
  add('computer', 49, 13, 2, 1, { label: 'Corretor', icon: '🧾', prompt: 'Corrigir redação (.docx / .pdf)', action: { id: 'nav', params: { to: '/essay' } } });
  add('bookshelf', 42, 10, 2, 1, { variant: 1, label: 'Estante', icon: '📚', prompt: 'Dica de redação', action: { id: 'tip.show' } });
  add('bookshelf', 50, 10, 2, 1, { variant: 2 });
  add('rug', 44, 12, 6, 3, { blocks: false, variant: 0, layer: 'floor' });
  add('plant', 42, 15);
  add('plant', 51, 15);

  // ── Lojinha ──
  const shopAct = { id: 'shop.open' };
  add('shopshelf', 42, 18, 2, 1, { variant: 0, label: 'Prateleira', icon: '🛍️', prompt: 'Ver a vitrine', action: shopAct });
  add('shopshelf', 44, 18, 2, 1, { variant: 1, label: 'Prateleira', icon: '🛍️', prompt: 'Ver a vitrine', action: shopAct });
  add('shopsign', 46, 18, 2, 1, {});
  add('shopshelf', 48, 18, 2, 1, { variant: 2, label: 'Prateleira', icon: '🛍️', prompt: 'Ver a vitrine', action: shopAct });
  add('shopshelf', 50, 18, 2, 1, { variant: 3, label: 'Prateleira', icon: '🛍️', prompt: 'Ver a vitrine', action: shopAct });
  add('mannequin', 43, 20, 1, 1, { variant: 'crown' });
  add('mannequin', 50, 20, 1, 1, { variant: 'cap' });
  add('counter', 45, 21, 5, 1, { label: 'Balcão', icon: '🛍️', prompt: 'Comprar com suas moedas', action: shopAct });
  add('rug', 44, 22, 6, 2, { blocks: false, variant: 1, layer: 'floor' });
  add('mannequin', 42, 23, 1, 1, { variant: 'ears' });
  add('mannequin', 51, 23, 1, 1, { variant: 'halo' });
  add('plant', 42, 24);
  add('plant', 51, 24);

  // ── Pátio ──
  add('fountain', 19, 12, 3, 3, {});
  add('bench', 10, 13, 2, 1, {});
  add('bench', 28, 13, 2, 1, {});
  add('plant', 3, 15);
  add('plant', 39, 15);
  add('door', 3, 10, 1, 1, { label: 'Quarto', icon: '🏠', prompt: 'Seu quarto (em breve)', action: { id: 'toast', params: { msg: 'O Quarto personalizável chega na próxima etapa. 🏠' } } });
  add('door', 38, 10, 1, 1, { variant: 'explore', label: 'Porta', icon: '🚪', prompt: 'Explorar o mundo', action: { id: 'ui.explore' } });
  [
    [6, 10, 'BIBLIOTECA'], [19, 10, 'LABORATÓRIO'], [32, 10, 'MATEMÁTICA'],
    [38, 13, 'REDAÇÃO'], [6, 16, 'HUMANAS'], [19, 16, 'LINGUAGENS'], [27, 16, 'ARENA'], [35, 16, 'HALL DA FAMA'],
  ].forEach(([x, y, label]) => add('sign', x, y, 1, 1, { text: label }));

  const npcs = [
    { id: 'bibliotecaria', kind: 'npc', npc: 'bibliotecaria', x: 9, y: 7, dir: 'down', radius: 1 },
    { id: 'professora', kind: 'npc', npc: 'professora', x: 33, y: 4, dir: 'down', radius: 2 },
    { id: 'treinador', kind: 'npc', npc: 'treinador', x: 30, y: 21, dir: 'down', radius: 1 },
    { id: 'revisor', kind: 'npc', npc: 'revisor', x: 47, y: 15, dir: 'up', radius: 1 },
    { id: 'lojista', kind: 'npc', npc: 'lojista', x: 47, y: 20, dir: 'down', radius: 0 },
    { id: 'aluno-1', kind: 'student', seed: 11, x: 8, y: 13, radius: 4 },
    { id: 'aluno-2', kind: 'student', seed: 23, x: 25, y: 15, radius: 4 },
    { id: 'aluno-3', kind: 'student', seed: 37, x: 34, y: 12, radius: 3 },
  ];

  return { w: WORLD_W, h: WORLD_H, tiles, rooms, objects, npcs, spawn: { ...SPAWN } };
}

/** Sala que contém o tile (ou null). */
export function roomAt(world, tx, ty) {
  return world.rooms.find((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) || null;
}
