import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
import {reserveScenarios} from '../src/engine/native-opponent.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
test('reserve hypotheses enumerate all six unseen pairs without pretending actual bring is known',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name);
 const r=reserveScenarios(k,names,[1,2],{rivalDraft:draft});
 assert.equal(r.scenarios.length,6);assert.equal(r.coverage.probabilities,null);
 assert.equal(new Set(r.scenarios.map(s=>s.reserve.map(m=>m.slot).join(':'))).size,6);
 assert.ok(r.scenarios.every(s=>s.reserve.length===2&&s.reserve.every(m=>![1,2].includes(m.slot))));
 const h=reserveScenarios(k,names,[1,2]);assert.equal(h.scenarios.filter(s=>s.mega===null).length,12);
});
test('reserve-aware live comparison uses locked quartet and leaves preview and standard adaptation intact',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name);
 const d=createNativeDecision(k,draft,names,{rivalDraft:draft,settings:{ownPlans:3,rivalPlans:2,groupPlans:4}});
 assert.throws(()=>d.adaptReserves([1,2]),/Analyze/);
 const p=d.analyze(),live=d.adapt([1,2]),before=JSON.stringify(p);
 const r=d.adaptReserves([1,2]);
 assert.equal(r.revision,'native-reserve-live-v1');assert.equal(r.scope.scenarioCount,6);
 assert.deepEqual(r.bring,p.top.bring);assert.deepEqual(r.lead,p.top.lead);
 assert.ok(r.read.best&&r.read.best.branches>=6);
 assert.ok(r.read.best.worstCase.board.reserves.length===4);
 assert.ok(r.read.best.plan.every(a=>!a.replacement||p.top.reserve.includes(Number(a.replacement.slice(1)))));
 assert.equal(JSON.stringify(p),before);
 const {metrics:_,...l}=live,{metrics:__,...again}=d.adapt([1,2]);assert.deepEqual(again,l);
});
