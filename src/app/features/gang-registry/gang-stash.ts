import { DOCUMENT, DecimalPipe } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideCheck, LucidePencil, LucidePlus, LucideTrash2, LucideX } from '@lucide/angular';
import { Gang, StashEquipment, emptyFighterWeapon } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';

type StashDialog = 'add' | 'edit' | 'remove' | 'convert';

@Component({
  selector: 'app-gang-stash',
  standalone: true,
  imports: [DecimalPipe, ReactiveFormsModule, LucideCheck, LucidePencil, LucidePlus, LucideTrash2, LucideX],
  template: `
    <header class="stash-head"><h3 class="section-label">Stash</h3>
      @if (store.unlocked()) { <button type="button" class="icon-button" title="Add stash entry" aria-label="Add stash entry" [disabled]="busy()" (click)="open('add')"><svg lucidePlus></svg></button> }
    </header>
    @if (gang().stash) {
      <p class="legacy">{{ gang().stash }}</p>
      @if (store.unlocked()) { <button type="button" class="button secondary" [disabled]="busy()" (click)="open('convert')"><svg lucideCheck></svg> Convert legacy stash</button> }
    }
    @for (section of sections; track section.kind) {
      @let sectionEntries = entries(section.kind);
      @if (sectionEntries.length) {
      <section class="stash-section"><h4>{{ section.label }}</h4><div class="table-scroll" role="region" [attr.aria-label]="section.label + ' inventory'" tabindex="0"><table [class.weapon-table]="section.kind === 'weapon'" [attr.aria-label]="section.label + ' stash'"><thead><tr><th scope="col">Item</th>@if (section.kind === 'weapon') { @for (column of weaponColumns; track column.key) { <th scope="col" [title]="column.title">{{ column.label }}</th> } }<th scope="col">CR</th>@if (store.unlocked()) { <th scope="col" class="actions-cell">Actions</th> }</tr></thead><tbody>
        @for (entry of sectionEntries; track entry.id) {
          <tr><td>{{ entry.name }}</td>@if (section.kind === 'weapon') { @for (column of weaponColumns; track column.key) { <td>{{ entry.weapon?.[column.key] || '-' }}</td> } }<td class="cost-cell">{{ entry.cost | number:'1.0-0' }}</td>
          @if (store.unlocked()) { <td class="actions-cell"><div class="entry-actions"><button type="button" class="icon-button" [title]="'Edit ' + entry.name" [attr.aria-label]="'Edit ' + entry.name" [disabled]="busy()" (click)="open('edit', entry)"><svg lucidePencil></svg></button><button type="button" class="icon-button" [title]="'Remove ' + entry.name" [attr.aria-label]="'Remove ' + entry.name" [disabled]="busy()" (click)="open('remove', entry)"><svg lucideTrash2></svg></button></div></td> }</tr>
        }
      </tbody></table></div></section>
      }
    }
    @if (!gang().stash && !gang().stashEquipment?.length) { <p class="muted">Stash empty</p> }
    @if (dialog(); as mode) {
      <div class="stash-backdrop" (click)="backdropClose($event)">
        <section class="stash-modal" role="dialog" aria-modal="true" [attr.aria-labelledby]="titleId" tabindex="-1" (keydown)="onKeydown($event)">
          <header><h2 [id]="titleId">{{ mode === 'add' ? 'Add stash entry' : mode === 'edit' ? 'Edit stash entry' : mode === 'remove' ? 'Remove stash entry' : 'Convert legacy stash' }}</h2><button type="button" class="icon-button" aria-label="Close stash dialog" title="Close" [disabled]="busy()" (click)="close()"><svg lucideX></svg></button></header>
          <form [formGroup]="form" (ngSubmit)="save()">
            <fieldset [disabled]="busy() || !store.unlocked()">
              @if (mode === 'add' || mode === 'edit') {
                <label>Name<input formControlName="name" required autocomplete="off"></label>
                <div class="form-row"><label>Cost (CR)<input type="number" formControlName="cost" min="0" step="1" required></label><label>Kind<select formControlName="kind"><option value="wargear">Wargear</option><option value="weapon">Weapon</option><option value="other">Other</option></select></label></div>
                @if (form.controls.kind.value === 'weapon') {
                  <div class="form-row"><label>Short range<input formControlName="shortRange"></label><label>Long range<input formControlName="longRange"></label><label>Strength<input formControlName="strength"></label><label>Armour piercing<input formControlName="armourPiercing"></label><label>Damage<input formControlName="damage"></label></div>
                  <label>Traits<input formControlName="traits"></label>
                }
                @if (form.touched && form.invalid) { <p class="field-error" role="alert">Enter a name and a nonnegative whole-number cost.</p> }
              } @else if (mode === 'remove') {
                <p>Remove {{ selected()?.name }} from the stash? No credits will be refunded.</p>
              } @else {
                <p>Replace the legacy note with these zero-cost wargear entries?</p>
                <ul>@for (entry of conversion(); track entry.id) { <li>{{ entry.name }} / 0 CR</li> }</ul>
              }
            </fieldset>
            @if (error()) { <p class="field-error" role="alert">{{ error() }}</p> }
            <footer><button type="button" class="button secondary" [disabled]="busy()" (click)="close()">Cancel</button><button type="submit" class="button primary" [disabled]="busy() || !store.unlocked() || ((mode === 'add' || mode === 'edit') && form.invalid) || (mode === 'convert' && !conversion().length)"><svg lucideCheck></svg>{{ saving() ? 'Saving...' : mode === 'remove' ? 'Remove entry' : mode === 'convert' ? 'Save conversion' : 'Save entry' }}</button></footer>
          </form>
        </section>
      </div>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .stash-head h3 { font-size: .8rem; font-weight: 600; color: var(--amber); }
    .stash-section { margin-top: .8rem; min-width: 0; } h4 { margin: 0 0 .4rem; font-size: .7rem; font-weight: 400; color: var(--muted); }
    .table-scroll { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: .8rem; text-align: left; }
    th, td { padding: .45rem; border-bottom: 1px solid var(--line); vertical-align: middle; overflow-wrap: anywhere; } th { color: var(--muted); font-weight: 400; }
    .cost-cell { white-space: nowrap; } .actions-cell { width: 90px; min-width: 90px; }
    .weapon-table { min-width: 572.5px; } .weapon-table th, .weapon-table td { text-align: center; }
    .weapon-table th:first-child, .weapon-table td:first-child { min-width: 90px; text-align: left; }
    .weapon-table th:nth-child(7), .weapon-table td:nth-child(7) { min-width: 112.5px; text-align: left; white-space: pre-wrap; }
    .stash-head, .stash-entry, .entry-actions, header, footer { display: flex; align-items: center; gap: .5rem; }
    .stash-head, .stash-entry, .stash-modal > header { justify-content: space-between; }
    h3, p { margin: 0; } p { font-size: .8rem; line-height: 1.6; overflow-wrap: anywhere; white-space: pre-wrap; }
    .stash-entry { flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-block: .6rem; }
    .entry-actions { flex-wrap: nowrap; width: max-content; }
    small, .profile { font-size: .7rem; } .legacy { margin-bottom: .5rem; }
    .button { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; }
    svg { width: 16px; height: 16px; flex-shrink: 0; }
    .stash-backdrop { position: fixed; inset: 0; z-index: 1100; display: grid; place-items: center; padding: 1rem; background: #000c; }
    .stash-modal { width: min(560px, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); overflow-y: auto; background: var(--surface); color: var(--text); border: 1px solid var(--line); border-radius: 4px; box-shadow: 0 20px 70px #0008; }
    .stash-modal > header, fieldset, footer { padding: 1rem; } .stash-modal > header { border-bottom: 1px solid var(--line); align-items: start; }
    h2 { margin: 0; font-size: 1.15rem; overflow-wrap: anywhere; } fieldset { display: grid; gap: .8rem; }
    label { display: grid; gap: .4rem; min-width: 0; font-size: .8rem; }
    input, select { width: 100%; min-width: 0; padding: .6rem; background: var(--bg); color: var(--text); border: 1px solid var(--line); }
    .form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .8rem; }
    footer { justify-content: end; flex-wrap: wrap; border-top: 1px solid var(--line); } .field-error { color: var(--red); margin: .5rem 1rem; }
    @media (max-width: 420px) { .form-row { grid-template-columns: minmax(0, 1fr); } }
  `
})
export class GangStashComponent {
  readonly gang = input.required<Gang>();
  readonly disabled = input(false);
  readonly store = inject(CampaignStore);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly dialog = signal<StashDialog | null>(null);
  readonly selected = signal<StashEquipment | null>(null);
  readonly saving = signal(false);
  readonly busy = computed(() => this.saving() || this.store.busy() || this.disabled());
  readonly error = signal('');
  readonly conversion = signal<StashEquipment[]>([]);
  readonly titleId = `stash-title-${crypto.randomUUID()}`;
  readonly sections = [{ kind: 'wargear', label: 'Wargear' }, { kind: 'weapon', label: 'Weapons' }, { kind: 'other', label: 'Other' }] as const;
  readonly weaponColumns = [
    { key: 'shortRange', label: 'SR', title: 'Short range' }, { key: 'longRange', label: 'LR', title: 'Long range' },
    { key: 'strength', label: 'Str', title: 'Strength' }, { key: 'armourPiercing', label: 'AP', title: 'Armour piercing' },
    { key: 'damage', label: 'L', title: 'Damage / L' }, { key: 'traits', label: 'Traits', title: 'Traits' }
  ] as const;
  entries(kind: StashEquipment['kind']): StashEquipment[] { return (this.gang().stashEquipment ?? []).filter(entry => entry.kind === kind); }
  private stashSnapshot: StashEquipment[] = [];
  private legacySnapshot = '';
  private gangId = '';
  private returnFocus: HTMLElement | null = null;
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
    cost: new FormControl(0, { nonNullable: true, validators: [(control: AbstractControl) => typeof control.value === 'number' && Number.isSafeInteger(control.value) && control.value >= 0 ? null : { cost: true }] }),
    kind: new FormControl<StashEquipment['kind']>('wargear', { nonNullable: true, validators: [Validators.pattern(/^(weapon|wargear|other)$/)] }),
    shortRange: new FormControl('', { nonNullable: true }), longRange: new FormControl('', { nonNullable: true }),
    strength: new FormControl('', { nonNullable: true }), armourPiercing: new FormControl('', { nonNullable: true }),
    damage: new FormControl('', { nonNullable: true }), traits: new FormControl('', { nonNullable: true })
  });

  open(mode: StashDialog, entry?: StashEquipment): void {
    if (!this.store.unlocked() || this.busy() || this.dialog()) return;
    const gang = this.store.campaign().gangs.find(item => item.id === this.gang().id);
    if (!gang) return;
    this.gangId = gang.id;
    this.stashSnapshot = structuredClone(gang.stashEquipment ?? []);
    this.legacySnapshot = gang.stash ?? '';
    const current = entry ? this.stashSnapshot.find(item => item.id === entry.id) : null;
    if (mode !== 'add' && mode !== 'convert' && !current) return;
    this.selected.set(current ?? null);
    this.form.reset({ ...emptyFighterWeapon(), ...current?.weapon, name: current?.name ?? '', cost: current?.cost ?? 0, kind: current?.kind ?? 'wargear' });
    this.conversion.set(this.legacySnapshot.split(/\r?\n/).map(name => name.trim()).filter(Boolean).map(name => ({ id: crypto.randomUUID(), name, cost: 0, kind: 'wargear' })));
    this.returnFocus = this.document.activeElement as HTMLElement | null;
    this.error.set(''); this.dialog.set(mode);
    afterNextRender(() => this.modal()?.querySelector<HTMLElement>('input, select, button')?.focus(), { injector: this.injector });
  }

  close(): void {
    if (this.busy()) return;
    this.dialog.set(null);
    this.returnFocus?.focus();
  }

  backdropClose(event: MouseEvent): void { if (event.target === event.currentTarget) this.close(); }

  private modal(): HTMLElement | null { return this.host.nativeElement.querySelector('[role="dialog"]'); }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); this.close(); }
    if (event.key !== 'Tab') return;
    const modal = this.modal();
    const controls = Array.from(modal?.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled') ?? []);
    const first = controls[0]; const last = controls.at(-1);
    if (!first) { event.preventDefault(); modal?.focus(); }
    else if (event.shiftKey && (this.document.activeElement === first || this.document.activeElement === modal)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (this.document.activeElement === last || this.document.activeElement === modal)) { event.preventDefault(); first.focus(); }
  }

  async save(): Promise<void> {
    const mode = this.dialog();
    if (!mode || !this.store.unlocked() || this.busy()) return;
    this.form.markAllAsTouched();
    if ((mode === 'add' || mode === 'edit') && this.form.invalid) return;
    const values = this.form.getRawValue();
    if (mode === 'convert' && !this.conversion().length) return;
    const entry: StashEquipment = { id: this.selected()?.id ?? crypto.randomUUID(), name: values.name.trim(), cost: values.cost, kind: values.kind };
    if (entry.kind === 'weapon') entry.weapon = { name: entry.name, cost: entry.cost, shortRange: values.shortRange, longRange: values.longRange, strength: values.strength, armourPiercing: values.armourPiercing, damage: values.damage, traits: values.traits };
    this.error.set(''); this.saving.set(true);
    let saved = false;
    try {
      saved = await this.store.mutate(campaign => {
        if (!this.store.unlocked()) throw new Error('Campaign is locked.');
        const gang = campaign.gangs.find(item => item.id === this.gangId);
        if (!gang) throw new Error('This gang no longer exists. Reopen the stash.');
        if (JSON.stringify(gang.stashEquipment ?? []) !== JSON.stringify(this.stashSnapshot)) throw new Error('Stash equipment changed. Reopen the stash before saving.');
        const stash = gang.stashEquipment ?? [];
        if (mode === 'convert') {
          if ((gang.stash ?? '') !== this.legacySnapshot) throw new Error('Legacy stash changed. Reopen the stash before converting.');
          gang.stashEquipment = [...stash, ...structuredClone(this.conversion())];
          gang.stash = '';
        } else if (mode === 'add') gang.stashEquipment = [...stash, structuredClone(entry)];
        else if (mode === 'edit') gang.stashEquipment = stash.map(item => item.id === entry.id ? structuredClone(entry) : item);
        else gang.stashEquipment = stash.filter(item => item.id !== this.selected()?.id);
      });
      if (!saved) this.error.set(this.store.error() || 'The stash could not be saved.');
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'The stash could not be saved.'); }
    finally { this.saving.set(false); }
    if (saved) this.close();
  }
}