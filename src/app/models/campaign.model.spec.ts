import { describe, expect, it } from 'vitest';
import { gangRating, gangWealth, advancementCount, fighterValue, bountyReward, Bounty, Campaign, emptyCampaign, emptyFighterCard, memberForBounty, resolveBounty, validateCampaign } from './campaign.model';
import { TERRITORY_ICONS } from './territory-icon.model';

describe('Campaign schema and bounty calculation', () => {
  const bounty: Bounty = { id: 'fighter', fighterName: 'Test', title: '', gangId: null, status: 'AT LARGE', kills: 3, advancements: 2, baseValue: 125, customBountyOverride: null, crimes: [], notableGear: '', notes: '', portraitUrl: '' };
  const rosterCampaign = (): Campaign => ({ ...emptyCampaign(), gangs: [{ id: 'gang', name: 'Crew', faction: '', playerName: '', colorHex: '#77918b', rating: 0, credits: 0, reputation: 0, motto: '', active: true, members: [{ ...bounty, id: 'member', fighterName: 'Roster fighter', status: 'CAPTURED', kills: 8, crimes: ['Theft'] }] }], wantedBounties: [{ ...bounty, id: 'warrant', gangId: 'gang', memberId: 'member' }] });
  it('preserves legacy dispatches and round-trips both dispatch types', () => {
    const campaign = rosterCampaign();
    campaign.voxDispatches = [{ id: 'report', cycleLabel: 'Cycle 1', date: '2026-12-03', headline: 'News', subhead: '', body: 'Notes', involvedGangIds: ['gang'], mvpFighterName: '' }];
    expect(validateCampaign(campaign).voxDispatches[0].type).toBeUndefined();
    for (const type of ['battle-report', 'hive-rumour'] as const) {
      campaign.voxDispatches[0].type = type;
      expect(validateCampaign(JSON.parse(JSON.stringify(campaign))).voxDispatches[0].type).toBe(type);
    }
    for (const type of ['other', '', null, 1]) {
      Object.assign(campaign.voxDispatches[0], { type });
      expect(() => validateCampaign(campaign)).toThrow('dispatch type');
    }
  });
  it('round-trips fighter cards and keeps legacy fighters readable', () => {
    const campaign = rosterCampaign();
    expect(validateCampaign(campaign).gangs[0].members![0].card).toBeUndefined();
    const card = emptyFighterCard();
    card.characteristics.M = '5"';
    card.characteristics.WS = '3+';
    card.weapons[0] = { name: 'Autogun', shortRange: '8"', longRange: '24"', strength: '3', armourPiercing: '-1', damage: '1', traits: 'Rapid Fire (1)' };
    card.skills = 'Nerves of Steel';
    card.currentXp = 3;
    card.targetXp = 6;
    campaign.gangs[0].members![0].card = card;
    const restored = validateCampaign(JSON.parse(JSON.stringify(campaign)));
    expect(restored.gangs[0].members![0].card).toEqual(card);
    expect(restored.wantedBounties[0].card).toEqual(card);
    expect(restored.gangs[0].members![0].card).not.toBe(card);
  });
  it('round-trips book roster fields and resolves linked recovery records', () => {
    const campaign = rosterCampaign();
    Object.assign(campaign.gangs[0], { wealth: 1800, stash: 'Autogun\nMesh armour', triumphs: [{ triumph: 'Conqueror', progress: '2 / 5' }] });
    Object.assign(campaign.gangs[0].members![0], { recovery: true, lastingInjuries: 'Hand injury' });
    Object.assign(campaign.wantedBounties[0], { recovery: 'obsolete snapshot' });
    const restored = validateCampaign(JSON.parse(JSON.stringify(campaign)));
    expect(restored.gangs[0]).toMatchObject({ wealth: 1800, stash: 'Autogun\nMesh armour', triumphs: [{ triumph: 'Conqueror', progress: '2 / 5' }] });
    expect(restored.wantedBounties[0]).toMatchObject({ recovery: true, lastingInjuries: 'Hand injury' });
  });
  it('rejects invalid ledger and recovery fields without weakening legacy validation', () => {
    for (const patch of [{ wealth: -1 }, { wealth: 1.5 }, { wealth: null }, { stash: [] }, { triumphs: null }, { triumphs: [{ triumph: 'Conqueror', progress: 5 }] }]) {
      const campaign = rosterCampaign();
      Object.assign(campaign.gangs[0], patch);
      expect(() => validateCampaign(campaign)).toThrow('gang roster fields');
    }
    for (const patch of [{ recovery: 'yes' }, { recovery: null }, { lastingInjuries: [] }]) {
      const campaign = rosterCampaign();
      Object.assign(campaign.gangs[0].members![0], patch);
      expect(() => validateCampaign(campaign)).toThrow('fighter roster fields');
      expect(() => validateCampaign({ ...emptyCampaign(), wantedBounties: [{ ...bounty, ...patch }] })).toThrow('fighter roster fields');
    }
  });
  it('rejects malformed fighter cards', () => {
    for (const patch of [{ currentXp: -1 }, { targetXp: 1.5 }, { characteristics: {} }, { skills: null }, { weapons: [{}] }, { weapons: null }]) {
      const campaign = rosterCampaign();
      campaign.gangs[0].members![0].card = { ...emptyFighterCard(), ...patch } as never;
      expect(() => validateCampaign(campaign)).toThrow('member record');
    }
    const first = emptyFighterCard();
    first.weapons[0].name = 'Changed';
    expect(emptyFighterCard().weapons[0].name).toBe('');
  });
  it('normalizes missing legacy rosters without mutating input', () => {
    const campaign = rosterCampaign();
    delete campaign.gangs[0].members;
    campaign.wantedBounties[0].memberId = null;
    expect(validateCampaign(campaign).gangs[0].members).toEqual([]);
    expect(campaign.gangs[0].members).toBeUndefined();
  });
  it('resolves all fighter fields from the member while preserving warrant identity', () => {
    const campaign = rosterCampaign();
    const resolved = resolveBounty(campaign, campaign.wantedBounties[0]);
    expect(memberForBounty(campaign, resolved)?.id).toBe('member');
    expect(resolved).toMatchObject({ id: 'warrant', gangId: 'gang', memberId: 'member', fighterName: 'Roster fighter', status: 'CAPTURED', kills: 8 });
    expect(bountyReward(resolved)).toBe(345);
    resolved.crimes.push('Other');
    expect(campaign.gangs[0].members![0].crimes).toEqual(['Theft']);
    campaign.gangs[0].members![0].customBountyOverride = 0;
    expect(bountyReward(resolveBounty(campaign, resolved))).toBe(0);
  });
  it('normalizes linked snapshots before validating obsolete fighter fields', () => {
    const campaign = rosterCampaign();
    const snapshot = campaign.wantedBounties[0] as unknown as Record<string, unknown>;
    delete snapshot['fighterName'];
    snapshot['kills'] = -1;
    expect(validateCampaign(campaign).wantedBounties[0]).toMatchObject({ fighterName: 'Roster fighter', kills: 8 });
    expect(snapshot['kills']).toBe(-1);
  });
  it('rejects missing, wrong-gang, empty and malformed member references', () => {
    for (const memberId of ['missing', '', 3]) {
      const campaign = rosterCampaign();
      (campaign.wantedBounties[0] as unknown as Record<string, unknown>)['memberId'] = memberId;
      expect(() => validateCampaign(campaign)).toThrow('member reference');
    }
    const campaign = rosterCampaign();
    campaign.wantedBounties[0].gangId = null;
    expect(() => validateCampaign(campaign)).toThrow('member reference');
    campaign.gangs.push({ ...campaign.gangs[0], id: 'other', members: [] });
    campaign.wantedBounties[0].gangId = 'other';
    expect(() => validateCampaign(campaign)).toThrow('member reference');
  });
  it('rejects malformed roster fields and duplicate or empty member IDs', () => {
    for (const patch of [{ fighterName: null }, { title: 1 }, { kills: -1 }, { advancements: Infinity }, { baseValue: '10' }, { customBountyOverride: -1 }, { status: 'MISSING' }, { crimes: [1] }, { notableGear: null }, { notes: [] }, { portraitUrl: 'javascript:alert(1)' }, { id: '' }]) {
      const campaign = rosterCampaign();
      Object.assign(campaign.gangs[0].members![0], patch);
      expect(() => validateCampaign(campaign)).toThrow();
    }
    const campaign = rosterCampaign();
    campaign.gangs[0].members!.push(campaign.gangs[0].members![0]);
    expect(() => validateCampaign(campaign)).toThrow();
  });
  it('rejects null and non-array rosters', () => {
    for (const members of [null, {}, 'fighters', [null]]) {
      const campaign = rosterCampaign();
      (campaign.gangs[0] as unknown as Record<string, unknown>)['members'] = members;
      expect(() => validateCampaign(campaign)).toThrow('member record');
    }
  });
  it('rejects member IDs shared across gangs because media keys are campaign-wide', () => {
    const campaign = rosterCampaign();
    campaign.gangs.push({ ...structuredClone(campaign.gangs[0]), id: 'other' });
    expect(() => validateCampaign(campaign)).toThrow('unique across all gangs');
  });
  it('preserves readable member snapshots when a gang and its links are removed', () => {
    const campaign = rosterCampaign();
    campaign.gangs[0].members![0].notes = 'Latest roster notes';
    campaign.wantedBounties = campaign.wantedBounties.map(item => ({ ...resolveBounty(campaign, item), gangId: null, memberId: null }));
    campaign.gangs = [];
    expect(validateCampaign(campaign).wantedBounties[0]).toMatchObject({ id: 'warrant', gangId: null, memberId: null, fighterName: 'Roster fighter', status: 'CAPTURED', notes: 'Latest roster notes' });
  });
  it('leaves legacy unlinked fighter fields intact and returns an independent snapshot', () => {
    const campaign = emptyCampaign();
    const resolved = resolveBounty(campaign, bounty);
    expect(resolved).toEqual(bounty);
    expect(resolved).not.toBe(bounty);
    expect(memberForBounty(campaign, bounty)).toBeUndefined();
    resolved.crimes.push('New crime');
    expect(bounty.crimes).toEqual([]);
    expect(validateCampaign({ ...campaign, wantedBounties: [bounty] }).wantedBounties[0]).toEqual(bounty);
  });
  it('calculates base value plus kills and advancements', () => { expect(bountyReward(bounty)).toBe(220); });
  it('derives gang totals from models and all stash categories, excluding treasury', () => {
    const campaign = rosterCampaign();
    const gang = campaign.gangs[0];
    gang.credits = 999;
    gang.members![0].wargear = [{ id: 'mesh', name: 'Mesh', cost: 15 }];
    gang.stashEquipment = [{ id: 'relic', name: 'Relic', cost: 40, kind: 'other' }];
    expect(gangRating(gang)).toBe(140);
    expect(gangWealth(gang)).toBe(180);
    expect(validateCampaign(campaign).gangs[0].stashEquipment).toEqual(gang.stashEquipment);
    gang.members![0].wargear = [];
    gang.stashEquipment.push({ id: 'mesh', name: 'Mesh', cost: 15, kind: 'wargear' });
    expect(gangRating(gang)).toBe(125);
    expect(gangWealth(gang)).toBe(180);
  });
  it('derives fighter value and advancement count from individually costed entries', () => {
    const member = { ...bounty, card: emptyFighterCard(), wargear: [{ id: 'armour', name: 'Mesh armour', cost: 15 }], advancementEntries: [{ id: 'advance', name: '+1 BS', cost: 20 }] };
    member.card.weapons[0] = { ...member.card.weapons[0], name: 'Autogun', cost: 15 };
    expect(fighterValue(member)).toBe(175);
    expect(advancementCount(member)).toBe(1);
    member.card.weapons.splice(0, 1);
    expect(fighterValue(member)).toBe(160);
    expect(fighterValue(bounty)).toBe(125);
  });
  it('validates cost entries and normalizes derived advancement counts without changing input', () => {
    const campaign = rosterCampaign();
    const member = campaign.gangs[0].members![0];
    member.advancementEntries = [{ id: 'advance', name: '+1 BS', cost: 20 }];
    expect(validateCampaign(campaign).gangs[0].members![0].advancements).toBe(1);
    expect(member.advancements).toBe(2);
    for (const cost of [-1, 1.5, NaN, '15']) {
      member.wargear = [{ id: 'gear', name: 'Armour', cost: cost as number }];
      expect(() => validateCampaign(campaign)).toThrow('cost entries');
    }
  });
  it('honors an explicit zero override', () => { expect(bountyReward({ ...bounty, customBountyOverride: 0 })).toBe(0); });
  it('accepts empty dynamic collections', () => { expect(validateCampaign(emptyCampaign()).gangs).toEqual([]); });
  it('round-trips every selectable territory icon and rejects invalid icon IDs', () => {
    const territory = { id: 'one', name: 'Zone', zoneType: 'Custom text', ownerGangId: null, status: 'UNCLAIMED' as const, description: '', boonSummary: '', historyLog: [] };
    expect(TERRITORY_ICONS).toHaveLength(30);
    expect(new Set(TERRITORY_ICONS.map(icon => icon.id)).size).toBe(30);
    expect(validateCampaign({ ...emptyCampaign(), territories: [territory] }).territories[0].icon).toBeUndefined();
    for (const { id } of TERRITORY_ICONS) expect(validateCampaign({ ...emptyCampaign(), territories: [{ ...territory, icon: id }] }).territories[0].icon).toBe(id);
    for (const icon of [null, '', 'not-an-icon', 1, {}]) expect(() => validateCampaign({ ...emptyCampaign(), territories: [{ ...territory, icon }] })).toThrow('territory icon');
  });
  it('validates saved territory positions and rejects duplicate coordinates', () => {
    const territory = { id: 'one', name: 'Zone', zoneType: 'Mine', ownerGangId: null, status: 'UNCLAIMED' as const, description: '', boonSummary: '', historyLog: [], position: { column: 2, row: 3 } };
    expect(validateCampaign({ ...emptyCampaign(), territories: [territory] }).territories[0].position).toEqual({ column: 2, row: 3 });
    for (const position of [null, {}, { column: 0, row: 1 }, { column: 4, row: 1 }, { column: 1, row: 0 }, { column: 1, row: 1.5 }, { column: 1, row: 1001 }, { column: 'A', row: 1 }]) {
      expect(() => validateCampaign({ ...emptyCampaign(), territories: [{ ...territory, position }] })).toThrow('coordinate');
    }
    expect(() => validateCampaign({ ...emptyCampaign(), territories: [territory, { ...territory, id: 'two' }] })).toThrow('unique');
  });
  it('rejects malformed campaign data', () => { expect(() => validateCampaign({})).toThrow(); });
  it('rejects dangling gang affiliations', () => {
    expect(() => validateCampaign({ ...emptyCampaign(), wantedBounties: [{ ...bounty, gangId: 'missing' }] })).toThrow();
  });
  it('rejects unsafe portraits and duplicate IDs', () => {
    expect(() => validateCampaign({ ...emptyCampaign(), wantedBounties: [{ ...bounty, portraitUrl: 'javascript:alert(1)' }] })).toThrow();
    expect(() => validateCampaign({ ...emptyCampaign(), wantedBounties: [bounty, bounty] })).toThrow();
  });
  it('accepts arbitrary zone types and gang counts', () => {
    const campaign = emptyCampaign();
    campaign.territories.push({ id: 'custom', name: 'Glass Archive', zoneType: 'Entirely custom biome', ownerGangId: null, status: 'UNCLAIMED', boonSummary: '', description: '', historyLog: [] });
    expect(validateCampaign(campaign).territories[0].zoneType).toBe('Entirely custom biome');
  });
});