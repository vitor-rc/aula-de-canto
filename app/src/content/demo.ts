import { DEFAULT_COUNT_IN_BEATS, DEFAULT_VOLTA_GAP_BEATS, type Lesson } from '../domain/lesson';

/**
 * Lição de exemplo (botão "ver exemplo" e rascunho inicial do editor).
 * Mistura os padrões falados pelo Bruno com o exemplo cantado (1·3·5·3·1) e
 * uma variação com nota longa, para o professor ver os recursos novos.
 * O BPM 80 arredonda os ≈82 BPM medidos no exemplo cantado (doc 04).
 */
export const DEMO_LESSON: Lesson = {
  v: 1,
  title: 'Aquecimento — exemplo',
  student: 'Aluno(a)',
  blocks: [
    {
      type: 'text',
      id: 'demo-text-1',
      exerciseId: 'respiracao-diafragmatica',
      title: 'Respiração diafragmática',
      instruction: 'Antes de cantar: 6 respirações controladas.',
    },
    {
      type: 'vocalize',
      id: 'demo-voc-1',
      title: 'Vibração de lábios',
      exercise: 'vibração de lábios (brrr)',
      pattern: [0, 2, 4, 2, 0], // 1·2·3·2·1 falado no 17.02
      lowMidi: 48, // nota cantada mais grave: Dó2 (BR)
      highMidi: 60, // nota cantada mais aguda: Dó3 (BR); a última base será Sol#2 (56)
      rangeMode: 'sounding',
      stepSemitones: 1,
      bpm: 80,
      beatsPerNote: 1,
      voltaGapBeats: DEFAULT_VOLTA_GAP_BEATS,
      voltaGapChord: true,
      voltaGapChordHits: 2, // dois ataques: base anterior (curto) → próxima (longo)
      countInBeats: DEFAULT_COUNT_IN_BEATS,
      direction: 'asc-desc',
    },
    {
      type: 'vocalize',
      id: 'demo-voc-2',
      title: 'Arpejo de oitava',
      exercise: 'vibração de lábios (brrr)',
      pattern: [0, 4, 7, 12, 4, 7, 4, 0], // 1·3·5·8·3·5·3·1 falado no 17.02
      lowMidi: 50, // primeira base: Ré2 (BR)
      highMidi: 62, // última base: Ré3 (BR); com a oitava do padrão, soa até Ré4 (74)
      rangeMode: 'base',
      stepSemitones: 1,
      bpm: 80,
      beatsPerNote: 1,
      voltaGapBeats: DEFAULT_VOLTA_GAP_BEATS,
      voltaGapChord: true,
      voltaGapChordHits: 2,
      countInBeats: DEFAULT_COUNT_IN_BEATS,
      direction: 'asc',
    },
    {
      type: 'vocalize',
      id: 'demo-voc-3',
      title: 'Contagem 1·3·5·3·1',
      exercise: 'contagem (um, dois, três...)',
      pattern: [0, 4, 7, 4, 0], // o padrão cantado no 22.03.17
      lowMidi: 53, // Fá2 (BR) — extensão plausível para o exemplo
      highMidi: 65, // Fá3 (BR)
      rangeMode: 'sounding',
      stepSemitones: 1,
      bpm: 80,
      beatsPerNote: 1,
      voltaGapBeats: DEFAULT_VOLTA_GAP_BEATS,
      voltaGapChord: true,
      voltaGapChordHits: 2,
      countInBeats: DEFAULT_COUNT_IN_BEATS,
      direction: 'asc-desc',
    },
    {
      type: 'vocalize',
      id: 'demo-voc-4',
      title: 'Nota longa no topo',
      exercise: 'contagem (um, dois, três...)',
      pattern: [0, 4, 7, 12, 4, 7, 4, 0], // mesma volta, com o 8º grau sustentado
      lowMidi: 50,
      highMidi: 62,
      rangeMode: 'base',
      stepSemitones: 1,
      bpm: 80,
      beatsPerNote: 1,
      noteBeats: [1, 1, 1, 2, 1, 1, 1, 1], // 4ª nota (8º grau) com 2 tempos
      voltaGapBeats: 1, // passagem curta para não somar com a nota longa
      voltaGapChord: true,
      voltaGapChordHits: 2,
      countInBeats: DEFAULT_COUNT_IN_BEATS,
      direction: 'asc',
    },
  ],
};
