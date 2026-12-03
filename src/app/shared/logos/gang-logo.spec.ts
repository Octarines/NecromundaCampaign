import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { fallbackLogo, GangLogoSlot, LOGO_OPTIONS } from '../../models/gang-logo.model';
import { buildLogoLayers, GangLogoComponent } from './gang-logo';

describe('Gang logo pixel art', () => {
  it.each(Object.keys(LOGO_OPTIONS) as GangLogoSlot[])('draws every %s choice distinctly using native 64x64 integer pixels', slot => {
    const designs = LOGO_OPTIONS[slot].map((_, index) => {
      const layers = buildLogoLayers({ ...fallbackLogo('Iron Choir'), [slot]: index });
      expect(layers.map(layer => layer.name)).toEqual(['backdrop', 'frame', 'secondary', 'symbol', 'ornament']);
      for (const pixel of layers.flatMap(layer => layer.pixels)) {
        expect([pixel.x, pixel.y, pixel.width, pixel.height].every(Number.isInteger)).toBe(true);
        expect(pixel.x).toBeGreaterThanOrEqual(0); expect(pixel.y).toBeGreaterThanOrEqual(0);
        expect(pixel.width).toBeGreaterThan(0); expect(pixel.height).toBeGreaterThan(0);
        expect(pixel.x + pixel.width).toBeLessThanOrEqual(64); expect(pixel.y + pixel.height).toBeLessThanOrEqual(64);
        expect(pixel.fill).toMatch(/^#[a-f\d]{6}$/i);
      }
      return JSON.stringify(layers);
    });
    expect(new Set(designs).size).toBe(LOGO_OPTIONS[slot].length);
  });

  it('keeps symbols separate from portraits and responds to all three colors', () => {
    const config = fallbackLogo('Iron Choir');
    for (const key of ['primaryColor', 'accentColor', 'backgroundColor'] as const) {
      expect(buildLogoLayers({ ...config, [key]: '#123456' })).not.toEqual(buildLogoLayers(config));
    }
    expect(() => buildLogoLayers({ ...config, symbol: -1 })).toThrow('Logo symbol');
  });

  it('renders accessible crisp rectangle layers and reacts to fallback inputs', () => {
    const fixture = TestBed.createComponent(GangLogoComponent);
    fixture.componentRef.setInput('name', 'Iron Choir'); fixture.componentRef.setInput('accentColor', '#aabbcc'); fixture.detectChanges();
    expect(fixture.componentInstance.resolvedConfig()).toEqual(fallbackLogo('Iron Choir', '#aabbcc'));
    const svg = fixture.nativeElement.querySelector('svg') as SVGSVGElement;
    expect(svg.getAttribute('viewBox')).toBe('0 0 64 64'); expect(svg.getAttribute('shape-rendering')).toBe('crispEdges');
    expect(svg.getAttribute('aria-label')).toBe('Iron Choir gang insignia'); expect(svg.querySelectorAll('g[data-layer]')).toHaveLength(5);
    expect(svg.querySelector('path, image, circle')).toBeNull(); expect(svg.querySelectorAll('rect').length).toBeGreaterThan(100);
    const config = fallbackLogo('Other'); fixture.componentRef.setInput('config', config); fixture.detectChanges();
    expect(fixture.componentInstance.resolvedConfig()).toBe(config);
    fixture.componentRef.setInput('config', undefined); fixture.componentRef.setInput('name', 'Wire Saints'); fixture.detectChanges();
    expect(fixture.componentInstance.resolvedConfig()).toEqual(fallbackLogo('Wire Saints', '#aabbcc'));
  });
});