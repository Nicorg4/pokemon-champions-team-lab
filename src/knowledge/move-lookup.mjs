// Snapshot of the legacy operation-scoped move index; caller owns catalog lifetime.
// No legality or mechanic coverage claim is implied by a successful lookup.
export function createMoveLookup(catalog, normalize) {
  const index = new Map();
  for (const [name, value] of Object.entries(catalog)) {
    const key = normalize(name);
    if (!index.has(key)) index.set(key, value);
  }
  return (name = '') => index.get(normalize(name)) || null;
}
