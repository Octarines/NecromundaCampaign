import { DOCUMENT, DecimalPipe } from '@angular/common';
import { Component, Injector, OnDestroy, afterNextRender, computed, inject, signal } from '@angular/core';
import { Bounty, BountyStatus, Campaign, GangMember, advancementCount, bountyReward, fighterValue } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { MediaGistService } from '../../services/media-gist.service';
import { GangerPortraitComponent } from '../../shared/portraits/ganger-portrait';

@Component({
  selector: 'app-wanted-board',
  standalone: true,
  imports: [DecimalPipe, GangerPortraitComponent],
  host: { '(document:keydown.escape)': 'closeDialog()', '(window:afterprint)': 'finishPrint()' },
  template: `
    <header class="page-head board-controls">
      <div><p class="eyebrow">Enforcement circular // Open warrants</p><h1 class="page-title">The wanted board</h1><p class="subtitle">{{ atLargeCount() }} at large / {{ totalReward() | number:'1.0-0' }} credits in open rewards</p></div>
      <div class="head-actions"><button type="button" class="button secondary" [disabled]="!store.bounties().length || printing()" (click)="printPosters()">Print all</button>@if (store.unlocked()) { <button type="button" class="button primary" [disabled]="(store.busy() || saving() || media.busy())" (click)="openEditor()">+ Issue warrant</button> }</div>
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
            <app-ganger-portrait [portraitUrl]="bounty.portraitUrl" [config]="media.get(bounty.memberId || bounty.id, bounty.fighterName, store.gangColor(bounty.gangId))" [name]="bounty.fighterName" />
            <span class="status-stamp" [class.closed-warrant]="bounty.status !== 'AT LARGE'">{{ bounty.status }}</span>
          </div>
          <div class="subject-block"><h2>{{ bounty.fighterName }}</h2>@if (bounty.title) { <p class="fighter-title">{{ bounty.title }}</p> }<span class="gang-tag poster-gang"><i [style.background-color]="store.gangColor(bounty.gangId)" aria-hidden="true"></i>{{ bounty.gangId ? store.gangName(bounty.gangId) : 'Unaffiliated' }}</span></div>
          <div class="reward-block"><span class="reward-label">{{ bounty.status === 'AT LARGE' ? 'Reward offered' : 'Warrant value' }}</span><strong>{{ reward(bounty) | number:'1.0-0' }} <small>CR</small></strong><span class="reward-calculation">{{ bounty.customBountyOverride !== null ? 'Arbitrator override' : 'Fighter value ' + fighterValue(bounty) + ' + ' + bounty.kills + ' kills × 25 + ' + advancementCount(bounty) + ' advances × 10' }}</span></div>
          <div class="poster-details"><section class="charges"><h3>Known crimes</h3>@if (bounty.crimes.length) { <ul>@for (crime of bounty.crimes; track $index) { <li>{{ crime }}</li> }</ul> } @else { <p>Charges sealed</p> }</section><dl class="subject-stats"><div><dt>Confirmed kills</dt><dd>{{ bounty.kills | number:'1.0-0' }}</dd></div><div><dt>Advancements</dt><dd>{{ advancementCount(bounty) | number:'1.0-0' }}</dd></div></dl><section><h3>Notable gear</h3>
            @for (entry of bounty.wargear ?? []; track entry.id) { <p>{{ entry.name }}</p> }
            @if (bounty.notableGear) { <p>{{ bounty.notableGear }}</p> }
            @if (!bounty.wargear?.length && !bounty.notableGear) { <p>No equipment recorded</p> }
          </section><section><h3>Field notes</h3><p>{{ bounty.notes || 'No additional intelligence' }}</p></section></div>
          <div class="poster-footnote">Warrant authority // {{ store.campaign().meta.campaignTitle }}</div>
          <footer class="poster-actions board-controls"><button type="button" class="button secondary" [disabled]="printing()" (click)="printPosters(bounty.id)" [attr.aria-label]="'Print poster for ' + bounty.fighterName">Print poster</button>@if (store.unlocked()) { <button type="button" class="button secondary" [disabled]="(store.busy() || saving() || media.busy())" (click)="openEditor(bounty)">Edit</button><button type="button" class="button danger" [disabled]="(store.busy() || saving() || media.busy())" (click)="openDelete(bounty)">Delete</button> }</footer>
        </article>
      } @empty {
        <div class="empty-state board-controls"><h2>No warrants found</h2><p>{{ store.bounties().length ? 'No records match the current filters.' : 'The board is clear. No wanted fighters are on file.' }}</p>@if (store.bounties().length) { <button type="button" class="button secondary" (click)="resetFilters()">Clear filters</button> }</div>
      }
    </section>

    @if (dialog(); as mode) {
      @if (store.unlocked()) {
        <div class="modal-backdrop board-controls" (click)="backdropClose($event)">
          <section class="modal wanted-modal" id="wanted-dialog" role="dialog" aria-modal="true" aria-labelledby="wanted-dialog-title" tabindex="-1" (keydown.tab)="trapFocus($event)">
            <header class="modal-head"><div><p class="eyebrow">Warrant administration</p><h2 id="wanted-dialog-title">{{ mode === 'delete' ? 'Delete warrant' : selected() ? 'Edit warrant' : 'Issue warrant' }}</h2></div><button type="button" class="icon-button" aria-label="Close warrant dialog" title="Close" [disabled]="(store.busy() || saving() || media.busy())" (click)="closeDialog()">&#215;</button></header>
            @if (mode === 'edit') {
              <form (submit)="$event.preventDefault(); save()">
                <fieldset class="modal-body form-grid" [disabled]="(store.busy() || saving() || media.busy())">
                  @if (selected(); as bounty) { <label class="field span-2">Warrant ID<input [value]="bounty.id" readonly></label> }
                  <label class="field">Gang<select id="wanted-fighter" [value]="rosterGangId()" (change)="selectGang($any($event.target).value)"><option value="">Select gang</option>@for (gang of store.gangs(); track gang.id) { <option [value]="gang.id">{{ gang.name }}</option> }</select></label>
                  <label class="field">Gang member<select [value]="rosterMemberId()" (change)="rosterMemberId.set($any($event.target).value)"><option value="">Select ganger</option>@for (member of rosterMembers(); track member.id) { <option [value]="member.id">{{ member.fighterName }}</option> }</select></label>
                  @if (rosterMember(); as member) { <div class="roster-preview span-2"><app-ganger-portrait [portraitUrl]="member.portraitUrl" [config]="media.get(member.id, member.fighterName, store.gangColor(rosterGangId()))" [name]="member.fighterName" /><div><h3>{{ member.fighterName }}</h3><p>{{ member.title }}</p><p>{{ member.status }} / {{ member.kills }} kills / {{ advancementCount(member) }} advances</p><strong>{{ memberReward(member) }} CR</strong><p>{{ member.crimes.join(', ') }}</p>@for (entry of member.wargear ?? []; track entry.id) { <p>{{ entry.name }}</p> }<p>{{ member.notableGear }}</p><p>{{ member.notes }}</p></div></div> }
                  @if (!rosterMembers().length) { <p class="muted span-2">No members in this roster. <a href="#/gangs">Open gang registry</a></p> }
                  @if (selected() && !selected()?.memberId) { <p class="muted span-2">Legacy warrant: select a roster member to link this record. The original remains unchanged until saved.</p> }
                </fieldset>
                <div class="modal-actions"><button type="button" class="button secondary" [disabled]="(store.busy() || saving() || media.busy())" (click)="closeDialog()">Cancel</button><button type="submit" class="button primary" [disabled]="store.busy() || saving() || !rosterMember()">{{ saving() ? 'Saving...' : 'Save warrant' }}</button></div>
              </form>
            } @else {
              <div class="modal-body delete-copy"><h3>{{ selected()?.fighterName }}</h3><p>Permanently delete this warrant and its record? No other campaign records will be changed.</p></div><div class="modal-actions"><button type="button" class="button secondary" [disabled]="(store.busy() || saving() || media.busy())" (click)="closeDialog()">Cancel</button><button type="button" class="button danger" [disabled]="(store.busy() || saving() || media.busy())" (click)="deleteBounty()">{{ (store.busy() || saving() || media.busy()) ? 'Deleting...' : 'Delete permanently' }}</button></div>
            }
            @if (saveError() || store.error()) { <p class="dialog-error" role="alert">{{ saveError() || store.error() }}</p> }
          </section>
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; min-width: 0; --paper: var(--surface); --ink: var(--text); --stamp: var(--amber); }
    * { box-sizing: border-box; }
    .head-actions, .wanted-toolbar { display: flex; flex-wrap: wrap; gap: .75rem; align-items: end; }
    .search-label { display: grid; gap: .45rem; flex: 1 1 240px; }
    .filter-label { display: grid; gap: .45rem; flex: 0 1 210px; min-width: 0; }
    select { background: #171b1b; border: 1px solid #59605e; color: #e4e6df; border-radius: 3px; padding: .65rem; max-width: 100%; }
    .result-count { margin: 1.25rem 0 .75rem; font-size: .8rem; }
    .poster-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 325px), 1fr)); align-items: start; gap: 1.5rem; padding: .25rem 0 1.5rem; }
    .wanted-poster { position: relative; min-width: 0; color: var(--ink); background: repeating-linear-gradient(0deg, transparent 0 3px, #0003 3px 4px), var(--paper); border: 1px solid var(--line); border-top: 3px solid var(--amber); padding: 1.15rem; }
    .poster-topline { display: flex; justify-content: space-between; gap: .5rem; text-transform: uppercase; font: 600 .58rem/1.5 'Courier New', monospace; border-bottom: 2px solid var(--ink); padding-bottom: .45rem; overflow-wrap: anywhere; }
    .wanted-word { font: 400 3.65rem/.98 'Black Ops One', 'Courier New', monospace; text-align: center; padding-top: .8rem; letter-spacing: 0; color: var(--amber); text-shadow: 0 0 12px color-mix(in srgb, var(--amber) 25%, transparent); }
    .poster-deck { text-align: center; text-transform: uppercase; font: .61rem/1.5 'Courier New', monospace; margin: .4rem 0 .85rem; }
    .portrait-frame { position: relative; width: 100%; aspect-ratio: 4 / 3; background: #101b16; border: 2px solid var(--ink); overflow: hidden; }
    .portrait-frame app-ganger-portrait { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
    .portrait-frame ::ng-deep svg { image-rendering: pixelated; shape-rendering: crispEdges; }
    .status-stamp { position: absolute; left: 6%; bottom: 8%; max-width: 90%; border: 1px solid var(--stamp); color: var(--stamp); background: #050805ed; font: 700 1.1rem/1.2 'Share Tech Mono', monospace; padding: .35rem .55rem; overflow-wrap: anywhere; }
    .closed-warrant { border-style: solid; }
    .subject-block { text-align: center; margin: 1rem 0 .9rem; }
    .subject-block h2 { font: 400 1.7rem/1.1 'Black Ops One', monospace; text-transform: uppercase; margin: 0; color: var(--ink); overflow-wrap: anywhere; }
    .fighter-title { font: .95rem/1.5 'Share Tech Mono', monospace; margin: .3rem 0 .65rem; color: var(--muted); overflow-wrap: anywhere; }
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
    .span-2 { grid-column: 1 / -1; min-width: 0; }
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
    .poster-gang, .subject-stats, .poster-actions, .poster-actions .button { border-color: var(--line); }
    .poster-gang, .poster-actions .button { background: var(--surface); color: var(--text); }
    .poster-deck, .poster-topline, .reward-calculation, .poster-footnote { color: var(--muted); }
    .reward-block strong { color: var(--amber); font-family: 'Share Tech Mono', monospace; }
    .poster-actions .danger { color: var(--red); }
    .roster-preview { display: grid; grid-template-columns: 128px minmax(0, 1fr); gap: 1rem; align-items: start; }
    .roster-preview app-ganger-portrait { width: 128px; height: 128px; }
    .roster-preview p { overflow-wrap: anywhere; }
    @media (max-width: 420px) { .roster-preview { grid-template-columns: minmax(0, 1fr); } }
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
      .wanted-poster { --paper: white; --ink: #111111; --stamp: #111111; --text: #111111; --muted: #333333; --amber: #111111; --line: #777777; width: 170mm; max-width: 100%; margin: 0 auto 8mm; padding: 7mm; background: white; box-shadow: none; break-inside: avoid; break-after: page; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .wanted-poster:last-child { break-after: auto; }
      .portrait-frame { aspect-ratio: 2 / 1; max-height: 65mm; background: white; border-width: 1px; }
      .portrait-frame app-ganger-portrait, .portrait-frame ::ng-deep app-ganger-portrait * { background: transparent !important; box-shadow: none !important; image-rendering: pixelated !important; }
      .portrait-frame ::ng-deep app-ganger-portrait::before, .portrait-frame ::ng-deep app-ganger-portrait::after { display: none !important; }
      .wanted-word { font-size: 42pt; }
      .poster-details { gap: 3mm; }
      .status-stamp { font-size: 20pt; background: white; }
    }
  `
})
export class WantedBoard implements OnDestroy {
  readonly fighterValue = fighterValue;
  readonly advancementCount = advancementCount;
  readonly store = inject(CampaignStore);
  readonly media = inject(MediaGistService);
  private draftId = '';
  readonly saving = signal(false);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private returnFocus: HTMLElement | null = null;
  private previousPrintMode: string | undefined;
  readonly statuses: readonly BountyStatus[] = ['AT LARGE', 'CAPTURED', 'TERMINATED'];
  readonly search = signal('');
  readonly statusFilter = signal<BountyStatus | 'ALL'>('ALL');
  readonly gangFilter = signal('ALL');
  readonly dialog = signal<'edit' | 'delete' | null>(null);
  readonly selected = signal<Bounty | null>(null);
  readonly saveError = signal('');
  readonly printTarget = signal<string | null>(null);
  readonly printing = computed(() => this.printTarget() !== null);
  readonly reward = bountyReward;
  readonly rosterGangId = signal('');
  readonly rosterMemberId = signal('');
  readonly rosterMembers = computed(() => this.store.gang(this.rosterGangId())?.members ?? []);
  readonly rosterMember = computed(() => this.rosterMembers().find(member => member.id === this.rosterMemberId()));
  readonly memberReward = (member: GangMember): number => bountyReward({ ...member, gangId: null });
  selectGang(id: string): void { this.rosterGangId.set(id); this.rosterMemberId.set(''); }
  readonly atLargeCount = computed(() => this.store.bounties().filter(bounty => bounty.status === 'AT LARGE').length);
  readonly totalReward = computed(() => this.store.bounties().filter(bounty => bounty.status === 'AT LARGE').reduce((total, bounty) => total + bountyReward(bounty), 0));
  readonly visibleBounties = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.store.bounties().filter(bounty => this.printing() || ((this.statusFilter() === 'ALL' || bounty.status === this.statusFilter()) && (this.gangFilter() === 'ALL' || (this.gangFilter() === 'NONE' ? bounty.gangId === null : bounty.gangId === this.gangFilter())) && (!query || [bounty.fighterName, bounty.title, ...bounty.crimes, bounty.gangId ? this.store.gangName(bounty.gangId) : 'Unaffiliated'].some(value => value.toLowerCase().includes(query)))))
      .sort((first, second) => bountyReward(second) - bountyReward(first) || first.fighterName.localeCompare(second.fighterName) || first.id.localeCompare(second.id));
  });

  setStatusFilter(value: string): void { if (value === 'ALL' || value === 'AT LARGE' || value === 'CAPTURED' || value === 'TERMINATED') this.statusFilter.set(value); }
  resetFilters(): void { this.search.set(''); this.statusFilter.set('ALL'); this.gangFilter.set('ALL'); }

  openEditor(bounty?: Bounty): void {
    if (!this.store.unlocked() || (this.store.busy() || this.saving() || this.media.busy())) return;
    this.draftId = bounty?.id ?? crypto.randomUUID();
    this.rosterGangId.set(bounty?.gangId ?? ''); this.rosterMemberId.set(bounty?.memberId ?? '');
    this.selected.set(bounty ?? null);
    this.openDialog('edit');
  }

  openDelete(bounty: Bounty): void {
    if (!this.store.unlocked() || (this.store.busy() || this.saving() || this.media.busy())) return;
    this.selected.set(bounty); this.openDialog('delete');
  }

  private openDialog(mode: 'edit' | 'delete'): void {
    this.returnFocus = this.document.activeElement as HTMLElement | null;
    this.saveError.set('');
    this.dialog.set(mode);
    afterNextRender(() => this.document.getElementById(mode === 'edit' ? 'wanted-fighter' : 'wanted-dialog')?.focus(), { injector: this.injector });
  }

  closeDialog(): void {
    if (!this.dialog() || (this.store.busy() || this.saving() || this.media.busy())) return;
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
    const member = this.rosterMember();
    if (this.dialog() !== 'edit' || !member || !this.store.unlocked() || this.store.busy() || this.saving()) return;
    const bounty: Bounty = { ...member, id: this.draftId, gangId: this.rosterGangId(), memberId: member.id };
    this.saveError.set('');
    this.saving.set(true);
    let saved = false;
    try {
      saved = await this.store.mutate(campaign => {
        if (campaign.wantedBounties.some(item => item.id !== bounty.id && item.memberId === bounty.memberId)) throw new Error('This ganger already has a warrant. Edit the existing warrant instead.');
        const index = campaign.wantedBounties.findIndex(item => item.id === bounty.id);
        if (index >= 0) campaign.wantedBounties[index] = bounty;
        else campaign.wantedBounties.push(bounty);
      });
    } catch (error) { this.saveError.set(error instanceof Error ? error.message : 'The warrant and portrait could not be saved.'); }
    finally { this.saving.set(false); }
    if (saved) this.closeDialog();
  }

  async deleteBounty(): Promise<void> {
    const bounty = this.selected();
    if (!bounty || this.dialog() !== 'delete' || !this.store.unlocked() || (this.store.busy() || this.saving() || this.media.busy())) return;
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