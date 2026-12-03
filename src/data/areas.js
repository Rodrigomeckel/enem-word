// Áreas do conhecimento do ENEM e matérias usadas no banco de questões.

export const AREAS = [
  {
    id: 'Linguagens',
    nome: 'Linguagens',
    icone: '📝',
    cor: '#8b7bff',
    sala: 'Sala de Linguagens',
    materias: ['Português', 'Literatura', 'Inglês', 'Espanhol', 'Linguagens'],
  },
  {
    id: 'Humanas',
    nome: 'Ciências Humanas',
    icone: '🌎',
    cor: '#ff9f43',
    sala: 'Sala de Humanas',
    materias: ['História', 'Geografia', 'Filosofia', 'Sociologia', 'Ciências Humanas'],
  },
  {
    id: 'Matemática',
    nome: 'Matemática',
    icone: '🧮',
    cor: '#4fe3a1',
    sala: 'Sala de Matemática',
    materias: ['Funções', 'Porcentagem', 'Proporcionalidade', 'Estatística', 'Probabilidade', 'Geometria', 'Matemática'],
  },
  {
    id: 'Natureza',
    nome: 'Ciências da Natureza',
    icone: '🧪',
    cor: '#3fb6ff',
    sala: 'Laboratório',
    materias: ['Biologia', 'Física', 'Química', 'Ciências da Natureza'],
  },
];

export const AREA_IDS = AREAS.map((a) => a.id);
export const areaById = (id) => AREAS.find((a) => a.id === id);
export const DIFICULDADES = ['Fácil', 'Média', 'Difícil', 'Não classificada'];
export const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export const TIPO_LABEL = {
  oficial: 'Questão oficial',
  treino: 'Questão criada para treinamento',
};
