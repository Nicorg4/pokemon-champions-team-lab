// M31: I5b opponent capability coverage, separate from historical priors.
// Stress variants are possible moves, never observed or statistically likely
// sets. Existing M16/M23 hypothesis generator and snapshots stay unchanged.
import {compareResolvedOpenings,resolvedContinuation,planLabel,compactBoard} from './native-decision.mjs';
import {moveCapability,abilityCoverage,itemCoverage,IMMUNE_ABILITIES,PRIORITY_BLOCKERS,WEATHER_ABILITIES,TERRAIN_ABILITIES} from './native-capabilities.mjs';
import {eff} from '../domain/types.mjs';
import {opponentScenarios,revealScenarios,expandReserveScenarios,combinations} from './native-opponent.mjs';
import {initializeBoard,actionCandidates,createDamageOracle,simulateTurn,boardValue,actionThreat} from './native-turn.mjs';

export function threatKeys(move){
 const m=moveCapability(move,{reserveMode:true});
 if(!m.supported)return [];
 if(m.kind!=='damage')return [m.kind+(m.value?':'+m.value:m.screen?':'+m.screen:m.status?':'+m.status:m.boosts?':'+Object.entries(m.boosts).sort().map(([k,v])=>k+v).join(','):'')];
 const out=[];
 if(m.flinch)out.push('flinch:first-turn');
 if(m.firstOnly&&!m.flinch)out.push('first-turn-offense');
 if(m.priority>0)out.push('priority-damage:'+m.type);
 if(m.breaksProtect)out.push('break-protection');
 if(m.pivot)out.push('damage-pivot');
 if(m.clearTerrain)out.push('clear-terrain');
 if(m.terrainPriority)out.push('terrain-priority:'+m.terrainPriority);
 if(['allAdjacent','allAdjacentFoes'].includes(m.target))out.push('spread:'+m.type);
 if((m.targetBoosts?.Spe??0)<0||m.secondary?.some(s=>(s.boosts?.Spe??0)<0))out.push('speed-drop');
 if(Object.entries(m.targetBoosts??{}).some(([k,v])=>k!=='Spe'&&v<0)||m.secondary?.some(s=>Object.entries(s.boosts??{}).some(([k,v])=>k!=='Spe'&&v<0)))out.push('stat-drop');
 for(const s of m.secondary??[])if(s.status)out.push('status:'+s.status);
 return [...new Set(out)].sort();
}
const signature=xs=>[...new Set(xs.flatMap(threatKeys))].sort();
const byId=(a,b)=>a.id.localeCompare(b.id,'en');
function uncovered(fact,scenarios){
 const possible=signature(fact.moves);
 const represented=signature(scenarios.flatMap(s=>s.pair.filter(m=>m.slot===fact.slot).flatMap(m=>m.moves)));
 return {slot:fact.slot,name:fact.species.name,possible,represented,missing:possible.filter(k=>!represented.includes(k)),
  unsupportedMoves:fact.moves.filter(m=>!moveCapability(m,{reserveMode:true}).supported).length};
}
export function opponentThreatCoverage(knowledge,names,{rivalDraft=null}={}){
 const facts=knowledge.previewFacts(names),base=opponentScenarios(knowledge,names,{rivalDraft,reserveMode:true});
 // With supplied builds, do not augment from learnsets or assert hidden moves.
 const rows=facts.map(f=>uncovered(rivalDraft?{...f,moves:base.scenarios.flatMap(s=>s.pair.filter(m=>m.slot===f.slot).flatMap(m=>m.moves)).filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i)}:f,base.scenarios));
 return {scope:'opponent-threat-coverage-v1',evidence:rivalDraft?'caller-provided-builds':'source-possibility',probabilities:null,rankingActive:false,
  hypotheses:base.scenarios.length,rows,missing:rows.reduce((n,r)=>n+r.missing.length,0)};
}
export function expandedThreatHypotheses(knowledge,names,reveal,{rivalDraft=null,maxBoards=96}={}){
 if(!Number.isInteger(maxBoards)||maxBoards<6||maxBoards>96)throw Error('Invalid threat board bound');
 const facts=knowledge.previewFacts(names);
 const initial=revealScenarios(opponentScenarios(knowledge,names,{rivalDraft,reserveMode:true}),reveal);
 const baseline=expandReserveScenarios(initial),before=facts.filter(f=>reveal.includes(f.slot)).map(f=>uncovered(rivalDraft?{...f,moves:initial.scenarios.flatMap(s=>s.pair.filter(m=>m.slot===f.slot).flatMap(m=>m.moves)).filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i)}:f,initial.scenarios));
 if(baseline.scenarios.length>maxBoards)throw Error('Baseline exceeds board bound; no silent pruning');
 const added=[],represented=new Map(before.map(r=>[r.slot,new Set(r.represented)]));
 if(!rivalDraft){
  // One move replacement in an original non-Mega bulk hypothesis. Preserve
  // all baseline profiles; no powerset of mutually incompatible moves.
  const seed=initial.scenarios.find(s=>s.mega===null&&s.id.endsWith('|1|base'))??initial.scenarios.find(s=>s.mega===null);
  // Give both revealed actors an opportunity under a shared board cap.
  // Choose by distinct missing mechanisms, not species or usage frequency.
  const pools=before.map(row=>{
   const source=seed?.pair.find(m=>m.slot===row.slot),f=facts.find(x=>x.slot===row.slot);
   return {row,source,moves:source?[...f.moves].filter(m=>!source.moves.some(x=>x.id===m.id)).sort(byId):[]};
  });
  let progress=true;
  while(progress&&baseline.scenarios.length+6*(added.length+1)<=maxBoards){
   progress=false;
   for(const {row,source,moves:pool} of pools){
    if(baseline.scenarios.length+6*(added.length+1)>maxBoards)break;
    if(!source?.moves.length)continue;
    const seen=represented.get(row.slot);
    const choices=pool.map(move=>({move,novel:threatKeys(move).filter(k=>!seen.has(k))})).filter(x=>x.novel.length).sort((a,b)=>b.novel.length-a.novel.length||byId(a.move,b.move));
    if(!choices.length)continue;
    const {move,novel}=choices[0];
    const candidates=source.moves.map((m,i)=>({m,i})).filter(x=>moveCapability(x.m,{reserveMode:true}).kind!=='damage');
    const index=candidates.at(-1)?.i??source.moves.length-1;
    const moves=source.moves.map((m,i)=>i===index?move:m);
    const pair=seed.pair.map(m=>m.slot===row.slot?{...m,moves,assumption:{...m.assumption,kind:'one-move-coverage-stress',moves:moves.map(x=>x.id)}}:m);
    added.push({...seed,id:seed.id+'|threat|'+row.slot+'|'+move.id,pair,evidence:'source-possibility-single-substitution',assumptions:[{slot:row.slot,addedMove:move.id,replacedMove:source.moves[index].id,reason:novel[0],mechanisms:novel}]});
    for(const k of signature(moves))seen.add(k);
    progress=true;
   }
  }
 }
 const expanded=expandReserveScenarios({...initial,scenarios:added});
 return {scope:'one-move-coverage-stress-v1',probabilities:null,rankingActive:false,evidence:baseline.coverage.kind,
  baseline:baseline.scenarios,added:expanded.scenarios,rows:before.map(r=>({...r,addedFamilies:added.filter(s=>s.assumptions[0].slot===r.slot).length,remaining:r.missing.filter(k=>!represented.get(r.slot).has(k))})),
  limits:['Unweighted source-possibility stress, not an observed or validated joint set. One move replacement only. All six reserve pairs retained for each included profile. No omitted ability/item/late-Mega coverage claim.']};
}
// I5b tacticalRivalMovePool / rivalAbilityResponseRisk intent: match
// offensive possibilities to the actual locked Bring 4, plus separate
// single-factor ability/item stress. No imported usage weights.
const mixedAxes=['control','offense','ability','item'];
const evidenceAxes=['observed',...mixedAxes];
const itemStress=['focussash','choicescarf','choiceband','choicespecs','assaultvest','covertcloak','airballoon','clearamulet','safetygoggles','sitrusberry','lifeorb'];
const ordinary=m=>{const x=moveCapability(m,{reserveMode:true});return x.kind==='damage'&&x.supported?x:null;};
const offenseKey=m=>m.type+':'+m.category;
function pressure(move,attacker,defenders){
 const m=ordinary(move);if(!m)return 0;
 return Math.max(0,...defenders.map(d=>{
  if(IMMUNE_ABILITIES[d.ability]===m.type||m.type==='Ground'&&d.item==='airballoon')return 0;
  const attack=m.category==='Physical'?'Atk':'SpA',defense=m.category==='Physical'?'Def':'SpD';
  return m.power*(m.accuracy===true?1:m.accuracy/100)*(attacker.types.includes(m.type)?1.5:1)*eff(m.type,d.types)*attacker.stats[attack]/Math.max(1,d.stats[defense])*(['allAdjacent','allAdjacentFoes'].includes(m.target)?.75:1);
 }));
}
function abilityRelevance(id,defenders){
 const attacks=defenders.flatMap(d=>d.moves.map(ordinary).filter(Boolean));
 return Number(attacks.some(m=>IMMUNE_ABILITIES[id]===m.type))*4+
  Number(PRIORITY_BLOCKERS.has(id)&&attacks.some(m=>m.priority>0))*3+
  Number(!!WEATHER_ABILITIES[id]||!!TERRAIN_ABILITIES[id])*2;
}
function relevantItem(id,source,defenders){
 const attacks=source.moves.map(ordinary).filter(Boolean),incoming=defenders.flatMap(d=>d.moves.map(ordinary).filter(Boolean));
 if(id==='choiceband')return attacks.some(m=>m.category==='Physical');
 if(id==='choicespecs')return attacks.some(m=>m.category==='Special');
 if(id==='assaultvest')return attacks.length>0&&incoming.some(m=>m.category==='Special');
 if(id==='airballoon')return incoming.some(m=>m.type==='Ground')&&eff('Ground',source.types)>0&&IMMUNE_ABILITIES[source.ability]!=='Ground';
 if(id==='covertcloak')return incoming.some(m=>m.flinch||m.secondary?.length);
 if(id==='clearamulet')return defenders.some(d=>d.ability==='intimidate'||d.moves.some(m=>{const x=moveCapability(m,{reserveMode:true});return x.kind==='parting'||Object.values(x.targetBoosts??{}).some(v=>v<0)||x.secondary?.some(s=>Object.values(s.boosts??{}).some(v=>v<0));}));
 if(id==='safetygoggles')return defenders.some(d=>d.moves.some(m=>moveCapability(m,{reserveMode:true}).powder));
 return attacks.length>0||['focussash','choicescarf','sitrusberry'].includes(id);
}
// Match the local journal's immutable preview receipt and context.
export function admissiblePriorObservations(report,context,names){
 if(!report)return null;
 if(!context||report.scope!=='prior-finalized-opponent-observations-v1'||!context.previewId||!context.previewSha256||!context.cutoff||
    report.previewId!==context.previewId||report.previewSha256!==context.previewSha256||report.cutoff!==context.cutoff||
    report.season!==context.season||report.regulation!==context.regulation||report.catalogSha256!==context.catalogSha256||
    report.probabilities!==null||report.rankingActive!==false||!Array.isArray(report.rows)||report.rows.length!==6||report.rows.some((r,i)=>r.name!==names[i]))
   throw Error('Prior observation report does not match locked preview');
 return report;
}
// Only repair demonstrably blocked *rival* initial Mega hypotheses, not
// arbitrary null boards. The no-Mega entry probe is the same modeled
// mechanic used by initializeBoard, not a species-specific policy.
export function resolveRivalEntryModes(initial,facts,defenders,{supplied=false}={}){
 const own=defenders.slice(0,2),scenarios=[],adjustments=[];
 for(const s of initial.scenarios){
  if(s.mega===null){scenarios.push(s);continue;}
  const member=s.pair.find(m=>m.slot===s.mega);
  if(!member?.mega){scenarios.push(s);continue;}
  const probe=initializeBoard(own,s.pair,null,null);
  const actor=probe?.actors.find(a=>a.id==='r'+s.mega);
  if(!actor?.swallowedBy||!actor.blocked){scenarios.push(s);continue;}
  const fact=facts.find(f=>f.slot===member.slot),alternatives=supplied?[]:fact.abilities.map(a=>a.id).filter(id=>id!==member.ability).sort((a,b)=>(abilityCoverage(a)==='unmodeled')-(abilityCoverage(b)==='unmodeled')||a.localeCompare(b,'en'));
  const feasible=[];
  for(const id of alternatives){
   const changed={...member,ability:id,assumption:{...member.assumption,ability:id,entryMode:'compatible-base-ability-for-initial-mega'}};
   const pair=s.pair.map(m=>m.slot===member.slot?changed:m);
   if(initializeBoard(own,pair,null,s.mega))feasible.push({id,pair});
  }
  const replacement=feasible[0];
  if(replacement){
   const id=s.id+'|entry-ability|'+replacement.id;
   scenarios.push({...s,id,pair:replacement.pair,assumptions:[...s.assumptions,{slot:member.slot,previousAbility:member.ability,ability:replacement.id,reason:'initial-mega-blocked-by-entry',unweighted:true}]});
   adjustments.push({original:s.id,replacement:id,slot:member.slot,reason:'initial-mega-blocked-by-entry',previousAbility:member.ability,ability:replacement.id,otherFeasibleAbilities:feasible.slice(1).map(x=>x.id),supplied:false});
  }else{
   // The selected immediate Mega action is infeasible in this modeled
   // entry state. Keep the original base-mode hypotheses (and the
   // same selected stone as a separate no-Mega possibility if absent).
   const id=s.id+'|entry-blocked-no-mega';
   const signature=p=>p.map(m=>[m.slot,m.ability,m.item,m.moves.map(x=>x.id).join(','),JSON.stringify(m.stats)].join(':')).join('|');
   const duplicate=[...scenarios,...initial.scenarios].find(x=>x.mega===null&&signature(x.pair)===signature(s.pair));
   if(!duplicate)scenarios.push({...s,id,mega:null,assumptions:[...s.assumptions,{slot:member.slot,reason:'initial-mega-blocked-by-entry',initialMega:false}]});
   adjustments.push({original:s.id,replacement:duplicate?.id??id,slot:member.slot,reason:'initial-mega-blocked-by-entry',previousAbility:member.ability,ability:member.ability,otherFeasibleAbilities:[],supplied,initialMega:false});
  }
 }
 return {...initial,scenarios,entryFeasibility:{adjustments,originalFamilies:initial.scenarios.length,resolvedFamilies:scenarios.length,modeledEntryOnly:true},coverage:{...initial.coverage,scenarioCount:scenarios.length}};
}
// Scoped to one preview input, never cached across matches or catalog changes.
function prepareMixedUniverse(knowledge,names,{rivalDraft=null,prior=null,priorContext=null,all=null}={}){
 const admitted=admissiblePriorObservations(prior,priorContext,names),facts=knowledge.previewFacts(names),items=knowledge.lists().items;
 const sourceItems=new Set(items.filter(i=>!Object.keys(i.megaStone??{}).length&&itemCoverage(i.id)==='partial').map(i=>i.id));
 return {admitted,facts,items,sourceItems,all:all??opponentScenarios(knowledge,names,{rivalDraft,reserveMode:true}),rivalDraft};
}
export function mixedThreatHypotheses(knowledge,names,reveal,defenders,{rivalDraft=null,maxBoards=96,prior=null,priorContext=null}={}){
 return mixedFromUniverse(prepareMixedUniverse(knowledge,names,{rivalDraft,prior,priorContext}),reveal,defenders,maxBoards);
}
function mixedFromUniverse({admitted,facts,items,sourceItems,all,rivalDraft},reveal,defenders,maxBoards){
 if(!Number.isInteger(maxBoards)||maxBoards<6||maxBoards>96)throw Error('Invalid threat board bound');
 if(!Array.isArray(defenders)||![4,6].includes(defenders.length)||defenders.some(d=>!d.stats||!d.types||!d.moves))throw Error('Expected four locked defenders or six preview defenders');
 const raw=revealScenarios(all,reveal),initial=resolveRivalEntryModes(raw,facts,defenders,{supplied:!!rivalDraft}),base=expandReserveScenarios(initial);
 if(base.scenarios.length>maxBoards)throw Error('Baseline exceeds board bound; no silent pruning');
 const seed=initial.scenarios.find(s=>s.mega===null&&s.id.endsWith('|1|base'))??initial.scenarios.find(s=>s.mega===null);
 const rows=[],pools=[],added=[];
 for(const f of facts.filter(f=>reveal.includes(f.slot))){
  const represented=initial.scenarios.flatMap(s=>s.pair.filter(m=>m.slot===f.slot)),source=seed?.pair.find(m=>m.slot===f.slot);
  const actualMoves=represented.flatMap(m=>m.moves),poolMoves=rivalDraft?actualMoves:f.moves;
  const control=uncovered({...f,moves:poolMoves},initial.scenarios);
  const actualOffense=new Set(actualMoves.map(ordinary).filter(Boolean).map(offenseKey));
  const possibleOffense=[...new Set(poolMoves.map(ordinary).filter(Boolean).map(offenseKey))].sort();
  const abilities=[...new Set(represented.map(m=>m.ability).filter(Boolean))].sort();
  const possibleAbilities=rivalDraft?abilities:f.abilities.map(a=>a.id).filter(id=>abilityCoverage(id)==='partial').sort();
  const missingAbilities=possibleAbilities.filter(id=>!abilities.includes(id));
  const actualItems=[...new Set(represented.map(m=>m.item).filter(Boolean))].sort();
  const possibleItems=rivalDraft?actualItems:!source||source.item||f.species.requiredItems?.length?[]:itemStress.filter(id=>sourceItems.has(id)&&relevantItem(id,source,defenders));
  const axes={control:{possible:control.possible,represented:control.represented,missing:control.missing},
   offense:{possible:possibleOffense,represented:[...actualOffense].sort(),missing:possibleOffense.filter(k=>!actualOffense.has(k))},
   ability:{possible:possibleAbilities,represented:abilities,missing:missingAbilities},
   item:{possible:possibleItems,represented:actualItems,missing:possibleItems.filter(id=>!actualItems.includes(id))}};
  const row={...control,axes,addedFamilies:0,observed:{eligible:[],ignored:[],remaining:[]}};rows.push(row);
  if(rivalDraft||!source)continue;
  const seen=new Set(source.moves.map(m=>m.id)),moves=f.moves.filter(m=>!seen.has(m.id));
  const choices=[];
  for(const m of moves){
   const keys=threatKeys(m).filter(k=>control.missing.includes(k)),o=ordinary(m);
   if(keys.length)choices.push({axis:'control',key:m.id,mechanisms:keys,move:m,score:keys.length});
   if(o&&axes.offense.missing.includes(offenseKey(o)))choices.push({axis:'offense',key:m.id,mechanisms:[offenseKey(o)],move:m,score:pressure(m,source,defenders)});
  }
  for(const id of missingAbilities)choices.push({axis:'ability',key:id,mechanisms:[id],ability:id,score:abilityRelevance(id,defenders)});
  for(const id of axes.item.missing)choices.push({axis:'item',key:id,mechanisms:[id],item:id,score:itemStress.length-itemStress.indexOf(id)});
  const observed=admitted?.rows[f.slot-1]?.sameSeason;
  if(observed){
   // Exact case-insensitive ID/name only; never pool spelling aliases.
   const repeated=(field,list,axis)=>{
    const index=new Map(list.flatMap(x=>[[x.id.toLowerCase(),x],[x.name.toLowerCase(),x]])),best=new Map();
    for(const x of observed[field]?.labels??[]){
     if(typeof x.label!=='string'||!Number.isInteger(x.sessions)||x.sessions<2||x.sessions>observed.previews)continue;
     const record=index.get(x.label.trim().toLowerCase());
     if(!record){row.observed.ignored.push({kind:axis,label:x.label,reason:'not-in-current-source-or-shortlist'});continue;}
     if((best.get(record.id)?.sessions??0)<x.sessions)best.set(record.id,{record,sessions:x.sessions});
    }
    return [...best.values()];
   };
   const actualIds=new Set(actualMoves.map(m=>m.id));
   for(const {record:m,sessions} of repeated('moves',f.moves,'move')){
    if(actualIds.has(m.id))continue;
    if(!moveCapability(m,{reserveMode:true}).supported){row.observed.ignored.push({kind:'move',label:m.id,reason:'not-modeled'});continue;}
    choices.push({axis:'observed',factor:'move',key:m.id,mechanisms:['move:'+m.id],move:m,score:sessions,sessions});
   }
   for(const {record:a,sessions} of repeated('abilities',f.abilities,'ability')){
    if(abilities.includes(a.id))continue;
    if(!missingAbilities.includes(a.id)){row.observed.ignored.push({kind:'ability',label:a.id,reason:'not-modeled'});continue;}
    choices.push({axis:'observed',factor:'ability',key:a.id,mechanisms:['ability:'+a.id],ability:a.id,score:sessions,sessions});
   }
   for(const {record:i,sessions} of repeated('items',items.filter(i=>possibleItems.includes(i.id)),'item'))
    choices.push({axis:'observed',factor:'item',key:i.id,mechanisms:['item:'+i.id],item:i.id,score:sessions,sessions});
   row.observed.eligible=choices.filter(c=>c.axis==='observed').map(c=>({factor:c.factor,key:c.key,sessions:c.sessions}));
  }
  for(const axis of evidenceAxes)pools.push({axis,row,source,choices:choices.filter(c=>c.axis===axis),seen:new Set(axes[axis]?.represented??[])});
 }
 // Interleave factor classes and both slots. One independent change from
 // a named baseline; no cross product, no invented joint usage set.
 // Rotate axes across slots so a tight budget is not consumed by slot 1.
 const ordered=[...pools.filter(p=>p.axis==='observed'),...mixedAxes.flatMap((axis,i)=>{const lane=pools.filter(p=>p.axis===axis);return i%2?lane.reverse():lane;})];
 const addedFactors=new Set();
 const factorKey=c=>(c.move?'move':c.ability?'ability':'item')+':'+c.key;
 let progress=true;
 while(progress&&base.scenarios.length+6*(added.length+1)<=maxBoards){
  progress=false;
  for(const q of ordered){
   if(base.scenarios.length+6*(added.length+1)>maxBoards)break;
   const eligible=q.choices.filter(c=>c.mechanisms.some(k=>!q.seen.has(k))&&!addedFactors.has(q.row.slot+':'+factorKey(c))).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key,'en'));
   const choice=eligible[0];if(!choice)continue;
   let replacement={...q.source},change;
   if(choice.move){
    const indices=q.source.moves.map((m,i)=>({m,i})).filter(x=>!ordinary(x.m)),index=indices.at(-1)?.i??q.source.moves.length-1;
    replacement.moves=q.source.moves.map((m,i)=>i===index?choice.move:m);
    change={addedMove:choice.key,replacedMove:q.source.moves[index].id};

   }else if(choice.ability){replacement.ability=choice.ability;change={ability:choice.ability,previousAbility:q.source.ability};}
   else {replacement.item=choice.item;change={item:choice.item,previousItem:q.source.item};}
   replacement.assumption={...q.source.assumption,kind:'single-factor-mixed-stress',moves:replacement.moves.map(m=>m.id),ability:replacement.ability,item:replacement.item};
   addedFactors.add(q.row.slot+':'+factorKey(choice));
   const assumption={slot:q.row.slot,axis:q.axis,mechanisms:choice.mechanisms,...change,...(choice.sessions?{priorSessions:choice.sessions,priorSource:'repeated-same-season-report'}:{})};
   added.push({...seed,id:seed.id+'|mixed|'+q.row.slot+'|'+q.axis+'|'+choice.key,pair:seed.pair.map(m=>m.slot===q.row.slot?replacement:m),evidence:'source-possibility-single-factor',assumptions:[assumption]});
   q.row.addedFamilies++;progress=true;
   for(const lane of pools.filter(l=>l.row.slot===q.row.slot)){
    const keys=lane.axis==='observed'?[factorKey(choice)]:lane.axis==='control'?signature(replacement.moves):lane.axis==='offense'?replacement.moves.map(ordinary).filter(Boolean).map(offenseKey):lane.axis==='ability'?[replacement.ability]:[replacement.item];
    for(const k of keys)if(k)lane.seen.add(k);
   }
  }
 }
 for(const row of rows){
  for(const axis of mixedAxes){const lane=pools.find(p=>p.row===row&&p.axis===axis),a=row.axes[axis];a.remaining=a.missing.filter(k=>!lane?.seen.has(k));a.addedFamilies=added.filter(s=>s.assumptions[0].slot===row.slot&&s.assumptions[0].axis===axis).length;}
  row.remaining=row.axes.control.remaining;
  row.observed.remaining=row.observed.eligible.filter(x=>!addedFactors.has(row.slot+':'+x.factor+':'+x.key));
 }
 return {scope:'mixed-factor-coverage-stress-v1',rankingActive:false,probabilities:null,evidence:base.coverage.kind,baseline:base.scenarios,added:expandReserveScenarios({...initial,scenarios:added}).scenarios,rows,entryFeasibility:initial.entryFeasibility,prior:admitted?{previewId:admitted.previewId,previewSha256:admitted.previewSha256,cutoff:admitted.cutoff,season:admitted.season,minimumRepeatedSessions:2,truncated:admitted.truncated===true,used:!rivalDraft&&added.some(s=>s.assumptions[0].priorSessions),observations:admitted}:null,
  limits:['Single-factor substitutions on non-Mega bulk baseline; no joint ability/item/move or late Mega coverage.','Offensive type/category classes are not all moves; rough pressure against locked Bring 4 prioritizes representative attacks, not a calibrated damage or usage probability.','Item shortlist limited to modeled, source-available and mechanically applicable items; no item prediction.','Supplied builds never augmented; all six reserve siblings retained per family. Entry-blocked immediate Mega variants explicitly replaced with feasible ability or no-Mega mode under modeled entry mechanics.']};
}
const actionKey=a=>[a.actor,a.kind,a.move??'',a.target??'',a.replacement??''].join('|');
function responses(b,oracle,cap,{memoize=true}={}){
 const lists=b.actors.filter(a=>a.side==='rival').map(a=>actionCandidates(b,a));
 if(lists.length!==2)return {plans:[],total:0,actionsAvailable:0,actionsCovered:0};
 // Joint threat is additive on this unchanged board. Cache exact actions.
 const cache=new Map(),threat=a=>{if(!memoize)return actionThreat(b,a,oracle);const k=actionKey(a);if(!cache.has(k))cache.set(k,actionThreat(b,a,oracle));return cache.get(k);};
 const rows=lists[0].flatMap(a=>lists[1].filter(d=>!a.replacement||a.replacement!==d.replacement).map(d=>({plan:[a,d],threat:threat(a)+threat(d),key:[a,d].map(actionKey).join()}))).sort((a,b)=>b.threat-a.threat||a.key.localeCompare(b.key,'en'));
 const selected=[],used=new Set(),seen=new Set();
 while(selected.length<cap){
  let best=null,novel=-1;
  for(const r of rows){if(used.has(r))continue;const n=r.plan.filter(a=>!seen.has(actionKey(a))).length;if(n>novel){best=r;novel=n;if(n===2)break;}}
  if(!best)break;
  selected.push(best.plan);used.add(best);for(const a of best.plan)seen.add(actionKey(a));
 }
 return {plans:selected,total:rows.length,actionsAvailable:new Set(rows.flatMap(r=>r.plan.map(actionKey))).size,actionsCovered:seen.size};
}
function lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards,variantMode='control',prior=null,priorContext=null}){
 const {bring,lead,mega}=selection,roster=knowledge.decisionRoster(draft);
 if(!Array.isArray(bring)||bring.length!==4||new Set(bring).size!==4||bring.some(x=>!roster.some(m=>m.slot===x))||!Array.isArray(lead)||lead.length!==2||new Set(lead).size!==2||lead.some(x=>!bring.includes(x))||mega!==null&&(!lead.includes(mega)||!roster.find(m=>m.slot===mega)?.mega))throw Error('Invalid locked selection');
 const own=lead.map(s=>roster.find(m=>m.slot===s)),reserve=bring.filter(s=>!lead.includes(s)).map(s=>roster.find(m=>m.slot===s));
 if(!['control','mixed'].includes(variantMode))throw Error('Invalid threat variant mode');
 const defenders=[...own,...reserve].map(m=>m.slot===mega?{...m,types:m.mega.types,stats:m.mega.stats,ability:m.mega.ability}:m);
 const h=variantMode==='mixed'?mixedThreatHypotheses(knowledge,names,reveal,defenders,{rivalDraft,maxBoards,prior,priorContext}):expandedThreatHypotheses(knowledge,names,reveal,{rivalDraft,maxBoards});
 return {h,boards:scenarios=>scenarios.map(s=>({id:s.id,board:initializeBoard(own,s.pair,mega,s.mega,{ownReserve:reserve,rivalReserve:s.reserve})}))};
}
function validatePlans(plans,lead,responseCap){
 if(!Number.isInteger(responseCap)||responseCap<2||responseCap>32||!Array.isArray(plans)||!plans.length||plans.length>4)throw Error('Invalid audit bounds');
 if(plans.some(p=>!Array.isArray(p)||p.length!==2||new Set(p.map(a=>a.actor)).size!==2||p.some(a=>!lead.includes(Number(a.actor?.slice(1)))||a.actor?.[0]!=='o')))throw Error('Expected fixed own lead plans');
}
// Observe resolved consequences, never infer setup success merely from a
// move being selected. Shared Trick Room can be toggled twice. Stage changes
// at close are net changes, not causal attribution to one action.
export function resolvedModeOutcomes(initial,actions,result){
 const rows=[];
 for(const a of actions){
  const actor=initial.actors.find(x=>x.id===a.actor),m=actor?.moves.find(x=>x.id===a.move);
  if(!m||!['tailwind','trickroom','boost','screen'].includes(m.kind))continue;
  const after=result.actors.find(x=>x.id===actor.id);
  const acted=result.trace.some(x=>x.type==='act'&&x.actor===a.actor&&x.move===a.move);
  const cancelled=result.trace.some(x=>x.type==='cancel'&&x.actor===a.actor&&x.move===a.move);
  const endActive=m.kind==='trickroom'?result.field.trickRoom>0:m.kind==='tailwind'?result.field[actor.side].tailwind>0:m.kind==='screen'?result.field[actor.side][m.screen]>0:
   !!after&&after.hp>0&&!after.swallowedBy&&Object.keys(m.boosts??{}).some(k=>after.stages[k]>actor.stages[k]);
  rows.push({side:actor.side,kind:m.kind,acted,cancelled,endActive,actorSurvives:!!after&&after.hp>0&&!after.swallowedBy});
 }
 return rows;
}
function accumulateModes(target,rows){
 for(const r of rows){
  const key=r.side+':'+r.kind,entry=target[key]??={selected:0,acted:0,cancelled:0,endActive:0,actorSurvives:0};
  entry.selected++;for(const k of ['acted','cancelled','endActive','actorSurvives'])entry[k]+=Number(r[k]);
 }
}
function legalPlan(b,p,available=null){
 if(!b||!Array.isArray(p)||p.length!==2||new Set(p.map(a=>a.actor)).size!==2||p[0].replacement&&p[0].replacement===p[1].replacement)return false;
 return p.every(a=>{if(available)return available.get(a.actor)?.has(actionKey(a))??false;const actor=b.actors.find(x=>x.id===a.actor&&x.side==='ours');return !!actor&&actionCandidates(b,actor).some(x=>actionKey(x)===actionKey(a));});
}
function evaluateBoards(boards,plans,oracle,responseCap,{details=false,prepared=null,reference=false}={}){
  const rows=plans.map((_,i)=>({index:i,worst:null,mean:null,branches:0,unsupported:0,unsupportedExamples:[],witness:null,sum:0,modes:{}}));
  let covered=0;const excluded=[];const responseCoverage={sampled:0,available:0,actionsCovered:0,actionsAvailable:0};
  for(const {id,board:b} of boards){
   if(!b){excluded.push({id,reason:'unresolved-board'});continue;}
   const cached=prepared?.get(b),sample=cached?.sample??responses(b,oracle,responseCap,{memoize:!reference}),q=sample.plans;if(!q.length){excluded.push({id,reason:'no-rival-response'});continue;}covered++;
   const available=reference?null:cached?.available??new Map(b.actors.filter(a=>a.side==='ours').map(a=>[a.id,new Set(actionCandidates(b,a).map(actionKey))]));
   responseCoverage.sampled+=q.length;responseCoverage.available+=sample.total;responseCoverage.actionsCovered+=sample.actionsCovered;responseCoverage.actionsAvailable+=sample.actionsAvailable;
   for(const [i,p] of plans.entries()){
    const row=rows[i];
    if(!legalPlan(b,p,available)){row.unsupported++;if(row.unsupportedExamples.length<8)row.unsupportedExamples.push(id);continue;}
    for(const r of q){
     const x=simulateTurn(b,[...p,...r],oracle,{rollMode:'stress',tie:'rival-first'}),value=boardValue(x,oracle,{dedupeThreats:true}),v=value.score;
     row.branches++;row.sum+=v;accumulateModes(row.modes,resolvedModeOutcomes(b,[...p,...r],x));
     if(row.worst===null||v<row.worst){row.worst=v;row.witness={scenario:id,opponent:r,trace:x.trace};if(details)row.worstCase={scenario:id,value,board:compactBoard(x),opponent:planLabel(r,b),trace:x.trace};}
    }
   }
  }
  for(const r of rows){r.mean=r.branches?r.sum/r.branches:null;delete r.sum;}
  return {hypotheses:boards.length,covered,excluded,responseCoverage,plans:rows};
 }

