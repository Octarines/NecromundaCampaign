import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fallbackPortrait } from '../models/portrait.model';
import { fallbackLogo } from '../models/gang-logo.model';
import { DEFAULT_MEDIA_GIST, MEDIA_FILE, MediaGistService, validateMedia } from './media-gist.service';

describe('Media archive validation', () => {
  it('accepts logo-only archives and normalizes legacy portrait-only archives', () => {
    const logo = fallbackLogo('Iron Choir');
    expect(validateMedia({ logos: { iron: logo } })).toEqual({ portraits: {}, logos: { iron: logo } });
    expect(validateMedia({ portraits: {} })).toEqual({ portraits: {}, logos: {} });
  });

  it.each([null, [], 42, 'invalid'])('rejects invalid logo dictionaries %j even without portraits', logos => {
    expect(() => validateMedia({ logos })).toThrow('Media logos must be a dictionary');
  });

  it.each(['', '__proto__', 'constructor', 'prototype'])('rejects unsafe logo ID %j', id => {
    expect(() => validateMedia({ logos: { [id]: fallbackLogo('Iron Choir') } })).toThrow('Invalid logo entity ID.');
  });

  it.each([null, {}, { ...fallbackLogo('Iron Choir'), symbol: -1 }, { ...fallbackLogo('Iron Choir'), accentColor: 'red' }])('rejects invalid logos %j', logo => {
    expect(() => validateMedia({ logos: { iron: logo } })).toThrow('Logo');
  });

  it.each([{}, { unrelated: true }, { portraits: undefined }])('accepts missing portraits in %j', value => {
    expect(validateMedia(value)).toEqual({ portraits: {}, logos: {} });
  });

  it('accepts and validates portraits keyed by entity ID', () => {
    const portrait = fallbackPortrait('Rook');
    expect(validateMedia({ portraits: { rook: portrait } })).toEqual({ portraits: { rook: portrait }, logos: {} });
  });

  it.each([null, undefined, [], 'invalid', 42])('rejects a non-object archive: %j', value => {
    expect(() => validateMedia(value)).toThrow('Media archive must be a JSON object.');
  });

  it.each([null, [], 'invalid', 42])('rejects a non-dictionary portraits field: %j', portraits => {
    expect(() => validateMedia({ portraits })).toThrow('Media portraits must be a dictionary');
  });

  it.each(['', '__proto__', 'constructor', 'prototype'])('rejects unsafe entity ID %j', id => {
    expect(() => validateMedia({ portraits: { [id]: fallbackPortrait('Rook') } })).toThrow('Invalid portrait entity ID.');
  });

  it.each([null, {}, { ...fallbackPortrait('Rook'), eyes: -1 }, { ...fallbackPortrait('Rook'), skinTone: 'red' }])('rejects invalid portrait %j', portrait => {
    expect(() => validateMedia({ portraits: { rook: portrait } })).toThrow('Portrait');
  });
});

