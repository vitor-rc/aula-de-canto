// Catálogo de exercícios de texto — textos longos moram aqui; na URL vai o exerciseId.
// Compatibilidade: IDs existentes são append-only. Para mudar o sentido de um exercício,
// crie um ID novo em vez de alterar o conteúdo que links antigos continuarão lendo.

export interface CatalogExercise {
  id: string;
  title: string;
  category: string;
  instruction: string;
  steps: string[];
  caution?: string;
}

export const CATALOG: CatalogExercise[] = [
  {
    id: 'respiracao-diafragmatica',
    title: 'Respiração diafragmática',
    category: 'Respiração',
    instruction: 'Inspire pelo nariz enchendo a barriga (não o peito) e solte o ar devagar, controlando a saída.',
    steps: [
      'Mão na barriga: ela empurra para fora quando você inspira.',
      'Inspire contando até 4, sem levantar os ombros.',
      'Solte o ar com um "ssss" constante por mais 4–6 tempos.',
    ],
    caution: 'Se der tontura, pare e volte a respirar normalmente.',
  },
  {
    id: 'laxvox',
    title: 'LaxVox (tubo de ressonância)',
    category: 'Vibração / aquecimento',
    instruction: 'Bolhas pelo tubo: sopre na água fazendo o som vibrar nos lábios, sem forçar a garganta.',
    steps: [
      'Encha um copo com água até a metade e coloque o tubo LaxVox.',
      'Sopre de forma constante até os lábios vibrarem nas bolhas.',
      'Cante vogais simples ("u", "o") através do tubo, do grave ao agudo.',
      'Mantenha o pescoço solto e o som fácil — vibração, não força.',
    ],
  },
  {
    id: 'vibracao-labios-texto',
    title: 'Vibração de lábios com texto',
    category: 'Vibração',
    instruction: 'Junte os lábios e deixe o ar fazê-los vibrar ("brrr"), deslizando a voz do grave ao agudo sem travar a mandíbula.',
    steps: [
      'Lábios soltos, bochechas relaxadas.',
      'Suba e desça a voz como uma sirene, sem volume alto.',
      'Se travar, volte para notas mais confortáveis.',
    ],
  },
  {
    id: 'diccao-articulacao',
    title: 'Dicção e articulação',
    category: 'Dicção',
    instruction: 'Fale os trava-línguas exagerando a articulação de consoantes, começando devagar.',
    steps: [
      '"O rato roeu a roupa do rei de Roma" — repita 5 vezes, cada vez mais rápido.',
      '"Três pratos de trigo para três tigres tristes".',
      'Intercale vogais abertas: "a-é-i-ó-u" com a boca bem aberta.',
    ],
  },
  {
    id: 'rotacao-lingua',
    title: 'Rotação e mobilidade de língua',
    category: 'Dicção',
    instruction: 'Gire a língua dentro da boca, encostando nos dentes em volta, nos dois sentidos.',
    steps: [
      '10 voltas em um sentido, 10 no outro, sem forçar.',
      'Toque a ponta da língua alternadamente no céu da boca e atrás dos dentes de baixo.',
      'Termine com "tla-tle-tli-tló-tlu" bem articulado.',
    ],
  },
  {
    id: 'hum-resonancia',
    title: 'Hum / zumbido (buzz)',
    category: 'Aquecimento',
    instruction: 'Feche a boca e faça um "mmm" sentindo a vibração no rosto, altura confortável.',
    steps: [
      'Nota média e confortável, volume baixo.',
      'Suba meio tom a cada repetição dentro da sua extensão.',
      'Abra para "ma-ma-ma" mantendo a mesma facilidade.',
    ],
  },
];

export function catalogById(id?: string): CatalogExercise | undefined {
  return id ? CATALOG.find((c) => c.id === id) : undefined;
}
