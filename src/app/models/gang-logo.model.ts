export interface GangLogoConfig {
  frame: number;
  symbol: number;
  secondary: number;
  ornament: number;
  bgStyle: number;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
}

export const LOGO_OPTIONS = {
  frame: ['Bastion shield', 'Cog seal', 'Riveted octagon', 'Gothic arch', 'Hazard plate', 'Winged escutcheon', 'Cawdor reliquary', 'Escher razor diamond', 'Van Saar hex chassis', 'Palanite badge'],
  symbol: ['Foundry cog', 'Death mask', 'Split lightning', 'Iron wings', 'Crossed blades', 'Circuit shrine', 'Furnace', 'All-seeing lens', 'Cawdor sacred flame', 'Cawdor chain censer', 'Escher coiled serpent', 'Escher chem vial', 'Van Saar arachnid', 'Van Saar reactor core', 'Palanite winged badge', 'Palanite scales of judgement'],
  secondary: ['None', 'Crossbones', 'Signal rays', 'Twin bolts', 'Circuit branches', 'Chain links', 'Kill tally', 'Cawdor devotional script', 'Escher toxin droplets', 'Van Saar data lattice', 'Palanite rank chevrons'],
  ornament: ['None', 'Rivet studs', 'Laurel of iron', 'Hanging chains', 'Crown of spikes', 'Oath ribbons', 'Steam stacks', 'Cawdor votive candles', 'Escher razor thorns', 'Van Saar cable terminals', 'Palanite oath seals'],
  bgStyle: ['Blackened steel', 'Hazard bands', 'Circuit board', 'Brickwork', 'Riveted panels', 'Perforated grille', 'Cawdor shrine glass', 'Escher neon lattice', 'Van Saar reactor grid', 'Palanite precinct bars']
} as const;

export type GangLogoSlot = keyof typeof LOGO_OPTIONS;
export type GangLogoColor = 'primaryColor' | 'accentColor' | 'backgroundColor';
export const LOGO_COLORS: readonly string[] = ['#d7cba4', '#b94f49', '#64b5a2', '#d2a344', '#8ca9ba', '#9c84ab', '#a8b86c', '#d87946', '#ed48a7', '#48d9cb', '#b9ed42', '#e3e5dc'];

export function validateLogo(value: unknown): GangLogoConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('Logo must be an object.');
  const source = value as Record<string, unknown>;
  const slots = {} as Record<GangLogoSlot, number>;
  for (const slot of Object.keys(LOGO_OPTIONS) as GangLogoSlot[]) {
    const candidate = source[slot];
    if (typeof candidate !== 'number' || !Number.isInteger(candidate) || candidate < 0 || candidate >= LOGO_OPTIONS[slot].length) {
      throw new TypeError(`Logo ${slot} must be an integer from 0 to ${LOGO_OPTIONS[slot].length - 1}.`);
    }
    slots[slot] = candidate;
  }
  const colors = {} as Record<GangLogoColor, string>;
  for (const color of ['primaryColor', 'accentColor', 'backgroundColor'] as const) {
    const candidate = source[color];
    if (typeof candidate !== 'string' || !/^#[\da-f]{6}$/i.test(candidate)) throw new TypeError(`Logo ${color} must be a six-digit hex color (#rrggbb).`);
    colors[color] = candidate;
  }
  return { ...slots, ...colors };
}

export function fallbackLogo(name: string, accent = '#e5b35d'): GangLogoConfig {
  let state = 2166136261;
  for (let index = 0; index < name.length; index += 1) state = Math.imul(state ^ name.charCodeAt(index), 16777619) >>> 0;
  const next = (length: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * length);
  };
  const slots = {} as Record<GangLogoSlot, number>;
  for (const slot of Object.keys(LOGO_OPTIONS) as GangLogoSlot[]) slots[slot] = next(LOGO_OPTIONS[slot].length);
  return validateLogo({ ...slots, primaryColor: LOGO_COLORS[next(LOGO_COLORS.length)], accentColor: accent, backgroundColor: '#222b29' });
}