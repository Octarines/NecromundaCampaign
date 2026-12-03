import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampaignStore } from './campaign.store';
import { GistSyncService, SaveMerge } from './gist-sync.service';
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
  it('restores a saved token by verifying ownership before enabling editing', async () => {
    localStorage.setItem('necro_pat', 'saved-test-token');
    let approve!: (owner: string) => void;
    sync.verify.mockReturnValueOnce(new Promise<string>(resolve => { approve = resolve; }));
    const restored = store.restore();
    await vi.waitFor(() => expect(sync.verify).toHaveBeenCalledWith(store.gistId(), 'saved-test-token'));
    expect(store.unlocked()).toBe(false);
    approve('Octarines');
    await restored;
    expect(store.unlocked()).toBe(true);
    expect(sync.write).not.toHaveBeenCalled();
  });
  it('restores without a token as read-only and stays locked after forgetting it', async () => {
    await store.restore();
    expect(store.loaded()).toBe(true); expect(store.unlocked()).toBe(false);
    expect(sync.verify).not.toHaveBeenCalled();
    await store.configure(store.gistId(), 'test-token');
    store.lockAndForget(); sync.verify.mockClear();
    await store.restore();
    expect(store.unlocked()).toBe(false); expect(sync.verify).not.toHaveBeenCalled();
  });
  it('keeps restored campaign data read-only when the saved token is rejected', async () => {
    localStorage.setItem('necro_pat', 'expired-test-token');
    sync.verify.mockRejectedValueOnce(new Error('GitHub rejected this token'));
    await store.restore();
    expect(store.loaded()).toBe(true); expect(store.unlocked()).toBe(false);
    expect(store.error()).toContain('rejected'); expect(sync.write).not.toHaveBeenCalled();
  });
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
  it('adopts the validated merged archive returned by the writer', async () => {
    await store.configure(store.gistId(), 'test-token');
    sync.write.mockImplementationOnce(async (_id: string, _token: string, value: unknown, _revision: string, _file: string, merge: SaveMerge) => {
      const merged = structuredClone(value) as ReturnType<typeof emptyCampaign>;
      merged.meta.arbitratorNotes = 'Another player updated this';
      merge.committed(merged);
      return 'three';
    });
    expect(await store.mutate(draft => { draft.meta.campaignTitle = 'Local title'; })).toBe(true);
    expect(store.campaign().meta).toMatchObject({ campaignTitle: 'Local title', arbitratorNotes: 'Another player updated this' });
  });
  it('rejects a remote reset during an ordinary save without changing state', async () => {
    sync.read.mockResolvedValueOnce({ document: { owner: { login: 'Octarines' }, updated_at: 'one' }, value: emptyCampaign() });
    await store.configure(store.gistId(), 'test-token');
    sync.write.mockImplementationOnce(async (_id: string, _token: string, _value: unknown, _revision: string, _file: string, merge: SaveMerge) => { merge.normalize({}); return 'three'; });
    expect(await store.mutate(draft => { draft.meta.campaignTitle = 'Local title'; })).toBe(false);
    expect(store.error()).toContain('cleared in another session');
    expect(store.campaign().meta.campaignTitle).not.toBe('Local title');
  });
  it('retains read-only access after failed owner verification', async () => {
    sync.verify.mockRejectedValueOnce(new Error('ACCESS DENIED'));
    expect(await store.configure(store.gistId(), 'test-token')).toBe(false); expect(store.unlocked()).toBe(false);
    expect(await store.commit(emptyCampaign())).toBe(false);
  });
});