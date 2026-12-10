import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, emptyCampaign, Territory, validateCampaign } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { SectorMap } from './sector-map';
import { sectorLayout } from './sector-layout';

describe('Territory coordinate editor', () => {
  const campaign = signal<Campaign>(emptyCampaign());
  const territory: Territory = { id: 'old', name: 'Old zone', zoneType: 'Mine', ownerGangId: null, status: 'UNCLAIMED', description: '', boonSummary: '', historyLog: [] };
  const store = {
    campaign, territories: computed(() => campaign().territories), gangs: computed(() => campaign().gangs),
    zoneTypes: computed(() => ['Mine']), unlocked: signal(true), busy: signal(false), error: signal(''),
    gang: () => undefined, gangColor: () => '#77918b',
    mutate: vi.fn(async (update: (draft: Campaign) => void) => { const draft = structuredClone(campaign()); update(draft); campaign.set(validateCampaign(draft)); return true; })
  };
  beforeEach(() => {
    vi.clearAllMocks();
    campaign.set({ ...emptyCampaign(), territories: [structuredClone(territory), { ...structuredClone(territory), id: 'second', name: 'Second' }] });
    TestBed.configureTestingModule({ providers: [{ provide: CampaignStore, useValue: store }] });
  });
  it('assigns a free registration coordinate and saves it without moving legacy territories', async () => {
    const fixture = TestBed.createComponent(SectorMap);
    await fixture.whenStable();
    const map = fixture.componentInstance;
    const before = sectorLayout(campaign().territories).nodes.map(node => node.coordinate);
    map.openEditor();
    map.form.patchValue({ name: 'New zone', zoneType: 'Mine' });
    const { column, row } = map.form.getRawValue();
    await map.save();
    expect(campaign().territories[2].position).toEqual({ column, row });
    expect(campaign().territories.slice(0, 2).every(record => !!record.position)).toBe(true);
    expect(sectorLayout(campaign().territories).nodes.slice(0, 2).map(node => node.coordinate)).toEqual(before);
  });
  it('edits saved coordinates and records a move in history', async () => {
    const fixture = TestBed.createComponent(SectorMap);
    const map = fixture.componentInstance;
    map.openEditor(campaign().territories[0]);
    expect(map.form.getRawValue()).toMatchObject({ column: 1, row: 1 });
    map.form.patchValue({ column: 3, row: 4 });
    await map.save();
    expect(campaign().territories[0].position).toEqual({ column: 3, row: 4 });
    expect(campaign().territories[0].historyLog[0]).toContain('C-04');
    expect(campaign().territories[1].position).toEqual({ column: 2, row: 1 });
  });
  it('rejects occupied and invalid coordinates while retaining the draft', async () => {
    const fixture = TestBed.createComponent(SectorMap);
    const map = fixture.componentInstance;
    map.openEditor(campaign().territories[0]);
    map.form.patchValue({ column: 2, row: 1 });
    await map.save();
    expect(store.mutate).not.toHaveBeenCalled();
    expect(map.actionError()).toContain('occupied');
    expect(map.editorOpen()).toBe(true);
    for (const row of [0, -1, 1.5, 1001]) {
      map.form.controls.row.setValue(row);
      expect(map.form.invalid).toBe(true);
    }
  });
  it('purges a legacy territory without shifting the remaining coordinates', async () => {
    const fixture = TestBed.createComponent(SectorMap);
    const map = fixture.componentInstance;
    map.purgeId.set('old');
    await map.purge('old');
    expect(campaign().territories).toHaveLength(1);
    expect(sectorLayout(campaign().territories).nodes[0].coordinate).toBe('B-01');
  });
  it('randomizes an edit without occupying another legacy territory slot', () => {
    const fixture = TestBed.createComponent(SectorMap);
    const map = fixture.componentInstance;
    map.openEditor(campaign().territories[0]);
    map.randomizePosition();
    expect(map.form.getRawValue()).not.toMatchObject({ column: 2, row: 1 });
    expect(map.form.dirty).toBe(true);
  });
  it('groups type with control and status rather than the territory heading', async () => {
    const fixture = TestBed.createComponent(SectorMap);
    fixture.componentInstance.selectedId.set('old');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.selection-heading')?.textContent).toContain('Old zone');
    expect(element.querySelector('.selection-heading')?.textContent).not.toContain('Mine');
    expect(Array.from(element.querySelectorAll('.selection-stats dt')).map(label => label.textContent)).toEqual(['TYPE', 'CONTROL', 'STATUS']);
    expect(element.querySelector('.selection-stats dd')?.textContent).toContain('Mine');
  });
  it('offers, saves and reloads the home settlement status', async () => {
    const fixture = TestBed.createComponent(SectorMap);
    const map = fixture.componentInstance;
    map.openEditor(campaign().territories[0]);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(Array.from(element.querySelectorAll('select[formControlName="status"] option')).map(option => option.textContent)).toContain('HOME SETTLEMENT');
    map.form.controls.status.setValue('HOME SETTLEMENT');
    await map.save();
    expect(campaign().territories[0].status).toBe('HOME SETTLEMENT');
    map.openEditor(campaign().territories[0]);
    expect(map.form.controls.status.value).toBe('HOME SETTLEMENT');
    await fixture.whenStable();
    expect(element.querySelector('.selection-stats')?.textContent).toContain('HOME SETTLEMENT');
  });
  it('offers 30 icons and saves a selection independently of free-text type', async () => {
    const fixture = TestBed.createComponent(SectorMap);
    const map = fixture.componentInstance;
    map.openEditor(campaign().territories[0]);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.icon-option')).toHaveLength(30);
    expect(map.form.controls.icon.value).toBe('pickaxe');
    const choice = element.querySelector<HTMLInputElement>('[aria-label="Archaeotech Device icon"]')!;
    choice.click();
    map.form.controls.zoneType.setValue('A completely custom zone type');
    await map.save();
    expect(campaign().territories[0]).toMatchObject({ icon: 'archaeotech', zoneType: 'A completely custom zone type' });
    map.openEditor(campaign().territories[0]);
    expect(map.form.controls.icon.value).toBe('archaeotech');
    map.form.controls.zoneType.setValue('Renamed zone');
    await map.save();
    expect(campaign().territories[0].icon).toBe('archaeotech');
    await fixture.whenStable();
    expect(element.querySelector('[data-territory-id="old"] svg[lucideCpu]')).not.toBeNull();
    expect(element.querySelector('.selection-heading svg[lucideCpu]')).not.toBeNull();
    expect(element.querySelector('.ledger-inspect svg[lucideCpu]')).not.toBeNull();
  });
  it('keeps unsaved legacy icons unchanged and supports different icons for the same type', async () => {
    campaign.update(value => ({ ...value, territories: [{ ...value.territories[0], zoneType: 'Shrine' }, { ...value.territories[1], zoneType: 'Shrine', icon: 'bones' }] }));
    const fixture = TestBed.createComponent(SectorMap);
    const map = fixture.componentInstance;
    map.openEditor(campaign().territories[0]);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(map.form.controls.icon.value).toBe('church');
    expect(element.querySelector('[aria-label="Current legacy icon"]')).not.toBeNull();
    map.closeEditor();
    expect(campaign().territories[0].icon).toBeUndefined();
    expect(store.mutate).not.toHaveBeenCalled();
    await fixture.whenStable();
    expect(element.querySelector('[data-territory-id="old"] svg[lucideChurch]')).not.toBeNull();
    expect(element.querySelector('[data-territory-id="second"] svg[lucideBone]')).not.toBeNull();
  });
});