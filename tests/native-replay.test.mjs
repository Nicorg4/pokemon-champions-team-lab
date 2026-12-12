import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision,UNIFIED_DECISION_REVISION} from '../src/engine/native-decision.mjs';
import {createIntegratedDecision,INTEGRATED_DECISION_REVISION} from '../src/engine/native-integrated.mjs';
import {replayNative} from '../scripts/replay_native.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';

test('native replay checks full semantic preview and reveal, excludes cache metrics',()=>{
 const {catalog,draft}=tacticalFixture(),bytes=Buffer.from(JSON.stringify(catalog)),rivals=draft.members.map(m=>m.name);
 const d=createNativeDecision(createNativeCatalog(catalog),draft,rivals,{rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:3}});
 const input={catalogSha256:createHash('sha256').update(bytes).digest('hex'),draft,rivals,rivalDraft:draft};
 const preview=d.analyze();d.adapt([2,3]);const live=d.adapt([1,2]);
 const record=JSON.parse(JSON.stringify({format:'team-lab-native-analysis-v1',input,preview,live}));
 assert.equal(replayNative(bytes,record).status,'PASS');
 assert.equal(replayNative(bytes,{format:'team-lab-native-journal-v1',events:{preview:{body:{input,preview}},reveal:{body:live}}}).status,'PASS');
 assert.throws(()=>replayNative(Buffer.concat([bytes,Buffer.from(' ')]),record),/fingerprint/);
 record.preview.top.score+=1;
 assert.equal(replayNative(bytes,record).status,'FAIL');
});

test('unified preview, live, and replay share revision and do not rewrite M16 or stored preview',()=>{
 const {catalog,draft}=tacticalFixture(),bytes=Buffer.from(JSON.stringify(catalog)),rivals=draft.members.map(m=>m.name);
 const d=createNativeDecision(createNativeCatalog(catalog),draft,rivals,{rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2}});
 assert.throws(()=>d.adaptUnified([1,2]),/Analyze unified/);
 const old=d.analyze(),before=JSON.stringify(old),preview=d.analyzeUnified(),saved=JSON.stringify(preview);
 assert.equal(preview.revision,UNIFIED_DECISION_REVISION);assert.equal(preview.ranking.length,15);assert.equal(preview.top.rank,1);
 assert.equal(preview.ranking.filter(x=>x.leadRefined).length,1);
 assert.equal(preview.scope.probabilities,null);
 const live=d.adaptUnified([1,2]);assert.equal(live.revision,preview.revision);
 assert.deepEqual(live.bring,preview.top.bring);assert.deepEqual(live.lead,preview.top.lead);
 assert.ok(live.read.best&&live.read.alternative);assert.equal(live.comparison.holdout.selectionUsed,false);
 assert.equal(preview.metrics.reusedModes,1);assert.equal(live.comparison.diagnostics.selectionUsed,false);
 assert.deepEqual(live.comparison.diagnostics.continuation.map(x=>x.key),[live.read.best.key,live.read.alternative.key]);
 assert.deepEqual(live.comparison.diagnostics.accuracy.candidates.map(x=>x.key),[live.read.best.key,live.read.alternative.key]);
 assert.equal(JSON.stringify(old),before);assert.equal(JSON.stringify(preview),saved);
 preview.top.score+=1;assert.equal(JSON.stringify(d.analyzeUnified()),saved);
 const record={format:'team-lab-native-analysis-v1',input:{catalogSha256:createHash('sha256').update(bytes).digest('hex'),draft,rivals,rivalDraft:draft,engineRevision:UNIFIED_DECISION_REVISION},preview:JSON.parse(saved),live};
 assert.equal(replayNative(bytes,record).status,'PASS');
 assert.throws(()=>replayNative(bytes,{...record,live:{...live,revision:old.revision}}),/revision/);
});

test('compact damage key preserves complete unified preview and live semantics',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),rivals=draft.members.map(m=>m.name);
 const options={rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2}};
 const a=createNativeDecision(k,draft,rivals,options),b=createNativeDecision(k,draft,rivals,{...options,keyMode:'compact'});
 const p=a.analyzeUnified(),q=b.analyzeUnified();assert.deepEqual(q,p);
 assert.deepEqual(b.adaptUnified([1,2]),a.adaptUnified([1,2]));
 assert.throws(()=>createNativeDecision(k,draft,rivals,{...options,keyMode:'bad'}),/key mode/);
});

test('direct pressure preserves the full compact-key unified preview and Live snapshot',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),rivals=draft.members.map(m=>m.name);
 const options={rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2},keyMode:'compact'};
 const a=createNativeDecision(k,draft,rivals,options),b=createNativeDecision(k,draft,rivals,{...options,pressureMode:'direct'});
 assert.deepEqual(b.analyzeUnified(),a.analyzeUnified());
 assert.deepEqual(b.adaptUnified([1,2]),a.adaptUnified([1,2]));
});

