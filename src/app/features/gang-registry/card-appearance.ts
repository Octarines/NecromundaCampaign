import { Component, Injectable, inject, signal } from '@angular/core';
import { readSetting, saveSetting } from '../../services/campaign.store';

export type CardAppearance = 'phosphor' | 'reference';

@Injectable({ providedIn: 'root' })
export class CardAppearanceService {
  readonly appearance = signal<CardAppearance>(readSetting('necro_card_appearance') === 'reference' ? 'reference' : 'phosphor');
  readonly error = signal('');
  set(value: CardAppearance): void {
    this.appearance.set(value);
    this.error.set('');
    try { saveSetting('necro_card_appearance', value); }
    catch { this.error.set('Card appearance changed for this session only. Browser storage is unavailable.'); }
  }
}

@Component({
  selector: 'app-card-appearance',
  standalone: true,
  template: `
    <div role="group" aria-label="Card appearance" class="appearance">
      <button type="button" [attr.aria-pressed]="preference.appearance() === 'phosphor'" (click)="preference.set('phosphor')">Phosphor</button>
      <button type="button" [attr.aria-pressed]="preference.appearance() === 'reference'" (click)="preference.set('reference')">Reference</button>
    </div>
    @if (preference.error()) { <p role="status">{{ preference.error() }}</p> }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .appearance { display: inline-flex; border: 1px solid var(--line); }
    button { font: inherit; font-size: .8rem; background: var(--surface); color: var(--text); border: 0; padding: .6rem .8rem; min-height: 36px; }
    button[aria-pressed=true] { background: var(--amber); color: var(--bg); text-shadow: none; }
    p { font-size: .75rem; color: var(--muted); }
    @media print { :host { display: none; } }
  `
})
export class CardAppearanceComponent {
  readonly preference = inject(CardAppearanceService);
}