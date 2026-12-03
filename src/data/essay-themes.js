// Temas de redação. Os "oficiais" são temas de provas anteriores do ENEM (confira no portal do Inep);
// os de treino foram criados para este jogo. Os textos motivadores NÃO estão incluídos.

export const ESSAY_THEMES = [
  { ano: 2024, tipo: 'oficial', tema: 'Desafios para a valorização da herança africana no Brasil' },
  { ano: 2023, tipo: 'oficial', tema: 'Desafios para o enfrentamento da invisibilidade do trabalho de cuidado realizado pela mulher no Brasil' },
  { ano: 2022, tipo: 'oficial', tema: 'Desafios para a valorização de comunidades e povos tradicionais no Brasil' },
  { ano: 2021, tipo: 'oficial', tema: 'Invisibilidade e registro civil: garantia de acesso à cidadania no Brasil' },
  { ano: 2020, tipo: 'oficial', tema: 'O estigma associado às doenças mentais na sociedade brasileira' },
  { ano: 2019, tipo: 'oficial', tema: 'Democratização do acesso ao cinema no Brasil' },
  { ano: 2018, tipo: 'oficial', tema: 'Manipulação do comportamento do usuário pelo controle de dados na internet' },
  { ano: 2017, tipo: 'oficial', tema: 'Desafios para a formação educacional de surdos no Brasil' },
  { ano: 2016, tipo: 'oficial', tema: 'Caminhos para combater a intolerância religiosa no Brasil' },
  { ano: 2015, tipo: 'oficial', tema: 'A persistência da violência contra a mulher na sociedade brasileira' },
  { ano: 2014, tipo: 'oficial', tema: 'Publicidade infantil em questão no Brasil' },
  { ano: null, tipo: 'treino', tema: 'Os impactos das redes sociais na saúde mental dos jovens brasileiros' },
  { ano: null, tipo: 'treino', tema: 'Desafios para a redução do desperdício de alimentos no Brasil' },
  { ano: null, tipo: 'treino', tema: 'Caminhos para ampliar o acesso à educação financeira no Brasil' },
  { ano: null, tipo: 'treino', tema: 'A preservação dos biomas brasileiros diante das mudanças climáticas' },
];

export const ESSAY_INSTRUCTIONS = [
  'Texto dissertativo-argumentativo em norma culta da língua portuguesa.',
  'Defenda um ponto de vista com argumentos e repertório sociocultural.',
  'Termine com proposta de intervenção: agente, ação, meio, finalidade e detalhamento — respeitando os direitos humanos.',
];

export const randomTheme = (not, rng = Math.random) => {
  const pool = ESSAY_THEMES.filter((t) => t.tema !== not);
  return pool[Math.floor(rng() * pool.length)];
};
