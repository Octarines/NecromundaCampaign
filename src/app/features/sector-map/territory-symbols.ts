import { TerritoryIconId } from '../../models/territory-icon.model';

export function territorySymbol(type: string, types: readonly string[]): { icon: TerritoryIconId; code: string } {
  const normalized = type.trim().toLowerCase();
  const index = [...new Set(types)].sort().indexOf(type);
  let icon: TerritoryIconId = 'landmark';
  if (/industrial|slag|furnace|factory|smelt/.test(normalized)) icon = 'factory';
  else if (/chem|lab|medical/.test(normalized)) icon = 'flask';
  else if (/water|sump|reservoir|aquifer/.test(normalized)) icon = 'droplets';
  else if (/vox|relay|signal/.test(normalized)) icon = 'radio';
  else if (/trade|market|exchange/.test(normalized)) icon = 'store';
  else if (/settlement|hab|residen/.test(normalized)) icon = 'houses';
  else if (/transit|junction|road|rail/.test(normalized)) icon = 'route';
  else if (/shrine|chapel|temple/.test(normalized)) icon = 'church';
  else if (/power|generator|reactor/.test(normalized)) icon = 'zap';
  else if (/mine|quarry|tunnel/.test(normalized)) icon = 'pickaxe';
  return { icon, code: `T${String(index + 1).padStart(2, '0')}` };
}