import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEntryBoard} from '../src/engine/entry-state.mjs';
import {createEntryBranch,applyBranchEvent} from '../src/engine/entry-branch.mjs';
import {createEntryPlanMemo} from '../src/engine/entry-plan-memo.mjs';
const fixture=()=>createEntryBranch(createEntryBoard([{id:'a',side:'ours',slot:0,speciesNumber:1,ability:'Other'},{id:'r',side:'rival',slot:0,speciesNumber:2,ability:'Other'}]));
const steps=[{type:'action',action:{actorId:'a',kind:'move',category:'physical',target:{kind:'single',slot:0}}}];
const effect=n=>({status:'resolved',events:[{type:'stages',id:'r',delta:{Def:n}}]});
test('audit/cached/off reproduce full plan; audit actually recomputes hits',()=>{
 const input=fixture(),make=mode=>{let calls=0;const memo=createEntryPlanMemo({contextKey:'fixture-v1',mode,resolve:()=>{calls++;return effect(-1)}});return {memo,calls:()=>calls};};
 const modes=['audit','cached','off'].map(make);
 const results=modes.map(({memo})=>[memo.evaluate(input,steps),memo.evaluate(input,steps)]);
 assert.deepEqual(results[0],results[1]);assert.deepEqual(results[1],results[2]);
 assert.deepEqual(modes.map(m=>m.calls()),[2,1,2]);
 assert.equal(modes[0].memo.metrics().recomputedHits,1);
 assert.equal(modes[2].memo.metrics().bypassed,2);
});
test('exact state, action plan, audit prefix and actor order isolate memo entries',()=>{
 const b=fixture(),m=createEntryPlanMemo({contextKey:'v1',mode:'cached',resolve:()=>effect(-1)});
 const changed=applyBranchEvent(b,{type:'stages',id:'r',delta:{Def:1}});
 const prefix={...b,board:{...b.board,events:[{type:'fixture'}]}};
 const reordered={...b,board:{...b.board,actors:[...b.board.actors].reverse()}};
 const plan=JSON.parse(JSON.stringify(steps));plan[0].action.category='special';
 for(const [input,actions] of [[b,steps],[changed,steps],[prefix,steps],[reordered,steps],[b,plan]])m.evaluate(input,actions);
 assert.equal(m.metrics().misses,5);assert.equal(m.metrics().hits,0);
 assert.deepEqual(m.evaluate(prefix,steps).branch.board.events,[{type:'fixture'}]);
 assert.equal(m.metrics().hits,1);
});
test('separate context owners never share results; returned mutation cannot poison cache',()=>{
 const b=fixture(),a=createEntryPlanMemo({contextKey:'one',mode:'cached',resolve:()=>effect(-1)}),c=createEntryPlanMemo({contextKey:'two',mode:'cached',resolve:()=>effect(1)});
 const first=a.evaluate(b,steps);first.branch.board.actors[1].stages.Def=6;
 assert.equal(a.evaluate(b,steps).branch.board.actors[1].stages.Def,-1);
 assert.equal(c.evaluate(b,steps).branch.board.actors[1].stages.Def,1);
 assert.equal(c.metrics().misses,1);
});
test('incomplete branches are never cached and audit detects non-deterministic resolver',()=>{
 const b=fixture(),m=createEntryPlanMemo({contextKey:'one',mode:'cached',resolve:()=>({status:'unresolved',reason:'unknown'})});
 assert.equal(m.evaluate(b,steps).status,'incomplete');assert.equal(m.evaluate(b,steps).status,'incomplete');
 assert.equal(m.metrics().incomplete,2);assert.equal(m.metrics().size,0);
 let n=0;const a=createEntryPlanMemo({contextKey:'one',resolve:()=>effect(++n)});
 a.evaluate(b,steps);assert.throws(()=>a.evaluate(b,steps),/audit mismatch/);
});
test('bounded LRU evicts and misses again without changing output',()=>{
 const b=fixture(),m=createEntryPlanMemo({contextKey:'one',mode:'cached',maxEntries:1,resolve:()=>effect(-1)});
 const first=m.evaluate(b,steps);
 m.evaluate(applyBranchEvent(b,{type:'stages',id:'r',delta:{Def:1}}),steps);
 assert.deepEqual(m.evaluate(b,steps),first);assert.equal(m.metrics().evictions,2);
 assert.equal(m.metrics().size,1);m.clear();assert.equal(m.metrics().size,0);
});
test('invalid input cannot alias a valid JSON cache key',()=>{
 const b=fixture(),m=createEntryPlanMemo({contextKey:'one',resolve:()=>effect(-1)});
 for(const extra of [undefined,NaN,Infinity,-0,new Date(),()=>0,[,1],{get x(){return 1}}])
  assert.throws(()=>m.evaluate({...b,extra},steps),/memo input|memo array|memo field|plain JSON/);
 assert.equal(m.metrics().calls,0);
 assert.throws(()=>createEntryPlanMemo({contextKey:'',resolve:()=>effect(1)}));
});
