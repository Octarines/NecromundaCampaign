import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GIST, GistSyncService } from './gist-sync.service';

describe('Gist owner security', () => {
  let service: GistSyncService;
  let fetchMock: ReturnType<typeof vi.fn>;
  const gist = { owner: { login: 'Octarines' }, updated_at: 'revision-one', files: { 'campaign.json': { content: '{}' } } };
  const reply = (value: unknown) => ({ ok: true, json: async () => value });
  beforeEach(() => { service = new GistSyncService(); fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => vi.unstubAllGlobals());
  it('reads campaign.json without authorization', async () => {
    fetchMock.mockResolvedValue(reply(gist));
    expect((await service.read(DEFAULT_GIST)).value).toEqual({});
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
  it('rejects writes before owner verification without sending PATCH', async () => {
    await expect(service.write(DEFAULT_GIST, 'test-token', {}, 'revision-one')).rejects.toThrow('Read-only');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('treats a missing campaign file as an uninitialized archive without writing', async () => {
    fetchMock.mockResolvedValue(reply({ ...gist, files: {} }));
    expect((await service.read(DEFAULT_GIST)).value).toEqual({});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].method).toBeUndefined();
  });
  it('denies a token belonging to a non-owner', async () => {
    fetchMock.mockResolvedValueOnce(reply({ login: 'stranger' })).mockResolvedValueOnce(reply(gist));
    await expect(service.verify(DEFAULT_GIST, 'test-token')).rejects.toThrow('ACCESS DENIED');
    await expect(service.write(DEFAULT_GIST, 'test-token', {}, 'revision-one')).rejects.toThrow('Read-only');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('pins the default Gist owner to Octarines', async () => {
    fetchMock.mockResolvedValueOnce(reply({ login: 'someone' })).mockResolvedValueOnce(reply({ ...gist, owner: { login: 'someone' } }));
    await expect(service.verify(DEFAULT_GIST, 'test-token')).rejects.toThrow('ACCESS DENIED');
  });
  it('allows the verified owner to PATCH only campaign.json', async () => {
    fetchMock.mockResolvedValueOnce(reply({ login: 'OCTARINES' })).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply({ ...gist, updated_at: 'revision-two' }));
    await service.verify(DEFAULT_GIST, 'test-token');
    expect(await service.write(DEFAULT_GIST, 'test-token', { hello: 'hive' }, 'revision-one')).toBe('revision-two');
    const request = fetchMock.mock.calls[3][1];
    expect(request.method).toBe('PATCH');
    expect(Object.keys(JSON.parse(request.body).files)).toEqual(['campaign.json']);
    expect(request.headers.Authorization).toBe('Bearer test-token');
  });
  it('rejects writes when the remote revision changes', async () => {
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply({ ...gist, updated_at: 'newer' }));
    await service.verify(DEFAULT_GIST, 'test-token');
    await expect(service.write(DEFAULT_GIST, 'test-token', {}, 'revision-one')).rejects.toThrow('another session');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('invalidates an existing grant on lock', async () => {
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist));
    await service.verify(DEFAULT_GIST, 'test-token'); service.lock();
    await expect(service.write(DEFAULT_GIST, 'test-token', {}, 'revision-one')).rejects.toThrow('Read-only');
  });
  it.each(['revision-one', 'newer'])('merges freshly fetched content even with timestamp %s', async revision => {
    const base = { fighters: [{ id: 'ash', notes: '', kills: 0 }, { id: 'rook', notes: '', kills: 0 }] };
    const local = structuredClone(base); local.fighters[0].notes = 'Local note';
    const remote = structuredClone(base); remote.fighters[1].kills = 2;
    const live = { ...gist, updated_at: revision, files: { 'campaign.json': { content: JSON.stringify(remote) } } };
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist))
      .mockResolvedValueOnce(reply(live)).mockResolvedValueOnce(reply({ ...live, updated_at: 'saved' }));
    await service.verify(DEFAULT_GIST, 'test-token');
    const committed = vi.fn();
    expect(await service.write(DEFAULT_GIST, 'test-token', local, 'revision-one', 'campaign.json', { base, normalize: value => value, committed })).toBe('saved');
    const saved = JSON.parse(JSON.parse(fetchMock.mock.calls[3][1].body).files['campaign.json'].content);
    expect(saved.fighters).toEqual([{ id: 'ash', notes: 'Local note', kills: 0 }, { id: 'rook', notes: '', kills: 2 }]);
    expect(committed).toHaveBeenCalledWith(saved);
    expect(fetchMock.mock.calls[2][1].cache).toBe('no-store');
  });
  it('does not PATCH or adopt state when the same field conflicts', async () => {
    const live = { ...gist, files: { 'campaign.json': { content: '{"name":"Remote"}' } } };
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply(live));
    await service.verify(DEFAULT_GIST, 'test-token');
    const committed = vi.fn();
    await expect(service.write(DEFAULT_GIST, 'test-token', { name: 'Local' }, 'revision-one', 'campaign.json', { base: { name: 'Original' }, normalize: value => value, committed })).rejects.toThrow('Save conflict at name');
    expect(committed).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.every(([, request]) => request.method !== 'PATCH')).toBe(true);
  });
  it('validates the combined result before sending PATCH', async () => {
    const live = { ...gist, files: { 'campaign.json': { content: '{"remote":true,"local":false}' } } };
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply(live));
    await service.verify(DEFAULT_GIST, 'test-token');
    const normalize = (value: unknown) => {
      const data = value as { remote: boolean; local: boolean };
      if (data.remote && data.local) throw new Error('Invalid combined references');
      return value;
    };
    await expect(service.write(DEFAULT_GIST, 'test-token', { remote: false, local: true }, 'revision-one', 'campaign.json', { base: { remote: false, local: false }, normalize, committed: vi.fn() })).rejects.toThrow('Invalid combined references');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('does not publish merged state after a failed PATCH', async () => {
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply(gist)).mockRejectedValueOnce(new Error('Offline'));
    await service.verify(DEFAULT_GIST, 'test-token');
    const committed = vi.fn();
    await expect(service.write(DEFAULT_GIST, 'test-token', { name: 'Local' }, 'revision-one', 'campaign.json', { base: {}, normalize: value => value, committed })).rejects.toThrow('Offline');
    expect(committed).not.toHaveBeenCalled();
  });
  it('refuses destructive replacements after any remote edit, even in the same timestamp', async () => {
    const live = { ...gist, files: { 'campaign.json': { content: '{"name":"New edit"}' } } };
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply(live));
    await service.verify(DEFAULT_GIST, 'test-token');
    await expect(service.write(DEFAULT_GIST, 'test-token', {}, 'revision-one', 'campaign.json', { base: { name: 'Old' }, normalize: value => value, committed: vi.fn(), replace: true })).rejects.toThrow('Save conflict');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('preserves both edits from two clients loaded at the same revision', async () => {
    let remote = { fighters: [{ id: 'ash', notes: '' }, { id: 'rook', notes: '' }] };
    const snapshot = () => ({ ...gist, files: { 'campaign.json': { content: JSON.stringify(remote) } } });
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/user')) return reply({ login: 'Octarines' });
      if (init?.method === 'PATCH') remote = JSON.parse(JSON.parse(init.body as string).files['campaign.json'].content);
      return reply(snapshot());
    });
    const second = new GistSyncService();
    const firstBase = (await service.read(DEFAULT_GIST)).value;
    const secondBase = (await second.read(DEFAULT_GIST)).value;
    await service.verify(DEFAULT_GIST, 'test-token');
    await second.verify(DEFAULT_GIST, 'test-token');
    const firstDraft = structuredClone(remote); firstDraft.fighters[0].notes = 'Player one';
    const secondDraft = structuredClone(remote); secondDraft.fighters[1].notes = 'Player two';
    await service.write(DEFAULT_GIST, 'test-token', firstDraft, 'revision-one', 'campaign.json', { base: firstBase, normalize: value => value, committed: vi.fn() });
    const committed = vi.fn();
    await second.write(DEFAULT_GIST, 'test-token', secondDraft, 'revision-one', 'campaign.json', { base: secondBase, normalize: value => value, committed });
    expect(remote.fighters).toEqual([{ id: 'ash', notes: 'Player one' }, { id: 'rook', notes: 'Player two' }]);
    expect(committed).toHaveBeenCalledWith(remote);
  });
  it('uses a same-origin Web Lock around the complete fetch and write', async () => {
    const request = vi.fn(async (_name: string, save: () => Promise<string>) => save());
    vi.stubGlobal('navigator', { locks: { request } });
    fetchMock.mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply(gist)).mockResolvedValueOnce(reply(gist));
    await service.verify(DEFAULT_GIST, 'test-token');
    await service.write(DEFAULT_GIST, 'test-token', {}, 'revision-one');
    expect(request).toHaveBeenCalledWith(`cog-slate:${DEFAULT_GIST}`, expect.any(Function));
  });
});