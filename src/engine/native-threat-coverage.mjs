// M31: I5b opponent capability coverage, separate from historical priors.
// Stress variants are possible moves, never observed or statistically likely
// sets. Existing M16/M23 hypothesis generator and snapshots stay unchanged.
import {compareResolvedOpenings} from './native-decision.mjs';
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
  for(const row of before){
   const f=facts.find(x=>x.slot===row.slot),seen=represented.get(row.slot);
   for(const missing of row.missing){
    if(seen.has(missing))continue;
    if(baseline.scenarios.length+6*(added.length+1)>maxBoards)break;
    const source=seed?.pair.find(m=>m.slot===row.slot);
    if(!source)continue;
    const move=[...f.moves].sort(byId).find(m=>threatKeys(m).includes(missing)&&!source.moves.some(x=>x.id===m.id));
    if(!move)continue;
    // Replace the last move; prefer a non-damage slot when possible.
    const candidates=source.moves.map((m,i)=>({m,i})).filter(x=>moveCapability(x.m,{reserveMode:true}).kind!=='damage');
    const index=candidates.at(-1)?.i??source.moves.length-1;
    const moves=source.moves.map((m,i)=>i===index?move:m);
    const pair=seed.pair.map(m=>m.slot===row.slot?{...m,moves,assumption:{...m.assumption,kind:'one-move-coverage-stress',moves:moves.map(x=>x.id)}}:m);
    added.push({...seed,id:seed.id+'|threat|'+row.slot+'|'+move.id,pair,evidence:'source-possibility-single-substitution',assumptions:[{slot:row.slot,addedMove:move.id,replacedMove:source.moves[index].id,reason:missing}]});
    for(const k of signature(moves))seen.add(k);
   }
  }
 }
 const expanded=expandReserveScenarios({...initial,scenarios:added});
 return {scope:'one-move-coverage-stress-v1',probabilities:null,rankingActive:false,evidence:baseline.coverage.kind,
  baseline:baseline.scenarios,added:expanded.scenarios,rows:before.map(r=>({...r,remaining:r.missing.filter(k=>!represented.get(r.slot).has(k))})),
  limits:['Unweighted source-possibility stress, not an observed or validated joint set. One move replacement only. All six reserve pairs retained for each included profile. No omitted ability/item/late-Mega coverage claim.']};
}
const actionKey=a=>[a.actor,a.kind,a.move??'',a.target??'',a.replacement??''].join('|');
function responses(b,oracle,cap){
 const lists=b.actors.filter(a=>a.side==='rival').map(a=>actionCandidates(b,a));
 if(lists.length!==2)return [];
 const rows=lists[0].flatMap(a=>lists[1].filter(d=>!a.replacement||a.replacement!==d.replacement).map(d=>({plan:[a,d],threat:actionThreat(b,a,oracle)+actionThreat(b,d,oracle)}))).sort((a,b)=>b.threat-a.threat||a.plan.map(actionKey).join().localeCompare(b.plan.map(actionKey).join(),'en'));
 const selected=[],used=new Set(),seen=new Set();
 while(selected.length<cap){
  let best=null,novel=-1;
  for(const r of rows){if(used.has(r))continue;const n=r.plan.filter(a=>!seen.has(actionKey(a))).length;if(n>novel){best=r;novel=n;if(n===2)break;}}
  if(!best)break;
  selected.push(best.plan);used.add(best);for(const a of best.plan)seen.add(actionKey(a));
 }
 return selected;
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
function evaluateBoards(boards,plans,oracle,responseCap){
  const rows=plans.map((_,i)=>({index:i,worst:null,mean:null,branches:0,unsupported:0,witness:null,sum:0}));
  let covered=0;
  for(const {id,board:b} of boards){
   if(!b)continue;
   const q=responses(b,oracle,responseCap);if(!q.length)continue;covered++;
   for(const [i,p] of plans.entries()){
    const row=rows[i];
    if(p.some(a=>!actionCandidates(b,b.actors.find(x=>x.id===a.actor)).some(x=>actionKey(x)===actionKey(a)))){row.unsupported++;continue;}
    for(const r of q){
     const x=simulateTurn(b,[...p,...r],oracle,{rollMode:'stress',tie:'rival-first'}),v=boardValue(x,oracle,{dedupeThreats:true}).score;
     row.branches++;row.sum+=v;
     if(row.worst===null||v<row.worst){row.worst=v;row.witness={scenario:id,opponent:r,trace:x.trace};}
    }
   }
  }
  for(const r of rows){r.mean=r.branches?r.sum/r.branches:null;delete r.sum;}
  return {hypotheses:boards.length,covered,plans:rows};
 }

export function auditThreatPlans(knowledge,draft,names,reveal,selection,plans,{rivalDraft=null,maxBoards=96,responseCap=16}={}){
 const {h,boards}=lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards});
 validatePlans(plans,selection.lead,responseCap);
 const oracle=createDamageOracle(),group=scenarios=>evaluateBoards(boards(scenarios),plans,oracle,responseCap);
 return {scope:h.scope,rankingActive:false,probabilities:null,responseCap,rows:h.rows,baseline:group(h.baseline),additional:group(h.added),limits:[...h.limits,'All-hit adverse rolls, bounded common opponent response pool. Fixed plans only; no reselection, no independent gameplay result. Unsupported plans counted, not interpreted as neutral.']};
}
 
