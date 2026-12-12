// Compare scoped opponent universe construction on the pinned public fixture.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {opponentScenarios} from '../src/engine/native-opponent.mjs';

export function benchmarkProfileReuse(catalog,fixture){
 const knowledge=createNativeCatalog(catalog),names=fixture.rivals;
 const run=(reuseProfiles)=>{
  const start=performance.now();
  const outputs=[false,true].map(reserveMode=>opponentScenarios(knowledge,names,{reserveMode,reuseProfiles}));
  return {ms:performance.now()-start,outputs};
 };
 const warmRef=run(false),warmFast=run(true);assert.deepEqual(warmFast.outputs,warmRef.outputs);
 const rows=[];
 for(const reuseProfiles of [false,true,true,false]){
  const {ms,outputs}=run(reuseProfiles);
  assert.deepEqual(outputs,warmRef.outputs);
  rows.push({reuseProfiles,ms,scenarioCounts:outputs.map(o=>o.scenarios.length)});
 }
 const avg=flag=>rows.filter(x=>x.reuseProfiles===flag).reduce((sum,x)=>sum+x.ms,0)/2;
 const referenceMs=avg(false),candidateMs=avg(true);
 console.log(JSON.stringify({status:'PASS',scope:'opponent-profile-reuse-ab-v1',rows,referenceMs,candidateMs,reductionPct:100*(1-candidateMs/referenceMs),fullHypothesisParity:true,performanceSla:false}));
}
