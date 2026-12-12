// Offline feature projection only. No training, ranking or battle simulation.
// Actual own builds and caller-supplied rival builds are distinct from source
// possibilities. A capability signature is not a game-equivalence certificate.
import {moveCapability,abilityCoverage,itemCoverage,WEATHER_ABILITIES,TERRAIN_ABILITIES,IMMUNE_ABILITIES,PRIORITY_BLOCKERS,BOOST_BLOCKERS,CHOICE_ITEMS} from '../engine/native-capabilities.mjs';
import {teamModeReport} from '../engine/native-team-modes.mjs';

const statKeys=['HP','Atk','Def','SpA','SpD','Spe'];
const sorted=xs=>[...xs].sort();
const unique=xs=>sorted(new Set(xs));
const stats=m=>Object.fromEntries(statKeys.map(k=>{
 if(!Number.isFinite(m?.[k])||m[k]<=0)throw Error('Missing resolved stat');
 return [k,m[k]];
}));
const movesFor=m=>m.moves.map(x=>moveCapability(x,{reserveMode:true}));
function moveRoles(m){
 if(!m.supported)return [];
 const roles=['kind:'+m.kind];
 if(m.kind==='damage')roles.push('damage:'+m.category+':'+m.type,'target:'+m.target);
 if(m.priority>0)roles.push('positive-priority');
 if(m.priority<0)roles.push('negative-priority');
 if(m.firstOnly)roles.push('first-turn-only');
 if(m.flinch)roles.push('flinch');
 if(m.pivot)roles.push('pivot');
 if(m.breaksProtect)roles.push('break-protect');
 if(m.terrainPriority)roles.push('terrain-priority:'+m.terrainPriority);
 if(m.terrainRequired)roles.push('terrain-required');
 if(m.clearTerrain)roles.push('terrain-clear');
 if(m.value)roles.push(m.kind+':'+m.value);
 if(m.status)roles.push('status:'+m.status);
 if(m.screen)roles.push('screen:'+m.screen);
 for(const [label,boosts] of [['boost',m.boosts],['self-boost',m.selfBoosts],['target-boost',m.targetBoosts]])
  for(const [stat,n] of Object.entries(boosts??{}))roles.push(label+':'+stat+':'+n);
 for(const e of m.secondary??[]){
  if(e.status)roles.push('secondary-status:'+e.status);
  if(e.flinch)roles.push('flinch');
  for(const [stat,n] of Object.entries(e.boosts??{}))roles.push('target-boost:'+stat+':'+n);
  for(const [stat,n] of Object.entries(e.selfBoosts??{}))roles.push('self-boost:'+stat+':'+n);
 }
 return unique(roles);
}
function abilityRoles(id){
 const out=[];
 if(WEATHER_ABILITIES[id])out.push('entry-weather:'+WEATHER_ABILITIES[id]);
 if(TERRAIN_ABILITIES[id])out.push('entry-terrain:'+TERRAIN_ABILITIES[id]);
 if(IMMUNE_ABILITIES[id])out.push('ability-immunity:'+IMMUNE_ABILITIES[id]);
 if(PRIORITY_BLOCKERS.has(id))out.push('priority-blocker');
 if(BOOST_BLOCKERS.has(id))out.push('stat-drop-blocker');
 return out;
}
function member(m){
 const moves=movesFor(m),form=m.mega;
 const active=(a)=>({
  id:a.id,types:sorted(a.types),stats:stats(a.stats),ability:a.ability??null,
  abilityCoverage:abilityCoverage(a.ability),abilityRoles:abilityRoles(a.ability)
 });
 return {slot:m.slot,base:active(m),mega:form?active(form):null,item:m.item??null,itemCoverage:itemCoverage(m.item,!!form),
  itemRoles:CHOICE_ITEMS[m.item]?['choice:'+CHOICE_ITEMS[m.item]]:[],
  // Preserve exact ordered move IDs; the pinned catalog fixes move data.
  // Role tokens are derived from actual supported mechanics, not guesses.
  moves:moves.map(x=>({id:x.id,supported:x.supported===true,roles:moveRoles(x),
   reason:x.supported?null:x.reason??'unmodeled',power:x.power??null,accuracy:x.accuracy??null,priority:x.priority??null})),
  roles:sorted(moves.flatMap(moveRoles))};
}
export function projectLearningContext(knowledge,input){
 const roster=knowledge.decisionRoster(input.draft),facts=knowledge.previewFacts(input.rivals);
 const provided=input.rivalDraft==null?null:knowledge.decisionRoster(input.rivalDraft);
 if(provided&&provided.some((x,i)=>x.id!==facts[i].species.id))throw Error('Rival draft does not match preview');
 const rival=provided?{kind:'caller-provided-builds',members:provided.map(member)}:
  {kind:'source-possibilities',members:facts.map(f=>({
   slot:f.slot,id:f.species.id,types:sorted(f.species.types),baseStats:stats(f.species.baseStats),
   abilities:sorted(f.abilities.map(x=>x.id)),megas:sorted(f.megas.map(x=>x.form.id)),
   possibleRoles:unique(f.moves.flatMap(x=>moveRoles(moveCapability(x,{reserveMode:true})))),
   unsupportedMoves:f.moves.filter(x=>!moveCapability(x,{reserveMode:true}).supported).length
  }))};
 const modes=teamModeReport(roster).profiles.map(p=>({activeMega:p.activeMega,
  links:p.links.map(x=>({kind:x.kind,sourceSlot:x.sourceSlot,consumerSlot:x.consumerSlot,source:x.source,consumer:x.consumer})),
  modes:p.modes.map(x=>({kind:x.kind,setters:x.setters,attackers:x.attackers}))}));
 return {scope:'learning-context-features-v1',own:roster.map(member),rival,modes,
  catalogSha256:input.catalogSha256,season:input.season,regulation:input.regulation,
  historyUsed:false,rankingActive:false,probabilities:null,officialLegality:'unknown'};
}
