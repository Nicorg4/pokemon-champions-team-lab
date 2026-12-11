// M31: I5b opponent capability coverage, separate from historical priors.
// Stress variants are possible moves, never observed or statistically likely
// sets. Existing M16/M23 hypothesis generator and snapshots stay unchanged.
import {compareResolvedOpenings,resolvedContinuation} from './native-decision.mjs';
import {moveCapability} from './native-capabilities.mjs';
import {opponentScenarios,revealScenarios,expandReserveScenarios} from './native-opponent.mjs';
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
const actionKey=a=>[a.actor,a.kind,a.move??'',a.target??'',a.replacement??''].join('|');
function responses(b,oracle,cap){
 const lists=b.actors.filter(a=>a.side==='rival').map(a=>actionCandidates(b,a));
 if(lists.length!==2)return {plans:[],total:0,actionsAvailable:0,actionsCovered:0};
 const rows=lists[0].flatMap(a=>lists[1].filter(d=>!a.replacement||a.replacement!==d.replacement).map(d=>({plan:[a,d],threat:actionThreat(b,a,oracle)+actionThreat(b,d,oracle)}))).sort((a,b)=>b.threat-a.threat||a.plan.map(actionKey).join().localeCompare(b.plan.map(actionKey).join(),'en'));
 const selected=[],used=new Set(),seen=new Set();
 while(selected.length<cap){
  let best=null,novel=-1;
  for(const r of rows){if(used.has(r))continue;const n=r.plan.filter(a=>!seen.has(actionKey(a))).length;if(n>novel){best=r;novel=n;if(n===2)break;}}
  if(!best)break;
  selected.push(best.plan);used.add(best);for(const a of best.plan)seen.add(actionKey(a));
 }
 return {plans:selected,total:rows.length,actionsAvailable:new Set(rows.flatMap(r=>r.plan.map(actionKey))).size,actionsCovered:seen.size};
}
function lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards}){
 const {bring,lead,mega}=selection,roster=knowledge.decisionRoster(draft);
 if(!Array.isArray(bring)||bring.length!==4||new Set(bring).size!==4||bring.some(x=>!roster.some(m=>m.slot===x))||!Array.isArray(lead)||lead.length!==2||new Set(lead).size!==2||lead.some(x=>!bring.includes(x))||mega!==null&&(!lead.includes(mega)||!roster.find(m=>m.slot===mega)?.mega))throw Error('Invalid locked selection');
 const h=expandedThreatHypotheses(knowledge,names,reveal,{rivalDraft,maxBoards}),own=lead.map(s=>roster.find(m=>m.slot===s)),reserve=bring.filter(s=>!lead.includes(s)).map(s=>roster.find(m=>m.slot===s));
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
function evaluateBoards(boards,plans,oracle,responseCap){
  const rows=plans.map((_,i)=>({index:i,worst:null,mean:null,branches:0,unsupported:0,witness:null,sum:0,modes:{}}));
  let covered=0;const responseCoverage={sampled:0,available:0,actionsCovered:0,actionsAvailable:0};
  for(const {id,board:b} of boards){
   if(!b)continue;
   const sample=responses(b,oracle,responseCap),q=sample.plans;if(!q.length)continue;covered++;
   responseCoverage.sampled+=q.length;responseCoverage.available+=sample.total;responseCoverage.actionsCovered+=sample.actionsCovered;responseCoverage.actionsAvailable+=sample.actionsAvailable;
   for(const [i,p] of plans.entries()){
    const row=rows[i];
    if(p.some(a=>!actionCandidates(b,b.actors.find(x=>x.id===a.actor)).some(x=>actionKey(x)===actionKey(a)))){row.unsupported++;continue;}
    for(const r of q){
     const x=simulateTurn(b,[...p,...r],oracle,{rollMode:'stress',tie:'rival-first'}),v=boardValue(x,oracle,{dedupeThreats:true}).score;
     row.branches++;row.sum+=v;accumulateModes(row.modes,resolvedModeOutcomes(b,[...p,...r],x));
     if(row.worst===null||v<row.worst){row.worst=v;row.witness={scenario:id,opponent:r,trace:x.trace};}
    }
   }
  }
  for(const r of rows){r.mean=r.branches?r.sum/r.branches:null;delete r.sum;}
  return {hypotheses:boards.length,covered,responseCoverage,plans:rows};
 }

export function auditThreatPlans(knowledge,draft,names,reveal,selection,plans,{rivalDraft=null,maxBoards=96,responseCap=16}={}){
 const {h,boards}=lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards});
 validatePlans(plans,selection.lead,responseCap);
 const oracle=createDamageOracle(),group=scenarios=>evaluateBoards(boards(scenarios),plans,oracle,responseCap);
 return {scope:h.scope,rankingActive:false,probabilities:null,responseCap,rows:h.rows,baseline:group(h.baseline),additional:group(h.added),limits:[...h.limits,'All-hit adverse rolls, bounded common opponent response pool. Fixed plans only; no reselection, no independent gameplay result. Unsupported plans counted, not interpreted as neutral.']};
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
export function searchThreatCandidate(knowledge,draft,names,reveal,selection,original,{rivalDraft=null,maxBoards=96,responseCap=16}={}){
 const {h,boards}=lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards});
 validatePlans([original],selection.lead,responseCap);
 const family=s=>s.id.split('|reserve|')[0],families=[...new Set(h.added.map(family))];
 const common={scope:'threat-shadow-candidate-v1',rankingActive:false,probabilities:null,selectionUsedHoldout:false,independentGameEvidence:false,automaticPromotion:false};
 if(families.length<2)return {...common,status:'insufficient-variant-families',families:families.length,candidate:null};
 const heldIds=new Set();
 // Stratify by rival slot where enough families exist. Never split reserve siblings.
 for(const row of h.rows){const fs=families.filter(id=>h.added.some(s=>family(s)===id&&s.assumptions[0].slot===row.slot));
  if(fs.length>=2){const chosen=fs.filter((_,i)=>i%3===2);for(const id of chosen.length?chosen:[fs.at(-1)])heldIds.add(id);}}
 if(!heldIds.size)heldIds.add(families.at(-1));
 const fit=h.added.filter(s=>!heldIds.has(family(s))),held=h.added.filter(s=>heldIds.has(family(s)));
 const training=boards([...h.baseline,...fit]);
 const search=compareResolvedOpenings(training,{ownPlans:16,rivalPlans:16,baselinePlans:8,baselineGroupPlans:8,baselineRivalPlans:6,holdoutLimit:0});
 const partition={baseline:h.baseline.map(s=>s.id),fit:fit.map(s=>s.id),held:held.map(s=>s.id),fitFamilies:families.filter(f=>!heldIds.has(f)),heldFamilies:[...heldIds]};
 if(!search.candidate?.plan||search.scope.covered!==training.length)return {...common,status:'incomplete-search',partition,candidate:null};
 const candidate=search.candidate.plan,oracle=createDamageOracle(),plans=[original,candidate];
 const groups={baseline:evaluateBoards(boards(h.baseline),plans,oracle,responseCap),fit:evaluateBoards(boards(fit),plans,oracle,responseCap),held:evaluateBoards(boards(held),plans,oracle,responseCap)};
 const comparable=Object.values(groups).every(g=>g.covered===g.hypotheses&&g.plans.every(p=>p.unsupported===0&&p.branches>0)&&g.plans[0].branches===g.plans[1].branches);
 const samePlan=original.map(actionKey).sort().join(';')===candidate.map(actionKey).sort().join(';');
 const deltas=Object.fromEntries(Object.entries(groups).map(([k,g])=>[k,g.plans.every(p=>p.worst!==null)?{worst:g.plans[1].worst-g.plans[0].worst,mean:g.plans[1].mean-g.plans[0].mean}:null]));
 const verdict=!comparable?'incomplete-comparison':samePlan?'same-plan':Object.values(deltas).some(d=>d.worst<0||d.mean<0)?'observed-model-regression':deltas.held.worst>0?'conditional-nonregression-held-worst-improved':'no-demonstrated-held-worst-improvement';
 return {...common,status:comparable?'conditional-comparison':'incomplete-comparison',partition,candidate,groups,searchBranches:search.metrics.branches,
  samePlan,deltas,verdict,continuation:pairedContinuation(boards(held),plans,groups.held,oracle),
  limits:[...h.limits,'Held-out complete move-substitution families, not independent real matches. Fixed original and candidate compared on same response sample. No automatic promotion.']};
}
