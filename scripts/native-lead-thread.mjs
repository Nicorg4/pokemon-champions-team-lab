import {parentPort,workerData} from 'node:worker_threads';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
const {catalog,draft,rivals,options}=workerData;
const session=createNativeDecision(createNativeCatalog(catalog),draft,rivals,options);
parentPort.on('message',task=>{
 try{parentPort.postMessage({result:session.evaluateLeadTask(task)});}
 catch(e){parentPort.postMessage({error:e.message||String(e)});}
});
