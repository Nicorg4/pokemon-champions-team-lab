import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
function fixture(){
 const {catalog,draft}=tacticalFixture();const k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name);return {k,draft,names};
}
test('native cold start enumerates all quartets and visible lead pairs; no probability or history',()=>{
 const {k,draft,names}=fixture(),d=createNativeDecision(k,draft,names,{rivalDraft:draft,settings:{ownPlans:4,rivalPlans:2,groupPlans:4}});
 const p=d.analyze();assert.equal(p.scope.totalQuartets,15);assert.equal(p.ranking.length,15);
 assert.equal(p.scope.preview.pairCount,15);assert.equal(p.scope.probabilities,null);
 assert.equal(p.top.bring.length,4);assert.equal(p.top.lead.length,2);assert.ok(p.top.lead.every(s=>p.top.bring.includes(s)));
 assert.equal(p.top.reads.length,15);assert.ok(p.top.reads.every(r=>r.best?.actions.length===2&&r.best.branches>=2));
 assert.ok(p.metrics.branches>0);
 const r=d.adapt([1,2]);assert.deepEqual(r.bring,p.top.bring);assert.deepEqual(r.lead,p.top.lead);
 assert.deepEqual(r.mega,p.top.mega);assert.equal(r.scope.pairCount,1);
 assert.ok(r.read.best.actions.every(x=>x.target===null||['r1','r2',...r.lead.map(s=>'o'+s)].includes(x.target)));
 assert.equal(d.analyze(),p);
});
test('hidden hypotheses use same plan across stress branches, not per-build hindsight',()=>{
 const {k,draft,names}=fixture(),d=createNativeDecision(k,draft,names,{settings:{ownPlans:3,rivalPlans:2,groupPlans:4}});
 assert.throws(()=>d.adapt([1,2]),/Analyze/);
 const p=d.analyze(),r=d.adapt([1,2]);assert.equal(p.scope.preview.probabilities,null);
 assert.ok(r.read.best.branches>=4);
 assert.ok(r.read.best.actions.every(a=>r.read.best.plan.some(x=>x.actor===a.actor&&x.move===a.move&&x.target===a.target)));
 assert.throws(()=>d.adapt([1,1]));assert.throws(()=>d.adapt([1,2],{bring:[1,1,2,3]}));
});
test('no modeled action remains an explicit no-supported-plan, not fabricated pass',()=>{
 const {catalog,draft}=tacticalFixture();
 for(const m of catalog.moves){m.id='x'+m.id;m.name=m.id;m.category='Status';}
 for(const s of catalog.species)s.learnset=catalog.moves.map(m=>m.id);
 for(const m of draft.members)m.moves=m.moves.map(x=>'x'+x);
 const k=createNativeCatalog(catalog),d=createNativeDecision(k,draft,draft.members.map(x=>x.name),{settings:{ownPlans:2,rivalPlans:2,groupPlans:2}});
 const p=d.analyze();assert.equal(p.status,'no-supported-plan');assert.equal(p.ranking.length,0);assert.equal(p.top,null);
});
