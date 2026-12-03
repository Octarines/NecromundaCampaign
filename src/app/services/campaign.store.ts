import { computed, inject, Injectable, signal } from '@angular/core';
import { Campaign, emptyCampaign, Gang, resolveBounty, validateCampaign } from '../models/campaign.model';
import { CAMPAIGN_FILE, DEFAULT_GIST, GistSyncService } from './gist-sync.service';

export function readSetting(key: string): string {
  try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
}

export function saveSetting(key: string, value: string): void {
  try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); }
  catch { throw new Error('Browser storage is unavailable. Allow local storage before saving settings.'); }
}

@Injectable({ providedIn: 'root' })
export class CampaignStore {
  private readonly sync = inject(GistSyncService);
  private readonly state = signal<Campaign>(emptyCampaign());
  readonly campaign = this.state.asReadonly();
  readonly gangs = computed(() => this.campaign().gangs);
  readonly activeGangs = computed(() => this.gangs().filter(gang => gang.active));
  readonly territories = computed(() => this.campaign().territories);
  readonly bounties = computed(() => this.campaign().wantedBounties.map(bounty => resolveBounty(this.campaign(), bounty)));
  readonly dispatches = computed(() => [...this.campaign().voxDispatches].sort((first, second) => Date.parse(second.date) - Date.parse(first.date)));
  readonly zoneTypes = computed(() => [...new Set(this.territories().map(zone => zone.zoneType))].sort());
  readonly gistId = signal(new URLSearchParams(location.search).get('gist') || readSetting('necro_gist_id') || DEFAULT_GIST);
  readonly owner = signal('Octarines');
  readonly unlocked = signal(false);
  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly isEmpty = signal(false);
  readonly demo = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly connection = signal('UPLINK PENDING');
  readonly scanlines = signal(readSetting('necro_scanlines') !== 'off');
  private token = '';
  private revision = '';
  private noticeTimer?: ReturnType<typeof setTimeout>;

  async restore(): Promise<void> {
    const token = readSetting('necro_pat').trim();
    if (token) await this.configure(this.gistId(), token);
    else await this.load();
  }

  gang(id: string | null): Gang | undefined { return this.gangs().find(gang => gang.id === id); }
  gangName(id: string | null): string { return this.gang(id)?.name ?? 'Unclaimed'; }
  gangColor(id: string | null): string { return this.gang(id)?.colorHex ?? '#75827a'; }
  territoryCount(id: string): number { return this.territories().filter(zone => zone.ownerGangId === id).length; }