// M31.16: strict common-action search, deliberately separate from M23.
// First intersect selectable actions, then bound the joint plan pool.
// No outcome from hidden/withheld boards participates in this search.
export function searchCommonOpenings(boards,{ownCap=8,responseCap=6,seedPlan=null,reference=false}={}){
 if(!Array.isArray(boards)||!boards.length||boards.length>96||!Number.isInteger(ownCap)||ownCap<2||ownCap>24||!Number.isInteger(responseCap)||responseCap<2||responseCap>32)throw Error('Invalid common search bounds');
 const oracle=createDamageOracle({keyMode:'compact',pressureMode:'direct'}),excluded=[],contexts=[];
 const actorIds=boards.find(x=>x.board)?.board.actors.filter(x=>x.side==='ours').map(x=>x.id).sort()??[];
 for(const {id,board:b} of boards){
  if(!b){excluded.push({id,reason:'unresolved-board'});continue;}
  const ids=b.actors.filter(x=>x.side==='ours').map(x=>x.id).sort();
  if(ids.length!==2||ids.join()!==actorIds.join()){excluded.push({id,reason:'inconsistent-own-lead'});continue;}
  const lists=actorIds.map(id=>actionCandidates(b,b.actors.find(x=>x.id===id)));
  const sample=responses(b,oracle,responseCap,{memoize:!reference});
  if(!sample.plans.length){excluded.push({id,reason:'no-rival-response'});continue;}
  if(lists.some(l=>!l.length)){excluded.push({id,reason:'no-own-action'});continue;}
  contexts.push({id,board:b,lists,sample,available:new Map(actorIds.map((id,i)=>[id,new Set(lists[i].map(actionKey))]))});
 }
 const common=actorIds.map((id,i)=>{
  const maps=contexts.map(c=>new Map(c.lists[i].map(a=>[actionKey(a),a])));
  return {actor:id,available:maps.map(m=>m.size),actions:maps.length?[...maps[0]].filter(([k])=>maps.every(m=>m.has(k))).map(([,a])=>a):[]};
 });
 const scope={hypotheses:boards.length,covered:contexts.length,excluded,commonActions:common.map(({actor,available,actions})=>({actor,minAvailable:available.length?Math.min(...available):0,maxAvailable:available.length?Math.max(...available):0,common:actions.length})),jointAvailable:0,jointEvaluated:0,probabilities:null};
 const fail=reason=>({status:reason,scope,candidate:null,metrics:{branches:0}});
 if(excluded.length||contexts.length!==boards.length)return fail('incomplete-board-coverage');
 if(common.length!==2||common.some(x=>!x.actions.length))return fail('no-common-action');
 const value=new Map(common.flatMap(c=>c.actions.map(a=>[actionKey(a),contexts.map(x=>actionThreat(x.board,a,oracle))])));
 const rank=plan=>{
  const [a,b]=plan.map(x=>value.get(actionKey(x))),scores=a.map((v,i)=>v+b[i]);
  return {plan,key:plan.map(actionKey).sort().join(';'),worst:Math.min(...scores),mean:scores.reduce((s,v)=>s+v,0)/scores.length};
 };
 const all=common[0].actions.flatMap(a=>common[1].actions.filter(b=>!a.replacement||a.replacement!==b.replacement).map(b=>rank([a,b]))).sort((a,b)=>b.worst-a.worst||b.mean-a.mean||a.key.localeCompare(b.key,'en'));
 scope.jointAvailable=all.length;
 if(!all.length)return fail('no-common-joint-plan');
 const selected=new Map(),seen=new Set();
 const add=r=>{if(r&&!selected.has(r.key)&&selected.size<ownCap){selected.set(r.key,r);for(const a of r.plan)seen.add(actionKey(a));}};
 if(seedPlan&&contexts.every(c=>legalPlan(c.board,seedPlan)))add(all.find(x=>x.key===seedPlan.map(actionKey).sort().join(';')));
 add(all[0]);
 // Reserve the best available joint plan targeting each visible slot;
 // target existence is already common, not inferred from one hidden set.
 for(const id of [...new Set(all.flatMap(r=>r.plan.map(a=>a.target).filter(Boolean)))].sort())add(all.find(r=>r.plan.every(a=>a.kind==='damage'&&(a.target===id||a.target===null))));
 while(selected.size<ownCap){
  let best=null,novel=-1;
  for(const r of all){if(selected.has(r.key))continue;const n=r.plan.filter(a=>!seen.has(actionKey(a))).length;if(n>novel){best=r;novel=n;if(n===2)break;}}
  if(!best)break;add(best);
 }
 const pool=[...selected.values()];scope.jointEvaluated=pool.length;
 // Score the exact same response sample used by the fixed-plan audit.
 const prepared=reference?null:new Map(contexts.map(c=>[c.board,c]));
 const result=evaluateBoards(boards,pool.map(x=>x.plan),oracle,responseCap,{details:true,prepared,reference});
 const ranked=result.plans.filter(x=>x.unsupported===0&&x.branches>0).map(x=>({...x,key:pool[x.index].key,plan:pool[x.index].plan,actions:planLabel(pool[x.index].plan,contexts[0].board)})).sort((a,b)=>b.worst-a.worst||b.mean-a.mean||a.key.localeCompare(b.key,'en'));
 const candidate=ranked[0]??null;
 return {status:candidate&&result.covered===boards.length?'conditional-comparison':'incomplete-plan-coverage',scope,candidate,alternative:ranked[1]??null,evaluation:{hypotheses:result.hypotheses,covered:result.covered,excluded:result.excluded,responseCoverage:result.responseCoverage},metrics:{branches:result.plans.reduce((n,x)=>n+x.branches,0)}};
}

