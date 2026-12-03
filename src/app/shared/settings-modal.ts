import { Component, ElementRef, inject, output, signal, viewChild, afterNextRender } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CampaignStore, readSetting, saveSetting } from '../services/campaign.store';
import { validateCampaign } from '../models/campaign.model';
import { MediaGistService } from '../services/media-gist.service';
import { PortraitSaveService } from '../services/portrait-save.service';
import { aiSettingKey, AiProvider, readAiSettings, savedAiProvider } from '../services/lore-engine.service';

@Component({
  selector: 'app-settings-modal',
  imports: [ReactiveFormsModule],
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div class="modal-backdrop" (click)="close()">
      <section class="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" [attr.aria-busy]="connecting()" (click)="$event.stopPropagation()" (keydown.tab)="trap($event)">
        <header class="modal-head"><div><p class="eyebrow">Administratum / security clearance</p><h2 id="settings-title">Cogitator Access</h2></div><button class="icon-button" type="button" title="Close settings" aria-label="Close settings" (click)="close()" [disabled]="store.busy()">&#215;</button></header>
        <form [formGroup]="form" (ngSubmit)="connect()">
          <div class="modal-body">
            <p class="access-badge" [class.verified]="store.unlocked()">{{ store.unlocked() ? 'COGITATOR UNLOCKED // ARBITRATOR ACCESS' : 'OBSERVER CLEARANCE // READ ONLY' }}</p>
            <div class="form-grid">
              <label class="field">Campaign Gist ID<input #initialFocus formControlName="gistId" autocomplete="off" required [readOnly]="connecting() || store.busy() || media.busy()"></label>
              <label class="field">Media Gist ID<input formControlName="mediaGistId" autocomplete="off" required [readOnly]="connecting() || store.busy() || media.busy()"></label>
              <label class="field span-2">GitHub personal access token<input type="password" formControlName="pat" autocomplete="off" placeholder="Optional / owner verification required"></label>
            </div>
            <div class="gist-statuses" aria-live="polite"><p class="security-note"><strong>Campaign / {{ store.owner() }}</strong><br>{{ store.connection() }}</p><p class="security-note"><strong>Media / {{ media.owner() }}</strong><br>{{ media.connection() }}</p></div>
            <p class="security-note">Target owner: <strong>{{ store.owner() }}</strong>. Tokens are checked with GitHub before editing is unlocked. Credentials remain in this browser's local storage; use only a trusted device. GitHub classic PATs require the gist scope. Fine-grained PATs do not currently support Gists.</p>
            @if (store.error()) { <p class="inline-error" role="alert">{{ store.error() }}</p> }
            @if (media.error()) { <p class="inline-error" role="alert">Media: {{ media.error() }}</p> }
            <div class="settings-actions"><button class="button primary" type="submit" [disabled]="form.controls.gistId.invalid || form.controls.mediaGistId.invalid || store.busy() || media.busy() || connecting()">{{ connecting() ? 'Establishing uplinks...' : form.controls.pat.value ? 'Verify owners & connect' : 'Connect read-only' }}</button>@if (store.unlocked() || media.unlocked()) { <button class="button secondary" type="button" (click)="lock()" [disabled]="store.busy() || media.busy() || connecting()">Lock & forget token</button> }</div>
            <hr>
            <h3 class="section-label">Narrative engine / optional BYOK</h3>
            <div class="form-grid">
              <label class="field span-2">AI provider<select formControlName="aiProvider" (change)="changeAiProvider()"><option value="openai">OpenAI / compatible API</option><option value="gemini">Google Gemini</option></select></label>
              <label class="field span-2">AI API key<input type="password" formControlName="aiKey" autocomplete="off"></label>
              <label class="field span-2">{{ form.controls.aiProvider.value === 'gemini' ? 'Gemini HTTPS API base URL' : 'OpenAI-compatible HTTPS endpoint' }}<input type="url" formControlName="aiEndpoint"></label>
              <label class="field span-2">Model<input formControlName="aiModel"></label>
            </div>
            <p class="security-note">Generation sends battle notes and your AI key directly to the configured endpoint. Your key is never included in the campaign Gist.</p>
            <button type="button" class="button secondary" (click)="saveAi()">Save narrative settings</button>
            <hr>
            <h3 class="section-label">Campaign archive</h3>
            <div class="settings-actions"><button class="button secondary" type="button" (click)="preview()" [disabled]="store.busy()">Preview sample / read-only</button></div>
            <div class="settings-actions"><button class="button secondary" type="button" (click)="exportBackup()" [disabled]="!store.loaded()">Export JSON backup</button>@if (store.unlocked()) { <label class="button secondary file-button">Import JSON<input type="file" accept="application/json,.json" (change)="importFile($event)" [disabled]="store.busy()"></label> }</div>
            <div class="settings-actions"><button class="button secondary" type="button" (click)="exportMedia()" [disabled]="!media.loaded()">Export media backup</button></div>
            @if (pendingImport()) { <div class="confirmation"><p>Replace the campaign with the validated imported archive? Export a backup first.</p><button class="button danger" type="button" (click)="confirmImport()" [disabled]="store.busy()">Confirm import & save</button> <button class="button secondary" type="button" (click)="pendingImport.set(null)">Cancel</button></div> }
            @if (store.unlocked() && store.isEmpty()) { <hr><button class="button primary" type="button" (click)="store.seed()" [disabled]="store.busy()">Seed Sample Campaign Data</button> }
            @if (store.unlocked()) {
              <hr><h3 class="section-label danger-text">Purge campaign and media records</h3><p class="security-note">Reset removes gangs, members, sectors, warrants, dispatches, portraits and logos from both Gists. Both owners must be verified.</p>
              @if (!resetArmed()) { <button class="button danger" type="button" (click)="resetArmed.set(true)" [disabled]="store.busy() || media.busy() || !media.unlocked() || connecting()">Reset / Clear Campaign</button> }
              @else { <label class="field">Type CLEAR to confirm<input #confirmation (input)="resetText.set(confirmation.value)" autocomplete="off"></label><div class="settings-actions"><button class="button danger" type="button" [disabled]="resetText() !== 'CLEAR' || store.busy() || media.busy() || !media.unlocked() || connecting()" (click)="reset()">Permanently clear campaign and media</button><button type="button" class="button secondary" (click)="resetArmed.set(false)" [disabled]="store.busy() || media.busy() || connecting()">Cancel</button></div> }
            }
            @if (saver.error()) { <p class="inline-error" role="alert">{{ saver.error() }}</p> }
            @if (localError()) { <p class="inline-error" role="alert">{{ localError() }}</p> }
          </div>
        </form>
      </section>
    </div>
  `
})
export class SettingsModal {
  readonly store = inject(CampaignStore);
  readonly media = inject(MediaGistService);
  readonly saver = inject(PortraitSaveService);
  readonly connecting = signal(false);
  private readonly builder = inject(FormBuilder).nonNullable;
  readonly closed = output<void>();
  readonly initialFocus = viewChild<ElementRef<HTMLInputElement>>('initialFocus');
  readonly localError = signal('');
  readonly resetArmed = signal(false);
  readonly resetText = signal('');
  readonly pendingImport = signal<ReturnType<typeof validateCampaign> | null>(null);
  private readonly aiProvider = savedAiProvider();
  private readonly aiSettings = readAiSettings(this.aiProvider);
  readonly form = this.builder.group({
    gistId: [this.store.gistId(), [Validators.required, Validators.pattern(/^[a-f\d]{20,64}$/i)]],
    mediaGistId: [this.media.gistId(), [Validators.required, Validators.pattern(/^[a-f\d]{20,64}$/i)]],
    pat: readSetting('necro_pat'), aiProvider: this.builder.control<AiProvider>(this.aiProvider), aiKey: this.aiSettings.key,
    aiEndpoint: this.aiSettings.endpoint,
    aiModel: this.aiSettings.model
  });
  constructor() { afterNextRender(() => this.initialFocus()?.nativeElement.focus()); }
  close(): void { if (!this.store.busy() && !this.media.busy() && !this.connecting()) this.closed.emit(); }
  async connect(): Promise<void> {
    if (this.connecting() || this.store.busy() || this.media.busy()) return;
    this.localError.set('');
    const { gistId, mediaGistId, pat } = this.form.getRawValue();
    if (this.form.controls.gistId.invalid || this.form.controls.mediaGistId.invalid) { this.localError.set('Enter valid Campaign and Media Gist IDs.'); return; }
    if (gistId === mediaGistId) { this.localError.set('Campaign and Media Gists must be separate.'); return; }
    this.connecting.set(true);
    try { await Promise.all([this.store.configure(gistId, pat), this.media.configure(mediaGistId, pat)]); }
    finally { this.connecting.set(false); }
  }
  lock(): void { this.store.lockAndForget(); this.media.lock(); this.form.controls.pat.setValue(''); }
  async preview(): Promise<void> { if (this.connecting() || this.media.busy()) return; this.media.lock(); await this.store.viewSample(); if (this.store.demo()) this.closed.emit(); }
  changeAiProvider(): void {
    const settings = readAiSettings(this.form.controls.aiProvider.value);
    this.form.patchValue({ aiKey: settings.key, aiEndpoint: settings.endpoint, aiModel: settings.model });
    this.localError.set('');
  }
  saveAi(): void {
    try {
      const { aiProvider, aiKey, aiEndpoint, aiModel } = this.form.getRawValue();
      const url = new URL(aiEndpoint);
      if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error('Use an HTTPS AI endpoint without embedded credentials or a fragment.');
      if (!aiModel.trim()) throw new Error('An AI model name is required.');
      if (aiProvider === 'gemini' && (url.search || !/^[a-z\d][a-z\d._-]*$/i.test(aiModel.trim()))) throw new Error('Use a Gemini API base URL without a query and a model ID without a models/ prefix.');
      saveSetting(aiSettingKey(aiProvider, 'key'), aiKey.trim()); saveSetting(aiSettingKey(aiProvider, 'endpoint'), url.href); saveSetting(aiSettingKey(aiProvider, 'model'), aiModel.trim());
      saveSetting('necro_ai_provider', aiProvider);
      this.localError.set(''); this.store.notify('Narrative settings saved in this browser.');
    } catch (error) { this.localError.set(this.store.message(error)); }
  }
  exportBackup(): void {
    const blob = new Blob([JSON.stringify(this.store.isEmpty() ? {} : this.store.campaign(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `campaign-backup-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url);
  }
  exportMedia(): void {
    const blob = new Blob([JSON.stringify({ portraits: this.media.portraits(), logos: this.media.logos() }, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `campaign-media-backup-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url);
  }
  async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement; const file = input.files?.[0];
    if (!file || !this.store.unlocked()) return;
    try {
      if (file.size > 5_000_000) throw new Error('Campaign backups must be smaller than 5 MB.');
      this.pendingImport.set(validateCampaign(JSON.parse(await file.text()))); this.localError.set('');
    } catch (error) { this.pendingImport.set(null); this.localError.set(this.store.message(error)); }
    input.value = '';
  }
  async confirmImport(): Promise<void> { const candidate = this.pendingImport(); if (candidate && await this.store.commit(candidate)) this.pendingImport.set(null); }
  async reset(): Promise<void> { if (this.resetText() === 'CLEAR' && await this.saver.reset()) { this.resetArmed.set(false); this.resetText.set(''); } }
  trap(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const dialog = (event.currentTarget as HTMLElement);
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(control => control.offsetParent !== null);
    const first = controls[0]; const last = controls.at(-1);
    if (keyboard.shiftKey && document.activeElement === first) { keyboard.preventDefault(); last?.focus(); }
    else if (!keyboard.shiftKey && document.activeElement === last) { keyboard.preventDefault(); first?.focus(); }
  }
}