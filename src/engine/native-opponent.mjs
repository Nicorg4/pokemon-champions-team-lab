// Preview stress hypotheses, not empirical distributions or imported sets.
// Explicitly supplied complete rival builds supersede hypothetical profiles.
import {calculateBattleStat} from '../domain/stats.mjs';
import {capabilityProfile,moveCapability,abilityCoverage} from './native-capabilities.mjs';
const keys=['HP','Atk','Def','SpA','SpD','Spe'];
export function combinations(xs,n){
 if(n===0)return [[]];if(xs.length<n)return [];
 return xs.flatMap((x,i)=>combinations(xs.slice(i+1),n-1).map(r=>[x,...r]));
}
const stats=(s,points,nature)=>Object.fromEntries(keys.map(k=>[k,calculateBattleStat(s.baseStats[k],points[k],k,nature)]));
const cmp=(a,b)=>a.id.localeCompare(b.id,'en');
const unique=xs=>[...new Map(xs.map(x=>[x.id,x])).values()];
const abilityFor=(xs,variant)=>{
 const sorted=[...xs].sort((a,b)=>(abilityCoverage(a.id)==='unmodeled')-(abilityCoverage(b.id)==='unmodeled')||cmp(a,b));
 return sorted[variant%Math.max(1,sorted.length)]?.id??null;
};
function stressProfile(facts,variant,mega=null,reserveMode=false){
 const base=facts.species,s=mega?.form??base;
 const allMoves=facts.moves.map(m=>moveCapability(m,{reserveMode})),moves=allMoves.filter(m=>m.supported);
 const physical=s.baseStats.Atk>=s.baseStats.SpA;
 const offense=physical?'Atk':'SpA';
 const points=Object.fromEntries(keys.map(k=>[k,0]));
 points[offense]=32;
 if(variant===0){points.Spe=32;points.HP=2;}
 else {points.HP=32;points[physical?'SpD':'Def']=2;}
 const room=moves.some(m=>m.kind==='trickroom');
 const nature=variant===0?(physical?'Jolly':'Timid'):room?(physical?'Brave':'Quiet'):(physical?'Adamant':'Modest');
 const score=m=>m.power*(m.accuracy===true?1:m.accuracy/100)*(s.types.includes(m.type)?1.5:1)*
   (m.category==='Physical'?s.baseStats.Atk:s.baseStats.SpA);
 const damage=moves.filter(m=>m.kind==='damage').sort((a,b)=>score(b)-score(a)||cmp(a,b));
 const diverse=[];
 for(const m of damage)if(!diverse.some(x=>x.type===m.type&&x.category===m.category))diverse.push(m);
 const control=variant===0?['fakeout','tailwind','taunt','helpinghand','protect','followme','ragepowder','trickroom']:
  ['trickroom','fakeout','followme','ragepowder','protect','tailwind','taunt','helpinghand'];
 if(reserveMode)control.splice(2,0,'partingshot');
 const chosen=unique([...diverse.slice(0,2),...control.flatMap(id=>moves.filter(m=>m.id===id)),...damage,...moves]).slice(0,4);
 const baseAbility=abilityFor(facts.abilities,variant),activeAbility=mega?abilityFor(mega.abilities,variant):baseAbility;
 const activeStats=stats(s,points,nature);
 const row={slot:facts.slot,id:base.id,num:base.num,name:base.name,stats:stats(base,points,nature),types:base.types,
  ability:baseAbility,item:mega?.item.id??null,moves:chosen,
  mega:mega?{id:s.id,name:s.name,stats:activeStats,types:s.types,ability:activeAbility}:null,
  assumption:{kind:'stress-hypothesis',variant:variant===0?'fast-offense':'bulk-control',nature,points,
   item:mega?'stone-hypothesis':'unknown-not-applied',ability:baseAbility,activeAbility,
   movePool:'selected source possibilities; not validated joint set',moves:chosen.map(m=>m.id),omittedSourceMoves:allMoves.filter(m=>!m.supported).length,abilityCoverage:abilityCoverage(activeAbility)}};
 return row;
}
function pairId(pair){return pair.map(x=>x.slot).sort((a,b)=>a-b).join(':');}
export function opponentScenarios(knowledge,names,{rivalDraft=null,reserveMode=false,reuseProfiles=true}={}){
 if(typeof reuseProfiles!=='boolean')throw Error('Expected explicit profile reuse flag');
 const facts=knowledge.previewFacts(names);
 if(rivalDraft){
  const roster=knowledge.decisionRoster(rivalDraft);
  if(facts.some((f,i)=>f.species.id!==roster[i].id))throw Error('Rival draft must match the six preview identities in order');
  const scenarios=combinations(roster,2).flatMap(pair=>[null,...pair.filter(m=>m.mega).map(m=>m.slot)].map(mega=>({
   id:pairId(pair)+'|provided|'+(mega??0),leadSlots:pair.map(m=>m.slot),pair,mega,
   ...(reserveMode?{reservePool:roster.filter(m=>!pair.includes(m))}:{}),
   evidence:'caller-provided-builds',assumptions:['Builds provided by caller; not necessarily revealed in battle. No lead probability.']
  })));
  return {names:facts.map(f=>f.species.name),scenarios,coverage:{kind:'provided-build-stress',pairCount:15,scenarioCount:scenarios.length,probabilities:null}};
 }
 // Every input to stressProfile is fixed for this one preview universe.
 // Cache by fact identity, exact variant and exact Mega object, not name.
 // Each occurrence receives a detached copy, including nested move effects;
 // no sharing of mutable hypotheses across scenarios or between calls.
 const profiles=new Map();
 const profileFor=(fact,variant,mega=null)=>{
  if(!reuseProfiles)return stressProfile(fact,variant,mega,reserveMode);
  let byVariant=profiles.get(fact);if(!byVariant)profiles.set(fact,byVariant=new Map());
  let byMega=byVariant.get(variant);if(!byMega)byVariant.set(variant,byMega=new Map());
  if(!byMega.has(mega))byMega.set(mega,stressProfile(fact,variant,mega,reserveMode));
  return structuredClone(byMega.get(mega));
 };
 const scenarios=[];
 for(const pair of combinations(facts,2)){
  for(const variant of [0,1]){
   const members=pair.map(f=>profileFor(f,variant));
   scenarios.push({id:pairId(members)+'|'+variant+'|base',leadSlots:members.map(m=>m.slot),pair:members,mega:null,
    evidence:'source-possibility',assumptions:members.map(m=>m.assumption),...(reserveMode?{reservePool:facts.filter(f=>!pair.includes(f)).map(f=>profileFor(f,variant))}:{})});
  }
  // All recognized Mega forms for each possible lead slot, one active at a
  // time. A single offense stress profile per form bounds the scenario set.
  for(const f of pair)for(const mega of f.megas){
   const members=pair.map(x=>profileFor(x,0,x.slot===f.slot?mega:null));
   scenarios.push({id:pairId(members)+'|mega|'+mega.form.id,leadSlots:members.map(m=>m.slot),pair:members,mega:f.slot,
    evidence:'source-possibility',assumptions:members.map(m=>m.assumption),...(reserveMode?{reservePool:facts.filter(x=>!pair.includes(x)).map(x=>profileFor(x,0))}:{})});
  }
 }
 return {names:facts.map(f=>f.species.name),scenarios,coverage:{kind:'unweighted-legal-possibility-stress',pairCount:15,scenarioCount:scenarios.length,probabilities:null,
  limits:['Two synthetic stat profiles plus one per possible Mega form. Not exhaustive item, ability, move or build combinations.',
   'A projected learnset is a possibility, never observed usage. Unknown held items are not applied in baseline scenarios.']}};
}
export function revealScenarios(preview,leadSlots){
 if(!Array.isArray(leadSlots)||leadSlots.length!==2||new Set(leadSlots).size!==2||leadSlots.some(s=>!Number.isInteger(s)||s<1||s>6))throw Error('Expected two revealed rival preview slots');
 const key=[...leadSlots].sort((a,b)=>a-b).join(':');
 const scenarios=preview.scenarios.filter(s=>[...s.leadSlots].sort((a,b)=>a-b).join(':')===key);
 if(!scenarios.length)throw Error('Revealed pair was not in preview');
 return {...preview,scenarios,coverage:{...preview.coverage,pairCount:1,scenarioCount:scenarios.length,revealedLead:[...leadSlots]}};
}

export function expandReserveScenarios(preview){
 const scenarios=preview.scenarios.flatMap(s=>combinations(s.reservePool,2).map(reserve=>({...s,id:s.id+'|reserve|'+pairId(reserve),reserve})));
 return {...preview,scenarios,coverage:{...preview.coverage,baseHypotheses:preview.scenarios.length,scenarioCount:scenarios.length,
  reservePairsPerHypothesis:6,limits:[...(preview.coverage.limits??[]),'All six rival reserve pairs for each selected lead hypothesis. No late Mega transition or probability of Bring 4.']}};
}

export function reserveScenarios(knowledge,names,leadSlots,{rivalDraft=null}={}){
 return expandReserveScenarios(revealScenarios(opponentScenarios(knowledge,names,{rivalDraft,reserveMode:true}),leadSlots));
}
