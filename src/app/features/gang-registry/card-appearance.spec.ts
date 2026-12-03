import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardAppearanceComponent, CardAppearanceService } from './card-appearance';

describe('Card appearance preference', () => {
  beforeEach(() => { localStorage.clear(); });
  afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); TestBed.resetTestingModule(); });
  it('defaults to phosphor and remembers the reference option', async () => {
    const fixture = TestBed.createComponent(CardAppearanceComponent);
    await fixture.whenStable();
    const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    buttons[1].click();
    await fixture.whenStable();
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('necro_card_appearance')).toBe('reference');
    expect(new CardAppearanceService().appearance()).toBe('reference');
    buttons[0].click();
    expect(new CardAppearanceService().appearance()).toBe('phosphor');
  });
  it('uses phosphor for unknown preferences and keeps switching when storage is blocked', () => {
    localStorage.setItem('necro_card_appearance', 'unknown');
    const preference = new CardAppearanceService();
    expect(preference.appearance()).toBe('phosphor');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Blocked'); });
    preference.set('reference');
    expect(preference.appearance()).toBe('reference');
    expect(preference.error()).toContain('session only');
  });
});