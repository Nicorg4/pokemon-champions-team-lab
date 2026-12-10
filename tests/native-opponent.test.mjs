import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {opponentScenarios,revealScenarios,combinations} from '../src/engine/native-opponent.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
const fixture=()=>{const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),names=draft.members.map(x=>x.name);return {k,draft,names};};
test('all 15 lead pairs have two unweighted base scenarios plus explicit Mega hypotheses',()=>{
 const {k,names}=fixture(),p=opponentScenarios(k,names);
 assert.equal(p.coverage.pairCount,15);assert.equal(p.scenarios.filter(x=>x.mega===null).length,30);
 assert.equal(p.coverage.probabilities,null);
 assert.equal(new Set(p.scenarios.map(x=>x.id)).size,p.scenarios.length);
 assert.ok(p.scenarios.every(x=>x.evidence==='source-possibility'&&x.pair.every(m=>m.moves.length<=4)));
 assert.ok(p.scenarios.filter(x=>x.mega!==null).every(x=>x.pair.filter(m=>m.mega).length===1));
 assert.equal(combinations(names,4).length,15);
});
test('rival draft supersedes synthetic stats and abilities but is not evidence of actual lead',()=>{
 const {k,draft,names}=fixture(),p=opponentScenarios(k,names,{rivalDraft:draft});
 assert.equal(p.scenarios.length,15);assert.equal(p.scenarios[0].pair[0].stats.Atk,152);
 assert.equal(p.scenarios[0].evidence,'caller-provided-builds');
 assert.throws(()=>opponentScenarios(k,[...names].reverse(),{rivalDraft:draft}));
});
test('reveal narrows lead only, preserving prior hypotheses and preview object',()=>{
 const {k,names}=fixture(),p=opponentScenarios(k,names),before=JSON.stringify(p);
 const r=revealScenarios(p,[2,1]);assert.equal(r.coverage.pairCount,1);
 assert.ok(r.scenarios.every(s=>s.leadSlots.includes(1)&&s.leadSlots.includes(2)));
 assert.deepEqual(r.scenarios,p.scenarios.filter(s=>s.leadSlots[0]===1&&s.leadSlots[1]===2));
 assert.equal(JSON.stringify(p),before);assert.throws(()=>revealScenarios(p,[1,1]));
});
