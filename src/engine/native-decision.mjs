// Independent bounded decision candidate. No historical training, calibrated
// lead probabilities, full battle optimality, or hidden-build hindsight.
import {capabilityProfile} from './native-capabilities.mjs';
import {combinations,opponentScenarios,revealScenarios,reserveScenarios,expandReserveScenarios} from './native-opponent.mjs';
import {initializeBoard,actionCandidates,simulateTurn,replaceFainted,baseAccuracyBranches,createDamageOracle,actionThreat,boardValue} from './native-turn.mjs';
export const NATIVE_DECISION_REVISION='native-decision-m16-v1';
export const UNIFIED_DECISION_REVISION='native-decision-m23-v1';
const key=a=>`${a.actor??''}:${a.move??''}:${a.target??''}${a.replacement?':'+a.replacement:''}`;
const planKey=p=>p.map(key).sort().join('|');
const pairKey=xs=>xs.map(x=>typeof x==='number'?x:x.slot).sort((a,b)=>a-b).join(':');
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const mean=xs=>xs.length?sum(xs)/xs.length:null;
const sorted=(xs,cmp)=>[...xs].sort(cmp);
const joint=(a,b)=>a.flatMap(x=>b.map(y=>[x,y]));
const find=(b,id)=>b.actors.find(a=>a.id===id);
const isControl=(b,a)=>a.kind!=='unavailable'&&(a.kind!=='damage'||find(b,a.actor)?.moves.find(m=>m.id===a.move)?.firstOnly||!!a.replacement);
const limit=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const comparePlans=(a,b)=>b.worst-a.worst||b.mean-a.mean||a.key.localeCompare(b.key,'en');
function actionsFor(b,side){
 const pair=b.actors.filter(a=>a.side===side);
 return pair.length===2?pair.map(a=>actionCandidates(b,a)):[[],[]];
}
function planThreat(b,p,oracle){return sum(p.map(a=>actionThreat(b,a,oracle)));}
// Exported for differential coverage; callers still use the same bounds.
export function boundedPlans(board,side,oracle,max,optimize=false){
 const [a,b]=actionsFor(board,side);
 if(!a.length||!b.length)return {plans:[],total:0};
 const threatMemo=optimize?new Map():null;
 function threat(p){
  if(!threatMemo)return planThreat(board,p,oracle);
  return sum(p.map(action=>{
   const k=action.actor+'|'+(action.move??'')+'|'+(action.target??'');
   if(!threatMemo.has(k))threatMemo.set(k,actionThreat(board,action,oracle));
   return threatMemo.get(k);
  }));
 }
 // Each action object is local to this candidate enumeration and never
 // mutated. Reuse its exact original key, including distinct replacements.
 const keys=new Map([...a,...b].map(x=>[x,key(x)]));
 const actionKey=x=>keys.get(x);
 const all=joint(a,b).filter(p=>!p[0].replacement||p[0].replacement!==p[1].replacement).map(p=>({p,key:[actionKey(p[0]),actionKey(p[1])].sort().join('|'),threat:threat(p)}));
 const ordered=sorted(all,(a,b)=>b.threat-a.threat||a.key.localeCompare(b.key,'en'));
 const selected=new Map();
 const add=row=>{if(row&&selected.size<max)selected.set(row.key,row.p);};
 const findAndAdd=predicate=>{if(selected.size<max)add(ordered.find(predicate));};
 // First preserve best immediate offense and both focus-fire alternatives.
 add(ordered[0]);
 for(const target of board.actors.filter(x=>x.side!==side&&x.hp>0).map(x=>x.id))
  findAndAdd(x=>x.p.every(a=>a.kind==='damage'&&(a.target===target||a.target===null)));
 // Keep distinct control actions on both sides of the pair, and joint
 // control+control where supported. No claim that this is exhaustive minimax.
 const strategic=[a,b].flatMap(list=>list.filter(x=>isControl(board,x)));
 const priorityKinds=['switch','parting','tailwind','trickroom','taunt','redirect','damage','help','protect','screen','wideguard','quickguard','boost','status','weather','terrain','heal'];
 strategic.sort((x,y)=>priorityKinds.indexOf(x.kind)-priorityKinds.indexOf(y.kind)||actionKey(x).localeCompare(actionKey(y),'en'));
 if(board.reserves){
  // Preserve a switch and pivot option for each actor before filling by
  // control priority. This is a bounded search, not exhaustive minimax.
  for(const list of [a,b]){
   for(const kind of ['switch','pivot']){
    const options=list.filter(x=>kind==='switch'?x.kind==='switch':x.kind!=='switch'&&x.replacement);
    if(selected.size<max){const optionKeys=new Set(options.map(actionKey));findAndAdd(x=>x.p.some(y=>optionKeys.has(actionKey(y))));}
   }
  }
 }
 for(const action of strategic){if(selected.size>=max)break;findAndAdd(x=>x.p.some(y=>actionKey(y)===actionKey(action)));}
 findAndAdd(x=>x.p.every(y=>isControl(board,y)));
 for(const row of ordered){if(selected.size>=max)break;add(row);}
 return {plans:[...selected.values()],total:all.length};
}
// M22: audit the bounded pool against a common, broader response universe.
// Do not change M16/M19 ranking or train from these resolved hypotheses.
function coveragePool(b,side,oracle,cap){
 const [a,d]=actionsFor(b,side);
 const rows=joint(a,d).filter(p=>!p[0].replacement||p[0].replacement!==p[1].replacement);
 const threat=new Map();
 const value=x=>{const k=key(x);if(!threat.has(k))threat.set(k,actionThreat(b,x,oracle));return threat.get(k);};
 const ordered=rows.map(p=>({p,k:planKey(p),threat:sum(p.map(value))})).sort((x,y)=>y.threat-x.threat||x.k.localeCompare(y.k,'en'));
 const chosen=new Map(),seen=new Set();
 function add(x){if(x&&chosen.size<cap&&!chosen.has(x.k)){chosen.set(x.k,x.p);for(const a of x.p)seen.add(key(a));}}
 // Retain immediate offense, focus, and existing baseline witnesses first.
 for(const p of boundedPlans(b,side,oracle,Math.min(8,cap),true).plans)add(ordered.find(x=>x.k===planKey(p)));
 // Marginal action coverage: a distinct target or replacement is an
 // action, not just a move name. Prefer two novel actions to one, then
 // damage threat. No species or matchup-specific weights.
 while(chosen.size<cap){
  let best=null,novel=0;
  for(const x of ordered){if(chosen.has(x.k))continue;const n=x.p.filter(a=>!seen.has(key(a))).length;if(n>novel){best=x;novel=n;if(n===2)break;}}
  if(!best)break;add(best);
 }
 for(const x of ordered)add(x);
 return {plans:[...chosen.values()],omitted:ordered.filter(x=>!chosen.has(x.k)).map(x=>x.p),total:ordered.length,actions:new Set([...a,...d].map(key)).size,covered:seen.size};
}
function challengeScore(p,contexts,oracle,metrics,capture=false){
 const values=[];let worstCase=null,resolved=null;
 for(const c of contexts)for(const q of c.responses.plans){
  const x=simulateTurn(c.board,[...p,...q],oracle,{rollMode:'stress',tie:'rival-first'}),v=boardValue(x,oracle,{dedupeThreats:true});
  metrics.branches++;values.push(v.score);
  if(!worstCase||v.score<worstCase.value.score){worstCase={scenario:c.id,value:v,board:compactBoard(x),opponent:planLabel(q,c.board),trace:x.trace};if(capture)resolved=x;}
 }
 return values.length?{key:planKey(p),plan:p,actions:planLabel(p,contexts[0].board),worst:worstCase.value.score,mean:mean(values),branches:values.length,worstCase,...(capture?{resolved}:{})}:null;
}
export function compareResolvedOpenings(boards,{ownPlans=24,rivalPlans=24,baselinePlans=8,baselineGroupPlans=12,baselineRivalPlans=6,holdoutLimit=16,diagnostics=false,keyMode='object',pressureMode='actions'}={}){
 for(const n of [ownPlans,rivalPlans,baselinePlans,baselineGroupPlans,baselineRivalPlans])if(!limit(n,2,48))throw Error('Invalid challenge search bound');
 if(!limit(holdoutLimit,0,48))throw Error('Invalid holdout bound');
 if(!Array.isArray(boards)||!boards.length||boards.length>96)throw Error('Expected bounded resolved hypotheses');
 const oracle=createDamageOracle({keyMode,pressureMode}),metrics={branches:0},excluded=[],contexts=[];
 for(const {id,board} of boards){
  if(!board){excluded.push({id,reason:'unresolved-board'});continue;}
  const base=boundedPlans(board,'ours',oracle,baselinePlans,true),baseRival=boundedPlans(board,'rival',oracle,baselineRivalPlans,true);
  const own=coveragePool(board,'ours',oracle,ownPlans),responses=coveragePool(board,'rival',oracle,rivalPlans);
  if(!base.plans.length||!baseRival.plans.length||!own.plans.length||!responses.plans.length){excluded.push({id,reason:'no-supported-plan'});continue;}
  // The broadened response set must include the narrow baseline responses.
  const union=new Map([...baseRival.plans,...responses.plans].map(p=>[planKey(p),p]));
  const omitted=responses.omitted.filter(p=>!union.has(planKey(p)));
  // Evenly sample the omitted threat-ordered list, without using any
  // simulated score or final candidate identity to construct the sample.
  const n=Math.min(holdoutLimit,omitted.length),holdout=Array.from({length:n},(_,i)=>omitted[Math.floor(i*omitted.length/n)]);
  contexts.push({id,board,base,baseRival,own,responses:{...responses,plans:[...union.values()]},holdout,omitted:omitted.length});
 }
 const scope={hypotheses:boards.length,covered:contexts.length,excluded,ownPlans,rivalPlans,baselinePlans,baselineGroupPlans,baselineRivalPlans,holdoutLimit,probabilities:null};
 if(!contexts.length)return {status:'no-supported-plan',scope,baseline:null,candidate:null,metrics};
 const baselinePool=new Map(),expanded=new Map();
 for(let i=0;i<baselinePlans;i++)for(const c of contexts){const p=c.base.plans[i];if(p&&baselinePool.size<baselineGroupPlans)baselinePool.set(planKey(p),p);}
 // Select the original bounded winner on its original narrow responses.
 const narrow=contexts.map(c=>({...c,responses:c.baseRival}));
 const narrowRanks=[...baselinePool.values()].map(p=>challengeScore(p,narrow,oracle,metrics)).filter(Boolean).sort(comparePlans);
 for(const [k,p] of baselinePool)expanded.set(k,p);
 for(let i=0;i<ownPlans;i++)for(const c of contexts){const p=c.own.plans[i];if(p&&expanded.size<Math.max(ownPlans,baselinePool.size))expanded.set(planKey(p),p);}
 // Compare the original winner and candidate against the SAME broader
 // opponent responses. This is an in-model challenge, not a holdout or
 // an independently observed battle. Same plan across hidden hypotheses.
 const ranked=[...expanded.values()].map(p=>challengeScore(p,contexts,oracle,metrics,diagnostics)).filter(Boolean).sort(comparePlans);
 const baseline=ranked.find(p=>p.key===narrowRanks[0]?.key)??null,candidate=ranked[0]??null;
 const withheld=contexts.filter(c=>c.holdout.length).map(c=>({...c,responses:{plans:c.holdout}}));
 const heldMetrics={branches:0};
 const oldHeld=baseline&&withheld.length?challengeScore(baseline.plan,withheld,oracle,heldMetrics):null;
 const newHeld=candidate&&withheld.length?(candidate.key===baseline?.key?oldHeld:challengeScore(candidate.plan,withheld,oracle,heldMetrics)):null;
 const holdout={status:withheld.length?'withheld-responses':'no-withheld-responses',hypotheses:withheld.length,
  available:sum(contexts.map(c=>c.omitted)),sampled:sum(contexts.map(c=>c.holdout.length)),
  baselineWorst:oldHeld?.worst??null,candidateWorst:newHeld?.worst??null,
  delta:oldHeld&&newHeld?newHeld.worst-oldHeld.worst:null,
  baselineWitness:oldHeld?.worstCase??null,candidateWitness:newHeld?.worstCase??null,branches:heldMetrics.branches,
  selectionUsed:false,independentGameEvidence:false};
 let details=null;
 if(diagnostics){
  const finalists=ranked.slice(0,2);
  // Diagnostic weights and conditional T2 are computed only after the
  // all-hit ranking is fixed, on its actual two finalists and responses.
  const accuracy=compareAccuracy(contexts.map(c=>({...c,rival:c.responses})),finalists,oracle,metrics,'M23');
  if(excluded.length){accuracy.status='incomplete-no-preference';accuracy.preferredKey=null;}
  const continuation=finalists.map(p=>({key:p.key,result:p.resolved?.reserves?resolvedContinuation(p.resolved,oracle,metrics):null}));
  details={accuracy,continuation,selectionUsed:false};
 }
 for(const p of ranked)delete p.resolved;
 return {status:excluded.length?'partial-coverage':'conditional-comparison',scope:{...scope,ownCandidates:ranked.length,
  responsePlans:sum(contexts.map(c=>c.responses.plans.length)),responseUniverse:sum(contexts.map(c=>c.responses.total)),
  perHypothesis:contexts.map(c=>({id:c.id,ownActions:c.own.actions,ownActionsCovered:c.own.covered,rivalActions:c.responses.actions,rivalActionsCovered:c.responses.covered}))},
  baseline,candidate,alternative:ranked[1]??null,holdout,...(diagnostics?{diagnostics:details}:{}),delta:baseline&&candidate?candidate.worst-baseline.worst:null,
  metrics:{...metrics,damage:oracle.metrics()}};
}

