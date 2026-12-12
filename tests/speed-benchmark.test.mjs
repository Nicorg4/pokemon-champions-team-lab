import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolvedSpeed,compareResolvedOrder,speedBenchmark} from '../src/domain/speed-benchmark.mjs';
const side=(x={})=>({base:100,nature:'Hardy',points:32,stage:0,modifiers:[],priority:0,...x});
test('exact ties remain ties and minimum investment wins by one speed point',()=>{
 const r=speedBenchmark(side(),side({points:16}),{trickRoom:false,maxPoints:32});
 assert.equal(r.opponent.effective,136);assert.equal(r.minimum.points,17);assert.equal(r.minimum.effective,137);
 assert.equal(r.ties[0].points,16);assert.equal(r.canSave,15);assert.equal(r.maximum.points,32);
});
test('Trick Room reverses speed but never priority or equal-speed ties',()=>{
 const r=speedBenchmark(side(),side({points:16}),{trickRoom:true,maxPoints:32});
 assert.equal(r.minimum.points,0);assert.equal(r.maximum.points,15);assert.equal(r.current.order,'second');
 assert.equal(r.ties[0].points,16);
 const a=speedBenchmark(side({priority:1}),side({points:16}),{trickRoom:true,maxPoints:32});
 assert.equal(a.minimum.points,0);assert.equal(a.maximum.points,32);assert.equal(a.current.reason,'priority');
 const b=speedBenchmark(side({priority:-1}),side(),{trickRoom:true,maxPoints:32});assert.equal(b.minimum,null);assert.equal(b.ties.length,0);
});
test('explicit modifiers and stages are independent and preserve the M13 rounding candidate',()=>{
 assert.deepEqual(resolvedSpeed(side({base:103,points:0,stage:2,modifiers:[2048]})),{raw:123,effective:123,priority:0});
 assert.equal(resolvedSpeed(side({base:103,points:0,modifiers:[2048]})).effective,61);
 assert.equal(resolvedSpeed(side({base:100,points:0,modifiers:[8192]})).effective,240);
});
test('nature changes raw stat and bounded points cannot produce a fictitious solution',()=>{
 const a=speedBenchmark(side({nature:'Timid'}),side({base:150}),{trickRoom:false,maxPoints:10});
 assert.equal(a.current.raw,167);assert.equal(a.minimum,null);assert.equal(a.rows.length,11);
});
test('unresolved or invalid contexts fail closed',()=>{
 for(const x of [{base:0},{nature:'unknown'},{points:33},{stage:7},{modifiers:[0]},{priority:8}])assert.throws(()=>resolvedSpeed(side(x)));
 assert.throws(()=>speedBenchmark(side(),side(),{trickRoom:null,maxPoints:32}));
 assert.throws(()=>compareResolvedOrder({effective:0,priority:0},{effective:1,priority:0},false));
});
test('benchmark does not mutate input and evaluates every legal allocation',()=>{
 const a=side({stage:-1,modifiers:[6144]}),b=side({points:4});const before=JSON.stringify([a,b]);
 const r=speedBenchmark(a,b,{trickRoom:false,maxPoints:32});
 for(const row of r.rows)assert.equal(row.effective,resolvedSpeed({...a,points:row.points}).effective);
 assert.equal(JSON.stringify([a,b]),before);
});
