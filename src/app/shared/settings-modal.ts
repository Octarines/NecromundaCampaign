import { Component, ElementRef, inject, output, signal, viewChild, afterNextRender } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CampaignStore, readSetting, saveSetting } from '../services/campaign.store';
import { validateCampaign } from '../models/campaign.model';

@Component({
  selector: 'app-settings-modal',
  imports: [ReactiveFormsModule],
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div class="modal-backdrop" (click)="close()">
      <section class="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" (click)="$event.stopPropagation()" (keydown.tab)="trap($event)">
        <header class="modal-head"><div><p class="eyebrow">Administratum / security clearance</p><h2 id="settings-title">Cogitator Access</h2></div><button class="icon-button" type="button" title="Close settings" aria-label="Close settings" (click)="close()" [disabled]="store.busy()">&#215;</button></header>
        <form [formGroup]="form" (ngSubmit)="connect()">
          <div class="modal-body">
            <p class="access-badge" [class.verified]="store.unlocked()">{{ store.unlocked() ? 'COGITATOR UNLOCKED // ARBITRATOR ACCESS' : 'OBSERVER CLEARANCE // READ ONLY' }}</p>
            <div class="form-grid">
              <label class="field span-2">Gist ID<input #initialFocus formControlName="gistId" autocomplete="off" required></label>
              <label class="field span-2">GitHub personal access token<input type="password" formControlName="pat" autocomplete="off" placeholder="Optional / owner verification required"></label>
            </div>
            <p class="security-note">Target owner: <strong>{{ store.owner() }}</strong>. Tokens are checked with GitHub before editing is unlocked. Credentials remain in this browser's local storage; use only a trusted device. GitHub classic PATs require the gist scope. Fine-grained PATs do not currently support Gists.</p>
            @if (store.error()) { <p class="inline-error" role="alert">{{ store.error() }}</p> }
            <div class="settings-actions"><button class="button primary" type="submit" [disabled]="form.controls.gistId.invalid || store.busy()">{{ store.busy() ? 'Establishing uplink...' : form.controls.pat.value ? 'Verify owner & connect' : 'Connect read-only' }}</button>@if (store.unlocked()) { <button class="button secondary" type="button" (click)="lock()" [disabled]="store.busy()">Lock & forget token</button> }</div>
            <hr>
            <h3 class="section-label">Narrative engine / optional BYOK</h3>
            <div class="form-grid">
              <label class="field span-2">AI API key<input type="password" formControlName="aiKey" autocomplete="off"></label>
              <label class="field span-2">OpenAI-compatible HTTPS endpoint<input type="url" formControlName="aiEndpoint"></label>
              <label class="field span-2">Model<input formControlName="aiModel"></label>
            </div>
            <p class="security-note">Generation sends battle notes and your AI key directly to the configured endpoint. Your key is never included in the campaign Gist.</p>
            <button type="button" class="button secondary" (click)="saveAi()">Save narrative settings</button>
            <hr>
            <h3 class="section-label">Campaign archive</h3>
            <div class="settings-actions"><button class="button secondary" type="button" (click)="preview()" [disabled]="store.busy()">Preview sample / read-only</button></div>
            <div class="settings-actions"><button class="button secondary" type="button" (click)="exportBackup()" [disabled]="!store.loaded()">Export JSON backup</button>@if (store.unlocked()) { <label class="button secondary file-button">Import JSON<input type="file" accept="application/json,.json" (change)="importFile($event)" [disabled]="store.busy()"></label> }</div>
            @if (pendingImport()) { <div class="confirmation"><p>Replace the campaign with the validated imported archive? Export a backup first.</p><button class="button danger" type="button" (click)="confirmImport()" [disabled]="store.busy()">Confirm import & save</button> <button class="button secondary" type="button" (click)="pendingImport.set(null)">Cancel</button></div> }
            @if (store.unlocked() && store.isEmpty()) { <hr><button class="button primary" type="button" (click)="store.seed()" [disabled]="store.busy()">Seed Sample Campaign Data</button> }
            @if (store.unlocked() && !store.isEmpty()) {
              <hr><h3 class="section-label danger-text">Purge campaign records</h3><p class="security-note">Reset removes all gangs, sectors, warrants and dispatches from the Gist.</p>
              @if (!resetArmed()) { <button class="button danger" type="button" (click)="resetArmed.set(true)" [disabled]="store.busy()">Reset / Clear Campaign</button> }
              @else { <label class="field">Type CLEAR to confirm<input #confirmation (input)="resetText.set(confirmation.value)" autocomplete="off"></label><div class="settings-actions"><button class="button danger" type="button" [disabled]="resetText() !== 'CLEAR' || store.busy()" (click)="reset()">Permanently clear campaign</button><button type="button" class="button secondary" (click)="resetArmed.set(false)">Cancel</button></div> }
            }
            @if (localError()) { <p class="inline-error" role="alert">{{ localError() }}</p> }
          </div>
        </form>
      </section>
    </div>
  `
})
export class SettingsModal {
  readonly store = inject(CampaignStore);
  private readonly builder = inject(FormBuilder).nonNullable;
  readonly closed = output<void>();
  readonly initialFocus = viewChild<ElementRef<HTMLInputElement>>('initialFocus');
  readonly localError = signal('');
  readonly resetArmed = signal(false);
  readonly resetText = signal('');
  readonly pendingImport = signal<ReturnType<typeof validateCampaign> | null>(null);
  readonly form = this.builder.group({
    gistId: [this.store.gistId(), [Validators.required, Validators.pattern(/^[a-f\d]{20,64}$/i)]],
    pat: readSetting('necro_pat'), aiKey: readSetting('necro_ai_key'),
    aiEndpoint: readSetting('necro_ai_endpoint') || 'https://api.openai.com/v1/chat/completions',
    aiModel: readSetting('necro_ai_model') || 'gpt-4o-mini'
  });
  constructor() { afterNextRender(() => this.initialFocus()?.nativeElement.focus()); }
  close(): void { if (!this.store.busy()) this.closed.emit(); }
  async connect(): Promise<void> { this.localError.set(''); await this.store.configure(this.form.controls.gistId.value, this.form.controls.pat.value); }
  lock(): void { this.store.lockAndForget(); this.form.controls.pat.setValue(''); }
  async preview(): Promise<void> { await this.store.viewSample(); if (this.store.demo()) this.closed.emit(); }
  saveAi(): void {
    try {
      const { aiKey, aiEndpoint, aiModel } = this.form.getRawValue();
      const url = new URL(aiEndpoint);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use an HTTPS AI endpoint without embedded credentials.');
      if (!aiModel.trim()) throw new Error('An AI model name is required.');
      saveSetting('necro_ai_key', aiKey.trim()); saveSetting('necro_ai_endpoint', url.href); saveSetting('necro_ai_model', aiModel.trim());
      this.localError.set(''); this.store.notify('Narrative settings saved in this browser.');
    } catch (error) { this.localError.set(this.store.message(error)); }
  }
  exportBackup(): void {
    const blob = new Blob([JSON.stringify(this.store.isEmpty() ? {} : this.store.campaign(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `campaign-backup-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url);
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
  async reset(): Promise<void> { if (this.resetText() === 'CLEAR' && await this.store.reset()) { this.resetArmed.set(false); this.resetText.set(''); } }
  trap(event: Event): void {
    const keyboard = event as KeyboardEvent;
    const dialog = (event.currentTarget as HTMLElement);
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(control => control.offsetParent !== null);
    const first = controls[0]; const last = controls.at(-1);
    if (keyboard.shiftKey && document.activeElement === first) { keyboard.preventDefault(); last?.focus(); }
    else if (!keyboard.shiftKey && document.activeElement === last) { keyboard.preventDefault(); first?.focus(); }
  }
}