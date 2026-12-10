import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TERRITORY_ICONS, TerritoryIconId } from '../../models/territory-icon.model';
import { TerritoryIcon } from './territory-icon';

const iconIds: readonly TerritoryIconId[] = [...TERRITORY_ICONS.map(icon => icon.id), 'church', 'store'];

function renderIcon(icon: TerritoryIconId) {
  const fixture = TestBed.createComponent(TerritoryIcon);
  fixture.componentRef.setInput('type', 'Unknown territory');
  fixture.componentRef.setInput('icon', icon);
  fixture.detectChanges();
  return fixture;
}

function svgStructure(element: HTMLElement): string {
  const svgs = element.querySelectorAll('svg');
  expect(svgs).toHaveLength(1);
  const svg = svgs[0];
  expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
  expect(svg.querySelector('path, rect, circle, line, polyline, polygon, ellipse')).not.toBeNull();
  return svg.innerHTML;
}

describe('Territory icon', () => {
  it.each(iconIds)('renders an SVG pictogram for %s', icon => {
    const fixture = renderIcon(icon);
    svgStructure(fixture.nativeElement);
    expect(fixture.nativeElement.getAttribute('aria-hidden')).toBe('true');
  });

  it('uses a unique SVG structure for every catalog entry and legacy alias', () => {
    const structures = iconIds.map(icon => {
      const fixture = renderIcon(icon);
      const structure = svgStructure(fixture.nativeElement);
      fixture.destroy();
      return structure;
    });
    expect(new Set(structures).size).toBe(iconIds.length);
  });

  it('prefers an explicit icon, preserves it across type renames, and restores fallback when cleared', () => {
    const fixture = renderIcon('bones');
    const explicitStructure = svgStructure(fixture.nativeElement);
    fixture.componentRef.setInput('type', 'Industrial / Slag');
    fixture.componentRef.setInput('types', ['Industrial / Slag']);
    fixture.detectChanges();
    expect(fixture.componentInstance.symbol().icon).toBe('factory');
    expect(svgStructure(fixture.nativeElement)).toBe(explicitStructure);

    fixture.componentRef.setInput('type', 'Water Purifier');
    fixture.componentRef.setInput('types', ['Water Purifier']);
    fixture.detectChanges();
    expect(fixture.componentInstance.symbol().icon).toBe('droplets');
    expect(svgStructure(fixture.nativeElement)).toBe(explicitStructure);

    fixture.componentRef.setInput('icon', undefined);
    fixture.detectChanges();
    const fallback = renderIcon('droplets');
    expect(svgStructure(fixture.nativeElement)).toBe(svgStructure(fallback.nativeElement));
  });

  it.each([
    ['Industrial / Slag', 'factory'],
    ['Chem Lab', 'flask'],
    ['Water Purifier', 'droplets'],
    ['Vox Relay', 'radio'],
    ['Trade Market', 'store'],
    ['Settlement', 'houses'],
    ['Transit Junction', 'route'],
    ['Chapel', 'church'],
    ['Generatorium', 'zap'],
    ['Mine Workings', 'pickaxe'],
    ['Unknown territory', 'landmark']
  ] as const)('preserves the inferred %s fallback', (type, icon) => {
    const fixture = TestBed.createComponent(TerritoryIcon);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('types', [type]);
    fixture.detectChanges();
    const explicit = renderIcon(icon);
    expect(svgStructure(fixture.nativeElement)).toBe(svgStructure(explicit.nativeElement));
  });
});