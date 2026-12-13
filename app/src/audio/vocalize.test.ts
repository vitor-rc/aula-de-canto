import { describe, expect, it } from 'vitest';
import {
  breathChordMidis, buildPlaybackPlan, expandBlockPlan, expandPattern, gapHitWindows, getBaseRange, getNoteBeats,
  getSoundingRange, midiToFreq, noteDurationSeconds, planDurationSeconds, totalDurationSeconds,
} from './vocalize';

describe('expandPattern', () => {
  it('sobe cromático uma volta por base (asc)', () => {
    const notes = expandPattern({ pattern: [0, 2, 4], lowMidi: 48, highMidi: 52, stepSemitones: 2, direction: 'asc' });
    expect(notes).toEqual([48, 50, 52, 50, 52, 54, 52, 54, 56]);
  });

  it('asc-desc desce sem repetir a base do topo', () => {
    const notes = expandPattern({ pattern: [0, 2], lowMidi: 48, highMidi: 50, stepSemitones: 1, direction: 'asc-desc' });
    expect(notes).toEqual([48, 50, 49, 51, 50, 52, 49, 51, 48, 50]);
  });

  it('inclui o topo mesmo quando o passo não cai exatamente nele', () => {
    const notes = expandPattern({ pattern: [0, 2], lowMidi: 48, highMidi: 51, stepSemitones: 2, direction: 'asc' });
    expect(notes).toEqual([48, 50, 50, 52, 51, 53]); // bases 48, 50, 51
    // padrão de 1 nota é rejeitado pela função:
    expect(() => expandPattern({ pattern: [0], lowMidi: 48, highMidi: 51, stepSemitones: 2, direction: 'asc' })).toThrow();
  });

  it('padrão 1-2-3-2-1 numa oitava gera voltas simétricas', () => {
    const notes = expandPattern({ pattern: [0, 2, 4, 2, 0], lowMidi: 60, highMidi: 62, stepSemitones: 1, direction: 'asc' });
    expect(notes).toEqual([60, 62, 64, 62, 60, 61, 63, 65, 63, 61, 62, 64, 66, 64, 62]);
  });

  it('modo sounding limita as notas realmente cantadas, não apenas as bases', () => {
    const opts = { pattern: [0, 2, 4, 2, 0], lowMidi: 48, highMidi: 60, rangeMode: 'sounding' as const, stepSemitones: 1, direction: 'asc' as const };
    expect(getBaseRange(opts)).toEqual({ low: 48, high: 56 });
    expect(getSoundingRange(opts)).toEqual({ low: 48, high: 60 });
    const notes = expandPattern(opts);
    expect(notes.slice(0, 5)).toEqual([48, 50, 52, 50, 48]);
    expect(notes.slice(-5)).toEqual([56, 58, 60, 58, 56]);
    expect(Math.min(...notes)).toBe(48);
    expect(Math.max(...notes)).toBe(60);
  });

  it('modo sounding também respeita o grave com offsets negativos', () => {
    const opts = { pattern: [-2, 0, 2, 0], lowMidi: 48, highMidi: 60, rangeMode: 'sounding' as const, stepSemitones: 1, direction: 'asc' as const };
    expect(getBaseRange(opts)).toEqual({ low: 50, high: 58 });
    const notes = expandPattern(opts);
    expect(Math.min(...notes)).toBe(48);
    expect(Math.max(...notes)).toBe(60);
  });

  it('modo base preserva links antigos e permite que o padrão ultrapasse a última base', () => {
    const opts = { pattern: [0, 4, 7, 12], lowMidi: 48, highMidi: 60, stepSemitones: 1, direction: 'asc' as const };
    expect(getBaseRange(opts)).toEqual({ low: 48, high: 60 });
    expect(getSoundingRange(opts)).toEqual({ low: 48, high: 72 });
    expect(Math.max(...expandPattern(opts))).toBe(72);
  });

  it('aceita uma única volta quando o padrão ocupa exatamente toda a extensão sonora', () => {
    const opts = { pattern: [0, 12], lowMidi: 48, highMidi: 60, rangeMode: 'sounding' as const, stepSemitones: 1, direction: 'asc-desc' as const };
    expect(getBaseRange(opts)).toEqual({ low: 48, high: 48 });
    expect(expandPattern(opts)).toEqual([48, 60]);
  });

  it('rejeita extensão sonora estreita demais para o padrão', () => {
    expect(() => expandPattern({ pattern: [0, 12], lowMidi: 60, highMidi: 62, rangeMode: 'sounding', stepSemitones: 1, direction: 'asc' })).toThrow(/não comporta/);
  });

  it('rejeita extensão vazia e passo zero', () => {
    expect(() => expandPattern({ pattern: [0, 2], lowMidi: 60, highMidi: 60, stepSemitones: 1, direction: 'asc' })).toThrow();
    expect(() => expandPattern({ pattern: [0, 2], lowMidi: 48, highMidi: 60, stepSemitones: 0, direction: 'asc' })).toThrow();
  });

  it('aceita sétima abaixo e nona no mesmo padrão (mais de uma oitava)', () => {
    const notes = expandPattern({
      pattern: [-1, 0, 14], lowMidi: 60, highMidi: 75, rangeMode: 'sounding',
      stepSemitones: 12, direction: 'asc',
    });
    expect(notes).toEqual([60, 61, 75]);
  });
});

