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
/** Maior distância (em semitons) aceita entre uma nota do padrão e a base da volta. */
export const MAX_PATTERN_OFFSET = 24;
/** Menor/maior duração de uma nota, em tempos, aceita pelo schema. */
export const MIN_NOTE_BEATS = 0.5;
export const MAX_NOTE_BEATS = 4;
/** Ganho relativo do acorde de passagem, para não competir com a melodia. */
export const BREATH_CHORD_GAIN = 0.34;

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

/**
 * Duração efetiva de cada nota do padrão. O schema guarda só o que foge da
 * duração global (`beatsPerNote`) para manter links antigos e curtos.
 */
export function getNoteBeats(opts: {
  pattern: number[];
  beatsPerNote: number;
  noteBeats?: number[];
}): number[] {
  return opts.pattern.map((_, index) => opts.noteBeats?.[index] ?? opts.beatsPerNote);
}

export interface PlaybackNoteEvent {
  kind: 'note';
  midi: number;
  beats: number;
  noteIndex: number;
  patternIndex: number;
  volta: number; // 1-based
}

export interface GapHitWindow {
  /** Deslocamento em tempos desde o início da passagem. */
  offsetBeats: number;
  /** Duração audível do ataque, em tempos. */
  durationBeats: number;
}

/**
 * Janelas dos ataques de acorde na passagem. Com dois ataques, o primeiro
 * ocupa 1/3 da passagem e o segundo 2/3 — o segundo dura o dobro do primeiro.
 */
export function gapHitWindows(gapBeats: number, hits: number): GapHitWindow[] {
  if (!(gapBeats > 0)) return [];
  if (hits === 2) {
    const firstSpan = gapBeats / 3;
    return [
      { offsetBeats: 0, durationBeats: firstSpan * 0.9 },
      { offsetBeats: firstSpan, durationBeats: firstSpan * 2 * 0.9 },
    ];
  }
  return [{ offsetBeats: 0, durationBeats: gapBeats * 0.92 }];
}

export interface PlaybackGapEvent {
  kind: 'gap';
  beats: number;
  /**
   * Acordes de cada ataque (MIDI); vazio = pausa em silêncio.
   * Um ataque sustenta a base da próxima volta; dois fazem a transição
   * base da volta que termina → base da próxima volta.
   */
  chords: number[][];
  afterNoteIndex: number;
  nextNoteIndex: number;
}

export type PlaybackEvent = PlaybackNoteEvent | PlaybackGapEvent;

export interface PlaybackPlan {
  events: PlaybackEvent[];
  notes: number[];
  totalBeats: number;
  voltaCount: number;
  noteBeats: number[];
}

export interface PlaybackPlanOptions {
  notes: number[];
  pattern: number[];
  noteBeats?: number[];
  /** Silêncio entre voltas, em tempos. */
  gapBeats?: number;
  /** Toca tríades de referência na passagem: uma na próxima base; duas na anterior e na próxima. */
  gapChord?: boolean;
  /** 1 = acorde sustentado (default/legado); 2 = dois ataques (anterior → próxima). */
  gapChordHits?: number;
}

/** Tríade maior (com oitava) sobre uma base: referência e respiração. */
export function breathChordMidis(baseMidi: number): number[] {
  return [0, 4, 7, 12]
    .map((interval) => baseMidi + interval)
    .filter((midi, index, all) => midi >= 0 && midi <= 127 && all.indexOf(midi) === index);
}

/**
 * Constrói a linha do tempo do exercício: notas com duração própria e uma
 * passagem (pausa e/ou acorde) entre voltas. Puro, sem WebAudio.
 */
export function buildPlaybackPlan(opts: PlaybackPlanOptions): PlaybackPlan {
  const { notes, pattern } = opts;
  if (pattern.length < 1) throw new Error('Padrão precisa de pelo menos 1 nota.');
  const noteBeats = getNoteBeats({
    pattern,
    beatsPerNote: 1,
    noteBeats: opts.noteBeats,
  });
  const gapBeats = Math.max(0, opts.gapBeats ?? 0);
  const gapChord = Boolean(opts.gapChord) && gapBeats > 0;
  const gapChordHits = gapChord ? (opts.gapChordHits === 2 ? 2 : 1) : 0;
  const events: PlaybackEvent[] = [];
  const voltaCount = Math.ceil(notes.length / pattern.length);
  let totalBeats = 0;

  for (let index = 0; index < notes.length; index++) {
    const patternIndex = index % pattern.length;
    const beats = noteBeats[patternIndex];
    if (!Number.isFinite(beats) || beats <= 0) throw new Error('Duração de nota inválida.');
    events.push({
      kind: 'note',
      midi: notes[index],
      beats,
      noteIndex: index,
      patternIndex,
      volta: Math.floor(index / pattern.length) + 1,
    });
    totalBeats += beats;

    const endOfVolta = patternIndex === pattern.length - 1;
    const hasNextVolta = index < notes.length - 1;
    if (endOfVolta && hasNextVolta && gapBeats > 0) {
      const voltaStart = index - pattern.length + 1;
      const previousBase = notes[voltaStart] - pattern[0];
      const nextBase = notes[index + 1] - pattern[0];
      const chords = gapChord
        ? gapChordHits === 2
          ? [breathChordMidis(previousBase), breathChordMidis(nextBase)]
          : [breathChordMidis(nextBase)]
        : [];
      events.push({
        kind: 'gap',
        beats: gapBeats,
        chords,
        afterNoteIndex: index,
        nextNoteIndex: index + 1,
      });
      totalBeats += gapBeats;
    }
  }

  return { events, notes, totalBeats, voltaCount, noteBeats };
}

export interface VocalizeBlockLike extends ExpandOptions {
  beatsPerNote: number;
  noteBeats?: number[];
  voltaGapBeats?: number;
  voltaGapChord?: boolean;
  voltaGapChordHits?: number;
}

/** Expande um bloco de vocalize direto para a linha do tempo tocada. */
export function expandBlockPlan(block: VocalizeBlockLike): PlaybackPlan {
  return buildPlaybackPlan({
    notes: expandPattern(block),
    pattern: block.pattern,
    noteBeats: getNoteBeats(block),
    gapBeats: block.voltaGapBeats ?? 0,
    gapChord: block.voltaGapChord ?? false,
    gapChordHits: block.voltaGapChordHits ?? 1,
  });
}

/** Duração total da linha do tempo, incluindo passagens e contagem preparatória. */
export function planDurationSeconds(plan: PlaybackPlan, bpm: number, countInBeats = 0): number {
  if (plan.totalBeats === 0) return countInBeats * noteDurationSeconds(bpm, 1);
  return totalDurationSeconds(plan.totalBeats, bpm, 1, countInBeats);
}
