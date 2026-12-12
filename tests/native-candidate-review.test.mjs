import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actionIdentity} from '../scripts/compare_native_candidates.mjs';
test('simultaneous action identity ignores label/order, retains actor, target, kind, move and replacement',()=>{
 const a={actor:'o1',kind:'damage',move:'hit',target:'r2',replacement:'o3',name:'Display'},b={actor:'o2',kind:'protect',move:'protect',target:null};
 assert.deepEqual(actionIdentity([a,b]),actionIdentity([b,{...a,name:'Other label'}]));
 for(const patch of [{move:'wave'},{target:'r1'},{replacement:'o4'},{kind:'switch'}])
  assert.notDeepEqual(actionIdentity([a,b]),actionIdentity([{...a,...patch},b]));
 assert.equal(actionIdentity([a,a]),null);assert.equal(actionIdentity([a]),null);
});
