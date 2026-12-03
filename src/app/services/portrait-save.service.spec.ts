import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Campaign, emptyCampaign } from '../models/campaign.model';
import { fallbackPortrait } from '../models/portrait.model';
import { fallbackLogo } from '../models/gang-logo.model';
import { CampaignStore } from './campaign.store';
import { MediaGistService } from './media-gist.service';
import { PortraitSaveService } from './portrait-save.service';

describe('Coordinated campaign and portrait saves', () => {
  const portrait = fallbackPortrait('Rook');
  const update = (campaign: Campaign) => { campaign.meta.campaignTitle = 'SAVED'; };
  const deferred = () => {
    let resolve!: (value: boolean) => void;
    const promise = new Promise<boolean>(complete => { resolve = complete; });
    return { promise, resolve };
  };
  let store: {
    campaign: ReturnType<typeof signal<Campaign>>;
    busy: ReturnType<typeof signal<boolean>>;
    unlocked: ReturnType<typeof signal<boolean>>;
    demo: ReturnType<typeof signal<boolean>>;
    gistId: ReturnType<typeof signal<string>>;
    error: ReturnType<typeof signal<string>>;
    commit: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
    notify: ReturnType<typeof vi.fn>;
    message: ReturnType<typeof vi.fn>;
  };
  let media: {
    busy: ReturnType<typeof signal<boolean>>;
    unlocked: ReturnType<typeof signal<boolean>>;
    loaded: ReturnType<typeof signal<boolean>>;
    gistId: ReturnType<typeof signal<string>>;
    error: ReturnType<typeof signal<string>>;
    savePortrait: ReturnType<typeof vi.fn>;
    saveLogo: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };
  let service: PortraitSaveService;

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected fetch')));
    store = {
      campaign: signal(emptyCampaign()), busy: signal(false), unlocked: signal(true), demo: signal(false),
      gistId: signal('a'.repeat(32)), error: signal(''),
      commit: vi.fn().mockResolvedValue(true), reset: vi.fn().mockResolvedValue(true), notify: vi.fn(),
      message: vi.fn((error: unknown) => error instanceof Error ? error.message : 'Save failed.')
    };
    media = {
      busy: signal(false), unlocked: signal(true), loaded: signal(true), gistId: signal('b'.repeat(32)), error: signal(''),
      savePortrait: vi.fn().mockResolvedValue(true), saveLogo: vi.fn().mockResolvedValue(true), clear: vi.fn().mockResolvedValue(true)
    };
    TestBed.configureTestingModule({ providers: [
      PortraitSaveService, { provide: CampaignStore, useValue: store }, { provide: MediaGistService, useValue: media }
    ] });
    service = TestBed.inject(PortraitSaveService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('starts both writes before either settles and submits a cloned campaign', async () => {
    const campaignWrite = deferred();
    const mediaWrite = deferred();
    store.commit.mockReturnValue(campaignWrite.promise);
    media.savePortrait.mockReturnValue(mediaWrite.promise);
    const original = structuredClone(store.campaign());
    const saving = service.save(update, 'rook', portrait);
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(media.savePortrait).toHaveBeenCalledWith('rook', portrait);
    expect(store.commit.mock.calls[0][0]).not.toBe(store.campaign());
    expect(store.commit.mock.calls[0][0].meta.campaignTitle).toBe('SAVED');
    expect(store.campaign()).toEqual(original);
    expect(service.busy()).toBe(true);
    campaignWrite.resolve(true);
    await Promise.resolve();
    expect(service.busy()).toBe(true);
    expect(store.notify).not.toHaveBeenCalled();
    mediaWrite.resolve(true);
    expect(await saving).toBe(true);
    expect(service.busy()).toBe(false);
    expect(service.error()).toBe('');
    expect(store.notify).toHaveBeenCalledWith('Campaign and media saved.');
  });

  it.each(['campaign', 'media'] as const)('reports a partial save when %s fails and retains its error', async failed => {
    const failure = `${failed} write failed`;
    if (failed === 'campaign') {
      store.error.set(failure);
      store.commit.mockResolvedValue(false);
    } else {
      media.error.set(failure);
      media.savePortrait.mockResolvedValue(false);
    }
    const original = structuredClone(store.campaign());
    expect(await service.save(update, 'rook', portrait)).toBe(false);
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(media.savePortrait).toHaveBeenCalledTimes(1);
    expect(service.error()).toContain(failed === 'campaign' ? 'Campaign NOT saved; media saved.' : 'Campaign saved; media NOT saved.');
    expect(service.error()).toContain(failure);
    expect(service.error()).toContain('Your draft is retained');
    expect(failed === 'campaign' ? store.error() : media.error()).toBe(failure);
    expect(store.campaign()).toEqual(original);
    expect(service.busy()).toBe(false);
    expect(store.notify).toHaveBeenCalledWith('Incomplete sync. Check the editor for details.');
  });

  it('includes both errors when both writes fail', async () => {
    store.error.set('Campaign revision conflict');
    media.error.set('Media permission denied');
    store.commit.mockResolvedValue(false);
    media.savePortrait.mockResolvedValue(false);
    expect(await service.save(update, 'rook', portrait)).toBe(false);
    expect(service.error()).toContain('Campaign NOT saved; media NOT saved.');
    expect(service.error()).toContain('Campaign revision conflict');
    expect(service.error()).toContain('Media permission denied');
  });

  it.each(['campaign', 'media'] as const)('settles a rejected %s write without losing the other result', async failed => {
    if (failed === 'campaign') store.commit.mockRejectedValue(new Error('Campaign request rejected'));
    else media.savePortrait.mockRejectedValue(new Error('Media request rejected'));
    expect(await service.save(update, 'rook', portrait)).toBe(false);
    expect(service.error()).toContain(failed === 'campaign' ? 'Campaign NOT saved; media saved.' : 'Campaign saved; media NOT saved.');
    expect(service.busy()).toBe(false);
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect(media.savePortrait).toHaveBeenCalledTimes(1);
  });

  it.each(['campaign', 'portrait'] as const)('validates %s before starting either write', async invalid => {
    const original = structuredClone(store.campaign());
    const invalidUpdate = (campaign: Campaign) => { campaign.gangs = null as unknown as Campaign['gangs']; };
    expect(await service.save(invalid === 'campaign' ? invalidUpdate : update, 'rook', invalid === 'portrait' ? { ...portrait, eyes: -1 } : portrait)).toBe(false);
    expect(service.error()).toContain(invalid === 'campaign' ? 'Campaign must include' : 'Portrait eyes');
    expect(store.commit).not.toHaveBeenCalled();
    expect(media.savePortrait).not.toHaveBeenCalled();
    expect(store.campaign()).toEqual(original);
    expect(service.busy()).toBe(false);
  });

  it('resets both archives concurrently and clears stale coordinator errors', async () => {
    const campaignWrite = deferred();
    const mediaWrite = deferred();
    store.reset.mockReturnValue(campaignWrite.promise);
    media.clear.mockReturnValue(mediaWrite.promise);
    service.error.set('Previous save failed');
    const resetting = service.reset();
    expect(store.reset).toHaveBeenCalledTimes(1);
    expect(media.clear).toHaveBeenCalledTimes(1);
    expect(service.busy()).toBe(true);
    expect(service.error()).toBe('');
    campaignWrite.resolve(true);
    mediaWrite.resolve(true);
    expect(await resetting).toBe(true);
    expect(service.busy()).toBe(false);
    expect(store.notify).toHaveBeenCalledWith('Campaign and media cleared.');
    expect(store.commit).not.toHaveBeenCalled();
    expect(media.savePortrait).not.toHaveBeenCalled();
  });

  it('rejects save and reset when both archives use the same Gist ID', async () => {
    media.gistId.set(store.gistId());
    const edit = vi.fn(update);
    expect(await service.save(edit, 'rook', portrait)).toBe(false);
    expect(await service.reset()).toBe(false);
    expect(service.error()).toContain('Use separate Campaign and Media Gists');
    expect(edit).not.toHaveBeenCalled();
    expect(store.commit).not.toHaveBeenCalled();
    expect(media.savePortrait).not.toHaveBeenCalled();
    expect(store.reset).not.toHaveBeenCalled();
    expect(media.clear).not.toHaveBeenCalled();
  });

  it('starts campaign and logo writes in parallel and preserves the original campaign', async () => {
    const campaignWrite = deferred(); const mediaWrite = deferred(); const logo = fallbackLogo('Iron Choir');
    store.commit.mockReturnValue(campaignWrite.promise); media.saveLogo.mockReturnValue(mediaWrite.promise);
    const original = structuredClone(store.campaign()); const saving = service.saveLogo(update, 'iron', logo);
    expect(store.commit).toHaveBeenCalledTimes(1); expect(media.saveLogo).toHaveBeenCalledWith('iron', logo); expect(media.savePortrait).not.toHaveBeenCalled();
    expect(store.commit.mock.calls[0][0].meta.campaignTitle).toBe('SAVED'); expect(store.campaign()).toEqual(original); expect(service.busy()).toBe(true);
    campaignWrite.resolve(true); await Promise.resolve(); expect(service.busy()).toBe(true);
    mediaWrite.resolve(true); expect(await saving).toBe(true); expect(service.busy()).toBe(false); expect(store.notify).toHaveBeenCalledWith('Campaign and media saved.');
  });

  it.each(['campaign', 'media'] as const)('reports partial logo saves when %s fails', async failed => {
    if (failed === 'campaign') { store.commit.mockResolvedValue(false); store.error.set('Campaign failure'); }
    else { media.saveLogo.mockResolvedValue(false); media.error.set('Logo failure'); }
    expect(await service.saveLogo(update, 'iron', fallbackLogo('Iron Choir'))).toBe(false);
    expect(service.error()).toContain(failed === 'campaign' ? 'Campaign NOT saved; media saved.' : 'Campaign saved; media NOT saved.');
    expect(service.error()).toContain(failed === 'campaign' ? 'Campaign failure' : 'Logo failure'); expect(service.error()).toContain('Your draft is retained'); expect(service.busy()).toBe(false);
  });

  it('settles rejected logo writes and leaves the draft unchanged', async () => {
    const original = structuredClone(store.campaign()); media.saveLogo.mockRejectedValue(new Error('Rejected'));
    expect(await service.saveLogo(update, 'iron', fallbackLogo('Iron Choir'))).toBe(false);
    expect(service.error()).toContain('Campaign saved; media NOT saved.'); expect(store.campaign()).toEqual(original); expect(service.busy()).toBe(false);
  });

  it.each(['campaign', 'media'] as const)('settles a synchronous %s logo failure without skipping the other write', async failed => {
    const failure = `${failed} threw before returning a promise`;
    const write = failed === 'campaign' ? store.commit : media.saveLogo;
    write.mockImplementation(() => { throw new Error(failure); });
    const original = structuredClone(store.campaign());
    expect(await service.saveLogo(update, 'iron', fallbackLogo('Iron Choir'))).toBe(false);
    expect(store.commit).toHaveBeenCalledOnce();
    expect(media.saveLogo).toHaveBeenCalledOnce();
    expect(service.error()).toContain(failed === 'campaign' ? 'Campaign NOT saved; media saved.' : 'Campaign saved; media NOT saved.');
    expect(service.error()).toContain(failure);
    expect(service.error()).toContain('Your draft is retained');
    expect(service.busy()).toBe(false);
    expect(store.campaign()).toEqual(original);
  });

  it('validates logo and campaign before writing either archive', async () => {
    expect(await service.saveLogo(update, 'iron', { ...fallbackLogo('Iron Choir'), symbol: -1 })).toBe(false); expect(service.error()).toContain('Logo symbol');
    expect(await service.saveLogo(campaign => { campaign.gangs = null as unknown as Campaign['gangs']; }, 'iron', fallbackLogo('Iron Choir'))).toBe(false);
    expect(store.commit).not.toHaveBeenCalled(); expect(media.saveLogo).not.toHaveBeenCalled();
  });

  it.each(['locked', 'busy', 'demo', 'shared-gist'] as const)('rejects %s logo saves before mutating drafts', async reason => {
    if (reason === 'locked') media.unlocked.set(false);
    if (reason === 'busy') service.busy.set(true);
    if (reason === 'demo') store.demo.set(true);
    if (reason === 'shared-gist') media.gistId.set(store.gistId());
    const edit = vi.fn(update); expect(await service.saveLogo(edit, 'iron', fallbackLogo('Iron Choir'))).toBe(false);
    expect(edit).not.toHaveBeenCalled(); expect(store.commit).not.toHaveBeenCalled(); expect(media.saveLogo).not.toHaveBeenCalled();
  });
});