// Shadow selection only. Split by complete move-substitution family BEFORE
// candidate selection; no reserve sibling of a withheld variant can train it.
export function searchThreatCandidate(knowledge,draft,names,reveal,selection,original,{rivalDraft=null,maxBoards=96,responseCap=16}={}){
 const {h,boards}=lockedContext(knowledge,draft,names,reveal,selection,{rivalDraft,maxBoards});
 validatePlans([original],selection.lead,responseCap);
 const family=s=>s.id.split('|reserve|')[0],families=[...new Set(h.added.map(family))];
 const common={scope:'threat-shadow-candidate-v1',rankingActive:false,probabilities:null,selectionUsedHoldout:false,independentGameEvidence:false};
 if(families.length<2)return {...common,status:'insufficient-variant-families',families:families.length,candidate:null};
 const heldIds=new Set(families.filter((_,i)=>i%3===2));
 if(!heldIds.size)heldIds.add(families.at(-1));
 const fit=h.added.filter(s=>!heldIds.has(family(s))),held=h.added.filter(s=>heldIds.has(family(s)));
 const training=boards([...h.baseline,...fit]);
 const search=compareResolvedOpenings(training,{ownPlans:16,rivalPlans:16,baselinePlans:8,baselineGroupPlans:8,baselineRivalPlans:6,holdoutLimit:0});
 const partition={baseline:h.baseline.map(s=>s.id),fit:fit.map(s=>s.id),held:held.map(s=>s.id),fitFamilies:families.filter(f=>!heldIds.has(f)),heldFamilies:[...heldIds]};
 if(!search.candidate?.plan||search.scope.covered!==training.length)return {...common,status:'incomplete-search',partition,candidate:null};
 const candidate=search.candidate.plan,oracle=createDamageOracle(),plans=[original,candidate];
 const groups={baseline:evaluateBoards(boards(h.baseline),plans,oracle,responseCap),fit:evaluateBoards(boards(fit),plans,oracle,responseCap),held:evaluateBoards(boards(held),plans,oracle,responseCap)};
 const comparable=Object.values(groups).every(g=>g.covered===g.hypotheses&&g.plans.every(p=>p.unsupported===0&&p.branches>0)&&g.plans[0].branches===g.plans[1].branches);
 return {...common,status:comparable?'conditional-comparison':'incomplete-comparison',partition,candidate,groups,searchBranches:search.metrics.branches,
  samePlan:original.map(actionKey).sort().join(';')===candidate.map(actionKey).sort().join(';'),
  limits:[...h.limits,'Held-out complete move-substitution families, not independent real matches. Fixed original and candidate compared on same response sample. No automatic promotion.']};
}