export function compactBoard(b){
 return {field:b.field,actors:b.actors.map(a=>({id:a.id,side:a.side,slot:a.rosterSlot,name:a.name,hp:a.hp,maxHP:a.stats.HP,
  stages:a.stages,status:a.status,choiceLock:a.choiceLock,swallowedBy:a.swallowedBy,mega:a.revealedMega})),...(b.reserves?{reserves:b.reserves.map(a=>({id:a.id,name:a.name,side:a.side,hp:a.hp,maxHP:a.stats.HP,status:a.status,consumed:a.consumed}))}:{})};
}
export function planLabel(plan,board){
 return plan.map(a=>({actor:a.actor,name:find(board,a.actor)?.name??a.actor,move:a.move,
  moveName:find(board,a.actor)?.moves.find(m=>m.id===a.move)?.name??(a.kind==='unavailable'?'Sin acción disponible':a.kind==='switch'?'Cambio':a.move),
  target:a.target??null,targetName:a.target?find(board,a.target)?.name??a.target:null,kind:a.kind,...(a.replacement?{replacement:a.replacement,replacementName:board.reserves?.find(x=>x.id===a.replacement)?.name??a.replacement}:{})}));
}
function contextForScenario(lead,mega,s,oracle,settings,reserve=null,optimize=false){
 const board=initializeBoard(lead,s.pair,mega,s.mega,reserve?{ownReserve:reserve,rivalReserve:s.reserve}:{});
 if(!board)return {id:s.id,reason:'incompatible-resolved-Mega-entry'};
 const own=boundedPlans(board,'ours',oracle,settings.ownPlans,optimize),rival=boundedPlans(board,'rival',oracle,settings.rivalPlans,optimize);
 if(!own.plans.length||!rival.plans.length)return {id:s.id,reason:'no-supported-action-for-active-actor'};
 return {id:s.id,board,own,rival,s};
}
// Exact resolved-board continuation only. The opponent replacement is
// visible before T2 actions; own replacement choice is made before knowing
// theirs. This is conditional on the full hypothetical board, not a
// pre-reveal policy or a claim of hidden-state robustness.
function replacementChoices(b,side){
 const dead=b.actors.filter(a=>a.side===side&&a.hp<=0),bench=b.reserves.filter(a=>a.side===side&&a.hp>0);
 const count=Math.min(dead.length,bench.length),out=[];
 function visit(i,left,rows){
  if(rows.length===count){out.push(rows);return;}
  if(i===dead.length||dead.length-i<count-rows.length)return;
  for(const a of left)visit(i+1,left.filter(x=>x!==a),[...rows,{actor:dead[i].id,replacement:a.id}]);
  if(dead.length-i>count-rows.length)visit(i+1,left,rows);
 }
 visit(0,bench,[]);return out;
}
export function resolvedContinuation(board,oracle=createDamageOracle(),metrics={continuationBranches:0}){
 if(!board?.reserves||board.turn!==2)throw Error('Expected explicit resolved T1 board');
 const alive=side=>[...board.actors,...board.reserves].some(a=>a.side===side&&a.hp>0);
 if(!alive('ours')||!alive('rival'))return {status:'terminal',value:boardValue(board,oracle),board:compactBoard(board),branches:0};
 const ours=replacementChoices(board,'ours'),rivals=replacementChoices(board,'rival'),choices=[];
 const before=metrics.continuationBranches??0;metrics.continuationBranches=before;
 for(const own of ours){
  const responses=[];let unsupported=0;
  for(const rival of rivals){
   // Two explicit entry orders if both sides replace. No optimization
   // over a secretly selected order; each remains a stress condition.
   for(const order of own.length&&rival.length?[[...own,...rival],[...rival,...own]]:[[...own,...rival]]){
    const b=replaceFainted(board,order),p=boundedPlans(b,'ours',oracle,6),q=boundedPlans(b,'rival',oracle,4);
    if(!p.plans.length||!q.plans.length){unsupported++;continue;}
    const plans=[];
    for(const a of p.plans){
     let worst=null;const values=[];
     for(const d of q.plans){
      const x=simulateTurn(b,[...a,...d],oracle,{rollMode:'stress',tie:'rival-first'}),v=boardValue(x,oracle);
      metrics.continuationBranches++;values.push(v.score);
      if(!worst||v.score<worst.value.score)worst={value:v,board:compactBoard(x),opponent:planLabel(d,b),trace:x.trace};
     }
     plans.push({key:planKey(a),actions:planLabel(a,b),worst:worst.value.score,mean:mean(values),branches:values.length,worstCase:worst});
    }
    plans.sort(comparePlans);
    responses.push({rivalReplacement:rival,entryOrder:order,initial:compactBoard(b),best:plans[0],alternative:plans[1]??null});
   }
  }
  if(responses.length){responses.sort((a,b)=>a.best.worst-b.best.worst);choices.push({ownReplacement:own,unsupported,coverage:responses.length/(responses.length+unsupported),worst:responses[0].best.worst,responses});}
 }
 choices.sort((a,b)=>b.coverage-a.coverage||b.worst-a.worst);
 return {status:choices.length?'conditional-resolved-board':'no-supported-plan',ownReplacementOptions:ours.length,rivalReplacementOptions:rivals.length,
  branches:metrics.continuationBranches-before,best:choices[0]??null};
}

