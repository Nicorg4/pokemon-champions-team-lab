import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessMembership,summarizeBuildEvidence} from '../src/knowledge/regulation-evidence.mjs';
const context={regulation:'synthetic-rules',knowledgeRevision:'fixture-1',decisionTimestamp:'2026-01-02T00:00:00Z'};
const partial={regulation:context.regulation,knowledgeRevision:context.knowledgeRevision,publishedAt:'2026-01-01T00:00:00Z',source:'synthetic fixture',complete:false,allowed:['test-a'],denied:['test-b']};
test('explicit facts classify membership; missing partial evidence stays unknown',()=>{
 assert.equal(assessMembership(partial,'test-a',context).status,'legal');
 assert.equal(assessMembership(partial,'test-b',context).status,'illegal');
 assert.equal(assessMembership(partial,'test-c',context).status,'unknown');
 assert.equal(assessMembership({...partial,complete:true},'test-c',context).status,'illegal');
});
test('wrong regulation, revision or future evidence cannot certify membership',()=>{
 for(const changed of [{...partial,regulation:'other'},{...partial,knowledgeRevision:'old'},{...partial,publishedAt:'2026-01-03T00:00:00Z'},{...partial,source:''}])assert.equal(assessMembership(changed,'test-a',context).status,'unknown');
 assert.equal(assessMembership(partial,'test-a',{}).status,'unknown');
});
test('contradictions and malformed evidence do not silently certify',()=>{
 assert.equal(assessMembership({...partial,denied:['test-a']},'test-a',context).reason,'conflicting-evidence');
 assert.equal(assessMembership({...partial,allowed:null},'test-a',context).status,'unknown');
});
test('legality, completeness and simulation are independent',()=>{
 assert.deepEqual(summarizeBuildEvidence({legality:['legal'],knowledge:['partial'],simulation:['unsupported']}),{legality:'legal',knowledge:'partial',simulation:'unsupported'});
 assert.deepEqual(summarizeBuildEvidence({legality:['unknown','illegal'],knowledge:['complete'],simulation:['supported']}),{legality:'illegal',knowledge:'complete',simulation:'supported'});
});
test('empty, unknown and invalid check sets cannot imply success',()=>{
 assert.deepEqual(summarizeBuildEvidence(),{legality:'unknown',knowledge:'unknown',simulation:'unknown'});
 assert.deepEqual(summarizeBuildEvidence({legality:['legal','unknown'],knowledge:['complete','unexpected'],simulation:['supported','partial']}),{legality:'unknown',knowledge:'unknown',simulation:'partial'});
});

test('sparse requirement sets cannot silently certify',()=>{
 assert.deepEqual(summarizeBuildEvidence({legality:Array(1),knowledge:['complete',,],simulation:['supported',,]}),{legality:'unknown',knowledge:'unknown',simulation:'unknown'});
});
