// Tipos e codec da lição (LessonJSON v1).
// A lição inteira viaja na URL: base64url(UTF-8(JSON)). Ver docs/02-arquitetura-stack.md.

import { expandPattern, type RangeMode } from '../audio/vocalize';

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
  exercise?: string; // ex.: "vibração de lábios", vogal "U"
  pattern: number[]; // offsets em semitons a partir da nota-base da volta
  lowMidi: number;
  highMidi: number;
  rangeMode: RangeMode; // 'base': limites das bases; 'sounding': limites absolutos cantados
  stepSemitones: number; // default 1 (cromático)
  bpm: number;
  beatsPerNote: number;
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

/** Graus da escala maior (semiton) usados pelo editor de padrão. */
export const MAJOR_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12];

export function patternLabel(offsets: number[]): string {
  return offsets
    .map((o) => {
      const i = MAJOR_OFFSETS.indexOf(o);
      return i >= 0 ? String(i + 1) : `${o > 0 ? '+' : ''}${o}st`;
    })
    .join(' · ');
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
      !pattern.every((n) => Number.isInteger(n) && (n as number) >= -12 && (n as number) <= 12)
    ) throw new Error(`Vocalize ${i + 1} inválido: padrão fora do permitido (2–16 notas).`);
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
      beatsPerNote: num('beatsPerNote', 0.5, 4),
      // Ausente = 0 para preservar links legados; exercícios novos usam 3 no editor.
      countInBeats: b.countInBeats === undefined ? 0 : Math.round(num('countInBeats', 0, 8)),
      direction,
    };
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

export function encodeLesson(lesson: Lesson): string {
  const valid = validateLesson(lesson);
  const bytes = new TextEncoder().encode(JSON.stringify(valid));
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeLesson(payload: string): Lesson {
  const cleaned = payload.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = cleaned + '='.repeat((4 - (cleaned.length % 4)) % 4);
  let bin: string;
  try {
    bin = atob(padded);
  } catch {
    throw new Error('Link inválido ou cortado. Copie o link inteiro e tente de novo.');
  }
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes));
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
        .map((n) => Math.min(12, Math.max(-12, n)));
      let lowMidi = Math.round(clampNum(raw.lowMidi, 24, 95, 48));
      let highMidi = Math.round(clampNum(raw.highMidi, 25, 96, 60));
      if (highMidi <= lowMidi) { highMidi = lowMidi + 1; if (highMidi > 96) { highMidi = 96; lowMidi = 95; } }
      blocks.push({
        type: 'vocalize', id,
        title: typeof raw.title === 'string' && raw.title.trim() !== '' ? raw.title : 'Vocalize',
        exercise: typeof raw.exercise === 'string' ? raw.exercise : undefined,
        pattern: pattern.length > 0 ? pattern : [0],
        lowMidi, highMidi,
        rangeMode: raw.rangeMode === 'sounding' ? 'sounding' : 'base',
        stepSemitones: Math.round(clampNum(raw.stepSemitones, 1, 4, 1)),
        bpm: Math.round(clampNum(raw.bpm, 30, 240, 72)),
        beatsPerNote: clampNum(raw.beatsPerNote, 0.5, 4, 1),
        countInBeats: Math.round(clampNum(raw.countInBeats, 0, 8, 0)),
        direction: raw.direction === 'asc' ? 'asc' : 'asc-desc',
      });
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
