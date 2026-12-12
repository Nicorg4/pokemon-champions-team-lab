import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateResolvedDamage as calc,damageInput as input,koDistribution} from '../src/domain/resolved-damage.mjs';
const d=x=>calc(input(x));

test('neutral rolls reproduce M11 documented ordinary damage reference',()=>{
 const r=d({attack:137,defense:119,category:'special'});
 assert.equal(r.trace.baseDamage,42);
 assert.deepEqual(r.rolls,Array.from({length:16},(_,i)=>Math.floor(42*(85+i)/100)));
 assert.deepEqual([r.min,r.max],[35,42]);
});
test('published neutral STAB benchmarks with resolved stats',()=>{
 const common={defense:152,maxHP:207,currentHP:207,defenderTypes:['Normal'],attackerTypes:['Flying'],moveType:'Flying'};
 const a=d({...common,power:120,attack:146});
 const b=d({...common,power:75,attack:234,attackerTypes:['Ground'],moveType:'Ground'});
 assert.deepEqual([a.min,a.max],[66,78]);assert.deepEqual(a.rolls,b.rolls);
});
test('spread is based on number of hit targets, not doubles format alone',()=>{
 const a=d(),b=d({spreadTargets:2}),c=d({spreadTargets:3});
 assert.equal(a.trace.spread,1);assert.equal(b.trace.spread,.75);assert.deepEqual(b.rolls,c.rolls);
 assert.ok(b.max<a.max);
});
test('type and ability immunities remain zero despite final modifiers',()=>{
 for(const x of [{moveType:'Electric',defenderTypes:['Ground']},{abilityImmune:true}]){
  const r=d({...x,critical:true,finalModifiers:[6144]});
  assert.equal(r.immune,true);assert.deepEqual(r.rolls,Array(16).fill(0));assert.equal(r.ko[2].probability,0);
 }
});
test('crit ignores only detrimental offensive and beneficial defensive stages',()=>{
 const a=d({attackStage:-2,defenseStage:2,critical:true}),b=d({critical:true});
 assert.deepEqual(a.rolls,b.rolls);assert.equal(a.trace.attackStage,0);assert.equal(a.trace.defenseStage,0);
 const c=d({attackStage:2,defenseStage:-2,critical:true});
 assert.equal(c.trace.attackStage,2);assert.equal(c.trace.defenseStage,-2);assert.ok(c.max>b.max);
});
test('stage ignore is explicit and independent from ability inference',()=>{
 const r=d({attackStage:3,defenseStage:-2,ignoreAttackStage:true,ignoreDefenseStage:true});
 assert.deepEqual(r.rolls,d().rolls);
});
test('stat power and final chains are separate and rounding order is visible',()=>{
 const r=d({attackModifiers:[6144,2048],defenseModifiers:[6144],powerModifiers:[4915],finalModifiers:[5324],spreadTargets:2,weather:'rain',moveType:'Water',attackerTypes:['Water'],defenderTypes:['Fire','Rock'],burnPenalty:true});
 assert.equal(r.trace.attack,92);assert.equal(r.trace.defense,166);assert.equal(r.trace.power,96);
 assert.equal(r.trace.effectiveness,4);assert.equal(r.trace.weather,1.5);assert.equal(r.trace.burn,.5);
 const reference=Array.from({length:16},(_,i)=>{
  const rn=x=>Math.ceil(x-.5),base=Math.floor(Math.floor(22*96*92/166)/50)+2;
  const adjusted=rn(rn(base*.75)*1.5);
  return Math.max(1,rn(Math.floor(rn(Math.floor(adjusted*(85+i)/100)*1.5)*4/2)*5324/4096));
 });
 assert.deepEqual(r.rolls,reference);
});
test('STAB and weather only apply to matching move type',()=>{
 const a=d({attackerTypes:['Water'],weather:'rain'}),b=d({attackerTypes:['Water'],weather:'sun'});
 assert.equal(a.trace.stab,1.5);assert.equal(a.trace.weather,1.5);assert.equal(b.trace.weather,.5);
 assert.equal(d({attackerTypes:['Fire'],weather:'rain',moveType:'Normal',adaptability:true}).trace.stab,1);
 assert.equal(d({attackerTypes:['Water'],adaptability:true}).trace.stab,2);
});
test('KO odds include duplicate rolls and use current HP, not max HP',()=>{
 const r=koDistribution([...Array(8).fill(40),...Array(8).fill(50)],90,3);
 assert.deepEqual(r.map(x=>x.probability),[0,.75,1]);assert.equal(r[1].koCombinations,192);
 const a=d({maxHP:180,currentHP:1});assert.equal(a.ko[0].probability,1);assert.equal(a.survivesGuaranteed,false);
});
test('conditional roll distributions match brute force across 1–3 hits',()=>{
 const rolls=[0,1,2,3,3,4,5,5,6,7,8,8,9,10,10,11];
 for(const hp of [1,5,12,23,40]){
  const expected=[0,0,0];for(const a of rolls){if(a>=hp)expected[0]++;
   for(const b of rolls){if(a+b>=hp)expected[1]++;for(const c of rolls)if(a+b+c>=hp)expected[2]++;}}
  assert.deepEqual(koDistribution(rolls,hp).map(x=>x.koCombinations),expected);
 }
});
test('strict resolved inputs reject unknown or ambiguous state',()=>{
 for(const x of [{attack:0},{currentHP:181},{power:0},{category:'status'},{moveType:'unknown'},{defenderTypes:['Water','Water']},{spreadTargets:0},{attackStage:7},{attackModifiers:[0]},{critical:'yes'},{category:'special',burnPenalty:true},{unknown:1}])
  assert.throws(()=>d(x));
 assert.throws(()=>calc({}));assert.throws(()=>koDistribution([1],1));
});
test('detached results and input are not mutated by calculation',()=>{
 const x=input({attackModifiers:[6144]});const before=JSON.stringify(x);
 const a=calc(x);a.rolls[0]=999;assert.notEqual(calc(x).rolls[0],999);assert.equal(JSON.stringify(x),before);
});
