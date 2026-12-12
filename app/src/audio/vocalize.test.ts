import { describe, expect, it } from 'vitest';
import { expandPattern, getBaseRange, getSoundingRange, midiToFreq, noteDurationSeconds, totalDurationSeconds } from './vocalize';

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
