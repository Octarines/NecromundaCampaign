import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fallbackLogo, LOGO_OPTIONS, validateLogo } from '../../models/gang-logo.model';
import { GangLogoEditorComponent } from './gang-logo-editor';

describe('GangLogoEditorComponent', () => {
  let fixture: ComponentFixture<GangLogoEditorComponent>;
  let editor: GangLogoEditorComponent;

  beforeEach(() => {
    fixture = TestBed.createComponent(GangLogoEditorComponent); editor = fixture.componentInstance;
    fixture.componentRef.setInput('config', { ...fallbackLogo('Iron Choir'), frame: 0 });
    fixture.componentRef.setInput('name', 'Iron Choir'); fixture.detectChanges();
  });

  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('exposes five wrapping steppers, three color palettes and immutable model changes', () => {
    const original = editor.config(); const changed = vi.fn(); editor.config.subscribe(changed);
    expect(fixture.nativeElement.querySelectorAll('.stepper')).toHaveLength(5);
    expect(fixture.nativeElement.querySelectorAll('.palette-row')).toHaveLength(3);
    fixture.nativeElement.querySelector('button[aria-label="Previous Shield"]').click(); fixture.detectChanges();
    expect(editor.config().frame).toBe(LOGO_OPTIONS.frame.length - 1); expect(original.frame).toBe(0); expect(changed).toHaveBeenCalledWith(editor.config());
    editor.step('frame', 1); expect(editor.config().frame).toBe(0);
    fixture.nativeElement.querySelector('button[aria-label="Metal #b94f49"]').click();
    expect(editor.config().primaryColor).toBe('#b94f49');
    const input = fixture.nativeElement.querySelector('input[aria-label="Custom Field color"]') as HTMLInputElement;
    input.value = '#123456'; input.dispatchEvent(new Event('input'));
    expect(editor.config().backgroundColor).toBe('#123456');
    editor.setColor('accentColor', 'red'); expect(editor.error()).toContain('accentColor'); expect(editor.config().accentColor).toBe(original.accentColor);
  });

  it('randomizes valid logos and enforces disabled state in handlers and DOM', async () => {
    const original = editor.config();
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(array => { (array as Uint32Array).set([123, 456]); return array; });
    editor.randomize(); expect(validateLogo(editor.config())).toEqual(editor.config()); expect(editor.config()).not.toEqual(original);
    fixture.componentRef.setInput('disabled', true); fixture.detectChanges(); const locked = editor.config();
    expect(fixture.nativeElement.querySelector('fieldset').disabled).toBe(true);
    for (const control of fixture.nativeElement.querySelectorAll('button, input')) expect(control.matches(':disabled')).toBe(true);
    editor.step('symbol', 1); editor.setColor('primaryColor', '#123456'); editor.randomize(); await editor.downloadPng();
    expect(editor.config()).toBe(locked); expect(editor.exporting()).toBe(false);
  });

  function mockExport(failDecode = false) {
    const createUrl = vi.fn().mockReturnValueOnce('blob:svg').mockReturnValueOnce('blob:png'); const revokeUrl = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    class MockImage {
      onload: (() => void) | null = null; onerror: (() => void) | null = null;
      set src(_value: string) { queueMicrotask(() => failDecode ? this.onerror?.() : this.onload?.()); }
    }
    vi.stubGlobal('Image', MockImage);
    const context = { imageSmoothingEnabled: true, drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['png'], { type: 'image/png' })));
    const downloads: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function(this: HTMLAnchorElement) { downloads.push(this.download); });
    return { createUrl, revokeUrl, context, click, downloads };
  }

  it('exports a 256px unsmoothed PNG with a sanitized name and releases URLs', async () => {
    const { createUrl, revokeUrl, context, click, downloads } = mockExport();
    const exporting = editor.downloadPng(); expect(editor.exporting()).toBe(true); await editor.downloadPng(); await exporting;
    expect(editor.error()).toBe(''); expect(editor.exporting()).toBe(false); expect(createUrl).toHaveBeenCalledTimes(2);
    expect(createUrl.mock.calls[0][0].type).toBe('image/svg+xml;charset=utf-8'); expect(createUrl.mock.calls[1][0].type).toBe('image/png');
    expect(context.imageSmoothingEnabled).toBe(false); expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 256, 256);
    expect(click).toHaveBeenCalledOnce(); expect(downloads).toEqual(['Iron-Choir-logo.png']); expect(revokeUrl.mock.calls).toEqual([['blob:svg'], ['blob:png']]);
  });

  it('reports SVG decoding errors and releases its URL', async () => {
    const { revokeUrl, click } = mockExport(true); await editor.downloadPng(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('decode'); expect(editor.exporting()).toBe(false);
    expect(revokeUrl.mock.calls).toEqual([['blob:svg']]); expect(click).not.toHaveBeenCalled();
  });

  it('reports PNG encoding errors and releases its URL', async () => {
    const { revokeUrl, click } = mockExport(); vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(null));
    await editor.downloadPng(); expect(editor.error()).toContain('encode'); expect(editor.exporting()).toBe(false);
    expect(revokeUrl.mock.calls).toEqual([['blob:svg']]); expect(click).not.toHaveBeenCalled();
  });

  it('reports unavailable canvas support without leaking URLs', async () => {
    const { revokeUrl } = mockExport(); vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await editor.downloadPng(); expect(editor.error()).toContain('2D canvas'); expect(editor.exporting()).toBe(false); expect(revokeUrl).toHaveBeenCalledWith('blob:svg');
  });
});