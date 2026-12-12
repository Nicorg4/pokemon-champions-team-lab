// Source-first migration of I5b buildCapabilityProfile, v5ModeAnalysisUncached
// and portableInteractions. Descriptive mechanical links, not legacy weights,
// win probabilities or a recommendation. Inputs are audited detached builds.
import {moveCapability,TERRAIN_ABILITIES,WEATHER_ABILITIES,IMMUNE_ABILITIES} from './native-capabilities.mjs';
import {eff} from '../domain/types.mjs';
const weatherSpeed={chlorophyll:'sun',swiftswim:'rain',sandrush:'sand',slushrush:'snow'};
const seeds={grassyseed:'grassy',psychicseed:'psychic',electricseed:'electric',mistyseed:'misty'};
const entries=new Set(['intimidate',...Object.keys(TERRAIN_ABILITIES),...Object.keys(WEATHER_ABILITIES)]);
const offense=m=>m.moves.some(x=>x.kind==='damage');
const grounded=m=>!m.types.includes('Flying')&&m.ability!=='levitate'&&m.item!=='airballoon';
function resolved(m,activeMega){
 const form=activeMega===m.slot?m.mega:null;
 return {...m,...(form?{name:form.name,types:form.types,ability:form.ability,stats:form.stats}:{}),moves:m.moves.map(x=>moveCapability(x,{reserveMode:true}))};
}
function sources(m,kind,abilities){
 const fromAbility=abilities[m.ability];
 return [...(fromAbility?[{value:fromAbility,source:m.ability,phase:'entry-or-mega'}]:[]),...m.moves.filter(x=>x.supported&&x.kind===kind).map(x=>({value:x.value,source:x.id,phase:'action'}))];
}
function analyze(roster,activeMega){
 const members=roster.map(m=>resolved(m,activeMega)),links=[],modes=[];
 function add(kind,a,b,source,consumer,condition){
  links.push({kind,sourceSlot:a.slot,consumerSlot:b.slot,source,consumer,condition});
 }
 for(const a of members)for(const b of members){
  const am=a.moves.filter(m=>m.supported),bm=b.moves.filter(m=>m.supported);
  for(const s of sources(a,'terrain',TERRAIN_ABILITIES)){
   if(seeds[b.item]===s.value)add('terrain-seed',a,b,s.source,b.item,'Terrain active; seed intact. Seed activation does not require grounding.');
   if(s.value==='grassy'&&grounded(b))for(const m of bm.filter(x=>x.terrainPriority==='grassy'))add('terrain-priority',a,b,s.source,m.id,'Terrain active; grounded attacker.');
   for(const m of bm.filter(x=>x.terrainRequired))add('terrain-consumer',a,b,s.source,m.id,'Terrain active before action; action may remove terrain.');
  }
  for(const s of sources(a,'weather',WEATHER_ABILITIES)){
   if(weatherSpeed[b.ability]===s.value)add('weather-speed',a,b,s.source,b.ability,'Weather active; ability not suppressed.');
   for(const m of bm.filter(x=>x.kind==='damage'&&(s.value==='rain'&&x.type==='Water'||s.value==='sun'&&x.type==='Fire')))add('weather-offense',a,b,s.source,m.id,'Weather active; ordinary weather damage modifier.');
  }
  if(a.slot===b.slot)continue;
  for(const x of am){
   if(x.kind==='screen'||x.flinch||x.kind==='redirect'){
    for(const y of bm.filter(m=>m.kind==='boost'))add(x.kind==='screen'?'screen-setup':x.kind==='redirect'?'redirection-setup':'flinch-setup',a,b,x.id,y.id,x.kind==='screen'?'Screen protects the relevant damage category.':x.kind==='redirect'?'Eligible single-target attack; redirection is not universal.':'First-turn/priority/target immunity checks; flinch must occur before action.');
   }
   if(x.kind==='help'&&offense(b))add('help-burst',a,b,x.id,'damage','Partner executes a damaging action.');
   if(x.pivot){if(entries.has(b.ability))add('pivot-entry',a,b,x.id,b.ability,'Replacement must be a legal reserve; entry timing and ability matter.');for(const y of bm.filter(m=>m.firstOnly))add('pivot-entry',a,b,x.id,y.id,'Replacement must be a legal reserve; first-turn action is a future opportunity.');}
   if(x.kind==='damage'&&x.target==='allAdjacent'){
    const immunity=eff(x.type,b.types)===0?'typing':IMMUNE_ABILITIES[b.ability]===x.type?b.ability:x.type==='Ground'&&b.item==='airballoon'?'airballoon':null;
    if(immunity)add('safe-spread',a,b,x.id,immunity,'Immunity intact; no suppression or bypass assumed.');
   }
  }
 }
 // Modes express actual enablers and mechanically compatible partners,
 // not an invented threshold for a "fast" or "slow" species.
 for(const [kind,predicate] of [['tailwind',m=>m.kind==='tailwind'],['trickroom',m=>m.kind==='trickroom']]){
  const setters=members.filter(m=>m.moves.some(x=>x.supported&&predicate(x))).map(m=>m.slot);
  if(setters.length)modes.push({kind,setters,attackers:members.filter(offense).map(m=>({slot:m.slot,speed:m.stats.Spe})).sort((a,b)=>kind==='trickroom'?a.speed-b.speed:b.speed-a.speed),condition:'Base build Speed only. Relative matchup, priority, field and timing determine benefit.'});
 }
 const capabilities=members.map(m=>({slot:m.slot,name:m.name,ability:m.ability,item:m.item,speed:m.stats.Spe,
  supported:m.moves.filter(x=>x.supported).map(x=>({id:x.id,kind:x.kind})),unsupported:m.moves.filter(x=>!x.supported).map(x=>({id:x.id,reason:x.reason??'unmodeled'}))}));
 return {activeMega,members:capabilities,modes,links};
}
export function teamModeReport(roster){
 if(!Array.isArray(roster)||roster.length!==6||new Set(roster.map(m=>m.slot)).size!==6||roster.some(m=>!m.stats||!Array.isArray(m.moves)||!Array.isArray(m.types)))throw Error('Expected six audited roster slots');
 return {scope:'build-mechanism-diagnostic-v1',rankingActive:false,probabilities:null,
  profiles:[null,...roster.filter(m=>m.mega).map(m=>m.slot)].map(mega=>analyze(roster,mega)),
  limits:['One active Mega per profile. Conditional links, not guaranteed turns. Entry effects before Mega, suppression, field overwrites, opponent response and move timing require resolved simulation. No historical inference.']};
}
