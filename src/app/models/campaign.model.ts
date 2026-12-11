import { isTerritoryIcon, TerritoryIconId } from './territory-icon.model';

export interface CampaignMeta {
  campaignTitle: string;
  cyclePhase: string;
  lastUpdated: string;
  arbitratorNotes: string;
}

export interface Gang {
  id: string;
  name: string;
  faction: string;
  playerName: string;
  colorHex: string;
  rating: number;
  credits: number;
  reputation: number;
  motto: string;
  active: boolean;
  wealth?: number;
  stash?: string;
  stashEquipment?: StashEquipment[];
  triumphs?: { triumph: string; progress: string }[];
  members?: GangMember[];
}

export type TerritoryStatus = 'UNCLAIMED' | 'CONTROLLED' | 'HOME SETTLEMENT' | 'CONTESTED' | 'RUINED';
export interface Territory {
  id: string;
  name: string;
  zoneType: string;
  ownerGangId: string | null;
  status: TerritoryStatus;
  boonSummary: string;
  description: string;
  historyLog: string[];
  position?: { column: number; row: number };
  icon?: TerritoryIconId;
}

export type BountyStatus = 'AT LARGE' | 'CAPTURED' | 'TERMINATED';
export const FIGHTER_CHARACTERISTICS = ['M', 'WS', 'BS', 'S', 'T', 'W', 'I', 'A', 'Sv', 'Ld', 'Cl', 'Wil', 'Int'] as const;
export type FighterCharacteristic = typeof FIGHTER_CHARACTERISTICS[number];
export interface FighterWeapon {
  cost?: number;
  name: string;
  shortRange: string;
  longRange: string;
  strength: string;
  armourPiercing: string;
  damage: string;
  traits: string;
}
export interface FighterCard {
  characteristics: Record<FighterCharacteristic, string>;
  weapons: FighterWeapon[];
  skills: string;
  currentXp: number;
  targetXp: number;
}
export function emptyFighterWeapon(): FighterWeapon {
  return { name: '', shortRange: '', longRange: '', strength: '', armourPiercing: '', damage: '', traits: '' };
}
export function emptyFighterCard(): FighterCard {
  return { characteristics: Object.fromEntries(FIGHTER_CHARACTERISTICS.map(key => [key, ''])) as Record<FighterCharacteristic, string>, weapons: Array.from({ length: 4 }, emptyFighterWeapon), skills: '', currentXp: 0, targetXp: 0 };
}
export interface GangMember {
  wargear?: CostEntry[];
  advancementEntries?: CostEntry[];
  id: string;
  fighterName: string;
  title: string;
  status: BountyStatus;
  kills: number;
  advancements: number;
  baseValue: number;
  customBountyOverride: number | null;
  crimes: string[];
  notableGear: string;
  notes: string;
  portraitUrl: string;
  recovery?: boolean;
  lastingInjuries?: string;
  card?: FighterCard;
}

export interface Bounty extends GangMember {
  gangId: string | null;
  memberId?: string | null;
}

export interface CostEntry {
  id: string;
  name: string;
  cost: number;
}

export interface StashEquipment extends CostEntry {
  kind: 'weapon' | 'wargear' | 'other';
  weapon?: FighterWeapon;
}

export function advancementEntries(member: GangMember): CostEntry[] {
  return member.advancementEntries ?? Array.from({ length: member.advancements }, (_, index) => ({ id: `${member.id}-advancement-${index}`, name: `Advancement ${index + 1}`, cost: 0 }));
}

export function advancementCount(member: GangMember): number {
  return member.advancementEntries?.length ?? member.advancements;
}

export function fighterValue(member: GangMember): number {
  return member.baseValue + (member.card?.weapons ?? []).reduce((total, entry) => total + (entry.cost ?? 0), 0)
    + [...(member.wargear ?? []), ...(member.advancementEntries ?? [])].reduce((total, entry) => total + entry.cost, 0);
}

export function gangRating(gang: Gang): number {
  return (gang.members ?? []).reduce((total, member) => total + fighterValue(member), 0);
}

export function gangWealth(gang: Gang): number {
  return gangRating(gang) + (gang.stashEquipment ?? []).reduce((total, entry) => total + entry.cost, 0);
}

export type DispatchType = 'battle-report' | 'hive-rumour';
export const DISPATCH_TYPE_LABELS: Record<DispatchType, string> = {
  'battle-report': 'Battle Report',
  'hive-rumour': 'Unverified Hive-Intercept'
};

export interface Dispatch {
  id: string;
  type?: DispatchType;
  cycleLabel: string;
  date: string;
  headline: string;
  subhead: string;
  body: string;
  involvedGangIds: string[];
  mvpFighterName: string;
}

export interface Campaign {
  meta: CampaignMeta;
  gangs: Gang[];
  territories: Territory[];
  wantedBounties: Bounty[];
  voxDispatches: Dispatch[];
}

