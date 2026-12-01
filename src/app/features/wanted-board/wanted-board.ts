import { DOCUMENT, DecimalPipe } from '@angular/common';
import { Component, Injector, OnDestroy, afterNextRender, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { Bounty, BountyStatus, Campaign, bountyReward } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';

function wholeNumber(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'number' && Number.isSafeInteger(control.value) && control.value >= 0 ? null : { wholeNumber: true };
}

function optionalWholeNumber(control: AbstractControl): ValidationErrors | null {
  return control.value === null ? null : wholeNumber(control);
}

function fighterRequired(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim() ? null : { required: true };
}

function validPortrait(value: string): boolean {
  if (!/^https?:\/\//i.test(value.trim())) return false;
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:'].includes(url.protocol) && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

function portraitUrl(control: AbstractControl): ValidationErrors | null {
  return !control.value || validPortrait(String(control.value)) ? null : { portraitUrl: true };
}

@Component({
  selector: 'app-wanted-board',
  standalone: true,
  imports: [ReactiveFormsModule, DecimalPipe],
  host: { '(document:keydown.escape)': 'closeDialog()', '(window:afterprint)': 'finishPrint()' },
  template: `
    <header class="page-head board-controls">
      <div><p class="eyebrow">Enforcement circular // Open warrants</p><h1 class="page-title">The wanted board</h1><p class="subtitle">{{ atLargeCount() }} at large / {{ totalReward() | number:'1.0-0' }} credits in open rewards</p></div>
      <div class="head-actions"><button type="button" class="button secondary" [disabled]="!store.bounties().length || printing()" (click)="printPosters()">Print all</button>@if (store.unlocked()) { <button type="button" class="button primary" [disabled]="store.busy()" (click)="openEditor()">+ Issue warrant</button> }</div>
    </header>

    <div class="toolbar wanted-toolbar board-controls">
      <label class="search-label"><span class="section-label">Search warrants</span><input type="search" class="search-input" placeholder="Fighter, title, gang or crime" [value]="search()" (input)="search.set($any($event.target).value)"></label>
      <label class="filter-label"><span class="section-label">Status</span><select [value]="statusFilter()" (change)="setStatusFilter($any($event.target).value)"><option value="ALL">All warrants</option>@for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }</select></label>
      <label class="filter-label"><span class="section-label">Affiliation</span><select [value]="gangFilter()" (change)="gangFilter.set($any($event.target).value)"><option value="ALL">All gangs</option><option value="NONE">Unaffiliated</option>@for (gang of store.gangs(); track gang.id) { <option [value]="gang.id">{{ gang.name }}{{ gang.active ? '' : ' (retired)' }}</option> }</select></label>
    </div>
    <p class="muted result-count board-controls" role="status">{{ visibleBounties().length }} {{ visibleBounties().length === 1 ? 'warrant' : 'warrants' }} on file</p>

    <section class="poster-grid" aria-label="Wanted posters" [attr.aria-busy]="printing()">
      @for (bounty of visibleBounties(); track bounty.id) {
        <article class="wanted-poster" [attr.data-print-selected]="printTarget() === bounty.id ? 'true' : null" [attr.aria-label]="'Wanted: ' + bounty.fighterName">
          <div class="poster-topline"><span>Underhive enforcement</span><span>No. {{ bounty.id.slice(0, 8) }}</span></div>
          <div class="wanted-word">WANTED</div>
          <p class="poster-deck">By order of the campaign arbitrator</p>
          <div class="portrait-frame">
            @if (safePortrait(bounty.portraitUrl) && !portraitFailed(bounty)) {
              <img [src]="bounty.portraitUrl" [alt]="'Portrait of ' + bounty.fighterName" loading="lazy" referrerpolicy="no-referrer" (error)="markPortraitFailed(bounty)">
            } @else {
              <div class="silhouette" role="img" [attr.aria-label]="'No portrait on file for ' + bounty.fighterName"><div class="silhouette-head"></div><div class="silhouette-shoulders"></div><span>Identity unverified</span></div>
            }
            <span class="status-stamp" [class.closed-warrant]="bounty.status !== 'AT LARGE'">{{ bounty.status }}</span>
          </div>
          <div class="subject-block"><h2>{{ bounty.fighterName }}</h2>@if (bounty.title) { <p class="fighter-title">{{ bounty.title }}</p> }<span class="gang-tag poster-gang"><i [style.background-color]="store.gangColor(bounty.gangId)" aria-hidden="true"></i>{{ bounty.gangId ? store.gangName(bounty.gangId) : 'Unaffiliated' }}</span></div>
          <div class="reward-block"><span class="reward-label">{{ bounty.status === 'AT LARGE' ? 'Reward offered' : 'Warrant value' }}</span><strong>{{ reward(bounty) | number:'1.0-0' }} <small>CR</small></strong><span class="reward-calculation">{{ bounty.customBountyOverride !== null ? 'Arbitrator override' : 'Base ' + bounty.baseValue + ' + ' + bounty.kills + ' kills × 25 + ' + bounty.advancements + ' advances × 10' }}</span></div>
          <div class="poster-details"><section class="charges"><h3>Known crimes</h3>@if (bounty.crimes.length) { <ul>@for (crime of bounty.crimes; track $index) { <li>{{ crime }}</li> }</ul> } @else { <p>Charges sealed</p> }</section><dl class="subject-stats"><div><dt>Confirmed kills</dt><dd>{{ bounty.kills | number:'1.0-0' }}</dd></div><div><dt>Advancements</dt><dd>{{ bounty.advancements | number:'1.0-0' }}</dd></div></dl><section><h3>Notable gear</h3><p>{{ bounty.notableGear || 'No equipment recorded' }}</p></section><section><h3>Field notes</h3><p>{{ bounty.notes || 'No additional intelligence' }}</p></section></div>
          <div class="poster-footnote">Warrant authority // {{ store.campaign().meta.campaignTitle }}</div>
          <footer class="poster-actions board-controls"><button type="button" class="button secondary" [disabled]="printing()" (click)="printPosters(bounty.id)" [attr.aria-label]="'Print poster for ' + bounty.fighterName">Print poster</button>@if (store.unlocked()) { <button type="button" class="button secondary" [disabled]="store.busy()" (click)="openEditor(bounty)">Edit</button><button type="button" class="button danger" [disabled]="store.busy()" (click)="openDelete(bounty)">Delete</button> }</footer>
        </article>
      } @empty {
        <div class="empty-state board-controls"><h2>No warrants found</h2><p>{{ store.bounties().length ? 'No records match the current filters.' : 'The board is clear. No wanted fighters are on file.' }}</p>@if (store.bounties().length) { <button type="button" class="button secondary" (click)="resetFilters()">Clear filters</button> }</div>
      }
    </section>

    @if (dialog(); as mode) {
      @if (store.unlocked()) {
        <div class="modal-backdrop board-controls" (click)="backdropClose($event)">
          <section class="modal wanted-modal" id="wanted-dialog" role="dialog" aria-modal="true" aria-labelledby="wanted-dialog-title" tabindex="-1" (keydown.tab)="trapFocus($event)">
            <header class="modal-head"><div><p class="eyebrow">Warrant administration</p><h2 id="wanted-dialog-title">{{ mode === 'delete' ? 'Delete warrant' : selected() ? 'Edit warrant' : 'Issue warrant' }}</h2></div><button type="button" class="icon-button" aria-label="Close warrant dialog" title="Close" [disabled]="store.busy()" (click)="closeDialog()">&#215;</button></header>
            @if (mode === 'edit') {
              <form [formGroup]="form" (ngSubmit)="save()">
                <fieldset class="modal-body form-grid" [disabled]="store.busy()">
                  @if (selected(); as bounty) { <label class="field span-2">Warrant ID<input [value]="bounty.id" readonly></label> }
                  <label class="field">Fighter name<input id="wanted-fighter" formControlName="fighterName" required [attr.aria-invalid]="form.controls.fighterName.touched && form.controls.fighterName.invalid">@if (form.controls.fighterName.touched && form.controls.fighterName.invalid) { <span class="field-error">Enter a fighter name.</span> }</label>
                  <label class="field">Title / alias<input formControlName="title"></label>
                  <label class="field">Gang affiliation<select formControlName="gangId"><option [ngValue]="null">Unaffiliated</option>@for (gang of store.gangs(); track gang.id) { <option [ngValue]="gang.id">{{ gang.name }}{{ gang.active ? '' : ' (retired)' }}</option> }</select></label>
                  <label class="field">Warrant status<select formControlName="status">@for (status of statuses; track status) { <option [ngValue]="status">{{ status }}</option> }</select></label>
                  <label class="field">Base value (credits)<input type="number" formControlName="baseValue" min="0" step="1" required></label>
                  <label class="field">Custom reward override (optional)<input type="number" formControlName="customBountyOverride" min="0" step="1" placeholder="Calculated reward"></label>
                  <label class="field">Confirmed kills<input type="number" formControlName="kills" min="0" step="1" required></label>
                  <label class="field">Advancements<input type="number" formControlName="advancements" min="0" step="1" required></label>
                  <div class="reward-preview span-2" aria-live="polite"><span class="section-label">Warrant reward</span><strong>{{ previewReward() | number:'1.0-0' }} CR</strong><span>{{ form.controls.customBountyOverride.value !== null ? 'Custom override' : 'Base value + (25 × kills) + (10 × advancements)' }}</span></div>
                  @if (form.touched && numericInvalid()) { <p class="field-error span-2" role="alert">Values must be nonnegative whole numbers. Leave the custom override blank to use the formula.</p> }
                  <div class="field span-2"><span id="crime-quick-label">Common charges</span><div class="crime-options" role="group" aria-labelledby="crime-quick-label">@for (crime of quickCrimes; track crime) { <label><input type="checkbox" [checked]="hasCrime(crime)" (change)="toggleCrime(crime)">{{ crime }}</label> }</div></div>
                  <label class="field span-2">Crimes (comma-separated)<textarea formControlName="crimes" rows="2"></textarea></label>
                  <label class="field span-2">Notable gear<textarea formControlName="notableGear" rows="2"></textarea></label>
                  <label class="field span-2">Field notes<textarea formControlName="notes" rows="3"></textarea></label>
                  <label class="field span-2">Portrait URL (optional)<input type="url" formControlName="portraitUrl" placeholder="https://" autocomplete="url" [attr.aria-invalid]="form.controls.portraitUrl.touched && form.controls.portraitUrl.invalid">@if (form.controls.portraitUrl.touched && form.controls.portraitUrl.invalid) { <span class="field-error">Enter a complete HTTP or HTTPS URL without embedded credentials.</span> }</label>
                </fieldset>
                <div class="modal-actions"><button type="button" class="button secondary" [disabled]="store.busy()" (click)="closeDialog()">Cancel</button><button type="submit" class="button primary" [disabled]="store.busy() || form.invalid">{{ store.busy() ? 'Saving...' : 'Save warrant' }}</button></div>
              </form>
            } @else {
              <div class="modal-body delete-copy"><h3>{{ selected()?.fighterName }}</h3><p>Permanently delete this warrant and its record? No other campaign records will be changed.</p></div><div class="modal-actions"><button type="button" class="button secondary" [disabled]="store.busy()" (click)="closeDialog()">Cancel</button><button type="button" class="button danger" [disabled]="store.busy()" (click)="deleteBounty()">{{ store.busy() ? 'Deleting...' : 'Delete permanently' }}</button></div>
            }
            @if (saveError() || store.error()) { <p class="dialog-error" role="alert">{{ saveError() || store.error() }}</p> }
          </section>
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; min-width: 0; --paper: #ccc9c0; --ink: #292b28; --stamp: #923b36; }
    * { box-sizing: border-box; }
    .head-actions, .wanted-toolbar { display: flex; flex-wrap: wrap; gap: .75rem; align-items: end; }
    .search-label { display: grid; gap: .45rem; flex: 1 1 240px; }
    .filter-label { display: grid; gap: .45rem; flex: 0 1 210px; min-width: 0; }
    select { background: #171b1b; border: 1px solid #59605e; color: #e4e6df; border-radius: 3px; padding: .65rem; max-width: 100%; }
    .result-count { margin: 1.25rem 0 .75rem; font-size: .8rem; }
    .poster-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 325px), 1fr)); align-items: start; gap: 1.5rem; padding: .25rem 0 1.5rem; }
    .wanted-poster { position: relative; min-width: 0; color: var(--ink); background-color: var(--paper); background-image: repeating-linear-gradient(3deg, transparent 0 4px, #34352d06 4px 5px), repeating-linear-gradient(93deg, transparent 0 8px, #fff2 8px 9px); border: 1px solid #8e9187; border-top: 6px dotted #525951; border-bottom: 6px dotted #525951; padding: 1.15rem; box-shadow: 3px 6px 0 #0003; }
    .poster-topline { display: flex; justify-content: space-between; gap: .5rem; text-transform: uppercase; font: 600 .58rem/1.5 'Courier New', monospace; border-bottom: 2px solid var(--ink); padding-bottom: .45rem; overflow-wrap: anywhere; }
    .wanted-word { font: 900 3.65rem/.98 'Rockwell', 'Courier New', monospace; text-align: center; padding-top: .8rem; letter-spacing: 0; color: #292b28; text-shadow: 1px 0 #ccc9c0; }
    .poster-deck { text-align: center; text-transform: uppercase; font: .61rem/1.5 'Courier New', monospace; margin: .4rem 0 .85rem; }
    .portrait-frame { position: relative; width: 100%; aspect-ratio: 4 / 3; background: repeating-linear-gradient(0deg, #70756f 0 1px, #8b8e86 1px 22px); border: 2px solid var(--ink); overflow: hidden; }
    .portrait-frame img { display: block; width: 100%; height: 100%; object-fit: contain; background: #6d726a; filter: grayscale(1) contrast(1.12); }
    .silhouette { position: absolute; inset: 0; overflow: hidden; background: repeating-linear-gradient(0deg, transparent 0 24px, #363c3644 24px 25px); }
    .silhouette-head { position: absolute; top: 13%; left: 36%; width: 28%; height: 47%; background: #303631; border-radius: 42% 42% 45% 45%; box-shadow: inset -10px -3px 0 #242b26; }
    .silhouette-shoulders { position: absolute; width: 83%; height: 63%; bottom: -19%; left: 8.5%; background: #303631; border-radius: 47% 47% 0 0; box-shadow: inset -25px 0 #242b26; }
    .silhouette span { position: absolute; bottom: .45rem; left: 0; width: 100%; text-align: center; font: bold .6rem/1.5 'Courier New', monospace; color: #d3d5ca; text-transform: uppercase; }
    .status-stamp { position: absolute; left: 6%; bottom: 14%; max-width: 90%; transform: rotate(-11deg); border: 3px double var(--stamp); color: var(--stamp); background: #d4d0c4e8; font: 900 1.5rem/1.1 'Courier New', monospace; padding: .2rem .55rem; overflow-wrap: anywhere; box-shadow: 1px 1px 0 #923b3633; }
    .closed-warrant { border-style: solid; }
    .subject-block { text-align: center; margin: 1rem 0 .9rem; }
    .subject-block h2 { font: 900 1.7rem/1.1 'Rockwell', Georgia, serif; text-transform: uppercase; margin: 0; color: var(--ink); overflow-wrap: anywhere; }
    .fighter-title { font: italic .95rem/1.5 Georgia, serif; margin: .3rem 0 .65rem; overflow-wrap: anywhere; }
    .poster-gang { display: inline-flex; gap: .45rem; align-items: center; justify-content: center; background: #292b2810; color: var(--ink); border: 1px solid #65695c; padding: .25rem .45rem; border-radius: 2px; font-size: .72rem; max-width: 100%; overflow-wrap: anywhere; }
    .poster-gang i { display: block; flex: 0 0 9px; width: 9px; height: 9px; border: 1px solid #292b2860; }
    .reward-block { display: grid; justify-items: center; text-align: center; gap: .3rem; padding: .8rem .2rem; border-top: 3px double var(--ink); border-bottom: 3px double var(--ink); }
    .reward-label { font: 700 .7rem/1.4 'Courier New', monospace; text-transform: uppercase; }
    .reward-block strong { font: 900 2.1rem/1.1 'Rockwell', Georgia, serif; overflow-wrap: anywhere; max-width: 100%; font-variant-numeric: tabular-nums; }
    .reward-block small { font-size: .85rem; }
    .reward-calculation { font: .59rem/1.6 'Courier New', monospace; overflow-wrap: anywhere; }
    .poster-details { display: grid; gap: .8rem; padding: 1rem 0; font: .8rem/1.55 'Courier New', monospace; overflow-wrap: anywhere; }
    .poster-details h3 { font: 700 .65rem/1.5 'Courier New', monospace; text-transform: uppercase; margin: 0 0 .25rem; }
    .poster-details p { margin: 0; white-space: pre-wrap; }
    .charges ul { display: flex; flex-wrap: wrap; column-gap: 1.6rem; row-gap: .2rem; margin: 0; padding-left: 1.1rem; }
    .charges li { max-width: 100%; }
    .subject-stats { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; margin: 0; padding-block: .6rem; border-block: 1px solid #777c6f; }
    .subject-stats div { display: flex; justify-content: space-between; gap: .3rem; }
    .subject-stats dt { font-size: .6rem; }
    .subject-stats dd { margin: 0; font-weight: 700; }
    .poster-footnote { border-top: 1px solid var(--ink); padding-top: .6rem; font: .55rem/1.6 'Courier New', monospace; text-transform: uppercase; overflow-wrap: anywhere; }
    .poster-actions { display: flex; flex-wrap: wrap; gap: .45rem; padding-top: .9rem; margin-top: .6rem; border-top: 1px dashed #777c6f; }
    .poster-actions .button { padding: .5rem .65rem; font-size: .72rem; border: 1px solid #4d554c; border-radius: 3px; background: #2d3630; color: #ecece0; }
    .poster-actions .danger { background: #783e37; border-color: #783e37; }
    .poster-grid > .empty-state { grid-column: 1 / -1; }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 1rem; background: #080d0bd9; }
    .wanted-modal { width: min(760px, calc(100vw - 2rem)); max-width: 760px; max-height: calc(100dvh - 2rem); overflow-y: auto; background: #202725; color: #e4e6df; border: 1px solid #59655c; border-radius: 6px; box-shadow: 0 20px 70px #0008; }
    .modal-head { display: flex; justify-content: space-between; align-items: start; gap: 1rem; padding: 1.25rem; border-bottom: 1px solid #414c44; }
    .modal-body { padding: 1.25rem; }
    .modal-actions { display: flex; flex-wrap: wrap; justify-content: end; gap: .75rem; padding: 1rem 1.25rem; border-top: 1px solid #414c44; }
    fieldset { margin: 0; min-width: 0; border: 0; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    .span-2 { grid-column: 1 / -1; }
    .field { display: grid; align-content: start; gap: .45rem; min-width: 0; }
    .field input, .field textarea, .field select { max-width: 100%; min-width: 0; }
    .reward-preview { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: .4rem; border-block: 1px solid #4b5c50; padding: .8rem 0; }
    .reward-preview strong { color: #e3d398; font-size: 1.3rem; overflow-wrap: anywhere; }
    .reward-preview > span:last-child { grid-column: 1 / -1; font-size: .75rem; color: #abb9ad; }
    .crime-options { display: flex; flex-wrap: wrap; gap: .65rem 1rem; }
    .crime-options label { display: flex; align-items: center; gap: .4rem; font-size: .8rem; }
    .crime-options input { width: 17px; height: 17px; }
    .field-error, .dialog-error { color: #f1ada2; font-size: .82rem; line-height: 1.5; }
    .dialog-error { padding: 0 1.5rem 1rem; overflow-wrap: anywhere; }
    .delete-copy { overflow-wrap: anywhere; line-height: 1.6; }
    button:disabled { opacity: .5; cursor: not-allowed; }
    button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid #adc6ae; outline-offset: 3px; }
    @media (max-width: 560px) { .form-grid { grid-template-columns: minmax(0, 1fr); } .filter-label { flex: 1 1 130px; } .poster-grid { gap: 1.2rem; } .wanted-poster { padding: .95rem; } .wanted-word { font-size: 3.2rem; } }
    @media print {
      ::ng-deep body[data-wanted-print] { background: white !important; color: black !important; margin: 0 !important; }
      ::ng-deep body[data-wanted-print] * { visibility: hidden !important; text-shadow: none !important; }
      ::ng-deep body[data-wanted-print] app-wanted-board, ::ng-deep body[data-wanted-print] app-wanted-board * { visibility: visible !important; }
      ::ng-deep body[data-wanted-print] app-wanted-board { display: block !important; position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; padding: 0 !important; margin: 0 !important; }
      ::ng-deep body[data-wanted-print] app-wanted-board .board-controls { display: none !important; }
      ::ng-deep body[data-wanted-print='single'] app-wanted-board .wanted-poster:not([data-print-selected='true']) { display: none !important; }
      .board-controls { display: none !important; }
      .poster-grid { display: block; padding: 0; }
      .wanted-poster { width: 170mm; max-width: 100%; margin: 0 auto 8mm; padding: 7mm; box-shadow: none; break-inside: avoid; break-after: page; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .wanted-poster:last-child { break-after: auto; }
      .portrait-frame { aspect-ratio: 2 / 1; max-height: 65mm; }
      .wanted-word { font-size: 42pt; }
      .poster-details { gap: 3mm; }
      .status-stamp { font-size: 20pt; }
    }
  `
})
export class WantedBoard implements OnDestroy {
  readonly store = inject(CampaignStore);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private returnFocus: HTMLElement | null = null;
  private previousPrintMode: string | undefined;
  readonly statuses: readonly BountyStatus[] = ['AT LARGE', 'CAPTURED', 'TERMINATED'];
  readonly quickCrimes = ['Murder', 'Theft', 'Sabotage', 'Smuggling', 'Heresy', 'Desertion'];
  readonly search = signal('');
  readonly statusFilter = signal<BountyStatus | 'ALL'>('ALL');
  readonly gangFilter = signal('ALL');
  readonly dialog = signal<'edit' | 'delete' | null>(null);
  readonly selected = signal<Bounty | null>(null);
  readonly saveError = signal('');
  readonly failedPortraits = signal<ReadonlySet<string>>(new Set());
  readonly printTarget = signal<string | null>(null);
  readonly printing = computed(() => this.printTarget() !== null);
  readonly reward = bountyReward;
  readonly atLargeCount = computed(() => this.store.bounties().filter(bounty => bounty.status === 'AT LARGE').length);
  readonly totalReward = computed(() => this.store.bounties().filter(bounty => bounty.status === 'AT LARGE').reduce((total, bounty) => total + bountyReward(bounty), 0));
  readonly visibleBounties = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.store.bounties().filter(bounty => this.printing() || ((this.statusFilter() === 'ALL' || bounty.status === this.statusFilter()) && (this.gangFilter() === 'ALL' || (this.gangFilter() === 'NONE' ? bounty.gangId === null : bounty.gangId === this.gangFilter())) && (!query || [bounty.fighterName, bounty.title, ...bounty.crimes, bounty.gangId ? this.store.gangName(bounty.gangId) : 'Unaffiliated'].some(value => value.toLowerCase().includes(query)))))
      .sort((first, second) => bountyReward(second) - bountyReward(first) || first.fighterName.localeCompare(second.fighterName) || first.id.localeCompare(second.id));
  });
  readonly form = new FormGroup({
    fighterName: new FormControl('', { nonNullable: true, validators: [fighterRequired] }),
    title: new FormControl('', { nonNullable: true }),
    gangId: new FormControl<string | null>(null),
    status: new FormControl<BountyStatus>('AT LARGE', { nonNullable: true }),
    kills: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    advancements: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    baseValue: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    customBountyOverride: new FormControl<number | null>(null, { validators: [optionalWholeNumber] }),
    crimes: new FormControl('', { nonNullable: true }),
    notableGear: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true }),
    portraitUrl: new FormControl('', { nonNullable: true, validators: [portraitUrl] })
  });
  private readonly formValues = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly previewReward = computed(() => {
    const value = this.formValues();
    const safeNumber = (number: number | null | undefined) => typeof number === 'number' && Number.isSafeInteger(number) && number >= 0 ? number : 0;
    return bountyReward({ ...this.form.getRawValue(), id: '', crimes: [], baseValue: safeNumber(value.baseValue), kills: safeNumber(value.kills), advancements: safeNumber(value.advancements), customBountyOverride: value.customBountyOverride === null || value.customBountyOverride === undefined ? null : safeNumber(value.customBountyOverride) });
  });

  setStatusFilter(value: string): void { if (value === 'ALL' || value === 'AT LARGE' || value === 'CAPTURED' || value === 'TERMINATED') this.statusFilter.set(value); }
  resetFilters(): void { this.search.set(''); this.statusFilter.set('ALL'); this.gangFilter.set('ALL'); }
  numericInvalid(): boolean { return ['kills', 'advancements', 'baseValue', 'customBountyOverride'].some(name => this.form.get(name)?.invalid); }

  private parseCrimes(value: string): string[] {
    const unique = new Map<string, string>();
    for (const crime of value.split(',').map(item => item.trim()).filter(Boolean)) if (!unique.has(crime.toLowerCase())) unique.set(crime.toLowerCase(), crime);
    return [...unique.values()];
  }

  hasCrime(crime: string): boolean { return this.parseCrimes(this.form.controls.crimes.value).some(item => item.toLowerCase() === crime.toLowerCase()); }
  toggleCrime(crime: string): void {
    if (this.store.busy()) return;
    const crimes = this.parseCrimes(this.form.controls.crimes.value);
    this.form.controls.crimes.setValue((this.hasCrime(crime) ? crimes.filter(item => item.toLowerCase() !== crime.toLowerCase()) : [...crimes, crime]).join(', '));
    this.form.controls.crimes.markAsDirty();
  }

  safePortrait(value: string): boolean { return validPortrait(value); }
  portraitFailed(bounty: Bounty): boolean { return this.failedPortraits().has(JSON.stringify([bounty.id, bounty.portraitUrl])); }
  markPortraitFailed(bounty: Bounty): void { this.failedPortraits.update(previous => new Set([...previous, JSON.stringify([bounty.id, bounty.portraitUrl])])); }

  openEditor(bounty?: Bounty): void {
    if (!this.store.unlocked() || this.store.busy()) return;
    this.selected.set(bounty ?? null);
    this.form.reset(bounty ? { ...bounty, crimes: bounty.crimes.join(', ') } : { fighterName: '', title: '', gangId: null, status: 'AT LARGE', kills: 0, advancements: 0, baseValue: 0, customBountyOverride: null, crimes: '', notableGear: '', notes: '', portraitUrl: '' });
    this.openDialog('edit');
  }

  openDelete(bounty: Bounty): void {
    if (!this.store.unlocked() || this.store.busy()) return;
    this.selected.set(bounty); this.openDialog('delete');
  }

  private openDialog(mode: 'edit' | 'delete'): void {
    this.returnFocus = this.document.activeElement as HTMLElement | null;
    this.saveError.set('');
    this.dialog.set(mode);
    afterNextRender(() => this.document.getElementById(mode === 'edit' ? 'wanted-fighter' : 'wanted-dialog')?.focus(), { injector: this.injector });
  }

  closeDialog(): void {
    if (!this.dialog() || this.store.busy()) return;
    this.dialog.set(null); this.selected.set(null); this.returnFocus?.focus();
  }

  backdropClose(event: MouseEvent): void { if (event.target === event.currentTarget) this.closeDialog(); }
  trapFocus(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const modal = this.document.getElementById('wanted-dialog');
    const elements = modal ? Array.from(modal.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(element => element.getClientRects().length > 0) : [];
    const first = elements[0]; const last = elements[elements.length - 1];
    if (!first) { keyboard.preventDefault(); modal?.focus(); return; }
    if (keyboard.shiftKey && (this.document.activeElement === first || this.document.activeElement === modal)) { keyboard.preventDefault(); last.focus(); }
    else if (!keyboard.shiftKey && (this.document.activeElement === last || this.document.activeElement === modal)) { keyboard.preventDefault(); first.focus(); }
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.store.unlocked() || this.store.busy()) return;
    const previous = this.selected();
    const value = this.form.getRawValue();
    const bounty: Bounty = { ...value, id: previous?.id ?? crypto.randomUUID(), fighterName: value.fighterName.trim(), title: value.title.trim(), crimes: this.parseCrimes(value.crimes), notableGear: value.notableGear.trim(), notes: value.notes.trim(), portraitUrl: value.portraitUrl.trim() };
    await this.write(campaign => {
      if (bounty.gangId !== null && !campaign.gangs.some(gang => gang.id === bounty.gangId)) bounty.gangId = null;
      if (previous) {
        const index = campaign.wantedBounties.findIndex(item => item.id === previous.id);
        if (index < 0) throw new Error('This warrant no longer exists. Reopen the board.');
        campaign.wantedBounties[index] = bounty;
      } else campaign.wantedBounties.push(bounty);
    });
  }

  async deleteBounty(): Promise<void> {
    const bounty = this.selected();
    if (!bounty || this.dialog() !== 'delete' || !this.store.unlocked() || this.store.busy()) return;
    await this.write(campaign => { campaign.wantedBounties = campaign.wantedBounties.filter(item => item.id !== bounty.id); });
  }

  private async write(update: (campaign: Campaign) => void): Promise<void> {
    this.saveError.set('');
    try {
      const saved = await this.store.mutate(campaign => update(campaign));
      if (saved) this.closeDialog();
    } catch (error) { this.saveError.set(error instanceof Error ? error.message : 'The warrant could not be saved.'); }
  }

  printPosters(id?: string): void {
    const view = this.document.defaultView;
    if (!view || this.printing() || !this.store.bounties().length || (id && !this.store.bounties().some(bounty => bounty.id === id))) return;
    this.previousPrintMode = this.document.body.dataset['wantedPrint'];
    this.document.body.dataset['wantedPrint'] = id ? 'single' : 'all';
    this.printTarget.set(id ?? 'ALL');
    afterNextRender(() => {
      try { view.print(); } finally { this.finishPrint(); }
    }, { injector: this.injector });
  }

  finishPrint(): void {
    if (!this.printing()) return;
    if (this.previousPrintMode === undefined) delete this.document.body.dataset['wantedPrint'];
    else this.document.body.dataset['wantedPrint'] = this.previousPrintMode;
    this.printTarget.set(null);
  }

  ngOnDestroy(): void { this.finishPrint(); }
}