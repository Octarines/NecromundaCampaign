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
});