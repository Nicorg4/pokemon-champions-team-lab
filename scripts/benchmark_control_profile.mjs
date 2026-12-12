// M32.4: separate diagnostic of the M23 control, not a timed A/B sample.
// Public pinned fixture only. No policy, snapshot, search budget or prior changes.
import assert from 'node:assert/strict';
import {Session} from 'node:inspector/promises';
import {performance} from 'node:perf_hooks';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
import {createNodeLeadPool} from './native-lead-pool.mjs';

const PHASES=['base','quartets','refine'];
const METRICS=['baseBranches','quartetBranches','refinementBranches'];

// CPU samples count self frames, not inclusive call-tree time. Retain GC/native
// frames and normalize source paths so the report does not expose host paths.
export function summarizeProfile(profile,limit=20){
 const nodes=new Map(profile.nodes.map(n=>[n.id,n.callFrame]));
 const counts=new Map();
 for(const id of profile.samples??[]){
  const f=nodes.get(id);assert.ok(f,'Unknown CPU sample node');
  const url=f.url??'',source=url.includes('/src/')?'src/'+url.split('/src/').at(-1):
   url.includes('/scripts/')?'scripts/'+url.split('/scripts/').at(-1):url.startsWith('node:')?url:url?'(other)':'(native)';
  const key=JSON.stringify([f.functionName||'(anonymous)',source,f.lineNumber+1]);
  counts.set(key,(counts.get(key)??0)+1);
 }
 const samples=profile.samples?.length??0;
 return {samples,top:[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en')).slice(0,limit).map(([key,count])=>{
  const [functionName,source,line]=JSON.parse(key);
  return {functionName,source,line,selfSamples:count,selfPct:100*count/samples};
 })};
}

async function sampleTask(session,task,expected){
 const inspector=new Session();inspector.connect();
 try{
  await inspector.post('Profiler.enable');
  await inspector.post('Profiler.setSamplingInterval',{interval:1000});
  await inspector.post('Profiler.start');
  const start=performance.now();
  const result=session.evaluateLeadTask(task);
  const wallMs=performance.now()-start;
  const {profile}=await inspector.post('Profiler.stop');
  assert.deepEqual(result,expected,'Profiled task differs from worker result');
  const summary=summarizeProfile(profile);
  assert.ok(summary.samples>0,'No CPU samples collected');
  return {task,wallMs,branches:result.metrics.branches,damage:result.metrics.damage,...summary};
 }finally{inspector.disconnect();}
}

export async function profileControl(catalog,fixture){
 const {draft,rivals}=fixture,options={rivalDraft:null,keyMode:'compact',pressureMode:'direct'};
 const makeSession=()=>createNativeDecision(createNativeCatalog(catalog),draft,rivals,options);
 const control=makeSession(),pool=createNodeLeadPool({catalog,draft,rivals,options},2);
 const rows=[];let preview;
 const start=performance.now();
 try{
  preview=await control.analyzeUnifiedParallel(async(tasks,done)=>{
   const phase=PHASES[rows.length];assert.ok(phase,'Unexpected control phase');
   assert.ok(tasks.every(t=>phase==='base'?t.reserve===null:Array.isArray(t.reserve)));
   const t0=performance.now(),results=await pool.execute(tasks,done),wallMs=performance.now()-t0;
   assert.equal(results.length,tasks.length);
   const branches=results.reduce((n,x)=>n+x.metrics.branches,0);
   // Select the largest task by deterministic workload, not observed outcome
   // quality or completion order. Tie goes to original task order.
   const heaviest=results.reduce((best,x,i)=>best===null||x.metrics.branches>results[best].metrics.branches?i:best,null);
   rows.push({phase,wallMs,branches,tasks:tasks.length,heaviest:heaviest===null?null:{task:tasks[heaviest],result:results[heaviest]}});
   return results;
  });
 }finally{await pool.close();}
 const wallMs=performance.now()-start;
 assert.ok(preview.top,'Pinned fixture must produce a control finalist');
 assert.equal(rows.length,PHASES.length);
 for(const [i,row] of rows.entries())assert.equal(row.branches,preview.metrics[METRICS[i]],'Phase branch accounting mismatch');
 console.log(JSON.stringify({scope:'m32-control-phase-v1',workers:2,wallMs,phases:rows.map(({heaviest,...row})=>row),branches:preview.metrics.branches,reusedModes:preview.metrics.reusedModes}));
 // Profile representative tasks outside the parallel run, with fresh sessions.
 // These CPU shares are per-task diagnostics, not full-Analyze CPU shares.
 for(const {phase,heaviest} of rows){
  if(!heaviest)continue;
  const sample=await sampleTask(makeSession(),heaviest.task,heaviest.result);
  console.log(JSON.stringify({scope:'m32-control-task-cpu-v1',phase,...sample,exactWorkerResultParity:true}));
 }
 console.log(JSON.stringify({status:'PASS',scope:'m32-control-profile-v1',profiledTasks:rows.filter(r=>r.heaviest).length,policyChanged:false,performanceSla:false}));
}
