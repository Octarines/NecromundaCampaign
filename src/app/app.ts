import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CampaignStore, readSetting, saveSetting } from './services/campaign.store';
import { SettingsModal } from './shared/settings-modal';
import { LucideCog, LucideMonitor, LucideSettings, LucideShare2 } from '@lucide/angular';
import { MediaGistService } from './services/media-gist.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, SettingsModal, DatePipe, DecimalPipe, ReactiveFormsModule, LucideCog, LucideMonitor, LucideSettings, LucideShare2],
  template: `
    <div class="app-shell" [class.crt-active]="store.scanlines()" [class.phosphor-green]="phosphor() === 'green'" [class.phosphor-red]="phosphor() === 'red'">
      <header class="command-bar">
        <a class="brand" routerLink="/vox" aria-label="COG-SLATE home"><span class="brand-mark" aria-hidden="true"><svg lucideCog [size]="35"></svg></span><span class="brand-copy"><small>// ADEPTUS ADMINISTRATUM / CAMPAIGN ARCHIVE <b>CLEARANCE: {{ store.unlocked() ? 'ARBITRATOR' : 'OBSERVER' }}</b></small><strong>INQUISITORIAL / ENFORCER COGITATOR</strong><small>COG-SLATE // HIVE-NET / NECROMUNDA DOMINION</small></span></a>
        <div class="command-tools"><span class="connection-light" [class.online]="store.loaded()" [class.writable]="store.unlocked()"><i></i>{{ store.busy() ? 'UPLINK ACTIVE' : store.connection() }}</span><button class="settings-button phosphor-toggle" type="button" (click)="togglePhosphor()" title="Cycle amber / green / red phosphor" aria-label="Switch phosphor color"><svg lucideMonitor [size]="13"></svg><span>PHOSPHOR: {{ phosphor() }}</span></button><button class="icon-button" type="button" (click)="store.toggleScanlines()" [attr.aria-pressed]="store.scanlines()" title="Toggle CRT scanlines" aria-label="Toggle CRT scanlines"><svg lucideMonitor [size]="16"></svg></button><button class="icon-button" type="button" title="Share campaign link" aria-label="Share campaign link" (click)="share()"><svg lucideShare2 [size]="16"></svg></button><button #settingsButton class="settings-button" type="button" (click)="settingsOpen.set(true)" aria-label="Settings / Cogitator Access"><svg lucideSettings [size]="16"></svg> <span>Cogitator access</span></button></div>
      </header>
      <div class="campaign-banner">
        <div class="banner-grid" aria-hidden="true"></div><div class="banner-content"><p class="eyebrow">Necromunda / Dominion campaign archive</p><h1>{{ store.campaign().meta.campaignTitle }}</h1><div class="banner-bottom"><span><i class="pulse-dot"></i>{{ store.campaign().meta.cyclePhase }}</span><span class="sector-coordinate">SECTOR 04.44 / LOWER HIVE</span>@if (store.unlocked()) { <button type="button" class="text-button" (click)="openMeta()" [disabled]="store.busy()">Edit campaign</button> }</div></div><div class="banner-seal" aria-hidden="true">N<br><small>IMPERIAL<br>ARCHIVE</small></div>
      </div>
      <nav class="main-nav" aria-label="Campaign views">
        @for (link of links; track link.path) { <a [routerLink]="link.path" routerLinkActive="active" #active="routerLinkActive" [attr.aria-current]="active.isActive ? 'page' : null"><span class="nav-index">{{ link.index }}</span>{{ link.label }}<span class="nav-count">{{ count(link.path) }}</span></a> }
      </nav>
      <div class="workspace">
        <main class="primary-workspace" id="main-content">
          @if (store.error()) { <div class="uplink-alert" role="alert"><div><strong>UPLINK EXCEPTION</strong><p>{{ store.error() }}</p></div><div class="alert-actions"><button class="button secondary" type="button" (click)="store.load()" [disabled]="store.busy()">Retry uplink</button><button class="button secondary" type="button" (click)="store.viewSample()" [disabled]="store.busy()">Preview sample</button></div></div> }
          @if (store.demo()) { <div class="demo-strip">SAMPLE ARCHIVE // READ-ONLY PREVIEW <button class="text-button" (click)="store.load()" [disabled]="store.busy()">Return to live Gist</button></div> }
          @if (store.loaded() && store.isEmpty()) { <section class="initialization"><p class="eyebrow">Archive initialized / awaiting records</p><h2>A new reckoning begins.</h2><p>No campaign records have been filed.</p>@if (store.unlocked()) { <button class="button primary" (click)="store.seed()" [disabled]="store.busy()">Seed Sample Campaign Data</button> } @else { <button class="button secondary" (click)="settingsOpen.set(true)">Open Cogitator Access</button> }</section> }
          <router-outlet />
        </main>
        <aside class="intelligence-rail">
          <section class="rail-section"><p class="eyebrow">Campaign overview</p><h2>The state of the hive</h2><div class="overview-stat"><span>Active gangs</span><strong>{{ store.activeGangs().length | number }}</strong></div><div class="overview-stat"><span>Mapped sectors</span><strong>{{ store.territories().length | number }}</strong></div><div class="overview-stat"><span>Open warrants</span><strong>{{ openWarrants() | number }}</strong></div><div class="overview-stat"><span>Vox dispatches</span><strong>{{ store.dispatches().length | number }}</strong></div></section>
          <section class="rail-section standings-panel"><div class="rail-section-head"><h2>Dominion standings</h2><a routerLink="/gangs" title="View gang registry" aria-label="View gang registry">↗</a></div>@for (gang of standings(); track gang.id; let rank = $index) { <div class="rail-gang" [style.--gang-color]="gang.colorHex"><div><strong [style.color]="gang.colorHex">#{{ rank + 1 }} {{ gang.name }}</strong><span>{{ store.territoryCount(gang.id) }} TURF / {{ gang.reputation }} REP</span><meter min="0" [max]="standingMaximum()" [value]="store.territoryCount(gang.id)" [attr.aria-label]="gang.name + ' territories held'"></meter></div></div> } @empty { <p class="muted">No banners registered.</p> }</section>
          <section class="rail-section intercept-panel"><div class="rail-section-head"><h2>Live vox-intercepts</h2><a routerLink="/vox" title="View dispatch archive" aria-label="View dispatch archive">↗</a></div><div class="intercept-list">@for (dispatch of store.dispatches().slice(0, 4); track dispatch.id) { <a routerLink="/vox" class="intercept"><time>{{ timestamp(dispatch.date) | date:'dd MMM yyyy':'UTC' }} // {{ dispatch.cycleLabel }}</time><strong>{{ dispatch.headline }}</strong><p>{{ dispatch.subhead }}</p></a> } @empty { <p class="muted">NO TRANSMISSIONS ON FILE...</p> }</div></section>
          <section class="rail-section arbitrator-note"><p class="eyebrow">Arbitrator's directive</p><div class="quote-mark" aria-hidden="true">“</div><p>{{ store.campaign().meta.arbitratorNotes || 'No standing directives.' }}</p><span class="classified">FOR CAMPAIGN EYES ONLY</span></section>
          <section class="rail-section signal-status"><span class="signal-bars" aria-hidden="true">▂▄▆█</span><p>THE EMPEROR PROTECTS.<br>BACK UP YOUR RECORDS.</p><small>{{ store.campaign().meta.lastUpdated ? 'LAST COMMIT / ' + (store.campaign().meta.lastUpdated | date:'dd MMM yyyy, HH:mm') : 'NO COMMIT ON RECORD' }}</small></section>
        </aside>
      </div>
      <footer class="site-footer"><span>COG-SLATE // IMPERIAL RECORDS TERMINAL</span><span>FAN-MADE CAMPAIGN TOOL / NO AFFILIATION</span><span>CONNECTION: {{ store.demo() ? 'SIMULATED' : store.loaded() ? 'ESTABLISHED' : 'PENDING' }}</span></footer>
    </div>
    @if (settingsOpen()) { <app-settings-modal (closed)="settingsOpen.set(false); settingsButton.focus()" /> }
    @if (metaOpen() && store.unlocked()) { <div class="modal-backdrop" (click)="metaOpen.set(false)"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="meta-title" (click)="$event.stopPropagation()" (keydown.escape)="metaOpen.set(false)"><header class="modal-head"><h2 id="meta-title">Campaign directives</h2><button class="icon-button" aria-label="Close campaign editor" (click)="metaOpen.set(false)">&#215;</button></header><form [formGroup]="metaForm" (ngSubmit)="saveMeta()"><div class="modal-body form-grid"><label class="field span-2">Campaign title<input formControlName="campaignTitle" autofocus></label><label class="field span-2">Cycle / phase<input formControlName="cyclePhase"></label><label class="field span-2">Arbitrator notes<textarea formControlName="arbitratorNotes" rows="5"></textarea></label></div><div class="modal-actions"><button class="button primary" type="submit" [disabled]="metaForm.invalid || store.busy()">Save directives</button></div></form></section></div> }
    @if (store.notice()) { <div class="toast" role="status">{{ store.notice() }}</div> }
  `
})
export class App {
  readonly store = inject(CampaignStore);
  readonly media = inject(MediaGistService);
  private readonly phosphorModes = ['amber', 'green', 'red'] as const;
  private readonly savedPhosphor = readSetting('necro_phosphor');
  readonly phosphor = signal<(typeof this.phosphorModes)[number]>(this.phosphorModes.find(mode => mode === this.savedPhosphor) ?? 'amber');
  readonly standings = computed(() => [...this.store.activeGangs()].sort((first, second) => this.store.territoryCount(second.id) - this.store.territoryCount(first.id) || second.reputation - first.reputation || first.name.localeCompare(second.name)));
  readonly standingMaximum = computed(() => Math.max(1, ...this.standings().map(gang => this.store.territoryCount(gang.id))));
  readonly settingsOpen = signal(false);
  readonly metaOpen = signal(false);
  readonly links = [
    { path: '/vox', label: 'Vox-Cast', index: '01' }, { path: '/map', label: 'Sector Map', index: '02' },
    { path: '/wanted', label: 'Wanted', index: '03' }, { path: '/gangs', label: 'Gang Registry', index: '04' }
  ];
  readonly metaForm = inject(FormBuilder).nonNullable.group({ campaignTitle: ['', Validators.required], cyclePhase: ['', Validators.required], arbitratorNotes: '' });
  constructor() { void this.store.restore(); void this.media.restore(); }
  timestamp(value: string): number { return Date.parse(value); }
  togglePhosphor(): void {
    this.phosphor.update(value => this.phosphorModes[(this.phosphorModes.indexOf(value) + 1) % this.phosphorModes.length]);
    try { saveSetting('necro_phosphor', this.phosphor()); } catch (error) { this.store.notify(this.store.message(error)); }
  }
  count(path: string): number { return path === '/vox' ? this.store.dispatches().length : path === '/map' ? this.store.territories().length : path === '/wanted' ? this.store.bounties().length : this.store.gangs().length; }
  openWarrants(): number { return this.store.bounties().filter(bounty => bounty.status === 'AT LARGE').length; }
  share(): void { const url = new URL(location.href); url.search = ''; url.searchParams.set('gist', this.store.gistId()); url.searchParams.set('mediaGist', this.media.gistId()); void this.store.copy(url.href); }
  openMeta(): void { this.metaForm.reset(this.store.campaign().meta); this.metaOpen.set(true); }
  async saveMeta(): Promise<void> { if (this.metaForm.valid && await this.store.mutate(campaign => Object.assign(campaign.meta, this.metaForm.getRawValue()))) this.metaOpen.set(false); }
}