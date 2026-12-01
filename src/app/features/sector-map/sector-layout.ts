export interface SectorPosition {
  id: string;
  index: number;
  x: number;
  y: number;
  coordinate: string;
}

export function sectorLayout(territories: readonly { id: string }[]) {
  const width = 480;
  const nodes: SectorPosition[] = territories.map((territory, index) => {
    const row = Math.floor(index / 3);
    const column = row % 2 ? 2 - index % 3 : index % 3;
    return {
      id: territory.id, index, x: 80 + column * 160,
      y: 90 + row * 170 + (column === 1 ? 30 : 0),
      coordinate: `${String.fromCharCode(65 + column)}-${String(row + 1).padStart(2, '0')}`
    };
  });
  const height = Math.max(510, Math.ceil(nodes.length / 3) * 170 + 70);
  const lines = nodes.flatMap((node, index) => {
    const targets = [nodes[index + 1], nodes[index + 3]].filter((target): target is SectorPosition => !!target);
    return targets.map(target => ({ id: `${node.id}:${target.id}`, from: node, to: target }));
  });
  return { width, height, nodes, lines };
}