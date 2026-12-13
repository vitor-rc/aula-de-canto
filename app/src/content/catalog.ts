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
    category: 'Respiração / apoio',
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
    category: 'Vibração / ressonância',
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
    category: 'Vibração / ressonância',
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
  {
    id: 'aquecimento-corporal-vocal',
    title: 'Aquecimento corporal e facial',
    category: 'Aquecimento',
    instruction: 'Solte ombros, pescoço, mandíbula e língua com movimentos lentos antes de emitir som.',
    steps: [
      'Rotacione os ombros para trás 5 vezes e incline a cabeça devagar para cada lado.',
      'Massageie a mandíbula e abra e feche a boca sem estalar.',
      'Estique a língua para fora e para baixo por 3 segundos, 3 vezes.',
      'Espreguice os braços para cima e solte o ar num suspiro audível.',
    ],
    caution: 'Não faça círculos completos com o pescoço nem force a mandíbula; com dor cervical ou de ATM, faça só o que for confortável.',
  },
  {
    id: 'sirene-vogal',
    title: 'Sirene em vogal (glissando)',
    category: 'Aquecimento',
    instruction: 'Deslize a voz do grave ao agudo confortável e volte numa vogal ("u" ou "o"), sem quebrar o som.',
    steps: [
      'Comece na nota mais confortável, em volume leve.',
      'Suba em glissando até o agudo confortável e desça sem parar o ar.',
      'Mantenha a garganta aberta e a mandíbula relaxada.',
      'Repita em "u", "o" e "a", sem chegar ao extremo da extensão.',
    ],
    caution: 'Não force o topo: o objetivo é continuidade e suavidade, não altura.',
  },
  {
    id: 'sibilantes-staccato-acento',
    title: 'Sibilantes em staccato (pulso abdominal)',
    category: 'Respiração / apoio',
    instruction: 'Emita "sh", "s" e "f" em pulsos curtos e ritmados, mantendo o abdômen macio e responsivo.',
    steps: [
      'Inspire pelo nariz sem levantar os ombros.',
      'Faça 4 pulsos curtos de "sh" numa única expiração, com pausas iguais.',
      'Alterne "s" e "f" mantendo o mesmo pulso, sem empurrar a garganta.',
      'Descanse e repita 3 séries, renovando o ar em silêncio entre elas.',
    ],
    caution: 'Não contraia a barriga com força nem prenda a respiração; se sentir tontura, pare e respire normalmente.',
  },
  {
    id: 'appoggio-suspensao-ar',
    title: 'Suspensão de ar com apoio (appoggio)',
    category: 'Respiração / apoio',
    instruction: 'Inspire em 4 tempos, mantenha as costelas abertas por 4 tempos sem fechar a garganta e solte o ar em 4 num "sss" fino.',
    steps: [
      'Inspire pelo nariz em 4 tempos, sem encher além do confortável.',
      'Mantenha a expansão das costelas por 4 tempos, com a garganta aberta como se fosse falar.',
      'Solte o ar em 4 tempos num "sss" constante, deixando a barriga voltar só no fim.',
      'Repita 3 ciclos e só aumente para 6 tempos quando ficar fácil.',
    ],
    caution: 'Suspender não é prender o ar com força: se houver pressão no peito, tontura ou trava na garganta, volte à respiração normal. Com pressão alta ou glaucoma, pule a suspensão.',
  },
  {
    id: 'fricativa-sonora-legato',
    title: 'Frase cantada em fricativa sonora',
    category: 'Respiração / apoio',
    instruction: 'Cante a melodia de uma frase em "vvv" ou "zzz", mantendo o ar contínuo, e depois repita com a letra.',
    steps: [
      'Escolha uma frase curta da música que está estudando.',
      'Cante a melodia em "v" ou "z" contínuo, sem parar o ar entre as notas.',
      'Mantenha lábios, língua e mandíbula soltos; sinta o zumbido à frente.',
      'Repita com a letra, buscando o mesmo fluxo e a mesma facilidade.',
    ],
    caution: 'Se a voz ficar seca ou rouca, pare; não aperte os dentes nem force o volume.',
  },
  {
    id: 'ng-sirene-ressonancia',
    title: 'Sirene em NG (ressonância nasal)',
    category: 'Vibração / ressonância',
    instruction: 'Faça um "ng" contínuo e deslize a voz para cima e para baixo, sentindo a vibração no nariz e no rosto.',
    steps: [
      'Boca entreaberta, língua no fundo do céu da boca, como no fim de "sing".',
      'Deslize do grave ao agudo confortável e volte, sem pressa.',
      'Mantenha o som contínuo, sem degraus e em volume médio-baixo.',
      'Abra para "nga" ou "ma" mantendo a mesma vibração à frente.',
    ],
    caution: 'Se estiver congestionado, o som fica abafado: prefira o hum ou espere o nariz melhorar; não force a nasalidade.',
  },
  {
    id: 'canudo-fonacao',
    title: 'Fonação em canudo (straw)',
    category: 'Vibração / ressonância',
    instruction: 'Cante vogais através de um canudo de diâmetro médio (5–6 mm), vedando os lábios ao redor dele. [Requer canudo]',
    steps: [
      'Use um canudo limpo de suco, de 5–6 mm; evite canudo muito fino no começo.',
      'Cante um "u" contínuo e suave, sem deixar o ar escapar pelos cantos da boca.',
      'Faça glissandos de 3–5 notas e depois uma melodia simples.',
      'Retire o canudo e cante uma vogal mantendo a mesma facilidade.',
    ],
    caution: 'Não morda o canudo nem force o volume; se sentir tontura ou aperto na garganta, pare.',
  },
  {
    id: 'ressonancia-frase-ng',
    title: 'Frase da música em NG (transferência)',
    category: 'Vibração / ressonância',
    instruction: 'Cante a letra de uma frase apenas sobre um "ng" contínuo, articulando com a boca fechada, e depois repita com a letra.',
    steps: [
      'Escolha uma frase curta da música.',
      'Sobre um "ng" contínuo, articule as palavras só com o movimento da boca, sem falar.',
      'Cante a frase com a letra, procurando a mesma vibração à frente.',
      'Se perder o foco, volte ao "ng" por uma repetição.',
    ],
    caution: 'Não aperte o nariz nem a garganta; se o som ficar abafado ou apertado, reduza e volte ao hum.',
  },
  {
    id: 'escala-cinco-notas',
    title: 'Escala de cinco notas (1-2-3-4-5-4-3-2-1)',
    category: 'Extensão / agilidade',
    instruction: 'Cante 1-2-3-4-5-4-3-2-1 em "ma" ou "no", subindo meio tom a cada repetição.',
    steps: [
      'Comece numa nota confortável e cante devagar, nota por nota.',
      'Ligue as notas sem parar o ar e mantenha o volume igual.',
      'Suba meio tom e repita até o limite confortável.',
      'Desça de volta se o som ficar pesado ou a garganta apertar.',
    ],
    caution: 'Pare antes do extremo; não empurre o peito para alcançar o agudo.',
  },
  {
    id: 'arpejo-maior-13531',
    title: 'Arpejo maior (1-3-5-3-1)',
    category: 'Extensão / agilidade',
    instruction: 'Cante 1-3-5-3-1 em "o" ou "i", com cada nota clara e o ar contínuo.',
    steps: [
      'Comece devagar, marcando bem cada nota.',
      'Faça o arpejo subindo e descendo sem interromper o ar.',
      'Repita meio tom acima, dentro da região confortável.',
      'Troque a vogal se alguma ficar apertada.',
    ],
    caution: 'Mantenha o volume médio; se a mandíbula apertar, diminua a velocidade.',
  },
  {
    id: 'staccato-pulso-abdominal',
    title: 'Staccato com pulso abdominal',
    category: 'Extensão / agilidade',
    instruction: 'Cante notas curtas e separadas em "ha-ha-ha" (5-3-1), com pulsos leves do abdômen e sem ataque duro.',
    steps: [
      'Ria baixinho "ha-ha-ha" com a mão na barriga para sentir o pulso.',
      'Cante 5-3-1 em staccato, uma nota por pulso.',
      'Mantenha a garganta solta e o volume moderado.',
      'Repita meio tom acima, devagar, sem acelerar antes de ficar limpo.',
    ],
    caution: 'Não faça ataque com a garganta nem grite; o pulso é leve e vem do abdômen.',
  },
  {
    id: 'messa-di-voce',
    title: 'Messa di voce (crescendo e diminuendo)',
    category: 'Afinação / dinâmica',
    instruction: 'Numa nota confortável, comece pianíssimo, cresça até um forte confortável e volte ao pianíssimo, sem mudar a altura.',
    steps: [
      'Escolha uma nota no meio da extensão, depois de aquecer.',
      'Comece bem suave, mas com som apoiado.',
      'Cresça devagar até um forte confortável, sem gritar.',
      'Diminua na mesma velocidade, ouvindo a nota não subir nem cair.',
    ],
    caution: 'Faça só depois de aquecer, no registro médio, por 3–5 minutos; se a nota subir no crescendo ou a garganta apertar, pare.',
  },
  {
    id: 'afinacao-drone',
    title: 'Afinação com nota pedal (drone)',
    category: 'Afinação',
    instruction: 'Toque uma nota pedal contínua e cante a mesma nota, ajustando até as ondulações desaparecerem. [Requer app ou instrumento]',
    steps: [
      'Toque um drone confortável, mais baixo que a sua voz.',
      'Cante a mesma nota em "u" ou "o", bem suave.',
      'Ouça as batidas e ajuste para cima ou para baixo até elas pararem.',
      'Depois cante a quinta acima e volte à nota do drone.',
    ],
    caution: 'Mantenha o drone mais baixo que a voz e os fones em volume moderado; pare se a voz cansar.',
  },
  {
    id: 'legato-frase-vogal',
    title: 'Frase inteira em uma vogal',
    category: 'Afinação / legato',
    instruction: 'Cante a melodia de uma frase inteira numa única vogal ("a" ou "o"), ligando as notas sem parar o ar.',
    steps: [
      'Escolha uma frase curta que você já conhece.',
      'Cante só na vogal, devagar, ouvindo cada nota.',
      'Ligue uma nota na outra, sem reapoiar o ar a cada nota.',
      'Repita com a letra, mantendo a mesma linha.',
    ],
    caution: 'Se faltar ar, divida a frase em duas; não corte o som no meio para respirar.',
  },
  {
    id: 'pares-vogais-portugues',
    title: 'Pares de vogais do português (é/ê, ó/ô)',
    category: 'Dicção',
    instruction: 'Alterne palavras que só mudam pela abertura da vogal (avó/avô, pode/pôde) exagerando a diferença.',
    steps: [
      'Fale devagar os pares "avó/avô", "pode/pôde" e "jogo (o)/jogo (eu)".',
      'Cante cada par numa mesma nota, mantendo a diferença de timbre.',
      'Exagere a abertura da boca e depois volte ao normal.',
      'Leve os pares para a letra da música que está estudando.',
    ],
    caution: 'A diferença vem da língua e dos lábios, não da mandíbula; se doer a ATM, reduza a abertura.',
  },
  {
    id: 'leitura-sobrearticulada',
    title: 'Leitura sobrearticulada da letra',
    category: 'Dicção',
    instruction: 'Fale a letra da música no ritmo, exagerando consoantes e vogais, e só depois cante.',
    steps: [
      'Leia a letra em voz alta, devagar, marcando cada consoante.',
      'Repita no ritmo da música, ainda falando.',
      'Cante a frase mantendo cerca de 70% do exagero.',
      'Volte ao normal e compare a clareza.',
    ],
    caution: 'Articule com a língua e os lábios, sem apertar a mandíbula; se doer a ATM, reduza o exagero.',
  },
];

export function catalogById(id?: string): CatalogExercise | undefined {
  return id ? CATALOG.find((c) => c.id === id) : undefined;
}
