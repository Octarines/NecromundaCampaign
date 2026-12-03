import { describe, expect, it } from 'vitest';
import { territorySymbol } from './territory-symbols';

describe('Territory symbols', () => {
  it('uses recognizable symbols for industrial zone types', () => {
    expect(territorySymbol('Industrial / Slag', []).icon).toBe('factory');
    expect(territorySymbol('Chem Lab', []).icon).toBe('flask');
    expect(territorySymbol('Vox Relay', []).icon).toBe('radio');
  });
  it('gives arbitrary custom types unique identifiers even when their pictogram matches', () => {
    const types = ['Crystal garden', 'Ancient vault', 'Unknown biome'];
    expect(new Set(types.map(type => territorySymbol(type, types).code)).size).toBe(3);
    expect(territorySymbol(types[0], types)).toEqual(territorySymbol(types[0], [...types].reverse()));
  });
});