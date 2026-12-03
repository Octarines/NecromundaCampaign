import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsModal } from './settings-modal';
import { CampaignStore } from '../services/campaign.store';
import { MediaGistService } from '../services/media-gist.service';
import { PortraitSaveService } from '../services/portrait-save.service';

describe('Narrative settings', () => {
  const notify = vi.fn();
  beforeEach(() => {
    localStorage.clear(); notify.mockClear();
    TestBed.configureTestingModule({ providers: [
      { provide: CampaignStore, useValue: { gistId: signal('a'.repeat(32)), busy: signal(false), unlocked: signal(false), owner: signal('Owner'), connection: signal('READ ONLY'), error: signal(''), loaded: signal(false), notify, message: (error: Error) => error.message } },
      { provide: MediaGistService, useValue: { gistId: signal('b'.repeat(32)), busy: signal(false), unlocked: signal(false), owner: signal('Owner'), connection: signal('READ ONLY'), error: signal(''), loaded: signal(false) } },
      { provide: PortraitSaveService, useValue: { error: signal('') } }
    ] });
  });
  afterEach(() => { TestBed.resetTestingModule(); localStorage.clear(); });

  it('switches providers through the DOM, saves separately, and reopens the chosen provider', () => {
    localStorage.setItem('necro_ai_key', 'openai-test-key');
    localStorage.setItem('necro_ai_model', 'openai-custom');
    const fixture = TestBed.createComponent(SettingsModal); fixture.detectChanges();
    const settings = fixture.componentInstance;
    const select = fixture.nativeElement.querySelector('select[formcontrolname="aiProvider"]') as HTMLSelectElement;
    select.value = 'gemini'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(settings.form.controls.aiKey.value).toBe('');
    expect(settings.form.controls.aiModel.value).toBe('gemini-2.5-flash');
    expect(settings.form.controls.aiEndpoint.value).toBe('https://generativelanguage.googleapis.com/v1beta');
    expect(fixture.nativeElement.textContent).toContain('Gemini HTTPS API base URL');
    settings.form.controls.aiKey.setValue('gemini-test-key'); settings.saveAi();
    expect(localStorage.getItem('necro_ai_gemini_key')).toBe('gemini-test-key');
    expect(localStorage.getItem('necro_ai_key')).toBe('openai-test-key');
    expect(localStorage.getItem('necro_ai_provider')).toBe('gemini');
    const reopened = TestBed.createComponent(SettingsModal).componentInstance;
    expect(reopened.form.controls.aiProvider.value).toBe('gemini');
    expect(reopened.form.controls.aiKey.value).toBe('gemini-test-key');
    settings.form.controls.aiProvider.setValue('openai'); settings.changeAiProvider();
    expect(settings.form.controls.aiKey.value).toBe('openai-test-key');
    expect(settings.form.controls.aiModel.value).toBe('openai-custom');
    settings.saveAi(); expect(localStorage.getItem('necro_ai_provider')).toBe('openai');
  });

  it('rejects invalid Gemini configuration without changing saved settings', () => {
    const settings = TestBed.createComponent(SettingsModal).componentInstance;
    settings.form.controls.aiProvider.setValue('gemini'); settings.changeAiProvider();
    settings.form.controls.aiModel.setValue('models/gemini-2.5-flash'); settings.saveAi();
    expect(settings.localError()).toContain('model ID'); expect(localStorage.getItem('necro_ai_provider')).toBeNull();
    settings.form.controls.aiModel.setValue('gemini-2.5-flash');
    settings.form.controls.aiEndpoint.setValue('http://example.test'); settings.saveAi();
    expect(settings.localError()).toContain('HTTPS'); expect(notify).not.toHaveBeenCalled();
  });
});