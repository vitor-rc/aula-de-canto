import { describe, expect, it } from 'vitest';
import {
  baseOfCurrentVolta, clefForNotes, degreeForOffset, exerciseMeta, keyboardStrip,
  ledgerLines, STAFF_BOTTOM, STAFF_TOP, staffPoint, voltaInfo,
} from './musicVisual';

describe('musicVisual — pauta', () => {
  it('posiciona E4/G4/C5 na clave de sol e acidentes inline', () => {
    expect(staffPoint(64)).toMatchObject({ y: STAFF_BOTTOM, step: 0, accidental: null });
    expect(staffPoint(67)).toMatchObject({ y: STAFF_BOTTOM - 10, step: 2 });
    expect(staffPoint(72)).toMatchObject({ y: STAFF_BOTTOM - 25, step: 5 });
    expect(staffPoint(61).y).toBe(staffPoint(60).y);
    expect(staffPoint(61).accidental).toBe('♯');
  });

  it('posiciona Sol2 na clave de fá e mantém acidentes inline', () => {
    expect(staffPoint(43, 'bass')).toMatchObject({ y: STAFF_BOTTOM, step: 0, accidental: null });
    expect(staffPoint(47, 'bass')).toMatchObject({ y: STAFF_BOTTOM - 10, step: 2 });
    expect(staffPoint(48, 'bass')).toMatchObject({ y: STAFF_BOTTOM - 15, step: 3 });
    expect(staffPoint(44, 'bass').y).toBe(staffPoint(43, 'bass').y);
    expect(staffPoint(44, 'bass').accidental).toBe('♯');
  });

  it('desenha linhas suplementares apenas fora da pauta', () => {
    expect(ledgerLines(64)).toEqual([]);
    expect(ledgerLines(60)).toEqual([140]);
    expect(ledgerLines(48)).toEqual([140, 150, 160, 170]);
    expect(ledgerLines(36)).toEqual([140, 150, 160, 170, 180, 190, 200, 210]);
    expect(ledgerLines(96)).toEqual([80, 70, 60, 50, 40]);
    expect(STAFF_TOP).toBe(90);
  });

  it('calcula linhas suplementares na clave de fá', () => {
    expect(ledgerLines(43, 'bass')).toEqual([]);
    expect(ledgerLines(36, 'bass')).toEqual([140, 150]);
    expect(ledgerLines(60, 'bass')).toEqual([80]);
    expect(ledgerLines(72, 'bass')).toEqual([80, 70, 60, 50]);
  });

  it('escolhe fá para Dó2–Dó3 e sol para Dó3–Dó4', () => {
    const low = Array.from({ length: 13 }, (_, i) => 48 + i);
    const high = Array.from({ length: 13 }, (_, i) => 60 + i);
    expect(clefForNotes(low)).toBe('bass');
    expect(clefForNotes(high)).toBe('treble');
    expect(clefForNotes([55, 57, 59, 60])).toBe('treble');
    expect(clefForNotes([])).toBe('treble');
  });
});

describe('musicVisual — teclado e volta', () => {
  it('monta a faixa C..C que contém a extensão do exercício', () => {
    expect(keyboardStrip(48, 60)).toEqual({
      startMidi: 48,
      endMidi: 60,
      whites: [48, 50, 52, 53, 55, 57, 59, 60],
      blacks: [49, 51, 54, 56, 58],
    });
    const wide = keyboardStrip(50, 62);
    expect(wide.startMidi).toBe(48);
    expect(wide.endMidi).toBe(72);
    expect(wide.whites[0]).toBe(48);
    expect(wide.whites.at(-1)).toBe(72);
    expect(wide.whites).toHaveLength(15);
    expect(wide.blacks).toContain(49);
    expect(wide.blacks).toContain(70);

    const expanded = keyboardStrip(48, 60, 2);
    expect(expanded.startMidi).toBe(24);
    expect(expanded.endMidi).toBe(84);
    expect(expanded.whites[0]).toBe(24);
    expect(expanded.whites.at(-1)).toBe(84);

    // As oitavas extras nunca podem cortar a extensão real da lição.
    const low = keyboardStrip(0, 25, 2);
    expect(low.startMidi).toBe(0);
    expect([...low.whites, ...low.blacks]).toEqual(expect.arrayContaining([0, 12, 25]));
    const high = keyboardStrip(95, 120, 2);
    expect(high.endMidi).toBe(127);
    expect([...high.whites, ...high.blacks]).toEqual(expect.arrayContaining([95, 108, 120]));
  });

  it('calcula grau, volta, base e total de voltas', () => {
    expect(degreeForOffset(0)).toBe('1');
    expect(degreeForOffset(4)).toBe('3');
    expect(degreeForOffset(12)).toBe('8');
    expect(degreeForOffset(14)).toBe('9');
    expect(degreeForOffset(19)).toBe('12');
    expect(degreeForOffset(-1)).toBe('7↓');
    expect(degreeForOffset(-12)).toBe('1↓');
    expect(degreeForOffset(-2)).toBe('-2st');

    const notes = [48, 50, 49, 51, 50, 52];
    const pattern = [0, 2];
    expect(voltaInfo(notes, pattern, 3)).toEqual({ patternIndex: 1, volta: 2, totalVoltas: 3, baseMidi: 49 });
    expect(baseOfCurrentVolta(notes, pattern, 5)).toBe(50);
  });

  it('formata a meta do exercício em notas por volta, voltas e duração', () => {
    expect(exerciseMeta(48, 60, 72, 5, 85, 73.33))
      .toBe('Dó2 → Dó3 · 72 BPM · 5 notas/volta · 17 voltas · ≈73 s');
    expect(exerciseMeta(48, 60, 72, 5, 5, 7.1))
      .toBe('Dó2 → Dó3 · 72 BPM · 5 notas/volta · 1 volta · ≈7 s');
    expect(exerciseMeta(48, 60, 72, 1, 2, 4.9))
      .toBe('Dó2 → Dó3 · 72 BPM · 1 nota/volta · 2 voltas · ≈5 s');
  });
});
