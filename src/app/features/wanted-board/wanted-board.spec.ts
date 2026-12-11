import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bounty, Campaign, GangMember, emptyCampaign, resolveBounty } from '../../models/campaign.model';
import { fallbackPortrait } from '../../models/portrait.model';
import { CampaignStore } from '../../services/campaign.store';
import { MediaGistService } from '../../services/media-gist.service';
import { GangerPortraitComponent } from '../../shared/portraits/ganger-portrait';
import { WantedBoard } from './wanted-board';

describe('Wanted board roster selection', () => {
  const member: GangMember = {
    id: 'rook', fighterName: 'Rook', title: 'The lookout', status: 'AT LARGE',
    kills: 2, advancements: 1, baseValue: 100, customBountyOverride: null,
    crimes: ['Sabotage'], notableGear: 'Autogun', notes: 'Last seen at the sump', portraitUrl: ''
  };
  const campaign = signal<Campaign>(emptyCampaign());
  const store = {
    campaign, gangs: computed(() => campaign().gangs),
    bounties: computed(() => campaign().wantedBounties.map(bounty => resolveBounty(campaign(), bounty))),
    gang: (id: string) => campaign().gangs.find(gang => gang.id === id),
    gangName: () => 'Iron Choir', gangColor: () => '#668844',
    unlocked: signal(true), busy: signal(false), error: signal(''),
    mutate: vi.fn(async (update: (draft: Campaign) => void) => {
      const draft = structuredClone(campaign());
      update(draft);
      campaign.set(draft);
      return true;
    })
  };
  const media = {
    busy: signal(false), unlocked: vi.fn(() => false),
    get: vi.fn(() => fallbackPortrait('Rook')),
    savePortrait: vi.fn(), verify: vi.fn()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    store.unlocked.set(true); store.busy.set(false); store.error.set(''); media.busy.set(false);
    campaign.set({ ...emptyCampaign(), gangs: [{
      id: 'iron', name: 'Iron Choir', faction: 'Orlock', playerName: 'Player', colorHex: '#668844',
      rating: 100, credits: 0, reputation: 0, motto: '', active: true, members: [structuredClone(member)]
    }] });
    TestBed.configureTestingModule({ imports: [WantedBoard], providers: [
      { provide: CampaignStore, useValue: store }, { provide: MediaGistService, useValue: media }
    ] });
  });

  afterEach(() => TestBed.resetTestingModule());

  function selectMember(board: WantedBoard): void {
    board.openEditor();
    board.selectGang('iron');
    board.rosterMemberId.set(member.id);
  }

  it('submits the selected roster member as a linked warrant without media verification or writes', async () => {
    const fixture = TestBed.createComponent(WantedBoard);
    const board = fixture.componentInstance;
    selectMember(board);
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const submit = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(submit);
    await fixture.whenStable();
    expect(submit.defaultPrevented).toBe(true);
    expect(store.mutate).toHaveBeenCalledOnce();
    expect(campaign().wantedBounties).toEqual([{ ...member, id: expect.any(String), gangId: 'iron', memberId: member.id }]);
    expect(campaign().wantedBounties[0].id).not.toBe(member.id);
    expect(board.dialog()).toBeNull();
    expect(board.saving()).toBe(false);
    expect(media.unlocked).not.toHaveBeenCalled();
    expect(media.verify).not.toHaveBeenCalled();
    expect(media.savePortrait).not.toHaveBeenCalled();
  });

  it('prevents a second warrant for the same roster member and retains the selection', async () => {
    const board = TestBed.createComponent(WantedBoard).componentInstance;
    selectMember(board);
    await board.save();
    const original = structuredClone(campaign().wantedBounties);
    selectMember(board);
    await board.save();
    expect(campaign().wantedBounties).toEqual(original);
    expect(board.saveError()).toContain('already has a warrant');
    expect(board.dialog()).toBe('edit');
    expect(board.rosterMemberId()).toBe(member.id);
    expect(board.saving()).toBe(false);
  });

  it('edits an existing link without treating that warrant as a duplicate', async () => {
    const board = TestBed.createComponent(WantedBoard).componentInstance;
    selectMember(board);
    await board.save();
    const existing = campaign().wantedBounties[0];
    board.openEditor(existing);
    await board.save();
    expect(campaign().wantedBounties).toEqual([existing]);
    expect(board.saveError()).toBe('');
    expect(board.dialog()).toBeNull();
  });

  it('renders a resolved linked warrant using the member portrait ID, not the warrant ID', () => {
    const bounty: Bounty = { ...member, id: 'warrant', gangId: 'iron', memberId: member.id, fighterName: 'Old name' };
    campaign.update(value => ({ ...value, wantedBounties: [bounty] }));
    const fixture = TestBed.createComponent(WantedBoard);
    fixture.detectChanges();
    expect(media.get).toHaveBeenCalledWith(member.id, member.fighterName, '#668844');
    const portrait = fixture.debugElement.query(By.directive(GangerPortraitComponent));
    expect(portrait.componentInstance.name()).toBe(member.fighterName);
    expect(fixture.nativeElement.querySelector('.subject-block h2').textContent).toBe(member.fighterName);
  });

  it('keeps structured costs, advances and gear consistent across the poster and warrant preview', async () => {
    const fighter: GangMember = { ...member, wargear: [{ id: 'gear', name: 'Respirator', cost: 15 }], advancementEntries: [{ id: 'first', name: 'Strength', cost: 20 }, { id: 'second', name: 'Toughness', cost: 25 }] };
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], members: [fighter] }], wantedBounties: [{ ...member, id: 'warrant', gangId: 'iron', memberId: member.id }] }));
    const fixture = TestBed.createComponent(WantedBoard);
    selectMember(fixture.componentInstance);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.reward-calculation')?.textContent).toContain('Fighter value 160 + 2 kills');
    expect(element.querySelector('.reward-calculation')?.textContent).toContain('2 advances');
    expect(element.querySelector('.subject-stats div:last-child dd')?.textContent).toBe('2');
    for (const selector of ['.poster-details', '.roster-preview']) {
      expect(element.querySelector(selector)?.textContent).toContain('Respirator');
      expect(element.querySelector(selector)?.textContent).toContain('Autogun');
    }
    expect(element.querySelector('.roster-preview')?.textContent).toContain('2 advances');
    expect(element.querySelector('.roster-preview strong')?.textContent).toBe('230 CR');
    expect(element.querySelector('.reward-block strong')?.textContent).toContain('230');
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], members: [{ ...fighter, customBountyOverride: 777 }] }] }));
    await fixture.whenStable();
    expect(element.querySelector('.reward-calculation')?.textContent).toBe('Arbitrator override');
    expect(element.querySelector('.roster-preview strong')?.textContent).toBe('777 CR');
  });

  it.each(['no-selection', 'locked', 'busy', 'saving', 'closed-dialog'] as const)('does not save with %s', async reason => {
    const board = TestBed.createComponent(WantedBoard).componentInstance;
    selectMember(board);
    if (reason === 'no-selection') board.selectGang('iron');
    if (reason === 'locked') store.unlocked.set(false);
    if (reason === 'busy') store.busy.set(true);
    if (reason === 'saving') board.saving.set(true);
    if (reason === 'closed-dialog') board.closeDialog();
    await board.save();
    expect(store.mutate).not.toHaveBeenCalled();
    expect(campaign().wantedBounties).toEqual([]);
  });
});