export function emptyCampaign(): Campaign {
  return {
    meta: { campaignTitle: 'THE SUMP-SPIRE RECKONING', cyclePhase: 'Cycle 01 // Occupation Phase', lastUpdated: '', arbitratorNotes: '' },
    gangs: [], territories: [], wantedBounties: [], voxDispatches: []
  };
}

export function bountyReward(bounty: Bounty): number {
  return bounty.customBountyOverride ?? fighterValue(bounty) + bounty.kills * 25 + advancementCount(bounty) * 10;
}

export function memberForBounty(campaign: Campaign, bounty: Bounty): GangMember | undefined {
  if (!bounty.gangId || !bounty.memberId) return undefined;
  return campaign.gangs.find(gang => gang.id === bounty.gangId)?.members?.find(member => member.id === bounty.memberId);
}

export function resolveBounty(campaign: Campaign, bounty: Bounty): Bounty {
  const member = memberForBounty(campaign, bounty);
  return structuredClone(member ? { ...bounty, ...member, id: bounty.id, gangId: bounty.gangId, memberId: bounty.memberId } : bounty);
}

export function validateCampaign(value: unknown): Campaign {
  const record = (candidate: unknown): candidate is Record<string, unknown> => typeof candidate === 'object' && candidate !== null && !Array.isArray(candidate);
  const text = (candidate: unknown): candidate is string => typeof candidate === 'string';
  const strings = (candidate: unknown): candidate is string[] => Array.isArray(candidate) && candidate.every(text);
  const numeric = (candidate: unknown): candidate is number => typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0;
  const fields = (candidate: Record<string, unknown>, names: string[]) => names.every(name => text(candidate[name]));
  if (!record(value) || !record(value['meta']) || !fields(value['meta'], ['campaignTitle', 'cyclePhase', 'lastUpdated', 'arbitratorNotes'])) throw new Error('Invalid campaign metadata.');
  value = structuredClone(value);
  if (!record(value)) throw new Error('Invalid campaign.');
  const arrays = ['gangs', 'territories', 'wantedBounties', 'voxDispatches'];
  if (!arrays.every(name => Array.isArray(value[name]))) throw new Error('Campaign must include gangs, territories, wantedBounties and voxDispatches arrays.');
  const gangs = value['gangs'] as unknown[];
  const territories = value['territories'] as unknown[];
  const bounties = value['wantedBounties'] as unknown[];
  const dispatches = value['voxDispatches'] as unknown[];
  if (!gangs.every(item => record(item) && fields(item, ['id', 'name', 'faction', 'playerName', 'colorHex', 'motto']) && /^#[\da-f]{6}$/i.test(item['colorHex'] as string) && ['rating', 'credits', 'reputation'].every(key => numeric(item[key])) && typeof item['active'] === 'boolean')) throw new Error('Invalid gang record or banner color.');
  const cost = (candidate: unknown) => numeric(candidate) && Number.isSafeInteger(candidate);
  const weapon = (item: unknown) => record(item) && fields(item, ['name', 'shortRange', 'longRange', 'strength', 'armourPiercing', 'damage', 'traits']) && (item['cost'] === undefined || cost(item['cost']));
  const entries = (item: unknown) => item === undefined || (Array.isArray(item) && item.every(entry => record(entry) && text(entry['id']) && !!entry['id'] && text(entry['name']) && cost(entry['cost'])) && new Set(item.map(entry => entry['id'])).size === item.length);
  const card = (item: unknown) => item === undefined || (record(item) && record(item['characteristics']) && fields(item['characteristics'], [...FIGHTER_CHARACTERISTICS]) && text(item['skills']) && ['currentXp', 'targetXp'].every(key => numeric(item[key]) && Number.isSafeInteger(item[key])) && Array.isArray(item['weapons']) && item['weapons'].every(weapon));
  const fighter = (item: unknown) => record(item) && card(item['card']) && fields(item, ['id', 'fighterName', 'title', 'notableGear', 'notes', 'portraitUrl']) && ['AT LARGE', 'CAPTURED', 'TERMINATED'].includes(String(item['status'])) && ['kills', 'advancements', 'baseValue'].every(key => numeric(item[key])) && (item['customBountyOverride'] === null || numeric(item['customBountyOverride'])) && strings(item['crimes']) && (!(item['portraitUrl'] as string) || /^https?:\/\//i.test(item['portraitUrl'] as string));
  const memberIds = new Set<string>();
  const inventory = (item: unknown) => record(item) && entries(item['wargear']) && entries(item['advancementEntries']);
  const rosterFields = (item: unknown) => record(item) && (item['recovery'] === undefined || typeof item['recovery'] === 'boolean') && (item['lastingInjuries'] === undefined || text(item['lastingInjuries']));
  if (!gangs.every(item => record(item) && (item['wealth'] === undefined || (numeric(item['wealth']) && Number.isSafeInteger(item['wealth']))) && (item['stash'] === undefined || text(item['stash'])) && (item['triumphs'] === undefined || (Array.isArray(item['triumphs']) && item['triumphs'].every(entry => record(entry) && fields(entry, ['triumph', 'progress'])))))) throw new Error('Invalid gang roster fields.');
  for (const candidate of gangs) {
    const gang = candidate as Record<string, unknown>;
    if (!entries(gang['stashEquipment']) || (Array.isArray(gang['stashEquipment']) && !gang['stashEquipment'].every(entry => record(entry) && (entry['kind'] === 'wargear' || entry['kind'] === 'other' || (entry['kind'] === 'weapon' && weapon(entry['weapon']) && record(entry['weapon']) && entry['weapon']['cost'] === entry['cost']))))) throw new Error('Invalid stash equipment.');
    if (gang['members'] === undefined) gang['members'] = [];
    if (!Array.isArray(gang['members']) || !gang['members'].every(fighter)) throw new Error('Invalid gang member record. Portrait URLs must use HTTP or HTTPS.');
    if (!gang['members'].every(rosterFields)) throw new Error('Invalid fighter roster fields.');
    if (!gang['members'].every(inventory)) throw new Error('Invalid fighter cost entries.');
    for (const member of gang['members']) if (Array.isArray(member['advancementEntries'])) member['advancements'] = member['advancementEntries'].length;
    const ids = gang['members'].map(member => member['id']);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error('Member IDs must be nonempty and unique within each gang.');
    for (const id of ids) {
      if (memberIds.has(id)) throw new Error('Member IDs must be unique across all gangs to keep portraits independent.');
      memberIds.add(id);
    }
  }
  const gangIds = new Set(gangs.map(item => (item as Record<string, unknown>)['id']));
  const affiliation = (candidate: unknown) => candidate === null || (text(candidate) && gangIds.has(candidate));
  for (let index = 0; index < bounties.length; index++) {
    const bounty = bounties[index];
    if (!record(bounty)) throw new Error('Invalid bounty record.');
    if (bounty['memberId'] !== undefined && bounty['memberId'] !== null) {
      if (!text(bounty['memberId']) || !bounty['memberId'] || !text(bounty['gangId']) || !memberForBounty(value as unknown as Campaign, bounty as unknown as Bounty)) throw new Error('Invalid bounty member reference. Linked members must belong to the referenced gang.');
      bounties[index] = resolveBounty(value as unknown as Campaign, bounty as unknown as Bounty);
    }
  }
  if (!territories.every(item => record(item) && fields(item, ['id', 'name', 'zoneType', 'boonSummary', 'description']) && affiliation(item['ownerGangId']) && ['UNCLAIMED', 'CONTROLLED', 'HOME SETTLEMENT', 'CONTESTED', 'RUINED'].includes(String(item['status'])) && strings(item['historyLog']))) throw new Error('Invalid territory record or gang reference.');
  const occupiedPositions = new Set<string>();
  for (const candidate of territories) {
    const territory = candidate as Record<string, unknown>;
    if (territory['icon'] !== undefined && !isTerritoryIcon(territory['icon'])) throw new Error('Invalid territory icon.');
    const position = territory['position'];
    if (position === undefined) continue;
    if (!record(position) || !Number.isSafeInteger(position['column']) || Number(position['column']) < 1 || Number(position['column']) > 3 || !Number.isSafeInteger(position['row']) || Number(position['row']) < 1 || Number(position['row']) > 1000) throw new Error('Invalid territory coordinate. Use columns 1-3 and rows 1-1000.');
    const key = `${position['column']}:${position['row']}`;
    if (occupiedPositions.has(key)) throw new Error('Territory coordinates must be unique.');
    occupiedPositions.add(key);
  }
  if (!bounties.every(item => fighter(item) && record(item) && affiliation(item['gangId']))) throw new Error('Invalid bounty record. Portrait URLs must use HTTP or HTTPS.');
  if (!bounties.every(rosterFields)) throw new Error('Invalid fighter roster fields.');
  if (!bounties.every(inventory)) throw new Error('Invalid fighter cost entries.');
  for (const bounty of bounties) if (record(bounty) && Array.isArray(bounty['advancementEntries'])) bounty['advancements'] = bounty['advancementEntries'].length;
  if (!dispatches.every(item => record(item) && fields(item, ['id', 'cycleLabel', 'date', 'headline', 'subhead', 'body', 'mvpFighterName']) && Number.isFinite(Date.parse(item['date'] as string)) && strings(item['involvedGangIds']) && item['involvedGangIds'].every(id => gangIds.has(id)))) throw new Error('Invalid dispatch record or gang reference.');
  if (!dispatches.every(item => record(item) && (item['type'] === undefined || item['type'] === 'battle-report' || item['type'] === 'hive-rumour'))) throw new Error('Invalid dispatch type.');
  for (const list of [gangs, territories, bounties, dispatches]) {
    const ids = list.map(item => (item as Record<string, unknown>)['id']);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error('Record IDs must be nonempty and unique within each collection.');
  }
  return value as unknown as Campaign;
}