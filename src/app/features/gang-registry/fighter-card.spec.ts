import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { GangMember, emptyFighterCard } from '../../models/campaign.model';
import { FighterCardComponent } from './fighter-card';

describe('Fighter card', () => {
  const member: GangMember = { id: 'one', fighterName: 'Ash', title: 'Champion', status: 'CAPTURED', kills: 12, crimes: ['Theft'], advancements: 0, baseValue: 150, customBountyOverride: null, notableGear: 'Mesh armour', notes: 'Old injury', portraitUrl: '' };
  it('renders the reference sections without bounty fields for a legacy fighter', async () => {
    const fixture = TestBed.createComponent(FighterCardComponent);
    fixture.componentRef.setInput('member', member);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Ash');
    expect(element.textContent).toContain('CREDS');
    expect(element.textContent).toContain('Old injury');
    expect(element.textContent).not.toContain('CAPTURED');
    expect(element.textContent).not.toContain('Theft');
    expect(element.textContent).not.toContain('kills');
    expect(element.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(element.querySelectorAll('.profile label')).toHaveLength(13);
    expect(element.querySelector('.fighter-card')?.classList.contains('phosphor')).toBe(true);
    fixture.componentInstance.appearance.set('reference');
    await fixture.whenStable();
    expect(element.querySelector('.fighter-card')?.classList.contains('phosphor')).toBe(false);
    expect(element.style.getPropertyValue('--reference-card-surface')).toContain('fighter-card-surface.svg');
    expect(element.style.getPropertyValue('--reference-card-seal')).toContain('fighter-card-seal.svg');
    expect(element.querySelectorAll('input, button, img')).toHaveLength(0);
  });
  it('emits independent editable profiles including extra weapon rows', async () => {
    const fixture = TestBed.createComponent(FighterCardComponent);
    fixture.componentRef.setInput('member', { ...member, card: emptyFighterCard() });
    fixture.componentRef.setInput('editable', true);
    await fixture.whenStable();
    let updated = member;
    fixture.componentInstance.changed.subscribe(value => { updated = value; fixture.componentRef.setInput('member', value); });
    const input = fixture.nativeElement.querySelector('[aria-label="Weapon Skill"]') as HTMLInputElement;
    input.value = '3+';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(updated.card?.characteristics.WS).toBe('3+');
    fixture.componentInstance.addWeapon();
    await fixture.whenStable();
    expect(updated.card?.weapons).toHaveLength(5);
    fixture.componentInstance.weaponField(4, 'name', 'Stub gun');
    await fixture.whenStable();
    expect(updated.card?.weapons[4].name).toBe('Stub gun');
    fixture.componentInstance.removeWeapon(4);
    expect(updated.card?.weapons).toHaveLength(4);
    expect(member.card).toBeUndefined();
  });
  it('edits costed entries and renders the calculated total', async () => {
    const fixture = TestBed.createComponent(FighterCardComponent);
    fixture.componentRef.setInput('member', { ...member, card: emptyFighterCard() });
    fixture.componentRef.setInput('editable', true);
    let updated = member;
    fixture.componentInstance.changed.subscribe(value => { updated = value; fixture.componentRef.setInput('member', value); });
    await fixture.whenStable();
    fixture.componentInstance.weaponField(0, 'name', 'Lasgun');
    await fixture.whenStable();
    fixture.componentInstance.weaponCost(0, 20);
    await fixture.whenStable();
    fixture.componentInstance.addEntry('wargear');
    await fixture.whenStable();
    fixture.componentInstance.entryField('wargear', 0, 'name', 'Mesh armour');
    await fixture.whenStable();
    fixture.componentInstance.entryField('wargear', 0, 'cost', 15);
    await fixture.whenStable();
    fixture.componentInstance.addEntry('advancementEntries');
    await fixture.whenStable();
    fixture.componentInstance.entryField('advancementEntries', 0, 'name', '+1 BS');
    await fixture.whenStable();
    fixture.componentInstance.entryField('advancementEntries', 0, 'cost', 20);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.credits strong').textContent).toBe('205');
    expect(updated.advancements).toBe(1);
    expect(updated.baseValue).toBe(150);
    fixture.componentInstance.removeEntry('advancementEntries', 0);
    expect(updated.advancements).toBe(0);
  });
  it('offers new equipment and type-filtered stash pickers without other items or advances', async () => {
    const fixture = TestBed.createComponent(FighterCardComponent);
    fixture.componentRef.setInput('member', member);
    fixture.componentRef.setInput('editable', true);
    fixture.componentRef.setInput('stashEnabled', true);
    fixture.componentRef.setInput('stash', [
      { id: 'gun', name: 'Lasgun', cost: 15, kind: 'weapon' },
      { id: 'mesh', name: 'Mesh', cost: 15, kind: 'wargear' },
      { id: 'relic', name: 'Relic', cost: 50, kind: 'other' }
    ]);
    let equipped = '';
    fixture.componentInstance.equipped.subscribe(id => { equipped = id; });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('New weapon');
    expect(fixture.nativeElement.textContent).toContain('New wargear');
    expect(fixture.nativeElement.querySelector('select[aria-label="Weapon from stash"]').textContent).toContain('Lasgun');
    expect(fixture.nativeElement.querySelector('select[aria-label="Weapon from stash"]').textContent).not.toContain('Mesh');
    expect(fixture.nativeElement.querySelector('select[aria-label="Wargear from stash"]').textContent).toContain('Mesh');
    expect(fixture.nativeElement.querySelector('select[aria-label="Wargear from stash"]').textContent).not.toContain('Relic');
    fixture.componentInstance.equipFromStash('relic');
    expect(equipped).toBe('');
    for (const [label, id] of [['Weapon from stash', 'gun'], ['Wargear from stash', 'mesh']]) {
      const choice = fixture.nativeElement.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement;
      choice.value = id;
      choice.dispatchEvent(new Event('change'));
      expect(equipped).toBe(id);
      expect(choice.value).toBe('');
    }
    expect(fixture.nativeElement.querySelector('[aria-label^="Equip selected"]')).toBeNull();
  });
  it('reorders weapons and wargear without losing profiles or costs, and removes every entry', async () => {
    const fixture = TestBed.createComponent(FighterCardComponent);
    const card = emptyFighterCard();
    card.weapons = [
      { ...card.weapons[0], name: 'Lasgun', cost: 15, strength: '3' },
      { ...card.weapons[0], name: 'Bolter', cost: 55, strength: '4' }
    ];
    const original = { ...member, card, wargear: [{ id: 'mesh', name: 'Mesh', cost: 15 }, { id: 'filter', name: 'Filter', cost: 10 }] };
    let updated = original;
    fixture.componentRef.setInput('member', original);
    fixture.componentRef.setInput('editable', true);
    fixture.componentInstance.changed.subscribe(value => { updated = value as typeof original; fixture.componentRef.setInput('member', value); });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[aria-label="Move weapon 1 up"]').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('[aria-label="Move wargear 2 down"]').disabled).toBe(true);
    fixture.nativeElement.querySelector('[aria-label="Move weapon 2 up"]').click();
    await fixture.whenStable();
    expect(updated.card.weapons).toEqual([card.weapons[1], card.weapons[0]]);
    fixture.nativeElement.querySelector('[aria-label="Move weapon 1 down"]').click();
    await fixture.whenStable();
    expect(updated.card.weapons).toEqual(card.weapons);
    fixture.nativeElement.querySelector('[aria-label="Move wargear 1 down"]').click();
    await fixture.whenStable();
    expect(updated.wargear).toEqual([original.wargear[1], original.wargear[0]]);
    fixture.nativeElement.querySelector('[aria-label="Move wargear 2 up"]').click();
    await fixture.whenStable();
    expect(updated.wargear).toEqual(original.wargear);
    for (let remaining = 1; remaining >= 0; remaining--) {
      fixture.nativeElement.querySelector('[aria-label="Remove weapon 1"]').click();
      fixture.nativeElement.querySelector('[aria-label="Remove Wargear 1"]').click();
      await fixture.whenStable();
      expect(updated.card.weapons).toHaveLength(remaining);
      expect(updated.wargear).toHaveLength(remaining);
      expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(remaining);
    }
    fixture.componentInstance.addWeapon();
    await fixture.whenStable();
    expect(updated.card.weapons).toHaveLength(1);
    expect(original.card.weapons).toHaveLength(2);
    expect(original.wargear).toHaveLength(2);
  });
  it('updates target XP and title from current XP without overwriting fighter type', async () => {
    const fixture = TestBed.createComponent(FighterCardComponent);
    fixture.componentRef.setInput('member', { ...member, card: emptyFighterCard() });
    fixture.componentRef.setInput('editable', true);
    let updated = member;
    fixture.componentInstance.changed.subscribe(value => { updated = value; fixture.componentRef.setInput('member', value); });
    await fixture.whenStable();
    for (const [xp, target, title] of [[4, 7, 'Rookie'], [13, 19, 'Gang Member'], [229, 0, 'Legend of the Underhive']] as const) {
      const input = fixture.nativeElement.querySelector('[aria-label="Current XP"]') as HTMLInputElement;
      input.value = String(xp);
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(updated.card?.targetXp).toBe(target);
      expect(updated.title).toBe('Champion');
      expect(fixture.nativeElement.querySelector('[aria-label="XP title"]').textContent).toBe(title);
      expect(fixture.nativeElement.querySelector('[aria-label="Target XP"]').textContent).toBe(target ? String(target) : 'MAX');
    }
    expect(fixture.nativeElement.querySelectorAll('[aria-label^="Stash Advancement"]')).toHaveLength(0);
  });
});