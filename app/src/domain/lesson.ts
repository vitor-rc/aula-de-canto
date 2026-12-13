// Tipos e codec da lição (LessonJSON v1).
// A lição inteira viaja na URL: base64url(UTF-8(JSON)). Ver docs/02-arquitetura-stack.md.

import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import {
  MAX_NOTE_BEATS, MAX_PATTERN_OFFSET, MIN_NOTE_BEATS,
  expandPattern, type RangeMode,
} from '../audio/vocalize';

export type Direction = 'asc' | 'asc-desc';
export type { RangeMode } from '../audio/vocalize';

export interface TextBlock {
  type: 'text';
  id: string;
  exerciseId?: string; // referência ao catálogo (content/catalog.ts)
  title: string;
  instruction: string;
}

export interface VocalizeBlock {
  type: 'vocalize';
  id: string;
  title: string;
  exercise?: string; // ex.: "vibração de lábios (brrr)", "contagem"
  pattern: number[]; // offsets em semitons a partir da nota-base da volta
  lowMidi: number;
  highMidi: number;
  rangeMode: RangeMode; // 'base': limites das bases; 'sounding': limites absolutos cantados
  stepSemitones: number; // default 1 (cromático)
  bpm: number;
  beatsPerNote: number; // duração padrão de cada nota, em tempos
  /** Duração por nota do padrão (paralelo a `pattern`); ausente = beatsPerNote em todas. */
  noteBeats?: number[];
  /** Respiração entre voltas em tempos; ausente = 0 (links antigos emendam). */
  voltaGapBeats?: number;
  /** Acorde de referência na passagem; ausente = false (links antigos). */
  voltaGapChord?: boolean;
  /** Ataques do acorde: 1 = sustentado (default/legado), 2 = "tchan, tchan". */
  voltaGapChordHits?: 1 | 2;
  countInBeats: number; // cliques de preparação; novos=3, links antigos sem o campo usam 0
  direction: Direction;
}

export type Block = TextBlock | VocalizeBlock;

export interface Lesson {
  v: 1;
  title: string;
  student?: string;
  blocks: Block[];
}

export const URL_CHAR_BUDGET = 1800; // orçamento confortável para mensageiros/navegadores
/** Default pedagógico para exercícios novos; links antigos sem campo continuam em 0. */
export const DEFAULT_COUNT_IN_BEATS = 3;
/** Respiração entre voltas em exercícios novos; links antigos sem campo emendam (0). */
export const DEFAULT_VOLTA_GAP_BEATS = 2;

export interface Preset {
  id: string;
  name: string;
  degrees: string; // rótulo como o professor pensa (1·2·3·2·1)
  offsets: number[]; // semitons (escala maior)
}

export const PRESETS: Preset[] = [
  { id: '12321', name: '1 · 2 · 3 · 2 · 1', degrees: '1·2·3·2·1', offsets: [0, 2, 4, 2, 0] },
  { id: '1234321', name: '1 · 2 · 3 · 4 · 3 · 2 · 1', degrees: '1·2·3·4·3·2·1', offsets: [0, 2, 4, 5, 4, 2, 0] },
  { id: '123454321', name: '1 · 2 · 3 · 4 · 5 · 4 · 3 · 2 · 1', degrees: '1·2·3·4·5·4·3·2·1', offsets: [0, 2, 4, 5, 7, 5, 4, 2, 0] },
  { id: '1358', name: '1 · 3 · 5 · 8 · 5 · 3 · 1', degrees: '1·3·5·8·5·3·1', offsets: [0, 4, 7, 12, 7, 4, 0] },
  { id: '13583531', name: '1 · 3 · 5 · 8 · 3 · 5 · 3 · 1', degrees: '1·3·5·8·3·5·3·1', offsets: [0, 4, 7, 12, 4, 7, 4, 0] },
  { id: '13531', name: '1 · 3 · 5 · 3 · 1', degrees: '1·3·5·3·1', offsets: [0, 4, 7, 4, 0] },
  { id: 'tonica', name: 'Só a tônica (1 · 1 · 1 · 1)', degrees: '1·1·1·1', offsets: [0, 0, 0, 0] },
];