// Existing UI/Register/journal contract; labels taken from a resolved board.
export function commonPlanView(p){
 if(!p)return null;
 const {key,plan,actions,worst,mean,branches,worstCase}=p;
 if(!Array.isArray(plan)||!Array.isArray(actions)||!worstCase)throw Error('Expected resolved common plan');
 return {key,plan,actions,worst,mean,branches,worstCase};
}
export function auditThreatPlans(knowledge,draft,names,reveal,selection,plans,{rivalDraft=null,maxBoards=96,responseCap=16,variantMode='control',prior=null,priorContext=null}={}){
 const {h,boards}=lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards,variantMode,prior,priorContext});
 validatePlans(plans,selection.lead,responseCap);
 const oracle=createDamageOracle(),group=scenarios=>evaluateBoards(boards(scenarios),plans,oracle,responseCap);
 return {scope:h.scope,variantMode,rankingActive:false,probabilities:null,responseCap,rows:h.rows,entryFeasibility:h.entryFeasibility??null,prior:h.prior??null,baseline:group(h.baseline),additional:group(h.added),limits:[...h.limits,'All-hit adverse rolls, bounded common opponent response pool. Fixed plans only; no reselection, no independent gameplay result. Unsupported plans counted, not interpreted as neutral.']};
}
 
