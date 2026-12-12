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
for(const label of ['reference','candidate','candidate','reference']){
 const m=engines[label],start=performance.now(),knowledge=m.knowledge(catalog),options={rivalDraft:null,keyMode:'compact',pressureMode:'direct'};
 const decision=m.engine(knowledge,fixture.draft,fixture.rivals,options),pool=m.pool({catalog,draft:fixture.draft,rivals:fixture.rivals,options},2);
 let preview;
 try{preview=await decision.analyzeParallel(pool.execute);}finally{await pool.close();}
 const previewMs=Math.round(performance.now()-start),liveStart=performance.now(),live=decision.adapt([1,2]),liveMs=Math.round(performance.now()-liveStart);
 if(expected){assert.deepEqual(preview,expected);assert.deepEqual(live,expectedLive);}else{expected=preview;expectedLive=live;}
 runs.push({label,previewMs,liveMs,branches:preview.metrics.branches,selectedRank:preview.candidatePolicy.selectedControlRank});
 console.log(JSON.stringify({benchmarkRun:true,...runs.at(-1)}));
}
const aggregate=label=>{const rows=runs.filter(x=>x.label===label);return {previewMs:rows.reduce((s,x)=>s+x.previewMs,0)/rows.length,liveMs:rows.reduce((s,x)=>s+x.liveMs,0)/rows.length}};
const reference=aggregate('reference'),candidate=aggregate('candidate');
console.log(JSON.stringify({status:'PASS',scope:'integrated-preview-ab-v1',workers:2,availableParallelism:availableParallelism(),runs,reference,candidate,previewReductionPct:100*(1-candidate.previewMs/reference.previewMs),fullSnapshotParity:true,allCandidateBelow8s:runs.filter(x=>x.label==='candidate').every(x=>x.previewMs<8000),performanceSla:false}));

// Run the diagnostic only after the independent ABBA measurements.
const {profileControl}=await import('./benchmark_control_profile.mjs');
await profileControl(catalog,fixture);

// Isolate the opponent profile construction cost from the full engine A/B.
const {benchmarkProfileReuse}=await import('./benchmark_profile_reuse.mjs');
benchmarkProfileReuse(catalog,fixture);
