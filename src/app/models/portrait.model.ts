export interface PortraitConfig {
  baseHead: number;
  skinTone: string;
  eyes: number;
  mouth: number;
  hair: number;
  hairColor: string;
  headgear: number;
  scar: number;
  outfit: number;
  accentColor: string;
  bgStyle: number;
}

export const PORTRAIT_OPTIONS = {
  baseHead: ['Square jaw', 'Lean', 'Broad', 'Long face', 'Round', 'Angular'],
  eyes: ['Watchful', 'Heavy brow', 'Bionic red eye', 'Narrow', 'Monocle', 'Wide set', 'Escher warpaint', 'Van Saar ocular array'],
  mouth: ['Stern', 'Grin', 'Frown', 'Stubble', 'Bared teeth', 'Goatee', 'Escher lipstick', 'Pencil moustache', 'Handlebar moustache', 'Enforcer chevron moustache', 'Mutton chops', 'Short boxed beard', 'Cawdor penitent beard', 'Forked beard', 'Van Saar clasped beard'],
  hair: ['Shaved', 'Crop', 'Mohawk', 'Side sweep', 'Spikes', 'Long locks', 'Cawdor tonsure', 'Escher deathhawk', 'Escher high ponytail', 'Escher undercut', 'Van Saar cable braid', 'Enforcer regulation cut'],
  headgear: ['Bare head', 'Hood', 'Half-face rebreather', 'Eyepatch', 'Top hat', 'Cowl', 'Enforcer helmet', 'Dock cap', 'Cawdor candle hood', 'Cawdor scrap mask', 'Escher chem goggles', 'Van Saar respirator', 'Palanite visor helmet', 'Subjugator assault helmet'],
  scar: ['Unmarked', 'Cheek scar', 'Brow slash', 'Stitches', 'Burn mark', 'Implant rivets', 'Cawdor devotional brand', 'Van Saar cranial ports'],
  outfit: ['Work leathers', 'Carapace collar', 'Flight jacket', 'Hazard vest', 'Chain gorget', 'Guild uniform', 'Cawdor patchwork robes', 'Cawdor reliquary vestments', 'Escher chem leathers', 'Escher fur mantle', 'Van Saar armoured bodyglove', 'Van Saar reactor harness', 'Palanite patrol carapace', 'Subjugator riot plate'],
  bgStyle: ['Mugshot height lines', 'Sump brick', 'Vent grille', 'Hazard stripe', 'Circuit trace', 'Intake spotlight', 'Imperial shrine', 'Gothic nave', 'Neon chem alley', 'Cyberpunk hab skyline', 'Reactor sanctum', 'Palanite precinct']
} as const satisfies Record<Exclude<keyof PortraitConfig, 'skinTone' | 'hairColor' | 'accentColor'>, readonly string[]>;

export type PortraitSlot = keyof typeof PORTRAIT_OPTIONS;
export type PortraitColor = 'skinTone' | 'hairColor' | 'accentColor';

export const PORTRAIT_SLOTS: readonly PortraitSlot[] = [
  'baseHead', 'eyes', 'mouth', 'hair', 'headgear', 'scar', 'outfit', 'bgStyle'
];

export const SKIN_TONES: readonly string[] = ['#e4b58b', '#c58b65', '#a96e4b', '#805039', '#57392e', '#e0cfb1', '#9d9c88', '#bd8778'];
export const HAIR_COLORS: readonly string[] = ['#29282d', '#655044', '#b08a51', '#d2cec0', '#963e35', '#477b65', '#b44c80', '#d7b645', '#ed48a7', '#48d9cb', '#b9ed42', '#8a65cf'];
export const ACCENT_COLORS: readonly string[] = ['#e5b35d', '#b44f49', '#639c91', '#7798b5', '#bcbba6', '#a27799', '#a2ad55', '#df7946', '#ed48a7', '#48d9cb', '#b9ed42', '#e3e5dc'];

export const PORTRAIT_STYLES = [
  { name: 'Cawdor', config: { eyes: 0, mouth: 3, hair: 6, headgear: 8, scar: 6, outfit: 7, bgStyle: 6, hairColor: '#655044', accentColor: '#b44f49' } },
  { name: 'Escher', config: { eyes: 6, mouth: 6, hair: 7, headgear: 10, scar: 0, outfit: 8, bgStyle: 8, hairColor: '#b9ed42', accentColor: '#ed48a7' } },
  { name: 'Van Saar', config: { eyes: 7, mouth: 0, hair: 10, headgear: 11, scar: 7, outfit: 10, bgStyle: 10, hairColor: '#d2cec0', accentColor: '#48d9cb' } },
  { name: 'Palanite Enforcers', config: { eyes: 1, mouth: 0, hair: 11, headgear: 12, scar: 0, outfit: 12, bgStyle: 11, hairColor: '#29282d', accentColor: '#7798b5' } }
] as const satisfies readonly { name: string; config: Readonly<Omit<PortraitConfig, 'baseHead' | 'skinTone'>> }[];

export function validatePortrait(value: unknown): PortraitConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Portrait must be an object.');
  }
  const source = value as Record<string, unknown>;
  const slots = {} as Record<PortraitSlot, number>;
  for (const slot of PORTRAIT_SLOTS) {
    const candidate = source[slot];
    if (typeof candidate !== 'number' || !Number.isInteger(candidate) || candidate < 0 || candidate >= PORTRAIT_OPTIONS[slot].length) {
      throw new TypeError(`Portrait ${slot} must be an integer from 0 to ${PORTRAIT_OPTIONS[slot].length - 1}.`);
    }
    slots[slot] = candidate;
  }
  const colors = {} as Record<PortraitColor, string>;
  for (const color of ['skinTone', 'hairColor', 'accentColor'] as const) {
    const candidate = source[color];
    if (typeof candidate !== 'string' || !/^#[\da-f]{6}$/i.test(candidate)) {
      throw new TypeError(`Portrait ${color} must be a six-digit hex color (#rrggbb).`);
    }
    colors[color] = candidate;
  }
  return { ...slots, ...colors };
}

export function fallbackPortrait(name: string, accentColor = '#e5b35d'): PortraitConfig {
  let state = 2166136261;
  for (let index = 0; index < name.length; index += 1) {
    state = Math.imul(state ^ name.charCodeAt(index), 16777619) >>> 0;
  }
  const next = (length: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * length);
  };
  const slots = {} as Record<PortraitSlot, number>;
  for (const slot of PORTRAIT_SLOTS) slots[slot] = next(PORTRAIT_OPTIONS[slot].length);
  return validatePortrait({
    ...slots,
    skinTone: SKIN_TONES[next(SKIN_TONES.length)],
    hairColor: HAIR_COLORS[next(HAIR_COLORS.length)],
    accentColor
  });
}