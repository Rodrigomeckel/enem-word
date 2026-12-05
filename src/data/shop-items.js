// Catálogo da LOJINHA. Fonte única dos preços no modo local; no modo Supabase o servidor é a autoridade
// (supabase/04-loja.sql grava este mesmo catálogo em shop_items — um teste confere que os dois batem).
//
// Para criar um item novo: 1) desenhe a peça em game/avatar-renderer.js e registre o id em
// data/avatar-parts.js (PREMIUM_ACCESSORIES); 2) adicione-o aqui; 3) rode `npm run gen:loja` e execute o SQL gerado.
// Preços em moedas: acertar uma questão dá 5, errar dá 1, simulado completo dá +25.

export const SHOP_ITEMS = [
  { id: 'acc-laco', categoria: 'acessorio', nome: 'Laço', preco: 40, acc: 'laco', icon: '🎀', desc: 'Um toque fofo para o seu visual.' },
  { id: 'acc-oculos-sol', categoria: 'acessorio', nome: 'Óculos escuros', preco: 60, acc: 'oculos_sol', icon: '😎', desc: 'Para encarar a prova com estilo.' },
  { id: 'acc-gravata', categoria: 'acessorio', nome: 'Gravata borboleta', preco: 70, acc: 'gravata', icon: '👔', desc: 'Elegância de dia de simulado. Usa a cor dos acessórios.' },
  { id: 'acc-orelhas', categoria: 'acessorio', nome: 'Orelhas de gatinho', preco: 80, acc: 'orelhas', icon: '🐱', desc: 'Miau! Combina com a cor do seu cabelo.' },
  { id: 'acc-aureola', categoria: 'acessorio', nome: 'Auréola', preco: 120, acc: 'aureola', icon: '😇', desc: 'Para quem só acerta (ou quase).' },
  { id: 'acc-capelo', categoria: 'acessorio', nome: 'Capelo de formatura', preco: 150, acc: 'capelo', icon: '🎓', desc: 'O futuro formando já chegou.' },
  { id: 'acc-capa', categoria: 'acessorio', nome: 'Capa de herói', preco: 200, acc: 'capa', icon: '🦸', desc: 'Herói do ENEM. Usa a cor dos acessórios.' },
  { id: 'acc-coroa', categoria: 'acessorio', nome: 'Coroa', preco: 300, acc: 'coroa', icon: '👑', desc: 'Para quem reina no ranking.' },
];

export const SHOP_CATEGORIES = [['acessorio', 'Acessórios']];

export const shopItem = (id) => SHOP_ITEMS.find((i) => i.id === id) || null;
/** Item que libera o acessório `acc` (ou null se for um acessório gratuito). */
export const itemForAccessory = (acc) => SHOP_ITEMS.find((i) => i.acc === acc) || null;
