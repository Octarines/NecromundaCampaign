import { DOCUMENT } from '@angular/common';
import { Component, Injector, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { BountyStatus, CostEntry, StashEquipment, advancementEntries, FighterCard, Gang, GangMember, emptyFighterCard } from '../../models/campaign.model';
import { PortraitConfig, fallbackPortrait } from '../../models/portrait.model';
import { CampaignStore } from '../../services/campaign.store';
import { MediaGistService } from '../../services/media-gist.service';
import { PortraitSaveService } from '../../services/portrait-save.service';
import { PortraitEditorComponent } from '../../shared/portraits/portrait-editor';
import { GangerPortraitComponent } from '../../shared/portraits/ganger-portrait';
import { FighterCardComponent } from './fighter-card';
import { CardAppearanceComponent } from './card-appearance';
import { fighterRank } from '../../models/fighter-rank';

function wholeNumber(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'number' && Number.isSafeInteger(control.value) && control.value >= 0 ? null : { wholeNumber: true };
}

@Component({
  selector: 'app-member-editor',
  standalone: true,
  imports: [ReactiveFormsModule, PortraitEditorComponent, GangerPortraitComponent, FighterCardComponent, CardAppearanceComponent],
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    @if (store.unlocked()) {
      <div class="member-backdrop" (click)="backdropClose($event)">
        <section class="member-modal" role="dialog" aria-modal="true" aria-labelledby="member-dialog-title" id="member-dialog" tabindex="-1" (keydown.tab)="trapFocus($event)">
          <header><div><p class="eyebrow">{{ gang().name }} // Roster</p><h2 id="member-dialog-title">{{ member() ? 'Edit fighter' : 'Add fighter' }}</h2></div><button type="button" class="icon-button" aria-label="Close fighter dialog" title="Close" [disabled]="busy()" (click)="close()">&#215;</button></header>
          <form [formGroup]="form" (ngSubmit)="save()">
            <fieldset class="member-fields" [disabled]="busy()">
              <app-card-appearance class="wide" />
              <app-fighter-card class="wide" [member]="cardMember()" [editable]="true" [stashEnabled]="true" [stash]="availableStash()" (changed)="updateCard($event)" (stashed)="stashItem($event.kind, $event.row)" (equipped)="equipItem($event)" />
              <label class="recovery-field"><span>Recovery (REC)</span><span><input type="checkbox" formControlName="recovery"> In recovery</span></label>
              <label>Advancements<output>{{ advanceDraft().length }}</output></label>
              <label class="wide">Lasting injuries<textarea formControlName="lastingInjuries" rows="3"></textarea></label>
              <details class="wide"><summary>Portrait and campaign record</summary><div class="campaign-fields">
              @if (form.controls.portraitUrl.value.trim()) {
                <div class="wide"><app-ganger-portrait class="url-preview" [portraitUrl]="form.controls.portraitUrl.value" [config]="portraitDraft()" [name]="form.controls.fighterName.value || 'New fighter'" /></div>
              } @else {
                <app-portrait-editor class="wide" [name]="form.controls.fighterName.value || 'New fighter'" [config]="portraitDraft()" (configChange)="portraitDraft.set($event)" [disabled]="busy() || !media.unlocked()" />
              }
              <label>Status<select formControlName="status"><option>AT LARGE</option><option>CAPTURED</option><option>TERMINATED</option></select></label>
              <label>Kills<input type="number" formControlName="kills" min="0" step="1" required></label>
              <label>Bounty override<input type="number" formControlName="customBountyOverride" min="0" step="1" placeholder="Calculated"></label>
              <label class="wide">Crimes<textarea formControlName="crimes" rows="3" placeholder="One crime per line"></textarea></label>
              <label class="wide">Portrait URL<input type="url" formControlName="portraitUrl" placeholder="https://"></label>
              </div></details>
              @if (form.touched && form.invalid) { <p class="error wide" role="alert">Enter a fighter name, nonnegative whole numbers, and an HTTP or HTTPS portrait URL (or leave it blank).</p> }
              @if (!validXp()) { <p class="error wide" role="alert">Current and target XP must be nonnegative whole numbers.</p> }
              @if (!validCosts()) { <p class="error wide" role="alert">Entry names are required and costs must be nonnegative whole numbers.</p> }
              @if (!media.unlocked()) { <p class="muted wide" role="status">Media locked. Unlock media to save the fighter and portrait.</p> }
            </fieldset>
            @if (error() || saver.error() || store.error() || media.error()) { <p class="error dialog-error" role="alert">{{ error() || saver.error() || store.error() || media.error() }}</p> }
            @if (confirmDelete()) { <p class="error dialog-error" role="alert">Permanently delete {{ member()?.fighterName }}?</p> }
            <footer>
              @if (member()) { <button type="button" class="button danger" [disabled]="busy()" (click)="deleteMember()">{{ confirmDelete() ? 'Confirm deletion' : 'Delete fighter' }}</button> }
              <button type="button" class="button secondary" [disabled]="busy()" (click)="close()">Cancel</button>
              <button type="submit" class="button primary" [disabled]="busy() || form.invalid || !validXp() || !validCosts() || !media.loaded() || !media.unlocked()">{{ saving() ? 'Saving...' : 'Save fighter' }}</button>
            </footer>
          </form>
        </section>
      </div>
    }
  `,
  styles: `
    :host { display: contents; }
    * { box-sizing: border-box; }
    .member-backdrop { position: fixed; inset: 0; z-index: 1001; display: grid; place-items: center; padding: 1rem; background: #080d0bd9; }
    .member-modal { width: min(1000px, 100%); max-height: calc(100dvh - 2rem); overflow-y: auto; background: #202725; color: #e4e6df; border: 1px solid #59655c; border-radius: 6px; box-shadow: 0 20px 70px #0008; }
    header, footer { display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: .75rem; padding: 1.25rem; }
    header { border-bottom: 1px solid #414c44; }
    header > div { min-width: 0; flex: 1; }
    h2 { margin: 0; font-size: 1.35rem; }
    .eyebrow, h2 { overflow-wrap: anywhere; }
    footer { border-top: 1px solid #414c44; justify-content: end; }
    .member-fields { border: 0; margin: 0; padding: 1.25rem; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; min-width: 0; }
    label { display: grid; align-content: start; gap: .45rem; min-width: 0; }
    input, select, textarea { min-width: 0; width: 100%; max-width: 100%; }
    .recovery-field > span:last-child { display: flex; align-items: center; gap: .6rem; min-height: 42px; }
    .recovery-field input { width: 18px; height: 18px; }
    select { background: #171b1b; border: 1px solid #59605e; color: #e4e6df; padding: .65rem; border-radius: 3px; }
    .wide { grid-column: 1 / -1; min-width: 0; }
    .url-preview { width: 128px; height: 128px; }
    summary { cursor: pointer; } .campaign-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; margin-top: 1rem; }
    .error { color: #f1ada2; font-size: .82rem; line-height: 1.5; overflow-wrap: anywhere; }
    .dialog-error { padding: 0 1.25rem; }
    @media (max-width: 560px) { .member-fields { grid-template-columns: minmax(0, 1fr); } }
  `
})
export class MemberEditorComponent {
  readonly gang = input.required<Gang>();
  readonly member = input<GangMember | null>(null);
  readonly closed = output<void>();
  readonly store = inject(CampaignStore);
  readonly media = inject(MediaGistService);
  readonly saver = inject(PortraitSaveService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly returnFocus = this.document.activeElement as HTMLElement | null;
  private draftId = '';
  readonly saving = signal(false);
  readonly busy = computed(() => this.saving() || this.store.busy() || this.media.busy() || this.saver.busy());
  readonly error = signal('');
  readonly confirmDelete = signal(false);
  readonly portraitDraft = signal<PortraitConfig>(fallbackPortrait('New fighter'));
  readonly cardDraft = signal<FighterCard>(emptyFighterCard());
  readonly gearDraft = signal<CostEntry[]>([]);
  readonly advanceDraft = signal<CostEntry[]>([]);
  readonly stashAdded = signal<StashEquipment[]>([]);
  readonly stashTaken = signal<StashEquipment[]>([]);
  readonly availableStash = computed(() => [...(this.gang().stashEquipment ?? []).filter(entry => !this.stashTaken().some(taken => taken.id === entry.id)), ...this.stashAdded()]);
  readonly validCosts = computed(() => [...this.gearDraft(), ...this.advanceDraft(), ...this.stashAdded()].every(entry => !!entry.name.trim() && Number.isSafeInteger(entry.cost) && entry.cost >= 0) && this.cardDraft().weapons.every(weapon => (weapon.cost === undefined || (Number.isSafeInteger(weapon.cost) && weapon.cost >= 0)) && (!weapon.cost || !!weapon.name.trim())));
  readonly validXp = computed(() => [this.cardDraft().currentXp, this.cardDraft().targetXp].every(value => Number.isSafeInteger(value) && value >= 0));
  readonly form = new FormGroup({
    fighterName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
    title: new FormControl('', { nonNullable: true }),
    recovery: new FormControl(false, { nonNullable: true }),
    lastingInjuries: new FormControl('', { nonNullable: true }),
    status: new FormControl<BountyStatus>('AT LARGE', { nonNullable: true }),
    kills: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    advancements: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    baseValue: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    customBountyOverride: new FormControl<number | null>(null, { validators: [control => control.value === null ? null : wholeNumber(control)] }),
    crimes: new FormControl('', { nonNullable: true }),
    notableGear: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true }),
    portraitUrl: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^https?:\/\/.+/i)] })
  });
  private readonly formValues = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly cardMember = computed<GangMember>(() => {
    this.formValues();
    const values = this.form.getRawValue();
    return { ...values, id: this.draftId, advancements: this.advanceDraft().length, wargear: this.gearDraft(), advancementEntries: this.advanceDraft(), crimes: values.crimes.split('\n'), card: this.cardDraft() };
  });

  updateCard(member: GangMember): void {
    this.form.patchValue({ fighterName: member.fighterName, title: member.title, baseValue: member.baseValue, notableGear: member.notableGear, notes: member.notes });
    this.form.markAsDirty();
    this.cardDraft.set(member.card ?? emptyFighterCard());
    this.gearDraft.set(structuredClone(member.wargear ?? this.gearDraft()));
    this.advanceDraft.set(structuredClone(member.advancementEntries ?? this.advanceDraft()));
  }

  stashItem(kind: 'weapon' | 'wargear', row: number): void {
    const weapon = this.cardDraft().weapons[row];
    const gear = this.gearDraft()[row];
    if (kind === 'weapon' ? !weapon?.name.trim() : !gear?.name.trim()) return;
    const entry: StashEquipment = kind === 'weapon' ? { id: crypto.randomUUID(), kind, name: weapon.name, cost: weapon.cost ?? 0, weapon: { ...weapon, cost: weapon.cost ?? 0 } } : { ...gear, kind };
    this.stashAdded.update(entries => [...entries, entry]);
    if (kind === 'weapon') this.cardDraft.update(card => ({ ...card, weapons: card.weapons.filter((_, index) => index !== row) }));
    else this.gearDraft.update(entries => entries.filter((_, index) => index !== row));
  }

  equipItem(id: string): void {
    const entry = this.availableStash().find(item => item.id === id);
    if (!entry) return;
    if (entry.kind === 'weapon' && entry.weapon) this.cardDraft.update(card => ({ ...card, weapons: [...card.weapons, { ...entry.weapon!, cost: entry.cost }] }));
    else if (entry.kind === 'wargear') this.gearDraft.update(entries => [...entries, { id: entry.id, name: entry.name, cost: entry.cost }]);
    else return;
    if (this.stashAdded().some(item => item.id === id)) this.stashAdded.update(entries => entries.filter(item => item.id !== id));
    else this.stashTaken.update(entries => [...entries, structuredClone(entry)]);
  }

  constructor() {
    afterNextRender(() => {
      const member = this.member();
      this.draftId = member?.id ?? crypto.randomUUID();
      if (member) this.form.reset({ ...member, crimes: member.crimes.join('\n') });
      this.cardDraft.set(structuredClone(member?.card ?? emptyFighterCard()));
      this.gearDraft.set(structuredClone(member?.wargear ?? (member?.notableGear.trim() ? [{ id: crypto.randomUUID(), name: member.notableGear, cost: 0 }] : [])));
      this.advanceDraft.set(structuredClone(member ? advancementEntries(member) : []));
      this.form.controls.notableGear.setValue('');
      this.portraitDraft.set(structuredClone(this.media.get(this.draftId, member?.fighterName ?? 'New fighter', this.gang().colorHex)));
      this.document.querySelector<HTMLInputElement>('#member-dialog [aria-label="Card fighter name"]')?.focus();
    }, { injector: this.injector });
  }

  close(): void {
    if (this.busy()) return;
    this.closed.emit();
    this.returnFocus?.focus();
  }

  backdropClose(event: MouseEvent): void { if (event.target === event.currentTarget) this.close(); }

  trapFocus(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const modal = this.document.getElementById('member-dialog');
    const elements = modal ? Array.from(modal.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(element => element.getClientRects().length > 0) : [];
    const first = elements[0]; const last = elements[elements.length - 1];
    if (!first) { keyboard.preventDefault(); modal?.focus(); return; }
    if (keyboard.shiftKey && (this.document.activeElement === first || this.document.activeElement === modal)) { keyboard.preventDefault(); last.focus(); }
    else if (!keyboard.shiftKey && (this.document.activeElement === last || this.document.activeElement === modal)) { keyboard.preventDefault(); first.focus(); }
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.draftId || this.busy() || !this.store.unlocked() || !this.media.unlocked() || !this.media.loaded()) return;
    const values = this.form.getRawValue();
    const card = { ...this.cardDraft(), targetXp: fighterRank(this.cardDraft().currentXp).targetXp ?? 0 };
    if (!this.validCosts()) { this.error.set('Entry names are required and costs must be nonnegative whole numbers.'); return; }
    if (![card.currentXp, card.targetXp].every(value => Number.isSafeInteger(value) && value >= 0)) { this.error.set('Current and target XP must be nonnegative whole numbers.'); return; }
    const member: GangMember = { ...values, advancements: this.advanceDraft().length, wargear: structuredClone(this.gearDraft()), advancementEntries: structuredClone(this.advanceDraft()), card: structuredClone(card), id: this.draftId, fighterName: values.fighterName.trim(), title: values.title.trim(), crimes: values.crimes.split('\n').map(crime => crime.trim()).filter(Boolean), notableGear: values.notableGear.trim(), notes: values.notes.trim(), portraitUrl: values.portraitUrl.trim() };
    const gangId = this.gang().id;
    const editing = !!this.member();
    this.error.set(''); this.saving.set(true);
    let saved = false;
    try {
      saved = await this.saver.save(campaign => {
        const gang = campaign.gangs.find(item => item.id === gangId);
        if (!gang) throw new Error('This gang no longer exists. Reopen the registry.');
        const members = gang.members ??= [];
        const index = members.findIndex(item => item.id === member.id);
        if (editing && index < 0) throw new Error('This fighter no longer exists. Reopen the roster.');
        if (this.stashAdded().length || this.stashTaken().length) {
          const stash = gang.stashEquipment ?? [];
          const alreadyApplied = JSON.stringify(members[index]) === JSON.stringify(member)
            && this.stashAdded().every(added => stash.some(entry => JSON.stringify(entry) === JSON.stringify(added)))
            && this.stashTaken().every(taken => !stash.some(entry => entry.id === taken.id) || this.stashAdded().some(added => added.id === taken.id));
          if (!alreadyApplied) {
            if (editing && JSON.stringify(members[index]) !== JSON.stringify(this.member())) throw new Error('This fighter changed. Reopen the fighter before transferring equipment.');
            if (this.stashTaken().some(taken => !stash.some(entry => entry.id === taken.id && JSON.stringify(entry) === JSON.stringify(taken)))) throw new Error('Stash equipment changed. Reopen the fighter before transferring it.');
            gang.stashEquipment = [...stash.filter(entry => !this.stashTaken().some(taken => taken.id === entry.id)), ...structuredClone(this.stashAdded())];
          }
        }
        if (index >= 0) members[index] = member;
        else members.push(member);
      }, member.id, this.portraitDraft());
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'The fighter could not be saved.'); }
    finally { this.saving.set(false); }
    if (saved) this.close();
  }

  async deleteMember(): Promise<void> {
    const member = this.member();
    const gangId = this.gang().id;
    if (!member || this.busy() || !this.store.unlocked()) return;
    const linked = () => this.store.campaign().wantedBounties.some(bounty => bounty.gangId === gangId && bounty.memberId === member.id);
    if (linked()) { this.error.set('This fighter has a linked wanted warrant. Remove that warrant before deleting the fighter.'); this.confirmDelete.set(false); return; }
    if (!this.confirmDelete()) { this.confirmDelete.set(true); return; }
    this.error.set(''); this.saving.set(true);
    let saved = false;
    try {
      saved = await this.store.mutate(campaign => {
        if (campaign.wantedBounties.some(bounty => bounty.gangId === gangId && bounty.memberId === member.id)) throw new Error('This fighter has a linked wanted warrant. Remove that warrant before deleting the fighter.');
        const gang = campaign.gangs.find(item => item.id === gangId);
        if (!gang) throw new Error('This gang no longer exists.');
        gang.members = (gang.members ?? []).filter(item => item.id !== member.id);
      });
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'The fighter could not be deleted.'); }
    finally { this.saving.set(false); }
    if (saved) this.close();
  }
}