test('independent lead tasks assemble the exact unified snapshot and Live despite reverse completion order',async()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),rivals=draft.members.map(m=>m.name);
 draft.members[0].item='Stone';draft.members[0].megaForm='Unit 0 Mega';draft.members[0].megaAbility='Mega';
 const options={rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2},keyMode:'compact',pressureMode:'direct'};
 const a=createNativeDecision(k,draft,rivals,options),b=createNativeDecision(k,draft,rivals,options);
 const agents=[createNativeDecision(k,draft,rivals,options),createNativeDecision(k,draft,rivals,options)],progress=[];
 const execute=async(tasks,done)=>{
  const rows=new Array(tasks.length);
  for(let i=tasks.length-1;i>=0;i--){rows[i]=agents[i%2].evaluateLeadTask(tasks[i]);done(rows[i]);}
  return rows;
 };
 const p=a.analyzeUnified(),q=await b.analyzeUnifiedParallel(execute,x=>progress.push(x));
 assert.deepEqual(q,p);assert.deepEqual(b.adaptUnified([1,2]),a.adaptUnified([1,2]));
 assert.deepEqual([...new Set(progress.map(x=>x.phase))],['base','quartets','refine']);
 assert.equal(q.metrics.reusedModes,1);
 assert.throws(()=>agents[0].evaluateLeadTask({lead:[1,1],mega:null,reserve:null}),/Invalid lead task/);
 assert.deepEqual(await b.analyzeUnifiedParallel(()=>{throw Error('must reuse');}),q);
});
test('failed task batch does not produce an analysis or permit unified reveal',async()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),rivals=draft.members.map(m=>m.name),d=createNativeDecision(k,draft,rivals,{rivalDraft:draft});
 await assert.rejects(d.analyzeUnifiedParallel(async()=>[]),/Incomplete/);
 assert.throws(()=>d.adaptUnified([1,2]),/Analyze unified/);
});

test('M31 integrated snapshot preserves original control, locks selection and replays separately',()=>{
 const {catalog,draft}=tacticalFixture(),bytes=Buffer.from(JSON.stringify(catalog)),k=createNativeCatalog(catalog),rivals=draft.members.map(m=>m.name);
 const options={rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2},keyMode:'compact',pressureMode:'direct'};
 const d=createIntegratedDecision(k,draft,rivals,options),control=createNativeDecision(k,draft,rivals,options),before=JSON.stringify(control.analyzeUnified());
 assert.throws(()=>d.adapt([1,2]),/Analyze M31/);
 const preview=d.analyze(),saved=JSON.stringify(preview);
 assert.equal(preview.revision,INTEGRATED_DECISION_REVISION);assert.equal(preview.ranking.length,15);
 assert.equal(preview.top.rank,1);assert.equal(preview.candidatePolicy.learningActive,false);
 assert.equal(preview.candidatePolicy.selectionUsedHoldout,false);assert.equal(preview.top.reads.length,15);
 assert.ok(preview.top.reads.every(r=>r.best.actions.length===2&&r.best.worstCase.board));
 const live=d.adapt([1,2]);assert.equal(live.revision,preview.revision);assert.deepEqual(live.bring,preview.top.bring);
 assert.equal(live.candidatePolicy.livePlanSource,'M23-same-selection');assert.equal(live.candidatePolicy.selectionOverride,false);
 const override={bring:preview.ranking[1].bring,lead:preview.ranking[1].lead,mega:preview.ranking[1].mega};
 const changed=d.adapt([2,3],override);assert.deepEqual(changed.bring,override.bring);assert.equal(changed.candidatePolicy.selectionOverride,true);
 assert.equal(JSON.stringify(control.analyzeUnified()),before);assert.equal(JSON.stringify(d.analyze()),saved);
 const record={format:'team-lab-native-analysis-v1',input:{catalogSha256:createHash('sha256').update(bytes).digest('hex'),draft,rivals,rivalDraft:draft,engineRevision:preview.revision},preview,live};
 assert.equal(replayNative(bytes,record).status,'PASS');
 record.live.candidatePolicy.reason='tampered';assert.equal(replayNative(bytes,record).status,'FAIL');
});

test('integrated parallel failed mixed batch cannot expose a preview or permit reveal',async()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name),options={rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2}};
 const d=createIntegratedDecision(k,draft,names,options),agent=createNativeDecision(k,draft,names,options);
 await assert.rejects(d.analyzeParallel(async(tasks,done)=>{if(tasks[0]?.kind==='mixed-fit-v1')return [];return tasks.map(t=>{const v=agent.evaluateLeadTask(t);done(v);return v;});}),/Incomplete mixed/);
 assert.throws(()=>d.adapt([1,2]),/Analyze M31/);
});
