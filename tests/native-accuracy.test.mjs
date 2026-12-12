import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
import {initializeBoard,simulateTurn,createDamageOracle,baseAccuracyBranches} from '../src/engine/native-turn.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
const fixture=()=>{const {catalog,draft}=tacticalFixture();catalog.moves.find(m=>m.id==='hit').accuracy=70;catalog.moves.find(m=>m.id==='wave').accuracy=90;const k=createNativeCatalog(catalog);return {k,draft,r:k.decisionRoster(draft)};};
const a=(actor,move,target=null)=>({actor,move,target,kind:'damage'});
const get=(b,id)=>b.actors.find(x=>x.id===id);
test('raw accuracy masks are independent per spread target and sum to one',()=>{
 const {r}=fixture(),b=initializeBoard(r.slice(0,2),r.slice(0,2)),actions=[a('o1','hit','r1'),a('o2','wave')];
 const m=baseAccuracyBranches(b,actions);assert.equal(m.events.length,3);assert.equal(m.branches.length,8);
 assert.ok(Math.abs(m.branches.reduce((s,x)=>s+x.weight,0)-1)<1e-12);
 assert.ok(Math.abs(m.branches[0].weight-.7*.9*.9)<1e-12);
 assert.equal(baseAccuracyBranches(b,actions,{maxEvents:2}).branches,null);
});
test('spread miss affects only intended slot, no damage or effects on missed target',()=>{
 const {r}=fixture(),b=initializeBoard(r.slice(0,2),r.slice(0,2)),o=createDamageOracle(),actions=[a('o2','wave')];
 const x=simulateTurn(b,actions,o,{misses:['o2|rival:0']});
 assert.equal(get(x,'r1').hp,get(b,'r1').hp);assert.ok(get(x,'r2').hp<get(b,'r2').hp);
 assert.ok(x.trace.some(e=>e.type==='miss'&&e.target==='r1'));
 assert.throws(()=>simulateTurn(b,actions,o,{misses:['o2|single']}),/Unknown accuracy/);
});
test('miss preserves choice lock but prevents pivot and self stat changes',()=>{
 const {r}=fixture(),m=r[0].moves[0];r[0].moves=[{...m,id:'uturn',nativeEffect:{...m.nativeEffect,pivot:true,self:{boosts:{atk:-1}}}}];r[0].item='choiceband';
 const b=initializeBoard(r.slice(0,2),r.slice(0,2),null,null,{ownReserve:r.slice(2,4),rivalReserve:r.slice(2,4)});
 const action={...a('o1','uturn','r1'),replacement:'o3'};
 const x=simulateTurn(b,[action],createDamageOracle(),{misses:['o1|single']});
 assert.equal(get(x,'o1').choiceLock,'uturn');assert.equal(get(x,'o1').stages.Atk,0);assert.equal(get(x,'r1').hp,get(b,'r1').hp);
 assert.ok(!get(x,'o3'));assert.ok(!x.trace.some(e=>e.type==='pivot'));
});
test('accuracy comparison covers both finalists without changing all-hit recommendations',()=>{
 const {k,draft}=fixture(),d=createNativeDecision(k,draft,draft.members.map(m=>m.name),{rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2}});
 d.analyze();const old=d.adaptReserves([1,2]),r=d.adaptTwoTurn([1,2]),risk=r.read.accuracy;
 assert.equal(old.read.best.key,r.read.best.key);assert.equal(risk.allHitKey,old.read.best.key);assert.equal(risk.status,'conditional-comparison');
 assert.equal(risk.candidates.length,2);assert.ok(risk.candidates.some(c=>c.realizations>c.paired));
 assert.ok(risk.candidates.every(c=>c.coverage===1&&Number.isFinite(c.worstExpected)));
 assert.ok(risk.candidates.some(c=>c.key===risk.preferredKey));assert.ok(r.metrics.accuracyBranches>0);
});
