import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampaignStore } from './campaign.store';
import { GistSyncService } from './gist-sync.service';
import { emptyCampaign } from '../models/campaign.model';

describe('Transactional campaign store', () => {
  const sync = { read: vi.fn(), verify: vi.fn(), write: vi.fn(), lock: vi.fn() };
  let store: CampaignStore;
  beforeEach(() => {
    vi.clearAllMocks(); localStorage.clear();
    sync.read.mockResolvedValue({ document: { owner: { login: 'Octarines' }, updated_at: 'one' }, value: {} });
    sync.verify.mockResolvedValue('Octarines'); sync.write.mockResolvedValue('two');
    TestBed.configureTestingModule({ providers: [CampaignStore, { provide: GistSyncService, useValue: sync }] });
    store = TestBed.inject(CampaignStore);
  });
  afterEach(() => { vi.useRealTimers(); TestBed.resetTestingModule(); localStorage.clear(); });
  it('does not silently replace an empty Gist with seed data', async () => {
    await store.load(); expect(store.isEmpty()).toBe(true); expect(store.gangs()).toHaveLength(0); expect(store.unlocked()).toBe(false); expect(sync.write).not.toHaveBeenCalled();
  });
  it('blocks observer mutation', async () => {
    expect(await store.commit(emptyCampaign())).toBe(false); expect(sync.write).not.toHaveBeenCalled();
  });
  it('keeps state unchanged when saving fails', async () => {
    await store.configure(store.gistId(), 'test-token');
    sync.write.mockRejectedValueOnce(new Error('Network failed'));
    expect(await store.mutate(campaign => { campaign.meta.campaignTitle = 'UNSAVED'; })).toBe(false);
    expect(store.campaign().meta.campaignTitle).not.toBe('UNSAVED'); expect(store.error()).toContain('Network failed');
  });
  it('commits validated state after a successful PATCH', async () => {
    await store.configure(store.gistId(), 'test-token');
    expect(await store.mutate(campaign => { campaign.meta.campaignTitle = 'SAVED'; })).toBe(true);
    expect(store.campaign().meta.campaignTitle).toBe('SAVED'); expect(store.isEmpty()).toBe(false);
  });
  it('clears the remote campaign to exactly {}', async () => {
    await store.configure(store.gistId(), 'test-token'); await store.reset();
    expect(sync.write.mock.calls[0][2]).toEqual({}); expect(store.isEmpty()).toBe(true);
  });
  it('retains read-only access after failed owner verification', async () => {
    sync.verify.mockRejectedValueOnce(new Error('ACCESS DENIED'));
    expect(await store.configure(store.gistId(), 'test-token')).toBe(false); expect(store.unlocked()).toBe(false);
    expect(await store.commit(emptyCampaign())).toBe(false);
  });
});