  notify(message: string): void {
    this.notice.set(message);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.notice.set(''), 6500);
  }

  async load(gistId = this.gistId()): Promise<void> {
    if (this.busy()) return;
    this.lock();
    this.busy.set(true); this.error.set(''); this.loaded.set(false); this.demo.set(false); this.isEmpty.set(false);
    this.state.set(emptyCampaign()); this.gistId.set(gistId.trim()); this.connection.set('CONNECTING');
    try {
      const { document, value } = await this.sync.read(this.gistId());
      const empty = typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 0;
      this.state.set(empty ? emptyCampaign() : validateCampaign(value));
      this.isEmpty.set(empty); this.owner.set(document.owner.login); this.revision = document.updated_at;
      this.loaded.set(true); this.connection.set('READ-ONLY // GIST LINKED');
    } catch (error) { this.error.set(this.message(error)); this.connection.set('UPLINK FAILED'); }
    finally { this.busy.set(false); }
  }

  async configure(gistId: string, token: string): Promise<boolean> {
    if (this.busy()) return false;
    await this.load(gistId);
    if (!this.loaded()) return false;
    try {
      saveSetting('necro_gist_id', this.gistId());
      if (!token.trim()) { saveSetting('necro_pat', ''); this.notify('Read-only Gist connection saved.'); return true; }
      this.busy.set(true);
      this.owner.set(await this.sync.verify(this.gistId(), token.trim()));
      saveSetting('necro_pat', token.trim());
      this.token = token.trim(); this.unlocked.set(true); this.connection.set('ARBITRATOR // WRITE ACCESS');
      this.notify('COGITATOR UNLOCKED // ARBITRATOR ACCESS'); return true;
    } catch (error) { this.lock(); this.error.set(this.message(error)); return false; }
    finally { this.busy.set(false); }
  }

  lock(): void {
    this.token = ''; this.sync.lock(); this.unlocked.set(false);
    if (this.loaded() && !this.demo()) this.connection.set('READ-ONLY // GIST LINKED');
  }

  lockAndForget(): void { this.lock(); try { saveSetting('necro_pat', ''); } catch (error) { this.error.set(this.message(error)); } }

  async viewSample(): Promise<void> {
    if (this.busy()) return;
    this.lock(); this.busy.set(true); this.error.set('');
    try { this.state.set(await this.fetchSample()); this.demo.set(true); this.isEmpty.set(false); this.loaded.set(true); this.connection.set('DEMO // READ ONLY'); }
    catch (error) { this.error.set(this.message(error)); }
    finally { this.busy.set(false); }
  }

  async fetchSample(): Promise<Campaign> {
    const response = await fetch('sample-campaign.json');
    if (!response.ok) throw new Error('Sample campaign could not be loaded.');
    return validateCampaign(await response.json());
  }

  async seed(): Promise<boolean> {
    if (!this.isEmpty() || !this.unlocked() || this.busy()) return false;
    try { return await this.commit(await this.fetchSample()); }
    catch (error) { this.error.set(this.message(error)); return false; }
  }

  async commit(next: Campaign): Promise<boolean> {
    if (!this.unlocked() || this.demo() || this.busy()) { this.notify('Write controls are locked or a sync is already running.'); return false; }
    this.busy.set(true); this.error.set(''); this.connection.set('SYNCING TO COGITATOR');
    try {
      let candidate = validateCampaign(structuredClone(next));
      candidate.meta.lastUpdated = new Date().toISOString();
      this.revision = await this.sync.write(this.gistId(), this.token, candidate, this.revision, CAMPAIGN_FILE, {
        base: structuredClone(this.campaign()),
        normalize: value => {
          const empty = typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 0;
          if (empty && !this.isEmpty()) throw new Error('Save conflict: the campaign was cleared in another session. Your draft has not been saved.');
          return empty ? emptyCampaign() : validateCampaign(value);
        },
        committed: value => { candidate = validateCampaign(value); }
      });
      this.state.set(candidate); this.isEmpty.set(false); this.notify('DATA COMMITTED'); return true;
    } catch (error) { this.error.set(this.message(error)); return false; }
    finally { this.busy.set(false); this.connection.set(this.unlocked() ? 'ARBITRATOR // WRITE ACCESS' : 'READ-ONLY // GIST LINKED'); }
  }

  async mutate(update: (campaign: Campaign) => void): Promise<boolean> {
    const next = structuredClone(this.campaign()); update(next); return this.commit(next);
  }

  async reset(): Promise<boolean> {
    if (!this.unlocked() || this.busy() || this.demo()) return false;
    this.busy.set(true); this.error.set('');
    try {
      this.revision = await this.sync.write(this.gistId(), this.token, {}, this.revision, CAMPAIGN_FILE, {
        base: structuredClone(this.campaign()), replace: true,
        normalize: value => typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 0 ? emptyCampaign() : validateCampaign(value),
        committed: () => {}
      });
      this.state.set(emptyCampaign()); this.isEmpty.set(true); this.notify('Campaign cleared. The Gist now contains {}.'); return true;
    } catch (error) { this.error.set(this.message(error)); return false; }
    finally { this.busy.set(false); }
  }

  async copy(text: string): Promise<void> {
    try { await navigator.clipboard.writeText(text); this.notify('Copied to clipboard.'); }
    catch { this.notify('Clipboard unavailable. Check browser clipboard permissions.'); }
  }

  toggleScanlines(): void { this.scanlines.update(value => !value); try { saveSetting('necro_scanlines', this.scanlines() ? 'on' : 'off'); } catch (error) { this.error.set(this.message(error)); } }
  message(error: unknown): string { return error instanceof Error ? error.message : 'Unexpected cogitator error.'; }
}