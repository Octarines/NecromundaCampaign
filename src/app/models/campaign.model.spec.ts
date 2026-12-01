import { describe, expect, it } from 'vitest';
import { bountyReward, Bounty, emptyCampaign, validateCampaign } from './campaign.model';

describe('Campaign schema and bounty calculation', () => {
  const bounty: Bounty = { id: 'fighter', fighterName: 'Test', title: '', gangId: null, status: 'AT LARGE', kills: 3, advancements: 2, baseValue: 125, customBountyOverride: null, crimes: [], notableGear: '', notes: '', portraitUrl: '' };
  it('calculates base value plus kills and advancements', () => { expect(bountyReward(bounty)).toBe(220); });
  it('honors an explicit zero override', () => { expect(bountyReward({ ...bounty, customBountyOverride: 0 })).toBe(0); });
  it('accepts empty dynamic collections', () => { expect(validateCampaign(emptyCampaign()).gangs).toEqual([]); });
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