import { describe, expect, it } from 'vitest';
import { assignTerritoryPosition, pinTerritoryPositions, resolvedPositions, sectorLayout } from './sector-layout';

const territories = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `territory-${index}` }));

describe('Sector schematic layout', () => {
  it('uses saved coordinates independently of array order and deletion', () => {
    const records = [{ id: 'one', position: { column: 3, row: 4 } }, { id: 'two', position: { column: 1, row: 2 } }];
    expect(sectorLayout(records).nodes[0]).toMatchObject({ x: 400, y: 600, coordinate: 'C-04' });
    expect(sectorLayout(records.slice().reverse()).nodes[1]).toMatchObject({ x: 400, y: 600, coordinate: 'C-04' });
    expect(sectorLayout(records.slice(1)).nodes[0].coordinate).toBe('A-02');
  });
  it('pins legacy positions and reserves explicitly saved slots', () => {
    const records = [{ id: 'legacy' }, { id: 'saved', position: { column: 1, row: 1 } }, { id: 'another' }];
    expect(resolvedPositions(records)).toEqual([{ column: 2, row: 1 }, { column: 1, row: 1 }, { column: 3, row: 1 }]);
    pinTerritoryPositions(records);
    expect(resolvedPositions(records.slice(1))).toEqual([{ column: 1, row: 1 }, { column: 3, row: 1 }]);
  });
  it('randomizes ties while favoring the farthest open slots', () => {
    expect(assignTerritoryPosition([], () => 0)).toEqual({ column: 1, row: 1 });
    expect(assignTerritoryPosition([], () => .999)).toEqual({ column: 3, row: 3 });
    const records = [{ id: 'center', position: { column: 2, row: 2 } }];
    expect(assignTerritoryPosition(records, () => 0)).toEqual({ column: 1, row: 1 });
    expect(assignTerritoryPosition(records, () => .999)).toEqual({ column: 3, row: 3 });
  });
  it('fills free slots without overlaps and expands when full', () => {
    const records: { id: string; position: { column: number; row: number } }[] = [];
    for (let index = 0; index < 30; index++) records.push({ id: String(index), position: assignTerritoryPosition(records, () => .5) });
    expect(new Set(records.map(record => `${record.position.column}:${record.position.row}`)).size).toBe(30);
    expect(Math.max(...records.map(record => record.position.row))).toBe(10);
  });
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