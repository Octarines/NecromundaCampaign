import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, viewChild } from '@angular/core';
import { LucidePrinter, LucideX } from '@lucide/angular';
import { Gang, GangMember, Territory, fighterValue, gangRating, gangWealth } from '../../models/campaign.model';
import { CardAppearanceComponent, CardAppearanceService } from './card-appearance';
import { fighterRank } from '../../models/fighter-rank';

@Component({
  selector: 'app-gang-roster',
  standalone: true,
  imports: [CardAppearanceComponent, LucidePrinter, LucideX],
  host: {
    '(document:keydown.escape)': 'escape($event)',
    '(document:focusin)': 'containFocus($event)',
    style: '--roster-surface: url("fighter-card-surface.svg")'
  },
  template: `
    <div class="roster-backdrop" (click)="backdropClose($event)">
      <section #dialog class="roster-dialog" role="dialog" aria-modal="true" aria-labelledby="gang-roster-title" tabindex="-1" (keydown)="trapFocus($event)">
        <header class="roster-toolbar">
          <h2 id="gang-roster-title">{{ gang().name }} <span>Gang roster</span></h2>
          <div class="actions">
            <button type="button" class="icon-button" aria-label="Print gang roster" title="Print gang roster" (click)="print()"><svg lucidePrinter></svg></button>
            <button type="button" class="icon-button" aria-label="Close gang roster" title="Close" (click)="close()"><svg lucideX></svg></button>
          </div>
          <app-card-appearance />
        </header>
        <div class="sheet-scroll" role="region" aria-label="Gang roster sheets" tabindex="0">
          @for (page of pages(); track $index; let pageIndex = $index) {
            <article class="roster-sheet" [class.phosphor]="appearance.appearance() === 'phosphor'" [attr.aria-label]="'Gang roster page ' + (pageIndex + 1) + ' of ' + pages().length">
              <aside class="gang-summary" aria-label="Gang summary">
                <div class="summary-field identity"><h3>Gang name</h3><p>{{ gang().name }}</p></div>
                <div class="summary-field identity"><h3>Gang type</h3><p>{{ gang().faction || 'Unspecified' }}</p></div>
                <dl class="gang-stats">
                  <div><dt>Gang rating</dt><dd>{{ gangRating(gang()) }}</dd></div>
                  <div><dt>Reputation</dt><dd>{{ gang().reputation }}</dd></div>
                  <div><dt>Credits</dt><dd>{{ gang().credits }}</dd></div>
                  <div><dt>Wealth</dt><dd>{{ gangWealth(gang()) }}</dd></div>
                </dl>
                <section class="summary-field territories"><h3>Territories</h3><div class="writing-area">
                  @for (territory of ownedTerritories(); track territory.id) { <p>{{ territory.name }}</p> } @empty { <p>-</p> }
                </div></section>
                <section class="summary-field triumphs"><h3>Triumph tracker</h3>
                  <table aria-label="Triumph tracker"><colgroup><col class="triumph-name"><col></colgroup><thead><tr><th scope="col">Triumph</th><th scope="col">Progress</th></tr></thead>
                    <tbody>@for (entry of gang().triumphs ?? []; track $index) { <tr><td>{{ entry.triumph }}</td><td>{{ entry.progress }}</td></tr> } @empty { <tr><td>-</td><td>-</td></tr> }</tbody>
                  </table>
                </section>
                <section class="summary-field stash"><h3>Stash</h3><div class="writing-area">
                  @if (gang().stash) { <p>{{ gang().stash }}</p> }
                  @for (entry of gang().stashEquipment ?? []; track entry.id) { <p>{{ entry.name }} / {{ entry.cost }} CR</p> }
                  @if (!gang().stash && !gang().stashEquipment?.length) { <p>-</p> }
                </div></section>
              </aside>
              <table class="fighters" [attr.aria-label]="'Fighters and vehicles, page ' + (pageIndex + 1)">
                <colgroup><col class="fighter-name"><col class="fighter-type"><col class="cost"><col span="2" class="xp"><col class="recovery"><col class="injuries"></colgroup>
                <thead><tr><th scope="col" rowspan="2">Fighter/vehicle name</th><th scope="col" rowspan="2">Type</th><th scope="col" rowspan="2">Cost</th><th scope="colgroup" colspan="2">XP</th><th scope="col" rowspan="2"><abbr title="Recovery">REC</abbr></th><th scope="col" rowspan="2">Lasting injuries</th></tr><tr><th scope="col">Current</th><th scope="col">Next</th></tr></thead>
                <tbody>
                  @for (member of page; track $index) {
                    <tr [class.empty-row]="!member" [attr.data-member-id]="member?.id">
                      <td>{{ member?.fighterName }}</td><td>@if (member) { {{ member.title || 'Unspecified' }}<br>{{ rank(member.card?.currentXp ?? 0).title }} }</td><td>{{ member ? fighterValue(member) : '' }}</td>
                      <td>{{ member ? (member.card?.currentXp ?? 0) : '' }}</td><td>{{ member ? (rank(member.card?.currentXp ?? 0).targetXp ?? 'MAX') : '' }}</td>
                      <td><span [attr.aria-label]="member ? (member.recovery ? 'In recovery' : 'Not in recovery') : null">{{ member ? (member.recovery ? 'Yes' : '-') : '' }}</span></td><td>{{ member ? (member.lastingInjuries || '-') : '' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <footer class="page-number">{{ pageIndex + 1 }} / {{ pages().length }}</footer>
            </article>
          }
        </div>
      </section>
    </div>
  `,
  styles: `
    :host { display: contents; } * { box-sizing: border-box; }
    .roster-backdrop { position: fixed; inset: 0; z-index: 1000; padding: 1rem; background: #080d0bed; }
    .roster-dialog { display: flex; flex-direction: column; max-height: calc(100dvh - 2rem); width: 100%; background: var(--surface, #1c2320); color: var(--text, #ffc327); border: 1px solid var(--line, #667264); border-radius: 4px; }
    .roster-toolbar { flex: none; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .75rem; align-items: start; padding: .8rem 1rem; border-bottom: 1px solid var(--line); }
    h2 { margin: 0; font-size: 1.1rem; line-height: 1.35; overflow-wrap: anywhere; min-width: 0; }
    h2 span { display: block; font-size: .8rem; font-weight: 400; color: var(--muted); }
    app-card-appearance { grid-column: 1 / -1; }
    .actions { display: flex; gap: .5rem; } .icon-button { width: 36px; height: 36px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--line); background: transparent; color: inherit; }
    svg { width: 18px; height: 18px; }
    .sheet-scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 1rem; }
    .roster-sheet { --ink: #292d28; --rule: #697064; --paper: #e5e7df; --field: #ffffffa8; position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 3fr); width: 100%; min-width: 1060px; aspect-ratio: 1.47; padding: 10px 10px 22px; border: 12px solid transparent; border-image: var(--roster-surface) 24 fill / 12px stretch; border-radius: 4px; background: var(--paper); color: var(--ink); text-shadow: none; font: 14px/1.3 'Barlow Condensed', 'Arial Narrow', sans-serif; color-scheme: light; }
    .roster-sheet + .roster-sheet { margin-top: 1.25rem; }
    .gang-summary { min-width: 0; padding-right: 12px; border-right: 3px double var(--rule); display: flex; flex-direction: column; gap: 9px; }
    h3, dt { margin: 0; text-align: center; font-size: 14px; font-weight: 700; text-transform: uppercase; }
    h3 { margin-bottom: 4px; } p { margin: 0; }
    .summary-field p, dd, td { white-space: pre-wrap; overflow-wrap: anywhere; }
    .summary-field > p, dd, .writing-area { background: var(--field); padding: 7px; min-width: 0; }
    .identity > p { min-height: 42px; font-size: 17px; font-weight: 700; }
    .gang-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; margin: 0; }
    .gang-stats > div { min-width: 0; } dd { margin: 4px 0 0; min-height: 38px; text-align: center; font-size: 18px; }
    .gang-stats :is(dt, dd) { color: var(--ink); }
    .territories .writing-area { min-height: 78px; } .territories p + p { margin-top: 4px; }
    table { border-collapse: collapse; table-layout: fixed; width: 100%; }
    th { overflow-wrap: anywhere; text-transform: uppercase; font-weight: 700; }
    .triumph-name { width: 36%; } .triumphs th { font-size: 12px; padding: 3px; }
    .triumphs td { border: 1px solid var(--rule); padding: 6px; height: 78px; vertical-align: top; background: var(--field); }
    .triumphs tbody tr + tr td { border-top: 2px solid var(--ink); }
    .stash { flex: 1; display: flex; flex-direction: column; } .stash .writing-area { min-height: 80px; flex: 1; }
    .fighters { align-self: stretch; }
    .fighter-name { width: 30%; } .fighter-type { width: 13%; } .cost { width: 8%; } .xp { width: 7%; } .recovery { width: 6%; } .injuries { width: 29%; }
    .fighters th { font-size: 12px; padding: 4px; border-right: 1px solid var(--rule); }
    .fighters thead { height: 45px; } .fighters th[rowspan] { vertical-align: bottom; padding-bottom: 8px; }
    .fighters td { height: 37px; border-top: 4px solid var(--paper); border-right: 1px solid var(--rule); padding: 6px; background: var(--field); vertical-align: top; }
    .fighters :is(td, th):last-child { border-right: 0; }
    .fighters td:nth-child(n+3):nth-child(-n+6) { text-align: center; }
    abbr { text-decoration: none; }
    .page-number { position: absolute; bottom: 3px; right: 12px; font-size: 10px; }
    @media screen {
      .roster-sheet.phosphor { --ink: var(--text, #ffc327); --rule: var(--line, #63501b); --paper: var(--surface, #090b06); --field: color-mix(in srgb, var(--ink) 5%, var(--paper)); color-scheme: dark; border: 1px solid var(--amber, #ffbf00); border-top-width: 4px; border-image: none; border-radius: 0; padding: 21px 21px 33px; font-family: 'Share Tech Mono', 'Courier New', monospace; background: repeating-linear-gradient(transparent 0 3px, #0000000c 3px 4px), var(--paper); }
    }
    @media (max-width: 600px) { .roster-backdrop { padding: .35rem; } .roster-dialog { max-height: calc(100dvh - .7rem); } .roster-toolbar, .sheet-scroll { padding: .65rem; } }
    @media print {
      :host { display: block; color: #202420; text-shadow: none; }
      .roster-backdrop { position: static; padding: 0; background: white; }
      .roster-dialog { display: block; max-height: none; border: 0; overflow: visible; background: white; }
      .roster-toolbar { display: none; } .sheet-scroll { overflow: visible; padding: 0; }
      .roster-sheet { --ink: #202420; --rule: #6a6e66; --paper: #edf0e9; --field: #fff; min-width: 0; width: 100%; min-height: 190mm; aspect-ratio: auto; border: 2mm double #51594d; border-image: none; padding: 3mm 3mm 5mm; border-radius: 0; font-size: 9pt; break-inside: auto; page: gang-roster; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .roster-sheet + .roster-sheet { margin-top: 0; break-before: page; }
      .gang-summary { padding-right: 3mm; gap: 2mm; } h3, dt { font-size: 9pt; }
      .identity > p { min-height: 11mm; font-size: 11pt; } dd { min-height: 9mm; font-size: 11pt; }
      .territories .writing-area, .triumphs td, .stash .writing-area { min-height: 20mm; }
      .triumphs td { height: 20mm; } .triumphs th, .fighters th { font-size: 8pt; }
      .fighters thead { display: table-header-group; height: 12mm; } .fighters td { height: 9.5mm; padding: 1.5mm; border-top-width: 1mm; }
      .fighters tr, .triumphs tr { break-inside: avoid; } .page-number { bottom: 1mm; }
    }
  `
})
export class GangRosterComponent {
  readonly gangRating = gangRating;
  readonly gangWealth = gangWealth;
  readonly rank = fighterRank;
  readonly fighterValue = fighterValue;
  readonly gang = input.required<Gang>();
  readonly territories = input<Territory[]>([]);
  readonly closed = output<void>();
  readonly appearance = inject(CardAppearanceService);
  readonly ownedTerritories = computed(() => this.territories().filter(territory => territory.ownerGangId === this.gang().id));
  readonly pages = computed(() => {
    const members = this.gang().members ?? [];
    return Array.from({ length: Math.max(1, Math.ceil(members.length / 16)) }, (_, index) => {
      const rows: (GangMember | null)[] = members.slice(index * 16, (index + 1) * 16);
      return [...rows, ...Array<null>(16 - rows.length).fill(null)];
    });
  });
  private readonly document = inject(DOCUMENT);
  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');
  private readonly returnFocus = this.document.activeElement as HTMLElement | null;
  private dismissed = false;

