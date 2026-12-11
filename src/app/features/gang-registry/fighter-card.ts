import { Component, computed, inject, input, output } from '@angular/core';
import { CardAppearanceService } from './card-appearance';
import { fighterRank } from '../../models/fighter-rank';
import { LucidePlus, LucideTrash2, LucideArchive, LucideArrowUp, LucideArrowDown } from '@lucide/angular';
import { StashEquipment, CostEntry, advancementEntries, fighterValue, FIGHTER_CHARACTERISTICS, FighterCard, FighterCharacteristic, FighterWeapon, GangMember, emptyFighterCard, emptyFighterWeapon } from '../../models/campaign.model';

@Component({
  selector: 'app-fighter-card',
  standalone: true,
  imports: [LucidePlus, LucideTrash2, LucideArchive, LucideArrowUp, LucideArrowDown],
  host: { style: '--reference-card-surface: url("fighter-card-surface.svg"); --reference-card-seal: url("fighter-card-seal.svg"); --reference-card-cog: url("fighter-card-cog.svg")' },
  template: `
    <article class="fighter-card" [class.phosphor]="appearance.appearance() === 'phosphor'" [attr.aria-label]="member().fighterName + ' fighter card'">
      <header class="identity">
        <div class="name">@if (editable()) { <input aria-label="Card fighter name" [value]="member().fighterName" (input)="field('fighterName', $any($event.target).value)"> } @else { <h2>{{ member().fighterName }}</h2> }</div>
        <div class="credits"><strong>{{ value(member()) }}</strong><span>CREDS</span></div>
        <div class="type"><b>TYPE:</b>@if (editable()) { <input aria-label="Fighter type" [value]="member().title" (input)="field('title', $any($event.target).value)"> } @else { <span>{{ member().title || 'Unspecified' }}</span> }</div>
      </header>
      @if (editable()) { <label class="base-cost">Base cost <input type="number" min="0" step="1" aria-label="Base fighter cost" [value]="member().baseValue" (input)="field('baseValue', $any($event.target).valueAsNumber)"></label> }
      <div class="profile" aria-label="Fighter characteristics">
        @for (stat of stats; track stat; let index = $index) {
          <label [class.mental]="index >= 9"><b [title]="statNames[index]">{{ stat }}</b>@if (editable()) { <input [attr.aria-label]="statNames[index]" [value]="card().characteristics[stat]" (input)="characteristic(stat, $any($event.target).value)"> } @else { <span>{{ card().characteristics[stat] || '\u2014' }}</span> }</label>
        }
      </div>
      <div class="weapons-scroll"><table aria-label="Weapons"><colgroup><col class="weapon-name"><col span="5" class="weapon-stat"><col class="weapon-traits">@if (editable()) { <col class="weapon-action"> }</colgroup>
        <thead><tr>@for (column of columns; track column.key) { <th scope="col" [title]="column.title">{{ column.label }}</th> }@if (editable()) { <th scope="col"><span class="sr-only">Actions</span></th> }</tr></thead>
        <tbody>@for (weapon of weapons(); track $index; let row = $index) { <tr>@for (column of columns; track column.key) { <td>@if (editable()) { <textarea rows="2" [attr.aria-label]="'Weapon ' + (row + 1) + ' ' + column.title" [value]="weapon[column.key]" (input)="weaponField(row, column.key, $any($event.target).value)"></textarea> } @else { <span>{{ weapon[column.key] }}</span> }@if (column.key === 'name' && (editable() || weapon.name)) { <label class="item-cost">CR @if (editable()) { <input type="number" min="0" step="1" [attr.aria-label]="'Weapon ' + (row + 1) + ' cost'" [value]="weapon.cost ?? 0" (input)="weaponCost(row, $any($event.target).valueAsNumber)"> } @else { <span>{{ weapon.cost ?? 0 }}</span> }</label> }</td> }@if (editable()) { <td><div class="weapon-controls">
          <button type="button" class="card-icon" [attr.aria-label]="'Move weapon ' + (row + 1) + ' up'" title="Move up" [disabled]="row === 0" (click)="moveWeapon(row, -1)"><svg lucideArrowUp></svg></button>
          <button type="button" class="card-icon" [attr.aria-label]="'Move weapon ' + (row + 1) + ' down'" title="Move down" [disabled]="row === weapons().length - 1" (click)="moveWeapon(row, 1)"><svg lucideArrowDown></svg></button>
          @if (stashEnabled() && weapon.name.trim()) { <button type="button" class="card-icon" [attr.aria-label]="'Stash weapon ' + (row + 1)" title="Move to stash" (click)="stashed.emit({ kind: 'weapon', row })"><svg lucideArchive></svg></button> }<button type="button" class="card-icon" [attr.aria-label]="'Remove weapon ' + (row + 1)" title="Remove weapon" (click)="removeWeapon(row)"><svg lucideTrash2></svg></button>
        </div></td> }</tr> }</tbody>
      </table></div>
      @if (editable()) {
        <div class="equipment-actions"><button type="button" class="add-weapon" (click)="addWeapon()"><svg lucidePlus></svg> New weapon</button>
          @if (stashEnabled()) { <label class="stash-choice add-weapon"><svg lucideArchive></svg><select aria-label="Weapon from stash" [disabled]="!stashEntries('weapon').length" (change)="equipFromStash($any($event.target).value); $any($event.target).value = ''"><option value="">{{ stashEntries('weapon').length ? 'Weapon from stash' : 'No weapons in stash' }}</option>@for (entry of stashEntries('weapon'); track entry.id) { <option [value]="entry.id">{{ entry.name }} / {{ entry.cost }} CR</option> }</select></label> }
        </div>
      }
      <div class="details">
        <label><b>SKILLS:</b>@if (editable()) { <textarea rows="2" aria-label="Skills" [value]="card().skills" (input)="profileField('skills', $any($event.target).value)"></textarea> } @else { <span>{{ card().skills || '\u2014' }}</span> }</label>
        @if (member().notableGear) { <label><b>LEGACY GEAR:</b><span>{{ member().notableGear }}</span></label> }
        @for (section of entrySections; track section.key) {
          <section class="entry-section" [attr.aria-label]="section.label">
            <b>{{ section.label }}@if (section.key === 'advancementEntries') { ({{ entries(section.key).length }}) }</b>
            @for (entry of entries(section.key); track entry.id; let row = $index) {
              <div class="cost-entry">
                @if (editable()) {
                  <input [attr.aria-label]="section.label + ' ' + (row + 1) + ' name'" [value]="entry.name" (input)="entryField(section.key, row, 'name', $any($event.target).value)">
                  <label class="item-cost">CR <input type="number" min="0" step="1" [attr.aria-label]="section.label + ' ' + (row + 1) + ' cost'" [value]="entry.cost" (input)="entryField(section.key, row, 'cost', $any($event.target).valueAsNumber)"></label>
                  @if (section.key === 'wargear') {
                    <button type="button" class="card-icon" [attr.aria-label]="'Move wargear ' + (row + 1) + ' up'" title="Move up" [disabled]="row === 0" (click)="moveWargear(row, -1)"><svg lucideArrowUp></svg></button>
                    <button type="button" class="card-icon" [attr.aria-label]="'Move wargear ' + (row + 1) + ' down'" title="Move down" [disabled]="row === entries('wargear').length - 1" (click)="moveWargear(row, 1)"><svg lucideArrowDown></svg></button>
                  }
                  @if (stashEnabled() && section.key === 'wargear' && entry.name.trim()) { <button type="button" class="card-icon" [attr.aria-label]="'Stash wargear ' + (row + 1)" title="Move to stash" (click)="stashed.emit({ kind: 'wargear', row })"><svg lucideArchive></svg></button> }
                  <button type="button" class="card-icon" [attr.aria-label]="'Remove ' + section.label + ' ' + (row + 1)" title="Remove entry" (click)="removeEntry(section.key, row)"><svg lucideTrash2></svg></button>
                } @else { <span>{{ entry.name }}</span><span>{{ entry.cost }} CR</span> }
              </div>
            }
            @if (editable()) {
              <div class="equipment-actions"><button type="button" class="add-weapon" (click)="addEntry(section.key)"><svg lucidePlus></svg> {{ section.key === 'wargear' ? 'New wargear' : 'Add advancement' }}</button>
                @if (stashEnabled() && section.key === 'wargear') { <label class="stash-choice add-weapon"><svg lucideArchive></svg><select aria-label="Wargear from stash" [disabled]="!stashEntries('wargear').length" (change)="equipFromStash($any($event.target).value); $any($event.target).value = ''"><option value="">{{ stashEntries('wargear').length ? 'Wargear from stash' : 'No wargear in stash' }}</option>@for (entry of stashEntries('wargear'); track entry.id) { <option [value]="entry.id">{{ entry.name }} / {{ entry.cost }} CR</option> }</select></label> }
              </div>
            }
          </section>
        }
        <label><b>TITLE:</b><span aria-label="XP title">{{ rank().title || '-' }}</span></label>
        <div class="xp"><b>CURRENT / TARGET XP:</b><div>@if (editable()) { <input type="number" min="0" step="1" aria-label="Current XP" [value]="card().currentXp" (input)="profileField('currentXp', $any($event.target).valueAsNumber)"><span>/</span><output aria-label="Target XP">{{ rank().targetXp ?? 'MAX' }}</output> } @else { <span>{{ card().currentXp }} / {{ rank().targetXp ?? 'MAX' }}</span> }</div></div>
        <label class="notes"><b>NOTES:</b>@if (editable()) { <textarea rows="3" aria-label="Card notes" [value]="member().notes" (input)="field('notes', $any($event.target).value)"></textarea> } @else { <span>{{ member().notes || '\u2014' }}</span> }</label>
      </div>
    </article>
  `,
  styles: `
    :host { display: block; min-width: 0; color-scheme: light; }
    * { box-sizing: border-box; }
    .fighter-card { position: relative; isolation: isolate; overflow: hidden; color: #242723; background: #e5e7df; border: 12px solid transparent; border-image: var(--reference-card-surface) 24 fill / 12px stretch; border-radius: 8px; padding: 14px; font-family: 'Barlow Condensed', 'Arial Narrow', sans-serif; box-shadow: inset 0 0 0 1px #52594b66; text-shadow: none; }
    .fighter-card::before { content: ''; position: absolute; z-index: -1; width: 43%; aspect-ratio: 1; right: -3%; bottom: 4%; background: var(--reference-card-seal) center / contain no-repeat; transform: rotate(-17deg); opacity: .31; pointer-events: none; }
    .fighter-card .credits { position: relative; isolation: isolate; aspect-ratio: 1; min-height: 0; background: #e2e3d9; box-shadow: inset 0 0 8px #555b4d38; }
    .fighter-card .credits::before { content: ''; position: absolute; z-index: -1; inset: -18px; background: var(--reference-card-cog) center / 100% 100% no-repeat; pointer-events: none; }
    .fighter-card .identity { column-gap: 22px; padding-top: 6px; padding-right: 8px; }
    .identity { display: grid; grid-template-columns: minmax(0, 1fr) 92px; gap: 8px 12px; align-items: center; }
    .name { min-width: 0; background: #ffffff9e; padding: 8px; min-height: 48px; display: grid; align-items: center; }
    h2 { font-size: 1.4rem; margin: 0; overflow-wrap: anywhere; }
    .credits { grid-column: 2; grid-row: 1 / 3; width: 92px; min-height: 92px; border: 5px double #41463e; border-radius: 50%; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 8px; font-weight: 800; }
    .credits strong { font-size: 1.2rem; overflow-wrap: anywhere; max-width: 100%; }
    .credits span { font-size: .85rem; }
    .credits input { text-align: center; padding: 4px 0; }
    .type { display: flex; gap: 8px; align-items: center; min-width: 0; }
    .type > span { flex: 1; background: #ffffff9e; min-height: 26px; padding: 4px 8px; overflow-wrap: anywhere; }
    .profile { display: grid; grid-template-columns: repeat(13, minmax(0, 1fr)); margin: 14px 0 10px; }
    .profile label { min-width: 0; text-align: center; padding: 0 3px 4px; }
    .profile b { display: block; border-bottom: 1px solid #656c60; padding: 3px 0 6px; font-size: .95rem; }
    .profile span, .profile input { display: grid; place-items: center; width: 100%; min-height: 44px; margin-top: 5px; background: #ffffffa8; padding: 4px 1px; overflow-wrap: anywhere; text-align: center; font-size: .95rem; }
    .mental { background: #6c72643b; }
    .weapons-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .weapon-name { width: 30%; } .weapon-stat { width: 6.5%; } .weapon-traits { width: 37.5%; } .weapon-action { width: 40px; }
    .weapon-controls { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    th { text-align: center; font-size: .9rem; padding: 5px 2px; }
    th:first-child, th:nth-child(7) { text-align: left; padding-left: 6px; }
    th, td { border-right: 1px solid #666d61; } th:last-child, td:last-child { border-right: 0; }
    td { border-top: 1px solid #666d61; height: 40px; padding: 4px; background: #ffffff80; text-align: center; vertical-align: top; }
    td:first-child, td:nth-child(7) { text-align: left; }
    td span { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .86rem; }
    .details { display: grid; gap: 7px; margin-top: 12px; }
    .details label, .xp { display: flex; align-items: start; gap: 12px; min-width: 0; }
    .details b { padding-top: 5px; flex-shrink: 0; font-size: 1.1rem; }
    .details label > span, .xp > div { background: #ffffff91; flex: 1; min-height: 30px; padding: 5px 8px; min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
    .xp > div { display: flex; gap: 8px; align-items: center; }
    .details .xp { align-items: center; }
    .xp > b { padding-top: 0; }
    .xp input { flex: 1; width: 0; min-width: 0; }
    .xp output, .xp > div > span { flex-shrink: 0; white-space: nowrap; overflow-wrap: normal; }
    .notes { border-top: 1px solid #8e9587; padding-top: 8px; }
    input, textarea { font: inherit; letter-spacing: 0; background: #fff9; border: 1px solid #8b9483; border-radius: 2px; color: #20271e; width: 100%; min-width: 0; padding: 5px; }
    textarea { resize: vertical; font-size: .86rem; } .details textarea { flex: 1; }
    input:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid #405e4e; outline-offset: 1px; }
    .card-icon, .add-weapon { display: inline-flex; align-items: center; justify-content: center; gap: 5px; background: #d3d9cb; color: #293924; border: 1px solid #7d8b72; cursor: pointer; border-radius: 2px; padding: 5px; }
    svg { width: 16px; height: 16px; } .add-weapon { margin-top: 6px; font: inherit; font-size: .8rem; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .base-cost { display: flex; align-items: center; gap: 12px; margin-top: 12px; } .base-cost input { width: 100px; }
    .equipment-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .stash-choice { max-width: 100%; }
    .stash-choice select { border: 0; background: transparent; padding: 0; cursor: pointer; }
    .card-icon:disabled, .stash-choice:has(select:disabled) { opacity: .45; cursor: default; }
    select { font: inherit; max-width: 100%; min-width: 0; padding: 6px; background: #fff9; color: #20271e; border: 1px solid #8b9483; } .phosphor select { color: var(--text); background: var(--bg); border-color: var(--line); }
    .item-cost { display: flex; gap: 5px; align-items: center; font-size: .75rem; } .item-cost input { width: 76px; }
    .details .item-cost { align-items: center; }
    .entry-section { border-top: 1px solid #8e9587; padding-top: 8px; min-width: 0; }
    .cost-entry { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 5px; }
    .cost-entry > input, .cost-entry > span:first-child { flex: 1; min-width: 100px; overflow-wrap: anywhere; }
    @media screen and (max-width: 600px) { .fighter-card { padding: 14px 8px; border-width: 10px; border-image-width: 10px; } .identity { grid-template-columns: minmax(0, 1fr) 72px; } .credits { width: 72px; min-height: 80px; } .fighter-card .credits::before { inset: -15px; } .profile { grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 6px 0; } .profile label.mental { grid-row: 2; } table { min-width: 540px; } .details b { font-size: .85rem; } .details label, .xp { gap: 6px; } }
    @media screen {
      .fighter-card.phosphor { color-scheme: dark; color: var(--text); background: repeating-linear-gradient(transparent 0 3px, #0000000c 3px 4px), var(--surface); border: 1px solid var(--amber); border-image: none; border-top-width: 4px; border-radius: 0; padding: 14px; box-shadow: inset 0 0 20px color-mix(in srgb, var(--amber) 4%, transparent); font-family: 'Share Tech Mono', 'Courier New', monospace; }
      .fighter-card.phosphor::before { display: none; }
      .fighter-card.phosphor .credits { position: static; aspect-ratio: auto; min-height: 92px; background: transparent; box-shadow: none; }
      .fighter-card.phosphor .credits::before { display: none; }
      .fighter-card.phosphor .identity { column-gap: 12px; padding: 0; }
      @media (max-width: 600px) { .fighter-card.phosphor .credits { min-height: 80px; } }
      .phosphor h2, .phosphor b, .phosphor th, .phosphor .credits { color: var(--amber); }
      .phosphor .name, .phosphor .type > span, .phosphor .profile span, .phosphor td, .phosphor .details label > span, .phosphor .xp > div { background: color-mix(in srgb, var(--amber) 5%, var(--surface)); }
      .phosphor .mental { background: color-mix(in srgb, var(--amber) 12%, var(--surface)); }
      .phosphor .credits, .phosphor .profile b, .phosphor th, .phosphor td, .phosphor .notes { border-color: var(--line); }
      .phosphor input, .phosphor textarea { background: var(--bg); color: var(--text); border-color: var(--line); }
      .phosphor .profile input { font-size: .85rem; }
      .phosphor .card-icon, .phosphor .add-weapon { background: var(--surface); color: var(--amber); border-color: var(--line); }
      .phosphor :is(input, textarea, button):focus-visible { outline-color: var(--amber); }
      .phosphor .details b { font-size: .9rem; }
    }
    @media print { :host { print-color-adjust: exact; -webkit-print-color-adjust: exact; } .fighter-card { break-inside: avoid; text-shadow: none; } .weapons-scroll { overflow: visible; } }
  `
})
export class FighterCardComponent {
  readonly appearance = inject(CardAppearanceService);
  readonly member = input.required<GangMember>();
  readonly editable = input(false);
  readonly stashEnabled = input(false);
  readonly stash = input<StashEquipment[]>([]);
  readonly equipped = output<string>();
  stashEntries(kind: 'weapon' | 'wargear'): StashEquipment[] { return this.stash().filter(entry => entry.kind === kind); }
  equipFromStash(id: string): void { if (!this.stash().some(entry => entry.id === id && entry.kind !== 'other')) return; this.equipped.emit(id); }
  readonly stashed = output<{ kind: 'weapon' | 'wargear'; row: number }>();
  readonly value = fighterValue;
  readonly entrySections = [{ key: 'wargear', label: 'Wargear', singular: 'wargear' }, { key: 'advancementEntries', label: 'Advancements', singular: 'advancement' }] as const;
  entries(key: 'wargear' | 'advancementEntries'): CostEntry[] { return key === 'wargear' ? this.member().wargear ?? [] : advancementEntries(this.member()); }
  entryField(key: 'wargear' | 'advancementEntries', row: number, field: 'name' | 'cost', value: string | number): void { this.changeEntries(key, this.entries(key).map((entry, index) => index === row ? { ...entry, [field]: value } : entry)); }
  addEntry(key: 'wargear' | 'advancementEntries'): void { this.changeEntries(key, [...this.entries(key), { id: crypto.randomUUID(), name: '', cost: 0 }]); }
  removeEntry(key: 'wargear' | 'advancementEntries', row: number): void { this.changeEntries(key, this.entries(key).filter((_, index) => index !== row)); }
  private changeEntries(key: 'wargear' | 'advancementEntries', entries: CostEntry[]): void { this.changed.emit({ ...this.member(), [key]: entries, ...(key === 'advancementEntries' ? { advancements: entries.length } : {}) }); }
  weaponCost(row: number, cost: number): void { this.changeCard({ ...this.card(), weapons: this.weapons().map((weapon, index) => index === row ? { ...weapon, cost } : weapon) }); }
  readonly changed = output<GangMember>();
  readonly stats = FIGHTER_CHARACTERISTICS;
  readonly statNames = ['Movement', 'Weapon Skill', 'Ballistic Skill', 'Strength', 'Toughness', 'Wounds', 'Initiative', 'Attacks', 'Save', 'Leadership', 'Cool', 'Willpower', 'Intelligence'];
  readonly card = computed(() => this.member().card ?? emptyFighterCard());
  readonly rank = computed(() => fighterRank(this.card().currentXp));
  readonly weapons = computed(() => this.card().weapons);
  readonly columns: { key: Exclude<keyof FighterWeapon, 'cost'>; label: string; title: string }[] = [
    { key: 'name', label: 'Name', title: 'Name' }, { key: 'shortRange', label: 'SR', title: 'Short range' }, { key: 'longRange', label: 'LR', title: 'Long range' },
    { key: 'strength', label: 'Str', title: 'Strength' }, { key: 'armourPiercing', label: 'AP', title: 'Armour piercing' }, { key: 'damage', label: 'L', title: 'Damage / L' }, { key: 'traits', label: 'Traits', title: 'Traits' }
  ];
  field(key: 'fighterName' | 'title' | 'baseValue' | 'notableGear' | 'notes', value: string | number): void { this.changed.emit({ ...this.member(), [key]: value }); }
  profileField(key: 'skills' | 'currentXp' | 'targetXp', value: string | number): void { this.changed.emit({ ...this.member(), card: { ...this.card(), [key]: value, ...(key === 'currentXp' ? { targetXp: fighterRank(Number(value)).targetXp ?? 0 } : {}) } }); }
  characteristic(key: FighterCharacteristic, value: string): void { this.changeCard({ ...this.card(), characteristics: { ...this.card().characteristics, [key]: value } }); }
  weaponField(row: number, key: keyof FighterWeapon, value: string): void { this.changeCard({ ...this.card(), weapons: this.weapons().map((weapon, index) => index === row ? { ...weapon, [key]: value } : weapon) }); }
  addWeapon(): void { this.changeCard({ ...this.card(), weapons: [...this.weapons(), emptyFighterWeapon()] }); }
  removeWeapon(row: number): void { this.changeCard({ ...this.card(), weapons: this.weapons().filter((_, index) => index !== row) }); }
    moveWeapon(row: number, direction: -1 | 1): void {
      const weapons = [...this.weapons()];
      const target = row + direction;
      if (row < 0 || row >= weapons.length || target < 0 || target >= weapons.length) return;
      [weapons[row], weapons[target]] = [weapons[target], weapons[row]];
      this.changeCard({ ...this.card(), weapons });
    }
    moveWargear(row: number, direction: -1 | 1): void {
      const wargear = [...this.entries('wargear')];
      const target = row + direction;
      if (row < 0 || row >= wargear.length || target < 0 || target >= wargear.length) return;
      [wargear[row], wargear[target]] = [wargear[target], wargear[row]];
      this.changeEntries('wargear', wargear);
    }
  private changeCard(card: FighterCard): void { this.changed.emit({ ...this.member(), card }); }
}