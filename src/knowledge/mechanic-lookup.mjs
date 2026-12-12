// Inject effective catalogs. Known names do not imply availability or simulation support.
export function createMechanicLookup({items,abilities,itemAliases,abilityAliases,moveAliases,moveCatalog,moveKnowledge,normalize}){
  const clean=raw=>String(raw||'').trim().replace(/\s+/g,' ');
  const canonicalItemName=raw=>itemAliases[normalize(clean(raw))]||'';
  const canonicalAbilityName=raw=>abilityAliases[normalize(clean(raw))]||'';
  const itemKnowledge=(name='')=>Object.entries(items).find(([n])=>normalize(n)===normalize(name))?.[1]||null;
  const abilityKnowledge=(name='')=>abilities[normalize(name)]||null;
  function canonicalMoveName(raw=''){
    const value=clean(raw);if(!value)return'';const key=normalize(value);
    if(abilityAliases[key]||itemAliases[key])return'';
    if(moveAliases[key])return moveAliases[key];
    if(/^un ataque\b|^ataque\b|^sleep$|^rain$/i.test(value))return'';
    const title=value.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bOf\b/g,'of').replace(/\bThe\b/g,'the').replace(/\bTo\b/g,'to');
    return moveKnowledge(title)?Object.keys(moveCatalog).find(n=>normalize(n)===normalize(title))||title:'';
  }
  function canonicalOrRawMoveName(raw=''){const value=clean(raw);if(!value||/^un ataque\b|^ataque\b$/i.test(value))return'';return canonicalMoveName(value)||value;}
  return {canonicalItemName,canonicalAbilityName,itemKnowledge,abilityKnowledge,canonicalMoveName,canonicalOrRawMoveName};
}
export function createMoveCoverage({moveKnowledge,ownMoveMeta,damageMoveMeta,normalize}){
  function hydratedOwnMove(moveObj={}){const mk=moveKnowledge(moveObj.name)||ownMoveMeta[moveObj.name]||null;return{...moveObj,type:mk?.type||moveObj.type||'None',power:Number.isFinite(mk?.power)?mk.power:(+moveObj.power||0),category:mk?.category||'',priority:mk?.priority||0,target:mk?.target||'',knowledgeTags:[...(mk?.tags||[])]}}
  function damageMoveCanCalculate(meta){const tags=new Set(meta?.tags||[]),name=normalize(meta?.name||'');if(tags.has('variable-hit'))return false;if(tags.has('variable-power')&&!tags.has('weight-based')&&!tags.has('hp-scaled')&&!['water spout','eruption'].includes(name))return false;if((meta?.power||0)>0)return true;return tags.has('weight-based')||['low kick','grass knot','heavy slam','heat crash'].includes(name)}
  function v3rMoveCapabilities(move){const m=typeof move==='string'?hydratedOwnMove({name:move}):hydratedOwnMove(move||{}),n=normalize(m.name),raw=new Set(m.knowledgeTags||[]),caps=new Set(raw);
    if(n==='trick room'||raw.has('trick-room')||raw.has('speed-reversal'))caps.add('trick-room');if(n==='follow me'||n==='rage powder'||raw.has('redirection'))caps.add('redirection');if(n==='helping hand'||raw.has('ally-damage-boost'))caps.add('ally-damage-boost');if(n==='quick guard'||raw.has('priority-block'))caps.add('priority-block');if(n==='wide guard'||raw.has('spread-block'))caps.add('spread-block');if(['reflect','light screen','aurora veil'].includes(n)||raw.has('screens'))caps.add('screens');return caps;
  }
  function vMoveCoverage(name){
    const raw=moveKnowledge(name)||ownMoveMeta[name],meta=raw?damageMoveMeta({name}):null;
    let base;
    if(!raw||!raw.type||!raw.category)base={level:'missing',text:'Missing move data',meta};
    else if(raw.category==='status'){const modeled=new Set(['protect','detect','taunt','tailwind','trick room','substitute','calm mind','bulk up','swords dance','nasty plot','dragon dance','quiver dance','agility','iron defense','helping hand']);base=modeled.has(normalize(name))?{level:'tactical',text:'Tactical model available · outcome is heuristic',meta}:{level:'partial',text:'Status move · tactical effect coverage not verified',meta};}
    else if(!damageMoveCanCalculate(meta))base={level:'partial',text:'Conditional damage · not fully calculated',meta};
    else base={level:'damage',text:'Damage data available · secondary effects may be approximate',meta};
    const mk=moveKnowledge(name),tags=v3rMoveCapabilities(name);if(mk?.category==='status'&&['trick-room','redirection','ally-damage-boost','priority-block','spread-block','screens'].some(t=>tags.has(t)))return{level:'tactical',text:'Tactical control model available · outcome is heuristic',meta:base.meta||damageMoveMeta({name})};return base;
  }
  return {hydratedOwnMove,damageMoveCanCalculate,v3rMoveCapabilities,vMoveCoverage};
}
