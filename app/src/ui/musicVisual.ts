// Geometria musical pura para a pauta/teclado. Sem React, sem WebAudio.
import { degreeLabel, formatNoteBR } from '../domain/lesson';

export const STAFF_SPACE = 10;
export const STAFF_BOTTOM = 130;
export const STAFF_TOP = STAFF_BOTTOM - STAFF_SPACE * 4;
export const STAFF_WIDTH = 460;
export const STAFF_HEIGHT = 210;

export type Clef = 'treble' | 'bass';

const NATURAL_LETTERS = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'] as const;
const LETTER_INDEX: Record<string, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const SHARP_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);
const CLEF_BOTTOM_LINE: Record<Clef, number> = {
  // E4 é a primeira linha da clave de sol; G2 é a primeira da clave de fá.
  treble: 4 * 7 + LETTER_INDEX.E,
  bass: 2 * 7 + LETTER_INDEX.G,
};

export const WHITE_KEY_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12] as const;
export const BLACK_KEY_OFFSETS = [1, 3, 6, 8, 10] as const;

export interface StaffPoint {
  y: number;
  step: number;
  letter: string;
  octave: number;
  accidental: '♯' | null;
}

export function staffPoint(
  midi: number,
  clef: Clef = 'treble',
  bottom = STAFF_BOTTOM,
  space = STAFF_SPACE,
): StaffPoint {
  const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
  const letter = NATURAL_LETTERS[pitchClass];
  const octave = Math.floor(Math.round(midi) / 12) - 1;
  const step = octave * 7 + LETTER_INDEX[letter] - CLEF_BOTTOM_LINE[clef];
  return {
    y: bottom - step * (space / 2),
    step,
    letter,
    octave,
    accidental: SHARP_PITCH_CLASSES.has(pitchClass) ? '♯' : null,
  };
}

/** Linhas suplementares necessárias para uma nota fora das cinco linhas. */
export function ledgerLines(
  midi: number,
  clef: Clef = 'treble',
  top = STAFF_TOP,
  bottom = STAFF_BOTTOM,
  space = STAFF_SPACE,
): number[] {
  const { y } = staffPoint(midi, clef, bottom, space);
  const lines: number[] = [];
  if (y < top) {
    for (let lineY = top - space; lineY >= y - 0.001; lineY -= space) lines.push(lineY);
  } else if (y > bottom) {
    for (let lineY = bottom + space; lineY <= y + 0.001; lineY += space) lines.push(lineY);
  }
  return lines;
}

/** Clave com menos linhas suplementares para o conjunto de notas do exercício. */
export function clefForNotes(notes: number[]): Clef {
  if (notes.length === 0) return 'treble';
  const unique = [...new Set(notes)];
  // Dó3 (60) em diante fica confortável na clave de sol; só usamos fá quando
  // o exercício realmente desce à região grave (Dó2–Dó3, por exemplo).
  if (Math.min(...unique) >= 55) return 'treble';
  let treble = 0;
  let bass = 0;
  for (const midi of unique) {
    treble += ledgerLines(midi, 'treble').length;
    bass += ledgerLines(midi, 'bass').length;
  }
  return treble <= bass ? 'treble' : 'bass';
}

export interface KeyboardStrip {
  /** C inicial da faixa (inclusive). */
  startMidi: number;
  /** C final da faixa (inclusive). */
  endMidi: number;
  whites: number[];
  blacks: number[];
}

const WHITE_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11]);

/**
 * Faixa de teclado que contém toda a extensão do exercício, alinhada em oitavas
 * C..C. O player mostra um viewport deslizante dessa faixa; no desktop/mobile o
 * aluno pode rolar horizontalmente e a reprodução acompanha a nota atual.
 */
export function keyboardStrip(lowMidi: number, highMidi: number, extraOctaves = 0): KeyboardStrip {
  const extra = Math.max(0, Math.trunc(extraOctaves)) * 12;
  const roundedLow = Math.round(lowMidi);
  const roundedHigh = Math.round(highMidi);
  const lowOctave = Math.floor(roundedLow / 12) * 12;
  const highOctave = Math.ceil(roundedHigh / 12) * 12;
  // As oitavas extras podem ser limitadas, mas nunca a extensão real da lição:
  // notas extremas precisam existir na faixa para o auto-follow e o destaque.
  const lessonLow = Math.min(lowOctave, roundedLow);
  const lessonHigh = Math.max(highOctave, roundedHigh);
  const startMidi = Math.max(0, lessonLow - extra);
  const endMidi = Math.min(127, lessonHigh + extra);
  const whites: number[] = [];
  const blacks: number[] = [];
  for (let midi = startMidi; midi <= endMidi; midi++) {
    const pitchClass = ((midi % 12) + 12) % 12;
    (WHITE_PITCH_CLASSES.has(pitchClass) ? whites : blacks).push(midi);
  }
  return { startMidi, endMidi, whites, blacks };
}

export function degreeForOffset(offset: number): string {
  return degreeLabel(offset);
}

export interface VoltaInfo {
  patternIndex: number;
  volta: number;
  totalVoltas: number;
  baseMidi: number;
}

/** Índice dentro de uma volta, base da volta atual e contagem de voltas. */
export function voltaInfo(notes: number[], pattern: number[], noteIndex: number): VoltaInfo {
  if (pattern.length === 0) {
    return { patternIndex: 0, volta: 1, totalVoltas: 0, baseMidi: notes[0] ?? 0 };
  }
  const safeIndex = Math.min(Math.max(noteIndex, 0), Math.max(notes.length - 1, 0));
  const patternIndex = safeIndex % pattern.length;
  const totalVoltas = Math.ceil(notes.length / pattern.length);
  return {
    patternIndex,
    volta: Math.floor(safeIndex / pattern.length) + 1,
    totalVoltas,
    baseMidi: (notes[safeIndex] ?? 0) - pattern[patternIndex],
  };
}

export function baseOfCurrentVolta(notes: number[], pattern: number[], noteIndex: number): number {
  return voltaInfo(notes, pattern, noteIndex).baseMidi;
}


export function exerciseMeta(
  lowMidi: number,
  highMidi: number,
  bpm: number,
  notesPerVolta: number,
  noteCount: number,
  durationSeconds: number,
): string {
  const perVolta = Math.max(1, Math.round(notesPerVolta));
  const voltas = Math.ceil(noteCount / perVolta);
  const notaLabel = perVolta === 1 ? 'nota/volta' : 'notas/volta';
  const voltaLabel = voltas === 1 ? 'volta' : 'voltas';
  return `${formatNoteBR(lowMidi)} → ${formatNoteBR(highMidi)} · ${bpm} BPM · ${perVolta} ${notaLabel} · ${voltas} ${voltaLabel} · ≈${Math.round(durationSeconds)} s`;
}