describe('Media Gist persistence', () => {
  const gist = { owner: { login: 'Octarines' }, updated_at: 'revision-one', files: {} };
  const reply = (value: unknown) => ({ ok: true, json: async () => value });
  let service: MediaGistService;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn().mockRejectedValue(new Error('Unexpected fetch'));
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({ providers: [MediaGistService] });
    service = TestBed.inject(MediaGistService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('restores saved media access only after verifying its owner independently', async () => {
    localStorage.setItem('necro_pat', 'saved-test-token');
    fetchMock.mockResolvedValueOnce(reply(gist))
      .mockResolvedValueOnce(reply({ login: 'Octarines' }))
      .mockResolvedValueOnce(reply(gist));
    expect(service.unlocked()).toBe(false);
    await service.restore();
    expect(service.unlocked()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer saved-test-token');
    expect(fetchMock.mock.calls.every(([, request]) => !request.method)).toBe(true);
  });

  it('restores media read-only without a saved token', async () => {
    fetchMock.mockResolvedValueOnce(reply(gist));
    await service.restore();
    expect(service.loaded()).toBe(true); expect(service.unlocked()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps media locked when the saved token does not own its Gist', async () => {
    localStorage.setItem('necro_pat', 'wrong-owner-test-token');
    fetchMock.mockResolvedValueOnce(reply(gist))
      .mockResolvedValueOnce(reply({ login: 'stranger' }))
      .mockResolvedValueOnce(reply(gist));
    await service.restore();
    expect(service.loaded()).toBe(true); expect(service.unlocked()).toBe(false);
    expect(service.error()).toContain('ACCESS DENIED');
  });

  it('loads a missing media file read-only, supplies a fallback, then writes only campaign-media.json as its owner', async () => {
    fetchMock.mockResolvedValueOnce(reply(gist));
    expect(await service.load(DEFAULT_MEDIA_GIST)).toBe(true);
    expect(service.loaded()).toBe(true);
    expect(service.unlocked()).toBe(false);
    expect(service.portraits()).toEqual({});
    expect(service.get('rook', 'Rook', '#639c91')).toEqual(fallbackPortrait('Rook', '#639c91'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
    expect(fetchMock.mock.calls[0][1].method).toBeUndefined();
    expect(await service.savePortrait('rook', fallbackPortrait('Rook'))).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(reply(gist))
      .mockResolvedValueOnce(reply({ login: 'OCTARINES' }))
      .mockResolvedValueOnce(reply(gist))
      .mockResolvedValueOnce(reply(gist))
      .mockResolvedValueOnce(reply({ ...gist, updated_at: 'revision-two' }));
    expect(await service.configure(DEFAULT_MEDIA_GIST, ' test-token ')).toBe(true);
    expect(service.unlocked()).toBe(true);
    const portrait = fallbackPortrait('Saved Rook');
    expect(await service.savePortrait('rook', portrait)).toBe(true);
    expect(service.get('rook', 'Rook')).toEqual(portrait);
    expect(service.busy()).toBe(false);
    expect(service.error()).toBe('');
    expect(fetchMock).toHaveBeenCalledTimes(6);
    const [url, request] = fetchMock.mock.calls[5];
    expect(url).toBe(`https://api.github.com/gists/${DEFAULT_MEDIA_GIST}`);
    expect(request.method).toBe('PATCH');
    expect(request.headers.Authorization).toBe('Bearer test-token');
    const body = JSON.parse(request.body);
    expect(Object.keys(body.files)).toEqual([MEDIA_FILE]);
    expect(JSON.parse(body.files[MEDIA_FILE].content)).toEqual({ portraits: { rook: portrait }, logos: {} });
  });

  it('rejects a non-owner token and prevents subsequent writes', async () => {
    fetchMock.mockResolvedValueOnce(reply(gist))
      .mockResolvedValueOnce(reply({ login: 'stranger' }))
      .mockResolvedValueOnce(reply(gist));
    expect(await service.configure(DEFAULT_MEDIA_GIST, 'test-token')).toBe(false);
    expect(service.error()).toContain('ACCESS DENIED');
    expect(service.loaded()).toBe(true);
    expect(service.unlocked()).toBe(false);
    expect(service.busy()).toBe(false);
    expect(await service.savePortrait('rook', fallbackPortrait('Rook'))).toBe(false);
    expect(await service.clear()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.every(([, request]) => request.method !== 'PATCH')).toBe(true);
  });

  const portrait = fallbackPortrait('Rook');
  const logo = fallbackLogo('Iron Choir');
  const archive = (value: unknown) => ({ ...gist, files: { [MEDIA_FILE]: { content: JSON.stringify(value), truncated: false } } });

  async function unlock(value: unknown = { portraits: { rook: portrait }, logos: { iron: logo } }): Promise<void> {
    fetchMock.mockResolvedValueOnce(reply(archive(value))).mockResolvedValueOnce(reply({ login: 'Octarines' })).mockResolvedValueOnce(reply(gist));
    expect(await service.configure(DEFAULT_MEDIA_GIST, 'test-token')).toBe(true);
  }

  function writeReply(): void {
    const current = archive({ portraits: service.portraits(), logos: service.logos() });
    fetchMock.mockResolvedValueOnce(reply(current)).mockResolvedValueOnce(reply(gist));
  }

  function lastArchive(): unknown {
    const request = fetchMock.mock.calls.at(-1)![1];
    return JSON.parse(JSON.parse(request.body).files[MEDIA_FILE].content);
  }

  it('preserves both media dictionaries when saving either kind, then clears both', async () => {
    await unlock();
    expect(service.logos()).toEqual({ iron: logo }); expect(service.getLogo('iron', 'Other')).toEqual(logo);
    expect(service.getLogo('missing', 'New Gang', '#123456')).toEqual(fallbackLogo('New Gang', '#123456'));
    expect(service.getLogo('__proto__', 'New Gang')).toEqual(fallbackLogo('New Gang'));
    writeReply(); const secondLogo = fallbackLogo('Wire Saints');
    expect(await service.saveLogo('wire', secondLogo)).toBe(true);
    expect(lastArchive()).toEqual({ portraits: { rook: portrait }, logos: { iron: logo, wire: secondLogo } });
    expect(service.getLogo('wire', 'Other')).toEqual(secondLogo);
    writeReply(); const secondPortrait = fallbackPortrait('Mara');
    expect(await service.savePortrait('mara', secondPortrait)).toBe(true);
    expect(lastArchive()).toEqual({ portraits: { rook: portrait, mara: secondPortrait }, logos: { iron: logo, wire: secondLogo } });
    writeReply(); expect(await service.clear()).toBe(true);
    expect(lastArchive()).toEqual({ portraits: {}, logos: {} }); expect(service.portraits()).toEqual({}); expect(service.logos()).toEqual({});
  });

  it('loads legacy and logo-only archives independently and clears stale state on failed reload', async () => {
    fetchMock.mockResolvedValueOnce(reply(archive({ portraits: { rook: portrait } })));
    expect(await service.load()).toBe(true); expect(service.portraits()).toEqual({ rook: portrait }); expect(service.logos()).toEqual({});
    fetchMock.mockResolvedValueOnce(reply(archive({ logos: { iron: logo } })));
    expect(await service.load()).toBe(true); expect(service.portraits()).toEqual({}); expect(service.logos()).toEqual({ iron: logo });
    fetchMock.mockRejectedValueOnce(new Error('Read failed'));
    expect(await service.load()).toBe(false); expect(service.portraits()).toEqual({}); expect(service.logos()).toEqual({}); expect(service.loaded()).toBe(false);
  });

  it('rejects locked, busy, invalid and unsafe logo saves without any network request', async () => {
    expect(await service.saveLogo('iron', logo)).toBe(false); expect(fetchMock).not.toHaveBeenCalled();
    await unlock(); const calls = fetchMock.mock.calls.length;
    expect(await service.saveLogo('iron', { ...logo, symbol: -1 })).toBe(false); expect(service.error()).toContain('Logo symbol');
    expect(await service.saveLogo('__proto__', logo)).toBe(false); expect(service.error()).toContain('Invalid logo entity ID');
    service.busy.set(true); expect(await service.saveLogo('iron', logo)).toBe(false); service.busy.set(false);
    expect(fetchMock).toHaveBeenCalledTimes(calls); expect(service.logos()).toEqual({ iron: logo });
  });

  it('retains both dictionaries when a logo write fails', async () => {
    await unlock(); fetchMock.mockRejectedValueOnce(new Error('Media write failed'));
    expect(await service.saveLogo('new', fallbackLogo('New'))).toBe(false);
    expect(service.error()).toContain('Media write failed'); expect(service.busy()).toBe(false);
    expect(service.logos()).toEqual({ iron: logo }); expect(service.portraits()).toEqual({ rook: portrait });
  });
  it('preserves and adopts another player\'s new portrait while saving a logo', async () => {
    await unlock();
    const remotePortrait = fallbackPortrait('Remote Mara');
    fetchMock.mockResolvedValueOnce(reply(archive({ portraits: { rook: portrait, mara: remotePortrait }, logos: { iron: logo } }))).mockResolvedValueOnce(reply(gist));
    const localLogo = fallbackLogo('Local Wire');
    expect(await service.saveLogo('wire', localLogo)).toBe(true);
    expect(lastArchive()).toEqual({ portraits: { rook: portrait, mara: remotePortrait }, logos: { iron: logo, wire: localLogo } });
    expect(service.get('mara', 'Other')).toEqual(remotePortrait);
  });
});