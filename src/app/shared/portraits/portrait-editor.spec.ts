import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fallbackPortrait, PORTRAIT_OPTIONS, PORTRAIT_STYLES, validatePortrait } from '../../models/portrait.model';
import { PortraitEditorComponent } from './portrait-editor';

describe('PortraitEditorComponent', () => {
  let fixture: ComponentFixture<PortraitEditorComponent>;
  let editor: PortraitEditorComponent;

  beforeEach(() => {
    fixture = TestBed.createComponent(PortraitEditorComponent);
    editor = fixture.componentInstance;
    fixture.componentRef.setInput('config', { ...fallbackPortrait('Mara'), baseHead: 0 });
    fixture.componentRef.setInput('name', 'Mara');
    fixture.detectChanges();
  });

  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it.each(PORTRAIT_STYLES)('applies the $name style through the selector without changing head shape or skin', style => {
    const original = editor.config();
    const changed = vi.fn();
    editor.config.subscribe(changed);
    const select = fixture.nativeElement.querySelector('select[aria-label="Gang style"]') as HTMLSelectElement;
    select.value = style.name;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(editor.config()).toEqual({ ...original, ...style.config });
    expect(editor.config().baseHead).toBe(original.baseHead);
    expect(editor.config().skinTone).toBe(original.skinTone);
    expect(changed).toHaveBeenCalledWith(editor.config());
    expect(select.value).toBe('');
    expect(fixture.nativeElement.querySelector('output[aria-label="Outfit"]').textContent).toBe(PORTRAIT_OPTIONS.outfit[style.config.outfit]);
    editor.step('headgear', 1);
    expect(editor.config().headgear).toBe((style.config.headgear + 1) % PORTRAIT_OPTIONS.headgear.length);
  });

  it('ignores unknown style names without changing the portrait', () => {
    const original = editor.config();
    editor.applyStyle('unknown');
    expect(editor.config()).toBe(original);
  });

  it('exposes eight wrapping steppers and emits immutable config changes', () => {
    const original = editor.config();
    const changed = vi.fn();
    editor.config.subscribe(changed);
    expect(fixture.nativeElement.querySelectorAll('.stepper')).toHaveLength(8);
    fixture.nativeElement.querySelector('button[aria-label="Previous Head"]').click();
    fixture.detectChanges();
    expect(editor.config().baseHead).toBe(PORTRAIT_OPTIONS.baseHead.length - 1);
    expect(original.baseHead).toBe(0);
    expect(changed).toHaveBeenCalledWith(editor.config());
    editor.step('baseHead', 1);
    expect(editor.config().baseHead).toBe(0);
    editor.setColor('skinTone', '#123456');
    expect(editor.config().skinTone).toBe('#123456');
    editor.setColor('skinTone', 'red');
    expect(editor.config().skinTone).toBe('#123456');
    expect(editor.error()).toContain('skinTone');
  });

  it('randomizes valid portraits and respects disabled state in DOM and handlers', async () => {
    const original = editor.config();
    editor.randomize();
    expect(validatePortrait(editor.config())).toEqual(editor.config());
    expect(editor.config()).not.toEqual(original);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const locked = editor.config();
    expect((fixture.nativeElement.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    for (const button of fixture.nativeElement.querySelectorAll('button')) expect(button.matches(':disabled')).toBe(true);
    expect(fixture.nativeElement.querySelector('select').matches(':disabled')).toBe(true);
    editor.applyStyle('Cawdor');
    editor.step('eyes', 1);
    editor.setColor('accentColor', '#123456');
    editor.randomize();
    await editor.downloadPng();
    expect(editor.config()).toBe(locked);
    expect(editor.exporting()).toBe(false);
  });

  function mockExport(failDecode = false): { createUrl: ReturnType<typeof vi.fn>; revokeUrl: ReturnType<typeof vi.fn>; context: { imageSmoothingEnabled: boolean; drawImage: ReturnType<typeof vi.fn> }; click: ReturnType<typeof vi.spyOn> } {
    const createUrl = vi.fn().mockReturnValueOnce('blob:svg').mockReturnValueOnce('blob:png');
    const revokeUrl = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) { queueMicrotask(() => failDecode ? this.onerror?.() : this.onload?.()); }
    }
    vi.stubGlobal('Image', MockImage);
    const context = { imageSmoothingEnabled: true, drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['png'], { type: 'image/png' })));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    return { createUrl, revokeUrl, context, click };
  }

  it('exports the renderer SVG as a 256px unsmoothed PNG and revokes both URLs', async () => {
    const { createUrl, revokeUrl, context, click } = mockExport();
    await editor.downloadPng();
    expect(editor.error()).toBe('');
    expect(editor.exporting()).toBe(false);
    expect(createUrl.mock.calls[0][0].type).toBe('image/svg+xml;charset=utf-8');
    expect(createUrl.mock.calls[1][0].type).toBe('image/png');
    expect(context.imageSmoothingEnabled).toBe(false);
    expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 256, 256);
    expect(click).toHaveBeenCalledOnce();
    expect(revokeUrl.mock.calls).toEqual([['blob:svg'], ['blob:png']]);
  });

  it('displays image decode failures and still releases the SVG URL', async () => {
    const { revokeUrl, click } = mockExport(true);
    await editor.downloadPng();
    fixture.detectChanges();
    expect(editor.exporting()).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('decode');
    expect(revokeUrl).toHaveBeenCalledWith('blob:svg');
    expect(click).not.toHaveBeenCalled();
  });

  it('displays PNG encoding failures and releases the SVG URL', async () => {
    const { revokeUrl } = mockExport();
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(null));
    await editor.downloadPng();
    expect(editor.error()).toContain('encode');
    expect(editor.exporting()).toBe(false);
    expect(revokeUrl.mock.calls).toEqual([['blob:svg']]);
  });
});