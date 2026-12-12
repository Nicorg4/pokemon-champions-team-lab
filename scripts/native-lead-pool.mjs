import {Worker} from 'node:worker_threads';
export function createNodeLeadPool(payload,count=2){
 if(![2,4].includes(count))throw Error('Invalid worker count');
 const workers=Array.from({length:count},()=>new Worker(new URL('./native-lead-thread.mjs',import.meta.url),{workerData:payload}));
 let closed=false;
 function request(w,task){
  return new Promise((resolve,reject)=>{
   const clear=()=>{clearTimeout(timer);w.off('message',message);w.off('error',error);w.off('exit',exit);};
   const error=e=>{clear();reject(e);},exit=code=>error(Error('Lead worker exited '+code));
   const message=x=>{clear();if(x.error)reject(Error(x.error));else resolve(x.result);};
   const timer=setTimeout(()=>error(Error('Lead task deadline exceeded')),90000);
   w.once('message',message);w.once('error',error);w.once('exit',exit);w.postMessage(task);
  });
 }
 async function execute(tasks,done){
  const out=new Array(tasks.length);let next=0;
  await Promise.all(workers.map(async w=>{
   while(!closed&&next<tasks.length){const i=next++;out[i]=await request(w,tasks[i]);done(out[i]);}
  }));
  if(closed)throw Error('Pool closed');return out;
 }
 async function close(){closed=true;await Promise.all(workers.map(w=>w.terminate()));}
 return {execute,close};
}
