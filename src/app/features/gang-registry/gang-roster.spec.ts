import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Gang, GangMember, Territory, emptyFighterCard } from '../../models/campaign.model';
import { CardAppearanceService } from './card-appearance';
import { GangRosterComponent } from './gang-roster';

describe('Gang roster', () => {
  const member: GangMember = { id: 'ash', fighterName: 'Ash of the Sump', title: 'Champion', status: 'CAPTURED', kills: 12, crimes: ['Theft'], advancements: 3, baseValue: 150, customBountyOverride: 999, notableGear: 'Mesh armour', notes: 'Not a lasting injury', portraitUrl: '', recovery: true, lastingInjuries: 'Hand injury\nOld battle wound', card: { ...emptyFighterCard(), currentXp: 7, targetXp: 12 } };
  const gang: Gang = { id: 'gang-one', name: 'Sump Saints', faction: 'House Cawdor', playerName: 'Player', colorHex: '#ffcc00', rating: 1280, credits: 85, reputation: 9, motto: '', active: true, wealth: 1765, stash: 'Spare autogun\n120 rounds', triumphs: [{ triumph: 'Conqueror', progress: '3 / 5 territories' }], members: [member] };
  const territory: Territory = { id: 'mine', name: 'Ore workings', ownerGangId: gang.id, zoneType: 'Industrial', status: 'CONTROLLED', boonSummary: '', description: '', historyLog: [] };
  let fixture: ComponentFixture<GangRosterComponent> | undefined;
  let opener: HTMLButtonElement | undefined;

  async function render(value: Gang = gang, territories?: Territory[]) {
    fixture = TestBed.createComponent(GangRosterComponent);
    fixture.componentRef.setInput('gang', value);
    if (territories) fixture.componentRef.setInput('territories', territories);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    opener?.remove();
    opener = undefined;
    vi.restoreAllMocks();
    localStorage.removeItem('necro_card_appearance');
  });

  it('renders all summary and fighter fields using roster rather than bounty values', async () => {
    const element = await render(gang, [territory, { ...territory, id: 'other', name: 'Enemy settlement', ownerGangId: 'other-gang' }]);
    const summary = element.querySelector('.gang-summary')!;
    for (const value of ['Sump Saints', 'House Cawdor', '150', '85', '9', 'Ore workings', 'Conqueror', '3 / 5 territories', 'Spare autogun\n120 rounds']) expect(summary.textContent).toContain(value);
    expect(summary.textContent).not.toContain('Enemy settlement');
    expect(Array.from(summary.querySelectorAll('.triumphs th')).map(cell => cell.textContent)).toEqual(['Triumph', 'Progress']);
    const row = element.querySelector('.fighters tbody tr')!;
    expect(Array.from(row.querySelectorAll('td')).map(cell => cell.textContent?.trim())).toEqual(['Ash of the Sump', 'ChampionRookie', '150', '7', '10', 'Yes', 'Hand injury\nOld battle wound']);
    expect(row.querySelector('[aria-label="In recovery"]')).not.toBeNull();
    for (const value of ['CAPTURED', 'Theft', '999', 'Not a lasting injury']) expect(element.textContent).not.toContain(value);
    expect(element.querySelectorAll('.fighters .empty-row')).toHaveLength(15);
  });

  it('renders total fighter value and structured stash alongside legacy stash notes', async () => {
    const element = await render({ ...gang,
      stashEquipment: [{ id: 'spare', name: 'Spare mesh', cost: 15, kind: 'wargear' }],
      members: [{ ...member, wargear: [{ id: 'mesh', name: 'Mesh', cost: 15 }], advancementEntries: [{ id: 'advance', name: 'Strength', cost: 20 }], card: { ...member.card!, weapons: [{ ...emptyFighterCard().weapons[0], name: 'Lasgun', cost: 10 }] } }]
    });
    expect(element.querySelector('.fighters tbody tr td:nth-child(3)')?.textContent).toBe('195');
    expect(element.querySelector('.stash')?.textContent).toContain('Spare mesh / 15 CR');
    expect(element.querySelector('.stash')?.textContent).toContain(gang.stash);
  });

  it('supplies safe legacy fallbacks without inferring recovery from bounty status', async () => {
    const element = await render({ ...gang, faction: '', wealth: undefined, stash: undefined, triumphs: undefined, members: [{ ...member, title: '', card: undefined, recovery: undefined, lastingInjuries: undefined }] });
    expect(Array.from(element.querySelectorAll('.gang-stats dd')).map(cell => cell.textContent)).toEqual(['150', '9', '85', '150']);
    expect(element.querySelector('.territories .writing-area')?.textContent?.trim()).toBe('-');
    expect(element.querySelector('.stash p')?.textContent).toBe('-');
    expect(element.querySelector('.triumphs tbody')?.textContent).toBe('--');
    expect(Array.from(element.querySelectorAll('.fighters tbody tr:first-child td')).map(cell => cell.textContent?.trim())).toEqual(['Ash of the Sump', 'UnspecifiedUnranked', '150', '0', '1', '-', '-']);
    expect(element.querySelector('[aria-label="Not in recovery"]')).not.toBeNull();
    expect(fixture!.componentInstance.territories()).toEqual([]);
  });

  it('renders one complete blank sheet when legacy members are absent', async () => {
    const element = await render({ ...gang, members: undefined });
    expect(element.querySelectorAll('.roster-sheet')).toHaveLength(1);
    expect(element.querySelectorAll('.fighters tbody tr')).toHaveLength(16);
    expect(element.querySelectorAll('.fighters .empty-row')).toHaveLength(16);
    expect(element.querySelector('.fighters tbody')?.textContent?.trim()).toBe('');
  });

  it.each([16, 17, 32, 65, 257])('paginates %i fighters without dropping or duplicating members', async count => {
    const members = Array.from({ length: count }, (_, index) => ({ ...member, id: `fighter-${index}`, fighterName: `Fighter ${index}` }));
    const element = await render({ ...gang, members });
    const pages = Math.ceil(count / 16);
    expect(element.querySelectorAll('.roster-sheet')).toHaveLength(pages);
    expect(Array.from(element.querySelectorAll('[data-member-id]')).map(row => row.getAttribute('data-member-id'))).toEqual(members.map(entry => entry.id));
    for (const sheet of element.querySelectorAll('.roster-sheet')) expect(sheet.querySelectorAll('.fighters tbody tr')).toHaveLength(16);
    expect(element.querySelectorAll('.fighters .empty-row')).toHaveLength(pages * 16 - count);
    expect(element.querySelectorAll('.page-number')[pages - 1].textContent).toBe(`${pages} / ${pages}`);
  });

  it('reacts to gang changes and retains long multiline content in full', async () => {
    const element = await render();
    const longName = 'UnbrokenFighterName'.repeat(30);
    const injuries = 'A lengthy lasting injury description\n'.repeat(40);
    fixture!.componentRef.setInput('gang', { ...gang, members: [{ ...member, fighterName: longName, lastingInjuries: injuries }], stash: injuries });
    await fixture!.whenStable();
    expect(element.querySelector('.fighters tbody td')?.textContent).toBe(longName);
    expect(element.querySelector('.fighters tbody td:last-child')?.textContent).toBe(injuries);
    expect(element.querySelector('.stash p')?.textContent).toBe(injuries);
    expect(gang.members).toHaveLength(1);
  });

  it('shares appearance preferences and preserves the existing Reference label', async () => {
    const preference = TestBed.inject(CardAppearanceService);
    preference.appearance.set('phosphor');
    const element = await render();
    expect(element.querySelector('.roster-sheet')?.classList.contains('phosphor')).toBe(true);
    const reference = Array.from(element.querySelectorAll('app-card-appearance button')).find(button => button.textContent === 'Reference') as HTMLButtonElement;
    reference.click();
    await fixture!.whenStable();
    expect(preference.appearance()).toBe('reference');
    expect(reference.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('.roster-sheet')?.classList.contains('phosphor')).toBe(false);
    expect(element.style.getPropertyValue('--roster-surface')).toContain('fighter-card-surface.svg');
  });

  it.each(['button', 'escape', 'backdrop'])('closes via %s and restores focus exactly once', async method => {
    opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const element = await render();
    const closed = vi.fn();
    fixture!.componentInstance.closed.subscribe(closed);
    const dialog = element.querySelector<HTMLElement>('[role="dialog"]')!;
    dialog.focus();
    dialog.click();
    expect(closed).not.toHaveBeenCalled();
    if (method === 'button') element.querySelector<HTMLButtonElement>('[aria-label="Close gang roster"]')!.click();
    if (method === 'escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (method === 'backdrop') element.querySelector<HTMLElement>('.roster-backdrop')!.click();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(opener);
    fixture!.componentInstance.close();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('focuses the dialog, traps both tab directions, and contains external focus', async () => {
    const element = await render();
    const dialog = element.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(document.activeElement).toBe(dialog);
    const first = element.querySelector<HTMLButtonElement>('button')!;
    const last = element.querySelector<HTMLElement>('.sheet-scroll')!;
    const tab = (shiftKey = false) => {
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    };
    tab();
    expect(document.activeElement).toBe(first);
    tab(true);
    expect(document.activeElement).toBe(last);
    tab();
    expect(document.activeElement).toBe(first);
    opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    expect(document.activeElement).toBe(dialog);
  });

  it('prints through the matching icon and removes dedicated global print styles on destruction', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const element = await render();
    const button = element.querySelector<HTMLButtonElement>('[aria-label="Print gang roster"]')!;
    expect(button.querySelector('svg[lucidePrinter]')).not.toBeNull();
    button.click();
    expect(print).toHaveBeenCalledOnce();
    const printStyle = document.head.querySelector('[data-gang-roster-print]');
    expect(printStyle?.textContent).toContain('@page gang-roster { size: A4 landscape; margin: 8mm; }');
    expect(printStyle?.textContent).toContain('display: none !important');
    fixture!.destroy();
    fixture = undefined;
    expect(document.head.querySelector('[data-gang-roster-print]')).toBeNull();
  });
});