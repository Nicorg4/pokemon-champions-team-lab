import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTailwindProjection} from '../src/engine/tailwind-projection.mjs';
const a={name:'A',confidence:1}, b={name:'B',confidence:.58}, weak={name:'C',confidence:.08};
const fixture=active=>createTailwindProjection({confidenceFor:r=>r.confidence,identity:n=>n,isActive:()=>active});
test('revealed, prior and legal-only confidence preserve hierarchy',()=>{
 const p=fixture(false);assert.equal(p.project([a]),.62);assert.equal(p.project([b]),.62*.58);assert.equal(p.project([weak]),0);assert.equal(p.project([]),0);assert.equal(p.response(weak,[weak]),null);assert.equal(p.response(a,[a]).evidence,.68);assert.equal(p.response(b,[b]).evidence,.68*.58);
});
test('denial applies per setter; multiple setters use legacy maximum',()=>{
 const p=fixture(false),denial={rows:[{target:a,combined:1}]};assert.equal(p.project([a],denial),0);assert.equal(p.project([a,b],denial),.62*.58);assert.equal(p.project([a],{rows:[{target:a,combined:.5}]}),.31);
});
test('active Tailwind persists and is not redundantly proposed',()=>{
 const p=fixture(true);assert.equal(p.project([],null),1);assert.equal(p.response(a,[a]),null);
});
test('invalid confidence fails closed, inputs remain unchanged',()=>{
 const p=fixture(false);assert.equal(p.project([{name:'Z',confidence:NaN}]),0);assert.equal(p.response({name:'Z',confidence:-1},[]),null);assert.equal(p.project([{name:'Z',confidence:3}]),.62);
});
