// Opt-in M31 policy. M23 remains an immutable control and the default.
// No real reveal during preview; no held outcome selects a quartet or action.
import {createNativeDecision,UNIFIED_DECISION_REVISION} from './native-decision.mjs';
import {auditPreviewFinalists,auditPreviewFinalistsParallel,searchThreatCandidate} from './native-threat-coverage.mjs';
export const INTEGRATED_DECISION_REVISION='native-decision-m31-v1';
const copy=structuredClone;
const selection=x=>({bring:[...x.bring],lead:[...x.lead],mega:x.mega});
const same=(a,b)=>a.mega===b.mega&&[...a.bring].sort().join() === [...b.bring].sort().join()&&[...a.lead].sort().join() === [...b.lead].sort().join();
const flags={learningActive:false,historyUsed:false,probabilities:null,automaticPromotion:false,selectionUsedHoldout:false,independentGameEvidence:false};
function finishIntegratedPreview(baseline,audit){
 if(baseline?.revision!==UNIFIED_DECISION_REVISION)throw Error('Expected M23 control preview');
 const out=copy(baseline);
 out.revision=INTEGRATED_DECISION_REVISION;
 out.scope={...out.scope,policy:'m31-integrated-fit-gates-v1',controlRevision:UNIFIED_DECISION_REVISION};
 out.warnings=[...out.warnings.map(w=>'Control M23: '+w),'M31 experimental: selección acotada de finalistas M23 y T1 común por lead hipotético. Los scores de la tabla son del control M23.','Sin Learning ni prior histórico activo en esta revisión; observaciones previas solo como diagnóstico.'];
 if(!baseline.top||baseline.ranking.length<2){
  out.candidatePolicy={...flags,controlRevision:UNIFIED_DECISION_REVISION,reason:'insufficient-control-finalists',selectedControlRank:baseline.top?.rank??null,previewPlanSource:'M23',controlTop:baseline.top?selection(baseline.top):null};
  return out;
 }
 if(!audit)throw Error('Missing mixed audit');
 const chosen=audit.proposal.selectedRank??baseline.top.rank,row=audit.rows.find(x=>x.rank===chosen);
 if(!row)throw Error('Missing selected fit row');
 const original=baseline.ranking.find(x=>x.rank===chosen);
 if(!original||!same(original,row))throw Error('Finalist differs from control selection');
 const complete=row.complete&&row.reads.length===15&&row.reads.every(x=>x.complete&&x.best);
 if(chosen!==baseline.top.rank&&!complete)throw Error('Incomplete selected training row');
 // Proposal first, remaining alternatives in M23 control order, not a
 // newly scored global ranking. Do not mix incompatible score scales.
 const annotate=x=>{const fit=audit.rows.find(y=>y.rank===x.rank);return {...copy(x),controlRank:x.rank,policyFit:fit?{complete:fit.complete,worst:fit.worst,meanPairWorst:fit.meanPairWorst}:null};};
 const top=annotate(chosen===baseline.top.rank?baseline.top:original);
 if(complete){
  top.reads=row.reads.map(x=>({leadSlots:x.pair,coverage:1,excluded:[],best:x.best,alternative:x.alternative??null}));
  top.coverage=1;top.groupCount=15;
 }
 top.rank=1;
 out.top=top;
 out.ranking=[Object.fromEntries(Object.entries(top).filter(([k])=>k!=='reads')),...baseline.ranking.filter(x=>x.rank!==chosen).map(annotate)].map((x,i)=>({...x,rank:i+1}));
 out.candidatePolicy={...flags,controlRevision:UNIFIED_DECISION_REVISION,controlTop:selection(baseline.top),selectedControlRank:chosen,
  reason:audit.proposal.reason,proposal:audit.proposal,rawControlRank:audit.selectedRank,previewPlanSource:complete?'mixed-training':'M23',
  compared:audit.rows.map(x=>({rank:x.rank,...selection(x),complete:x.complete,worst:x.worst,meanPairWorst:x.meanPairWorst,completePairs:x.reads.filter(y=>y.complete).length})),
  validation:audit.held?{complete:audit.held.complete,coveredPairs:audit.held.coveredPairs,deltaWorst:audit.held.deltaWorst,deltaMeanPairWorst:audit.held.deltaMeanPairWorst,verdict:audit.verdict}:null,
  fitPairDeltas:audit.fitPairDeltas??[],partition:audit.partition,limits:audit.limits};
 out.metrics={...out.metrics,controlBranches:out.metrics.branches,mixedPreviewBranches:audit.searchBranches,branches:out.metrics.branches+audit.searchBranches};
 return out;
}
export function integratePreview(knowledge,draft,names,baseline,{rivalDraft=null,onProgress=()=>{}}={}){
 const audit=baseline?.top&&baseline.ranking.length>=2?auditPreviewFinalists(knowledge,draft,names,baseline,{rivalDraft,onProgress}):null;
 return finishIntegratedPreview(baseline,audit);
}
export async function integratePreviewParallel(knowledge,draft,names,baseline,execute,{rivalDraft=null,onProgress=()=>{}}={}){
 const audit=baseline?.top&&baseline.ranking.length>=2?await auditPreviewFinalistsParallel(knowledge,draft,names,baseline,execute,{rivalDraft,onProgress}):null;
 return finishIntegratedPreview(baseline,audit);
}
export function adaptIntegrated(knowledge,draft,names,session,preview,reveal,override={}, {rivalDraft=null}={}){
 if(preview?.revision!==INTEGRATED_DECISION_REVISION||!preview.top)throw Error('Analyze M31 before reveal');
 if(!Array.isArray(reveal)||reveal.length!==2||new Set(reveal).size!==2||reveal.some(x=>!Number.isInteger(x)||x<1||x>6))throw Error('Invalid reveal');
 const locked={bring:override.bring??preview.top.bring,lead:override.lead??preview.top.lead,mega:override.mega===undefined?preview.top.mega:override.mega};
 // M23 tactical control uses the same actual own selection. No post-reveal
 // quartet replacement and no misleading cross-selection comparison.
 const control=session.adaptUnified(reveal,locked),out=copy(control);
 out.revision=INTEGRATED_DECISION_REVISION;
 const policy={...flags,controlRevision:UNIFIED_DECISION_REVISION,previewControlRank:preview.candidatePolicy.selectedControlRank,selectionOverride:!same(control,preview.top),
  lockedSelection:selection(control),livePlanSource:'M23-same-selection',reason:'no-supported-control-plan',proposal:null,validation:null,continuation:null};
 out.candidatePolicy=policy;
 if(control.read.best?.plan){
  const shadow=searchThreatCandidate(knowledge,draft,names,reveal,locked,control.read.best.plan,{rivalDraft,responseCap:16,variantMode:'mixed'});
  policy.reason=shadow.proposal?.reason??shadow.status;policy.proposal=shadow.proposal??null;
  policy.validation={status:shadow.status,verdict:shadow.verdict??null,deltas:shadow.deltas??null,partition:shadow.partition??null};
  policy.continuation=shadow.continuation??null;
  policy.searchScope=shadow.searchScope??null;
  if(shadow.proposal?.selected==='candidate'){
   if(!shadow.candidateView||!shadow.searchScope||shadow.searchScope.covered!==shadow.searchScope.hypotheses)throw Error('Invalid accepted Live proposal');
   out.read={leadSlots:[...reveal],coverage:1,excluded:[],best:shadow.candidateView,alternative:copy(control.read.best)};
   out.scope={...shadow.searchScope,policy:'m31-mixed-training',probabilities:null};
   out.comparison=null;policy.livePlanSource='mixed-training';
  }
  out.metrics={...out.metrics,mixedLiveBranches:shadow.searchBranches??0};
 }
 out.warnings=[...out.warnings.map(w=>'Control M23: '+w),'M31 usa el Bring/Lead/Mega bloqueado; un cambio se registra como override. Gate táctico solo con datos de búsqueda.','El control Live M23 usa la misma selección propia. T2 reservado es diagnóstico condicional; no reordena T1.'];
 return out;
}
export function createIntegratedDecision(knowledge,draft,names,options={}){
 const baseline=createNativeDecision(knowledge,draft,names,options);
 let saved=null;
 const finish=(control,onProgress)=>{saved=integratePreview(knowledge,draft,names,control,{rivalDraft:options.rivalDraft??null,onProgress:p=>onProgress({...p,phase:'mixed'})});return copy(saved);};
 return {
  analyze(onProgress=()=>{}){return saved?copy(saved):finish(baseline.analyzeUnified(onProgress),onProgress);},
  async analyzeParallel(execute,onProgress=()=>{}){if(saved)return copy(saved);const control=await baseline.analyzeUnifiedParallel(execute,onProgress);saved=await integratePreviewParallel(knowledge,draft,names,control,execute,{rivalDraft:options.rivalDraft??null,onProgress:p=>onProgress({...p,phase:'mixed'})});return copy(saved);},
  adapt(reveal,selection){return adaptIntegrated(knowledge,draft,names,baseline,saved,reveal,selection,{rivalDraft:options.rivalDraft??null});}
 };
}
