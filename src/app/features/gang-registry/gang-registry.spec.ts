import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fighterValue, Campaign, GangMember, emptyCampaign, emptyFighterCard } from '../../models/campaign.model';
import { fallbackLogo } from '../../models/gang-logo.model';
import { fallbackPortrait } from '../../models/portrait.model';
import { CampaignStore } from '../../services/campaign.store';
import { MediaGistService } from '../../services/media-gist.service';
import { PortraitSaveService } from '../../services/portrait-save.service';
import { GangRegistry } from './gang-registry';
import { MemberEditorComponent } from './member-editor';

describe('Roster game cards', () => {
  const member: GangMember = { id: 'ash', fighterName: 'Ash', title: 'Champion', status: 'AT LARGE', kills: 4, advancements: 1, baseValue: 125, customBountyOverride: null, crimes: ['Theft'], notableGear: 'Mesh', notes: 'Injury', portraitUrl: '' };
  const campaign = signal<Campaign>(emptyCampaign());
  const store = {
    campaign, gangs: computed(() => campaign().gangs), territories: computed(() => campaign().territories),
    territoryCount: () => 0, unlocked: signal(true), busy: signal(false), error: signal(''),
    mutate: vi.fn(async (update: (draft: Campaign) => void) => { const draft = structuredClone(campaign()); update(draft); campaign.set(draft); return true; })
  };
  const media = { get: () => fallbackPortrait('Ash'), getLogo: () => fallbackLogo('Crew'), loaded: signal(true), unlocked: signal(true), busy: signal(false), error: signal('') };
  const saver = {
    busy: signal(false), error: signal(''),
    saveLogo: vi.fn(async (update: (draft: Campaign) => void) => { const draft = structuredClone(campaign()); update(draft); campaign.set(draft); return true; }),
    save: vi.fn(async (update: (draft: Campaign) => void) => { const draft = structuredClone(campaign()); update(draft); campaign.set(draft); return true; })
  };
  beforeEach(() => {
    vi.clearAllMocks(); store.unlocked.set(true); store.busy.set(false);
    campaign.set({ ...emptyCampaign(), gangs: [{ id: 'crew', name: 'Crew', faction: '', playerName: '', colorHex: '#77918b', rating: 0, credits: 0, reputation: 0, motto: '', active: true, members: [structuredClone(member), { ...structuredClone(member), id: 'rook', fighterName: 'Rook' }] }] });
    TestBed.configureTestingModule({ providers: [{ provide: CampaignStore, useValue: store }, { provide: MediaGistService, useValue: media }, { provide: PortraitSaveService, useValue: saver }] });
  });
  it('selects fighters and shows only their cards while locked', async () => {
    store.unlocked.set(false);
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('[aria-label="Select Ash"]') as HTMLInputElement;
    select.checked = true; select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const view = Array.from(element.querySelectorAll('button')).find(button => button.textContent?.includes('View selected cards'))!;
    expect(view.disabled).toBe(false); view.click();
    await fixture.whenStable();
    expect(element.querySelectorAll('app-fighter-cards app-fighter-card')).toHaveLength(1);
    expect(element.querySelector('app-fighter-cards')?.textContent).toContain('Ash');
    expect(element.querySelector('app-fighter-cards')?.textContent).not.toContain('Edit Ash');
    const registry = fixture.componentInstance;
    registry.cardGang.set(null);
    registry.selectAll(campaign().gangs[0], true);
    registry.showCards(campaign().gangs[0]);
    await fixture.whenStable();
    expect(element.querySelectorAll('app-fighter-cards app-fighter-card')).toHaveLength(2);
    registry.selectAll(campaign().gangs[0], false);
    expect(registry.selectedCount(campaign().gangs[0])).toBe(0);
  });
  it('updates viewed cards after a save without losing selection', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    const registry = fixture.componentInstance;
    registry.selectAll(campaign().gangs[0], true);
    registry.showCards(campaign().gangs[0], member);
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], members: [{ ...member, fighterName: 'Updated Ash' }] }] }));
    await fixture.whenStable();
    expect(registry.viewedMembers().map(fighter => fighter.fighterName)).toEqual(['Updated Ash']);
    expect(registry.selectedFighters().has(member.id)).toBe(true);
  });
  it('saves edited profiles alongside existing campaign fields', async () => {
    const fixture = TestBed.createComponent(MemberEditorComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    fixture.componentRef.setInput('member', member);
    await fixture.whenStable();
    const editor = fixture.componentInstance;
    const card = emptyFighterCard(); card.characteristics.WS = '3+'; card.skills = 'Dodge'; card.currentXp = 4;
    editor.updateCard({ ...member, notes: 'Updated notes', card });
    await editor.save();
    expect(saver.save).toHaveBeenCalledOnce();
    expect(campaign().gangs[0].members![0]).toMatchObject({ ...member, notes: 'Updated notes', card: { ...card, targetXp: 7 } });
    expect(campaign().gangs[0].members![1].fighterName).toBe('Rook');
    card.skills = 'Changed outside';
    expect(campaign().gangs[0].members![0].card?.skills).toBe('Dodge');
  });
  it('previews portrait URLs immediately, restores the generator when cleared, and displays the saved URL', async () => {
    const fixture = TestBed.createComponent(MemberEditorComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    fixture.componentRef.setInput('member', member);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('[formControlName="portraitUrl"]') as HTMLInputElement;
    input.value = 'https://example.com/ash.png';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.url-preview img')?.getAttribute('src')).toBe(input.value);
    expect(fixture.nativeElement.querySelector('app-portrait-editor')).toBeNull();
    input.value = '';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-portrait-editor')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.url-preview')).toBeNull();
    input.value = 'https://example.com/ash.png';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    await fixture.componentInstance.save();
    expect(campaign().gangs[0].members![0].portraitUrl).toBe(input.value);
    const registry = TestBed.createComponent(GangRegistry);
    await registry.whenStable();
    expect(registry.nativeElement.querySelector('.member-portrait img')?.getAttribute('src')).toBe(input.value);
  });
  it('rejects invalid XP without saving and retains the draft', async () => {
    const fixture = TestBed.createComponent(MemberEditorComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    fixture.componentRef.setInput('member', member);
    await fixture.whenStable();
    fixture.componentInstance.cardDraft.set({ ...emptyFighterCard(), currentXp: -1 });
    await fixture.componentInstance.save();
    expect(saver.save).not.toHaveBeenCalled();
    expect(fixture.componentInstance.validXp()).toBe(false);
    expect(fixture.componentInstance.cardDraft().currentXp).toBe(-1);
  });
  it('moves costed weapons and wargear to the stash only on save and retries without duplication', async () => {
    const card = emptyFighterCard();
    card.weapons[0] = { ...card.weapons[0], name: 'Autogun', cost: 15, traits: 'Rapid Fire (1)' };
    const fighter = { ...member, notableGear: '', card, wargear: [{ id: 'mesh', name: 'Mesh armour', cost: 15 }] };
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], members: [fighter] }] }));
    const fixture = TestBed.createComponent(MemberEditorComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    fixture.componentRef.setInput('member', fighter);
    await fixture.whenStable();
    const editor = fixture.componentInstance;
    expect(fighterValue(editor.cardMember())).toBe(155);
    editor.stashItem('weapon', 0);
    editor.stashItem('wargear', 0);
    expect(fighterValue(editor.cardMember())).toBe(125);
    expect(campaign().gangs[0].stashEquipment).toBeUndefined();
    await editor.save();
    expect(campaign().gangs[0].stashEquipment).toHaveLength(2);
    expect(campaign().gangs[0].stashEquipment![0].weapon).toMatchObject({ name: 'Autogun', cost: 15, traits: 'Rapid Fire (1)' });
    await editor.save();
    expect(campaign().gangs[0].stashEquipment).toHaveLength(2);
    expect(fighterValue(campaign().gangs[0].members![0])).toBe(125);
  });
  it('equips stash items without changing treasury and saves the advancement count from entries', async () => {
    const weapon = { ...emptyFighterCard().weapons[0], name: 'Lasgun', cost: 20, longRange: '24"' };
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], credits: 80, stashEquipment: [{ id: 'lasgun', name: 'Lasgun', cost: 20, kind: 'weapon', weapon }, { id: 'mesh', name: 'Mesh', cost: 15, kind: 'wargear' }] }] }));
    const fixture = TestBed.createComponent(MemberEditorComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    fixture.componentRef.setInput('member', member);
    await fixture.whenStable();
    const editor = fixture.componentInstance;
    editor.equipItem('lasgun');
    editor.equipItem('mesh');
    editor.equipItem('mesh');
    editor.advanceDraft.set([{ id: 'bs', name: '+1 BS', cost: 20 }, { id: 'skill', name: 'Dodge', cost: 10 }]);
    expect(fighterValue(editor.cardMember())).toBe(190);
    await editor.save();
    await editor.save();
    expect(editor.error()).toBe('');
    expect(campaign().gangs[0].stashEquipment).toEqual([]);
    expect(campaign().gangs[0].credits).toBe(80);
    expect(campaign().gangs[0].members![0]).toMatchObject({ advancements: 2, baseValue: 125 });
    expect(campaign().gangs[0].members![0].card?.weapons.at(-1)).toEqual(weapon);
  });
  it('rejects equipment costs and refuses transfers after the stash changes', async () => {
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stashEquipment: [{ id: 'mesh', name: 'Mesh', cost: 15, kind: 'wargear' }] }] }));
    const fixture = TestBed.createComponent(MemberEditorComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    fixture.componentRef.setInput('member', member);
    await fixture.whenStable();
    const editor = fixture.componentInstance;
    editor.gearDraft.set([{ id: 'invalid', name: 'Mesh', cost: -1 }]);
    await editor.save();
    expect(saver.save).not.toHaveBeenCalled();
    editor.gearDraft.set([]);
    editor.equipItem('mesh');
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stashEquipment: [] }] }));
    await editor.save();
    expect(editor.error()).toContain('Stash equipment changed');
    expect(campaign().gangs[0].members![0].wargear).toBeUndefined();
  });
  it('saves recovery independently of bounty status and preserves it when editing a card', async () => {
    const fixture = TestBed.createComponent(MemberEditorComponent);
    fixture.componentRef.setInput('gang', campaign().gangs[0]);
    fixture.componentRef.setInput('member', { ...member, recovery: true, lastingInjuries: 'Spinal injury' });
    await fixture.whenStable();
    const editor = fixture.componentInstance;
    editor.updateCard({ ...editor.cardMember(), baseValue: 175 });
    await editor.save();
    expect(campaign().gangs[0].members![0]).toMatchObject({ recovery: true, lastingInjuries: 'Spinal injury', status: 'AT LARGE', baseValue: 175 });
  });
  it('edits the gang ledger without losing fighters and resets optional legacy fields', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const registry = fixture.componentInstance;
    registry.openEditor(campaign().gangs[0]);
    registry.form.patchValue({ stash: 'Spare lasgun' });
    registry.addTriumph('Conqueror', '2 / 5');
    await registry.save();
    expect(saver.saveLogo).toHaveBeenCalledOnce();
    expect(campaign().gangs[0]).toMatchObject({ rating: 250, wealth: 250, stash: 'Spare lasgun', triumphs: [{ triumph: 'Conqueror', progress: '2 / 5' }] });
    expect(campaign().gangs[0].members).toHaveLength(2);
    registry.openEditor(campaign().gangs[0]);
    expect(registry.form.controls.triumphs.getRawValue()).toEqual([{ triumph: 'Conqueror', progress: '2 / 5' }]);
    registry.closeDialog();
    registry.openEditor();
    expect(registry.form.getRawValue()).toMatchObject({ stash: '', triumphs: [] });
    registry.form.controls.credits.setValue(-1);
    expect(registry.form.invalid).toBe(true);
  });
  it('preserves the latest structured stash and derives totals on gang edits without changing treasury', async () => {
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stashEquipment: [{ id: 'old', name: 'Old mesh', cost: 15, kind: 'wargear' }] }] }));
    const registry = TestBed.createComponent(GangRegistry).componentInstance;
    registry.openEditor(campaign().gangs[0]);
    const stashEquipment = [{ id: 'new', name: 'New mesh', cost: 25, kind: 'wargear' as const }];
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stashEquipment }] }));
    registry.form.controls.name.setValue('Renamed crew');
    await registry.save();
    expect(saver.saveLogo).toHaveBeenCalledOnce();
    expect(campaign().gangs[0]).toMatchObject({ name: 'Renamed crew', stashEquipment, rating: 250, wealth: 275, credits: 0 });
    expect(campaign().gangs[0].members).toHaveLength(2);
  });

  it('does not restore converted legacy stash when saving an already-open gang form', async () => {
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stash: 'Spare mesh' }] }));
    const registry = TestBed.createComponent(GangRegistry).componentInstance;
    registry.openEditor(campaign().gangs[0]);
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stash: '', stashEquipment: [{ id: 'mesh', name: 'Spare mesh', cost: 0, kind: 'wargear' }] }] }));
    registry.form.controls.name.setValue('Renamed crew');
    await registry.save();
    expect(campaign().gangs[0]).toMatchObject({ name: 'Renamed crew', stash: '', stashEquipment: [{ id: 'mesh', name: 'Spare mesh', cost: 0, kind: 'wargear' }] });
  });

  it('renders structured fighter costs, advances, gear and stash alongside legacy notes', async () => {
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0],
      stashEquipment: [{ id: 'spare', name: 'Spare mesh', cost: 15, kind: 'wargear' }],
      members: [{ ...member, wargear: [{ id: 'gear', name: 'Respirator', cost: 10 }], advancementEntries: [{ id: 'advance-one', name: 'Strength', cost: 20 }, { id: 'advance-two', name: 'Toughness', cost: 25 }], card: { ...emptyFighterCard(), weapons: [{ ...emptyFighterCard().weapons[0], name: 'Lasgun', cost: 15 }] } }]
    }] }));
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.member-table tbody tr td:nth-child(3)')?.textContent).toBe('195');
    expect(element.querySelector('.campaign-column span')?.textContent).toBe('2 advances');
    expect(element.querySelector('tbody .campaign-column')?.textContent).toContain('Respirator');
    expect(element.querySelector('tbody .campaign-column')?.textContent).toContain('Mesh');
    expect(Array.from(element.querySelectorAll('.stash-summary table[aria-label="Wargear stash"] tbody td')).map(cell => cell.textContent?.trim())).toEqual(['Spare mesh', '15', '']);
    expect(element.querySelector('.stash-summary')?.textContent).not.toContain('Stash empty');
  });

  it('shows book columns and opens a live roster preview while locked', async () => {
    store.unlocked.set(false);
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    for (const heading of ['Cost', 'XP', 'REC', 'Lasting injuries', 'Campaign record']) expect(element.querySelector('.member-table thead')?.textContent).toContain(heading);
    element.querySelector<HTMLButtonElement>('[aria-label="View gang roster"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-gang-roster .fighters')?.textContent).toContain('Ash');
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], members: [{ ...member, fighterName: 'Renamed Ash' }] }] }));
    await fixture.whenStable();
    expect(element.querySelector('app-gang-roster .fighters')?.textContent).toContain('Renamed Ash');
    element.querySelector<HTMLButtonElement>('[aria-label="Close gang roster"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-gang-roster')).toBeNull();
  });
  it('shows status beneath the name only for a matching linked warrant', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.fighter-name .chip')).toHaveLength(0);
    campaign.update(value => ({ ...value, wantedBounties: [
      { ...member, id: 'legacy', gangId: 'crew' },
      { ...member, id: 'wrong-gang', gangId: 'other', memberId: 'rook' },
      { ...member, id: 'warrant', gangId: 'crew', memberId: member.id }
    ] }));
    await fixture.whenStable();
    const names = element.querySelectorAll('.fighter-name');
    expect(names[0].querySelector('strong')?.textContent).toBe('Ash');
    expect(names[0].querySelector('.chip')?.textContent).toBe('AT LARGE');
    expect(names[1].querySelector('.chip')).toBeNull();
    expect(element.querySelector('tbody .campaign-column')?.textContent).not.toContain('AT LARGE');
    campaign.update(value => ({ ...value, wantedBounties: [], gangs: [{ ...value.gangs[0], members: [{ ...member, status: 'CAPTURED' }] }] }));
    await fixture.whenStable();
    expect(element.querySelectorAll('.fighter-name .chip')).toHaveLength(0);
  });
  it('displays stash and triumph progress beneath the stats, including legacy empty states', async () => {
    store.unlocked.set(false);
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.stash-summary')?.textContent).toContain('Stash empty');
    expect(element.querySelector('.triumph-summary')?.textContent).toContain('No triumphs recorded');
    campaign.update(value => ({ ...value, gangs: [{ ...value.gangs[0], stash: 'Lasgun\nMesh armour', triumphs: [{ triumph: 'Conqueror', progress: '2 / 5 territories' }, { triumph: 'Survivor', progress: '1 / 3 battles' }] }] }));
    await fixture.whenStable();
    const ledger = element.querySelector('.gang-ledger')!;
    expect(ledger.previousElementSibling?.classList.contains('gang-metrics')).toBe(true);
    expect(ledger.nextElementSibling?.classList.contains('holdings')).toBe(true);
    expect(element.querySelector('.gang-record')?.firstElementChild?.classList.contains('record-top')).toBe(true);
    expect(ledger.querySelector('.stash-summary p')?.textContent).toBe('Lasgun\nMesh armour');
    expect(Array.from(ledger.querySelectorAll('dt')).map(entry => entry.textContent)).toEqual(['Conqueror', 'Survivor']);
    expect(Array.from(ledger.querySelectorAll('dd')).map(entry => entry.textContent)).toEqual(['2 / 5 territories', '1 / 3 battles']);
  });
  it('requires explicit retirement confirmation and lets the user cancel without saving', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const clickButton = (text: string) => Array.from(element.querySelectorAll('button')).find(button => button.textContent?.trim() === text)!.click();
    clickButton('Retire');
    await fixture.whenStable();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Retire gang');
    expect(store.mutate).not.toHaveBeenCalled();
    clickButton('Cancel');
    await fixture.whenStable();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(campaign().gangs[0].active).toBe(true);
    expect(store.mutate).not.toHaveBeenCalled();
    clickButton('Retire');
    await fixture.whenStable();
    clickButton('Confirm retirement');
    await fixture.whenStable();
    expect(store.mutate).toHaveBeenCalledOnce();
    expect(campaign().gangs[0].active).toBe(false);
  });
  it('requires a second removal step and the exact gang name before deleting', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = (text: string) => Array.from(element.querySelectorAll('button')).find(entry => entry.textContent?.trim() === text)!;
    button('Remove').click();
    await fixture.whenStable();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Permanently remove gang');
    expect(store.mutate).not.toHaveBeenCalled();
    await fixture.componentInstance.confirmAction();
    expect(store.mutate).not.toHaveBeenCalled();
    button('Continue to confirmation').click();
    await fixture.whenStable();
    const confirm = button('Remove permanently');
    expect(confirm.disabled).toBe(true);
    const wrongName = element.querySelector<HTMLInputElement>('#gang-removal-name')!;
    wrongName.value = 'crew';
    wrongName.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(confirm.disabled).toBe(true);
    await fixture.componentInstance.confirmAction();
    expect(store.mutate).not.toHaveBeenCalled();
    button('Cancel').click();
    await fixture.whenStable();
    expect(campaign().gangs).toHaveLength(1);
    button('Remove').click();
    await fixture.whenStable();
    button('Continue to confirmation').click();
    await fixture.whenStable();
    expect(button('Remove permanently').disabled).toBe(true);
    const exactName = element.querySelector<HTMLInputElement>('#gang-removal-name')!;
    exactName.value = 'Crew';
    exactName.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(button('Remove permanently').disabled).toBe(false);
    button('Remove permanently').click();
    await fixture.whenStable();
    expect(store.mutate).toHaveBeenCalledOnce();
    expect(campaign().gangs).toHaveLength(0);
  });
  it('groups gang actions at the top and hides write actions while locked', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const actions = element.querySelector('.record-actions')!;
    expect(actions.parentElement?.classList.contains('record-top')).toBe(true);
    expect(actions.parentElement?.querySelector('.record-heading')).not.toBeNull();
    expect(Array.from(actions.querySelectorAll('button')).map(button => button.textContent?.trim())).toEqual(['View', 'Edit', 'Retire', 'Remove']);
    for (const button of actions.querySelectorAll('button')) {
      expect(button.querySelector('svg')).not.toBeNull();
      expect(button.getAttribute('aria-label')).toBeTruthy();
      expect(button.title).toBeTruthy();
    }
    store.unlocked.set(false);
    await fixture.whenStable();
    expect(actions.querySelectorAll('button')).toHaveLength(1);
    expect(actions.querySelector('button')?.getAttribute('aria-label')).toBe('View gang roster');
    expect(element.querySelector('[aria-label="Remove fighter Ash"]')).toBeNull();
  });
  it('shows owned territory details as table rows and excludes other holdings', async () => {
    campaign.update(value => ({ ...value, territories: [
      { id: 'home', name: 'Smoke-Warren', zoneType: 'Settlement', ownerGangId: 'crew', status: 'HOME SETTLEMENT', description: 'Gang headquarters', boonSummary: 'Income: D6 x 10 credits', historyLog: [], position: { column: 3, row: 3 } },
      { id: 'mine', name: 'Ore mine', zoneType: 'Mine', ownerGangId: 'crew', status: 'CONTROLLED', description: '', boonSummary: '', historyLog: [] },
      { id: 'unclaimed', name: 'Unclaimed zone', zoneType: 'Ruins', ownerGangId: null, status: 'UNCLAIMED', description: '', boonSummary: '', historyLog: [] }
    ] }));
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const table = element.querySelector('.holdings-table')!;
    expect(Array.from(table.querySelectorAll('thead th')).map(cell => cell.textContent)).toEqual(['Sector', 'Territory', 'Type', 'Boon', 'Status']);
    expect(table.querySelectorAll('tbody tr')).toHaveLength(2);
    for (const value of ['C-03', 'Smoke-Warren', 'Settlement', 'HOME SETTLEMENT', 'Gang headquarters', 'Income: D6 x 10 credits', 'Ore mine', 'None recorded']) expect(table.textContent).toContain(value);
    expect(table.textContent).not.toContain('Unclaimed zone');
    expect(element.querySelector('.holdings .chip')).toBeNull();
    campaign.update(value => ({ ...value, territories: [] }));
    await fixture.whenStable();
    expect(element.querySelector('.holdings-table')).toBeNull();
    expect(element.querySelector('.holdings')?.textContent).toContain('No territory holdings');
  });
  it('confirms fighter removal, supports cancel, and clears only the removed selection', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const registry = fixture.componentInstance;
    registry.selectAll(campaign().gangs[0], true);
    element.querySelector<HTMLButtonElement>('[aria-label="Remove fighter Ash"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Permanently remove Ash');
    expect(store.mutate).not.toHaveBeenCalled();
    const cancel = Array.from(element.querySelectorAll('#gang-dialog button')).find(button => button.textContent?.trim() === 'Cancel') as HTMLButtonElement;
    cancel.click();
    await fixture.whenStable();
    expect(campaign().gangs[0].members).toHaveLength(2);
    expect(store.mutate).not.toHaveBeenCalled();
    element.querySelector<HTMLButtonElement>('[aria-label="Remove fighter Ash"]')!.click();
    await fixture.whenStable();
    const confirm = Array.from(element.querySelectorAll('#gang-dialog button')).find(button => button.textContent?.trim() === 'Remove fighter') as HTMLButtonElement;
    confirm.click();
    await fixture.whenStable();
    expect(store.mutate).toHaveBeenCalledOnce();
    expect(campaign().gangs[0].members?.map(fighter => fighter.id)).toEqual(['rook']);
    expect(registry.selectedFighters().has('ash')).toBe(false);
    expect(registry.selectedFighters().has('rook')).toBe(true);
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });
  it('blocks fighter removal when a warrant is linked, including a link added after opening', async () => {
    const fixture = TestBed.createComponent(GangRegistry);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[aria-label="Remove fighter Ash"]')!.click();
    await fixture.whenStable();
    campaign.update(value => ({ ...value, wantedBounties: [{ ...member, id: 'warrant', gangId: 'crew', memberId: 'ash' }] }));
    await fixture.whenStable();
    const confirm = Array.from(element.querySelectorAll('#gang-dialog button')).find(button => button.textContent?.trim() === 'Remove fighter') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('linked wanted warrant');
    await fixture.componentInstance.confirmAction();
    expect(campaign().gangs[0].members).toHaveLength(2);
    expect(fixture.componentInstance.saveError()).toContain('linked wanted warrant');
    expect(element.querySelector('[role="dialog"]')).not.toBeNull();
  });
});