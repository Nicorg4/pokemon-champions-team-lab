import {createNativeCatalog} from '/src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '/src/engine/native-decision.mjs';
let session=null;
self.onmessage=e=>{
 try{
  const {kind,payload,task}=e.data;
  if(kind==='init'){
   if(session)throw Error('Worker already initialized');
   session=createNativeDecision(createNativeCatalog(payload.catalog),payload.draft,payload.rivals,
    {rivalDraft:payload.rivalDraft,settings:payload.settings,keyMode:'compact',pressureMode:payload.pressureMode??'actions'});
   self.postMessage({kind:'ready'});
  }else if(kind==='evaluate'&&session){
   self.postMessage({kind:'result',result:session.evaluateLeadTask(task)});
  }else throw Error('Invalid lead worker operation');
 }catch(e){self.postMessage({kind:'error',error:e.message||String(e)});}
};