// Paired T2 inspection of the union of the two held-out worst T1 witnesses.
// Neither witness affects selection. Both plans face the exact same initial
// hidden board and opponent actions. T2 remains conditional on resolved state.
function pairedContinuation(boards,plans,group,oracle){
 const witnesses=new Map();
 for(const p of group.plans){const w=p.witness;if(w)witnesses.set(w.scenario+'|'+w.opponent.map(actionKey).sort().join(';'),w);}
 const cases=[];
 for(const w of witnesses.values()){
  const b=boards.find(x=>x.id===w.scenario)?.board;if(!b)continue;
  const rows=plans.map((plan,index)=>{
   if(plan.some(a=>!actionCandidates(b,b.actors.find(x=>x.id===a.actor)).some(x=>actionKey(x)===actionKey(a))))return {index,status:'unsupported-t1',t1Score:null,t2Worst:null,coverage:0,branches:0};
   const x=simulateTurn(b,[...plan,...w.opponent],oracle,{rollMode:'stress',tie:'rival-first'});
   const v=boardValue(x,oracle,{dedupeThreats:true}),c=resolvedContinuation(x,oracle);
   const terminal=c.status==='terminal',coverage=terminal?1:c.best?.coverage??0;
   return {index,status:c.status,t1Score:v.score,t2Worst:terminal?c.value.score:coverage===1?c.best?.worst??null:null,coverage,branches:c.branches,
    boardAtT2:{oursAlive:[...x.actors,...x.reserves].filter(a=>a.side==='ours'&&a.hp>0).length,rivalAlive:[...x.actors,...x.reserves].filter(a=>a.side==='rival'&&a.hp>0).length,
     trickRoom:x.field.trickRoom,ownTailwind:x.field.ours.tailwind,rivalTailwind:x.field.rival.tailwind,weather:x.field.weather,terrain:x.field.terrain}};
  });
  cases.push({scenario:w.scenario,opponent:w.opponent,plans:rows,delta:rows.every(r=>r.t2Worst!==null)?rows[1].t2Worst-rows[0].t2Worst:null});
 }
 return {scope:'paired-held-witness-conditional-t2-v1',selectionUsed:false,cases,branches:cases.reduce((n,c)=>n+c.plans.reduce((s,p)=>s+p.branches,0),0),
  limits:['At most two distinct held-out worst T1 witnesses, not an exhaustive T2 search. Resolved hidden state and visible replacements are known for each conditional continuation. Not a live policy or win probability.']};
}

