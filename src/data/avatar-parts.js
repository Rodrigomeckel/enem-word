// Catálogo de partes do avatar. As peças da loja ficam em PREMIUM_ACCESSORIES (preço/descrição: data/shop-items.js).

export const SKIN_TONES = ['#ffdcb8', '#f1c27d', '#d9a066', '#b9794a', '#8d5524', '#5c3a21'];
export const HAIR_COLORS = ['#1b1b24', '#4a2f1b', '#8b5a2b', '#d6a354', '#e6dcc3', '#b5382f', '#3b6fd6', '#8b4cd6', '#ff7ab6'];
export const CLOTH_COLORS = ['#e94f4f', '#ff9f43', '#ffd23f', '#4fe3a1', '#3fb6ff', '#6c63ff', '#d96bff', '#f2f2f2', '#2b2b3a', '#7a7f8a'];

export const BODIES = [
  { id: 'masc', nome: 'Masculino' },
  { id: 'fem', nome: 'Feminino' },
];
export const HAIR_STYLES = [
  { id: 'curto', nome: 'Curto' },
  { id: 'longo', nome: 'Longo' },
  { id: 'cacheado', nome: 'Cacheado' },
  { id: 'crespo', nome: 'Crespo' },
  { id: 'liso', nome: 'Liso' },
  { id: 'rabo', nome: 'Rabo de cavalo' },
  { id: 'coque', nome: 'Coque' },
];
export const TOPS = [
  { id: 'camiseta', nome: 'Camiseta' },
  { id: 'camisa', nome: 'Camisa' },
  { id: 'moletom', nome: 'Moletom' },
  { id: 'jaqueta', nome: 'Jaqueta' },
];
export const BOTTOMS = [
  { id: 'calca', nome: 'Calça' },
  { id: 'shorts', nome: 'Shorts' },
  { id: 'saia', nome: 'Saia' },
];
export const ACCESSORIES = [
  { id: 'oculos', nome: 'Óculos' },
  { id: 'bone', nome: 'Boné' },
  { id: 'mochila', nome: 'Mochila' },
  { id: 'relogio', nome: 'Relógio' },
  { id: 'fones', nome: 'Fones' },
];

// Acessórios da LOJINHA (só aparecem no personagem de quem comprou; o servidor confere — ver supabase/04-loja.sql).
export const PREMIUM_ACCESSORIES = [
  { id: 'laco', nome: 'Laço' },
  { id: 'oculos_sol', nome: 'Óculos escuros' },
  { id: 'gravata', nome: 'Gravata borboleta' },
  { id: 'orelhas', nome: 'Orelhas de gatinho' },
  { id: 'aureola', nome: 'Auréola' },
  { id: 'capelo', nome: 'Capelo de formatura' },
  { id: 'capa', nome: 'Capa de herói' },
  { id: 'coroa', nome: 'Coroa' },
];
export const ALL_ACCESSORIES = [...ACCESSORIES, ...PREMIUM_ACCESSORIES];
export const isPremiumAccessory = (id) => PREMIUM_ACCESSORIES.some((a) => a.id === id);

export const DEFAULT_AVATAR = {
  body: 'masc',
  skin: 2,
  hair: 'curto',
  hairColor: 1,
  top: 'camiseta',
  topColor: 4,
  bottom: 'calca',
  bottomColor: 8,
  accColor: 0,
  accessories: [],
};

const idOf = (list) => list.map((x) => x.id);
const idx = (v, len, d) => (Number.isInteger(v) && v >= 0 && v < len ? v : d);
const oneOf = (v, list, d) => (idOf(list).includes(v) ? v : d);

/** Valida/normaliza qualquer objeto vindo do banco ou do usuário. */
export function sanitizeAvatar(a) {
  const src = a && typeof a === 'object' ? a : {};
  const d = DEFAULT_AVATAR;
  const accs = Array.isArray(src.accessories) ? src.accessories : [];
  return {
    body: oneOf(src.body, BODIES, d.body),
    skin: idx(src.skin, SKIN_TONES.length, d.skin),
    hair: oneOf(src.hair, HAIR_STYLES, d.hair),
    hairColor: idx(src.hairColor, HAIR_COLORS.length, d.hairColor),
    top: oneOf(src.top, TOPS, d.top),
    topColor: idx(src.topColor, CLOTH_COLORS.length, d.topColor),
    bottom: oneOf(src.bottom, BOTTOMS, d.bottom),
    bottomColor: idx(src.bottomColor, CLOTH_COLORS.length, d.bottomColor),
    accColor: idx(src.accColor, CLOTH_COLORS.length, d.accColor),
    accessories: [...new Set(accs.filter((x) => idOf(ALL_ACCESSORIES).includes(x)))],
  };
}

const rint = (rng, n) => Math.floor(rng() * n);
export function randomAvatar(rng = Math.random) {
  const body = rng() < 0.5 ? 'masc' : 'fem';
  const accessories = ACCESSORIES.filter(() => rng() < 0.2).map((x) => x.id);
  return sanitizeAvatar({
    body,
    skin: rint(rng, SKIN_TONES.length),
    hair: HAIR_STYLES[rint(rng, HAIR_STYLES.length)].id,
    hairColor: rint(rng, HAIR_COLORS.length),
    top: TOPS[rint(rng, TOPS.length)].id,
    topColor: rint(rng, CLOTH_COLORS.length),
    bottom: body === 'fem' && rng() < 0.4 ? 'saia' : BOTTOMS[rint(rng, 2)].id,
    bottomColor: rint(rng, CLOTH_COLORS.length),
    accColor: rint(rng, CLOTH_COLORS.length),
    accessories,
  });
}
