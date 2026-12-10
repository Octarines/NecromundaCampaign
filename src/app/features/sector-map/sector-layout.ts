export interface SectorPosition {
  id: string;
  index: number;
  x: number;
  y: number;
  coordinate: string;
}

interface PositionedTerritory { id: string; position?: { column: number; row: number } }

export function resolvedPositions(territories: readonly PositionedTerritory[]) {
  const occupied = new Set(territories.filter(territory => territory.position).map(territory => `${territory.position!.column}:${territory.position!.row}`));
  let slot = 0;
  return territories.map(territory => {
    if (territory.position) return { ...territory.position };
    while (true) {
      const row = Math.floor(slot / 3) + 1;
      const column = (row % 2 ? slot % 3 : 2 - slot % 3) + 1;
      slot++;
      const key = `${column}:${row}`;
      if (occupied.has(key)) continue;
      occupied.add(key);
      return { column, row };
    }
  });
}

export function pinTerritoryPositions(territories: PositionedTerritory[]): void {
  const positions = resolvedPositions(territories);
  territories.forEach((territory, index) => territory.position ??= positions[index]);
}

export function assignTerritoryPosition(territories: readonly PositionedTerritory[], random = Math.random) {
  const occupied = resolvedPositions(territories);
  const rows = Math.min(1000, Math.max(3, Math.ceil((territories.length + 1) / 3), ...occupied.map(position => position.row)));
  const candidates: { column: number; row: number; distance: number }[] = [];
  for (let row = 1; row <= rows; row++) {
    for (let column = 1; column <= 3; column++) {
      if (occupied.some(position => position.column === column && position.row === row)) continue;
      const distance = occupied.length ? Math.min(...occupied.map(position => ((column - position.column) * 160) ** 2 + ((row - position.row) * 170) ** 2)) : 0;
      candidates.push({ column, row, distance });
    }
  }
  if (!candidates.length) throw new Error('The territory grid is full.');
  const maximum = Math.max(...candidates.map(candidate => candidate.distance));
  const best = candidates.filter(candidate => candidate.distance === maximum);
  const chosen = best[Math.min(best.length - 1, Math.floor(random() * best.length))];
  return { column: chosen.column, row: chosen.row };
}

export function sectorLayout(territories: readonly PositionedTerritory[]) {
  const width = 480;
  const positions = resolvedPositions(territories);
  const nodes: SectorPosition[] = territories.map((territory, index) => {
    const row = positions[index].row - 1;
    const column = positions[index].column - 1;
    return {
      id: territory.id, index, x: 80 + column * 160,
      y: 90 + row * 170 + (column === 1 ? 30 : 0),
      coordinate: `${String.fromCharCode(65 + column)}-${String(row + 1).padStart(2, '0')}`
    };
  });
  const height = Math.max(510, ...positions.map(position => position.row * 170 + 70));
  const lines = nodes.flatMap((node, index) => {
    const targets = [nodes[index + 1], nodes[index + 3]].filter((target): target is SectorPosition => !!target);
    return targets.map(target => ({ id: `${node.id}:${target.id}`, from: node, to: target }));
  });
  return { width, height, nodes, lines };
}