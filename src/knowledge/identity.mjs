// Legacy identity rules, not regulation or strategic decisions.
export function normalizePokemonName(value){
  return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/♀/g,' f ').replace(/♂/g,' m ').replace(/[^a-z0-9]+/g,' ').trim()
    .replace(/\b(de|forma|form)\b/g,' ').replace(/\s+/g,' ');
}
export function createIdentityLookup({roster, megaFallbacks = {}}){
  const normalize=normalizePokemonName;
  function pokemonAliases(p){
    const aliases=new Set([p.name,p.id,p.id.replace(/-/g,' ')]),id=p.id;
    const regionMap={alola:['alola','alolan'],hisui:['hisui','hisuian'],galar:['galar','galarian'],paldea:['paldea','paldean']};
    for(const [region,words] of Object.entries(regionMap))if(id.endsWith('-'+region)){
      const base=id.slice(0,-region.length-1).replace(/-/g,' ');
      aliases.add(base+' '+region);aliases.add(base+' de '+region);words.forEach(w=>aliases.add(w+' '+base));
    }
    if(id.includes('-mega')){
      const parts=id.split('-'),ix=parts.indexOf('mega'),base=parts.slice(0,ix).join(' '),suffix=parts.slice(ix+1).join(' ');
      aliases.add('mega '+base+(suffix?' '+suffix:''));aliases.add(base+' mega'+(suffix?' '+suffix:''));
    }
    const rotom={'rotom-frost':['rotom heladera','rotom hielo'],'rotom-wash':['rotom lavarropas','rotom lavado'],'rotom-heat':['rotom horno'],'rotom-fan':['rotom ventilador'],'rotom-mow':['rotom cortadora','rotom pasto']};
    (rotom[id]||[]).forEach(a=>aliases.add(a));return [...aliases];
  }
  const index=new Map();roster.forEach(p=>pokemonAliases(p).forEach(a=>index.set(normalize(a),p)));
  function findPokemonByName(value){return index.get(normalize(value))||null}
  function canonicalOpponentId(value){
    const raw=normalize(value);if(!raw)return'';
    const found=findPokemonByName(value);
    if(found?.id){let id=found.id;const ix=id.indexOf('-mega');if(ix>0)id=id.slice(0,ix);if(id.endsWith('-gmax'))id=id.slice(0,-5);if(/^basculegion-(male|female)$/.test(id))id='basculegion';if(/^maushold-family-of-/.test(id))id='maushold';return id.replace(/-/g,' ')}
    const wasMega=/\bmega\b/.test(raw);let id=raw.replace(/^mega\s+/,'').replace(/\s+mega(?:\s+[xyz])?$/,'');if(wasMega)id=id.replace(/\s+[xyz]$/,'');if(/^basculegion\s+(male|female)$/.test(id))id='basculegion';if(/^maushold\s+family\s+of\s+/.test(id))id='maushold';return id.trim();
  }
  function baseSpeciesNameForMember(mon={}){if(mon.baseSpecies)return mon.baseSpecies;let name=String(mon.name||'').trim();if(!/^Mega\s+/i.test(name))return name;name=name.replace(/^Mega\s+/i,'').replace(/\s+[XYZ]$/i,'');return findPokemonByName(name)?.name||name}
  function isMegaStone(item=''){return normalize(item)!=='eviolite'&&/ite(?:\s+[a-z])?$/i.test(String(item||'').trim())}
  function megaFormsForBase(baseName=''){const key=normalize(baseSpeciesNameForMember({name:baseName}));const rows=roster.filter(p=>/^Mega\s+/i.test(p.name)&&normalize(baseSpeciesNameForMember({name:p.name}))===key);return rows.length?rows:roster.filter(p=>normalize(p.name)===megaFallbacks[normalize(baseName)])}
  function inferMegaFormForMember(mon={}){
    if(mon.isMega===false)return'';if(mon.megaForm)return findPokemonByName(mon.megaForm)?.name||String(mon.megaForm).trim();
    const base=baseSpeciesNameForMember(mon),candidates=megaFormsForBase(base);if(!candidates.length)return'';if(mon.isMega!==true&&!isMegaStone(mon.item))return'';
    const suffix=(String(mon.item||'').match(/\s+([A-Z])$/i)||[])[1];if(suffix){const hit=candidates.find(p=>normalize(p.name).endsWith(' '+suffix.toLowerCase()));if(hit)return hit.name;return''}
    return(candidates.find(p=>normalize(p.name)==='mega '+normalize(base))||candidates[0]).name;
  }
  return {pokemonAliases,findPokemonByName,canonicalOpponentId,baseSpeciesNameForMember,isMegaStone,megaFormsForBase,inferMegaFormForMember};
}
