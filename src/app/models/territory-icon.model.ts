export const TERRITORY_ICONS = [
  { id: 'archaeotech', label: 'Archaeotech Device' },
  { id: 'bones', label: 'Bone Shrines' },
  { id: 'bazaar', label: 'Tech Bazaar' },
  { id: 'houses', label: 'Settlement' },
  { id: 'needle-ways', label: 'Needle Ways' },
  { id: 'tunnels', label: 'Tunnels' },
  { id: 'refuse', label: 'Refuse Drift' },
  { id: 'pickaxe', label: 'Mine Workings' },
  { id: 'landmark', label: 'Old Ruins' },
  { id: 'gambling', label: 'Gambling Den' },
  { id: 'workshop', label: 'Workshop' },
  { id: 'mould', label: 'Stinger Mould Sprawl' },
  { id: 'fuel', label: 'Promethium Cache' },
  { id: 'sludge', label: 'Sludge Sea' },
  { id: 'fighting-pit', label: 'Fighting Pit' },
  { id: 'flask', label: 'Synth Still' },
  { id: 'furnace', label: 'Slag Furnace' },
  { id: 'narco', label: 'Narco Den' },
  { id: 'route', label: 'Toll Crossing' },
  { id: 'factory', label: 'Smelting Works' },
  { id: 'drinking', label: 'Drinking Hole' },
  { id: 'medical', label: 'Rogue Doc Shop' },
  { id: 'collapsed', label: 'Collapsed Dome' },
  { id: 'zap', label: 'Generatorium' },
  { id: 'corpse', label: 'Corpse Farm' },
  { id: 'wastes', label: 'Wastes' },
  { id: 'radio', label: 'Vox Relay' },
  { id: 'droplets', label: 'Water Purifier' },
  { id: 'watch', label: 'Watch Post' },
  { id: 'vault', label: 'Vault' }
] as const;

export type TerritoryIconId = typeof TERRITORY_ICONS[number]['id'] | 'church' | 'store';

export function isTerritoryIcon(value: unknown): value is TerritoryIconId {
  return value === 'church' || value === 'store' || TERRITORY_ICONS.some(icon => icon.id === value);
}