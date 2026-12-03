function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function equal(first: unknown, second: unknown): boolean {
  if (Object.is(first, second)) return true;
  if (Array.isArray(first) && Array.isArray(second)) return first.length === second.length && first.every((value, index) => equal(value, second[index]));
  return object(first) && object(second) && Object.keys(first).length === Object.keys(second).length && Object.keys(first).every(key => Object.hasOwn(second, key) && equal(first[key], second[key]));
}

export function mergeChanges(base: unknown, local: unknown, remote: unknown, path = ''): unknown {
  if (equal(local, base)) return structuredClone(remote);
  if (equal(remote, base) || equal(local, remote)) return structuredClone(local);
  if (object(base) && object(local) && object(remote)) {
    const merged: Record<string, unknown> = Object.create(null);
    for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
      const field = path ? `${path}.${key}` : key;
      const value = field === 'meta.lastUpdated' ? local[key] : mergeChanges(base[key], local[key], remote[key], field);
      if (value !== undefined) merged[key] = value;
    }
    return merged;
  }
  const keyed = (value: unknown): value is { id: string }[] => Array.isArray(value) && value.every(item => object(item) && typeof item['id'] === 'string') && new Set(value.map(item => item.id)).size === value.length;
  if (keyed(base) && keyed(local) && keyed(remote)) {
    const byId = (items: { id: string }[]) => new Map(items.map(item => [item.id, item]));
    const original = byId(base); const draft = byId(local); const latest = byId(remote);
    return [...new Set([...remote.map(item => item.id), ...local.map(item => item.id)])].flatMap(id => {
      const value = mergeChanges(original.get(id), draft.get(id), latest.get(id), `${path}[${id}]`);
      return value === undefined ? [] : [value];
    });
  }
  throw new Error(`Save conflict at ${path || 'archive'}: another player changed the same data. Your draft has not been saved. Reopen this record using the latest campaign and reconcile your edits.`);
}