// Compare only the two M19 finalists, with the same hidden hypotheses
// and rival action candidates. No different plan per hidden outcome.
function compareAccuracy(valid,plans,oracle,metrics,label='M19'){
 const results=[];
 for(const p of plans){
  const expected=[];let minimum=null,excluded=0,realizations=0,paired=0;
  for(const c of valid)for(const q of c.rival.plans){
   const actions=[...p.plan,...q],masks=baseAccuracyBranches(c.board,actions);
   paired++;
   if(!masks.branches){excluded++;continue;}
   let value=0;
   for(const mask of masks.branches){
    const b=simulateTurn(c.board,actions,oracle,{rollMode:'stress',tie:'rival-first',misses:mask.misses});
    const v=boardValue(b,oracle,{dedupeThreats:true});value+=mask.weight*v.score;realizations++;
    if(!minimum||v.score<minimum.score)minimum={scenario:c.id,score:v.score,misses:mask.misses,trace:b.trace};
   }
   expected.push(value);
  }
  results.push({key:p.key,actions:p.actions,allHitWorst:p.worst,worstExpected:expected.length?Math.min(...expected):null,
   meanExpected:mean(expected),minOutcome:minimum,paired,excluded,realizations,coverage:paired?(paired-excluded)/paired:0});
  metrics.accuracyBranches=(metrics.accuracyBranches??0)+realizations;
 }
 const complete=results.length>0&&results.every(x=>x.coverage===1);
 const ranked=[...results].sort((a,b)=>b.worstExpected-a.worstExpected||b.meanExpected-a.meanExpected||a.key.localeCompare(b.key,'en'));
 return {scope:'base-accuracy-independent-hit-events-only',status:complete?'conditional-comparison':'incomplete-no-preference',
  preferredKey:complete?ranked[0].key:null,allHitKey:plans[0]?.key??null,candidates:results,
  warnings:['Pesos condicionales de precisión base, independientes; no son probabilidades reales de victoria ni precisión ajustada.',
   'Se mantienen los rolls adversos y el orden de estrés. No modela evasion, modificadores de precisión, críticos aleatorios, efectos secundarios ni fallos de Protect.',
   'Solo compara principal y alternativo '+label+'. Más de seis eventos de precisión por rama impiden preferir un plan. No altera ranking, journal ni T2.']};
}

