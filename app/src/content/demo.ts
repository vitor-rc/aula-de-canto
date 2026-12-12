import { DEFAULT_COUNT_IN_BEATS, type Lesson } from '../domain/lesson';

/** Lição de exemplo (botão "ver exemplo" e rascunho inicial do editor). */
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
      pattern: [0, 2, 4, 2, 0],
      lowMidi: 48, // nota cantada mais grave: Dó2 (BR)
      highMidi: 60, // nota cantada mais aguda: Dó3 (BR); a última base será Sol#2 (56)
      rangeMode: 'sounding',
      stepSemitones: 1,
      bpm: 72,
      beatsPerNote: 1,
      countInBeats: DEFAULT_COUNT_IN_BEATS,
      direction: 'asc-desc',
    },
    {
      type: 'vocalize',
      id: 'demo-voc-2',
      title: 'Vocalize na vogal U',
      exercise: 'vogal U, suave',
      pattern: [0, 4, 7, 12, 7, 4, 0],
      lowMidi: 50, // primeira base: Ré2 (BR)
      highMidi: 62, // última base: Ré3 (BR); com a oitava do padrão, soa até Ré4 (74)
      rangeMode: 'base',
      stepSemitones: 1,
      bpm: 60,
      beatsPerNote: 1,
      countInBeats: DEFAULT_COUNT_IN_BEATS,
      direction: 'asc',
    },
  ],
};
