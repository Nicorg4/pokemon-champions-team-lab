// Legacy audit parity: ready is not a regulation-legality guarantee. Explicit team required.
export function vStatRead(text){
 const points={},errors=[];let total=0;const parts=String(text||'').trim().split('/').map(s=>s.trim()).filter(Boolean);
 for(const part of parts){const m=part.match(/^(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)$/i);if(!m){errors.push('Use stat points such as 2 HP / 32 Atk / 32 Spe');continue}const stat=['HP','Atk','Def','SpA','SpD','Spe'].find(s=>s.toLowerCase()===m[2].toLowerCase()),n=+m[1];if(stat in points)errors.push(`Repeated stat: ${stat}`);if(n>32)errors.push(`${stat}: maximum 32 points`);points[stat]=n;total+=n;}
 if(total>66)errors.push('Maximum 66 total stat points');return{points,total,errors};
}
export function createBuildAudit({baseSpeciesNameForMember,inferMegaFormForMember,speciesKnowledgeFor,CHAMPIONS_PREVIEW_NAMES,findPokemonByName,normalizePokemonName,abilityKnowledge,NATURE_EFFECTS,canonicalItemName,isMegaStone,itemKnowledge,legalMovesForSpecies,canonicalOrRawMoveName,vMoveCoverage,moveKnowledge}) {
function vBuildAudit(mon){
 const issues=[],add=(severity,text)=>issues.push({severity,text}),base=mon.baseSpecies||baseSpeciesNameForMember(mon),form=mon.isMega?inferMegaFormForMember(mon):'',k=speciesKnowledgeFor(base),mega=form?speciesKnowledgeFor(form):null;
 if(!k?.stats||k.approximate)add('error',`${base}: exact base stats missing`);
 if(!CHAMPIONS_PREVIEW_NAMES.has(findPokemonByName(base)?.name))add('warning',`${base}: availability not verified in the current Champions roster`);
 if(mon.isMega){if(!form||!mega?.stats||mega.approximate)add('error','Exact Mega stats missing');if(form&&normalizePokemonName(baseSpeciesNameForMember({name:form}))!==normalizePokemonName(base))add('error','Mega form does not match the species');}
 const checkAbility=(ability,known,label)=>{if(!ability)add('error',`${label}: choose an Ability`);else if(known?.abilities?.length&&!known.abilities.some(a=>normalizePokemonName(a)===normalizePokemonName(ability)))add('error',`${label}: ${ability} does not match this form`);else if(!abilityKnowledge(ability))add('warning',`${ability}: effect coverage not verified`)};
 checkAbility(mon.baseAbility||mon.ability,k,'Base');if(mon.isMega)checkAbility(mon.megaAbility,mega,'Mega');
 if(!NATURE_EFFECTS[mon.nature])add('error','Choose a valid Nature');
 const stats=vStatRead(mon.stats);stats.errors.forEach(t=>add('error',t));if(!String(mon.stats||'').trim())add('warning','No stat investment entered; calculations use zero points');else if(stats.total<66)add('warning',`${66-stats.total} unallocated stat points`);
 if(!mon.item)add('warning','No held item');else if(!canonicalItemName(mon.item))add('warning',`${mon.item}: item not recognized`);
 if(mon.isMega&&!isMegaStone(mon.item))add('error','Mega candidate needs its Mega Stone');
 if(mon.isMega&&isMegaStone(mon.item)){const inferred=inferMegaFormForMember({name:base,isMega:true,item:mon.item});if(inferred&&inferred!==form)add('error','Mega Stone suffix does not match the selected Mega');const itemInfo=itemKnowledge(mon.item);if(itemInfo?.text?.startsWith('Enables ')&&!normalizePokemonName(itemInfo.text).includes(normalizePokemonName(base).replace(' eternal','')))add('error','Mega Stone belongs to another species');}
 const legal=legalMovesForSpecies(base),legalNames=new Set((legal?.moves||[]).map(normalizePokemonName)),seen=new Set(),moves=(mon.moves||[]).filter(m=>String(m.name||'').trim());
 if(!legalNames.size)add('warning','Champions learnset not verified');if(moves.length<4)add('warning',`${moves.length}/4 moves entered`);
 for(const m of moves){const name=canonicalOrRawMoveName(m.name),key=normalizePokemonName(name),coverage=vMoveCoverage(name);if(seen.has(key))add('error',`Duplicate move: ${name}`);seen.add(key);
 if(coverage.level==='missing')add('error',`${name}: missing type, category or damage data`);
 else if(coverage.level==='partial')add('coverage',`${name}: ${coverage.text}`);
 if(legalNames.size&&!legalNames.has(key))add('warning',`${name}: not in the verified Champions learnset`);
 }
 const natureDrop=NATURE_EFFECTS[mon.nature]?.[1];if(natureDrop&&stats.points[natureDrop]>=24)add('warning',`Nature lowers heavily invested ${natureDrop}`);if(/^Choice /i.test(mon.item)&&moves.some(m=>(moveKnowledge(m.name)?.category)==='status'))add('warning','Choice item with a status move: consider the move lock');if(mon.item==='Assault Vest'&&moves.some(m=>moveKnowledge(m.name)?.category==='status'))add('error','Assault Vest prevents using status moves');return{mon,name:mon.nickname||mon.name,issues,stats,moves:moves.map(m=>({name:m.name,...vMoveCoverage(m.name)})),ready:!issues.some(x=>x.severity==='error')};
}
function vTeamAudit(team){const builds=(team?.members||[]).map(vBuildAudit),issues=[];const items=new Map();for(const b of builds){const key=normalizePokemonName(b.mon.item||'');if(key){if(items.has(key))issues.push({severity:'warning',text:`Repeated item: ${b.mon.item} (${items.get(key)} / ${b.name})`});else items.set(key,b.name)}}return{builds,issues,errors:builds.flatMap(b=>b.issues.filter(i=>i.severity==='error').map(i=>({...i,text:`${b.name}: ${i.text}`}))),ready:builds.length===6&&builds.every(b=>b.ready)}}
return {vBuildAudit,vTeamAudit};
}
