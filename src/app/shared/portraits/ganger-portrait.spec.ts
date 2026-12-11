import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { fallbackPortrait, PORTRAIT_OPTIONS, PORTRAIT_SLOTS, PortraitConfig } from '../../models/portrait.model';
import { buildPortraitLayers, GangerPortraitComponent, pixelPattern, pixelRect, shadeColor } from './ganger-portrait';

const plain: PortraitConfig = {
  baseHead: 0, eyes: 0, mouth: 0, hair: 0, headgear: 0, scar: 0, outfit: 0, bgStyle: 0,
  skinTone: '#c58b65', hairColor: '#655044', accentColor: '#e5b35d'
};

describe('Portrait pixel geometry', () => {
  it.each(PORTRAIT_OPTIONS.mouth.slice(7).map((name, index) => ({ name, index: index + 7 })))('colors $name with the selected hair color without mutating the portrait', ({ index }) => {
    const config = Object.freeze({ ...plain, mouth: index, hairColor: '#123456' });
    const pixels = buildPortraitLayers(config).find(layer => layer.name === 'mouth')!.pixels;
    expect(pixels.some(pixel => pixel.fill === '#123456')).toBe(true);
    expect(pixels).not.toEqual(buildPortraitLayers({ ...config, hairColor: '#abcdef' }).find(layer => layer.name === 'mouth')!.pixels);
    expect(config.hairColor).toBe('#123456');
  });

  it.each([1, 5])('keeps the hood opening clear of headgear pixels for saved headgear %s', headgear => {
    const saved = Object.freeze({ ...plain, headgear });
    const layers = buildPortraitLayers(saved);
    const hood = layers.find(layer => layer.name === 'headgear')!.pixels;
    for (const [left, top] of [[25, 29], [39, 29], [31, 35], [30, 41]]) {
      expect(hood.some(pixel => left >= pixel.x && left < pixel.x + pixel.width && top >= pixel.y && top < pixel.y + pixel.height)).toBe(false);
    }
    expect(saved).toEqual({ ...plain, headgear });
  });

  it('contains native odd-coordinate one-pixel details rather than doubled 32px geometry', () => {
    const layers = buildPortraitLayers({ ...plain, scar: 3, eyes: 2, hair: 5, headgear: 2 });
    for (const name of ['head', 'scar', 'eyes', 'mouth', 'hair', 'headgear']) {
      const pixels = layers.find(layer => layer.name === name)!.pixels;
      expect(pixels.some(pixel => (pixel.x % 2 !== 0 || pixel.y % 2 !== 0) && (pixel.width === 1 || pixel.height === 1))).toBe(true);
    }
    expect(layers.flatMap(layer => layer.pixels).some(pixel => pixel.x + pixel.width > 32)).toBe(true);
    expect(layers.flatMap(layer => layer.pixels).some(pixel => pixel.y + pixel.height > 32)).toBe(true);
  });

  it.each(PORTRAIT_SLOTS)('draws all %s options distinctly on an integer 64x64 grid in layer order', slot => {
    const designs = PORTRAIT_OPTIONS[slot].map((_, index) => {
      const layers = buildPortraitLayers({ ...plain, [slot]: index });
      expect(layers.map(layer => layer.name)).toEqual(['backdrop', 'outfit', 'head', 'scar', 'eyes', 'mouth', 'hair', 'headgear']);
      for (const pixel of layers.flatMap(layer => layer.pixels)) {
        expect([pixel.x, pixel.y, pixel.width, pixel.height].every(Number.isInteger)).toBe(true);
        expect(pixel.x).toBeGreaterThanOrEqual(0);
        expect(pixel.y).toBeGreaterThanOrEqual(0);
        expect(pixel.width).toBeGreaterThan(0);
        expect(pixel.height).toBeGreaterThan(0);
        expect(pixel.x + pixel.width).toBeLessThanOrEqual(64);
        expect(pixel.y + pixel.height).toBeLessThanOrEqual(64);
        expect(pixel.fill).toMatch(/^#[a-f\d]{6}$/i);
      }
      return JSON.stringify(layers);
    });
    expect(new Set(designs).size).toBe(PORTRAIT_OPTIONS[slot].length);
  });

  it('merges pixel runs, clamps shading, and rejects invalid geometry', () => {
    expect(pixelPattern(['.AA.', 'A..A'], 2, 3, { A: '#123456' })).toEqual([
      pixelRect(3, 3, 2, 1, '#123456'), pixelRect(2, 4, 1, 1, '#123456'), pixelRect(5, 4, 1, 1, '#123456')
    ]);
    expect(shadeColor('#ff0010', 30)).toBe('#ff1e2e');
    expect(shadeColor('#ff0010', -30)).toBe('#e10000');
    expect(() => pixelRect(0.5, 0, 1, 1, '#123456')).toThrow(RangeError);
    expect(() => pixelRect(63, 0, 2, 1, '#123456')).toThrow(RangeError);
    expect(() => pixelPattern(['X'], 0, 0, {})).toThrow('symbol');
    expect(() => shadeColor('red', 0)).toThrow();
  });
});

describe('GangerPortraitComponent', () => {
  it('prefers a portrait URL over generated art and restores generated art when cleared or unavailable', () => {
    const fixture = TestBed.createComponent(GangerPortraitComponent);
    fixture.componentRef.setInput('name', 'Mara');
    fixture.componentRef.setInput('config', plain);
    fixture.componentRef.setInput('portraitUrl', ' https://example.com/mara.png ');
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('https://example.com/mara.png');
    expect(image.alt).toBe('Mara portrait');
    expect(fixture.nativeElement.querySelector('svg')).toBeNull();
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('svg')).not.toBeNull();
    fixture.componentRef.setInput('portraitUrl', 'https://example.com/new.png');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).not.toBeNull();
    fixture.componentRef.setInput('portraitUrl', '');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('svg')).not.toBeNull();
  });
  it.each(['javascript:alert(1)', 'data:image/png;base64,abc', 'not-a-url'])('rejects unsafe or invalid portrait URL %s', portraitUrl => {
    const fixture = TestBed.createComponent(GangerPortraitComponent);
    fixture.componentRef.setInput('portraitUrl', portraitUrl);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('svg')).not.toBeNull();
  });
  it('renders accessible crisp SVG layers and reacts to fallback inputs', () => {
    const fixture = TestBed.createComponent(GangerPortraitComponent);
    fixture.componentRef.setInput('name', 'Mara');
    fixture.componentRef.setInput('accentColor', '#aabbcc');
    fixture.detectChanges();
    expect(fixture.componentInstance.resolvedConfig()).toEqual(fallbackPortrait('Mara', '#aabbcc'));
    const svg = fixture.nativeElement.querySelector('svg') as SVGSVGElement;
    expect(svg.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(svg.getAttribute('shape-rendering')).toBe('crispEdges');
    expect(svg.getAttribute('aria-label')).toBe('Mara portrait');
    expect(svg.querySelectorAll('g[data-layer]')).toHaveLength(8);
    expect(svg.querySelectorAll('rect').length).toBeGreaterThan(100);
    expect(svg.querySelector('path, image, circle')).toBeNull();
    fixture.componentRef.setInput('config', plain);
    fixture.detectChanges();
    expect(fixture.componentInstance.resolvedConfig()).toBe(plain);
    fixture.componentRef.setInput('config', undefined);
    fixture.detectChanges();
    expect(fixture.componentInstance.resolvedConfig()).toEqual(fallbackPortrait('Mara', '#aabbcc'));
  });
});