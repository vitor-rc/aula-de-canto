// Matemática musical pura do vocalize — sem React, sem WebAudio. Testável isolada.

export type RangeMode = 'base' | 'sounding';

export interface ExpandOptions {
  pattern: number[]; // offsets em semitons
  lowMidi: number;
  highMidi: number;
  stepSemitones: number;
  direction: 'asc' | 'asc-desc';
  /** Ausente = 'base', para preservar o significado dos links v1 antigos. */
  rangeMode?: RangeMode;
}

export interface NoteRange {
  low: number;
  high: number;
}

export const MAX_NOTES = 600;

function patternOffsets(pattern: number[]): { min: number; max: number } {
  // O editor pode passar por um estado vazio enquanto o professor monta o padrão.
  if (pattern.length === 0) return { min: 0, max: 0 };
  return { min: Math.min(...pattern), max: Math.max(...pattern) };
}

/**
 * Limites das notas-base das voltas. Em 'sounding', desloca as bases para que
 * todas as notas do padrão caibam na extensão absoluta escolhida pelo professor.
 */
export function getBaseRange(opts: ExpandOptions): NoteRange {
  if (opts.rangeMode !== 'sounding') return { low: opts.lowMidi, high: opts.highMidi };
  const { min, max } = patternOffsets(opts.pattern);
  return { low: opts.lowMidi - min, high: opts.highMidi - max };
}

/** Extensão real que será cantada, depois de aplicar os offsets do padrão. */
export function getSoundingRange(opts: ExpandOptions): NoteRange {
  const bases = getBaseRange(opts);
  const { min, max } = patternOffsets(opts.pattern);
  return { low: bases.low + min, high: bases.high + max };
}

/**
 * Expande o padrão para a sequência completa de notas MIDI:
 * uma volta por nota-base; em 'asc-desc', volta descendo sem repetir a base do topo.
 * O topo configurado é incluído mesmo quando o passo não cai exatamente nele.
 */
export function expandPattern(opts: ExpandOptions): number[] {
  const { pattern, lowMidi, highMidi, stepSemitones, direction } = opts;
  if (pattern.length < 2) throw new Error('Padrão precisa de pelo menos 2 notas.');
  if (!Number.isInteger(stepSemitones) || stepSemitones < 1) throw new Error('Passo deve ser de pelo menos 1 semitom.');
  if (highMidi <= lowMidi) throw new Error('Extensão inválida: o agudo precisa ser maior que o grave.');

  const baseRange = getBaseRange(opts);
  if (baseRange.high < baseRange.low) {
    throw new Error('A extensão não comporta esse padrão. Aumente a distância entre o grave e o agudo.');
  }

  const basesAsc: number[] = [];
  for (let b = baseRange.low; b <= baseRange.high; b += stepSemitones) basesAsc.push(b);
  if (basesAsc[basesAsc.length - 1] !== baseRange.high) basesAsc.push(baseRange.high);

  const bases = direction === 'asc-desc'
    ? [...basesAsc, ...basesAsc.slice(0, -1).reverse()]
    : basesAsc;

  const notes: number[] = [];
  for (const base of bases) {
    for (const off of pattern) {
      notes.push(base + off);
      if (notes.length > MAX_NOTES) throw new Error('Extensão longa demais para um exercício — reduza a extensão ou o padrão.');
    }
  }
  return notes;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Duração de cada nota em segundos, a partir do BPM. beatsPerNote=1 → 1 tempo por nota. */
export function noteDurationSeconds(bpm: number, beatsPerNote = 1): number {
  if (bpm < 30 || bpm > 240) throw new Error('BPM fora do intervalo permitido (30–240).');
  return (60 / bpm) * beatsPerNote;
}

/** Duração incluindo a contagem preparatória, que sempre usa um tempo por clique. */
export function totalDurationSeconds(noteCount: number, bpm: number, beatsPerNote = 1, countInBeats = 0): number {
  return noteCount * noteDurationSeconds(bpm, beatsPerNote) + countInBeats * noteDurationSeconds(bpm, 1);
}
