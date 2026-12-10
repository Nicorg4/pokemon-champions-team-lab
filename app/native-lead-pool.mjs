// Browser worker pool for independent deterministic lead tasks.
// No network fetch other than same-origin worker modules.
export async function createLeadPool(payload,count){
 if(!Number.isInteger(count)||count<2||count>4)throw Error('Invalid lead worker count');
 const workers=[],pending=new Map();let closed=false;
 function request(w,data){
  if(closed)return Promise.reject(Error('Lead pool closed'));
  return new Promise((resolve,reject)=>{
   const finish=(fn,value)=>{const p=pending.get(w);if(!p)return;clearTimeout(p.timer);pending.delete(w);fn(value);};
   const timer=setTimeout(()=>finish(reject,Error('Lead task deadline exceeded')),90000);
   pending.set(w,{timer,reject:e=>finish(reject,e)});
   w.onmessage=e=>{if(e.data?.kind==='error')finish(reject,Error(e.data.error));else finish(resolve,e.data);};
   w.onerror=e=>{e.preventDefault();finish(reject,Error(e.message||'Lead worker failed'));};
   w.onmessageerror=()=>finish(reject,Error('Lead worker message failed'));
   try{w.postMessage(data);}catch(e){finish(reject,e);}
  });
 }
 function close(){
  if(closed)return;closed=true;
  for(const p of [...pending.values()])p.reject(Error('Lead pool closed'));
  for(const w of workers)w.terminate();
 }
 try{
  for(let i=0;i<count;i++)workers.push(new Worker('/native-lead-worker.mjs',{type:'module'}));
  const ready=await Promise.all(workers.map(w=>request(w,{kind:'init',payload})));
  if(ready.some(x=>x.kind!=='ready'))throw Error('Lead worker initialization failed');
 }catch(e){close();throw e;}
 async function execute(tasks,done){
  const rows=new Array(tasks.length);let cursor=0;
  await Promise.all(workers.map(async w=>{
   while(cursor<tasks.length&&!closed){
    const index=cursor++,r=await request(w,{kind:'evaluate',task:tasks[index]});
    if(r.kind!=='result')throw Error('Invalid lead worker response');
    rows[index]=r.result;done(r.result);
   }
  }));
  if(closed)throw Error('Lead pool closed');
  return rows;
 }
 return {execute,close};
}
