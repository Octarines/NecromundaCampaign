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
  members?: GangMember[];
}

export type TerritoryStatus = 'UNCLAIMED' | 'CONTROLLED' | 'CONTESTED' | 'RUINED';
export interface Territory {
  id: string;
  name: string;
  zoneType: string;
  ownerGangId: string | null;
  status: TerritoryStatus;
  boonSummary: string;
  description: string;
  historyLog: string[];
}

export type BountyStatus = 'AT LARGE' | 'CAPTURED' | 'TERMINATED';
export const FIGHTER_CHARACTERISTICS = ['M', 'WS', 'BS', 'S', 'T', 'W', 'I', 'A', 'Sv', 'Ld', 'Cl', 'Wil', 'Int'] as const;
export type FighterCharacteristic = typeof FIGHTER_CHARACTERISTICS[number];
export interface FighterWeapon {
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
  card?: FighterCard;
}

export interface Bounty extends GangMember {
  gangId: string | null;
  memberId?: string | null;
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
  return bounty.customBountyOverride ?? bounty.baseValue + bounty.kills * 25 + bounty.advancements * 10;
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
  const card = (item: unknown) => item === undefined || (record(item) && record(item['characteristics']) && fields(item['characteristics'], [...FIGHTER_CHARACTERISTICS]) && text(item['skills']) && ['currentXp', 'targetXp'].every(key => numeric(item[key]) && Number.isSafeInteger(item[key])) && Array.isArray(item['weapons']) && item['weapons'].every(weapon => record(weapon) && fields(weapon, ['name', 'shortRange', 'longRange', 'strength', 'armourPiercing', 'damage', 'traits'])));
  const fighter = (item: unknown) => record(item) && card(item['card']) && fields(item, ['id', 'fighterName', 'title', 'notableGear', 'notes', 'portraitUrl']) && ['AT LARGE', 'CAPTURED', 'TERMINATED'].includes(String(item['status'])) && ['kills', 'advancements', 'baseValue'].every(key => numeric(item[key])) && (item['customBountyOverride'] === null || numeric(item['customBountyOverride'])) && strings(item['crimes']) && (!(item['portraitUrl'] as string) || /^https?:\/\//i.test(item['portraitUrl'] as string));
  const memberIds = new Set<string>();
  for (const candidate of gangs) {
    const gang = candidate as Record<string, unknown>;
    if (gang['members'] === undefined) gang['members'] = [];
    if (!Array.isArray(gang['members']) || !gang['members'].every(fighter)) throw new Error('Invalid gang member record. Portrait URLs must use HTTP or HTTPS.');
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
  if (!territories.every(item => record(item) && fields(item, ['id', 'name', 'zoneType', 'boonSummary', 'description']) && affiliation(item['ownerGangId']) && ['UNCLAIMED', 'CONTROLLED', 'CONTESTED', 'RUINED'].includes(String(item['status'])) && strings(item['historyLog']))) throw new Error('Invalid territory record or gang reference.');
  if (!bounties.every(item => fighter(item) && record(item) && affiliation(item['gangId']))) throw new Error('Invalid bounty record. Portrait URLs must use HTTP or HTTPS.');
  if (!dispatches.every(item => record(item) && fields(item, ['id', 'cycleLabel', 'date', 'headline', 'subhead', 'body', 'mvpFighterName']) && Number.isFinite(Date.parse(item['date'] as string)) && strings(item['involvedGangIds']) && item['involvedGangIds'].every(id => gangIds.has(id)))) throw new Error('Invalid dispatch record or gang reference.');
  if (!dispatches.every(item => record(item) && (item['type'] === undefined || item['type'] === 'battle-report' || item['type'] === 'hive-rumour'))) throw new Error('Invalid dispatch type.');
  for (const list of [gangs, territories, bounties, dispatches]) {
    const ids = list.map(item => (item as Record<string, unknown>)['id']);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error('Record IDs must be nonempty and unique within each collection.');
  }
  return value as unknown as Campaign;
}