describe('gapHitWindows', () => {
  it('faz o segundo ataque durar o dobro do primeiro', () => {
    const [first, second] = gapHitWindows(2, 2);
    expect(first.offsetBeats).toBe(0);
    expect(second.offsetBeats).toBeCloseTo(2 / 3, 6);
    expect(second.durationBeats / first.durationBeats).toBeCloseTo(2, 6);
    expect(gapHitWindows(2, 1)).toEqual([{ offsetBeats: 0, durationBeats: 1.84 }]);
    expect(gapHitWindows(0, 2)).toEqual([]);
  });
});

describe('buildPlaybackPlan', () => {
  it('usa a duração própria de cada nota e repete o padrão em cada volta', () => {
    const plan = buildPlaybackPlan({
      notes: [48, 50, 52, 49, 51, 53],
      pattern: [0, 2, 4],
      noteBeats: [1, 1, 2],
    });
    expect(plan.voltaCount).toBe(2);
    expect(plan.totalBeats).toBe(8);
    expect(plan.events.filter((event) => event.kind === 'note').map((event) => event.beats))
      .toEqual([1, 1, 2, 1, 1, 2]);
  });

  it('insere a passagem com acorde sobre a base da próxima volta', () => {
    const plan = buildPlaybackPlan({
      notes: [48, 50, 49, 51],
      pattern: [0, 2],
      noteBeats: [1, 1],
      gapBeats: 2,
      gapChord: true,
    });
    expect(plan.events.map((event) => event.kind)).toEqual(['note', 'note', 'gap', 'note', 'note']);
    const gap = plan.events[2];
    if (gap.kind !== 'gap') throw new Error('esperava passagem');
    expect(gap.beats).toBe(2);
    expect(gap.chords).toEqual([[49, 53, 56, 61]]);
    expect(gap.afterNoteIndex).toBe(1);
    expect(plan.totalBeats).toBe(6);
  });

  it('não gera notas de acorde fora do MIDI válido em bases extremas', () => {
    expect(breathChordMidis(96)).toEqual([96, 100, 103, 108]);
    expect(breathChordMidis(120)).toEqual([120, 124, 127]);
    expect(breathChordMidis(127)).toEqual([127]);
  });

  it('faz a transição anterior → próxima com dois ataques de acorde', () => {
    const plan = buildPlaybackPlan({
      notes: [48, 50, 49, 51],
      pattern: [0, 2],
      noteBeats: [1, 1],
      gapBeats: 2,
      gapChord: true,
      gapChordHits: 2,
    });
    const gap = plan.events[2];
    if (gap.kind !== 'gap') throw new Error('esperava passagem');
    expect(gap.chords).toEqual([
      [48, 52, 55, 60],
      [49, 53, 56, 61],
    ]);
    expect(plan.totalBeats).toBe(6);
  });

  it('passagem sem acorde é silêncio; não há passagem depois da última volta', () => {
    const plan = buildPlaybackPlan({
      notes: [48, 49],
      pattern: [0],
      noteBeats: [1],
      gapBeats: 1,
      gapChord: false,
    });
    const gap = plan.events[1];
    if (gap.kind !== 'gap') throw new Error('esperava passagem');
    expect(gap.chords).toEqual([]);
    expect(plan.events.at(-1)?.kind).toBe('note');
    expect(plan.totalBeats).toBe(3);

    const withChord = buildPlaybackPlan({
      notes: [48, 49],
      pattern: [0],
      noteBeats: [1],
      gapBeats: 1,
      gapChord: true,
    });
    expect(withChord.events.filter((event) => event.kind === 'gap')).toHaveLength(1);
    expect(withChord.events.at(-1)?.kind).toBe('note');
  });

  it('getNoteBeats cai na duração global quando não há ajuste por nota', () => {
    expect(getNoteBeats({ pattern: [0, 2, 4], beatsPerNote: 2 })).toEqual([2, 2, 2]);
    expect(getNoteBeats({ pattern: [0, 2, 4], beatsPerNote: 2, noteBeats: [1, 2, 4] }))
      .toEqual([1, 2, 4]);
  });

  it('expandBlockPlan integra padrão, durações e passagem do bloco', () => {
    const plan = expandBlockPlan({
      pattern: [0, 2, 4], lowMidi: 48, highMidi: 50, stepSemitones: 1, direction: 'asc',
      beatsPerNote: 1, noteBeats: [1, 2, 1], voltaGapBeats: 2, voltaGapChord: true,
    });
    expect(plan.notes).toEqual([48, 50, 52, 49, 51, 53, 50, 52, 54]);
    expect(plan.events.filter((event) => event.kind === 'note').map((event) => event.beats))
      .toEqual([1, 2, 1, 1, 2, 1, 1, 2, 1]);
    const gaps = plan.events.filter((event) => event.kind === 'gap');
    expect(gaps).toHaveLength(2);
    expect(gaps.every((event) => event.kind === 'gap' && event.chords.length === 1)).toBe(true);
    expect(plan.totalBeats).toBe(16);
  });

  it('expandBlockPlan de link legado não inventa passagem nem duração por nota', () => {
    const plan = expandBlockPlan({
      pattern: [0, 2], lowMidi: 48, highMidi: 50, stepSemitones: 1,
      direction: 'asc', beatsPerNote: 1,
    });
    expect(plan.notes).toEqual([48, 50, 49, 51, 50, 52]);
    expect(plan.events.every((event) => event.kind === 'note')).toBe(true);
    expect(plan.totalBeats).toBe(6);
  });

  it('planDurationSeconds soma passagens e contagem preparatória', () => {
    const plan = buildPlaybackPlan({
      notes: [60, 62, 61, 63],
      pattern: [0, 2],
      noteBeats: [1, 1],
      gapBeats: 2,
      gapChord: true,
    });
    expect(planDurationSeconds(plan, 60, 3)).toBe(9);
  });
});

describe('midiToFreq / duração', () => {
  it('La3 BR (69) = 440Hz e Dó2 BR (48) ≈ 130.8Hz', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 5);
    expect(midiToFreq(48)).toBeCloseTo(130.81, 1);
  });
  it('72 BPM com 1 tempo por nota = 0,833s; 2 tempos = dobro', () => {
    expect(noteDurationSeconds(72, 1)).toBeCloseTo(0.8333, 3);
    expect(noteDurationSeconds(72, 2)).toBeCloseTo(1.6667, 3);
  });
  it('duração total inclui count-in no BPM, sem multiplicar pelos tempos por nota', () => {
    expect(totalDurationSeconds(3, 60, 2, 4)).toBe(10);
  });
});
