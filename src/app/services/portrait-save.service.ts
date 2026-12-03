import { Injectable, inject, signal } from '@angular/core';
import { Campaign, validateCampaign } from '../models/campaign.model';
import { GangLogoConfig, validateLogo } from '../models/gang-logo.model';
import { PortraitConfig, validatePortrait } from '../models/portrait.model';
import { CampaignStore } from './campaign.store';
import { MediaGistService } from './media-gist.service';

@Injectable({ providedIn: 'root' })
export class PortraitSaveService {
  private readonly store = inject(CampaignStore);
  private readonly media = inject(MediaGistService);
  readonly error = signal('');
  readonly busy = signal(false);

  async save(update: (campaign: Campaign) => void, id: string, portrait: PortraitConfig): Promise<boolean> {
    if (!this.ready()) return false;
    try {
      const next = structuredClone(this.store.campaign()); update(next);
      validateCampaign(next); const config = validatePortrait(portrait);
      return await this.run(() => this.store.commit(next), () => this.media.savePortrait(id, config), 'saved');
    } catch (error) { this.error.set(this.store.message(error)); return false; }
  }

  async saveLogo(update: (campaign: Campaign) => void, id: string, logo: GangLogoConfig): Promise<boolean> {
    if (!this.ready()) return false;
    try {
      const next = structuredClone(this.store.campaign()); update(next);
      validateCampaign(next); const config = validateLogo(logo);
      return await this.run(() => this.store.commit(next), () => this.media.saveLogo(id, config), 'saved');
    } catch (error) { this.error.set(this.store.message(error)); return false; }
  }

  async reset(): Promise<boolean> {
    if (!this.ready()) return false;
    return this.run(() => this.store.reset(), () => this.media.clear(), 'cleared');
  }

  private ready(): boolean {
    this.error.set('');
    if (this.busy() || this.store.busy() || this.media.busy() || !this.store.unlocked() || !this.media.unlocked() || !this.media.loaded() || this.store.demo()) {
      this.error.set('Both Campaign and Media Gists must be owner-verified and idle before saving.'); return false;
    }
    if (this.store.gistId() === this.media.gistId()) {
      this.error.set('Use separate Campaign and Media Gists to keep parallel writes independent.'); return false;
    }
    return true;
  }

  private async run(campaignWrite: () => Promise<boolean>, mediaWrite: () => Promise<boolean>, action: string): Promise<boolean> {
    this.busy.set(true);
    try {
      const invoke = async (write: () => Promise<boolean>): Promise<boolean> => write();
      const results = await Promise.allSettled([invoke(campaignWrite), invoke(mediaWrite)]);
      const saved = results.map(result => result.status === 'fulfilled' && result.value);
      if (saved.every(Boolean)) { this.store.notify(`Campaign and media ${action}.`); return true; }
      const failures = results.map((result, index) => result.status === 'rejected'
        ? this.store.message(result.reason)
        : !saved[index] && (index === 0 ? this.store.error() : this.media.error())).filter(Boolean).join(' ');
      this.error.set(`Campaign ${saved[0] ? action : 'NOT ' + action}; media ${saved[1] ? action : 'NOT ' + action}. ${failures || 'The two Gists cannot be updated atomically.'} Your draft is retained; retry to complete both saves.`);
      this.store.notify('Incomplete sync. Check the editor for details.'); return false;
    } finally { this.busy.set(false); }
  }
}