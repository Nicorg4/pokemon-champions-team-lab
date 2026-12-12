import assert from 'node:assert/strict';
import {test} from 'node:test';
import {summarizeProfile} from '../scripts/benchmark_control_profile.mjs';

test('CPU profile aggregates self samples by function and location, including native frames',()=>{
 const frame=(functionName,url,lineNumber)=>({functionName,url,lineNumber});
 const profile={nodes:[
  {id:1,callFrame:frame('score','file:///private/work/src/engine/example.mjs',10)},
  {id:2,callFrame:frame('score','file:///private/work/src/engine/example.mjs',10)},
  {id:3,callFrame:frame('(garbage collector)','',-1)},
  {id:4,callFrame:frame('score','file:///private/work/src/engine/example.mjs',11)}
 ],samples:[1,2,2,3,4]};
 const {samples,top}=summarizeProfile(profile,2);
 assert.equal(samples,5);
 assert.deepEqual(top[0],{functionName:'score',source:'src/engine/example.mjs',line:11,selfSamples:3,selfPct:60});
 assert.equal(top[1].selfSamples,1);
 assert.equal(summarizeProfile(profile).top.find(x=>x.source==='(native)').selfPct,20);
 assert.deepEqual(summarizeProfile({nodes:[]}),{samples:0,top:[]});
 assert.throws(()=>summarizeProfile({nodes:[],samples:[99]}),/Unknown CPU sample/);
});
