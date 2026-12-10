import { calculateBattleStat } from '../domain/stats.mjs';
import { parseStatPoints } from '../domain/stat-points.mjs';

const keys = ['HP','Atk','Def','SpA','SpD','Spe'];
// Preserve legacy precedence and numeric behavior. Does not establish legality.
export function createBuildStats({ normalize, species, baseOverrides }) {
  return (mon, baseName) => {
    const name = baseName || mon?.name;
    const key = normalize(name), known = species(name)?.stats;
    const base = baseOverrides[key] || (Array.isArray(known) ? Object.fromEntries(keys.map((k,i)=>[k,known[i]])) : null);
    const points = parseStatPoints(mon?.stats || '').values;
    if (!base) return null;
    return Object.fromEntries(keys.map(k=>[k,calculateBattleStat(base[k],points[k],k,mon?.nature || '')]));
  };
}
