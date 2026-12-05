// NPCs: diálogos e ações. Ações usam o mesmo vocabulário dos objetos (ver game/actions.js).

export const NPCS = {
  professora: {
    name: 'Profa. Helena',
    avatar: { body: 'fem', skin: 3, hair: 'coque', hairColor: 0, top: 'camisa', topColor: 7, bottom: 'saia', bottomColor: 8, accColor: 0, accessories: ['oculos'] },
    lines: ['Olá! Quer fazer um desafio de Matemática?'],
    options: [
      { label: 'Bora! (10 questões)', action: { id: 'quiz.start', params: { mode: 'treino', area: 'Matemática', n: 10 } } },
      { label: 'Agora não' },
    ],
    chatter: ['Função afim: y = ax + b.', 'Errar faz parte de aprender.', 'Treinar um pouco por dia vence maratona.'],
  },
  bibliotecaria: {
    name: 'Dona Clara',
    avatar: { body: 'fem', skin: 1, hair: 'longo', hairColor: 4, top: 'moletom', topColor: 5, bottom: 'calca', bottomColor: 8, accColor: 0, accessories: ['oculos'] },
    lines: ['Encontrei alguns conteúdos que podem ajudar nos seus estudos.'],
    options: [
      { label: 'Ver recomendação', action: { id: 'quiz.recommended' } },
      { label: 'Dica de estudo', action: { id: 'tip.show' } },
      { label: 'Obrigado!' },
    ],
    chatter: ['Silêncio na biblioteca! 🤫', 'Revisar no dia seguinte fixa melhor.'],
  },
  revisor: {
    name: 'Prof. Caio',
    avatar: { body: 'masc', skin: 2, hair: 'curto', hairColor: 3, top: 'camisa', topColor: 2, bottom: 'calca', bottomColor: 8, accColor: 1, accessories: ['oculos'] },
    lines: ['Bem-vindo à Sala de Redação! Escreva ou envie sua redação e eu aponto os erros de norma culta.'],
    options: [
      { label: 'Escrever redação', action: { id: 'nav', params: { to: '/essay' } } },
      { label: 'Dica de estudo', action: { id: 'tip.show' } },
      { label: 'Depois' },
    ],
    chatter: ['Releia em voz alta: o ouvido acha vírgulas.', 'Proposta de intervenção: agente, ação, meio, finalidade e detalhamento.', 'Repertório bom é aquele que dialoga com o tema.'],
  },
  lojista: {
    name: 'Dona Lia',
    avatar: { body: 'fem', skin: 2, hair: 'cacheado', hairColor: 5, top: 'camisa', topColor: 6, bottom: 'saia', bottomColor: 2, accColor: 5, accessories: ['laco'] },
    lines: ['Bem-vindo à Lojinha! Aqui você troca as moedas que ganha estudando por acessórios para o seu personagem.'],
    options: [
      { label: 'Ver a vitrine 🛍️', action: { id: 'shop.open' } },
      { label: 'Como ganho moedas?', action: { id: 'toast', params: { msg: '🪙 Acertar uma questão vale 5 moedas, errar vale 1, e completar um simulado dá +25. Estude para ganhar mais!' } } },
      { label: 'Só estou olhando' },
    ],
    chatter: ['Hoje a coroa está em destaque! 👑', 'Cada moeda conta: estude e volte aqui!', 'Quer ficar de capa? Combina com a cor dos acessórios.'],
  },
  treinador: {
    name: 'Coach Rafa',
    avatar: { body: 'masc', skin: 4, hair: 'curto', hairColor: 0, top: 'jaqueta', topColor: 0, bottom: 'calca', bottomColor: 8, accColor: 3, accessories: ['bone', 'relogio'] },
    lines: ['Você está pronto para o desafio de hoje?'],
    options: [
      { label: 'Simulado ENEM', action: { id: 'quiz.setup', params: { mode: 'enem' } } },
      { label: 'Treino rápido (5)', action: { id: 'quiz.start', params: { mode: 'treino', n: 5 } } },
      { label: 'Ainda não' },
    ],
    chatter: ['Consistência vence talento!', 'Cronômetro ligado, foco total.'],
  },
};

// Alunos ambiente (só conversam; dão vida ao pátio).
export const STUDENT_CHATTER = [
  'Será que cai Matemática hoje?',
  'Já fez seu simulado da semana?',
  'Ontem fiz 8 em 10 em Humanas!',
  'Preciso revisar Funções…',
  'Redação: tese, argumentos, proposta!',
  'Bora estudar na biblioteca?',
];

export const STUDY_TIPS = [
  'Resolva questões antigas: elas mostram o estilo da prova.',
  'Errou? Leia a explicação e anote o motivo do erro.',
  'Estudar 40 minutos e descansar 10 ajuda a manter o foco.',
  'Treine com cronômetro para ganhar ritmo de prova.',
  'Leia o enunciado inteiro antes de olhar as alternativas.',
  'Revise o conteúdo no dia seguinte, depois em uma semana.',
  'Alterne áreas: Matemática hoje, Humanas amanhã.',
];
