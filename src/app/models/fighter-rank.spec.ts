import { describe, expect, it } from 'vitest';
import { fighterRank, XP_THRESHOLDS } from './fighter-rank';

describe('Fighter XP progression', () => {
  it('uses the lowest XP in the next reference row at every boundary', () => {
    expect(fighterRank(0)).toEqual({ title: 'Unranked', targetXp: 1 });
    for (const [index, threshold] of XP_THRESHOLDS.entries()) {
      expect(fighterRank(threshold - 1).targetXp).toBe(threshold);
      expect(fighterRank(threshold).targetXp).toBe(XP_THRESHOLDS[index + 1] ?? null);
    }
  });
  it.each([
    [1, 'Rookie'], [12, 'Rookie'], [13, 'Gang Member'], [36, 'Gang Member'],
    [37, 'Gang Exemplar'], [84, 'Gang Exemplar'], [85, 'Gang Hero'], [132, 'Gang Hero'],
    [133, 'Gang Legend'], [228, 'Gang Legend'], [229, 'Legend of the Underhive'], [1000, 'Legend of the Underhive']
  ])('gives %i XP the title %s', (xp, title) => { expect(fighterRank(xp).title).toBe(title); });
  it('does not invent a next target above the final rank or for invalid XP', () => {
    expect(fighterRank(229).targetXp).toBeNull();
    for (const xp of [-1, 1.5, NaN, Infinity]) expect(fighterRank(xp)).toEqual({ title: '', targetXp: null });
  });
});