import { Injectable, signal } from '@angular/core';
import { GangLogoConfig, fallbackLogo, validateLogo } from '../models/gang-logo.model';
import { PortraitConfig, fallbackPortrait, validatePortrait } from '../models/portrait.model';
import { GistSyncService } from './gist-sync.service';
import { readSetting } from './campaign.store';

export const DEFAULT_MEDIA_GIST = '2fe70a01f277e655ad2f9b1471c91f66';
export const MEDIA_FILE = 'campaign-media.json';
export interface CampaignMedia { portraits: Record<string, PortraitConfig>; logos: Record<string, GangLogoConfig>; }

export function validateMedia(value: unknown): CampaignMedia {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Media archive must be a JSON object.');
  const source = value as Record<string, unknown>;
  const dictionary = <Config>(key: string, label: string, validate: (config: unknown) => Config): Record<string, Config> => {
    const raw = source[key];
    if (raw === undefined) return {};
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`Media ${key} must be a dictionary keyed by entity ID.`);
    const result = Object.create(null) as Record<string, Config>;
    for (const [id, config] of Object.entries(raw)) {
      if (!id || ['__proto__', 'constructor', 'prototype'].includes(id)) throw new Error(`Invalid ${label} entity ID.`);
      result[id] = validate(config);
    }
    return result;
  };
  return { portraits: dictionary('portraits', 'portrait', validatePortrait), logos: dictionary('logos', 'logo', validateLogo) };
}

function savedMediaId(): string {
  try { return localStorage.getItem('necro_media_gist_id') || DEFAULT_MEDIA_GIST; } catch { return DEFAULT_MEDIA_GIST; }
}

@Injectable({ providedIn: 'root' })
export class MediaGistService {
  private readonly sync = new GistSyncService();
  private readonly state = signal<Record<string, PortraitConfig>>({});
  private readonly logoState = signal<Record<string, GangLogoConfig>>({});
  readonly portraits = this.state.asReadonly();
  readonly logos = this.logoState.asReadonly();
  readonly gistId = signal(new URLSearchParams(location.search).get('mediaGist') || savedMediaId());
  readonly owner = signal('Octarines');
  readonly unlocked = signal(false);
  readonly loaded = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly connection = signal('MEDIA UPLINK PENDING');
  private token = '';
  private revision = '';

  async restore(): Promise<void> {
    const token = readSetting('necro_pat').trim();
    if (token) await this.configure(this.gistId(), token);
    else await this.load();
  }

  get(id: string, name: string, accent = '#e5b35d'): PortraitConfig {
    return Object.hasOwn(this.portraits(), id) ? this.portraits()[id] : fallbackPortrait(name, accent);
  }

  getLogo(id: string, name: string, accent = '#e5b35d'): GangLogoConfig {
    return Object.hasOwn(this.logos(), id) ? this.logos()[id] : fallbackLogo(name, accent);
  }

  lock(): void {
    this.sync.lock(); this.token = ''; this.unlocked.set(false);
    if (this.loaded()) this.connection.set('MEDIA // READ ONLY');
  }

  async load(gistId = this.gistId()): Promise<boolean> {
    if (this.busy()) return false;
    this.lock(); this.busy.set(true); this.loaded.set(false); this.error.set(''); this.state.set({}); this.logoState.set({});
    this.gistId.set(gistId.trim()); this.connection.set('MEDIA CONNECTING');
    try {
      const { document, value } = await this.sync.read(this.gistId(), MEDIA_FILE);
      const media = validateMedia(value);
      this.state.set(media.portraits); this.logoState.set(media.logos); this.revision = document.updated_at;
      this.owner.set(document.owner.login); this.loaded.set(true); this.connection.set('MEDIA // READ ONLY'); return true;
    } catch (error) { this.error.set(this.message(error)); this.connection.set('MEDIA UPLINK FAILED'); return false; }
    finally { this.busy.set(false); }
  }

  async configure(gistId: string, token: string): Promise<boolean> {
    if (!await this.load(gistId)) return false;
    this.busy.set(true);
    try {
      localStorage.setItem('necro_media_gist_id', this.gistId());
      if (!token.trim()) return true;
      this.owner.set(await this.sync.verify(this.gistId(), token.trim()));
      this.token = token.trim(); this.unlocked.set(true); this.connection.set('MEDIA // OWNER VERIFIED'); return true;
    } catch (error) { this.lock(); this.error.set(this.message(error)); return false; }
    finally { this.busy.set(false); }
  }

  async savePortrait(id: string, config: PortraitConfig): Promise<boolean> {
    try {
      const next = validateMedia({ portraits: { ...this.portraits(), [id]: validatePortrait(config) }, logos: this.logos() });
      return this.commit(next);
    } catch (error) { this.error.set(this.message(error)); return false; }
  }

  async saveLogo(id: string, config: GangLogoConfig): Promise<boolean> {
    try {
      const next = validateMedia({ portraits: this.portraits(), logos: { ...this.logos(), [id]: validateLogo(config) } });
      return this.commit(next);
    } catch (error) { this.error.set(this.message(error)); return false; }
  }

  async clear(): Promise<boolean> { return this.commit({ portraits: {}, logos: {} }, false); }

  private async commit(next: CampaignMedia, merge = true): Promise<boolean> {
    if (!this.unlocked() || !this.loaded() || this.busy()) { this.error.set('Media is locked or syncing. Verify the Media Gist owner first.'); return false; }
    this.busy.set(true); this.error.set(''); this.connection.set('MEDIA // SYNCING');
    try {
      let candidate = validateMedia(next);
      this.revision = await this.sync.write(this.gistId(), this.token, candidate, this.revision, MEDIA_FILE, {
        base: { portraits: structuredClone(this.portraits()), logos: structuredClone(this.logos()) },
        normalize: validateMedia,
        replace: !merge,
        committed: value => { candidate = validateMedia(value); }
      });
      this.state.set(candidate.portraits); this.logoState.set(candidate.logos); return true;
    } catch (error) { this.error.set(this.message(error)); return false; }
    finally { this.busy.set(false); this.connection.set(this.unlocked() ? 'MEDIA // OWNER VERIFIED' : 'MEDIA // READ ONLY'); }
  }

  private message(error: unknown): string { return error instanceof Error ? error.message : 'Media Gist request failed.'; }
}