export interface DegreeOption {
  offset: number; // semitons a partir da base da volta
  label: string; // como o professor pensa (7↓, 1, 9…)
}

/**
 * Graus da escala maior abaixo da base. "Sétima embaixo" pode ser o 7º grau
 * abaixo (7↓, −1st) ou uma sétima de intervalo (2↓, −10st, a segunda da oitava
 * abaixo).
 */
export const LOWER_DEGREE_OPTIONS: DegreeOption[] = [
  { offset: -1, label: '7↓' },
  { offset: -3, label: '6↓' },
  { offset: -5, label: '5↓' },
  { offset: -7, label: '4↓' },
  { offset: -8, label: '3↓' },
  { offset: -10, label: '2↓' },
  { offset: -12, label: '1↓' },
];

/** Base, oitava e extensões imediatas: 9ª (+14) e até 12ª (+19). */
export const UPPER_DEGREE_OPTIONS: DegreeOption[] = [
  { offset: 0, label: '1' },
  { offset: 2, label: '2' },
  { offset: 4, label: '3' },
  { offset: 5, label: '4' },
  { offset: 7, label: '5' },
  { offset: 9, label: '6' },
  { offset: 11, label: '7' },
  { offset: 12, label: '8' },
  { offset: 14, label: '9' },
  { offset: 16, label: '10' },
  { offset: 17, label: '11' },
  { offset: 19, label: '12' },
];

export const DEGREE_OPTIONS: DegreeOption[] = [...LOWER_DEGREE_OPTIONS, ...UPPER_DEGREE_OPTIONS];

const DEGREE_LABEL_BY_OFFSET = new Map(DEGREE_OPTIONS.map((degree) => [degree.offset, degree.label]));

/** Rótulo de um offset: grau nomeado ou semitons quando fora da escala maior. */
export function degreeLabel(offset: number): string {
  return DEGREE_LABEL_BY_OFFSET.get(offset) ?? `${offset > 0 ? '+' : ''}${offset}st`;
}

export function patternLabel(offsets: number[]): string {
  return offsets.map(degreeLabel).join(' · ');
}

const NOTE_NAMES_BR = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

