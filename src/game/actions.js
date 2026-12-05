// Registro de ações de objetos/NPCs. Um objeto no mapa só declara { id, params };
// aqui está o que cada `id` faz. Para criar uma interação nova:
//   1) registerAction('meu.id', (params, ctx) => { ... })
//   2) use { action: { id: 'meu.id', params: {...} } } em qualquer objeto do world-map.js
//
// `ctx` é fornecido pela página do mundo (ver pages/world.js):
//   navigate(path) • toast(msg) • startQuiz(opts) • openQuizSetup(opts) • startRecommended()
//   openMap() • openShop() • engine (GameEngine)

import { STUDY_TIPS } from '../data/npcs.js';

const registry = new Map();

export function registerAction(id, handler) {
  registry.set(id, handler);
}

export function hasAction(id) {
  return registry.has(id);
}

export function runAction(action, ctx) {
  if (!action) return;
  const fn = registry.get(action.id);
  if (!fn) {
    console.warn(`[ENEM WORLD] ação desconhecida: ${action.id}`);
    return;
  }
  return fn(action.params || {}, ctx);
}

registerAction('quiz.start', (p, ctx) => ctx.startQuiz(p));
registerAction('quiz.setup', (p, ctx) => ctx.openQuizSetup(p));
registerAction('quiz.recommended', (_p, ctx) => ctx.startRecommended());
registerAction('nav', (p, ctx) => ctx.navigate(p.to));
registerAction('toast', (p, ctx) => ctx.toast(p.msg, 6500));
registerAction('shop.open', (_p, ctx) => ctx.openShop());
registerAction('ui.explore', (_p, ctx) => ctx.openMap());
registerAction('tip.show', (_p, ctx) => {
  ctx.toast(`💡 ${STUDY_TIPS[Math.floor(Math.random() * STUDY_TIPS.length)]}`, 6000);
});
registerAction('study.sit', (_p, ctx) => {
  ctx.engine.playPose('study', 1.6);
  setTimeout(() => ctx.startQuiz({ mode: 'treino', n: 5 }), 1500);
});
