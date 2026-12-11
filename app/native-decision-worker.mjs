import {createLeadPool} from '/native-lead-pool.mjs';
import {createNativeCatalog} from '/src/knowledge/native-catalog.mjs';
import {createNativeDecision,NATIVE_DECISION_REVISION,UNIFIED_DECISION_REVISION} from '/src/engine/native-decision.mjs';
import {opponentThreatCoverage,auditThreatPlans,searchThreatCandidate,auditPreviewFinalists} from '/src/engine/native-threat-coverage.mjs';
let session=null,revision=null,threatContext=null;
self.onmessage=async event=>{
 const {kind,requestId,payload}=event.data;
 try{
  const started=performance.now();
  if(kind==='analyze'){
   session=null;threatContext=null;revision=payload.engineRevision??NATIVE_DECISION_REVISION;
   if(![NATIVE_DECISION_REVISION,UNIFIED_DECISION_REVISION].includes(revision))throw Error('Unknown native engine revision');
   const knowledge=createNativeCatalog(payload.catalog);
   session=createNativeDecision(knowledge,payload.draft,payload.rivals,{rivalDraft:payload.rivalDraft,settings:payload.settings,keyMode:revision===UNIFIED_DECISION_REVISION?'compact':'object',pressureMode:revision===UNIFIED_DECISION_REVISION?'direct':'actions'});
   const progress=p=>self.postMessage({kind:'progress',requestId,progress:p});
   let result;
   if(revision===UNIFIED_DECISION_REVISION&&[2,4].includes(payload.workers)){
    const pool=await createLeadPool({...payload,pressureMode:'direct'},payload.workers);
    try{result=await session.analyzeUnifiedParallel(pool.execute,progress);}finally{pool.close();}
   }else result=(revision===UNIFIED_DECISION_REVISION?session.analyzeUnified:session.analyze)(progress);
   const elapsedMs=performance.now()-started;
   threatContext={knowledge,draft:payload.draft,rivals:payload.rivals,rivalDraft:payload.rivalDraft??null,context:payload.priorContext,preview:result,revealStarted:false};
   let threatCoverage=null;try{threatCoverage=opponentThreatCoverage(knowledge,payload.rivals,{rivalDraft:threatContext.rivalDraft});}catch(e){threatCoverage={error:e.message};}
   self.postMessage({kind:'analysis',requestId,result,elapsedMs,threatCoverage});
  }else if(kind==='preview-challenge'){
   if(!threatContext||threatContext.revealStarted||revision!==UNIFIED_DECISION_REVISION)throw Error('Requiere preview M23 anterior al reveal');
   const {knowledge,draft,rivals,rivalDraft,preview,context}=threatContext;
   const result=auditPreviewFinalists(knowledge,draft,rivals,preview,{rivalDraft,prior:payload.prior??null,priorContext:{...context,...payload.priorReceipt},onProgress:p=>self.postMessage({kind:'preview-challenge-progress',requestId,progress:p})});
   self.postMessage({kind:'preview-challenge',requestId,result,elapsedMs:performance.now()-started});
  }else if(kind==='adapt'){
   if(threatContext)threatContext.revealStarted=true;
   if(!session)throw Error('No preview session');
   const result=(revision===UNIFIED_DECISION_REVISION?session.adaptUnified:session.adapt)(payload.reveal,payload.selection);
   self.postMessage({kind:'live',requestId,result,elapsedMs:performance.now()-started});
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
