import {test} from 'node:test';
import assert from 'node:assert/strict';
import {offenseBenchmark,bulkBenchmark} from '../src/domain/damage-benchmarks.mjs';
import {damageInput,calculateResolvedDamage} from '../src/domain/resolved-damage.mjs';
import {calculateBattleStat,battleNatures} from '../src/domain/stats.mjs';
const off=(x={})=>({nature:'Hardy',hits:1,targetPercent:100,attackBase:100,maxPoints:32,...x});
const bulk=(x={})=>({nature:'Hardy',hits:1,targetPercent:100,hpBase:100,defenseBase:100,budget:12,chip:0,...x});

test('offense returns first qualifying SP and uses category-specific nature',()=>{
 const x=damageInput({power:100,defense:100,maxHP:55,currentHP:55});
 const r=offenseBenchmark(x,off());
 assert.equal(r.evaluated,33);assert.ok(r.minimum);assert.ok(r.minimum.points>0);
 assert.equal(r.minimum.points,r.rows.findIndex(row=>row.meets));
 if(r.minimum.points>0)assert.equal(r.rows[r.minimum.points-1].meets,false);
 const a=offenseBenchmark(x,off({nature:'Adamant'})),b=offenseBenchmark({...x,category:'special'},off({nature:'Adamant'}));
 assert.equal(a.stat,'Atk');assert.equal(b.stat,'SpA');assert.ok(a.rows[0].attack>b.rows[0].attack);
});
test('offensive immunity never becomes a guaranteed KO or fictitious successful minimum',()=>{
 const r=offenseBenchmark(damageInput({moveType:'Electric',defenderTypes:['Ground']}),off());
 assert.equal(r.minimum,null);assert.equal(r.bestAvailable.probability,0);assert.equal(r.bestAvailable.points,0);
});
test('bulk frontier matches exhaustive Pareto filter under exact budget',()=>{
 const x=damageInput({power:300,attack:200,category:'special'}),c=bulk({budget:12,chip:0,targetPercent:50,nature:'Calm'});
 const r=bulkBenchmark(x,c),qualifying=[];
 for(let h=0;h<=12;h++)for(let d=0;d<=12-h;d++){
  const maxHP=calculateBattleStat(100,h,'HP','Calm'),defense=calculateBattleStat(100,d,'SpD','Calm');
  const row=calculateResolvedDamage({...x,maxHP,currentHP:maxHP,defense});
  if(row.ko[0].probability<=.5)qualifying.push({h,d,total:h+d});
 }
 const expected=qualifying.filter(a=>!qualifying.some(b=>b!==a&&b.h<=a.h&&b.d<=a.d&&(b.h<a.h||b.d<a.d))).sort((a,b)=>a.total-b.total||a.h-b.h||a.d-b.d);
 assert.equal(r.evaluated,91);assert.equal(r.feasible,qualifying.length);assert.equal(r.stat,'SpD');assert.ok(r.frontier.length>1);
 assert.deepEqual(r.frontier.map(a=>({h:a.hpPoints,d:a.defensePoints,total:a.total})),expected);
});
test('bulk chip is explicit, never silently uses prior damage HP, and skips fainted states',()=>{
 const x=damageInput({power:20,attack:50,maxHP:50,currentHP:1});
 const a=bulkBenchmark(x,bulk({budget:0,chip:0}));
 assert.equal(a.bestAvailable.maxHP,175);assert.equal(a.bestAvailable.currentHP,175);assert.equal(a.minimum.total,0);
 const b=bulkBenchmark(x,bulk({budget:3,chip:180}));
 assert.equal(b.evaluated,0);assert.equal(b.minimum,null);assert.equal(b.bestAvailable,null);
});
test('66 budget never spends over 32 per stat and prefers minimum total',()=>{
 const x=damageInput({power:1,attack:1});
 const r=bulkBenchmark(x,bulk({budget:66}));
 assert.equal(r.evaluated,33*33);assert.equal(r.feasible,33*33);assert.equal(r.minimum.total,0);
 assert.equal(r.frontier.length,1);
});
test('benchmark odds reflect cumulative independent hits, not hit accuracy',()=>{
 const x=damageInput({power:80,maxHP:90,currentHP:90});
 const a=offenseBenchmark(x,off({hits:1,maxPoints:8})),b=offenseBenchmark(x,off({hits:3,maxPoints:8}));
 for(let i=0;i<a.rows.length;i++)assert.ok(a.rows[i].probability<=b.rows[i].probability);
});
test('strict bounds and nature list reject invalid benchmark requests',()=>{
 assert.equal(battleNatures.length,25);
 const x=damageInput();
 for(const c of [off({nature:'invalid'}),off({hits:0}),off({maxPoints:33}),off({targetPercent:101}),off({attackBase:0}),off({extra:1})])assert.throws(()=>offenseBenchmark(x,c));
 for(const c of [bulk({budget:67}),bulk({chip:-1}),bulk({defenseBase:256})])assert.throws(()=>bulkBenchmark(x,c));
});
