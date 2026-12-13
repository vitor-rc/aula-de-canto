import { describe, expect, it } from 'vitest';
import { CATALOG, catalogById } from './catalog';

describe('catalog — exercícios de texto', () => {
  it('mantém IDs únicos e campos completos', () => {
    const ids = CATALOG.map((exercise) => exercise.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const exercise of CATALOG) {
      expect(exercise.title.trim()).not.toBe('');
      expect(exercise.category.trim()).not.toBe('');
      expect(exercise.instruction.trim()).not.toBe('');
      expect(exercise.steps.length).toBeGreaterThanOrEqual(3);
      expect(exercise.steps.length).toBeLessThanOrEqual(5);
      expect(catalogById(exercise.id)).toBe(exercise);
    }
  });

  it('inclui os principais exercícios de aquecimento, apoio e ressonância', () => {
    for (const id of [
      'aquecimento-corporal-vocal',
      'sirene-vogal',
      'appoggio-suspensao-ar',
      'ng-sirene-ressonancia',
      'escala-cinco-notas',
      'messa-di-voce',
      'afinacao-drone',
      'leitura-sobrearticulada',
    ]) {
      expect(catalogById(id), id).toBeDefined();
    }
    expect(CATALOG.length).toBeGreaterThanOrEqual(20);
  });
});
