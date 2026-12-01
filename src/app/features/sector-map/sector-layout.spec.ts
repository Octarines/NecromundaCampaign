import { describe, expect, it } from 'vitest';
import { sectorLayout } from './sector-layout';

const territories = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `territory-${index}` }));

describe('Sector schematic layout', () => {
  it.each([0, 1, 2, 3, 4, 10, 100, 1000])('fits %i territories within an expanding plot', count => {
    const layout = sectorLayout(territories(count));
    expect(layout.nodes).toHaveLength(count);
    expect(layout.width).toBeGreaterThanOrEqual(440);
    expect(new Set(layout.nodes.map(node => node.coordinate)).size).toBe(count);
    for (const node of layout.nodes) {
      expect(node.x - 65).toBeGreaterThanOrEqual(0);
      expect(node.x + 65).toBeLessThanOrEqual(layout.width);
      expect(node.y - 20).toBeGreaterThanOrEqual(0);
      expect(node.y + 85).toBeLessThanOrEqual(layout.height);
    }
  });

  it('keeps label columns 160 units apart and rows at least 125 units apart', () => {
    const { nodes } = sectorLayout(territories(100));
    for (const [index, node] of nodes.entries()) {
      for (const other of nodes.slice(index + 1)) {
        const horizontal = Math.abs(node.x - other.x);
        const vertical = Math.abs(node.y - other.y);
        expect(horizontal >= 160 || vertical >= 125).toBe(true);
      }
    }
  });

  it('is deterministic without mutating input and retains positions when appending', () => {
    const records = Object.freeze(territories(8));
    const initial = sectorLayout(records);
    expect(sectorLayout(records)).toEqual(initial);
    expect(sectorLayout([...records, { id: 'new-territory' }]).nodes.slice(0, 8)).toEqual(initial.nodes);
    expect(sectorLayout(records.map(record => ({ ...record, name: 'Renamed' }))).nodes).toEqual(initial.nodes);
  });

  it('connects actual node centers with no duplicate or self links', () => {
    const layout = sectorLayout(territories(35));
    expect(new Set(layout.lines.map(line => line.id)).size).toBe(layout.lines.length);
    for (const line of layout.lines) {
      expect(layout.nodes).toContain(line.from);
      expect(layout.nodes).toContain(line.to);
      expect(line.from.id).not.toBe(line.to.id);
    }
    expect(sectorLayout([]).lines).toEqual([]);
    expect(sectorLayout(territories(1)).lines).toEqual([]);
  });
});