import { describe, expect, it } from 'vitest';
import { mergeChanges } from './three-way-merge';

describe('Three-way save merge', () => {
  const base = { gangs: [{ id: 'gang', credits: 10, members: [{ id: 'ash', notes: '', kills: 0 }, { id: 'rook', notes: '', kills: 0 }] }] };
  it('merges different fighters and different fields of the same fighter', () => {
    const local = structuredClone(base); const remote = structuredClone(base);
    local.gangs[0].members[0].notes = 'Local note';
    remote.gangs[0].members[0].kills = 2;
    remote.gangs[0].members[1].notes = 'Remote note';
    expect(mergeChanges(base, local, remote)).toMatchObject({ gangs: [{ members: [{ notes: 'Local note', kills: 2 }, { notes: 'Remote note' }] }] });
    expect(base.gangs[0].members[0].notes).toBe('');
  });
  it('retains additions and deletions without resurrecting untouched records', () => {
    const local = structuredClone(base); const remote = structuredClone(base);
    local.gangs[0].members.push({ id: 'new', notes: '', kills: 0 });
    remote.gangs[0].members.shift();
    expect(mergeChanges(base, local, remote)).toMatchObject({ gangs: [{ members: [{ id: 'rook' }, { id: 'new' }] }] });
  });
  it('rejects competing field changes and edit-versus-delete conflicts', () => {
    const local = structuredClone(base); const remote = structuredClone(base);
    local.gangs[0].members[0].notes = 'Local'; remote.gangs[0].members[0].notes = 'Remote';
    expect(() => mergeChanges(base, local, remote)).toThrow('gangs[gang].members[ash].notes');
    remote.gangs[0].members.shift();
    expect(() => mergeChanges(base, local, remote)).toThrow('Save conflict');
  });
  it('merges dictionaries and rejects competing non-ID array edits', () => {
    expect(mergeChanges({ portraits: {} }, { portraits: { ash: { hair: 1 } } }, { portraits: { rook: { hair: 2 } } })).toEqual({ portraits: { ash: { hair: 1 }, rook: { hair: 2 } } });
    expect(() => mergeChanges(['one'], ['local'], ['remote'])).toThrow('Save conflict');
  });
  it('ignores object key order and accepts identical concurrent changes', () => {
    expect(mergeChanges({ value: 0 }, { value: 1 }, { value: 1 })).toEqual({ value: 1 });
    expect(mergeChanges({ one: 1, two: 2 }, { two: 2, one: 1 }, { one: 3, two: 2 })).toEqual({ one: 3, two: 2 });
  });
});