function evaluateGroup(lead,mega,scenarios,oracle,settings,metrics,reserve=null,continuation=false,optimize=false){
 const ctx=scenarios.map(s=>contextForScenario(lead,mega,s,oracle,settings,reserve,optimize));
 const valid=ctx.filter(x=>x.board&&x.own&&x.rival),excluded=ctx.filter(x=>x.reason).map(x=>({id:x.id,reason:x.reason}));
 if(!valid.length)return {leadSlots:scenarios[0].leadSlots,coverage:0,excluded,best:null,alternative:null};
 // Common plan identity is fixed across *hidden* build/Mega hypotheses
 // for the same visible lead. We never maximize a different own action
 // independently in each hidden scenario. Union plans may fail in a
 // branch; that failed action remains in the simulation.
 const candidates=new Map();
 for(const c of valid)for(const p of c.own.plans)candidates.set(planKey(p),p);
 // Cap across variants, preserving a representative from each variant
 // before filling the pool in deterministic order.
 const chosen=new Map(),add=p=>{if(p&&chosen.size<settings.groupPlans)chosen.set(planKey(p),p);};
 for(let i=0;i<settings.ownPlans;i++)for(const c of valid)add(c.own.plans[i]);
 const rank=[];
 for(const [k,p] of chosen){
  let worst=null,worstBoard=null;const values=[];
  for(const c of valid){
   for(const q of c.rival.plans){
    const b=simulateTurn(c.board,[...p,...q],oracle,{rollMode:'stress',tie:'rival-first'}),v=boardValue(b,oracle,{dedupeThreats:optimize});
    metrics.branches++;
    values.push(v.score);
    if(!worst||v.score<worst.value.score){worst={scenario:c.id,value:v,board:compactBoard(b),opponent:planLabel(q,c.board),trace:b.trace};if(continuation)worstBoard=b;}
   }
  }
  if(values.length)rank.push({key:k,plan:p,actions:planLabel(p,valid[0].board),worst:worst.value.score,mean:mean(values),branches:values.length,worstCase:worst,...(continuation?{resolvedWorstBoard:worstBoard}:{})});
 }
 rank.sort(comparePlans);
 const accuracy=continuation?compareAccuracy(valid,rank.slice(0,2),oracle,metrics):null;
 if(continuation)for(const p of rank.slice(0,2)){
  p.continuation=resolvedContinuation(p.resolvedWorstBoard,oracle,metrics);
  delete p.resolvedWorstBoard;
 }
 return {leadSlots:scenarios[0].leadSlots,coverage:valid.length/scenarios.length,excluded,
  candidateCount:chosen.size,candidateUniverse:candidates.size,
  rivalPlanCount:sum(valid.map(c=>c.rival.plans.length)),rivalPlanUniverse:sum(valid.map(c=>c.rival.total)),
  best:rank[0]??null,alternative:rank[1]??null,...(continuation?{accuracy}:{})};
}
function evaluateLead(lead,mega,groups,oracle,settings,metrics,reserve=null,optimize=false){
 const reads=groups.map(g=>evaluateGroup(lead,mega,g,oracle,settings,metrics,reserve,false,optimize));
 const good=reads.filter(r=>r.best);
 if(!good.length)return null;
 const coverage=sum(reads.map(r=>r.coverage))/reads.length;
 // Equal weight per visible lead pair, not per number of synthetic Mega
 // forms or enemy plans. Missing groups remain disclosed; coverage is a
 // primary sort key rather than silently assigned an optimistic score.
 const scores=good.map(r=>r.best.worst),ordered=sorted(scores,(a,b)=>a-b);
 const lowerQuartile=ordered[Math.floor((ordered.length-1)*.25)];
 return {lead:lead.map(m=>m.slot),mega,coverage,groupCount:good.length,lowerQuartile,
  worst:ordered[0],mean:mean(scores),reads};
}
const compareLead=(a,b)=>b.coverage-a.coverage||b.lowerQuartile-a.lowerQuartile||b.mean-a.mean||b.worst-a.worst||
 (a.mega!==null)-(b.mega!==null)||pairKey(a.lead).localeCompare(pairKey(b.lead),'en')||(a.mega??0)-(b.mega??0);
