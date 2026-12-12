// Legacy parity resolver. Catalogs and identity functions are injected.
// A result (including a learnset) is not proof of regulation legality.
export function createSpeciesLookup({core, capabilities, learnsets, aliases, normalize, findPokemon, canonicalId, ambiguousForms}) {
  function keys(name = '') {
    const raw = normalize(name), canonical = findPokemon(name);
    return [...new Set([raw, aliases[raw] || '', canonical ? normalize(canonical.name) : '', canonical ? normalize(canonical.id.replace(/-/g, ' ')) : '', canonicalId(name), raw.replace(/^mega\s+/, '')].filter(Boolean))];
  }
  function legalMoves(name = '') {
    for (const key of keys(name)) if (learnsets[key]) return learnsets[key];
    return null;
  }
  function species(name = '') {
    const raw = normalize(name), canonical = findPokemon(name), candidates = keys(name);
    let c = null, p = null, ck = '', pk = '';
    for (const key of candidates) {
      if (!c && core[key]) { c = core[key]; ck = key; }
      if (!p && capabilities[key]) { p = capabilities[key]; pk = key; }
    }
    let result = null;
    if (c || p || canonical) {
      const sc = c?.stats ? c : candidates.map(k => core[k]).find(x => x?.stats);
      const sp = p?.stats ? p : candidates.map(k => capabilities[k]).find(x => x?.stats);
      const stats = sc?.stats || sp?.stats || null;
      const approximate = /^mega\s+/.test(raw) && !!stats && !((ck === raw && c?.stats) || (pk === raw && p?.stats));
      const types = sc?.types?.length ? sc.types : sp?.types?.length ? sp.types : c?.types?.length ? c.types : p?.types?.length ? p.types : canonical ? [canonical.t1, canonical.t2].filter(x => x && x !== 'None') : [];
      const source = sc?.source || sp?.source || c?.source || p?.source || 'type-only';
      result = {...(p || {}), ...(c || {}), types, abilities: [...new Set([...(p?.abilities || []), ...(c?.abilities || []), ...(sp?.abilities || []), ...(sc?.abilities || [])])], stats, weightkg: sc?.weightkg || sp?.weightkg || c?.weightkg || p?.weightkg || null, approximate, source: approximate ? source + ' · base-form fallback' : source};
    }
    if (ambiguousForms.has(raw)) result = {...result, stats: null, approximate: true, source: 'Choose the exact Mega form (X or Y)'};
    const exact = core[raw] || capabilities[raw];
    if (result && exact?.abilities?.length) result = {...result, abilities: [...exact.abilities]};
    return result;
  }
  return {keys, legalMoves, species};
}
