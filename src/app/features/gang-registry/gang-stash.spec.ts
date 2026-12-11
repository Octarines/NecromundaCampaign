import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, GangMember, StashEquipment, emptyCampaign } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { GangStashComponent } from './gang-stash';

describe('Gang stash', () => {
  const fighter: GangMember = { id: 'ash', fighterName: 'Ash', title: '', status: 'AT LARGE', kills: 0, advancements: 0, baseValue: 100, customBountyOverride: null, crimes: [], notableGear: '', notes: '', portraitUrl: '' };
  const mesh: StashEquipment = { id: 'mesh', name: 'Mesh', cost: 15, kind: 'wargear' };
  const campaign = signal<Campaign>(emptyCampaign());
  const store = { campaign, unlocked: signal(true), busy: signal(false), error: signal(''), mutate: vi.fn(async (update: (draft: Campaign) => void) => { const draft = structuredClone(campaign()); update(draft); campaign.set(draft); return true; }) };
  beforeEach(() => {
    vi.clearAllMocks(); store.unlocked.set(true); store.busy.set(false); store.error.set('');
    campaign.set({ ...emptyCampaign(), gangs: [{ id: 'crew', name: 'Crew', faction: '', playerName: '', colorHex: '#77918b', rating: 100, credits: 80, reputation: 0, motto: '', active: true, members: [structuredClone(fighter)], stashEquipment: [structuredClone(mesh)] }] });
    TestBed.configureTestingModule({ providers: [{ provide: CampaignStore, useValue: store }] });
  });
  async function setup() {
    const fixture = TestBed.createComponent(GangStashComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    await fixture.whenStable();
    return { fixture, editor: fixture.componentInstance };
  }
  it('adds, edits, reloads and removes persisted entries without changing credits', async () => {
    const { editor, fixture } = await setup();
    editor.open('add'); editor.form.patchValue({ name: ' Respirator ', cost: 10 });
    await editor.save();
    const entry = campaign().gangs[0].stashEquipment![1];
    expect(entry).toMatchObject({ name: 'Respirator', cost: 10, kind: 'wargear' });
    editor.open('edit', entry); editor.form.patchValue({ name: 'Filter', cost: 20 }); await editor.save();
    fixture.destroy();
    const reloaded = await setup();
    expect(reloaded.fixture.nativeElement.querySelector('[aria-label="Wargear stash"]').textContent).toContain('Filter20');
    reloaded.editor.open('remove', campaign().gangs[0].stashEquipment![1]); await reloaded.editor.save();
    expect(campaign().gangs[0].stashEquipment).toEqual([mesh]);
    expect(campaign().gangs[0]).toMatchObject({ credits: 80, rating: 100 });
  });
  it('edits full weapon profiles and displays grouped tables without gang assignment', async () => {
    const { editor } = await setup();
    editor.open('add'); editor.form.patchValue({ name: 'Lasgun', cost: 15, kind: 'weapon', shortRange: '12', longRange: '24', strength: '3', armourPiercing: '-1', damage: '1', traits: 'Plentiful' }); await editor.save();
    const weapon = campaign().gangs[0].stashEquipment![1];
    editor.open('edit', weapon); editor.form.controls.traits.setValue('Rapid Fire'); await editor.save();
    expect(campaign().gangs[0].stashEquipment![1].weapon).toEqual({ name: 'Lasgun', cost: 15, shortRange: '12', longRange: '24', strength: '3', armourPiercing: '-1', damage: '1', traits: 'Rapid Fire' });
    const { fixture } = await setup();
    expect(fixture.nativeElement.querySelectorAll('table')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('[aria-label="Weapons stash"]').textContent).toContain('Lasgun');
    const table = fixture.nativeElement.querySelector('[aria-label="Weapons stash"]') as HTMLTableElement;
    expect(Array.from(table.querySelectorAll('thead th')).map(cell => cell.textContent)).toEqual(['Item', 'SR', 'LR', 'Str', 'AP', 'L', 'Traits', 'CR', 'Actions']);
    expect(Array.from(table.querySelectorAll('tbody td')).map(cell => cell.textContent?.trim())).toEqual(['Lasgun', '12', '24', '3', '-1', '1', 'Rapid Fire', '15', '']);
    expect(table.querySelectorAll('.entry-actions button')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).not.toContain('Add to member');
    expect(campaign().gangs[0].credits).toBe(80);
  });
  it.each(['weapon', 'wargear', 'other'] as const)('only displays the populated %s category and hides it when emptied', async kind => {
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stashEquipment: [{ id: 'item', name: 'Item', cost: 0, kind }] }] }));
    const { fixture } = await setup();
    expect(fixture.nativeElement.querySelectorAll('.stash-section')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('h4').textContent).toBe(kind === 'weapon' ? 'Weapons' : kind === 'wargear' ? 'Wargear' : 'Other');
    fixture.componentRef.setInput('gang', { ...campaign().gangs[0], stashEquipment: [] });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('.stash-section')).toHaveLength(0);
    expect(fixture.nativeElement.querySelectorAll('table')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('Stash empty');
    expect(fixture.nativeElement.querySelector('[aria-label="Add stash entry"]')).not.toBeNull();
  });
  it('adds and edits other items without changing the fighter loadout', async () => {
    const { editor } = await setup();
    editor.open('add'); editor.form.patchValue({ kind: 'other', name: 'Relic', cost: 40 }); await editor.save();
    const entry = campaign().gangs[0].stashEquipment![1];
    expect(entry).toMatchObject({ kind: 'other', name: 'Relic', cost: 40 });
    editor.open('edit', entry); editor.form.controls.cost.setValue(50); await editor.save();
    const { fixture } = await setup();
    expect(fixture.nativeElement.querySelector('[aria-label="Other stash"]').textContent).toContain('Relic50');
    expect(campaign().gangs[0].members![0]).toEqual(fighter);
  });
  it('rejects locked, busy, blank, fractional, negative and unsafe costs', async () => {
    const { editor } = await setup();
    store.unlocked.set(false); editor.open('add'); expect(editor.dialog()).toBeNull();
    store.unlocked.set(true); store.busy.set(true); editor.open('add'); expect(editor.dialog()).toBeNull();
    store.busy.set(false); editor.open('add');
    for (const cost of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1, null]) { editor.form.patchValue({ name: 'Gear', cost: cost as number }); await editor.save(); }
    editor.form.patchValue({ name: '  ', cost: 0 }); await editor.save();
    editor.form.patchValue({ name: 'Gear', cost: 0 }); store.unlocked.set(false); await editor.save();
    store.unlocked.set(true); store.busy.set(true); await editor.save();
    expect(store.mutate).not.toHaveBeenCalled();
  });
  it('converts legacy lines only on confirmed save and preserves existing equipment', async () => {
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stash: 'Spare lasgun\n\n Medkit ' }] }));
    const { editor, fixture } = await setup();
    expect(fixture.nativeElement.querySelector('p.legacy').textContent).toContain('Spare lasgun');
    editor.open('convert'); editor.close(); expect(campaign().gangs[0].stash).toContain('Spare lasgun');
    editor.open('convert'); await editor.save();
    expect(campaign().gangs[0].stash).toBe('');
    expect(campaign().gangs[0].stashEquipment).toMatchObject([mesh, { name: 'Spare lasgun', cost: 0, kind: 'wargear' }, { name: 'Medkit', cost: 0, kind: 'wargear' }]);
  });
  it('rejects stale stash and legacy changes without partial mutations', async () => {
    const { editor } = await setup();
    editor.open('edit', mesh); editor.form.controls.name.setValue('Edited');
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stashEquipment: [{ ...mesh, cost: 25 }] }] }));
    await editor.save(); expect(editor.error()).toContain('Stash equipment changed'); editor.close();
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stash: 'Medkit' }] }));
    editor.open('convert');
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stash: 'Grenades' }] }));
    await editor.save(); expect(editor.error()).toContain('Legacy stash changed'); expect(campaign().gangs[0].stash).toBe('Grenades');
  });
  it('keeps canceled drafts private and traps focus, closes on Escape and restores the trigger', async () => {
    const { fixture, editor } = await setup();
    const trigger = fixture.nativeElement.querySelector('[aria-label="Add stash entry"]') as HTMLButtonElement;
    trigger.focus(); trigger.click(); await fixture.whenStable();
    const modal = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    const buttons = modal.querySelectorAll<HTMLButtonElement>('button');
    expect(modal.contains(document.activeElement)).toBe(true);
    buttons[buttons.length - 1].focus();
    modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(buttons[0]);
    editor.form.patchValue({ name: 'Uncommitted', cost: 30 });
    modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await fixture.whenStable();
    expect(editor.dialog()).toBeNull(); expect(document.activeElement).toBe(trigger);
    expect(campaign().gangs[0].stashEquipment).toEqual([mesh]); expect(store.mutate).not.toHaveBeenCalled();
  });
  it('retains failed conversion drafts without clearing text and retries once', async () => {
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stash: 'Medkit' }] }));
    const { editor } = await setup();
    editor.open('convert');
    store.mutate.mockResolvedValueOnce(false); store.error.set('Offline');
    await editor.save();
    expect(editor.error()).toBe('Offline'); expect(editor.dialog()).toBe('convert');
    expect(campaign().gangs[0].stash).toBe('Medkit'); expect(campaign().gangs[0].stashEquipment).toEqual([mesh]);
    await editor.save(); await editor.save();
    expect(campaign().gangs[0].stashEquipment).toHaveLength(2); expect(campaign().gangs[0].stash).toBe('');
  });
  it('refuses deleted stash items and deleted gangs', async () => {
    const { editor } = await setup();
    editor.open('edit', mesh);
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stashEquipment: [] }] }));
    await editor.save(); expect(editor.error()).toContain('Stash equipment changed');
    expect(campaign().gangs[0].members![0].wargear).toBeUndefined(); editor.close();
    editor.open('add'); editor.form.controls.name.setValue('Medkit');
    campaign.update(value => ({ ...value, gangs: [] }));
    await editor.save(); expect(editor.error()).toContain('gang no longer exists');
  });
  it('guards repeated saves while a request is pending and rejects advancement kinds', async () => {
    const { editor, fixture } = await setup();
    editor.open('add'); await fixture.whenStable();
    const options = Array.from(fixture.nativeElement.querySelectorAll('select[formControlName="kind"] option') as NodeListOf<HTMLOptionElement>).map(option => option.value);
    expect(options).toEqual(['wargear', 'weapon', 'other']);
    editor.form.patchValue({ name: 'Advance', kind: 'advancement' as 'wargear' }); await editor.save();
    expect(store.mutate).not.toHaveBeenCalled();
    editor.form.patchValue({ name: 'Medkit', kind: 'wargear' });
    let finish!: (saved: boolean) => void;
    store.mutate.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = resolve; }));
    const request = editor.save(); await editor.save(); editor.close();
    expect(store.mutate).toHaveBeenCalledOnce(); expect(editor.dialog()).toBe('add');
    finish(false); await request; expect(editor.dialog()).toBe('add');
  });
});