import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBattleContext} from '../src/engine/battle-context.mjs';
import {indexLeadObservations} from '../src/engine/lead-observations.mjs';
const context=createBattleContext({gameVersion:'G',regulation:'R',season:'S',knowledgeRevision:'K',decisionTimestamp:'2026-01-03T00:00:00Z'});
const log=extra=>({createdAt:'2026-01-01T00:00:00Z',season:'S',knowledgeVersion:'K',previewRivals:['A','B','C','D','E','F'].map(name=>({name})),rivals:['A','B','C','D'].map(name=>({name})),...extra});
const ports={availableAt:l=>l.createdAt,isEligible:()=>true,leadSlotId:x=>x,isConfirmed:l=>l.source==='observed'};
test('confirmed, explicit-unverified and inferred counts remain separate',()=>{
 const result=indexLeadObservations([log({rivalLead:['A','C'],source:'observed'}),log({rivalLead:['A','B']}),log({})],context,ports);
 assert.deepEqual(result.counts,{confirmed:1,unverifiedExplicit:1,inferred:1,unknown:0});
 const ab=result.pairs.get('A|B');assert.equal(ab.confirmedHits,0);assert.ok(ab.unverifiedExplicitHits>0);assert.ok(ab.inferredHits>0);
 assert.ok(result.pairs.get('A|C').confirmedHits>0);
 assert.equal(result.mons.get('D').confirmedHits,0);
});
test('malformed explicit data cannot silently fall back to inferred lead',()=>{
 const r=indexLeadObservations([log({rivalLead:['A','A']}),log({rivalLead:['A','Z']}),log({rivalLead:['A']}),log({rivalLead:['A','B','C']}),log({rivalLead:'A,B'})],context,ports);
 assert.equal(r.counts.unknown,5);assert.equal(r.pairs.size,0);
});
test('future or unverified timestamp cannot enter any evidence class',()=>{
 const r=indexLeadObservations([log({rivalLead:['A','B'],source:'observed',createdAt:context.decisionTimestamp}),log({createdAt:null})],context,ports);
 assert.deepEqual(r.counts,{confirmed:0,unverifiedExplicit:0,inferred:0,unknown:0});assert.equal(r.excluded.atOrAfterDecision,1);assert.equal(r.excluded.unverifiedTime,1);
 assert.throws(()=>indexLeadObservations([],context,{...ports,isConfirmed:null}),/confirmation/);
});
