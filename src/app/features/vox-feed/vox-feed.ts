import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Dispatch, DispatchType, DISPATCH_TYPE_LABELS } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { LoreDraft, LoreEngineService, LoreInput } from '../../services/lore-engine.service';

@Component({
  selector: 'app-vox-feed',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  host: { '(document:keydown.escape)': 'closeComposer()' },
  template: `
    <header class="page-head">
      <div><p class="eyebrow">{{ store.campaign().meta.campaignTitle }} / Public transmission</p><h1 class="page-title">The Vox Register</h1><p class="subtitle">Reports from the depths. Names committed to the record.</p></div>
      @if (store.unlocked()) { <button class="button primary" type="button" [disabled]="store.busy()" (click)="openComposer()">Compose dispatch</button> }
    </header>
    <div class="edition-line"><span>Underhive broadsheet</span><span>{{ store.campaign().meta.cyclePhase }}</span><span>{{ store.dispatches().length }} dispatches on record</span></div>
    <div class="toolbar feed-toolbar"><label class="field search-field">Search the archive<input #searchInput type="search" class="search-input" placeholder="Headlines, gangs, fighter names..." [value]="search()" (input)="search.set(searchInput.value)" /></label><label class="field type-filter">Dispatch type<select #typeSelect [value]="typeFilter()" (change)="setTypeFilter(typeSelect.value)"><option value="all">All dispatches</option><option value="battle-report">Battle Reports</option><option value="hive-rumour">Unverified Hive-Intercepts</option></select></label><span class="muted" aria-live="polite">{{ filteredDispatches().length }} transmissions</span></div>
    @if (lead(); as dispatch) {
      <article class="lead-story" aria-labelledby="vox-lead-headline">
        <div class="story-meta"><span class="section-label">{{ typeLabel(dispatch) }} / {{ dispatch.cycleLabel }}</span><time [attr.datetime]="dispatch.date">{{ timestamp(dispatch.date) | date:'longDate':'UTC' }}</time></div>
        <h2 id="vox-lead-headline">{{ dispatch.headline }}</h2>
        @if (dispatch.subhead) { <p class="story-subhead">{{ dispatch.subhead }}</p> }
        <div class="chips affiliations">@for (id of dispatch.involvedGangIds; track id) { <span class="gang-tag" [style.border-color]="store.gangColor(id)">{{ gangLabel(id) }}</span> }</div>
        <div class="story-body lead-body">{{ dispatch.body }}</div>
        <footer class="story-footer">@if (dispatch.mvpFighterName) { <p><span class="section-label">MVP / </span><strong>{{ dispatch.mvpFighterName }}</strong></p> } @else { <span></span> }
          @if (store.unlocked()) { <button class="button secondary" type="button" [disabled]="store.busy()" (click)="openComposer(dispatch)">Edit dispatch</button> }
        </footer>
      </article>
      @if (archive().length) {
        <section class="archive" aria-labelledby="vox-archive-title"><h2 id="vox-archive-title" class="section-label archive-title">Earlier transmissions</h2>
          @for (item of archive(); track item.id) {
            <article class="archive-story">
              <div class="archive-date"><time [attr.datetime]="item.date">{{ timestamp(item.date) | date:'dd MMM yyyy':'UTC' }}</time><span>{{ item.cycleLabel }}</span><span class="section-label">{{ typeLabel(item) }}</span></div>
              <div class="archive-content"><h3><button class="headline-button" type="button" [attr.aria-expanded]="expandedId() === item.id" [attr.aria-controls]="'dispatch-' + item.id" (click)="toggleStory(item.id)">{{ item.headline }}</button></h3>
                @if (item.subhead) { <p class="archive-subhead">{{ item.subhead }}</p> }
                <div class="chips affiliations">@for (id of item.involvedGangIds; track id) { <span class="gang-tag" [style.border-color]="store.gangColor(id)">{{ gangLabel(id) }}</span> }</div>
                @if (item.mvpFighterName) { <p class="mvp"><span class="section-label">MVP / </span>{{ item.mvpFighterName }}</p> }
                <div [id]="'dispatch-' + item.id" [hidden]="expandedId() !== item.id"><div class="story-body">{{ item.body }}</div>
                  @if (store.unlocked()) { <button class="button secondary" type="button" [disabled]="store.busy()" (click)="openComposer(item)">Edit dispatch</button> }
                </div>
              </div>
            </article>
          }
        </section>
      }
    } @else {
      <section class="empty-state"><p class="eyebrow">Transmission silence</p><h2>{{ search() || typeFilter() !== 'all' ? 'No matching dispatches' : 'The presses are quiet' }}</h2><p>{{ search() || typeFilter() !== 'all' ? 'No dispatches match these filters.' : 'No dispatches have been filed.' }}</p>
        @if (search() || typeFilter() !== 'all') { <button type="button" class="button secondary" (click)="search.set(''); typeFilter.set('all')">Clear filters</button> }
      </section>
    }
    @if (composerOpen() && store.unlocked()) {
      <div class="modal-backdrop" (click)="closeComposer()">
        <section class="modal composer" role="dialog" aria-modal="true" aria-labelledby="vox-composer-title" (click)="$event.stopPropagation()" (keydown.tab)="trapFocus($event)">
          <div class="modal-head"><h2 id="vox-composer-title">{{ editingId() ? 'Edit transmission' : 'Dispatch composer' }}</h2><button class="icon-button" type="button" aria-label="Close dispatch composer" title="Close" [disabled]="store.busy() || aiPending()" (click)="closeComposer()">&#215;</button></div>
          <form [formGroup]="form" (ngSubmit)="publish()">
            <fieldset class="composer-fields" [disabled]="store.busy() || aiPending()"><div class="modal-body form-grid">
              <label class="field span-2">Dispatch type<select formControlName="type"><option value="battle-report">Battle Report</option><option value="hive-rumour">Unverified Hive-Intercept</option></select></label>
              <label class="field">Cycle<input formControlName="cycleLabel" maxlength="160" autofocus />@if (form.controls.cycleLabel.touched && form.controls.cycleLabel.invalid) { <span class="error">A cycle is required.</span> }</label>
              <label class="field">Date<input formControlName="date" type="date" required /></label>
              <label class="field span-2">{{ composerType() === 'battle-report' ? 'Involved gangs (required)' : 'Mentioned gangs (optional)' }}<select class="gang-select" formControlName="involvedGangIds" multiple size="5">@for (gang of store.gangs(); track gang.id) { <option [value]="gang.id">{{ gang.name }}{{ gang.active ? '' : ' (retired)' }}</option> }</select>@if (form.controls.involvedGangIds.touched && form.controls.involvedGangIds.invalid) { <span class="error">Select at least one gang for a battle report.</span> }</label>
              @if (composerType() === 'battle-report') { <label class="field span-2">MVP fighter<input formControlName="mvpFighterName" maxlength="160" /></label> }
              <label class="field span-2">{{ composerType() === 'battle-report' ? 'Battle notes' : 'Intercept notes' }}<textarea formControlName="notes" rows="5"></textarea></label>
              <div class="synthesis-toolbar span-2"><button class="button secondary" type="button" (click)="synthesize()">Synthesize offline</button><button class="button secondary" type="button" (click)="generate()">Generate with AI</button><button class="button secondary" type="button" (click)="copyPrompt()">Copy AI Prompt</button></div>
              <label class="field span-2">Headline<input formControlName="headline" maxlength="200" />@if (form.controls.headline.touched && form.controls.headline.invalid) { <span class="error">A headline is required.</span> }</label>
              <label class="field span-2">Subhead<input formControlName="subhead" maxlength="500" /></label>
              <label class="field span-2">Dispatch body<textarea formControlName="body" rows="10"></textarea>@if (form.controls.body.touched && form.controls.body.invalid) { <span class="error">Dispatch text is required.</span> }</label>
            </div></fieldset>
            <div class="composer-status" aria-live="polite">@if (aiPending()) { <p class="status">AI transmission pending...</p> } @if (draftNotice()) { <p class="status">{{ draftNotice() }}</p> }</div>
            @if (aiError()) { <p class="status error" role="alert">{{ aiError() }}</p> }
            @if (publishError()) { <p class="status error" role="alert">{{ publishError() }}</p> }
            <div class="modal-actions"><button class="button secondary" type="button" [disabled]="store.busy() || aiPending()" (click)="closeComposer()">Cancel</button><button class="button primary" type="submit" [disabled]="store.busy() || aiPending() || form.invalid">{{ store.busy() ? 'Committing...' : editingId() ? 'Save dispatch' : 'Publish dispatch' }}</button></div>
          </form>
        </section>
      </div>
    }
  `,
  styles: [`
    :host { display:block; } .edition-line { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.6rem 1rem; border-top:3px double #9b947d; border-bottom:1px solid #596158; padding:.75rem 0; text-transform:uppercase; font-size:.68rem; color:#c6c5b4; }
    .feed-toolbar { display:flex; align-items:end; justify-content:space-between; flex-wrap:wrap; gap:1rem; margin:1.4rem 0 2rem; } .search-field { width:min(100%,26rem); } .feed-toolbar > span { font-size:.75rem; padding-bottom:.7rem; }
    .type-filter { flex:1 1 12rem; max-width:20rem; min-width:0; } .type-filter select { width:100%; }
    .lead-story { border-bottom:3px double #817f6d; padding-bottom:1.5rem; } .story-meta { display:flex; justify-content:space-between; gap:1rem; flex-wrap:wrap; align-items:center; }
    .story-meta time { color:#b6bcae; font-size:.8rem; } .lead-story h2 { font-family:Georgia,'Times New Roman',serif; font-size:2.8rem; line-height:1.13; font-weight:700; max-width:27ch; margin:1rem 0; color:#f0ead8; overflow-wrap:anywhere; letter-spacing:0; }
    .story-subhead { font-family:Georgia,'Times New Roman',serif; font-size:1.25rem; line-height:1.55; color:#d5c6a9; margin:0 0 1.3rem; max-width:65ch; overflow-wrap:anywhere; }
    .affiliations { display:flex; flex-wrap:wrap; gap:.6rem; margin:.8rem 0 1.2rem; } .gang-tag { border-left:3px solid; padding-left:.55rem; font-size:.75rem; overflow-wrap:anywhere; }
    .story-body { white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.85; font-size:.94rem; color:#d1d6cb; margin:1rem 0 1.5rem; max-width:85ch; } .lead-body { font-family:Georgia,'Times New Roman',serif; font-size:1.1rem; }
    .story-footer { display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap; } .story-footer p,.mvp { font-size:.8rem; overflow-wrap:anywhere; }
    .archive-title { margin:2rem 0 1rem; } .archive-story { display:grid; grid-template-columns:9rem minmax(0,1fr); gap:1.5rem; padding:1.5rem 0; border-top:1px solid #414a42; }
    .archive-date { display:flex; flex-direction:column; gap:.6rem; font-size:.7rem; color:#b5bcac; overflow-wrap:anywhere; } .archive-date time { color:#e4bb70; }
    .archive-content { min-width:0; } .archive-content h3 { margin:0 0 .6rem; } .headline-button { border:0; padding:0; font:700 1.5rem/1.3 Georgia,'Times New Roman',serif; color:#e7e4d6; background:transparent; text-align:left; cursor:pointer; overflow-wrap:anywhere; }
    .headline-button:hover { color:#efbd6d; } .headline-button:focus-visible { outline:2px solid #efbd6d; outline-offset:4px; } .archive-subhead { line-height:1.6; font-size:.88rem; color:#bbc5b9; overflow-wrap:anywhere; }
    .composer { width:min(48rem,calc(100vw - 2rem)); max-height:92dvh; overflow:auto; } .composer-fields { border:0; padding:0; margin:0; min-width:0; }
    .synthesis-toolbar { display:flex; gap:.6rem; flex-wrap:wrap; padding:.6rem 0 1.1rem; border-bottom:1px solid #465044; } .gang-select { min-height:7rem; } .composer-status { padding:0 1rem; } .error { color:#f3a899; }
    @media(max-width:600px) { .feed-toolbar { flex-direction:column; align-items:stretch; } .search-field,.type-filter { width:100%; max-width:none; flex:none; } .lead-story h2 { font-size:2rem; } .archive-story { grid-template-columns:1fr; gap:.75rem; } .archive-date { flex-direction:row; flex-wrap:wrap; gap:.5rem 1rem; } .story-subhead { font-size:1.1rem; } }
  `]
})
export class VoxFeed {
  timestamp(value: string): number { return Date.parse(value); }
  public readonly store = inject(CampaignStore);
  private readonly lore = inject(LoreEngineService);
  private readonly formBuilder = inject(FormBuilder).nonNullable;
  private generation = 0;
  readonly search = signal('');
  readonly typeFilter = signal<DispatchType | 'all'>('all');
  readonly expandedId = signal<string | null>(null);
  readonly composerOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly aiPending = signal(false);
  readonly aiError = signal('');
  readonly publishError = signal('');
  readonly draftNotice = signal('');
  readonly form = this.formBuilder.group({
    type: this.formBuilder.control<DispatchType>('battle-report', Validators.required),
    cycleLabel: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(160)]],
    date: ['', [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)]],
    involvedGangIds: this.formBuilder.control<string[]>([], Validators.required), notes: [''], mvpFighterName: ['', Validators.maxLength(160)],
    headline: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    subhead: ['', Validators.maxLength(500)], body: ['', [Validators.required, Validators.pattern(/\S/)]]
  });
  readonly composerType = toSignal(this.form.controls.type.valueChanges, { initialValue: this.form.controls.type.value });
  readonly filteredDispatches = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const type = this.typeFilter();
    return this.store.dispatches().filter(dispatch => (type === 'all' || (dispatch.type ?? 'battle-report') === type) && (!query || [dispatch.headline, dispatch.subhead, dispatch.body, dispatch.cycleLabel, dispatch.mvpFighterName, ...dispatch.involvedGangIds.map(id => this.gangLabel(id))].join(' ').toLocaleLowerCase().includes(query)));
  });
  readonly lead = computed(() => this.filteredDispatches()[0] ?? null);
  readonly archive = computed(() => this.filteredDispatches().slice(1));

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.generation++; });
    this.form.controls.type.valueChanges.pipe(takeUntilDestroyed()).subscribe(type => {
      this.form.controls.involvedGangIds.setValidators(type === 'battle-report' ? Validators.required : null);
      this.form.controls.involvedGangIds.updateValueAndValidity();
    });
  }

  typeLabel(dispatch: Dispatch): string { return DISPATCH_TYPE_LABELS[dispatch.type ?? 'battle-report']; }

  setTypeFilter(value: string): void {
    if (value === 'all' || value === 'battle-report' || value === 'hive-rumour') this.typeFilter.set(value);
  }

  gangLabel(id: string): string {
    const gang = this.store.gang(id);
    return gang ? `${gang.name}${gang.active ? '' : ' (retired)'}` : 'Unknown gang';
  }

  toggleStory(id: string): void { this.expandedId.update(current => current === id ? null : id); }

  openComposer(dispatch?: Dispatch): void {
    if (!this.store.unlocked() || this.store.busy() || this.aiPending()) return;
    this.editingId.set(dispatch?.id ?? null);
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    this.form.reset({ type: dispatch?.type ?? 'battle-report', cycleLabel: dispatch?.cycleLabel ?? this.store.campaign().meta.cyclePhase, date: dispatch ? new Date(dispatch.date).toISOString().slice(0, 10) : date, involvedGangIds: [...(dispatch?.involvedGangIds ?? [])], notes: dispatch?.body ?? '', mvpFighterName: dispatch?.mvpFighterName ?? '', headline: dispatch?.headline ?? '', subhead: dispatch?.subhead ?? '', body: dispatch?.body ?? '' });
    this.aiError.set(''); this.publishError.set(''); this.draftNotice.set(''); this.composerOpen.set(true);
  }

  closeComposer(): void { if (!this.store.busy() && !this.aiPending()) this.composerOpen.set(false); }

  synthesize(): void {
    if (!this.canCompose()) return;
    this.aiError.set('');
    try { this.applyDraft(this.lore.synthesize(this.loreInput())); this.draftNotice.set('Offline draft prepared.'); }
    catch (error) { this.aiError.set(this.store.message(error)); }
  }

  async generate(): Promise<void> {
    if (!this.canCompose()) return;
    this.aiError.set(''); this.draftNotice.set(''); this.aiPending.set(true);
    const generation = ++this.generation;
    try {
      const draft = await this.lore.generate(this.loreInput());
      if (generation === this.generation) { this.applyDraft(draft); this.draftNotice.set('AI draft prepared / editorial review pending.'); }
    } catch (error) { if (generation === this.generation) this.aiError.set(this.store.message(error)); }
    finally { if (generation === this.generation) this.aiPending.set(false); }
  }

  async copyPrompt(): Promise<void> {
    if (this.canCompose()) await this.store.copy(this.lore.prompt(this.loreInput()));
  }

  async publish(): Promise<void> {
    if (!this.canCompose()) return;
    this.form.markAllAsTouched(); this.publishError.set('');
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    const date = new Date(`${value.date}T12:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value.date) { this.publishError.set('Enter a valid dispatch date.'); return; }
    const id = this.editingId();
    const existing = id ? this.store.dispatches().find(dispatch => dispatch.id === id) : undefined;
    if (id && !existing) { this.publishError.set('This dispatch no longer exists. Your draft is retained.'); return; }
    const dispatch: Dispatch = { id: id ?? crypto.randomUUID(), type: value.type, cycleLabel: value.cycleLabel.trim(), date: existing && existing.date.slice(0, 10) === value.date ? existing.date : date.toISOString(), involvedGangIds: [...new Set(value.involvedGangIds)], mvpFighterName: value.type === 'battle-report' ? value.mvpFighterName.trim() : '', headline: value.headline.trim(), subhead: value.subhead.trim(), body: value.body.trim() };
    const success = await this.store.mutate(campaign => {
      const index = campaign.voxDispatches.findIndex(record => record.id === dispatch.id);
      if (index >= 0) campaign.voxDispatches[index] = dispatch;
      else campaign.voxDispatches.push(dispatch);
    });
    if (success) { this.composerOpen.set(false); this.expandedId.set(dispatch.id); }
    else this.publishError.set(this.store.error() || 'The dispatch was not saved. Your notes and draft are retained.');
  }

  trapFocus(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const dialog = event.currentTarget as HTMLElement;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(control => !control.closest('fieldset:disabled'));
    const first = controls[0]; const last = controls[controls.length - 1];
    if (keyboard.shiftKey && document.activeElement === first) { keyboard.preventDefault(); last?.focus(); }
    else if (!keyboard.shiftKey && document.activeElement === last) { keyboard.preventDefault(); first?.focus(); }
  }

  private canCompose(): boolean { return this.composerOpen() && this.store.unlocked() && !this.store.busy() && !this.aiPending(); }

  private loreInput(): LoreInput {
    const value = this.form.getRawValue();
    return { type: value.type, cycleLabel: value.cycleLabel.trim(), date: value.date, gangNames: value.involvedGangIds.map(id => this.store.gangName(id)), notes: value.notes, mvpFighterName: value.type === 'battle-report' ? value.mvpFighterName.trim() : '' };
  }

  private applyDraft(draft: LoreDraft): void { this.form.patchValue(draft); this.form.markAsDirty(); }
}