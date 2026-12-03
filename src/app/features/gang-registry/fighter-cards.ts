import { DOCUMENT } from '@angular/common';
import { Component, Injector, afterNextRender, inject, input, output } from '@angular/core';
import { LucidePencil, LucidePrinter, LucideX } from '@lucide/angular';
import { Gang, GangMember } from '../../models/campaign.model';
import { CampaignStore } from '../../services/campaign.store';
import { FighterCardComponent } from './fighter-card';
import { CardAppearanceComponent } from './card-appearance';

@Component({
  selector: 'app-fighter-cards',
  standalone: true,
  imports: [FighterCardComponent, CardAppearanceComponent, LucidePencil, LucidePrinter, LucideX],
  host: { '(document:keydown.escape)': 'escape($event)' },
  template: `
    <div class="cards-backdrop" (click)="backdropClose($event)">
      <section class="cards-dialog" role="dialog" aria-modal="true" aria-labelledby="cards-title" tabindex="-1" id="fighter-cards-dialog" (keydown.tab)="trapFocus($event)">
        <header><div><p class="eyebrow">{{ gang().name }}</p><h2 id="cards-title">{{ members().length === 1 ? 'Fighter card' : 'Game roster' }} <span>{{ members().length }} {{ members().length === 1 ? 'fighter' : 'fighters' }}</span></h2></div><div class="actions"><button type="button" class="icon-button" aria-label="Print fighter cards" title="Print fighter cards" (click)="print()"><svg lucidePrinter></svg></button><button type="button" class="icon-button" aria-label="Close fighter cards" title="Close" (click)="close()"><svg lucideX></svg></button></div></header>
        <app-card-appearance class="appearance-control" />
        <div class="cards-grid">@for (member of members(); track member.id) { <section class="card-entry">@if (store.unlocked()) { <div class="edit-action"><button type="button" class="button secondary" [disabled]="store.busy()" (click)="edit.emit(member)"><svg lucidePencil></svg> Edit {{ member.fighterName }}</button></div> }<app-fighter-card [member]="member" /></section> } @empty { <p class="muted">No fighters remain in this selection.</p> }</div>
      </section>
    </div>
  `,
  styles: `
    :host { display: contents; } * { box-sizing: border-box; }
    .cards-backdrop { position: fixed; inset: 0; z-index: 1000; background: #080d0bed; padding: 1rem; }
    .cards-dialog { width: 100%; max-height: calc(100dvh - 2rem); overflow: auto; background: #1c2320; border: 1px solid #667264; border-radius: 4px; }
    header { position: sticky; top: 0; z-index: 1; background: #1c2320; padding: 1rem 1.25rem; display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #667264; }
    header > div { min-width: 0; } h2 { margin: 0; font-size: 1.25rem; overflow-wrap: anywhere; } h2 span { font-size: .8rem; color: #b9c3b9; font-weight: 400; } .eyebrow { overflow-wrap: anywhere; }
    .actions { display: flex; align-items: start; gap: .5rem; } svg { width: 18px; height: 18px; flex-shrink: 0; }
    .cards-grid { padding: 1.25rem; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 650px), 1fr)); align-items: start; gap: 1.5rem; }
    .appearance-control { margin: 1rem 1.25rem 0; }
    .cards-grid:has(.card-entry:only-child) { max-width: 1000px; margin-inline: auto; }
    .card-entry { min-width: 0; } .edit-action { margin-bottom: .5rem; } .edit-action button { display: inline-flex; align-items: center; gap: .5rem; max-width: 100%; overflow-wrap: anywhere; white-space: normal; }
    @media (max-width: 600px) { .cards-backdrop { padding: .35rem; } .cards-dialog { max-height: calc(100dvh - .7rem); } header, .cards-grid { padding: .65rem; } }
    @media print { .cards-backdrop { position: static; padding: 0; background: white; } .cards-dialog { border: 0; max-height: none; overflow: visible; background: transparent; } header, .appearance-control, .edit-action, .cards-grid > p { display: none; } .cards-grid { display: block; padding: 0; max-width: none; margin: 0; } .card-entry { break-inside: avoid; margin-bottom: 1rem; } }
  `
})
export class FighterCardsComponent {
  readonly gang = input.required<Gang>();
  readonly members = input.required<GangMember[]>();
  readonly closed = output<void>();
  readonly edit = output<GangMember>();
  readonly store = inject(CampaignStore);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly returnFocus = this.document.activeElement as HTMLElement | null;
  constructor() { afterNextRender(() => this.document.getElementById('fighter-cards-dialog')?.focus(), { injector: this.injector }); }
  close(): void { this.closed.emit(); this.returnFocus?.focus(); }
  escape(event: Event): void { if (!this.document.getElementById('member-dialog')) { event.stopPropagation(); this.close(); } }
  backdropClose(event: MouseEvent): void { if (event.target === event.currentTarget) this.close(); }
  print(): void { this.document.defaultView?.print(); }
  trapFocus(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const modal = this.document.getElementById('fighter-cards-dialog');
    const elements = modal ? Array.from(modal.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')).filter(element => element.getClientRects().length > 0) : [];
    const first = elements[0]; const last = elements[elements.length - 1];
    if (!first) { keyboard.preventDefault(); modal?.focus(); return; }
    if (keyboard.shiftKey && (this.document.activeElement === first || this.document.activeElement === modal)) { keyboard.preventDefault(); last.focus(); }
    else if (!keyboard.shiftKey && (this.document.activeElement === last || this.document.activeElement === modal)) { keyboard.preventDefault(); first.focus(); }
  }
}