// Shadow selection only. Split by complete move-substitution family BEFORE
// candidate selection; no reserve sibling of a withheld variant can train it.
// Conservative experimental policy, chosen from training samples ONLY.
function comparablePlans(g){
 return !!g&&g.hypotheses>0&&g.covered===g.hypotheses&&g.plans?.length===2&&g.plans.every(p=>p.unsupported===0&&p.branches>0&&Number.isFinite(p.worst)&&Number.isFinite(p.mean))&&g.plans[0].branches===g.plans[1].branches;
}
export function trainingShadowGate(original,candidate,baseline,fit){
 const base={revision:'shadow-training-gate-v1',selectionUsedHoldout:false,automaticPromotion:false,selected:'original'};
 if(!comparablePlans(baseline)||!comparablePlans(fit))return {...base,reason:'incomplete-training-coverage'};
 if(original.map(actionKey).sort().join(';')===candidate.map(actionKey).sort().join(';'))return {...base,reason:'same-plan'};
 const deltas=[baseline,fit].map(g=>({worst:g.plans[1].worst-g.plans[0].worst,mean:g.plans[1].mean-g.plans[0].mean}));
 if(deltas.some(d=>d.worst<0||d.mean<0))return {...base,reason:'training-regression',deltas};
 if(!deltas.some(d=>d.worst>0))return {...base,reason:'no-worst-improvement',deltas};
 return {...base,selected:'candidate',reason:'training-nonregression-worst-improved',deltas};
}
export function searchThreatCandidate(knowledge,draft,names,reveal,selection,original,{rivalDraft=null,maxBoards=96,responseCap=16,variantMode='control',prior=null,priorContext=null}={}){
 const {h,boards}=lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards,variantMode,prior,priorContext});
 validatePlans([original],selection.lead,responseCap);
 const family=s=>s.id.split('|reserve|')[0],families=[...new Set(h.added.map(family))];
 const common={scope:'threat-shadow-candidate-v1',variantMode,entryFeasibility:h.entryFeasibility??null,prior:h.prior??null,rankingActive:false,probabilities:null,selectionUsedHoldout:false,independentGameEvidence:false,automaticPromotion:false};
 if(families.length<2)return {...common,status:'insufficient-variant-families',families:families.length,candidate:null};
 const heldIds=new Set();
 // Stratify by rival slot where enough families exist. Never split reserve siblings.
 const strata=variantMode==='mixed'?evidenceAxes.map(axis=>families.filter(id=>h.added.some(s=>family(s)===id&&s.assumptions[0].axis===axis))):h.rows.map(row=>families.filter(id=>h.added.some(s=>family(s)===id&&s.assumptions[0].slot===row.slot)));
 for(const fs of strata){
  if(fs.length>=2){const chosen=fs.filter((_,i)=>i%3===2);for(const id of chosen.length?chosen:[fs.at(-1)])heldIds.add(id);}}
 if(!heldIds.size)heldIds.add(families.at(-1));
 const fit=h.added.filter(s=>!heldIds.has(family(s))),held=h.added.filter(s=>heldIds.has(family(s)));
 const training=boards([...h.baseline,...fit]);
 const search=variantMode==='mixed'?searchCommonOpenings(training,{ownCap:16,responseCap,seedPlan:original}):compareResolvedOpenings(training,{ownPlans:16,rivalPlans:16,baselinePlans:8,baselineGroupPlans:8,baselineRivalPlans:6,holdoutLimit:0});
 const partition={baseline:h.baseline.map(s=>s.id),fit:fit.map(s=>s.id),held:held.map(s=>s.id),fitFamilies:families.filter(f=>!heldIds.has(f)),heldFamilies:[...heldIds]};
 if(!search.candidate?.plan||search.scope.covered!==training.length)return {...common,status:'incomplete-search',partition,searchScope:search.scope,searchStatus:search.status,candidate:null};
 const candidate=search.candidate.plan,oracle=createDamageOracle(),plans=[original,candidate];
 const groups={baseline:evaluateBoards(boards(h.baseline),plans,oracle,responseCap),fit:evaluateBoards(boards(fit),plans,oracle,responseCap)};
 const proposal=trainingShadowGate(original,candidate,groups.baseline,groups.fit);
 // Keep the raw challenger even if rejected. Freeze proposal before held evaluation.
 groups.held=evaluateBoards(boards(held),plans,oracle,responseCap);
 const comparable=Object.values(groups).every(g=>g.covered===g.hypotheses&&g.plans.every(p=>p.unsupported===0&&p.branches>0)&&g.plans[0].branches===g.plans[1].branches);
 const samePlan=original.map(actionKey).sort().join(';')===candidate.map(actionKey).sort().join(';');
 const deltas=Object.fromEntries(Object.entries(groups).map(([k,g])=>[k,g.plans.every(p=>p.worst!==null)?{worst:g.plans[1].worst-g.plans[0].worst,mean:g.plans[1].mean-g.plans[0].mean}:null]));
 const verdict=!comparable?'incomplete-comparison':samePlan?'same-plan':Object.values(deltas).some(d=>d.worst<0||d.mean<0)?'observed-model-regression':deltas.held.worst>0?'conditional-nonregression-held-worst-improved':'no-demonstrated-held-worst-improvement';
 return {...common,status:comparable?'conditional-comparison':'incomplete-comparison',partition,candidate,groups,searchScope:search.scope,searchBranches:search.metrics.branches,
  samePlan,deltas,verdict,candidateView:variantMode==='mixed'?commonPlanView(search.candidate):null,proposal:{...proposal,heldDelta:comparablePlans(groups.held)?proposal.selected==='original'?{worst:0,mean:0}:deltas.held:null},continuation:pairedContinuation(boards(held),plans,groups.held,oracle),
  limits:[...h.limits,'Held-out complete move-substitution families, not independent real matches. Fixed original and candidate compared on same response sample. No automatic promotion.']};
}


