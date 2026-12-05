// Lojinha: compre acessórios para o personagem com as moedas ganhas estudando.
// O preço, o saldo e a posse são decididos pelo backend (no modo online, pelo servidor: supabase/04-loja.sql).
import { h } from './dom.js';
import { modal, toast, confirmDialog } from './ui.js';
import { avatarView } from './avatar-view.js';
import { store } from '../store.js';
import { getBackend } from '../services/backend.js';
import { buyShopItem, saveAvatar } from '../services/session.js';
import { sfx } from '../services/sfx.js';
import { SHOP_CATEGORIES } from '../data/shop-items.js';
import { fmtNum } from '../utils/format.js';

export async function openShop() {
  const body = h('div', { class: 'shop' }, h('p', { class: 'pl-empty' }, 'Abrindo a vitrine…'));
  let unsub = null;
  const m = modal({ title: '🛍️ Lojinha', wide: true, body, onClose: () => unsub?.() });

  let items;
  try {
    items = await getBackend().listShop();
  } catch (err) {
    body.replaceChildren(h('p', { class: 'pl-empty' }, `Não consegui abrir a vitrine: ${err.message}`));
    return m;
  }
  if (!items.length) { body.replaceChildren(h('p', { class: 'pl-empty' }, 'A vitrine está vazia por enquanto. Volte logo! 🛍️')); return m; }

  const profile = () => store.state.profile;
  const owns = (it) => (profile().inventory || []).includes(it.id);
  const wears = (it) => profile().avatar.accessories.includes(it.acc);

  const run = async (btn, fn) => {
    if (btn.disabled) return;
    btn.disabled = true;
    try { await fn(); } catch (err) { toast(err.message || 'Algo deu errado.', 4500, 'bad'); } finally { btn.disabled = false; }
  };
  const action = (label, cls, fn) => { const b = h('button', { class: `btn btn-sm ${cls}`, type: 'button' }, label); b.addEventListener('click', () => run(b, fn)); return b; };

  async function toggleWear(it) {
    const a = profile().avatar;
    const accessories = wears(it) ? a.accessories.filter((x) => x !== it.acc) : [...a.accessories, it.acc];
    await saveAvatar({ ...a, accessories });
    sfx.reward();
  }

  async function buy(it) {
    const left = profile().coins - it.preco;
    const yes = await confirmDialog({ title: `Comprar ${it.nome}?`, message: `Custa 🪙 ${fmtNum(it.preco)} moedas. Você ficará com 🪙 ${fmtNum(left)}.`, yes: 'Comprar' });
    if (!yes) return;
    await buyShopItem(it.id);
    sfx.reward();
    toast(`🎉 Você comprou: ${it.nome}! Toque em "Vestir" para usar.`, 5000, 'good');
  }

  function card(it) {
    const p = profile();
    const accessories = p.avatar.accessories.includes(it.acc) ? p.avatar.accessories : [...p.avatar.accessories, it.acc];
    const preview = avatarView({ ...p.avatar, accessories }, { scale: 4, animate: false, label: `Prévia: ${it.nome}` });
    let act;
    if (owns(it)) act = wears(it) ? action('Tirar', 'btn-ghost', () => toggleWear(it)) : action('Vestir', 'btn-mint', () => toggleWear(it));
    else if (p.coins >= it.preco) act = action(`Comprar · 🪙 ${fmtNum(it.preco)}`, 'btn-yellow', () => buy(it));
    else { act = h('button', { class: 'btn btn-sm btn-ghost', type: 'button', disabled: true }, `Faltam 🪙 ${fmtNum(it.preco - p.coins)}`); }
    return h('article', { class: `shop-card${owns(it) ? ' owned' : ''}` },
      h('div', { class: 'shop-prev' }, preview.el),
      h('div', { class: 'shop-info' },
        h('h4', null, `${it.icon} ${it.nome}`),
        h('p', { class: 'pl-note' }, it.desc),
        h('div', { class: 'shop-buy' },
          owns(it) ? h('span', { class: 'shop-tag' }, wears(it) ? '✓ Vestindo' : '✓ Comprado') : h('span', { class: 'shop-price' }, `🪙 ${fmtNum(it.preco)}`),
          act)));
  }

  function render() {
    const p = profile();
    const cats = [...SHOP_CATEGORIES, ...[...new Set(items.map((i) => i.categoria))].filter((c) => !SHOP_CATEGORIES.some(([id]) => id === c)).map((c) => [c, 'Outros'])];
    body.replaceChildren(
      h('div', { class: 'shop-head' },
        h('div', { class: 'shop-bal' }, h('span', null, 'Seu saldo'), h('b', { class: 'coin' }, `🪙 ${fmtNum(p.coins)}`)),
        h('p', { class: 'pl-note' }, 'Ganhe moedas estudando: acertar vale 🪙 5, errar vale 🪙 1 e um simulado completo dá +🪙 25.')),
      ...cats.map(([id, label]) => {
        const list = items.filter((i) => i.categoria === id);
        return list.length ? h('section', null, h('h3', { class: 'pl-h' }, label), h('div', { class: 'shop-grid' }, list.map(card))) : null;
      }).filter(Boolean));
  }

  unsub = store.subscribe(() => render()); // moedas, inventário e visual mudam ao comprar/vestir
  render();
  return m;
}
