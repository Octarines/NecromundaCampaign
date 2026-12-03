import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, GangMember, emptyCampaign, emptyFighterCard } from '../../models/campaign.model';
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
    territoryCount: () => 0, unlocked: signal(true), busy: signal(false), error: signal('')
  };
  const media = { get: () => fallbackPortrait('Ash'), getLogo: () => fallbackLogo('Crew'), loaded: signal(true), unlocked: signal(true), busy: signal(false), error: signal('') };
  const saver = {
    busy: signal(false), error: signal(''),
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
    expect(campaign().gangs[0].members![0]).toMatchObject({ ...member, notes: 'Updated notes', card });
    expect(campaign().gangs[0].members![1].fighterName).toBe('Rook');
    card.skills = 'Changed outside';
    expect(campaign().gangs[0].members![0].card?.skills).toBe('Dodge');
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
});