// Before reveal: compare a bounded set of fixed M23 finalists on a
// single shared rival universe chosen from all six base own builds.
// No real lead argument; condition T1 on each hypothetical lead pair.
// Fit and withheld whole families partitioned before any candidate search.
// A proposal is fixed from training-only results. It is not a promotion
// or a claim of per-match dominance, and never reads held outcomes.
export function trainingPreviewGate(original,candidate){
 const base={revision:'preview-training-gate-v1',selectionUsedHoldout:false,automaticPromotion:false,selectedRank:original?.rank??null};
 const covered=x=>x?.complete&&Number.isFinite(x.worst)&&Number.isFinite(x.meanPairWorst)&&x.reads?.length===15&&x.reads.every(r=>r.complete);
 if(!covered(original)||!covered(candidate))return {...base,reason:'incomplete-training-coverage'};
 if(original.rank===candidate.rank)return {...base,reason:'same-finalist'};
 const delta={worst:candidate.worst-original.worst,meanPairWorst:candidate.meanPairWorst-original.meanPairWorst};
 if(delta.worst<0||delta.meanPairWorst<0)return {...base,reason:'training-regression',delta};
 if(delta.worst<=0)return {...base,reason:'no-worst-improvement',delta};
 return {...base,selectedRank:candidate.rank,reason:'training-nonregression-worst-improved',delta};
}
function preparePreviewAudit(knowledge,draft,names,preview,{rivalDraft=null,prior=null,priorContext=null,maxFinalists=3,maxFamilies=6,responseCap=6,onProgress=()=>{},reference=false}={}){
 if(preview?.revision!=='native-decision-m23-v1'||!preview.top||!Array.isArray(preview.ranking))throw Error('Expected completed M23 preview');
 if(!Number.isInteger(maxFinalists)||maxFinalists<2||maxFinalists>3||!Number.isInteger(maxFamilies)||maxFamilies<2||maxFamilies>6||!Number.isInteger(responseCap)||responseCap<2||responseCap>8)throw Error('Invalid preview audit bounds');
 const roster=knowledge.decisionRoster(draft),admitted=admissiblePriorObservations(prior,priorContext,names);
 const candidates=[preview.top,...preview.ranking.slice(1,maxFinalists)].map(({bring,lead,mega,rank})=>({bring:[...bring],lead:[...lead],mega,rank}));
 if(candidates.length<2)throw Error('Need two evaluable M23 finalists');
 for(const c of candidates)if(c.bring.length!==4||new Set(c.bring).size!==4||c.bring.some(x=>!roster.some(m=>m.slot===x))||c.lead.length!==2||new Set(c.lead).size!==2||c.lead.some(x=>!c.bring.includes(x))||c.mega!==null&&(!c.lead.includes(c.mega)||!roster.find(m=>m.slot===c.mega)?.mega))throw Error('Invalid finalist');
 const all=opponentScenarios(knowledge,names,{rivalDraft,reserveMode:true});
 const shared=reference?null:prepareMixedUniverse(knowledge,names,{rivalDraft,prior,priorContext,all});
 const family=s=>s.id.split('|reserve|')[0];
 const universes=combinations([1,2,3,4,5,6],2).map(pair=>{
  const baselineCount=expandReserveScenarios(revealScenarios(all,pair)).scenarios.length;
  const maxBoards=Math.min(96,baselineCount+6*maxFamilies);
  const x=shared?mixedFromUniverse(shared,pair,roster,maxBoards):mixedThreatHypotheses(knowledge,names,pair,roster,{rivalDraft,maxBoards,prior,priorContext});
  const families=[...new Set(x.added.map(family))],heldIds=new Set(families.filter((_,i)=>i%3===2));
  if(families.length>=2&&!heldIds.size)heldIds.add(families.at(-1));
  return {pair,entryFeasibility:x.entryFeasibility,baseline:x.baseline,fit:x.added.filter(s=>!heldIds.has(family(s))),held:x.added.filter(s=>heldIds.has(family(s))),fitFamilies:families.filter(id=>!heldIds.has(id)),heldFamilies:[...heldIds]};
 });
 // Only baseline and fit scenarios enter a worker. The held partition
 // stays in the coordinator until the proposal has been fixed.
 const tasks=universes.map((u,index)=>({kind:'mixed-fit-v1',index,pair:u.pair,roster,candidates,train:[...u.baseline,...u.fit],responseCap,reference}));
 function finish(results){
 if(!Array.isArray(results)||results.length!==tasks.length)throw Error('Incomplete mixed task batch');
 let searchBranches=0;
 const rows=candidates.map(c=>({...c,reads:[]}));
 for(const [index,result] of results.entries()){
  const task=tasks[index];
  if(!result||result.index!==index||result.pair?.join()!==task.pair.join()||!Array.isArray(result.rows)||result.rows.length!==candidates.length||!Number.isSafeInteger(result.branches)||result.branches<0)throw Error('Invalid mixed task result');
  let counted=0;
  for(const [j,row] of result.rows.entries()){
   if(row.rank!==candidates[j].rank||row.read?.pair?.join()!==task.pair.join()||typeof row.read.complete!=='boolean'||row.read.searchScope?.hypotheses!==task.train.length||!Number.isSafeInteger(row.branches)||row.branches<0)throw Error('Invalid mixed task row');
   if(row.read.complete&&(!row.read.best||!row.read.fit?.complete||row.read.fit.covered!==task.train.length||!Number.isFinite(row.read.fit.worst)))throw Error('Invalid complete mixed task row');
   rows[j].reads.push(row.read);counted+=row.branches;
  }
  if(counted!==result.branches)throw Error('Mixed branch count mismatch');
  searchBranches+=result.branches;
 }
 for(const row of rows){
  const reads=row.reads,complete=reads.every(r=>r.complete);
  Object.assign(row,{complete,worst:complete?Math.min(...reads.map(r=>r.fit.worst)):null,meanPairWorst:complete?reads.reduce((s,r)=>s+r.fit.worst,0)/reads.length:null});
 }
 const oracle=createDamageOracle({keyMode:'compact',pressureMode:'direct'});
 const sample=(c,scenarios,plan)=>samplePreviewFit(roster,c,scenarios,plan,oracle,responseCap,reference);
 const ranked=rows.filter(r=>r.complete).sort((a,b)=>b.worst-a.worst||b.meanPairWorst-a.meanPairWorst||a.rank-b.rank);
 // Incomplete comparison is not a promotion. Original must also be covered.
 const original=rows[0],candidate=original.complete&&ranked.length===rows.length?ranked[0]:null;
 const audit={scope:'mixed-preview-finalists-v1',rankingActive:false,probabilities:null,automaticPromotion:false,selectionUsedHoldout:false,independentGameEvidence:false,prior:admitted??null,
  rows,selectedRank:candidate?.rank??null,status:candidate?'conditional-comparison':'incomplete-comparison',searchBranches,held:null,
  partition:universes.map(u=>({pair:u.pair,entryFeasibility:u.entryFeasibility,baseline:u.baseline.map(s=>s.id),fit:u.fit.map(s=>s.id),held:u.held.map(s=>s.id),fitFamilies:u.fitFamilies,heldFamilies:u.heldFamilies})),
  limits:['Top fixed M23 finalists only, not exhaustive Bring/Lead/Mega search. One lead locked before reveal; plan conditional on each of 15 possible revealed pairs.','Shared rival profiles selected against six base own builds. Same response enumeration policy, not identical concrete targets across different own leads.','Every selected T1 plan is selectable in every training board. Selection uses worst sampled fit branch, then mean of pair worst scores; no usage probabilities. Withheld families never select a candidate. No real reveal input.']};
 audit.proposal=trainingPreviewGate(original,candidate);
 if(!candidate)return audit;
 audit.fitPairDeltas=universes.map((u,i)=>({pair:u.pair,worst:candidate.reads[i].fit.worst-original.reads[i].fit.worst}));
 // Held evaluation is observational and cannot reselect the proposal.
 const heldRows=universes.map((u,i)=>({pair:u.pair,original:sample(original,u.held,original.reads[i].plan),candidate:sample(candidate,u.held,candidate.reads[i].plan)}));
 const valid=heldRows.filter(r=>r.original.complete&&r.candidate.complete);
 const full=valid.length===15;
 audit.held={rows:heldRows,complete:full,coveredPairs:valid.length,deltaWorst:full?Math.min(...valid.map(r=>r.candidate.worst))-Math.min(...valid.map(r=>r.original.worst)):null,
  deltaMeanPairWorst:full?valid.reduce((s,r)=>s+r.candidate.worst-r.original.worst,0)/15:null};
 audit.proposal.heldDelta=full?audit.proposal.selectedRank===original.rank?{worst:0,meanPairWorst:0}:{worst:audit.held.deltaWorst,meanPairWorst:audit.held.deltaMeanPairWorst}:null;
 audit.verdict=candidate.rank===original.rank?'same-finalist':!full?'no-complete-held-comparison':audit.held.deltaWorst<0||audit.held.deltaMeanPairWorst<0?'observed-model-regression':audit.held.deltaWorst>0?'conditional-held-worst-improved':'no-demonstrated-held-worst-improvement';
 return audit;
 }
 return {tasks,finish,onProgress};
}
function makePreviewBoards(roster,c,scenarios){
  const own=c.lead.map(s=>roster.find(m=>m.slot===s)),reserve=c.bring.filter(s=>!c.lead.includes(s)).map(s=>roster.find(m=>m.slot===s));
  return scenarios.map(s=>({id:s.id,board:initializeBoard(own,s.pair,c.mega,s.mega,{ownReserve:reserve,rivalReserve:s.reserve})}));
}
function samplePreviewFit(roster,c,scenarios,plan,oracle,responseCap,reference){
  if(!scenarios.length)return {hypotheses:0,covered:0,worst:null,mean:null,branches:0,unsupported:0,complete:false};
  const g=evaluateBoards(makePreviewBoards(roster,c,scenarios),[plan],oracle,responseCap,{reference}),p=g.plans[0];
  return {hypotheses:g.hypotheses,covered:g.covered,excluded:g.excluded,unsupportedExamples:p.unsupportedExamples,worst:p.worst,mean:p.mean,branches:p.branches,unsupported:p.unsupported,complete:g.covered===g.hypotheses&&p.unsupported===0&&p.branches>0,responseCoverage:g.responseCoverage};
 }
