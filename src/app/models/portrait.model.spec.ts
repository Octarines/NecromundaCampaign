import { describe, expect, it } from 'vitest';
import { fallbackPortrait, PORTRAIT_OPTIONS, PORTRAIT_SLOTS, validatePortrait } from './portrait.model';

describe('Portrait model', () => {
  it('generates stable name-based portraits with an optional accent', () => {
    expect(fallbackPortrait('Mara')).toEqual(fallbackPortrait('Mara'));
    expect(fallbackPortrait('Mara')).not.toEqual(fallbackPortrait('Jax'));
    expect(fallbackPortrait('Mara', '#abcdef').accentColor).toBe('#abcdef');
    expect(fallbackPortrait('').accentColor).toBe('#e5b35d');
    expect(new Set(Array.from({ length: 64 }, (_, index) => JSON.stringify(fallbackPortrait(`Ganger ${index}`)))).size).toBe(64);
  });

  it('has at least six named choices in every numeric slot', () => {
    for (const choices of Object.values(PORTRAIT_OPTIONS)) {
      expect(choices.length).toBeGreaterThanOrEqual(6);
      expect(new Set(choices).size).toBe(choices.length);
    }
  });

  it('preserves the option indices used by existing saved portraits', () => {
    const legacy = {
      baseHead: ['Square jaw', 'Lean', 'Broad', 'Long face', 'Round', 'Angular'],
      eyes: ['Watchful', 'Heavy brow', 'Bionic red eye', 'Narrow', 'Monocle', 'Wide set'],
      mouth: ['Stern', 'Grin', 'Frown', 'Stubble', 'Bared teeth', 'Goatee'],
      hair: ['Shaved', 'Crop', 'Mohawk', 'Side sweep', 'Spikes', 'Long locks'],
      headgear: ['Bare head', 'Hood', 'Half-face rebreather', 'Eyepatch', 'Top hat', 'Cowl', 'Enforcer helmet', 'Dock cap'],
      scar: ['Unmarked', 'Cheek scar', 'Brow slash', 'Stitches', 'Burn mark', 'Implant rivets'],
      outfit: ['Work leathers', 'Carapace collar', 'Flight jacket', 'Hazard vest', 'Chain gorget', 'Guild uniform'],
      bgStyle: ['Mugshot height lines', 'Sump brick', 'Vent grille', 'Hazard stripe', 'Circuit trace', 'Intake spotlight']
    };
    for (const slot of PORTRAIT_SLOTS) expect(PORTRAIT_OPTIONS[slot].slice(0, legacy[slot].length)).toEqual(legacy[slot]);
  });

  it('returns a fresh validated config containing only the public keys', () => {
    const source = Object.freeze({ ...fallbackPortrait('Mara'), unrelated: 'discard' });
    const validated = validatePortrait(source);
    expect(validated).toEqual(fallbackPortrait('Mara'));
    expect(validated).not.toBe(source);
    expect(Object.keys(validated)).toHaveLength(11);
    expect(validatePortrait({ ...source, hairColor: '#Aa00Ff' }).hairColor).toBe('#Aa00Ff');
  });

  it('rejects every out-of-range, missing, or noninteger slot', () => {
    for (const slot of PORTRAIT_SLOTS) {
      for (const invalid of [-1, PORTRAIT_OPTIONS[slot].length, 0.5, NaN, Infinity, '0', null, undefined]) {
        expect(() => validatePortrait({ ...fallbackPortrait('Mara'), [slot]: invalid })).toThrow(slot);
      }
      expect(validatePortrait({ ...fallbackPortrait('Mara'), [slot]: PORTRAIT_OPTIONS[slot].length - 1 })[slot]).toBe(PORTRAIT_OPTIONS[slot].length - 1);
    }
  });

  it('rejects invalid colors and nonobjects without coercion', () => {
    for (const key of ['skinTone', 'hairColor', 'accentColor']) {
      for (const invalid of ['red', '#fff', '#12345678', '#gg1234', ' #123456', '#123456;', null, 123, undefined]) {
        expect(() => validatePortrait({ ...fallbackPortrait('Mara'), [key]: invalid })).toThrow(key);
      }
    }
    for (const invalid of [null, [], true, 'portrait', 0, undefined]) expect(() => validatePortrait(invalid)).toThrow('object');
    expect(() => fallbackPortrait('Mara', 'red')).toThrow('accentColor');
  });
});