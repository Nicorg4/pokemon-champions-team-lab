import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
import {readCases,reviewCases} from '../scripts/compare_native_private.mjs';
const make=()=>{
 const {catalog,draft}=tacticalFixture();
 return {k:createNativeCatalog(catalog),pack:{format:'team-lab-private-review-v1',cases:[{id:'public-synthetic',draft,rivals:draft.members.map(m=>m.name),rivalDraft:draft,reveal:[1,2],actualSelection:{bring:[1,2,3,4],lead:[1,2],mega:null},context:'not historical'}]}};
};
test('private review locks common selection without feeding reveal into preview',()=>{
 const {k,pack}=make(),before=JSON.stringify(pack),r=reviewCases(k,pack,{settings:{ownPlans:2,rivalPlans:2,groupPlans:2}});
 assert.equal(r.summary.supported,1);assert.equal(r.summary.historicalReplayVerified,false);
 const row=r.rows[0];assert.deepEqual(row.commonSelection,pack.cases[0].actualSelection);
 for(const x of [row.baseline.live,row.unified.live]){assert.deepEqual(x.bring,row.commonSelection.bring);assert.deepEqual(x.lead,row.commonSelection.lead);assert.deepEqual(x.reveal,[1,2]);}
 assert.equal(row.baseline.preview.revision,'native-decision-m16-v1');assert.equal(row.unified.preview.revision,'native-decision-m23-v1');
 assert.equal(JSON.stringify(pack),before);
});
test('private review rejects duplicate case IDs, missing explicit reveal and invalid selection',()=>{
 const {pack}=make();pack.cases.push({...pack.cases[0]});assert.throws(()=>readCases(pack),/unique/);
 pack.cases.pop();pack.cases[0].reveal=[1,1];assert.throws(()=>readCases(pack),/reveal/);
 pack.cases[0].reveal=[1,2];pack.cases[0].actualSelection.mega=6;assert.throws(()=>readCases(pack),/selection/);
});
