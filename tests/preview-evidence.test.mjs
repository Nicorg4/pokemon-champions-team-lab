import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBattleContext} from '../src/engine/battle-context.mjs';
import {createPreviewEvidence} from '../src/engine/preview-evidence.mjs';
const context=createBattleContext({gameVersion:'G',regulation:'R',season:'S',knowledgeRevision:'K',decisionTimestamp:'2026-01-03T00:00:00Z'});
const log=extra=>({createdAt:'2026-01-01T00:00:00Z',season:'S',knowledgeVersion:'K',previewRivals:['A','B','C','D','E','F'].map(name=>({name})),rivals:['A','B','C','D'].map(name=>({name})),rivalLead:['A','B'],...extra});
const ports={availableAt:l=>l.createdAt,isEligible:l=>!l.invalid,leadSlotId:x=>x,canonicalOpponentId:x=>x};
test('cold priors are independent of absent history',()=>{
 const e=createPreviewEvidence([],context,ports);
 assert.equal(e.opponentBringEvidence('A').p,2/3);assert.equal(e.opponentPairBringEvidence('A','B').p,.4);
 assert.equal(e.opponentLeadEvidence('A','B').p,1/15);assert.equal(e.m4OpponentLeadPropensity('A').preview,1/3);
 assert.equal(e.m4OpponentPairLeadPropensity('A','B').preview,1/15);
});
test('weighted Bring and Lead evidence retains separate denominators',()=>{
 const e=createPreviewEvidence([log({}),log({rivalLead:[],rivals:[{name:'A'}]})],context,ports),w=1.35*1.15;
 assert.equal(e.opponentBringEvidence('A').seen,2*w);assert.equal(e.opponentBringEvidence('A').brought,2*w);
 assert.equal(e.opponentPairBringEvidence('A','B').seen,2*w);assert.equal(e.opponentPairBringEvidence('A','B').together,w);
 assert.equal(e.opponentLeadEvidence('A','B').seen,w);assert.equal(e.opponentLeadEvidence('A','B').hits,w);
 assert.equal(e.m4OpponentPairLeadPropensity('A','B').seen,2*w); // legacy M4 denominator differs
});
test('future or ineligible records do not modify any query',()=>{
 const a=createPreviewEvidence([log({})],context,ports),b=createPreviewEvidence([log({}),log({createdAt:context.decisionTimestamp}),log({invalid:true})],context,ports);
 for(const key of ['opponentBringEvidence','opponentPairBringEvidence','opponentLeadEvidence','m4OpponentLeadPropensity','m4OpponentPairLeadPropensity'])assert.deepEqual(a[key]('A','B'),b[key]('A','B'));
 assert.equal(b.excluded.atOrAfterDecision,1);assert.equal(b.excluded.ineligible,1);
});
