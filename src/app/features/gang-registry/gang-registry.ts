import { DOCUMENT, DecimalPipe } from '@angular/common';
import { Component, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Campaign, Gang, GangMember, Territory, gangRating, gangWealth, advancementCount, bountyReward, fighterValue, resolveBounty } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { GangLogoConfig, fallbackLogo } from '../../models/gang-logo.model';
import { MediaGistService } from '../../services/media-gist.service';
import { PortraitSaveService } from '../../services/portrait-save.service';
import { GangerPortraitComponent } from '../../shared/portraits/ganger-portrait';
import { GangLogoComponent } from '../../shared/logos/gang-logo';
import { GangLogoEditorComponent } from '../../shared/logos/gang-logo-editor';
import { MemberEditorComponent } from './member-editor';
import { FighterCardsComponent } from './fighter-cards';
import { GangRosterComponent } from './gang-roster';
import { GangStashComponent } from './gang-stash';
import { sectorLayout } from '../sector-map/sector-layout';
import { fighterRank } from '../../models/fighter-rank';
import { TerritoryIcon } from '../sector-map/territory-icon';
import { LucideIdCard, LucidePencil, LucidePlus, LucideTrash2, LucideClipboardList, LucideArchive, LucideArchiveRestore } from '@lucide/angular';

type RegistryFilter = 'active' | 'retired' | 'all';
type RegistrySort = 'name' | 'territories' | 'reputation' | 'rating';
type GangDialog = 'edit' | 'retire' | 'reactivate' | 'remove' | 'remove-fighter';

function wholeNumber(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'number' && Number.isSafeInteger(control.value) && control.value >= 0 ? null : { wholeNumber: true };
}

function nonblank(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim() ? null : { required: true };
}

