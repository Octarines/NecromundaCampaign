import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, Dispatch, emptyCampaign, validateCampaign } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { LoreEngineService } from '../../services/lore-engine.service';
import { VoxFeed } from './vox-feed';

describe('Vox Register dispatch categories', () => {
  const legacy: Dispatch = { id: 'legacy', cycleLabel: 'Cycle 1', date: '2026-12-01', headline: 'Sump patrol', subhead: '', body: 'A patrol entered the sump.', involvedGangIds: ['ash'], mvpFighterName: 'Ash' };
  const rumour: Dispatch = { ...legacy, id: 'rumour', type: 'hive-rumour', headline: 'Missing ration scandal', body: 'Officials deny any shortage.', involvedGangIds: [], mvpFighterName: '' };
  const campaign = signal<Campaign>(emptyCampaign());
  const store = {
    campaign, dispatches: computed(() => campaign().voxDispatches), gangs: computed(() => campaign().gangs),
    unlocked: signal(true), busy: signal(false), error: signal(''),
    gang: (id: string) => campaign().gangs.find(gang => gang.id === id),
    gangName: (id: string) => campaign().gangs.find(gang => gang.id === id)?.name ?? 'Unknown gang',
    gangColor: () => '#77918b', message: (error: unknown) => String(error), copy: vi.fn(),
    mutate: vi.fn(async (update: (draft: Campaign) => void) => {
      const draft = structuredClone(campaign()); update(draft); campaign.set(validateCampaign(draft)); return true;
    })
  };

  beforeEach(() => {
    vi.clearAllMocks(); store.unlocked.set(true); store.busy.set(false);
    campaign.set({ ...emptyCampaign(), gangs: [{ id: 'ash', name: 'Ash Brethren', faction: '', playerName: '', colorHex: '#77918b', rating: 0, credits: 0, reputation: 0, motto: '', active: true }], voxDispatches: [structuredClone(legacy), structuredClone(rumour), { ...structuredClone(legacy), id: 'battle', type: 'battle-report', headline: 'Bridge battle' }] });
    TestBed.configureTestingModule({ providers: [{ provide: CampaignStore, useValue: store }, LoreEngineService] });
  });

  it('defaults to all and combines the type selector with search while read-only', async () => {
    store.unlocked.set(false);
    const fixture = TestBed.createComponent(VoxFeed);
    await fixture.whenStable();
    const feed = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    expect(feed.typeFilter()).toBe('all');
    expect(feed.filteredDispatches()).toHaveLength(3);
    const select = element.querySelector('.type-filter select') as HTMLSelectElement;
    expect(select.value).toBe('all');
    select.value = 'battle-report'; select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(feed.filteredDispatches().map(dispatch => dispatch.id)).toEqual(['legacy', 'battle']);
    expect(element.querySelector('.lead-story')?.textContent).toContain('Battle Report');
    feed.search.set('bridge');
    expect(feed.filteredDispatches().map(dispatch => dispatch.id)).toEqual(['battle']);
    feed.setTypeFilter('hive-rumour');
    await fixture.whenStable();
    expect(element.querySelector('.empty-state')?.textContent).toContain('No matching dispatches');
    const clear = Array.from(element.querySelectorAll('button')).find(button => button.textContent?.includes('Clear filters'))!;
    clear.click(); await fixture.whenStable();
    expect(feed.typeFilter()).toBe('all'); expect(feed.search()).toBe('');
    expect(feed.filteredDispatches()).toHaveLength(3);
  });

  it('filters rumours and searches reports by involved gang', async () => {
    const fixture = TestBed.createComponent(VoxFeed);
    const feed = fixture.componentInstance;
    feed.setTypeFilter('hive-rumour'); await fixture.whenStable();
    expect(feed.lead()?.id).toBe('rumour'); expect(feed.archive()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.lead-story')?.textContent).toContain('Unverified Hive-Intercept');
    feed.setTypeFilter('all'); feed.search.set('Ash Brethren');
    expect(feed.filteredDispatches().map(dispatch => dispatch.id)).toEqual(['legacy', 'battle']);
  });

  it('requires involved gangs for new battle reports and saves the type and affiliations', async () => {
    const fixture = TestBed.createComponent(VoxFeed);
    const feed = fixture.componentInstance;
    feed.openComposer(); feed.form.patchValue({ headline: 'Bridge battle', body: 'Both gangs withdrew.' });
    await feed.publish(); await fixture.whenStable();
    expect(store.mutate).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Select at least one gang');
    feed.form.controls.involvedGangIds.setValue(['ash']);
    await feed.publish();
    expect(campaign().voxDispatches.at(-1)).toMatchObject({ type: 'battle-report', involvedGangIds: ['ash'], headline: 'Bridge battle' });
    expect(feed.composerOpen()).toBe(false);
  });

  it('allows standalone rumours, hides the MVP field, and updates requirements when switching types', async () => {
    const fixture = TestBed.createComponent(VoxFeed);
    const feed = fixture.componentInstance;
    feed.openComposer();
    feed.form.patchValue({ type: 'hive-rumour', headline: 'Ration scandal', body: 'The rations have vanished.', mvpFighterName: 'Stale MVP' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[formControlName="mvpFighterName"]')).toBeNull();
    expect(element.textContent).toContain('Intercept notes');
    expect(feed.form.valid).toBe(true);
    feed.form.controls.type.setValue('battle-report'); expect(feed.form.valid).toBe(false);
    feed.form.controls.type.setValue('hive-rumour');
    await feed.publish();
    expect(campaign().voxDispatches.at(-1)).toMatchObject({ type: 'hive-rumour', involvedGangIds: [], mvpFighterName: '' });
  });

  it('loads legacy reports and saves edits to an existing rumour without adding a duplicate', async () => {
    const fixture = TestBed.createComponent(VoxFeed);
    const feed = fixture.componentInstance;
    feed.openComposer(legacy); expect(feed.form.controls.type.value).toBe('battle-report');
    feed.openComposer(rumour); expect(feed.form.controls.type.value).toBe('hive-rumour');
    feed.form.controls.body.setValue('Updated official denial.');
    await feed.publish();
    expect(campaign().voxDispatches).toHaveLength(3);
    expect(campaign().voxDispatches.find(dispatch => dispatch.id === 'rumour')).toMatchObject({ type: 'hive-rumour', body: 'Updated official denial.' });
  });

  it('passes the category and gang names to drafting and retains drafts after a failed save', async () => {
    const fixture = TestBed.createComponent(VoxFeed);
    const feed = fixture.componentInstance;
    const lore = TestBed.inject(LoreEngineService);
    const synthesize = vi.spyOn(lore, 'synthesize');
    feed.openComposer(); feed.form.patchValue({ type: 'hive-rumour', notes: 'A missing ration shipment.', involvedGangIds: ['ash'] });
    feed.synthesize();
    expect(synthesize).toHaveBeenCalledWith(expect.objectContaining({ type: 'hive-rumour', gangNames: ['Ash Brethren'], mvpFighterName: '' }));
    expect(feed.form.controls.headline.value).toContain('Unverified Hive-Intercept');
    store.mutate.mockResolvedValueOnce(false);
    await feed.publish();
    expect(feed.composerOpen()).toBe(true); expect(feed.publishError()).toContain('draft');
    expect(feed.form.controls.type.value).toBe('hive-rumour');
  });
});