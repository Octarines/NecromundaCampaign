export const XP_THRESHOLDS = [1, 4, 7, 10, 13, 19, 25, 31, 37, 49, 61, 73, 85, 97, 109, 121, 133, 157, 181, 205, 229] as const;

export function fighterRank(currentXp: number): { title: string; targetXp: number | null } {
  if (!Number.isSafeInteger(currentXp) || currentXp < 0) return { title: '', targetXp: null };
  const ranks = [
    { minimum: 229, title: 'Legend of the Underhive' },
    { minimum: 133, title: 'Gang Legend' },
    { minimum: 85, title: 'Gang Hero' },
    { minimum: 37, title: 'Gang Exemplar' },
    { minimum: 13, title: 'Gang Member' },
    { minimum: 1, title: 'Rookie' }
  ];
  return { title: ranks.find(rank => currentXp >= rank.minimum)?.title ?? 'Unranked', targetXp: XP_THRESHOLDS.find(threshold => threshold > currentXp) ?? null };
}