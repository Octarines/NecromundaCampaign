import { describe, expect, it } from 'vitest';
import { fallbackLogo, GangLogoSlot, LOGO_OPTIONS, validateLogo } from './gang-logo.model';

describe('Gang logo configuration', () => {
  it('creates stable, diverse, independently colored fallbacks', () => {
    expect(fallbackLogo('Ash Union')).toEqual(fallbackLogo('Ash Union'));
    expect(fallbackLogo('Ash Union')).not.toEqual(fallbackLogo('Wire Saints'));
    expect(fallbackLogo('Ash Union', '#123456').accentColor).toBe('#123456');
    expect(validateLogo(fallbackLogo(''))).toEqual(fallbackLogo(''));
    expect(new Set(Array.from({ length: 64 }, (_, index) => JSON.stringify(fallbackLogo(`Gang ${index}`)))).size).toBeGreaterThan(50);
  });

  it('validates and copies every layer choice', () => {
    const logo = fallbackLogo('Ash Union');
    expect(validateLogo(logo)).not.toBe(logo);
    for (const slot of Object.keys(LOGO_OPTIONS) as GangLogoSlot[]) {
      expect(LOGO_OPTIONS[slot].length).toBeGreaterThanOrEqual(6);
      LOGO_OPTIONS[slot].forEach((_, index) => expect(validateLogo({ ...logo, [slot]: index })[slot]).toBe(index));
      for (const invalid of [-1, LOGO_OPTIONS[slot].length, 0.5, '0', undefined]) {
        expect(() => validateLogo({ ...logo, [slot]: invalid })).toThrow(slot);
      }
    }
  });

  it('keeps all saved logo part indices stable and all choice names unique', () => {
    const legacy = {
      frame: ['Bastion shield', 'Cog seal', 'Riveted octagon', 'Gothic arch', 'Hazard plate', 'Winged escutcheon'],
      symbol: ['Foundry cog', 'Death mask', 'Split lightning', 'Iron wings', 'Crossed blades', 'Circuit shrine', 'Furnace', 'All-seeing lens'],
      secondary: ['None', 'Crossbones', 'Signal rays', 'Twin bolts', 'Circuit branches', 'Chain links', 'Kill tally'],
      ornament: ['None', 'Rivet studs', 'Laurel of iron', 'Hanging chains', 'Crown of spikes', 'Oath ribbons', 'Steam stacks'],
      bgStyle: ['Blackened steel', 'Hazard bands', 'Circuit board', 'Brickwork', 'Riveted panels', 'Perforated grille']
    };
    for (const slot of Object.keys(LOGO_OPTIONS) as GangLogoSlot[]) {
      expect(LOGO_OPTIONS[slot].slice(0, legacy[slot].length)).toEqual(legacy[slot]);
      expect(new Set(LOGO_OPTIONS[slot]).size).toBe(LOGO_OPTIONS[slot].length);
    }
  });

  it('rejects malformed objects and unsafe colors', () => {
    for (const value of [null, [], 3, 'logo', {}]) expect(() => validateLogo(value)).toThrow('Logo');
    for (const color of ['primaryColor', 'accentColor', 'backgroundColor']) {
      for (const value of ['red', '#fff', 'url(x)', undefined]) expect(() => validateLogo({ ...fallbackLogo('A'), [color]: value })).toThrow(color);
    }
  });
});