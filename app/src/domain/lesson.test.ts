import { describe, expect, it } from 'vitest';
import { DEMO_LESSON } from '../content/demo';
import {
  DEFAULT_COUNT_IN_BEATS, decodeLesson, encodeLesson, extractPayload, formatNoteBR,
  salvageLesson, validateLesson, type Lesson,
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
    expect(payload).not.toMatch(/[+/=]/);
    expect(decodeLesson(payload)).toEqual(lesson);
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
        { type: 'vocalize', id: 'x', title: '', pattern: [0], lowMidi: 60, highMidi: 48, bpm: 9999, stepSemitones: 0, beatsPerNote: 9, direction: 'xyz' },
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
    expect(salvaged.blocks[1].id).not.toBe(salvaged.blocks[0].id); // ids únicos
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