/** MIDI → nome brasileiro. Fonte da verdade é o número MIDI (60 = Dó3 nesta notação). */
export function formatNoteBR(midi: number): string {
  const name = NOTE_NAMES_BR[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 2;
  return `${name}${octave}`;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

export function validateLesson(input: unknown): Lesson {
  if (!isRecord(input)) throw new Error('Lição inválida: conteúdo não é um objeto.');
  if (input.v !== 1) {
    throw new Error(
      typeof input.v === 'number' && input.v > 1
        ? 'Este link é de uma versão mais nova do app. Atualize a página ou peça um link novo ao professor.'
        : 'Este link não contém uma lição válida. Peça um link novo ao professor.',
    );
  }
  if (typeof input.title !== 'string' || input.title.trim() === '') {
    throw new Error('Lição inválida: sem título.');
  }
  if (!Array.isArray(input.blocks) || input.blocks.length === 0 || input.blocks.length > 40) {
    throw new Error('Lição inválida: número de exercícios fora do permitido.');
  }
  const blocks = input.blocks.map((b, i) => validateBlock(b, i));
  const ids = new Set(blocks.map((b) => b.id));
  if (ids.size !== blocks.length) {
    throw new Error('Lição inválida: exercícios com o mesmo identificador (ids duplicados).');
  }
  const lesson: Lesson = { v: 1, title: input.title, blocks };
  if (typeof input.student === 'string' && input.student.trim() !== '') lesson.student = input.student;
  return lesson;
}

function validateNoteBeats(value: unknown, patternLength: number, blockIndex: number): number[] {
  if (!Array.isArray(value) || value.length !== patternLength) {
    throw new Error(
      `Vocalize ${blockIndex + 1} inválido: noteBeats precisa ter uma duração para cada nota do padrão (${patternLength}).`,
    );
  }
  if (!value.every((n) => (
    typeof n === 'number' && Number.isFinite(n) && n >= MIN_NOTE_BEATS && n <= MAX_NOTE_BEATS
  ))) {
    throw new Error(
      `Vocalize ${blockIndex + 1} inválido: duração de nota fora do intervalo ${MIN_NOTE_BEATS}–${MAX_NOTE_BEATS} tempos.`,
    );
  }
  return value as number[];
}

function validateBlock(b: unknown, i: number): Block {
  if (!isRecord(b)) throw new Error(`Exercício ${i + 1} inválido.`);
  const id = typeof b.id === 'string' && b.id !== '' ? b.id : `b${i}`;
  if (b.type === 'text') {
    if (
      typeof b.title !== 'string' || b.title.trim() === '' ||
      typeof b.instruction !== 'string' || b.instruction.trim() === ''
    ) {
      throw new Error(`Exercício de texto ${i + 1} inválido: título/instrução vazios.`);
    }
    const block: TextBlock = { type: 'text', id, title: b.title, instruction: b.instruction };
    if (typeof b.exerciseId === 'string' && b.exerciseId !== '') block.exerciseId = b.exerciseId;
    return block;
  }
  if (b.type === 'vocalize') {
    const pattern = b.pattern;
    if (
      !Array.isArray(pattern) || pattern.length < 2 || pattern.length > 16 ||
      !pattern.every((n) => (
        Number.isInteger(n) && (n as number) >= -MAX_PATTERN_OFFSET && (n as number) <= MAX_PATTERN_OFFSET
      ))
    ) {
      throw new Error(
        `Vocalize ${i + 1} inválido: padrão fora do permitido (2–16 notas, −${MAX_PATTERN_OFFSET} a +${MAX_PATTERN_OFFSET} semitons).`,
      );
    }
    const num = (key: string, min: number, max: number) => {
      const v = b[key];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
        throw new Error(`Vocalize ${i + 1} inválido: ${key} fora do intervalo ${min}–${max}.`);
      }
      return v;
    };
    const lowMidi = Math.round(num('lowMidi', 24, 96));
    const highMidi = Math.round(num('highMidi', 24, 96));
    if (highMidi <= lowMidi) throw new Error(`Vocalize ${i + 1} inválido: extensão vazia (agudo deve ser maior que grave).`);
    if (b.direction !== 'asc' && b.direction !== 'asc-desc') {
      throw new Error(`Vocalize ${i + 1} inválido: direção desconhecida ("${String(b.direction)}").`);
    }
    const direction: Direction = b.direction;
    if (b.rangeMode !== undefined && b.rangeMode !== 'base' && b.rangeMode !== 'sounding') {
      throw new Error(`Vocalize ${i + 1} inválido: tipo de extensão desconhecido.`);
    }
    const rangeMode: RangeMode = b.rangeMode ?? 'base';
    const beatsPerNote = num('beatsPerNote', MIN_NOTE_BEATS, MAX_NOTE_BEATS);
    const noteBeats = b.noteBeats === undefined
      ? undefined
      : validateNoteBeats(b.noteBeats, pattern.length, i);
    const voltaGapBeats = b.voltaGapBeats === undefined ? 0 : num('voltaGapBeats', 0, 8);
    if (b.voltaGapChord !== undefined && typeof b.voltaGapChord !== 'boolean') {
      throw new Error(`Vocalize ${i + 1} inválido: voltaGapChord deve ser verdadeiro ou falso.`);
    }
    if (b.voltaGapChordHits !== undefined && b.voltaGapChordHits !== 1 && b.voltaGapChordHits !== 2) {
      throw new Error(`Vocalize ${i + 1} inválido: voltaGapChordHits deve ser 1 ou 2.`);
    }
    const block: VocalizeBlock = {
      type: 'vocalize',
      id,
      title: typeof b.title === 'string' && b.title !== '' ? b.title : 'Vocalize',
      pattern: pattern as number[],
      lowMidi,
      highMidi,
      rangeMode,
      stepSemitones: Math.round(num('stepSemitones', 1, 4)),
      bpm: Math.round(num('bpm', 30, 240)),
      beatsPerNote,
      // Ausente = 0 para preservar links legados; exercícios novos usam 3 no editor.
      countInBeats: b.countInBeats === undefined ? 0 : Math.round(num('countInBeats', 0, 8)),
      direction,
    };
    if (noteBeats && !noteBeats.every((beats) => beats === beatsPerNote)) block.noteBeats = noteBeats;
    // Campos ausentes continuam ausentes para que o round-trip de links antigos
    // não ganhe ruído; defaults legados (0/false) valem na leitura.
    if (voltaGapBeats > 0) block.voltaGapBeats = voltaGapBeats;
    if (voltaGapBeats > 0 && b.voltaGapChord === true) {
      block.voltaGapChord = true;
      if (b.voltaGapChordHits === 2) block.voltaGapChordHits = 2;
    }
    if (typeof b.exercise === 'string' && b.exercise !== '') block.exercise = b.exercise;
    // Rejeita na origem o que expandPattern recusaria ao tocar (ex.: > MAX_NOTES):
    try {
      expandPattern(block);
    } catch (e) {
      throw new Error(`Vocalize ${i + 1} inválido: ${e instanceof Error ? e.message : 'sequência inválida.'}`);
    }
    return block;
  }
  throw new Error(`Exercício ${i + 1} tem tipo desconhecido.`);
}

/** Prefixo de payload comprimido; links antigos começam com o JSON em base64. */
const COMPRESSED_PREFIX = 'z';

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(payload: string): Uint8Array {
  const cleaned = payload.replace(/-/g, '+').replace(/_/g, '/');
  const padded = cleaned + '='.repeat((4 - (cleaned.length % 4)) % 4);
  let bin: string;
  try {
    bin = atob(padded);
  } catch {
    throw new Error('Link inválido ou cortado. Copie o link inteiro e tente de novo.');
  }
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function encodeLesson(lesson: Lesson): string {
  const valid = validateLesson(lesson);
  try {
    const compressed = deflateSync(strToU8(JSON.stringify(valid)), { level: 9 });
    return COMPRESSED_PREFIX + bytesToBase64Url(compressed);
  } catch {
    // Fflate é síncrono e determinístico; a falha só seria ambiente extremo.
    throw new Error('Não foi possível gerar o link desta lição.');
  }
}

export function decodeLesson(payload: string): Lesson {
  const trimmed = payload.trim();
  const compressed = trimmed.startsWith(COMPRESSED_PREFIX);
  const data = compressed ? trimmed.slice(COMPRESSED_PREFIX.length) : trimmed;
  let bytes = base64UrlToBytes(data);
  let json: unknown;
  try {
    if (compressed) bytes = inflateSync(bytes);
    json = JSON.parse(compressed ? strFromU8(bytes) : new TextDecoder().decode(bytes));
  } catch {
    throw new Error('Link inválido ou cortado. Copie o link inteiro e tente de novo.');
  }
  return validateLesson(json);
}

/** Extrai o payload de um link completo (ou devolve o texto se já for só o payload). */
export function extractPayload(text: string): string {
  const t = text.trim();
  const clean = (value: string) => value.replace(/^[^A-Za-z0-9_-]+/, '').replace(/[^A-Za-z0-9_-]+$/, '');
  const marker = '#/a/';
  const idx = t.indexOf(marker);
  if (idx >= 0) return clean(t.slice(idx + marker.length).split(/[\s&#?]/)[0]);
  return clean(t.split(/[\s&#?]/)[0]);
}

/** Hash estável e curto (para chave de progresso no localStorage). */
export function shortHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * Tenta recuperar um rascunho do editor em estado intermediário (inválido pelo
 * schema estrito). O salvage pode ser lossy; o Editor preserva o JSON original até
 * a primeira edição explícita. Diferente de validateLesson: clamps/valores padrão
 * são bem-vindos — quem valida o link é o encode.
 */
export function salvageLesson(input: unknown): Lesson {
  if (!isRecord(input) || !Array.isArray(input.blocks)) {
    return { v: 1, title: 'Rascunho recuperado', blocks: [] };
  }
  const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    return Math.min(max, Math.max(min, n));
  };
  const seen = new Set<string>();
  const uniqueId = (raw: unknown, i: number): string => {
    let id = typeof raw === 'string' && raw !== '' ? raw : `draft-${i}`;
    while (seen.has(id)) id = `${id}-x`;
    seen.add(id);
    return id;
  };
  const blocks: Block[] = [];
  input.blocks.forEach((raw, i) => {
    if (!isRecord(raw)) return;
    const id = uniqueId(raw.id, i);
    if (raw.type === 'text') {
      blocks.push({
        type: 'text', id,
        exerciseId: typeof raw.exerciseId === 'string' ? raw.exerciseId : undefined,
        title: typeof raw.title === 'string' && raw.title.trim() !== '' ? raw.title : 'Exercício de texto',
        instruction: typeof raw.instruction === 'string' ? raw.instruction : '',
      });
      return;
    }
    if (raw.type === 'vocalize') {
      const pattern = (Array.isArray(raw.pattern) ? raw.pattern : [])
        .filter((n): n is number => typeof n === 'number' && Number.isInteger(n))
        .map((n) => Math.min(MAX_PATTERN_OFFSET, Math.max(-MAX_PATTERN_OFFSET, n)));
      const safePattern = pattern.length > 0 ? pattern : [0];
      let lowMidi = Math.round(clampNum(raw.lowMidi, 24, 95, 48));
      let highMidi = Math.round(clampNum(raw.highMidi, 25, 96, 60));
      if (highMidi <= lowMidi) { highMidi = lowMidi + 1; if (highMidi > 96) { highMidi = 96; lowMidi = 95; } }
      const beatsPerNote = clampNum(raw.beatsPerNote, MIN_NOTE_BEATS, MAX_NOTE_BEATS, 1);
      const block: VocalizeBlock = {
        type: 'vocalize', id,
        title: typeof raw.title === 'string' && raw.title.trim() !== '' ? raw.title : 'Vocalize',
        exercise: typeof raw.exercise === 'string' ? raw.exercise : undefined,
        pattern: safePattern,
        lowMidi, highMidi,
        rangeMode: raw.rangeMode === 'sounding' ? 'sounding' : 'base',
        stepSemitones: Math.round(clampNum(raw.stepSemitones, 1, 4, 1)),
        bpm: Math.round(clampNum(raw.bpm, 30, 240, 72)),
        beatsPerNote,
        countInBeats: Math.round(clampNum(raw.countInBeats, 0, 8, 0)),
        direction: raw.direction === 'asc' ? 'asc' : 'asc-desc',
      };
      const rawNoteBeats = raw.noteBeats;
      if (Array.isArray(rawNoteBeats)) {
        block.noteBeats = safePattern.map((_, index) => (
          clampNum(rawNoteBeats[index], MIN_NOTE_BEATS, MAX_NOTE_BEATS, beatsPerNote)
        ));
      }
      const voltaGapBeats = clampNum(raw.voltaGapBeats, 0, 8, 0);
      if (voltaGapBeats > 0) {
        block.voltaGapBeats = voltaGapBeats;
        if (raw.voltaGapChord === true) {
          block.voltaGapChord = true;
          if (raw.voltaGapChordHits === 2) block.voltaGapChordHits = 2;
        }
      }
      blocks.push(block);
    }
  });
  const lesson: Lesson = {
    v: 1,
    title: typeof input.title === 'string' && input.title.trim() !== '' ? input.title : 'Rascunho recuperado',
    blocks,
  };
  if (typeof input.student === 'string' && input.student.trim() !== '') lesson.student = input.student;
  return lesson;
}
