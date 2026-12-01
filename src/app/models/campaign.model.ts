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
export interface Bounty {
  id: string;
  fighterName: string;
  title: string;
  gangId: string | null;
  status: BountyStatus;
  kills: number;
  advancements: number;
  baseValue: number;
  customBountyOverride: number | null;
  crimes: string[];
  notableGear: string;
  notes: string;
  portraitUrl: string;
}

export interface Dispatch {
  id: string;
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

export function validateCampaign(value: unknown): Campaign {
  const record = (candidate: unknown): candidate is Record<string, unknown> => typeof candidate === 'object' && candidate !== null && !Array.isArray(candidate);
  const text = (candidate: unknown): candidate is string => typeof candidate === 'string';
  const strings = (candidate: unknown): candidate is string[] => Array.isArray(candidate) && candidate.every(text);
  const numeric = (candidate: unknown): candidate is number => typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0;
  const fields = (candidate: Record<string, unknown>, names: string[]) => names.every(name => text(candidate[name]));
  if (!record(value) || !record(value['meta']) || !fields(value['meta'], ['campaignTitle', 'cyclePhase', 'lastUpdated', 'arbitratorNotes'])) throw new Error('Invalid campaign metadata.');
  const arrays = ['gangs', 'territories', 'wantedBounties', 'voxDispatches'];
  if (!arrays.every(name => Array.isArray(value[name]))) throw new Error('Campaign must include gangs, territories, wantedBounties and voxDispatches arrays.');
  const gangs = value['gangs'] as unknown[];
  const territories = value['territories'] as unknown[];
  const bounties = value['wantedBounties'] as unknown[];
  const dispatches = value['voxDispatches'] as unknown[];
  if (!gangs.every(item => record(item) && fields(item, ['id', 'name', 'faction', 'playerName', 'colorHex', 'motto']) && /^#[\da-f]{6}$/i.test(item['colorHex'] as string) && ['rating', 'credits', 'reputation'].every(key => numeric(item[key])) && typeof item['active'] === 'boolean')) throw new Error('Invalid gang record or banner color.');
  const gangIds = new Set(gangs.map(item => (item as Record<string, unknown>)['id']));
  const affiliation = (candidate: unknown) => candidate === null || (text(candidate) && gangIds.has(candidate));
  if (!territories.every(item => record(item) && fields(item, ['id', 'name', 'zoneType', 'boonSummary', 'description']) && affiliation(item['ownerGangId']) && ['UNCLAIMED', 'CONTROLLED', 'CONTESTED', 'RUINED'].includes(String(item['status'])) && strings(item['historyLog']))) throw new Error('Invalid territory record or gang reference.');
  if (!bounties.every(item => record(item) && fields(item, ['id', 'fighterName', 'title', 'notableGear', 'notes', 'portraitUrl']) && affiliation(item['gangId']) && ['AT LARGE', 'CAPTURED', 'TERMINATED'].includes(String(item['status'])) && ['kills', 'advancements', 'baseValue'].every(key => numeric(item[key])) && (item['customBountyOverride'] === null || numeric(item['customBountyOverride'])) && strings(item['crimes']) && (!(item['portraitUrl'] as string) || /^https?:\/\//i.test(item['portraitUrl'] as string)))) throw new Error('Invalid bounty record. Portrait URLs must use HTTP or HTTPS.');
  if (!dispatches.every(item => record(item) && fields(item, ['id', 'cycleLabel', 'date', 'headline', 'subhead', 'body', 'mvpFighterName']) && Number.isFinite(Date.parse(item['date'] as string)) && strings(item['involvedGangIds']) && item['involvedGangIds'].every(id => gangIds.has(id)))) throw new Error('Invalid dispatch record or gang reference.');
  for (const list of [gangs, territories, bounties, dispatches]) {
    const ids = list.map(item => (item as Record<string, unknown>)['id']);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error('Record IDs must be nonempty and unique within each collection.');
  }
  return value as unknown as Campaign;
}