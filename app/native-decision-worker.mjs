import {createLeadPool} from '/native-lead-pool.mjs';
import {modelEvidence} from '/src/domain/decision-evidence.mjs';
const modelDiagnostic=(snapshot,phase,coverage=null)=>{try{return modelEvidence(snapshot,phase,coverage);}catch(e){return {error:e.message};}};
import {createNativeCatalog} from '/src/knowledge/native-catalog.mjs';
import {createNativeDecision,NATIVE_DECISION_REVISION,UNIFIED_DECISION_REVISION} from '/src/engine/native-decision.mjs';
import {INTEGRATED_DECISION_REVISION,integratePreview,integratePreviewParallel,adaptIntegrated} from '/src/engine/native-integrated.mjs';
import {opponentThreatCoverage,auditThreatPlans,searchThreatCandidate,auditPreviewFinalists} from '/src/engine/native-threat-coverage.mjs';
let session=null,revision=null,threatContext=null;
self.onmessage=async event=>{
 const {kind,requestId,payload}=event.data;
 try{
  const started=performance.now();
  if(kind==='analyze'){
   session=null;threatContext=null;revision=payload.engineRevision??NATIVE_DECISION_REVISION;
   if(![NATIVE_DECISION_REVISION,UNIFIED_DECISION_REVISION,INTEGRATED_DECISION_REVISION].includes(revision))throw Error('Unknown native engine revision');
   const unified=revision!==NATIVE_DECISION_REVISION;
   const knowledge=createNativeCatalog(payload.catalog);
   session=createNativeDecision(knowledge,payload.draft,payload.rivals,{rivalDraft:payload.rivalDraft,settings:payload.settings,keyMode:unified?'compact':'object',pressureMode:unified?'direct':'actions'});
   const progress=p=>self.postMessage({kind:'progress',requestId,progress:p});
   let result,controlPreview,setupEnd,controlEnd;
   const workers=unified&&[2,4].includes(payload.workers)?payload.workers:0;
   const mixedOptions={rivalDraft:payload.rivalDraft,onProgress:p=>progress({...p,phase:'mixed'})};
   if(workers){
    const pool=await createLeadPool({...payload,pressureMode:'direct'},workers);
    try{
     setupEnd=performance.now();
     controlPreview=await session.analyzeUnifiedParallel(pool.execute,progress);controlEnd=performance.now();
     result=revision===INTEGRATED_DECISION_REVISION?await integratePreviewParallel(knowledge,payload.draft,payload.rivals,controlPreview,pool.execute,mixedOptions):controlPreview;
    }finally{pool.close();}
   }else{
    setupEnd=performance.now();
    controlPreview=(unified?session.analyzeUnified:session.analyze)(progress);controlEnd=performance.now();
    result=revision===INTEGRATED_DECISION_REVISION?integratePreview(knowledge,payload.draft,payload.rivals,controlPreview,mixedOptions):controlPreview;
   }
   const decisionEnd=performance.now(),elapsedMs=decisionEnd-started;
   threatContext={knowledge,draft:payload.draft,rivals:payload.rivals,rivalDraft:payload.rivalDraft??null,context:payload.priorContext,preview:controlPreview,integratedPreview:revision===INTEGRATED_DECISION_REVISION?result:null,revealStarted:false,lockedSelection:null};
   let threatCoverage=null;try{threatCoverage=opponentThreatCoverage(knowledge,payload.rivals,{rivalDraft:threatContext.rivalDraft});}catch(e){threatCoverage={error:e.message};}
   const timing={workers,setupMs:setupEnd-started,controlMs:controlEnd-setupEnd,mixedMs:decisionEnd-controlEnd,coverageMs:performance.now()-decisionEnd};
   self.postMessage({kind:'analysis',requestId,result,elapsedMs,threatCoverage,timing,modelEvidence:modelDiagnostic(result,'preview')});
  }else if(kind==='preview-challenge'){
   if(!threatContext||threatContext.revealStarted||revision!==UNIFIED_DECISION_REVISION)throw Error('Requiere preview M23 anterior al reveal');
   const {knowledge,draft,rivals,rivalDraft,preview,context}=threatContext;
   const result=auditPreviewFinalists(knowledge,draft,rivals,preview,{rivalDraft,prior:payload.prior??null,priorContext:{...context,...payload.priorReceipt},onProgress:p=>self.postMessage({kind:'preview-challenge-progress',requestId,progress:p})});
   self.postMessage({kind:'preview-challenge',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='adapt'){
   if(threatContext)threatContext.revealStarted=true;
   if(!session)throw Error('No preview session');
   let result;
   if(revision===INTEGRATED_DECISION_REVISION){
    const c=threatContext,selection=payload.selection;
    if(c.lockedSelection&&JSON.stringify(c.lockedSelection)!==JSON.stringify(selection))throw Error('La selección propia ya quedó bloqueada para este reveal.');
    result=adaptIntegrated(c.knowledge,c.draft,c.rivals,session,c.integratedPreview,payload.reveal,selection,{rivalDraft:c.rivalDraft});
    c.lockedSelection=structuredClone(selection);
   }else result=(revision===UNIFIED_DECISION_REVISION?session.adaptUnified:session.adapt)(payload.reveal,payload.selection);
   self.postMessage({kind:'live',requestId,result,elapsedMs:performance.now()-started,modelEvidence:modelDiagnostic(result,'live',threatContext?.preview?.coverage)});
  }else if(kind==='threat-audit'){
   if(!session||!threatContext||revision!==UNIFIED_DECISION_REVISION)throw Error('M23 preview requerido');
   const {knowledge,draft,rivals,rivalDraft}=threatContext;
   const result=auditThreatPlans(knowledge,draft,rivals,payload.reveal,payload.selection,payload.plans,{rivalDraft,responseCap:16,variantMode:payload.variantMode??'control',prior:payload.prior??null,priorContext:{...threatContext.context,...payload.priorReceipt}});
   self.postMessage({kind:'threat-audit',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='threat-shadow'){
   if(!session||!threatContext||revision!==UNIFIED_DECISION_REVISION)throw Error('M23 preview requerido');
   const {knowledge,draft,rivals,rivalDraft}=threatContext;
   const result=searchThreatCandidate(knowledge,draft,rivals,payload.reveal,payload.selection,payload.original,{rivalDraft,responseCap:16,variantMode:payload.variantMode??'control',prior:payload.prior??null,priorContext:{...threatContext.context,...payload.priorReceipt}});
   self.postMessage({kind:'threat-shadow',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='adapt-reserves'){
   if(!session)throw Error('No preview session');
   const result=session.adaptReserves(payload.reveal,payload.selection);
   self.postMessage({kind:'reserve-live',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='compare-quartets'){
   if(!session)throw Error('No preview session');
   const result=session.compareQuartets(progress=>self.postMessage({kind:'quartet-progress',requestId,progress}));
   self.postMessage({kind:'quartet-comparison',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='adapt-two-turn'){
   if(!session)throw Error('No preview session');
   const result=session.adaptTwoTurn(payload.reveal,payload.selection);
   self.postMessage({kind:'two-turn',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='challenge-opening'){
   if(!session)throw Error('No preview session');
   const result=session.challengeOpening(payload.reveal,payload.selection);
   self.postMessage({kind:'opening-challenge',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='refine-quartet'){
   if(!session)throw Error('No preview session');
   const result=session.refineQuartet(payload.bring,progress=>self.postMessage({kind:'refine-progress',requestId,progress}));
   self.postMessage({kind:'refined-quartet',requestId,result,elapsedMs:performance.now()-started});
  }else throw Error('Unknown worker operation');
 }catch(e){self.postMessage({kind:['threat-audit','threat-shadow','preview-challenge'].includes(kind)?kind+'-error':'error',requestId,error:e.message||String(e)});}
};
