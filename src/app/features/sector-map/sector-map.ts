import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Territory, TerritoryStatus } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { sectorLayout } from './sector-layout';

@Component({
  selector: 'app-sector-map',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  host: { '(document:keydown.escape)': 'escape()' },
  template: `
    <header class="page-head">
      <div><p class="eyebrow">Cartographic registry / {{ store.campaign().meta.cyclePhase }}</p>
        <h1 class="page-title">Tactical auspicator</h1><p class="subtitle">Sector map / Dominion territory registry</p></div>
      @if (store.unlocked()) { <button class="button primary" type="button" [disabled]="store.busy()" (click)="openEditor()">Register territory</button> }
    </header>
    <section class="toolbar" aria-label="Territory filters">
      <label class="field">Search<input #searchInput class="search-input" type="search" placeholder="Name, description, boon..." [value]="search()" (input)="search.set(searchInput.value)" /></label>
      <label class="field">Zone type<select #zoneInput [value]="zoneFilter()" (change)="zoneFilter.set(zoneInput.value)">
        <option value="">All zone types</option>
        @for (zone of store.zoneTypes(); track zone) { <option [value]="zone">{{ zone || 'Unspecified' }}</option> }
      </select></label>
      <label class="field">Owner<select #ownerInput [value]="ownerFilter()" (change)="ownerFilter.set(ownerInput.value)">
        <option value="">All owners</option><option value="unclaimed">Unclaimed</option>
        @for (gang of store.gangs(); track gang.id) { <option [value]="'gang:' + gang.id">{{ gang.name }}{{ gang.active ? '' : ' (retired)' }}</option> }
      </select></label>
      <span class="muted result-count" aria-live="polite">{{ filteredTerritories().length }} / {{ store.territories().length }} territories</span>
    </section>
    <div class="gang-legend" aria-label="Controlling gangs">
      @for (gang of store.gangs(); track gang.id) {
        <span class="legend-badge" [style.--owner-color]="store.gangColor(gang.id)"><span class="owner-dot"></span>{{ gang.name }}</span>
      }
      <span class="legend-badge"><span class="owner-dot unclaimed"></span>Unclaimed</span>
    </div>
    <div class="map-layout" [class.has-inspector]="selected() !== null">
      <section class="map-panel" aria-label="Sector territories">
        <div class="coordinate-strip"><span>GRID / DOMINION</span><span>{{ store.territories().length | number:'3.0-0' }} CONTACTS</span></div>
        <div class="plot-scroll" tabindex="0" role="region" aria-label="Territory schematic, horizontally scrollable">
          <div class="sector-plot" [style.aspect-ratio]="layout().width + ' / ' + layout().height">
            <svg class="plot-svg" [attr.viewBox]="'0 0 ' + layout().width + ' ' + layout().height" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <pattern id="sector-grid-lines" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" class="grid-line" /></pattern>
                <pattern id="sector-hazard-lines" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M 0 0 V 9" class="hazard-line" /></pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#sector-grid-lines)" />
              <path [attr.d]="'M -30 ' + (layout().height - 50) + ' C 120 ' + (layout().height * .5) + ', 300 ' + (layout().height * .7) + ', 510 45'" class="sump-channel" />
              <path [attr.d]="'M -30 ' + (layout().height - 50) + ' C 120 ' + (layout().height * .5) + ', 300 ' + (layout().height * .7) + ', 510 45'" class="sump-axis" />
              <path [attr.d]="'M 330 ' + (layout().height - 150) + ' l 115 -30 l 20 130 l -120 25 Z'" fill="url(#sector-hazard-lines)" class="hazard-patch" />
              @for (line of visibleLines(); track line.id) {
                <line [attr.x1]="line.from.x" [attr.y1]="line.from.y" [attr.x2]="line.to.x" [attr.y2]="line.to.y" class="connector" />
              }
            </svg>
            @for (node of plottedTerritories(); track node.territory.id) {
              <button type="button" class="sector-node" [class.selected]="selected()?.id === node.territory.id"
                [class.contested]="node.territory.status === 'CONTESTED'" [style.--owner-color]="store.gangColor(node.territory.ownerGangId)"
                [style.left.%]="node.position.x / layout().width * 100" [style.top.%]="node.position.y / layout().height * 100"
                [attr.aria-pressed]="selected()?.id === node.territory.id" [attr.aria-label]="node.territory.name + ', ' + ownerName(node.territory.ownerGangId) + ', ' + node.territory.status"
                [title]="node.territory.name + ' / ' + node.territory.status" (click)="inspect(node.territory.id)">
                <span class="node-ring"><span class="node-core"></span></span>
                <strong>{{ node.territory.name }}</strong><span class="node-coordinate">{{ node.position.coordinate }}</span>
              </button>
            }
          </div>
        </div>
        <div class="coordinate-strip"><span>TOPOLOGY / SCHEMATIC</span><span>AUSPEX LINK / ACTIVE</span></div>
        @if (!filteredTerritories().length) {
          <div class="empty-state"><h2>No territories on this grid</h2><p>{{ store.territories().length ? 'No records match these filters.' : 'The sector registry is empty.' }}</p>
            @if (search() || zoneFilter() || ownerFilter()) { <button class="button secondary" type="button" (click)="clearFilters()">Clear filters</button> }
          </div>
        }
      </section>
      @if (selected(); as territory) {
        <aside class="inspector" aria-labelledby="territory-inspector-title">
          <div class="inspector-head"><p class="eyebrow">Territory dossier</p><button class="icon-button" type="button" title="Close inspector" aria-label="Close inspector" (click)="closeInspector()">&#215;</button></div>
          <p class="section-label">{{ territory.zoneType }}</p><h2 id="territory-inspector-title">{{ territory.name }}</h2>
          <div class="chips"><span class="chip">{{ territory.status }}</span><span class="gang-tag" [style.border-color]="store.gangColor(territory.ownerGangId)">{{ ownerName(territory.ownerGangId) }}</span></div>
          <section><h3 class="section-label">Description</h3><p class="prose">{{ territory.description || 'No description filed.' }}</p></section>
          <section><h3 class="section-label">Territory boons</h3><p class="prose">{{ territory.boonSummary || 'No boons recorded.' }}</p></section>
          @if (store.unlocked()) {
            <label class="field">Reassign ownership<select #reassignment [value]="territory.ownerGangId ?? ''" [disabled]="store.busy()" (change)="reassign(territory, reassignment.value, reassignment)">
              <option value="">Unclaimed</option>
              @for (gang of store.gangs(); track gang.id) { <option [value]="gang.id">{{ gang.name }}{{ gang.active ? '' : ' (retired)' }}</option> }
            </select></label>
          }
          <section><h3 class="section-label">Ownership &amp; field history</h3><ol class="history">
            @for (entry of territory.historyLog.slice().reverse(); track $index) { <li>{{ entry }}</li> }
            @empty { <li class="muted">No history recorded.</li> }
          </ol></section>
          @if (store.unlocked()) {
            <div class="inspector-actions"><button class="button secondary" type="button" [disabled]="store.busy()" (click)="openEditor(territory)">Edit territory</button>
              @if (purgeId() !== territory.id) { <button class="button danger" type="button" [disabled]="store.busy()" (click)="purgeId.set(territory.id)">Purge territory</button> }
            </div>
            @if (purgeId() === territory.id) {
              <div class="purge-confirm" role="alert"><p>Permanently purge {{ territory.name }} and its history?</p><div class="inspector-actions">
                <button class="button danger" type="button" [disabled]="store.busy()" (click)="purge(territory.id)">Confirm purge</button>
                <button class="button secondary" type="button" [disabled]="store.busy()" (click)="purgeId.set(null)">Cancel</button>
              </div></div>
            }
          }
          @if (actionError()) { <p class="status error" role="alert">{{ actionError() }}</p> }
        </aside>
      }
    </div>
    <section class="territory-ledger" aria-labelledby="ledger-title">
      <div class="ledger-head"><h2 id="ledger-title">Territory ledger</h2><span>{{ filteredTerritories().length }} records</span></div>
      <div class="ledger-scroll" tabindex="0" role="region" aria-label="Territory ledger, horizontally scrollable">
        <table><thead><tr><th scope="col">Sector</th><th scope="col">Designation</th><th scope="col">Controlling gang</th><th scope="col">Boon</th><th scope="col">Status</th></tr></thead>
          <tbody>@for (node of plottedTerritories(); track node.territory.id) {
            <tr [class.active-row]="selected()?.id === node.territory.id">
              <td>{{ node.position.coordinate }}</td><th scope="row"><button type="button" class="ledger-inspect" [attr.aria-pressed]="selected()?.id === node.territory.id" (click)="inspect(node.territory.id)">{{ node.territory.name }}</button></th>
              <td><span class="ledger-owner" [style.--owner-color]="store.gangColor(node.territory.ownerGangId)"><span class="owner-dot"></span>{{ ownerName(node.territory.ownerGangId) }}</span></td>
              <td class="boon-cell">{{ node.territory.boonSummary || 'None recorded' }}</td><td [class.warning]="node.territory.status === 'CONTESTED'">{{ node.territory.status }}</td>
            </tr>
          } @empty { <tr><td colspan="5" class="muted">No matching records.</td></tr> }</tbody>
        </table>
      </div>
    </section>
    @if (editorOpen() && store.unlocked()) {
      <div class="modal-backdrop" (click)="closeEditor()">
        <section class="modal territory-modal" role="dialog" aria-modal="true" aria-labelledby="territory-editor-title" (click)="$event.stopPropagation()" (keydown.tab)="trapFocus($event)">
          <div class="modal-head"><h2 id="territory-editor-title">{{ editingId() ? 'Edit territory' : 'Register territory' }}</h2><button class="icon-button" type="button" aria-label="Close territory editor" title="Close" [disabled]="store.busy()" (click)="closeEditor()">&#215;</button></div>
          <form [formGroup]="form" (ngSubmit)="save()">
            <fieldset class="editor-fields" [disabled]="store.busy()"><div class="modal-body form-grid">
              <label class="field">Territory name<input formControlName="name" maxlength="160" autofocus />@if (form.controls.name.touched && form.controls.name.invalid) { <span class="error">A name is required.</span> }</label>
              <label class="field">Zone type<input formControlName="zoneType" list="territory-zone-types" maxlength="120" /><datalist id="territory-zone-types">@for (zone of store.zoneTypes(); track zone) { <option [value]="zone"></option> }</datalist></label>
              <label class="field">Owner<select formControlName="ownerGangId"><option value="">Unclaimed</option>@for (gang of store.gangs(); track gang.id) { <option [value]="gang.id">{{ gang.name }}{{ gang.active ? '' : ' (retired)' }}</option> }</select></label>
              <label class="field">Status<select formControlName="status">@for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }</select></label>
              <label class="field span-2">Description<textarea formControlName="description" rows="4"></textarea></label>
              <label class="field span-2">Boon summary<textarea formControlName="boonSummary" rows="3"></textarea></label>
            </div></fieldset>
            @if (actionError()) { <p class="status error" role="alert">{{ actionError() }}</p> }
            <div class="modal-actions"><button class="button secondary" type="button" [disabled]="store.busy()" (click)="closeEditor()">Cancel</button><button class="button primary" type="submit" [disabled]="store.busy() || form.invalid">{{ store.busy() ? 'Committing...' : 'Save territory' }}</button></div>
          </form>
        </section>
      </div>
    }
  `,
  styles: [`
    :host { display:block; min-width:0; container-type:inline-size; color:var(--text); }
    .toolbar { display:flex; flex-wrap:wrap; gap:1rem; align-items:end; margin-bottom:1.5rem; }
    .toolbar .field { flex:1 1 11rem; } .result-count { padding-bottom:.65rem; font-size:.8rem; }
    .map-layout { display:grid; gap:1.1rem; align-items:start; min-width:0; }
    .map-layout.has-inspector { grid-template-columns:minmax(0,1.3fr) minmax(230px,.9fr); }
    .gang-legend { display:flex; flex-wrap:wrap; gap:.4rem; margin:0 0 .85rem; }
    .legend-badge { display:inline-flex; align-items:center; gap:.4rem; border:1px solid var(--line); padding:.25rem .4rem; font-size:.65rem; max-width:100%; overflow-wrap:anywhere; }
    .unclaimed { --owner-color:var(--muted); }
    .map-panel { min-width:0; border:1px solid var(--line); position:relative; }
    .coordinate-strip { display:flex; justify-content:space-between; gap:.75rem; padding:.5rem .65rem; font-size:.58rem; color:var(--amber); flex-wrap:wrap; background:color-mix(in srgb,var(--amber) 4%,transparent); }
    .coordinate-strip:first-child { border-bottom:1px solid var(--line); }
    .coordinate-strip:last-child { border-top:1px solid var(--line); }
    .plot-scroll,.ledger-scroll { overflow:auto; max-width:100%; }
    .sector-plot { min-width:480px; width:100%; position:relative; isolation:isolate; background:color-mix(in srgb,var(--text) 1%,black); }
    .sector-plot::after { content:''; position:absolute; inset:0; pointer-events:none; background:repeating-linear-gradient(0deg,transparent 0 3px,color-mix(in srgb,var(--text) 3%,transparent) 3px 4px); }
    .plot-svg { position:absolute; inset:0; width:100%; height:100%; }
    .grid-line { fill:none; stroke:var(--line); stroke-width:.5; }
    .connector { stroke:var(--amber); stroke-width:1; opacity:.65; }
    .sump-channel { fill:none; stroke:var(--amber); stroke-width:22; opacity:.09; }
    .sump-axis { fill:none; stroke:var(--amber); stroke-width:1; stroke-dasharray:8 7; opacity:.3; }
    .hazard-line { stroke:var(--amber); stroke-width:2; opacity:.2; }
    .hazard-patch { stroke:var(--amber); stroke-width:.6; stroke-dasharray:3 4; opacity:.5; }
    .sector-node { position:absolute; transform:translate(-50%,-20px); width:130px; min-height:40px; padding:0; display:flex; flex-direction:column; align-items:center; border:0; background:transparent; color:var(--owner-color); font:inherit; cursor:pointer; z-index:1; }
    .node-ring { width:40px; height:40px; display:grid; place-items:center; flex:none; border:1px solid transparent; border-radius:50%; }
    .node-core { width:23px; height:23px; border-radius:50%; border:2px solid var(--owner-color); background:var(--owner-color); box-shadow:inset 0 0 0 5px black,0 0 9px color-mix(in srgb,var(--owner-color) 25%,transparent); }
    .sector-node strong { max-width:130px; padding:2px 4px; background:color-mix(in srgb,var(--text) 3%,black); border:1px solid var(--line); font-size:.64rem; font-weight:500; line-height:1.35; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; overflow:hidden; }
    .node-coordinate { font-size:.55rem; color:var(--muted); padding-top:3px; }
    .sector-node:hover .node-ring,.sector-node.selected .node-ring { border-color:var(--owner-color); box-shadow:0 0 0 3px color-mix(in srgb,var(--owner-color) 15%,transparent); }
    .sector-node.selected strong { color:var(--text); border-color:var(--amber); }
    .sector-node.contested .node-ring::after { content:'!'; color:crimson; font-weight:bold; position:absolute; top:0; margin-left:32px; }
    .sector-node:focus-visible,.ledger-inspect:focus-visible { outline:2px solid var(--amber); outline-offset:3px; }
    .territory-ledger { margin-top:1.5rem; border-top:1px solid var(--line); min-width:0; }
    .ledger-head { display:flex; justify-content:space-between; align-items:center; gap:1rem; padding:.8rem 0; color:var(--amber); }
    .ledger-head h2 { margin:0; font-size:.85rem; text-transform:uppercase; } .ledger-head span { font-size:.65rem; color:var(--muted); }
    table { width:100%; min-width:650px; border-collapse:collapse; table-layout:fixed; font-size:.7rem; }
    th,td { text-align:left; padding:.65rem .5rem; border-bottom:1px solid var(--line); vertical-align:top; overflow-wrap:anywhere; }
    thead th { color:var(--muted); font-size:.6rem; text-transform:uppercase; font-weight:500; }
    th:first-child,td:first-child { width:62px; } th:nth-child(2) { width:22%; } th:last-child,td:last-child { width:100px; }
    .ledger-inspect { font:inherit; text-align:left; color:var(--text); background:transparent; border:0; padding:0; min-height:40px; width:100%; cursor:pointer; overflow-wrap:anywhere; }
    .ledger-inspect:hover { color:var(--amber); text-decoration:underline; } .active-row { background:color-mix(in srgb,var(--amber) 6%,transparent); }
    .ledger-owner { display:flex; align-items:baseline; gap:.4rem; } .boon-cell { white-space:pre-wrap; color:var(--muted); } .warning { color:crimson; }
    .owner-dot { flex:0 0 .55rem; height:.55rem; border-radius:50%; background:var(--owner-color); }
    .inspector { min-width:0; border-left:1px solid var(--line); padding-left:1rem; overflow-wrap:anywhere; }
    .inspector-head,.inspector-actions { display:flex; align-items:center; justify-content:space-between; gap:.65rem; flex-wrap:wrap; }
    .inspector h2 { font-size:1.15rem; margin:.4rem 0 1rem; color:var(--amber); } .inspector section { border-top:1px solid var(--line); margin-top:1.3rem; padding-top:.7rem; }
    .inspector .field { margin-top:1.2rem; } .prose { white-space:pre-wrap; line-height:1.7; font-size:.88rem; }
    .history { list-style:none; padding:0; font-size:.78rem; line-height:1.7; } .history li { border-left:2px solid var(--amber); padding:.3rem 0 .7rem .8rem; white-space:pre-wrap; }
    .purge-confirm { border-top:1px solid crimson; margin-top:1rem; padding-top:.6rem; } .error { color:crimson; }
    .editor-fields { border:0; margin:0; padding:0; min-width:0; } .territory-modal { max-height:90dvh; overflow:auto; width:min(42rem, calc(100vw - 2rem)); }
    .empty-state { grid-column:1/-1; } .gang-tag { border-left:3px solid; padding-left:.55rem; }
    @container(max-width:999px) { .map-layout.has-inspector { grid-template-columns:1fr; } .inspector { border-left:0; border-top:1px solid var(--line); padding:1rem 0 0; } }
  `]
})
export class SectorMap {
  public readonly store = inject(CampaignStore);
  private readonly formBuilder = inject(FormBuilder).nonNullable;
  readonly search = signal('');
  readonly zoneFilter = signal('');
  readonly ownerFilter = signal('');
  readonly selectedId = signal<string | null | undefined>(undefined);
  readonly selected = computed(() => this.selectedId() === undefined ? this.store.territories()[0] ?? null : this.store.territories().find(territory => territory.id === this.selectedId()) ?? null);
  readonly editorOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly purgeId = signal<string | null>(null);
  readonly actionError = signal('');
  readonly statuses: TerritoryStatus[] = ['UNCLAIMED', 'CONTROLLED', 'CONTESTED', 'RUINED'];
  readonly form = this.formBuilder.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(160)]],
    zoneType: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    ownerGangId: [''], status: this.formBuilder.control<TerritoryStatus>('UNCLAIMED'), description: [''], boonSummary: ['']
  });
  readonly filteredTerritories = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.store.territories().filter(territory =>
      (!this.zoneFilter() || territory.zoneType === this.zoneFilter()) &&
      (!this.ownerFilter() || (this.ownerFilter() === 'unclaimed' ? territory.ownerGangId === null : `gang:${territory.ownerGangId}` === this.ownerFilter())) &&
      (!query || [territory.name, territory.zoneType, territory.description, territory.boonSummary, this.ownerName(territory.ownerGangId)].join(' ').toLocaleLowerCase().includes(query))
    );
  });
  readonly layout = computed(() => sectorLayout(this.store.territories()));
  readonly plottedTerritories = computed(() => {
    const positions = new Map(this.layout().nodes.map(position => [position.id, position]));
    return this.filteredTerritories().map(territory => ({ territory, position: positions.get(territory.id)! }));
  });
  readonly visibleLines = computed(() => {
    const visible = new Set(this.filteredTerritories().map(territory => territory.id));
    return this.layout().lines.filter(line => visible.has(line.from.id) && visible.has(line.to.id));
  });

  ownerName(id: string | null): string {
    const gang = this.store.gang(id);
    return gang ? `${gang.name}${gang.active ? '' : ' (retired)'}` : 'Unclaimed';
  }

  clearFilters(): void { this.search.set(''); this.zoneFilter.set(''); this.ownerFilter.set(''); }
  inspect(id: string): void { this.selectedId.set(id); this.purgeId.set(null); this.actionError.set(''); }
  closeInspector(): void { if (!this.store.busy()) { this.selectedId.set(null); this.purgeId.set(null); } }

  openEditor(territory?: Territory): void {
    if (!this.store.unlocked() || this.store.busy()) return;
    this.editingId.set(territory?.id ?? null);
    this.form.reset({ name: territory?.name ?? '', zoneType: territory?.zoneType ?? '', ownerGangId: territory?.ownerGangId ?? '', status: territory?.status ?? 'UNCLAIMED', description: territory?.description ?? '', boonSummary: territory?.boonSummary ?? '' });
    this.actionError.set(''); this.purgeId.set(null); this.editorOpen.set(true);
  }

  closeEditor(): void { if (!this.store.busy()) this.editorOpen.set(false); }
  escape(): void { if (this.editorOpen()) this.closeEditor(); else if (this.purgeId()) this.purgeId.set(null); else this.closeInspector(); }

  trapFocus(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const dialog = event.currentTarget as HTMLElement;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(control => !control.closest('fieldset:disabled'));
    const first = controls[0]; const last = controls[controls.length - 1];
    if (keyboard.shiftKey && document.activeElement === first) { keyboard.preventDefault(); last?.focus(); }
    else if (!keyboard.shiftKey && document.activeElement === last) { keyboard.preventDefault(); first?.focus(); }
  }

  async save(): Promise<void> {
    if (!this.store.unlocked() || this.store.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    const id = this.editingId();
    if (id && !this.store.territories().some(territory => territory.id === id)) { this.actionError.set('This territory no longer exists.'); return; }
    const recordId = id ?? crypto.randomUUID();
    const success = await this.store.mutate(campaign => {
      const current = campaign.territories.find(territory => territory.id === recordId);
      const ownerGangId = value.ownerGangId || null;
      const historyLog = [...(current?.historyLog ?? [])];
      if (!current) historyLog.push(`${new Date().toISOString()} | Registered; owner: ${this.ownerName(ownerGangId)}.`);
      else if (current.ownerGangId !== ownerGangId) historyLog.push(this.ownershipEntry(current.ownerGangId, ownerGangId));
      const territory: Territory = { id: recordId, name: value.name.trim(), zoneType: value.zoneType.trim(), ownerGangId, status: value.status, description: value.description.trim(), boonSummary: value.boonSummary.trim(), historyLog };
      if (current) campaign.territories[campaign.territories.indexOf(current)] = territory;
      else campaign.territories.push(territory);
    });
    if (success) { this.editorOpen.set(false); this.selectedId.set(recordId); this.actionError.set(''); }
    else this.actionError.set(this.store.error() || 'The territory was not saved. Your draft is retained.');
  }

  async reassign(territory: Territory, nextId: string, control: HTMLSelectElement): Promise<void> {
    control.value = territory.ownerGangId ?? '';
    if (!this.store.unlocked() || this.store.busy() || (nextId || null) === territory.ownerGangId) return;
    this.actionError.set('');
    const success = await this.store.mutate(campaign => {
      const current = campaign.territories.find(record => record.id === territory.id);
      if (!current) return;
      const ownerGangId = nextId || null;
      current.historyLog.push(this.ownershipEntry(current.ownerGangId, ownerGangId));
      current.ownerGangId = ownerGangId;
      if (current.status === 'UNCLAIMED' || current.status === 'CONTROLLED') current.status = ownerGangId ? 'CONTROLLED' : 'UNCLAIMED';
    });
    if (success) control.value = nextId;
    else this.actionError.set(this.store.error() || 'Ownership was not changed.');
  }

  async purge(id: string): Promise<void> {
    if (!this.store.unlocked() || this.store.busy() || this.purgeId() !== id) return;
    const success = await this.store.mutate(campaign => { campaign.territories = campaign.territories.filter(territory => territory.id !== id); });
    if (success) { this.selectedId.set(null); this.purgeId.set(null); this.actionError.set(''); }
    else this.actionError.set(this.store.error() || 'The territory was not purged.');
  }

  private ownershipEntry(previous: string | null, next: string | null): string {
    return `${new Date().toISOString()} | Ownership: ${this.ownerName(previous)} -> ${this.ownerName(next)}.`;
  }
}