export function evaluatePreviewFitTask(task){
 const {kind,index,pair,roster,candidates,train,responseCap,reference}=task;
 if(kind!=='mixed-fit-v1'||!Number.isInteger(index)||index<0||index>=15||!Array.isArray(pair)||pair.length!==2||!Array.isArray(candidates)||candidates.length<2||candidates.length>3||!Array.isArray(train)||!train.length||train.length>96)throw Error('Invalid mixed fit task');
 const oracle=createDamageOracle({keyMode:'compact',pressureMode:'direct'});
 const rows=candidates.map(c=>{
  const s=searchCommonOpenings(makePreviewBoards(roster,c,train),{ownCap:8,responseCap,reference});
  const plan=s.candidate?.plan??null,p=s.candidate,g=s.evaluation;
  const fit=!plan?null:reference?samplePreviewFit(roster,c,train,plan,oracle,responseCap,reference):{...g,unsupportedExamples:p.unsupportedExamples,worst:p.worst,mean:p.mean,branches:p.branches,unsupported:p.unsupported,complete:g.covered===g.hypotheses&&p.unsupported===0&&p.branches>0};
  return {rank:c.rank,branches:s.metrics.branches,read:{pair,plan,best:commonPlanView(s.candidate),alternative:commonPlanView(s.alternative),fit,searchStatus:s.status,searchScope:s.scope,complete:!!fit?.complete&&s.scope.covered===train.length}};
 });
 return {index,pair,rows,branches:rows.reduce((sum,r)=>sum+r.branches,0)};
}
export function auditPreviewFinalists(knowledge,draft,names,preview,options={}){
 const {tasks,finish,onProgress}=preparePreviewAudit(knowledge,draft,names,preview,options);
 let completed=0,branches=0;
 const results=tasks.map(t=>{const r=evaluatePreviewFitTask(t);completed+=r.rows.length;branches+=r.branches;onProgress({completed,total:tasks.length*t.candidates.length,branches});return r;});
 return finish(results);
}
export async function auditPreviewFinalistsParallel(knowledge,draft,names,preview,execute,options={}){
 if(typeof execute!=='function')throw Error('Expected mixed task executor');
 const {tasks,finish,onProgress}=preparePreviewAudit(knowledge,draft,names,preview,options);
 let completed=0,branches=0;
 const results=await execute(tasks,r=>{completed+=r.rows.length;branches+=r.branches;onProgress({completed,total:tasks.length*tasks[0].candidates.length,branches});});
 return finish(results);
}