  constructor() {
    const printStyle = this.document.createElement('style');
    printStyle.setAttribute('data-gang-roster-print', '');
    printStyle.textContent = `
      @page gang-roster { size: A4 landscape; margin: 8mm; }
      @media screen { body:has(app-gang-roster) { overflow: hidden; } }
      @media print {
        html:has(app-gang-roster), body:has(app-gang-roster) { background: white !important; color-scheme: light; margin: 0; min-width: 0; page: gang-roster; }
        body:has(app-gang-roster) > :not(:has(app-gang-roster)):not(app-gang-roster),
        body :has(app-gang-roster) > :not(:has(app-gang-roster)):not(app-gang-roster) { display: none !important; }
        body :has(app-gang-roster) { display: block !important; position: static !important; padding: 0 !important; margin: 0 !important; border: 0 !important; width: auto !important; max-width: none !important; height: auto !important; max-height: none !important; overflow: visible !important; transform: none !important; animation: none !important; background: white !important; box-shadow: none !important; text-shadow: none !important; }
        body:has(app-gang-roster)::after, body :has(app-gang-roster)::after, body :has(app-gang-roster)::before { display: none !important; }
      }
    `;
    this.document.head.appendChild(printStyle);
    inject(DestroyRef).onDestroy(() => {
      this.dismissed = true;
      printStyle.remove();
      this.returnFocus?.focus();
    });
    afterNextRender(() => { if (!this.dismissed) this.dialog()?.nativeElement.focus(); });
  }

  close(): void {
    if (this.dismissed) return;
    this.dismissed = true;
    this.closed.emit();
    this.returnFocus?.focus();
  }

  escape(event: Event): void { event.stopPropagation(); this.close(); }
  backdropClose(event: MouseEvent): void { if (event.target === event.currentTarget) this.close(); }
  print(): void { this.document.defaultView?.print(); }

  containFocus(event: Event): void {
    const dialog = this.dialog()?.nativeElement;
    if (!this.dismissed && dialog && !dialog.contains(event.target as Node)) dialog.focus();
  }

  trapFocus(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (keyboard.key !== 'Tab') return;
    const dialog = this.dialog()?.nativeElement;
    const elements = dialog ? Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')) : [];
    const first = elements[0];
    const last = elements[elements.length - 1];
    if (!first || !last) { keyboard.preventDefault(); dialog?.focus(); return; }
    if (keyboard.shiftKey && (this.document.activeElement === first || this.document.activeElement === dialog)) {
      keyboard.preventDefault(); last.focus();
    } else if (!keyboard.shiftKey && (this.document.activeElement === last || this.document.activeElement === dialog)) {
      keyboard.preventDefault(); first.focus();
    }
  }
}