function groupScenarios(preview){
 const groups=new Map();
 for(const s of preview.scenarios){const k=pairKey(s.leadSlots);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(s);}
 return [...groups.values()];
}
function normalizeSettings(settings={}){
 const s={ownPlans:10,rivalPlans:5,groupPlans:14,...settings};
 if(!limit(s.ownPlans,2,24)||!limit(s.rivalPlans,2,16)||!limit(s.groupPlans,2,48))throw Error('Invalid search bounds');
 return s;
}
const modeKey=(pair,mega)=>pairKey(pair)+'|'+(mega??0);
function memberWarnings(roster){
 return roster.map(m=>{const p=capabilityProfile(m);
  return {slot:m.slot,name:m.name,supported:p.moves.filter(x=>x.supported).map(x=>x.name),unsupported:p.unsupported,
   ability:p.abilityCoverage,item:p.itemCoverage,randomSecondary:p.moves.filter(x=>x.randomSecondary).map(x=>x.name),
   lowAccuracy:p.moves.filter(x=>x.supported&&typeof x.accuracy==='number'&&x.accuracy<100).map(x=>x.name)};
 });
}
const warningList=Object.freeze([
 'Candidato nativo parcial: las hipótesis son escenarios de estrés, no probabilidades ni sets revelados.',
 'Daño mínimo propio y máximo rival condicionado a impactos; empate rival primero. No azar de precisión, críticos aleatorios o efectos secundarios probabilísticos.',
 'No simula cambios/pivots, reemplazos, turnos completos T2+, todos los efectos ni todos los órdenes de entrada. Cobertura parcial de habilidades/items.',
 'El ranking no está calibrado contra partidas reales. No es un reemplazo certificado del motor HTML.'
]);
export function createNativeDecision(knowledge,draft,names,{rivalDraft=null,settings={},keyMode='object',pressureMode='actions'}={}){
 const newOracle=()=>createDamageOracle({keyMode,pressureMode});
 const roster=knowledge.decisionRoster(draft),preview=opponentScenarios(knowledge,names,{rivalDraft}),bounds=normalizeSettings(settings);
 const groups=groupScenarios(preview),oracle=newOracle(),metrics={branches:0};
 let analysis=null;const reservePreviews=new Map();
 let reserveContext=null;
 const reserves=()=>reserveContext??=(expandReserveScenarios(opponentScenarios(knowledge,names,{rivalDraft,reserveMode:true})));
 const task=(lead,mega,reserve=null)=>({lead:lead.map(x=>typeof x==='number'?x:x.slot),mega,reserve:reserve?.map(x=>typeof x==='number'?x:x.slot)??null});
 const taskKey=t=>JSON.stringify([t.lead,t.mega,t.reserve]);
 function evaluateLeadTask(t){
  const slots=(xs,n)=>Array.isArray(xs)&&xs.length===n&&new Set(xs).size===n&&xs.every(s=>Number.isInteger(s)&&roster.some(m=>m.slot===s));
  if(!t||!slots(t.lead,2)||t.mega!==null&&(!t.lead.includes(t.mega)||!roster.find(m=>m.slot===t.mega)?.mega)||
   t.reserve!==null&&(!slots(t.reserve,2)||t.reserve.some(s=>t.lead.includes(s))))throw Error('Invalid lead task');
  const lead=t.lead.map(s=>roster.find(m=>m.slot===s)),reserve=t.reserve?.map(s=>roster.find(m=>m.slot===s))??null;
  const o=newOracle(),m={branches:0},g=reserve?groupScenarios(reserves()):groups;
  const r=evaluateLead(lead,t.mega,g,o,reserve?{ownPlans:6,rivalPlans:4,groupPlans:6}:bounds,m,reserve,!!reserve);
  return {key:taskKey(t),result:r,metrics:{...m,damage:o.metrics()}};
 }
 const collect=(t,computed,m,fn)=>{
  if(!computed)return fn();
  const x=computed.get(taskKey(t));if(!x)throw Error('Missing lead task result');
  m.branches+=x.metrics.branches;return x.result;
 };
 const damageMetrics=(computed,o)=>computed?[...computed.values()].reduce((a,x)=>{
  for(const k of ['calls','hits','size'])a[k]+=x.metrics.damage[k];return a;
 },{calls:0,hits:0,size:0}):o.metrics();
 function analyze(onProgress=()=>{},computed=null){
  if(analysis)return analysis;
  const modes=new Map(),pairs=combinations(roster,2);
  for(const [i,pair] of pairs.entries()){
   for(const mega of [null,...pair.filter(x=>x.mega).map(x=>x.slot)]){
    const r=collect(task(pair,mega),computed,metrics,()=>evaluateLead(pair,mega,groups,oracle,bounds,metrics));
    if(r)modes.set(modeKey(pair,mega),r);
   }
   onProgress({completed:i+1,total:pairs.length,branches:metrics.branches});
  }
  const rows=[];
  for(const four of combinations(roster,4)){
   const candidates=[];
   for(const lead of combinations(four,2)){
    const reserve=four.filter(x=>!lead.includes(x));
    for(const mega of [null,...lead.filter(x=>x.mega).map(x=>x.slot)]){
     const r=modes.get(modeKey(lead,mega));if(!r)continue;
     // Reserve pair is an alternative fresh-entry coverage diagnostic,
     // never simulated as already active or as a guaranteed T2 switch.
     const reserveModes=[null,...(mega===null?reserve.filter(x=>x.mega).map(x=>x.slot):[])].map(m=>modes.get(modeKey(reserve,m))).filter(Boolean).sort(compareLead);
     const bench=reserveModes[0]??null;
     const baseScores=r.reads.map((x,i)=>x.best&&bench?.reads[i]?.best?Math.max(0,bench.reads[i].best.worst-x.best.worst):0);
     const reserveCoverage=mean(baseScores)||0;
     candidates.push({bring:four.map(x=>x.slot),lead:r.lead,mega:r.mega,reserve:reserve.map(x=>x.slot),coverage:r.coverage,
      lowerQuartile:r.lowerQuartile,worst:r.worst,mean:r.mean,score:r.mean+.25*reserveCoverage,reserveCoverage,
      reserveMode:bench?.mega??null,reserveEvaluated:!!bench,reads:r.reads});
    }
   }
   candidates.sort((a,b)=>b.coverage-a.coverage||b.lowerQuartile-a.lowerQuartile||b.score-a.score||b.worst-a.worst||
    (a.mega!==null)-(b.mega!==null)||pairKey(a.lead).localeCompare(pairKey(b.lead),'en'));
   if(candidates.length)rows.push(candidates[0]);
  }
  rows.sort((a,b)=>b.coverage-a.coverage||b.lowerQuartile-a.lowerQuartile||b.score-a.score||b.worst-a.worst||
    pairKey(a.bring).localeCompare(pairKey(b.bring),'en'));
  const ranking=rows.map((r,i)=>({rank:i+1,...r,reads:undefined}));
  const top=rows[0]??null;
  analysis={revision:NATIVE_DECISION_REVISION,status:top?'experimental-partial':'no-supported-plan',sourceRevision:knowledge.revision,
   scope:{preview:preview.coverage,settings:bounds,rowsRanked:rows.length,totalQuartets:15,leadModes:modes.size,
    probabilities:null},ranking,top,roster:roster.map(m=>({slot:m.slot,name:m.name,mega:m.mega?.name??null})),
   rivals:preview.names,coverage:memberWarnings(roster),warnings:[...warningList],metrics:{...metrics,damage:damageMetrics(computed,oracle)}};
  return analysis;
 }
 function adapt(revealedLead,{bring=null,lead=null,mega=undefined}={}){
  if(!analysis)throw Error('Analyze before reveal');
  if(!analysis.top)throw Error('No supported preview plan');
  const selected=bring??analysis.top.bring,activeLead=lead??analysis.top.lead,activeMega=mega===undefined?analysis.top.mega:mega;
  if(!Array.isArray(selected)||selected.length!==4||new Set(selected).size!==4||selected.some(s=>!roster.some(m=>m.slot===s))||
   !Array.isArray(activeLead)||activeLead.length!==2||new Set(activeLead).size!==2||activeLead.some(s=>!selected.includes(s))||
   activeMega!==null&&!activeLead.includes(activeMega))throw Error('Invalid locked selection/lead/Mega');
  const own=activeLead.map(s=>roster.find(m=>m.slot===s));
  if(activeMega!==null&&!own.find(m=>m.slot===activeMega)?.mega)throw Error('Invalid Mega candidate');
  const revealed=revealScenarios(preview,revealedLead),before=metrics.branches;
  const read=evaluateGroup(own,activeMega,revealed.scenarios,oracle,bounds,metrics);
  return {revision:NATIVE_DECISION_REVISION,status:read.best?'experimental-partial':'no-supported-plan',bring:[...selected],lead:[...activeLead],mega:activeMega,
   reveal:[...revealedLead],scope:revealed.coverage,read,warnings:[...warningList],metrics:{branches:metrics.branches-before,damage:oracle.metrics()}};
 }
 function adaptReserves(revealedLead,selection={}){
  // Keep the original journal/replay path unchanged. The comparison
  // evaluates both sides' explicit potential benches, never an assumed
  // observed opponent Bring 4. A pre-existing locked selection is required.
  if(!analysis?.top)throw Error('Analyze before reserve comparison');
  const selected=selection.bring??analysis.top.bring,activeLead=selection.lead??analysis.top.lead,activeMega=selection.mega===undefined?analysis.top.mega:selection.mega;
  if(!Array.isArray(selected)||selected.length!==4||new Set(selected).size!==4||selected.some(s=>!roster.some(m=>m.slot===s))||
   !Array.isArray(activeLead)||activeLead.length!==2||new Set(activeLead).size!==2||activeLead.some(s=>!selected.includes(s))||
   activeMega!==null&&!activeLead.includes(activeMega))throw Error('Invalid locked selection/lead/Mega');
  const own=activeLead.map(s=>roster.find(m=>m.slot===s));
  if(activeMega!==null&&!own.find(m=>m.slot===activeMega)?.mega)throw Error('Invalid Mega candidate');
  const reserve=selected.filter(s=>!activeLead.includes(s)).map(s=>roster.find(m=>m.slot===s));
  const hypotheses=reserveScenarios(knowledge,names,revealedLead,{rivalDraft});
  const localOracle=newOracle(),localMetrics={branches:0};
  const settings={ownPlans:8,rivalPlans:6,groupPlans:12};
  const read=evaluateGroup(own,activeMega,hypotheses.scenarios,localOracle,settings,localMetrics,reserve);
  return {revision:'native-reserve-live-v1',status:read.best?'experimental-partial':'no-supported-plan',
   bring:[...selected],lead:[...activeLead],mega:activeMega,reveal:[...revealedLead],
   scope:{...hypotheses.coverage,settings},read,metrics:{...localMetrics,damage:localOracle.metrics()},
   warnings:['Comparación independiente: no modifica el preview ni el journal M16.',
    'Reservas rivales hipotéticas: seis pares por hipótesis de lead. No probabilidades ni información revelada adicional.',
    'Cambios y pivots con destino preseleccionado. No reemplazos automáticos, segunda Mega, búsqueda completa T2 ni azar. Cobertura parcial de efectos y orden de entrada.']};
 }
 function compareQuartets(onProgress=()=>{},{optimize=false,computed=null}={}){
  if(!analysis?.top)throw Error('Analyze before reserve preview comparison');
  if(typeof optimize!=='boolean')throw Error('Expected explicit optimization flag');
  if(reservePreviews.has(optimize))return reservePreviews.get(optimize);
  // Evaluate the same fifteen M16 quartet finalists, holding each one's
  // lead and initial Mega fixed. This isolates the effect of the reserves,
  // not a claim of a globally optimal joint quartet/lead search.
  const hypotheses=reserves();
  const groups=groupScenarios(hypotheses),localOracle=newOracle(),localMetrics={branches:0};
  const settings={ownPlans:6,rivalPlans:4,groupPlans:6},rows=[],excluded=[];
  for(const [i,row] of analysis.ranking.entries()){
   const lead=row.lead.map(s=>roster.find(m=>m.slot===s)),reserve=row.reserve.map(s=>roster.find(m=>m.slot===s));
   const r=collect(task(lead,row.mega,reserve),computed,localMetrics,()=>evaluateLead(lead,row.mega,groups,localOracle,settings,localMetrics,reserve,optimize));
   if(r)rows.push({...r,bring:[...row.bring],reserve:[...row.reserve],baselineRank:row.rank,score:r.mean});
   else excluded.push({bring:[...row.bring],baselineRank:row.rank,reason:'no-supported-plan'});
   onProgress({completed:i+1,total:analysis.ranking.length,branches:localMetrics.branches});
  }
  rows.sort(compareLead);
  const ranking=rows.map(({reads,...r},i)=>({...r,rank:i+1}));
  const reservePreview={revision:'native-reserve-preview-v1',status:rows.length?'experimental-partial':'no-supported-plan',
   scope:{...hypotheses.coverage,settings,totalQuartets:15,baselineFinalists:analysis.ranking.length,rowsRanked:rows.length,
    leadPolicy:'fixed-M16-finalist-per-quartet',probabilities:null},ranking,
   top:rows[0]??null,baselineTop:analysis.top.bring,excluded,
   warnings:['Comparación pre-reveal de las reservas de cada finalista M16; lead y Mega inicial fijos. No búsqueda global de leads con reservas.',
    'Se evalúan todos los pares de lead y las seis reservas rivales por hipótesis. Sin probabilidad ni sets observados.',
    'Score de T1 y presión posterior; T2 completo no forma parte de este ranking. Sin reemplazos automáticos en T1, azar, late Mega ni cobertura completa de efectos.'],
   metrics:{...localMetrics,damage:damageMetrics(computed,localOracle)}};
  reservePreviews.set(optimize,reservePreview);return reservePreview;
 }
 function adaptTwoTurn(revealedLead,selection={}){
  if(!analysis?.top)throw Error('Analyze before continuation');
  const selected=selection.bring??analysis.top.bring,lead=selection.lead??analysis.top.lead,mega=selection.mega===undefined?analysis.top.mega:selection.mega;
  if(!Array.isArray(selected)||selected.length!==4||new Set(selected).size!==4||selected.some(s=>!roster.some(m=>m.slot===s))||
   !Array.isArray(lead)||lead.length!==2||new Set(lead).size!==2||lead.some(s=>!selected.includes(s))||
   mega!==null&&(!lead.includes(mega)||!roster.find(m=>m.slot===mega)?.mega))throw Error('Invalid locked selection/lead/Mega');
  const own=lead.map(s=>roster.find(m=>m.slot===s)),reserve=selected.filter(s=>!lead.includes(s)).map(s=>roster.find(m=>m.slot===s));
  const hypotheses=reserveScenarios(knowledge,names,revealedLead,{rivalDraft}),localOracle=newOracle(),localMetrics={branches:0,continuationBranches:0};
  const settings={ownPlans:8,rivalPlans:6,groupPlans:12};
  const read=evaluateGroup(own,mega,hypotheses.scenarios,localOracle,settings,localMetrics,reserve,true);
  return {revision:'native-two-turn-diagnostic-v2',status:read.best?'experimental-partial':'no-supported-plan',
   bring:[...selected],lead:[...lead],mega,reveal:[...revealedLead],scope:{...hypotheses.coverage,settings},
   read,warnings:['T1 se ordena como M19; T2 solo continúa la peor rama de cada uno de los dos planes.',
    'T2 es condicional a ese tablero hipotético resuelto: no usa información futura en el ranking T1 ni es una recomendación para el combate real.',
    'Reemplazos de KO enumerados; T2 acotado, sin azar, late Mega, duración completa de efectos ni búsqueda de todas las ramas T1.'],
   metrics:{...localMetrics,damage:localOracle.metrics()}};
 }
 function challengeOpening(revealedLead,selection={},options={}){
  if(!analysis?.top)throw Error('Analyze before opening challenge');
  const selected=selection.bring??analysis.top.bring,lead=selection.lead??analysis.top.lead,mega=selection.mega===undefined?analysis.top.mega:selection.mega;
  if(!Array.isArray(selected)||selected.length!==4||new Set(selected).size!==4||selected.some(s=>!roster.some(m=>m.slot===s))||
   !Array.isArray(lead)||lead.length!==2||new Set(lead).size!==2||lead.some(s=>!selected.includes(s))||
   mega!==null&&(!lead.includes(mega)||!roster.find(m=>m.slot===mega)?.mega))throw Error('Invalid locked selection/lead/Mega');
  const own=lead.map(s=>roster.find(m=>m.slot===s)),reserve=selected.filter(s=>!lead.includes(s)).map(s=>roster.find(m=>m.slot===s));
  const h=reserveScenarios(knowledge,names,revealedLead,{rivalDraft});
  const boards=h.scenarios.map(s=>({id:s.id,board:initializeBoard(own,s.pair,mega,s.mega,{ownReserve:reserve,rivalReserve:s.reserve})}));
  const comparison=compareResolvedOpenings(boards,{...options,keyMode,pressureMode});
  return {revision:'native-opening-challenge-v1',bring:[...selected],lead:[...lead],mega,reveal:[...revealedLead],...comparison,
   warnings:['Comparación de búsqueda sobre las mismas hipótesis y respuestas rivales ampliadas. El holdout interno no selecciona el plan ni es evidencia de juego independiente.',
    'La apertura M19 se reevalúa contra el mismo conjunto de respuestas. Los planes candidatos son comunes a todas las hipótesis ocultas.',
    'No altera preview, journal ni Learning. Daño adverso condicionado a impactos, cobertura parcial de mecánicas.']};
 }
 function refineQuartet(bring,onProgress=()=>{},{reuseFixed=false,computed=null}={}){
  if(!analysis?.top)throw Error('Analyze before lead refinement');
  if(!Array.isArray(bring)||bring.length!==4||new Set(bring).size!==4||bring.some(s=>!roster.some(m=>m.slot===s)))throw Error('Invalid quartet');
  const fixed=analysis.ranking.find(r=>pairKey(r.bring)===pairKey(bring));
  if(!fixed)throw Error('Quartet has no M16 finalist');
  const four=roster.filter(m=>bring.includes(m.slot)),hypotheses=reserves();
  const groups=groupScenarios(hypotheses),localOracle=newOracle(),localMetrics={branches:0};
  // Identical bounds and scoring to M20. Threat reuse was compared
  // against the control with exact semantic parity; no pruning by score.
  const settings={ownPlans:6,rivalPlans:4,groupPlans:6};
  const modes=combinations(four,2).flatMap(lead=>[null,...lead.filter(m=>m.mega).map(m=>m.slot)].map(mega=>({lead,mega})));
  const cached=reuseFixed?reservePreviews.get(true)?.top:null;
  const seed=cached&&pairKey(cached.bring)===pairKey(bring)?cached:null;
  let reusedModes=0;
  const rows=[],excluded=[];
  for(const [i,m] of modes.entries()){
   const reserve=four.filter(x=>!m.lead.includes(x));
   const reuse=seed&&pairKey(seed.lead)===pairKey(m.lead)&&seed.mega===m.mega;
   const r=reuse?Object.fromEntries(Object.entries(seed).filter(([k])=>k!=='baselineRank')):collect(task(m.lead,m.mega,reserve),computed,localMetrics,()=>evaluateLead(m.lead,m.mega,groups,localOracle,settings,localMetrics,reserve,true));
   if(reuse)reusedModes++;
   if(r)rows.push({...r,bring:four.map(x=>x.slot),reserve:reserve.map(x=>x.slot),score:r.mean});
   else excluded.push({lead:m.lead.map(x=>x.slot),mega:m.mega,reason:'no-supported-plan'});
   onProgress({completed:i+1,total:modes.length,branches:localMetrics.branches});
  }
  rows.sort(compareLead);
  const base=rows.find(r=>pairKey(r.lead)===pairKey(fixed.lead)&&r.mega===fixed.mega)??null;
  return {revision:'native-reserve-lead-refinement-v1',status:rows.length?'experimental-partial':'no-supported-plan',
   bring:four.map(m=>m.slot),scope:{...hypotheses.coverage,settings,leadPairs:6,modesAttempted:modes.length,modesRanked:rows.length,probabilities:null},
   baseline:base?{...base,reads:undefined}:null,top:rows[0]??null,ranking:rows.map(({reads,...r},i)=>({...r,rank:i+1})),excluded,
   metrics:{...localMetrics,damage:damageMetrics(computed,localOracle),reusedModes},
   warnings:['Refinamiento de un cuarteto explícito; se evalúan sus seis leads y sus Megas iniciales. No optimiza globalmente los quince cuartetos.',
    'Mismos límites y función de valor M20; las reservas rivales son hipótesis, no evidencia revelada. No cambia el ranking M16 ni el journal.',
    'Usar esta selección para jugar no demuestra superioridad competitiva; el feedback de M16 debe seguir atribuido a su recomendación real.']};
 }
 let unified=null;
 function analyzeUnified(onProgress=()=>{}){
  if(unified)return structuredClone(unified);
  const b=analyze(p=>onProgress({...p,phase:'base'}));
  const settings={baseline:b.scope.settings,reserve:{ownPlans:6,rivalPlans:4,groupPlans:6},refinedQuartets:1,
   live:{ownPlans:24,rivalPlans:24,baselinePlans:8,baselineGroupPlans:12,baselineRivalPlans:6,holdoutLimit:16,diagnostics:true}};
  if(!b.top){
   unified={...b,revision:UNIFIED_DECISION_REVISION,scope:{...b.scope,settings},warnings:[...b.warnings,'No hay finalista M16 evaluable.']};
   return structuredClone(unified);
  }
  const q=compareQuartets(p=>onProgress({...p,phase:'quartets'}),{optimize:true});
  if(!q.top){
   unified={...b,revision:UNIFIED_DECISION_REVISION,status:'no-supported-plan',top:null,ranking:[],
    scope:{...b.scope,settings,rowsRanked:0},warnings:['Sin cuarteto soportado en el modelo con reservas. No se sustituye silenciosamente por M16.']};
   return structuredClone(unified);
  }
  const r=refineQuartet(q.top.bring,p=>onProgress({...p,phase:'refine'}),{reuseFixed:true});
  return finishUnified(b,q,r,settings);
 }
 function finishUnified(b,q,r,settings){
  // All fifteen fixed finalists were compared on the same score. Refine
  // only the winner; other rows explicitly remain fixed-lead finalists.
  // Do not present the result as an exhaustive 90-mode search.
  const top={...(r.top??q.top),baselineRank:q.top.baselineRank,rank:1,leadRefined:!!r.top};
  const ranking=q.ranking.map((x,i)=>i?{...x,leadRefined:false}:Object.fromEntries(Object.entries(top).filter(([k])=>k!=='reads')));
  unified={revision:UNIFIED_DECISION_REVISION,status:'experimental-partial',sourceRevision:knowledge.revision,
   scope:{preview:q.scope,settings,rowsRanked:ranking.length,totalQuartets:15,leadModes:r.scope.modesAttempted,probabilities:null,
    policy:'all-fixed-finalists-refine-winner',baselineRevision:NATIVE_DECISION_REVISION},
   ranking,top,roster:b.roster,rivals:b.rivals,coverage:b.coverage,
   comparison:{baselineTop:{bring:b.top.bring,lead:b.top.lead,mega:b.top.mega},fixedWinnerLead:q.top.lead,refinedModes:r.scope.modesAttempted,
    excludedQuartets:q.excluded,excludedRefinement:r.excluded},
   warnings:['M23 candidato unificado. Compara los finalistas M16 con reservas y refina todos los leads del cuarteto ganador.',
    'Los demás cuartetos conservan el lead inicial. Los planes de preview usan búsqueda acotada; Live amplía las respuestas tras reveal.',
    'Sin probabilidades de uso, simulación completa T2, RNG completo ni certificación oficial. Learning inactivo.'],
   metrics:{branches:b.metrics.branches+q.metrics.branches+r.metrics.branches,baseBranches:b.metrics.branches,quartetBranches:q.metrics.branches,refinementBranches:r.metrics.branches,reusedModes:r.metrics.reusedModes}};
  return structuredClone(unified);
 }
 // The executor may distribute independent tasks across threads. Results
 // are assembled in the original task order; no sorting on completion
 // time, no pruning and no change in the M23 policy or replay semantics.
 let parallelRunning=false;
 async function analyzeUnifiedParallel(execute,onProgress=()=>{}){
  if(unified)return structuredClone(unified);
  if(typeof execute!=='function'||parallelRunning)throw Error('Expected one parallel executor');
  parallelRunning=true;
  const run=async(phase,tasks)=>{
   let completed=0,branches=0;
   const results=await execute(tasks,x=>{
    completed++;branches+=x.metrics.branches;onProgress({phase,completed,total:tasks.length,branches});
   });
   if(!Array.isArray(results)||results.length!==tasks.length)throw Error('Incomplete lead task results');
   const out=new Map();
   for(const [i,x] of results.entries()){
    const expected=taskKey(tasks[i]);
    if(!x||x.key!==expected||out.has(expected)||!Number.isInteger(x.metrics?.branches)||x.metrics.branches<0||
     !['calls','hits','size'].every(k=>Number.isInteger(x.metrics.damage?.[k])&&x.metrics.damage[k]>=0)||
     (x.result!==null&&(!x.result||pairKey(x.result.lead)!==pairKey(tasks[i].lead)||x.result.mega!==tasks[i].mega)))throw Error('Invalid lead task result');
    out.set(expected,x);
   }
   return out;
  };
  try{
   if(!analysis){
    const tasks=combinations(roster,2).flatMap(pair=>[null,...pair.filter(x=>x.mega).map(x=>x.slot)].map(mega=>task(pair,mega)));
    analyze(()=>{},await run('base',tasks));
   }
   const b=analysis;if(!b.top)return analyzeUnified();
   if(!reservePreviews.has(true)){
    const tasks=b.ranking.map(r=>task(r.lead,r.mega,r.reserve));
    compareQuartets(()=>{},{optimize:true,computed:await run('quartets',tasks)});
   }
   const q=reservePreviews.get(true);if(!q.top)return analyzeUnified();
   const four=roster.filter(m=>q.top.bring.includes(m.slot));
   const tasks=combinations(four,2).flatMap(lead=>[null,...lead.filter(m=>m.mega).map(m=>m.slot)].map(mega=>task(lead,mega,four.filter(x=>!lead.includes(x))))).filter(t=>pairKey(t.lead)!==pairKey(q.top.lead)||t.mega!==q.top.mega);
   const r=refineQuartet(q.top.bring,()=>{},{reuseFixed:true,computed:await run('refine',tasks)});
   const settings={baseline:b.scope.settings,reserve:{ownPlans:6,rivalPlans:4,groupPlans:6},refinedQuartets:1,
    live:{ownPlans:24,rivalPlans:24,baselinePlans:8,baselineGroupPlans:12,baselineRivalPlans:6,holdoutLimit:16,diagnostics:true}};
   return finishUnified(b,q,r,settings);
  }finally{parallelRunning=false;}
 }
 function adaptUnified(revealedLead,selection={}){
  if(!unified?.top)throw Error('Analyze unified before reveal');
  const locked={bring:selection.bring??unified.top.bring,lead:selection.lead??unified.top.lead,
   mega:selection.mega===undefined?unified.top.mega:selection.mega};
  const c=challengeOpening(revealedLead,locked,{diagnostics:true});
  // The withheld sample is not used to reselect a plan. Incomplete
  // hypotheses remain disclosed; the supported candidate is experimental.
  return {revision:UNIFIED_DECISION_REVISION,status:c.candidate?'experimental-partial':'no-supported-plan',
   bring:c.bring,lead:c.lead,mega:c.mega,reveal:c.reveal,scope:c.scope,
   read:{leadSlots:[...revealedLead],coverage:c.scope.covered/c.scope.hypotheses,excluded:c.scope.excluded,
    best:c.candidate,alternative:c.alternative??null},
   comparison:{baseline:c.baseline,delta:c.delta,holdout:c.holdout??null,diagnostics:c.diagnostics??null},
   metrics:c.metrics,warnings:[...c.warnings,'Principal y alternativa pertenecen a M23 y se registran bajo esa revisión. No se reordena usando el holdout.']};
 }
 return {analyze,adapt,adaptReserves,compareQuartets,adaptTwoTurn,challengeOpening,refineQuartet,analyzeUnified,analyzeUnifiedParallel,evaluateLeadTask,adaptUnified};
}
