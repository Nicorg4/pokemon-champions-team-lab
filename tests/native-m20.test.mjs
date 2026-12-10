import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision,resolvedContinuation,createValueMemo} from '../src/engine/native-decision.mjs';
import {initializeBoard,simulateTurn,createDamageOracle,boardValue} from '../src/engine/native-turn.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
const fixture=()=>{const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name);return {k,draft,names};};
test('all fifteen quartet finalists evaluated with all six rival bench pairs; baseline unchanged',()=>{
 const {k,draft,names}=fixture(),d=createNativeDecision(k,draft,names,{rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2}});
 assert.throws(()=>d.compareQuartets(),/Analyze/);
 const p=d.analyze(),before=JSON.stringify(p),r=d.compareQuartets();
 assert.equal(r.scope.scenarioCount,90);assert.equal(r.scope.pairCount,15);assert.equal(r.scope.rowsRanked,15);
 assert.equal(r.scope.probabilities,null);assert.equal(r.ranking.length,15);assert.ok(r.metrics.branches>0);
 for(const row of r.ranking){const old=p.ranking.find(x=>x.rank===row.baselineRank);assert.deepEqual(row.bring,old.bring);assert.deepEqual(row.lead,old.lead);assert.equal(row.mega,old.mega);}
 assert.equal(JSON.stringify(p),before);assert.equal(d.compareQuartets(),r);
 const control=d.compareQuartets(()=>{},{optimize:false});
 const {metrics:fast,...f}=r,{metrics:slow,...s}=control;assert.deepEqual(f,s);
 assert.equal(fast.branches,slow.branches);assert.ok(fast.damage.calls<slow.damage.calls);
});
test('resolved continuation enumerates replacement choices and never alters its input',()=>{
 const {k,draft}=fixture(),r=k.decisionRoster(draft),o=createDamageOracle();
 const b=initializeBoard(r.slice(0,2),r.slice(0,2),null,null,{ownReserve:r.slice(2,4),rivalReserve:r.slice(2,4)});
 const t=simulateTurn(b,[],o);t.actors[0].hp=0;t.actors[2].hp=0;
 const before=JSON.stringify(t),c=resolvedContinuation(t,o);
 assert.equal(c.status,'conditional-resolved-board');assert.equal(c.ownReplacementOptions,2);assert.equal(c.rivalReplacementOptions,2);
 assert.equal(c.best.responses.length,4);assert.ok(c.branches>0);
 assert.equal(c.best.ownReplacement.length,1);assert.ok(c.best.responses.every(x=>x.initial.actors.filter(a=>a.hp>0).length===4));
 assert.equal(JSON.stringify(t),before);
});
test('terminal continuation does not fabricate more actions',()=>{
 const {k,draft}=fixture(),r=k.decisionRoster(draft),o=createDamageOracle();
 const b=initializeBoard(r.slice(0,2),r.slice(0,2),null,null,{ownReserve:r.slice(2,4),rivalReserve:r.slice(2,4)});
 const t=simulateTurn(b,[],o);for(const a of [...t.actors,...t.reserves])if(a.side==='rival')a.hp=0;
 const c=resolvedContinuation(t,o);assert.equal(c.status,'terminal');assert.equal(c.branches,0);
});
test('conditional T2 does not rerank T1 or inject future evidence into preview',()=>{
 const {k,draft,names}=fixture(),d=createNativeDecision(k,draft,names,{rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2}});
 const p=d.analyze(),before=JSON.stringify(p),a=d.adaptReserves([1,2]),b=d.adaptTwoTurn([1,2]);
 assert.equal(b.read.best.key,a.read.best.key);assert.equal(b.read.best.worst,a.read.best.worst);
 assert.ok(b.read.best.continuation);assert.ok(b.metrics.continuationBranches>0);
 assert.ok(!Object.hasOwn(b.read.best,'resolvedWorstBoard'));assert.equal(JSON.stringify(p),before);
});

test('exact board value memo ignores trace only, preserves fields, HP, stats, item and replacement identity',()=>{
 const {k,draft}=fixture(),r=k.decisionRoster(draft),o=createDamageOracle(),metrics={};
 const b=initializeBoard(r.slice(0,2),r.slice(0,2),null,null,{ownReserve:r.slice(2,4),rivalReserve:r.slice(2,4)});
 const memo=createValueMemo(o);
 assert.deepEqual(memo(b,metrics),boardValue(b,o));b.trace.push({type:'audit'});
 assert.deepEqual(memo(b,metrics),boardValue(b,o));assert.equal(metrics.valueHits,1);
 for(const edit of [()=>b.actors[0].hp--,()=>b.actors[0].stages.Atk++,()=>b.field.ours.tailwind=3,()=>b.actors[0].item='choiceband',()=>b.actors[0].stats={...b.actors[0].stats,Atk:10}]){
  edit();assert.deepEqual(memo(b,metrics),boardValue(b,o));
 }
 assert.equal(metrics.valueHits,1);assert.equal(metrics.valueCalls,7);
});
