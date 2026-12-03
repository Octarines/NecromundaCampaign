import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoreEngineService, LoreInput, readAiSettings } from './lore-engine.service';

const input: LoreInput = { cycleLabel: 'Cycle 1', date: '2026-12-02', gangNames: ['Ash Brethren'], notes: 'A patrol entered the sump.', mvpFighterName: '' };
const draft = { headline: 'Sump patrol', subhead: 'Cycle 1 report', body: 'A patrol entered the sump.' };

describe('Narrative providers', () => {
  let service: LoreEngineService;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear(); service = new LoreEngineService();
    fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  function gemini(): void {
    localStorage.setItem('necro_ai_provider', 'gemini');
    localStorage.setItem('necro_ai_gemini_key', 'gemini-test-key');
  }
  function reply(value: unknown): void { fetchMock.mockResolvedValue({ ok: true, json: async () => value }); }

  it('uses category-specific offline drafts and AI editorial instructions', async () => {
    const rumour: LoreInput = { ...input, type: 'hive-rumour', gangNames: [], notes: 'Officials deny stealing the corpse starch.' };
    expect(service.synthesize(rumour)).toMatchObject({ headline: 'Unverified Hive-Intercept: Cycle 1', body: rumour.notes });
    expect(service.prompt(rumour)).toContain('tongue-in-cheek news story or propaganda bulletin');
    expect(service.prompt(rumour)).toContain('unverified, not established facts');
    expect(service.prompt(input)).toContain('after-action account');
    expect(() => service.synthesize({ ...rumour, notes: '' })).toThrow('intercept notes');
    await expect(service.generate({ ...rumour, notes: '' })).rejects.toThrow('intercept notes');
  });

  it('keeps existing OpenAI settings and request format working', async () => {
    localStorage.setItem('necro_ai_key', 'openai-test-key');
    reply({ choices: [{ message: { content: JSON.stringify(draft) } }] });
    expect(await service.generate(input)).toEqual(draft);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(request.headers.Authorization).toBe('Bearer openai-test-key');
    expect(request.headers['x-goog-api-key']).toBeUndefined();
    expect(JSON.parse(request.body)).toMatchObject({ model: 'gpt-4o-mini', response_format: { type: 'json_object' } });
    expect(request.redirect).toBe('error'); expect(request.credentials).toBe('omit');
  });

  it('uses native Gemini authentication, JSON output and response parts', async () => {
    gemini();
    reply({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'private reasoning', thought: true }, { text: JSON.stringify(draft) }] } }] });
    expect(await service.generate(input)).toEqual(draft);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
    expect(url).not.toContain('test-key');
    expect(request.headers['x-goog-api-key']).toBe('gemini-test-key'); expect(request.headers.Authorization).toBeUndefined();
    expect(JSON.parse(request.body)).toEqual({ contents: [{ role: 'user', parts: [{ text: service.prompt(input) }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } });
  });

  it('supports saved custom Gemini models and base URLs', async () => {
    gemini(); localStorage.setItem('necro_ai_gemini_model', 'gemini-custom'); localStorage.setItem('necro_ai_gemini_endpoint', 'https://example.test/v1/');
    reply({ candidates: [{ content: { parts: [{ text: JSON.stringify(draft) }] } }] });
    await service.generate(input);
    expect(fetchMock.mock.calls[0][0]).toBe('https://example.test/v1/models/gemini-custom:generateContent');
  });

  it('never uses an OpenAI key as a Gemini key', async () => {
    localStorage.setItem('necro_ai_key', 'openai-test-key'); localStorage.setItem('necro_ai_provider', 'gemini');
    expect(readAiSettings('gemini').key).toBe('');
    await expect(service.generate(input)).rejects.toThrow('API key'); expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([{ promptFeedback: { blockReason: 'SAFETY' } }, { candidates: [] }, { candidates: [{ finishReason: 'MAX_TOKENS' }] }, { candidates: [{ content: { parts: [] } }] }])('rejects blocked, incomplete or empty Gemini output %j', async envelope => {
    gemini(); reply(envelope); await expect(service.generate(input)).rejects.toThrow();
  });

  it.each(['not-json', JSON.stringify({ ...draft, body: '' }), JSON.stringify({ ...draft, headline: 'x'.repeat(201) })])('validates Gemini dispatch text %s', async text => {
    gemini(); reply({ candidates: [{ content: { parts: [{ text }] } }] });
    await expect(service.generate(input)).rejects.toThrow('retained');
  });

  it.each(['http://example.test', 'https://user:password@example.test', 'https://example.test/#fragment', 'https://example.test/?key=unsafe'])('rejects unsafe Gemini URLs before sending credentials: %s', async endpoint => {
    gemini(); localStorage.setItem('necro_ai_gemini_endpoint', endpoint);
    await expect(service.generate(input)).rejects.toThrow(); expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retains notes on HTTP errors and keeps offline synthesis key-free', async () => {
    gemini(); fetchMock.mockResolvedValue({ ok: false, status: 429 });
    await expect(service.generate(input)).rejects.toThrow('retained');
    expect(service.synthesize(input).body).toBe(input.notes);
    await expect(service.generate({ ...input, notes: ' ' })).rejects.toThrow('battle notes');
  });

  it('aborts stalled provider requests after 25 seconds', async () => {
    vi.useFakeTimers(); gemini();
    fetchMock.mockImplementation((_url, request) => new Promise((_resolve, reject) => request.signal.addEventListener('abort', () => reject(new Error('aborted')))));
    const result = expect(service.generate(input)).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(25000); await result;
  });
});