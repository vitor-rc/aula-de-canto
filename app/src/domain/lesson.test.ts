import { describe, expect, it } from 'vitest';
import { DEMO_LESSON } from '../content/demo';
import {
  DEFAULT_COUNT_IN_BEATS, URL_CHAR_BUDGET, decodeLesson, encodeLesson, extractPayload, formatNoteBR,
  patternLabel, salvageLesson, validateLesson, type Lesson,
} from './lesson';

const lesson: Lesson = {
  v: 1,
  title: 'Aula 3 — aquecimento',
  student: 'Vitor',
  blocks: [
    { type: 'text', id: 'a', exerciseId: 'laxvox', title: 'LaxVox', instruction: 'pelo tubo, sem forçar' },
    {
      type: 'vocalize', id: 'b', title: 'Vibração de lábios', exercise: 'vibração de lábios',
      pattern: [0, 2, 4, 2, 0], lowMidi: 48, highMidi: 60, rangeMode: 'base',
      stepSemitones: 1, bpm: 72, beatsPerNote: 1, countInBeats: 0, direction: 'asc-desc',
    },
  ],
};

describe('encode/decode', () => {
  it('round-trip preserva unicode (acentos) e conteúdo', () => {
    const payload = encodeLesson(lesson);
    expect(payload.startsWith('z')).toBe(true);
    expect(payload).not.toMatch(/[+/=]/);
    expect(decodeLesson(payload)).toEqual(lesson);
  });

  it('rejeita payload comprimido corrompido com a mensagem de link', () => {
    const corrupted = `z${btoa('not-deflate').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    expect(() => decodeLesson(corrupted)).toThrow(/Link inválido ou cortado/);
  });

  it('comprime o payload e mantém o decoder legado sem prefixo', () => {
    const compressed = encodeLesson(DEMO_LESSON);
    const bytes = new TextEncoder().encode(JSON.stringify(DEMO_LESSON));
    let bin = '';
    for (const byte of bytes) bin += String.fromCharCode(byte);
    const uncompressed = btoa(bin)
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(compressed.length).toBeLessThan(uncompressed.length);
    expect(decodeLesson(compressed)).toEqual(validateLesson(DEMO_LESSON));
    expect(decodeLesson(uncompressed)).toEqual(validateLesson(DEMO_LESSON));
  });

  it('aceita um link v1 arquivado sem rangeMode/countInBeats sem mudar seu comportamento', () => {
    // Fixture congelada: não gerar a partir do schema atual, para detectar quebras futuras.
    const payload = 'eyJ2IjoxLCJ0aXRsZSI6IkF1bGEgbGVnYWRhIiwiYmxvY2tzIjpbeyJ0eXBlIjoidm9jYWxpemUiLCJpZCI6ImxlZ2FjeSIsInRpdGxlIjoiMS0yLTMtMi0xIiwicGF0dGVybiI6WzAsMiw0LDIsMF0sImxvd01pZGkiOjQ4LCJoaWdoTWlkaSI6NjAsInN0ZXBTZW1pdG9uZXMiOjEsImJwbSI6NzIsImJlYXRzUGVyTm90ZSI6MSwiZGlyZWN0aW9uIjoiYXNjLWRlc2MifV19';
    const decoded = decodeLesson(payload);
    const vocalize = decoded.blocks[0];
    if (vocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(decoded.title).toBe('Aula legada');
    expect(vocalize.rangeMode).toBe('base');
    expect(vocalize.countInBeats).toBe(0);
    expect(vocalize.pattern).toEqual([0, 2, 4, 2, 0]);
    expect(vocalize.noteBeats).toBeUndefined();
    expect(vocalize.voltaGapBeats).toBeUndefined();
    expect(vocalize.voltaGapChord).toBeUndefined();
    expect(vocalize.voltaGapChordHits).toBeUndefined();
  });

  it('aceita nona, sétima abaixo, duração por nota e passagem entre voltas', () => {
    const withFeatures = JSON.parse(JSON.stringify(lesson)) as Lesson;
    const vocalize = withFeatures.blocks[1];
    if (vocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    vocalize.pattern = [-1, 0, 14, 0];
    vocalize.noteBeats = [1, 1, 2, 1];
    vocalize.voltaGapBeats = 2;
    vocalize.voltaGapChord = true;
    vocalize.voltaGapChordHits = 2;
    const decoded = validateLesson(withFeatures);
    const decodedVocalize = decoded.blocks[1];
    if (decodedVocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(decodedVocalize.pattern).toEqual([-1, 0, 14, 0]);
    expect(decodedVocalize.noteBeats).toEqual([1, 1, 2, 1]);
    expect(decodedVocalize.voltaGapBeats).toBe(2);
    expect(decodedVocalize.voltaGapChord).toBe(true);
    expect(decodedVocalize.voltaGapChordHits).toBe(2);
  });

  it('descarta noteBeats redundante para não inflar o link', () => {
    const redundant = JSON.parse(JSON.stringify(lesson)) as Lesson;
    const block = redundant.blocks[1];
    if (block.type !== 'vocalize') throw new Error('esperava vocalize');
    block.noteBeats = [1, 1, 1, 1, 1]; // igual a beatsPerNote
    const decoded = validateLesson(redundant);
    const decodedBlock = decoded.blocks[1];
    if (decodedBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(decodedBlock.noteBeats).toBeUndefined();
  });

  it('rejeita noteBeats fora do padrão e passagem fora do limite', () => {
    const short = JSON.parse(JSON.stringify(lesson)) as Lesson;
    const shortBlock = short.blocks[1];
    if (shortBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    shortBlock.noteBeats = [1, 2];
    expect(() => validateLesson(short)).toThrow(/noteBeats/);
    const long = JSON.parse(JSON.stringify(lesson)) as Lesson;
    const longBlock = long.blocks[1];
    if (longBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    longBlock.noteBeats = [1, 2, 9, 2, 1];
    expect(() => validateLesson(long)).toThrow(/duração de nota/);
    const gap = JSON.parse(JSON.stringify(lesson)) as Lesson;
    const gapBlock = gap.blocks[1];
    if (gapBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    gapBlock.voltaGapBeats = 9;
    expect(() => validateLesson(gap)).toThrow(/voltaGapBeats/);
    const hits = JSON.parse(JSON.stringify(lesson)) as Lesson;
    const hitsBlock = hits.blocks[1];
    if (hitsBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    hitsBlock.voltaGapBeats = 2;
    hitsBlock.voltaGapChord = true;
    (hitsBlock as unknown as Record<string, unknown>).voltaGapChordHits = 3;
    expect(() => validateLesson(hits)).toThrow(/voltaGapChordHits/);
  });

  it('novos exercícios usam count-in 3; links com 4 continuam 4', () => {
    expect(DEFAULT_COUNT_IN_BEATS).toBe(3);
    for (const block of DEMO_LESSON.blocks) {
      if (block.type === 'vocalize') expect(block.countInBeats).toBe(3);
    }
    const with4 = JSON.parse(JSON.stringify(lesson)) as Lesson;
    const vocalize = with4.blocks[1];
    if (vocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    vocalize.countInBeats = 4;
    const decoded = validateLesson(with4);
    const decodedVocalize = decoded.blocks[1];
    if (decodedVocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(decodedVocalize.countInBeats).toBe(4);
  });

  it('demo cobre os padrões dos áudios e os recursos novos', () => {
    const vocalizes = DEMO_LESSON.blocks.filter((block) => block.type === 'vocalize');
    expect(vocalizes).toHaveLength(4);
    expect(vocalizes.every((block) => block.type === 'vocalize' && block.bpm === 80)).toBe(true);
    const patterns = vocalizes.map((block) => (block.type === 'vocalize' ? block.pattern : []));
    expect(patterns).toEqual([
      [0, 2, 4, 2, 0],
      [0, 4, 7, 12, 4, 7, 4, 0],
      [0, 4, 7, 4, 0],
      [0, 4, 7, 12, 4, 7, 4, 0],
    ]);
    const longNote = vocalizes.find((block) => block.type === 'vocalize' && block.noteBeats);
    if (!longNote || longNote.type !== 'vocalize') throw new Error('esperava nota longa');
    expect(longNote.noteBeats).toContain(2);
    expect(longNote.voltaGapBeats).toBe(1);
    expect(vocalizes.every((block) => block.type === 'vocalize' && block.voltaGapChordHits === 2)).toBe(true);
    expect(vocalizes.some((block) => block.type === 'vocalize' && block.exercise?.includes('vogal U'))).toBe(false);
    const demoUrl = `https://app.example/#/a/${encodeLesson(DEMO_LESSON)}`;
    expect(demoUrl.length).toBeLessThan(URL_CHAR_BUDGET);
  });

  it('rejeita payload cortado com mensagem legível', () => {
    const payload = encodeLesson(lesson);
    expect(() => decodeLesson(payload.slice(0, 12))).toThrow(/cortado|inválido/i);
  });

  it('rejeita versão desconhecida com mensagem de versão nova', () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ ...lesson, v: 99 }));
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const payload = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(() => decodeLesson(payload)).toThrow(/versão mais nova/);
  });

  it('não confunde versão antiga ou inválida com versão mais nova', () => {
    expect(() => validateLesson({ ...lesson, v: 0 })).toThrow(/não contém uma lição válida/);
  });

  it('rejeita ids duplicados, direção desconhecida, texto vazio e sequência longa demais', () => {
    const clone = () => JSON.parse(JSON.stringify(lesson)) as Lesson & { blocks: Record<string, unknown>[] };
    const dup = clone(); dup.blocks[1].id = dup.blocks[0].id;
    expect(() => validateLesson(dup)).toThrow(/duplicados/);
    const badDir = clone(); badDir.blocks[1].direction = 'diagonal';
    expect(() => validateLesson(badDir)).toThrow(/direção desconhecida/);
    const emptyText = clone(); emptyText.blocks[0].title = '   ';
    expect(() => validateLesson(emptyText)).toThrow(/vazios/);
    const tooLong = clone();
    tooLong.blocks[1].pattern = Array.from({ length: 16 }, () => 0);
    tooLong.blocks[1].lowMidi = 24; tooLong.blocks[1].highMidi = 96; tooLong.blocks[1].direction = 'asc-desc';
    expect(() => validateLesson(tooLong)).toThrow(/longa demais/);
    const badOffset = clone(); badOffset.blocks[1].pattern = [0, 1.5];
    expect(() => validateLesson(badOffset)).toThrow(/padrão/);
  });

  it('salvageLesson recupera rascunho intermediário inválido do editor', () => {
    const salvaged = salvageLesson({
      title: '', student: 'Ana',
      blocks: [
        {
          type: 'vocalize', id: 'x', title: '', pattern: [0], lowMidi: 60, highMidi: 48,
          bpm: 9999, stepSemitones: 0, beatsPerNote: 9, noteBeats: [2],
          voltaGapBeats: 3, voltaGapChord: true, voltaGapChordHits: 2, direction: 'xyz',
        },
        { type: 'vocalize', id: 'x', title: 'Outro', pattern: 'nope', lowMidi: 'grave' },
        { type: 'text', id: 't', title: '', instruction: 42 },
        { type: 'misterio' },
        'lixo',
      ],
    });
    expect(salvaged.title).toBe('Rascunho recuperado');
    expect(salvaged.student).toBe('Ana');
    expect(salvaged.blocks).toHaveLength(3);
    const v = salvaged.blocks[0];
    if (v.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(v.highMidi).toBeGreaterThan(v.lowMidi);
    expect(v.bpm).toBeLessThanOrEqual(240);
    expect(v.pattern).toEqual([0]);
    expect(v.rangeMode).toBe('base');
    expect(v.countInBeats).toBe(0);
    expect(v.noteBeats).toEqual([2]);
    expect(v.voltaGapBeats).toBe(3);
    expect(v.voltaGapChord).toBe(true);
    expect(v.voltaGapChordHits).toBe(2);
    expect(salvaged.blocks[1].id).not.toBe(salvaged.blocks[0].id); // ids únicos

    const mismatched = salvageLesson({
      blocks: [{
        type: 'vocalize', id: 'm', title: 'M', pattern: [0, 2, 4], noteBeats: [2],
        lowMidi: 48, highMidi: 60, bpm: 72, beatsPerNote: 1, stepSemitones: 1, direction: 'asc',
      }],
    });
    const salvagedVocalize = mismatched.blocks[0];
    if (salvagedVocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(salvagedVocalize.noteBeats).toEqual([2, 1, 1]);
  });

  it('aceita offsets ampliados (-24..+24) e rejeita além do limite', () => {
    const clone = () => JSON.parse(JSON.stringify(lesson)) as Lesson;
    const wide = clone();
    const wideBlock = wide.blocks[1];
    if (wideBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    wideBlock.pattern = [0, 24];
    expect(() => validateLesson(wide)).not.toThrow();
    const tooWide = clone();
    const tooWideBlock = tooWide.blocks[1];
    if (tooWideBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    tooWideBlock.pattern = [0, 25];
    expect(() => validateLesson(tooWide)).toThrow(/padrão/);
  });

  it('normaliza um ataque (default) e ignora hits quando não há acorde', () => {
    const clone = () => JSON.parse(JSON.stringify(lesson)) as Lesson;
    const one = clone();
    const oneBlock = one.blocks[1];
    if (oneBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    oneBlock.voltaGapBeats = 2;
    oneBlock.voltaGapChord = true;
    oneBlock.voltaGapChordHits = 1;
    const oneDecoded = validateLesson(one);
    const oneVocalize = oneDecoded.blocks[1];
    if (oneVocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(oneVocalize.voltaGapChordHits).toBeUndefined();

    const noChord = clone();
    const noChordBlock = noChord.blocks[1];
    if (noChordBlock.type !== 'vocalize') throw new Error('esperava vocalize');
    noChordBlock.voltaGapBeats = 2;
    noChordBlock.voltaGapChord = false;
    noChordBlock.voltaGapChordHits = 2;
    const noChordDecoded = validateLesson(noChord);
    const noChordVocalize = noChordDecoded.blocks[1];
    if (noChordVocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    expect(noChordVocalize.voltaGapChord).toBeUndefined();
    expect(noChordVocalize.voltaGapChordHits).toBeUndefined();
  });

  it('validateLesson rejeita BPM e extensão inválidos', () => {
    const bad = JSON.parse(JSON.stringify(lesson));
    bad.blocks[1].bpm = 999;
    expect(() => validateLesson(bad)).toThrow(/bpm/);
    bad.blocks[1].bpm = 72;
    bad.blocks[1].highMidi = 48;
    expect(() => validateLesson(bad)).toThrow(/extensão vazia/);
  });

  it('validateLesson rejeita tipo de extensão desconhecido e count-in fora do limite', () => {
    const badMode = JSON.parse(JSON.stringify(lesson));
    badMode.blocks[1].rangeMode = 'diagonal';
    expect(() => validateLesson(badMode)).toThrow(/tipo de extensão/);
    const badCount = JSON.parse(JSON.stringify(lesson));
    badCount.blocks[1].countInBeats = 99;
    expect(() => validateLesson(badCount)).toThrow(/countInBeats/);
  });
});

describe('helpers', () => {
  it('patternLabel nomeia sétima abaixo, nona e décima segunda', () => {
    expect(patternLabel([-1, 0, 14, 19])).toBe('7↓ · 1 · 9 · 12');
    expect(patternLabel([0, 2, 4])).toBe('1 · 2 · 3');
    expect(patternLabel([-2])).toBe('-2st');
  });

  it('formatNoteBR: 60=Dó3, 48=Dó2, 69=La3 (notação brasileira)', () => {
    expect(formatNoteBR(60)).toBe('Dó3');
    expect(formatNoteBR(48)).toBe('Dó2');
    expect(formatNoteBR(69)).toBe('La3');
    expect(formatNoteBR(61)).toBe('Dó#3');
  });

  it('extractPayload aceita link completo e payload puro', () => {
    expect(extractPayload('https://x.app/#/a/ABC123?foo=1')).toBe('ABC123');
    expect(extractPayload('  ABC123  ')).toBe('ABC123');
    expect(extractPayload('<https://x.app/#/a/ABC123>.')).toBe('ABC123');
    expect(extractPayload('(ABC123),')).toBe('ABC123');
  });
});
