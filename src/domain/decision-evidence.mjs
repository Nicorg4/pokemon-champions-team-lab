// Model coverage is independent of historical feedback and is NOT calibrated
// confidence. Pure projection of an existing decision, no search or scoring.
const array=x=>Array.isArray(x)?x:[];
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const finite=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const pairCount=(covered,total)=>Number.isSafeInteger(total)&&total>0&&Number.isSafeInteger(covered)&&covered>=0&&covered<=total?{covered,total}:null;
const delta=x=>x&&finite(x.worst)!==null&&finite(x.meanPairWorst??x.mean)!==null?{worst:x.worst,mean:x.meanPairWorst??x.mean}:null;
const pairKey=xs=>Array.isArray(xs)&&xs.length===2&&xs.every(x=>Number.isInteger(x)&&x>=1&&x<=6)&&xs[0]!==xs[1]?[...xs].sort((a,b)=>a-b).join(':'):null;
const supportedPlan=p=>!!p&&Array.isArray(p.actions)&&p.actions.length===2;
function capabilityRows(coverage,bring){
 const selected=new Set(array(bring));
 return array(coverage).filter(m=>selected.has(m.slot)).map(m=>({slot:m.slot,name:m.name,
  supported:array(m.supported).length,unsupported:array(m.unsupported).length,
  ability:m.ability??'unknown',item:m.item??'unknown',randomSecondary:array(m.randomSecondary).length,lowAccuracy:array(m.lowAccuracy).length}));
}
function previewPairs(top){
 const keys=new Map();let invalid=0,duplicates=0;
 for(const r of array(top?.reads)){
  const k=pairKey(r.leadSlots);if(!k){invalid++;continue;}
  if(keys.has(k)){duplicates++;keys.set(k,null);continue;}keys.set(k,r);
 }
 const rows=[...keys.values()].filter(Boolean);
 return {expected:15,represented:keys.size,withPlan:rows.filter(r=>supportedPlan(r.best)).length,
  complete:rows.filter(r=>supportedPlan(r.best)&&r.coverage===1&&Array.isArray(r.excluded)&&r.excluded.length===0).length,
  invalid,duplicates};
}
function previewComparison(c){
 if(!c)return null;
 const rows=array(c.compared),selected=rows.find(x=>x.rank===c.selectedControlRank),validation=c.validation;
 const raw=validation?.complete===true?delta({worst:validation.deltaWorst,meanPairWorst:validation.deltaMeanPairWorst}):null;
 return {source:c.previewPlanSource??null,reason:c.reason??null,selectedControlRank:count(c.selectedControlRank),
  comparedFinalists:rows.length,completeFinalists:rows.filter(x=>x.complete===true&&x.completePairs===15).length,
  selectedFitPairs:selected?pairCount(selected.completePairs,15):null,
  heldPairs:validation?pairCount(validation.coveredPairs,15):null,
  // Raw challenger is not necessarily selected by the gate.
  rawChallengerHeldDelta:raw,selectedVsControlHeldDelta:delta(c.proposal?.heldDelta),
  heldSelectionUsed:false,verdict:validation?.verdict??null};
}
function liveComparison(r){
 const c=r.candidatePolicy,base=r.comparison;
 if(c){
  const proposed=c.validation?.deltas?.held;
  return {source:c.livePlanSource??null,reason:c.reason??null,proposalSelected:c.proposal?.selected??null,
   rawChallengerHeldDelta:delta(proposed),selectedVsControlHeldDelta:delta(c.proposal?.heldDelta),
   validationStatus:c.validation?.status??null,verdict:c.validation?.verdict??null,
   fitHypotheses:pairCount(c.searchScope?.covered,c.searchScope?.hypotheses),
   fitJointPlans:pairCount(c.searchScope?.jointEvaluated,c.searchScope?.jointAvailable),
   heldSelectionUsed:false};
 }
 if(!base)return null;
 return {source:'M23-control',heldResponses:pairCount(base.holdout?.sampled,base.holdout?.available),
  selectedVsBaselineHeldWorstDelta:finite(base.holdout?.delta),
  accuracyPreferredKey:base.diagnostics?.accuracy?.preferredKey??null,
  primaryKey:r.read?.best?.key??null,heldSelectionUsed:false};
}
export function modelEvidence(snapshot,phase,previewCoverage=null){
 if(!['preview','live'].includes(phase)||!snapshot||typeof snapshot!=='object')throw Error('Expected decision evidence phase');
 const common={scope:'native-model-evidence-v1',phase,revision:snapshot.revision??null,status:snapshot.status??null,
  probability:null,confidenceCalibrated:false,independentGameEvidence:false,rankingActive:false,historyUsed:false,
  limits:['Coverage describes modeled hypotheses/actions, not their true game frequency.','Bounded search, partial mechanics and conditional diagnostics; no game-outcome confidence.',
          'Held responses/families are internal model checks, not independent games; never used to select the recorded plan.']};
 if(phase==='preview'){
  const top=snapshot.top;
  return {...common,quartetCandidates:pairCount(array(snapshot.ranking).length,15),
   pairs:previewPairs(top),selectedCapabilities:capabilityRows(snapshot.coverage,top?.bring),
   comparison:previewComparison(snapshot.candidatePolicy),
   searchScope:'fixed-or-bounded-finalists-not-exhaustive'};
 }
 const read=snapshot.read??{},scope=snapshot.scope??{};
 return {...common,primaryPresent:supportedPlan(read.best),alternativePresent:supportedPlan(read.alternative),
  hypotheses:pairCount(scope.covered,scope.hypotheses),coverageFraction:finite(read.coverage),
  sampledResponses:pairCount(scope.responsePlans,scope.responseUniverse),
  jointPlans:pairCount(scope.jointEvaluated,scope.jointAvailable),
  selectedCapabilities:capabilityRows(previewCoverage,snapshot.bring),
  comparison:liveComparison(snapshot),searchScope:'conditional-on-recorded-reveal'};
}
