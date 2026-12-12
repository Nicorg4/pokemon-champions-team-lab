// Same-run A/B on explicitly trusted local source checkouts. No private
// backup, prior or upstream runtime execution. Timings are observations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {availableParallelism} from 'node:os';
const [catalogPath,baselineRoot]=process.argv.slice(2);
if(!catalogPath||!baselineRoot)throw Error('Usage: benchmark_integrated_preview.mjs CATALOG.json TRUSTED_BASELINE_ROOT');
const currentRoot=fileURLToPath(new URL('../',import.meta.url)),referenceRoot=resolve(baselineRoot);
const catalog=JSON.parse(readFileSync(catalogPath,'utf8'));
const fixture=JSON.parse(execFileSync(process.execPath,[resolve(currentRoot,'scripts/trial_source_fixture.mjs'),catalogPath],{encoding:'utf8',timeout:30000}));
async function load(root){
 const loadModule=p=>import(pathToFileURL(resolve(root,p)).href);
 const [k,d,p]=await Promise.all([loadModule('src/knowledge/native-catalog.mjs'),loadModule('src/engine/native-integrated.mjs'),loadModule('scripts/native-lead-pool.mjs')]);
 return {knowledge:k.createNativeCatalog,engine:d.createIntegratedDecision,pool:p.createNodeLeadPool};
}
const engines={reference:await load(referenceRoot),candidate:await load(currentRoot)};
let expected=null,expectedLive=null;
const runs=[];
// Nested ABBA: baseline-2/candidate-2/candidate-4/candidate-4/candidate-2/baseline-2.
// Compare worker counts within the candidate, and cumulative performance
// against the original policy-equivalent M31.21 with the same worker count.
const configurations=[
 {label:'reference',workers:2},{label:'candidate',workers:2},
 {label:'candidate',workers:4},{label:'candidate',workers:4},
 {label:'candidate',workers:2},{label:'reference',workers:2}
];
for(const {label,workers} of configurations){
 const m=engines[label],start=performance.now(),cpuStart=process.cpuUsage(),rssStart=process.memoryUsage.rss();
 let rssPeak=rssStart;const sample=()=>{rssPeak=Math.max(rssPeak,process.memoryUsage.rss());};
 const timer=setInterval(sample,100),batches=[];let pool=null,preview,decision;
 try{
  const knowledge=m.knowledge(catalog),options={rivalDraft:null,keyMode:'compact',pressureMode:'direct'};
  decision=m.engine(knowledge,fixture.draft,fixture.rivals,options);
  pool=m.pool({catalog,draft:fixture.draft,rivals:fixture.rivals,options},workers);
  preview=await decision.analyzeParallel(async(tasks,done)=>{
   const phase=tasks[0]?.kind==='mixed-fit-v1'?'mixed':['base','quartets','refine'][batches.length]??'other';
   const t=performance.now(),result=await pool.execute(tasks,done);
   batches.push({phase,tasks:tasks.length,wallMs:Math.round(performance.now()-t)});
   sample();return result;
  });
 }finally{
  try{sample();if(pool)await pool.close();}finally{clearInterval(timer);}
 }
 const cpu=process.cpuUsage(cpuStart),previewMs=Math.round(performance.now()-start);
 const liveStart=performance.now(),live=decision.adapt([1,2]),liveMs=Math.round(performance.now()-liveStart);
 if(expected){assert.deepEqual(preview,expected);assert.deepEqual(live,expectedLive);}else{expected=preview;expectedLive=live;}
 runs.push({label,workers,previewMs,liveMs,branches:preview.metrics.branches,selectedRank:preview.candidatePolicy.selectedControlRank,
  processCpuMs:Math.round((cpu.user+cpu.system)/1000),rssStartMiB:Math.round(rssStart/1048576),sampledRssPeakMiB:Math.round(rssPeak/1048576),batches});
 console.log(JSON.stringify({benchmarkRun:true,...runs.at(-1)}));
}
const aggregate=(label,workers)=>{
 const rows=runs.filter(x=>x.label===label&&x.workers===workers);assert.equal(rows.length,2);
 const mean=k=>rows.reduce((s,x)=>s+x[k],0)/rows.length;
 return {previewMs:mean('previewMs'),liveMs:mean('liveMs'),processCpuMs:mean('processCpuMs'),sampledRssPeakMiB:mean('sampledRssPeakMiB')};
};
const reference=aggregate('reference',2),candidate=aggregate('candidate',2),candidate4=aggregate('candidate',4);
console.log(JSON.stringify({status:'PASS',scope:'integrated-preview-ab-v2',workers:2,availableParallelism:availableParallelism(),runs,reference,candidate,previewReductionPct:100*(1-candidate.previewMs/reference.previewMs),fullSnapshotParity:true,allCandidateBelow8s:runs.filter(x=>x.label==='candidate'&&x.workers===2).every(x=>x.previewMs<8000),performanceSla:false}));
console.log(JSON.stringify({status:'PASS',scope:'integrated-worker-scaling-v1',availableParallelism:availableParallelism(),two:candidate,four:candidate4,fourWorkerReductionPct:100*(1-candidate4.previewMs/candidate.previewMs),fullSnapshotParity:true,allFourBelow8s:runs.filter(x=>x.label==='candidate'&&x.workers===4).every(x=>x.previewMs<8000),rssSampling:'process-wide approximate peak; GC and prior runs may affect values',defaultChanged:false,performanceSla:false}));

// Run the diagnostic only after the independent ABBA measurements.
const {profileControl}=await import('./benchmark_control_profile.mjs');
await profileControl(catalog,fixture);

// Isolate the opponent profile construction cost from the full engine A/B.
const {benchmarkProfileReuse}=await import('./benchmark_profile_reuse.mjs');
benchmarkProfileReuse(catalog,fixture);