@Component({
  selector: 'app-gang-registry',
  standalone: true,
  imports: [ReactiveFormsModule, DecimalPipe, GangerPortraitComponent, GangLogoComponent, GangLogoEditorComponent, MemberEditorComponent, FighterCardsComponent, GangRosterComponent, GangStashComponent, TerritoryIcon, LucideIdCard, LucidePencil, LucidePlus, LucideTrash2, LucideClipboardList, LucideArchive, LucideArchiveRestore],
  host: { '(document:keydown.escape)': 'closeDialog()' },
  template: `
    <header class="page-head">
      <div>
        <p class="eyebrow">Campaign records // Gang registry</p>
        <h1 class="page-title">Gangs of the underhive</h1>
        <p class="subtitle">{{ activeCount() }} active crews / {{ store.gangs().length - activeCount() }} retired / {{ store.territories().length }} zones</p>
      </div>
      @if (store.unlocked()) {
        <button type="button" class="button primary" [disabled]="(store.busy() || saving() || media.busy())" (click)="openEditor()">+ Register gang</button>
      }
    </header>

    <div class="toolbar registry-toolbar" aria-label="Registry filters">
      <label class="search-label"><span class="section-label">Find a gang</span><input class="search-input" type="search" placeholder="Name, faction or player" [value]="search()" (input)="search.set($any($event.target).value)"></label>
      <div class="filter-group" role="group" aria-label="Gang activity">
        <button type="button" [class.selected]="filter() === 'active'" [attr.aria-pressed]="filter() === 'active'" (click)="filter.set('active')">Active</button>
        <button type="button" [class.selected]="filter() === 'retired'" [attr.aria-pressed]="filter() === 'retired'" (click)="filter.set('retired')">Retired</button>
        <button type="button" [class.selected]="filter() === 'all'" [attr.aria-pressed]="filter() === 'all'" (click)="filter.set('all')">All</button>
      </div>
      <label class="sort-label"><span class="section-label">Sort by</span><select [value]="sort()" (change)="setSort($any($event.target).value)"><option value="name">Gang name</option><option value="territories">Territories</option><option value="reputation">Reputation</option><option value="rating">Rating</option></select></label>
      <button type="button" class="button secondary sort-direction" [attr.aria-label]="descending() ? 'Sort ascending' : 'Sort descending'" (click)="descending.set(!descending())">{{ descending() ? 'High to low' : 'Low to high' }}</button>
    </div>

    <p class="result-count muted" role="status">{{ visibleGangs().length }} {{ visibleGangs().length === 1 ? 'gang' : 'gangs' }} on record</p>
    <section class="registry-grid" aria-label="Registered gangs">
      @for (gang of visibleGangs(); track gang.id) {
        <article class="gang-record" [class.retired]="!gang.active" [style.--gang-color]="gang.colorHex">
          <div class="record-top">
          <div class="record-actions" role="group" [attr.aria-label]="gang.name + ' actions'">
            <button type="button" class="button secondary" aria-label="View gang roster" title="View / print roster" (click)="rosterGangId.set(gang.id)"><svg lucideClipboardList></svg><span>View</span></button>
            @if (store.unlocked()) {
              <button type="button" class="button secondary" aria-label="Edit gang" title="Edit gang" [disabled]="store.busy() || saving() || media.busy()" (click)="openEditor(gang)"><svg lucidePencil></svg><span>Edit</span></button>
              <button type="button" class="button secondary" [attr.aria-label]="gang.active ? 'Retire gang' : 'Reactivate gang'" [title]="gang.active ? 'Retire gang' : 'Reactivate gang'" [disabled]="store.busy() || saving() || media.busy()" (click)="openAction(gang, gang.active ? 'retire' : 'reactivate')">@if (gang.active) { <svg lucideArchive></svg> } @else { <svg lucideArchiveRestore></svg> }<span>{{ gang.active ? 'Retire' : 'Reactivate' }}</span></button>
              <button type="button" class="button danger" aria-label="Remove gang" title="Remove gang" [disabled]="store.busy() || saving() || media.busy()" (click)="openAction(gang, 'remove')"><svg lucideTrash2></svg><span>Remove</span></button>
            }
          </div>
          <div class="record-heading"><div class="gang-logo"><app-gang-logo [config]="media.getLogo(gang.id, gang.name, gang.colorHex)" [name]="gang.name" /></div><div class="gang-identity"><h2>{{ gang.name }}</h2><p>{{ gang.faction || 'Unaffiliated' }} <span aria-hidden="true">/</span> {{ gang.playerName || 'Player unlisted' }}</p></div><span class="chip activity">{{ gang.active ? 'ACTIVE' : 'RETIRED' }}</span></div>
          </div>
          @if (gang.motto) { <blockquote>{{ gang.motto }}</blockquote> }
          <dl class="gang-metrics">
            <div><dt>Territories</dt><dd>{{ store.territoryCount(gang.id) }}</dd></div>
            <div><dt>Reputation</dt><dd>{{ gang.reputation | number:'1.0-0' }}</dd></div>
            <div><dt>Rating</dt><dd>{{ gangRating(gang) | number:'1.0-0' }}</dd></div>
            <div><dt>Credits</dt><dd>{{ gang.credits | number:'1.0-0' }}</dd></div>
            <div><dt>Wealth</dt><dd>{{ gangWealth(gang) | number:'1.0-0' }}</dd></div>
          </dl>
          <div class="gang-ledger">
            <section class="stash-summary" aria-label="Stash">
              <app-gang-stash [gang]="gang" [disabled]="saving() || media.busy()" />
            </section>
            <section class="triumph-summary" aria-label="Triumphs"><h3 class="section-label">Triumphs</h3>
              @if (gang.triumphs?.length) {
                <dl>@for (entry of gang.triumphs; track $index) { <div><dt>{{ entry.triumph || 'Unnamed triumph' }}</dt><dd>{{ entry.progress || '-' }}</dd></div> }</dl>
              } @else { <p class="muted">No triumphs recorded</p> }
            </section>
          </div>
          <div class="holdings"><h3 class="section-label">Owned zones</h3>
            @if (ownedZones().get(gang.id)?.length) {
              <div class="holdings-scroll" role="region" [attr.aria-label]="gang.name + ' owned territories'" tabindex="0">
                <table class="holdings-table"><thead><tr><th scope="col">Sector</th><th scope="col">Territory</th><th scope="col">Type</th><th scope="col">Boon</th><th scope="col">Status</th></tr></thead>
                  <tbody>@for (zone of ownedZones().get(gang.id) ?? []; track zone.id) {
                    <tr><td>{{ territoryCoordinates().get(zone.id) }}</td><th scope="row"><div class="territory-name"><app-territory-icon [type]="zone.zoneType" [icon]="zone.icon" /><span>{{ zone.name }}</span></div>@if (zone.description) { <p class="territory-description">{{ zone.description }}</p> }</th><td>{{ zone.zoneType || 'Unspecified' }}</td><td class="territory-boon">{{ zone.boonSummary || 'None recorded' }}</td><td class="territory-status">{{ zone.status }}</td></tr>
                  }</tbody>
                </table>
              </div>
            } @else { <span class="muted">No territory holdings</span> }
          </div>
          <details class="gang-roster">
            <summary>Fighter roster <span class="chip">{{ gang.members?.length ?? 0 }}</span></summary>
            @if (gang.members?.length) {
              <div class="roster-selection"><label><input type="checkbox" [checked]="allSelected(gang)" [indeterminate]="selectedCount(gang) > 0 && !allSelected(gang)" (change)="selectAll(gang, $any($event.target).checked)"> Select all</label><span class="muted">{{ selectedCount(gang) }} selected</span><button type="button" class="button secondary" [disabled]="!selectedCount(gang)" (click)="showCards(gang)"><svg lucideIdCard></svg> View selected cards</button></div>
            }
            <div class="roster-scroll" role="region" [attr.aria-label]="gang.name + ' fighter roster'" tabindex="0"><table class="member-table"><thead><tr><th scope="col">Fighter / vehicle</th><th scope="col">Type</th><th scope="col">Cost</th><th scope="col">XP<br>Current / next</th><th scope="col">REC</th><th scope="col">Lasting injuries</th><th scope="col" class="campaign-column">Campaign record</th><th scope="col">Actions</th></tr></thead><tbody>
              @for (member of gang.members ?? []; track member.id) {
                <tr>
                  <th scope="row"><div class="fighter-cell"><input type="checkbox" [attr.aria-label]="'Select ' + member.fighterName" [checked]="selectedFighters().has(member.id)" (change)="selectFighter(member.id, $any($event.target).checked)"><div class="member-portrait"><app-ganger-portrait [portraitUrl]="member.portraitUrl" [config]="media.get(member.id, member.fighterName, gang.colorHex)" [name]="member.fighterName" /></div><div class="fighter-name"><strong>{{ member.fighterName }}</strong>@if (hasWarrant(gang.id, member.id)) { <span class="chip">{{ member.status }}</span> }</div></div></th>
                  <td>{{ member.title || '-' }}<br><span class="muted">{{ rank(member.card?.currentXp ?? 0).title }}</span></td><td>{{ fighterValue(member) | number:'1.0-0' }}</td><td>{{ member.card?.currentXp ?? 0 }} / {{ rank(member.card?.currentXp ?? 0).targetXp ?? 'MAX' }}</td><td>{{ member.recovery ? 'Yes' : '-' }}</td><td class="injuries">{{ member.lastingInjuries || '-' }}</td>
                  <td class="campaign-column"><span>{{ advancementCount(member) }} advances</span><span>{{ member.kills }} kills / {{ memberReward(member) | number:'1.0-0' }} bounty</span>
                    @for (entry of member.wargear ?? []; track entry.id) { <span>{{ entry.name }}</span> }
                    @if (member.notableGear) { <span>{{ member.notableGear }}</span> }
                  </td>
                  <td><div class="member-edit"><button type="button" class="icon-button" [attr.aria-label]="'View card for ' + member.fighterName" title="View card" (click)="showCards(gang, member)"><svg lucideIdCard></svg></button>@if (store.unlocked()) { <button type="button" class="icon-button" [attr.aria-label]="'Edit ' + member.fighterName" title="Edit fighter" [disabled]="store.busy() || saving() || media.busy()" (click)="openMember(gang, member)"><svg lucidePencil></svg></button><button type="button" class="icon-button danger" [attr.aria-label]="'Remove fighter ' + member.fighterName" title="Remove fighter" [disabled]="store.busy() || saving() || media.busy()" (click)="openFighterRemoval(gang, member)"><svg lucideTrash2></svg></button> }</div></td>
                </tr>
              } @empty { <tr><td colspan="8" class="muted">No fighters registered</td></tr> }
            </tbody></table></div>
            @if (store.unlocked()) { <button type="button" class="button secondary" [disabled]="store.busy() || saving() || media.busy()" (click)="openMember(gang)">+ Add fighter</button> }
          </details>
        </article>
      } @empty {
        <div class="empty-state"><h2>No gangs on this frequency</h2><p>{{ search() ? 'No records match your search.' : 'No ' + (filter() === 'all' ? '' : filter() + ' ') + 'gangs are registered.' }}</p><button type="button" class="button secondary" (click)="resetFilters()">Show all gangs</button></div>
      }
    </section>

    @if (memberGang(); as gang) { <app-member-editor [gang]="gang" [member]="selectedMember()" (closed)="closeMember()" /> }
    @if (cardGang(); as gang) { <app-fighter-cards [gang]="gang" [members]="viewedMembers()" (closed)="cardGang.set(null)" (edit)="editFromCard(gang, $event)" /> }
    @if (rosterGang(); as gang) { <app-gang-roster [gang]="gang" [territories]="store.territories()" (closed)="rosterGangId.set(null)" /> }

    @if (dialog(); as mode) {
      @if (store.unlocked()) {
        <div class="modal-backdrop" (click)="backdropClose($event)">
          <section class="modal registry-modal" role="dialog" aria-modal="true" aria-labelledby="gang-dialog-title" tabindex="-1" id="gang-dialog" (keydown.tab)="trapFocus($event)">
            <header class="modal-head"><div><p class="eyebrow">Registry administration</p><h2 id="gang-dialog-title">{{ mode === 'edit' ? (selected() ? 'Edit gang' : 'Register gang') : mode === 'remove-fighter' ? 'Remove fighter' : mode === 'remove' ? 'Permanently remove gang' : mode === 'retire' ? 'Retire gang' : 'Reactivate gang' }}</h2></div><button type="button" class="icon-button" aria-label="Close gang dialog" title="Close" [disabled]="(store.busy() || saving() || media.busy())" (click)="closeDialog()">&#215;</button></header>
            @if (mode === 'edit') {
              <form [formGroup]="form" (ngSubmit)="save()">
                <fieldset class="modal-body form-grid" [disabled]="(store.busy() || saving() || media.busy())">
                  @if (selected(); as gang) { <label class="field span-2">Record ID<input [value]="gang.id" readonly></label> }
                  <app-gang-logo-editor class="span-2" [name]="form.controls.name.value || 'New gang'" [config]="logoDraft()" (configChange)="logoDraft.set($event)" [disabled]="store.busy() || saving() || media.busy() || !media.unlocked()" />
                  @if (!media.unlocked()) { <p class="muted span-2" role="status">Media locked. Unlock media to save this record and logo.</p> }
                  @if (media.error()) { <p class="field-error span-2" role="alert">{{ media.error() }}</p> }
                  <label class="field span-2">Gang name<input id="gang-name" formControlName="name" autocomplete="off" required [attr.aria-invalid]="form.controls.name.touched && form.controls.name.invalid"><span class="field-error" [hidden]="!form.controls.name.touched || form.controls.name.valid">Enter a gang name.</span></label>
                  <label class="field">Faction<input formControlName="faction" list="gang-factions" autocomplete="off"></label>
                  <datalist id="gang-factions">@for (faction of factions(); track faction) { <option [value]="faction"></option> }</datalist>
                  <label class="field">Player<input formControlName="playerName" autocomplete="off"></label>
                  <div class="field span-2"><label for="gang-color-hex">Banner color</label><div class="color-controls"><input type="color" aria-label="Choose gang banner color" [value]="validColor()" (input)="setColor($any($event.target).value)"><input id="gang-color-hex" formControlName="colorHex" spellcheck="false" placeholder="#77918b" maxlength="7"><div class="swatches" role="group" aria-label="Banner color swatches">@for (color of swatches; track color) { <button type="button" class="swatch" [style.background-color]="color" [attr.aria-label]="'Use banner color ' + color" [attr.aria-pressed]="form.controls.colorHex.value.toLowerCase() === color" [title]="color" (click)="setColor(color)"></button> }</div></div>@if (form.controls.colorHex.touched && form.controls.colorHex.invalid) { <span class="field-error">Use a six-digit hex color, such as #77918b.</span> }</div>
                  <label class="field">Gang rating<output>{{ selected() ? gangRating(selected()!) : 0 }}</output></label>
                  <label class="field">Credits<input type="number" formControlName="credits" min="0" step="1" required></label>
                  <label class="field">Reputation<input type="number" formControlName="reputation" min="0" step="1" required></label>
                  <label class="field">Wealth<output>{{ selected() ? gangWealth(selected()!) : 0 }}</output></label>
                  @if (selected()?.stash) { <div class="field span-2"><span>Legacy stash</span><p>{{ selected()?.stash }}</p></div> }
                  <section class="span-2 triumph-editor" formArrayName="triumphs" aria-label="Triumph tracker"><h3 class="section-label">Triumph tracker</h3>
                    @for (entry of form.controls.triumphs.controls; track entry; let index = $index) {
                      <div class="triumph-row" [formGroupName]="index"><label class="field">Triumph<input formControlName="triumph"></label><label class="field">Progress<input formControlName="progress"></label><button type="button" class="icon-button" title="Remove triumph" [attr.aria-label]="'Remove triumph ' + (index + 1)" (click)="form.controls.triumphs.removeAt(index)"><svg lucideTrash2></svg></button></div>
                    }
                    <button type="button" class="button secondary" (click)="addTriumph()"><svg lucidePlus></svg> Add triumph</button>
                  </section>
                  <label class="field activity-field"><span>Activity</span><span class="checkbox-label"><input type="checkbox" formControlName="active"> Active gang</span></label>
                  <label class="field span-2">Motto<textarea formControlName="motto" rows="3"></textarea></label>
                  @if (selected()?.active && !form.controls.active.value) { <p class="retirement-warning span-2">Retiring releases every owned zone to UNCLAIMED and records the retirement in each zone's history.</p> }
                  @if (form.touched && (form.controls.credits.invalid || form.controls.reputation.invalid)) { <p class="field-error span-2" role="alert">Credits and reputation must be nonnegative whole numbers.</p> }
                </fieldset>
                <div class="modal-actions"><button type="button" class="button secondary" [disabled]="(store.busy() || saving() || media.busy())" (click)="closeDialog()">Cancel</button><button type="submit" class="button primary" [disabled]="(store.busy() || saving() || media.busy()) || !media.unlocked() || !media.loaded() || form.invalid">{{ (store.busy() || saving() || media.busy()) ? 'Saving...' : 'Save gang' }}</button></div>
              </form>
            } @else {
              <div class="modal-body confirmation-body">
                <h3>{{ selected()?.name }}</h3>
                @if (mode === 'remove-fighter') {
                  <p>Permanently remove {{ selectedMember()?.fighterName }} from this gang? This action cannot be undone.</p>
                  @if (hasWarrant(selected()!.id, selectedMember()!.id)) { <p class="field-error" role="alert">This fighter has a linked wanted warrant. Remove that warrant before deleting the fighter.</p> }
                }
                @if (mode === 'retire') { <p>The gang remains on record. All {{ store.territoryCount(selected()!.id) }} owned zones will become UNCLAIMED, with a history entry for each release.</p> }
                @if (mode === 'reactivate') { <p>The gang will return to the active registry. Previously released territory will not be restored.</p> }
                @if (mode === 'remove') {
                  <p>This permanently removes the gang, releases its territories with history entries, and removes its affiliation from wanted posters and dispatches. Those records will be preserved.</p>
                  @if (removeStep() === 2) { <fieldset [disabled]="(store.busy() || saving() || media.busy())"><label class="field" for="gang-removal-name">Type the exact gang name to confirm<input id="gang-removal-name" [formControl]="removalName" autocomplete="off"></label></fieldset><p class="field-error">This action cannot be undone.</p> }
                }
              </div>
              <div class="modal-actions"><button type="button" class="button secondary" [disabled]="(store.busy() || saving() || media.busy())" (click)="closeDialog()">Cancel</button>@if (mode === 'remove' && removeStep() === 1) { <button type="button" class="button danger" [disabled]="(store.busy() || saving() || media.busy())" (click)="removeStep.set(2)">Continue to confirmation</button> } @else { <button type="button" class="button" [class.danger]="mode !== 'reactivate'" [class.primary]="mode === 'reactivate'" [disabled]="(store.busy() || saving() || media.busy()) || (mode === 'remove' && removalName.value !== selected()?.name) || (mode === 'remove-fighter' && hasWarrant(selected()!.id, selectedMember()!.id))" (click)="confirmAction()">{{ (store.busy() || saving() || media.busy()) ? 'Saving...' : mode === 'remove-fighter' ? 'Remove fighter' : mode === 'remove' ? 'Remove permanently' : mode === 'retire' ? 'Confirm retirement' : 'Reactivate gang' }}</button> }</div>
            }
            @if (saveError() || (mode === 'edit' && portraitSaveError()) || store.error()) { <p class="dialog-error" role="alert">{{ saveError() || (mode === 'edit' && portraitSaveError()) || store.error() }}</p> }
          </section>
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    * { box-sizing: border-box; }
    .registry-toolbar { display: flex; flex-wrap: wrap; align-items: end; gap: 1rem; }
    .search-label { flex: 1 1 230px; display: grid; gap: .45rem; }
    .sort-label { display: grid; gap: .45rem; }
    select { background: #171b1b; border: 1px solid #59605e; color: #e4e6df; padding: .65rem; border-radius: 3px; max-width: 100%; }
    .filter-group { display: flex; border: 1px solid #59605e; border-radius: 4px; overflow: hidden; }
    .filter-group button { padding: .7rem .85rem; background: transparent; color: #c5ccc6; border: 0; cursor: pointer; min-height: 42px; }
    .filter-group button.selected { background: #c5d2bd; color: #18201d; }
    .result-count { margin: 1.25rem 0 .75rem; font-size: .8rem; }
    .registry-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.2rem; }
    .gang-record { border: 1px solid #414a46; border-top: 3px solid var(--gang-color); background: linear-gradient(120deg, #222928, #1a201f); padding: 1.3rem; border-radius: 4px; min-width: 0; display: flex; flex-direction: column; }
    .gang-record.retired { border-top-style: dashed; }
    .record-heading { display: grid; grid-template-columns: 80px minmax(0, 1fr); gap: .8rem; align-items: start; }
    .gang-logo { position: relative; width: 80px; height: 80px; grid-row: span 2; overflow: hidden; background: #101b16; border: 1px solid var(--gang-color); box-shadow: inset 0 0 8px #0009; }
    .gang-logo app-gang-logo, .member-portrait app-ganger-portrait { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
    .gang-identity { flex: 1; min-width: 0; }
    h2 { margin: 0; font-size: 1.35rem; line-height: 1.25; overflow-wrap: anywhere; color: #ecede4; }
    .gang-identity p { margin: .45rem 0 0; color: #a7b3ac; font-size: .82rem; overflow-wrap: anywhere; }
    .gang-identity p span { padding: 0 .25rem; }
    .activity { grid-column: 2; justify-self: start; font-size: .65rem; }
    blockquote { margin: 1.2rem 0 0; color: #d3d4c6; font-style: italic; border-left: 2px solid #626e65; padding-left: .8rem; overflow-wrap: anywhere; }
    .gang-metrics { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-block: 1px solid #3c4741; padding: 1rem 0; margin: 1.2rem 0; gap: .6rem; }
    dt { color: #a7b3ac; font-size: .7rem; overflow-wrap: anywhere; }
    dd { color: #f0eee3; margin: .3rem 0 0; font-size: 1.2rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .holdings { margin-bottom: 1.2rem; }
    .holdings h3 { margin: 0 0 .65rem; }
    .holdings-scroll { max-width: 100%; overflow-x: auto; }
    .holdings-table { width: 100%; min-width: 760px; border-collapse: collapse; text-align: left; font-size: .8rem; }
    .holdings-table th, .holdings-table td { padding: .65rem .5rem; border-bottom: 1px solid var(--line); vertical-align: middle; overflow-wrap: anywhere; }
    .holdings-table thead th { color: var(--muted); font-size: .7rem; font-weight: 400; }
    .holdings-table :is(th, td):first-child { min-width: 64px; white-space: nowrap; }
    .holdings-table :is(th, td):nth-child(3) { min-width: 120px; }
    .holdings-table .territory-boon { min-width: 200px; }
    .holdings-table th[scope=row] { width: 28%; font-weight: 400; }
    .territory-name { display: flex; align-items: center; gap: .5rem; }
    .territory-name span { min-width: 0; }
    .holdings-table .territory-description { margin: .4rem 0 0; color: var(--muted); font-size: .75rem; font-weight: 400; white-space: pre-wrap; }
    .territory-boon { white-space: pre-wrap; }
    .holdings-table .territory-status { min-width: 160px; white-space: nowrap; }
    .gang-roster { border-top: 1px solid #3c4741; padding-block: .9rem; }
    .gang-roster summary { cursor: pointer; color: #e4e6df; font-size: .85rem; }
    .gang-roster summary .chip { margin-left: .5rem; }
    .member-list { list-style: none; margin: .8rem 0; padding: 0; }
    .member-record { display: grid; grid-template-columns: 56px minmax(0, 1fr); align-items: start; gap: .65rem; border-bottom: 1px solid #3c4741; padding-block: .85rem; }
    .member-portrait { width: 56px; height: 72px; overflow: hidden; border: 1px solid var(--gang-color); background: #101b16; }
    .member-identity { min-width: 0; overflow-wrap: anywhere; }
    .member-identity h3 { margin: 0 0 .3rem; font-size: .95rem; }
    .member-identity p { margin: .3rem 0; font-size: .75rem; color: #b7c1ba; }
    .member-identity .chip { font-size: .6rem; }
    .member-edit { grid-column: 2; display: flex; flex-wrap: wrap; gap: .5rem; }
    .gang-record { container-type: inline-size; }
    .gang-ledger { display: grid; grid-template-columns: minmax(0, 3fr) minmax(160px, 1fr); gap: 1rem 1.5rem; margin-bottom: 1.2rem; padding-bottom: 1.2rem; border-bottom: 1px solid #3c4741; }
    .gang-ledger section { min-width: 0; }
    .gang-ledger h3, .holdings h3 { margin: 0 0 .5rem; font-size: .8rem; font-weight: 600; color: var(--amber); }
    .gang-ledger p { margin: 0; font-size: .8rem; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
    .triumph-summary { border-left: 1px solid #3c4741; padding-left: 1.2rem; }
    .triumph-summary dl { display: flex; flex-direction: column; align-items: stretch; gap: .5rem; margin: 0; }
    .triumph-summary dl > div { display: flex; align-items: stretch; max-width: 100%; min-width: 0; border: 1px solid var(--line); background: color-mix(in srgb, var(--amber) 4%, transparent); }
    .triumph-summary dt, .triumph-summary dd { margin: 0; font-size: .8rem; line-height: 1.6; white-space: pre-wrap; }
    .triumph-summary dl dt, .triumph-summary dl dd { display: flex; align-items: center; min-width: 0; padding: .3rem .55rem; overflow-wrap: anywhere; }
    .triumph-summary dl dd { border-left: 1px solid var(--line); color: var(--text); background: color-mix(in srgb, var(--amber) 6%, transparent); }
    .triumph-summary dl dt { flex: 1; }
    @container (max-width: 600px) {
      .gang-ledger { grid-template-columns: minmax(0, 1fr); }
      .triumph-summary { border-left: 0; padding-left: 0; border-top: 1px solid #3c4741; padding-top: 1rem; }
    }
    .roster-scroll { max-width: 100%; overflow-x: auto; margin: .8rem 0; }
    .member-table { width: 100%; min-width: 1000px; border-collapse: collapse; font-size: .8rem; text-align: left; }
    .member-table th, .member-table td { padding: .7rem .6rem; border-bottom: 1px solid var(--line); vertical-align: top; overflow-wrap: anywhere; }
    .member-table tbody :is(th, td) { vertical-align: middle; }
    .member-table thead th { color: var(--muted); font-size: .7rem; font-weight: 400; }
    .member-table th:first-child { width: 25%; }
    .fighter-cell { display: flex; align-items: center; gap: .6rem; }
    .fighter-cell strong { min-width: 0; font-weight: 400; }
    .fighter-name { display: grid; justify-items: start; gap: .35rem; min-width: 0; }
    .fighter-name .chip { font-size: .65rem; font-weight: 400; }
    .fighter-cell input { flex-shrink: 0; }
    .fighter-cell .member-portrait { width: 36px; height: 46px; flex: 0 0 36px; }
    .member-table .campaign-column { border-left: 1px dashed var(--line); color: var(--muted); font-size: .7rem; min-width: 145px; }
    .campaign-column > span { display: block; margin-bottom: .35rem; }
    .injuries { min-width: 130px; white-space: pre-wrap; }
    .triumph-row { display: grid; grid-template-columns: 1fr 1fr auto; align-items: end; gap: .6rem; margin-bottom: .75rem; }
    .member-edit .button, .roster-selection .button { display: inline-flex; gap: .4rem; align-items: center; }
    svg { width: 16px; height: 16px; flex-shrink: 0; }
    .member-select { display: grid; justify-items: center; gap: .5rem; }
    input[type=checkbox] { width: 18px; height: 18px; accent-color: #b7cba8; }
    .roster-selection { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; padding-top: 1rem; font-size: .75rem; }
    .roster-selection label { display: flex; align-items: center; gap: .4rem; }
    .chips { display: flex; flex-wrap: wrap; gap: .4rem; overflow-wrap: anywhere; }
    .record-top { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1rem; align-items: start; }
    .record-top .record-heading { grid-column: 1; grid-row: 1; }
    .record-actions { grid-column: 2; grid-row: 1; display: flex; justify-content: end; align-items: start; gap: .55rem; }
    .record-actions .button { display: inline-flex; align-items: center; justify-content: center; min-height: 36px; }
    .record-actions .button span { display: inline-flex; align-items: center; line-height: 1; }
    .member-edit .danger { color: #efa18e; border-color: #795044; }
    @container (max-width: 700px) { .record-actions .button { width: 36px; height: 36px; padding: 0; } .record-actions .button span { display: none; } }
    @container (max-width: 450px) {
      .record-top { gap: .65rem; }
      .record-actions { flex-direction: column; }
      .record-top .record-heading { grid-template-columns: 54px minmax(0, 1fr); gap: .55rem; }
      .gang-logo { width: 54px; height: 54px; }
    }
    .registry-grid > .empty-state { grid-column: 1 / -1; }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 1rem; background: #080d0bd9; }
    .registry-modal { max-width: 720px; width: min(720px, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); overflow-y: auto; background: #202725; color: #e4e6df; border: 1px solid #59655c; border-radius: 6px; box-shadow: 0 20px 70px #0008; }
    .modal-head { display: flex; justify-content: space-between; align-items: start; gap: 1rem; padding: 1.25rem; border-bottom: 1px solid #414c44; }
    .modal-body { padding: 1.25rem; }
    .modal-actions { display: flex; flex-wrap: wrap; justify-content: end; gap: .75rem; padding: 1rem 1.25rem; border-top: 1px solid #414c44; }
    fieldset { margin: 0; min-width: 0; border: 0; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    .span-2 { grid-column: 1 / -1; min-width: 0; }
    .field { display: grid; align-content: start; gap: .45rem; min-width: 0; }
    .field input, .field textarea { max-width: 100%; min-width: 0; }
    .color-controls { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }
    .color-controls input[type=color] { width: 44px; height: 42px; padding: 3px; flex: 0 0 44px; }
    .color-controls input:not([type=color]) { flex: 1 1 110px; width: 110px; }
    .swatches { display: flex; flex-wrap: wrap; gap: .4rem; }
    .swatch { width: 30px; height: 30px; border: 2px solid #6f7872; border-radius: 3px; cursor: pointer; }
    .swatch[aria-pressed=true] { outline: 2px solid #f1eee0; outline-offset: 2px; }
    .checkbox-label { display: flex; align-items: center; gap: .6rem; min-height: 42px; }
    .checkbox-label input { width: 18px; height: 18px; }
    .field-error, .dialog-error, .retirement-warning { color: #f1ada2; font-size: .82rem; line-height: 1.5; }
    .dialog-error { padding: 0 1.5rem 1rem; overflow-wrap: anywhere; }
    .confirmation-body { line-height: 1.65; overflow-wrap: anywhere; }
    .confirmation-body h3 { margin-top: 0; }
    button:disabled { cursor: not-allowed; opacity: .5; }
    button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid #c5d2bd; outline-offset: 3px; }
    @media (max-width: 560px) { .form-grid { grid-template-columns: minmax(0, 1fr); } .registry-toolbar { gap: .7rem; } .sort-label { flex: 1; } .gang-record { padding: 1rem; } .gang-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; } }
  `
})
export class GangRegistry {
  readonly gangRating = gangRating;
  readonly gangWealth = gangWealth;
  readonly rank = fighterRank;
  readonly fighterValue = fighterValue;
  readonly advancementCount = advancementCount;
  readonly store = inject(CampaignStore);
  readonly media = inject(MediaGistService);
  private readonly saver = inject(PortraitSaveService);
  readonly portraitSaveError = computed(() => this.saver.error());
  private draftId = '';
  readonly saving = signal(false);
  readonly logoDraft = signal<GangLogoConfig>(fallbackLogo('New gang'));
  readonly memberGang = signal<Gang | null>(null);
  readonly selectedMember = signal<GangMember | null>(null);
  readonly selectedFighters = signal(new Set<string>());
  readonly cardGang = signal<Gang | null>(null);
  readonly rosterGangId = signal<string | null>(null);
  readonly rosterGang = computed(() => this.store.gangs().find(gang => gang.id === this.rosterGangId()) ?? null);
  private readonly cardIds = signal<string[]>([]);
  readonly viewedMembers = computed(() => {
    const gang = this.store.gangs().find(item => item.id === this.cardGang()?.id);
    return (gang?.members ?? []).filter(member => this.cardIds().includes(member.id));
  });
  selectFighter(id: string, selected: boolean): void {
    this.selectedFighters.update(current => { const next = new Set(current); if (selected) next.add(id); else next.delete(id); return next; });
  }
  selectedCount(gang: Gang): number { return (gang.members ?? []).filter(member => this.selectedFighters().has(member.id)).length; }
  allSelected(gang: Gang): boolean { return !!gang.members?.length && this.selectedCount(gang) === gang.members.length; }
  selectAll(gang: Gang, selected: boolean): void { for (const member of gang.members ?? []) this.selectFighter(member.id, selected); }
  showCards(gang: Gang, member?: GangMember): void {
    this.cardIds.set(member ? [member.id] : (gang.members ?? []).filter(fighter => this.selectedFighters().has(fighter.id)).map(fighter => fighter.id));
    this.cardGang.set(gang);
  }
  editFromCard(gang: Gang, member: GangMember): void { this.openMember(gang, member); }
  readonly memberReward = (member: GangMember): number => bountyReward({ ...member, gangId: null });
  hasWarrant(gangId: string, memberId: string): boolean {
    return this.store.campaign().wantedBounties.some(bounty => bounty.gangId === gangId && bounty.memberId === memberId);
  }
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private returnFocus: HTMLElement | null = null;
  readonly search = signal('');
  readonly filter = signal<RegistryFilter>('active');
  readonly sort = signal<RegistrySort>('territories');
  readonly descending = signal(true);
  readonly dialog = signal<GangDialog | null>(null);
  readonly selected = signal<Gang | null>(null);
  readonly saveError = signal('');
  readonly removeStep = signal(1);
  readonly removalName = new FormControl('', { nonNullable: true });
  readonly swatches = ['#77918b', '#a7524b', '#b69e58', '#7087a1', '#999280', '#ad7995', '#698556', '#c4c6bd'];
  readonly activeCount = computed(() => this.store.gangs().filter(gang => gang.active).length);
  readonly factions = computed(() => [...new Set(['House Cawdor', 'House Delaque', 'House Escher', 'House Goliath', 'House Orlock', 'House Van Saar', 'Venators', 'Outcasts', 'Enforcers', ...this.store.gangs().map(gang => gang.faction)].filter(Boolean))].sort());
  readonly ownedZones = computed(() => {
    const zones = new Map<string, Territory[]>();
    for (const zone of this.store.territories()) {
      if (zone.ownerGangId !== null) zones.set(zone.ownerGangId, [...(zones.get(zone.ownerGangId) ?? []), zone]);
    }
    return zones;
  });
  readonly territoryCoordinates = computed(() => new Map(sectorLayout(this.store.territories()).nodes.map(node => [node.id, node.coordinate])));
  readonly visibleGangs = computed(() => {
    const query = this.search().trim().toLowerCase();
    const sort = this.sort();
    const direction = this.descending() ? -1 : 1;
    const zones = this.ownedZones();
    return this.store.gangs().filter(gang => (this.filter() === 'all' || gang.active === (this.filter() === 'active')) && (!query || [gang.name, gang.faction, gang.playerName].some(value => value.toLowerCase().includes(query))))
      .sort((first, second) => {
        const comparison = sort === 'name' ? first.name.localeCompare(second.name) : sort === 'territories' ? (zones.get(first.id)?.length ?? 0) - (zones.get(second.id)?.length ?? 0) : sort === 'rating' ? gangRating(first) - gangRating(second) : first[sort] - second[sort];
        return comparison * direction || first.name.localeCompare(second.name) || first.id.localeCompare(second.id);
      });
  });
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [nonblank] }),
    faction: new FormControl('', { nonNullable: true }),
    playerName: new FormControl('', { nonNullable: true }),
    colorHex: new FormControl('#77918b', { nonNullable: true, validators: [Validators.pattern(/^#[\da-f]{6}$/i), Validators.required] }),
    credits: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    reputation: new FormControl(0, { nonNullable: true, validators: [wholeNumber] }),
    stash: new FormControl('', { nonNullable: true }),
    triumphs: new FormArray<FormGroup<{ triumph: FormControl<string>; progress: FormControl<string> }>>([]),
    motto: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true })
  });

  setSort(value: string): void {
    if (value === 'name' || value === 'territories' || value === 'reputation' || value === 'rating') { this.sort.set(value); this.descending.set(value !== 'name'); }
  }

  addTriumph(triumph = '', progress = ''): void {
    this.form.controls.triumphs.push(new FormGroup({ triumph: new FormControl(triumph, { nonNullable: true }), progress: new FormControl(progress, { nonNullable: true }) }));
  }

  resetFilters(): void { this.search.set(''); this.filter.set('all'); }
  validColor(): string { return /^#[\da-f]{6}$/i.test(this.form.controls.colorHex.value) ? this.form.controls.colorHex.value : '#77918b'; }
  setColor(value: string): void { this.form.controls.colorHex.setValue(value); this.form.controls.colorHex.markAsDirty(); }

  openEditor(gang?: Gang): void {
    if (!this.store.unlocked() || (this.store.busy() || this.saving() || this.media.busy())) return;
    this.draftId = gang?.id ?? crypto.randomUUID();
    this.logoDraft.set(structuredClone(this.media.getLogo(this.draftId, gang?.name ?? 'New gang', gang?.colorHex ?? '#77918b')));
    this.selected.set(gang ?? null);
    this.form.controls.triumphs.clear();
    for (const entry of gang?.triumphs ?? []) this.addTriumph(entry.triumph, entry.progress);
    this.form.reset(gang ?? { name: '', faction: '', playerName: '', colorHex: '#77918b', credits: 0, reputation: 0, motto: '', active: true });
    this.openDialog('edit');
  }

  openAction(gang: Gang, action: 'retire' | 'reactivate' | 'remove'): void {
    if (!this.store.unlocked() || (this.store.busy() || this.saving() || this.media.busy())) return;
    this.selected.set(gang); this.removeStep.set(1); this.removalName.reset(); this.openDialog(action);
  }

  openMember(gang: Gang, member?: GangMember): void {
    if (!this.store.unlocked() || this.store.busy() || this.saving() || this.media.busy() || this.dialog()) return;
    this.selectedMember.set(member ?? null);
    this.memberGang.set(gang);
  }

  openFighterRemoval(gang: Gang, member: GangMember): void {
    if (!this.store.unlocked() || this.store.busy() || this.saving() || this.media.busy() || this.dialog()) return;
    this.selected.set(gang);
    this.selectedMember.set(member);
    this.openDialog('remove-fighter');
  }

  closeMember(): void { this.memberGang.set(null); this.selectedMember.set(null); }

  private openDialog(mode: GangDialog): void {
    this.returnFocus = this.document.activeElement as HTMLElement | null;
    this.saveError.set('');
    this.dialog.set(mode);
    afterNextRender(() => this.document.getElementById(mode === 'edit' ? 'gang-name' : 'gang-dialog')?.focus(), { injector: this.injector });
  }

  closeDialog(): void {
    if (!this.dialog() || (this.store.busy() || this.saving() || this.media.busy())) return;
    this.dialog.set(null); this.selected.set(null); this.selectedMember.set(null); this.returnFocus?.focus();
  }

  backdropClose(event: MouseEvent): void { if (event.target === event.currentTarget) this.closeDialog(); }

  trapFocus(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const modal = this.document.getElementById('gang-dialog');
    const elements = modal ? Array.from(modal.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(element => element.getClientRects().length > 0) : [];
    const first = elements[0]; const last = elements[elements.length - 1];
    if (!first) { keyboard.preventDefault(); modal?.focus(); return; }
    if (keyboard.shiftKey && (this.document.activeElement === first || this.document.activeElement === modal)) { keyboard.preventDefault(); last.focus(); }
    else if (!keyboard.shiftKey && (this.document.activeElement === last || this.document.activeElement === modal)) { keyboard.preventDefault(); first.focus(); }
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.dialog() !== 'edit' || this.form.invalid || !this.store.unlocked() || !this.media.unlocked() || !this.media.loaded() || (this.store.busy() || this.saving() || this.media.busy())) return;
    const previous = this.selected();
    const values = this.form.getRawValue();
    const gang: Gang = { ...values, rating: 0, wealth: 0, id: this.draftId, name: values.name.trim(), faction: values.faction.trim(), playerName: values.playerName.trim(), motto: values.motto.trim() };
    this.saveError.set('');
    this.saving.set(true);
    let saved = false;
    try {
      saved = await this.saver.saveLogo(campaign => {
        const index = campaign.gangs.findIndex(item => item.id === gang.id);
        if (previous && index < 0) throw new Error('This gang no longer exists. Reopen the registry.');
        if (index >= 0) {
          if (campaign.gangs[index].active && !gang.active) this.releaseTerritories(campaign, gang, 'retired');
          const stash = previous && values.stash === (previous.stash ?? '') ? campaign.gangs[index].stash : gang.stash;
          campaign.gangs[index] = { ...campaign.gangs[index], ...gang, stash, members: campaign.gangs[index].members ?? [] };
          campaign.gangs[index].rating = gangRating(campaign.gangs[index]);
          campaign.gangs[index].wealth = gangWealth(campaign.gangs[index]);
        } else campaign.gangs.push({ ...gang, members: [] });
      }, gang.id, this.logoDraft());
    } catch (error) { this.saveError.set(error instanceof Error ? error.message : 'The gang record and logo could not be saved.'); }
    finally { this.saving.set(false); }
    if (saved) this.closeDialog();
  }

  async confirmAction(): Promise<void> {
    const gang = this.selected(); const mode = this.dialog();
    if (!gang || !mode || mode === 'edit' || !this.store.unlocked() || (this.store.busy() || this.saving() || this.media.busy())) return;
    if (mode === 'remove' && (this.removeStep() !== 2 || this.removalName.value !== gang.name)) return;
    if (mode === 'remove-fighter') {
      const member = this.selectedMember();
      if (!member) return;
      await this.write(campaign => {
        if (campaign.wantedBounties.some(bounty => bounty.gangId === gang.id && bounty.memberId === member.id)) throw new Error('This fighter has a linked wanted warrant. Remove that warrant before deleting the fighter.');
        const current = campaign.gangs.find(item => item.id === gang.id);
        if (!current) throw new Error('This gang no longer exists.');
        current.members = (current.members ?? []).filter(item => item.id !== member.id);
      });
      if (!this.dialog()) this.selectFighter(member.id, false);
      return;
    }
    await this.write(campaign => {
      const current = campaign.gangs.find(item => item.id === gang.id);
      if (!current) throw new Error('This gang no longer exists. Reopen the registry.');
      if (mode === 'remove') {
        this.releaseTerritories(campaign, current, 'removed');
        campaign.wantedBounties = campaign.wantedBounties.map(bounty => bounty.gangId === gang.id ? { ...resolveBounty(campaign, bounty), gangId: null, memberId: null } : bounty);
        campaign.gangs = campaign.gangs.filter(item => item.id !== gang.id);
        for (const dispatch of campaign.voxDispatches) dispatch.involvedGangIds = dispatch.involvedGangIds.filter(id => id !== gang.id);
      } else {
        current.active = mode === 'reactivate';
        if (mode === 'retire') this.releaseTerritories(campaign, current, 'retired');
      }
    });
  }

  private async write(update: (campaign: Campaign) => void): Promise<void> {
    this.saveError.set('');
    try {
      const saved = await this.store.mutate(campaign => update(campaign));
      if (saved) this.closeDialog();
    } catch (error) { this.saveError.set(error instanceof Error ? error.message : 'The gang record could not be saved.'); }
  }

  private releaseTerritories(campaign: Campaign, gang: Gang, action: string): void {
    const entry = `${new Date().toISOString()} // ${gang.name} ${action}; territory released to UNCLAIMED.`;
    for (const zone of campaign.territories) {
      if (zone.ownerGangId !== gang.id) continue;
      zone.ownerGangId = null; zone.status = 'UNCLAIMED'; zone.historyLog.push(entry);
    }
  }
}