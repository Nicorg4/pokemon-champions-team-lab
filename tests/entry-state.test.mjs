import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEntryBoard,applyEntryEvent,applyOwnedEntryEvent,canAct,canSwitch,targetable,resolveFoeTargets,damageStageInput,speedStageInput,STAGE_KEYS} from '../src/engine/entry-state.mjs';
const mon=(id,side,slot,speciesNumber,ability,stages={})=>({id,side,slot,speciesNumber,ability,stages});
const fixture=()=>createEntryBoard([mon('host','ours',0,977,'Unaware'),mon('fish','ours',1,978,'Commander'),mon('foe','rival',0,1,'Other'),mon('foe2','rival',1,2,'Other')]);
const apply=(b,...events)=>events.reduce(applyEntryEvent,b);
const active=()=>apply(fixture(),{type:'activate',id:'fish'},{type:'commander-check'});
const get=(b,id)=>b.actors.find(a=>a.id===id);
test('Commander activates once, caps five stages, leaves original immutable',()=>{
 const input=fixture(),b=apply(input,{type:'stages',id:'host',delta:{Atk:5,accuracy:-1}},{type:'activate',id:'fish'},{type:'commander-check'},{type:'commander-check'});
 assert.deepEqual(get(b,'host').stages,{Atk:6,Def:2,SpA:2,SpD:2,Spe:2,accuracy:-1,evasion:0});assert.equal(b.events.filter(x=>x.type==='commander').length,1);assert.equal(get(input,'host').stages.Atk,0);
});
test('Commander requires explicit active ability and mechanically eligible ally',()=>{
 let b=fixture();b=apply(b,{type:'commander-check'});assert.equal(get(b,'host').commanded,false);
 const noHost=createEntryBoard([mon('x','ours',0,999,'Other'),mon('fish','ours',1,978,'Commander')]);assert.equal(get(apply(noHost,{type:'activate',id:'fish'},{type:'commander-check'}),'fish').swallowedBy,null);
 const noAbility=createEntryBoard([mon('host','ours',0,977,'Other'),mon('fish','ours',1,978,null)]);assert.throws(()=>apply(noAbility,{type:'activate',id:'fish'}),/Explicit ability/);assert.equal(get(apply(noAbility,{type:'commander-check'}),'host').commanded,false);
});
test('Champion targeting redirects swallowed slot; spread counts one; cannot act or switch',()=>{
 const b=active();assert.equal(canAct(b,'fish'),false);assert.equal(canSwitch(b,'host'),false);assert.equal(canSwitch(b,'fish'),false);assert.equal(canAct(b,'host'),true);
 assert.deepEqual(resolveFoeTargets(b,'foe',{kind:'single',slot:1}),{targets:['host'],spreadTargets:1,reason:'commander-redirect'});assert.deepEqual(resolveFoeTargets(b,'foe',{kind:'spread'}).targets,['host']);assert.equal(resolveFoeTargets(b,'foe',{kind:'spread'}).spreadTargets,1);assert.equal(resolveFoeTargets(b,'fish',{kind:'spread'}).targets.length,0);
 assert.throws(()=>apply(b,{type:'enter',actor:mon('x','ours',0,9,'Other')}),/trapped/);
});
test('Host faint releases passenger, and Mega activation can then occur',()=>{
 let b=active();assert.throws(()=>apply(b,{type:'mega-ability',id:'fish',ability:'Special Order'}));b=apply(b,{type:'faint',id:'host'});assert.equal(canAct(b,'fish'),false);assert.deepEqual(targetable(b,'ours'),['fish']);assert.throws(()=>apply(b,{type:'mega-ability',id:'fish',ability:'Special Order'}));b=apply(b,{type:'end-turn',turn:1},{type:'mega-ability',id:'fish',ability:'Special Order'});assert.equal(canAct(b,'fish'),true);assert.equal(get(b,'fish').stages.SpA,1);assert.equal(get(b,'fish').ability,'Special Order');assert.throws(()=>apply(b,{type:'activate',id:'fish'}),/already/);
});
test('Passenger faint keeps host boosts and trap; replacement can act and copy stages',()=>{
 let b=apply(active(),{type:'faint',id:'fish'},{type:'enter',actor:mon('copy','ours',1,973,'Costar')},{type:'activate',id:'copy'});assert.equal(canSwitch(b,'host'),false);assert.equal(get(b,'host').stages.Spe,2);assert.equal(canAct(b,'copy'),true);assert.equal(get(b,'copy').stages.Spe,2);assert.equal(resolveFoeTargets(b,'foe',{kind:'spread'}).spreadTargets,2);assert.deepEqual(targetable(b,'ours'),['host','copy']);
});
test('Costar copies rather than adds, including negative stages, no live alias',()=>{
 const b=createEntryBoard([mon('a','ours',0,9,'Other',{Atk:-2,accuracy:3}),mon('b','ours',1,973,'Costar',{Atk:4,SpA:5})]);const c=apply(b,{type:'activate',id:'b'},{type:'stages',id:'a',delta:{Atk:2}});assert.deepEqual(get(c,'b').stages,{...get(b,'a').stages});assert.equal(get(c,'a').stages.Atk,0);
});
test('Special Order is stage change not unconditional multiplier, resets on switch',()=>{
 const b=createEntryBoard([mon('a','ours',0,978,'Special Order',{SpA:-2})]);let c=apply(b,{type:'activate',id:'a'});assert.equal(get(c,'a').stages.SpA,-1);c=apply(c,{type:'stages',id:'a',delta:{SpA:-2}},{type:'enter',actor:mon('a2','ours',0,978,'Special Order')},{type:'activate',id:'a2'});assert.equal(get(c,'a2').stages.SpA,1);
});
test('Download uses resolved combined defenses, tie gives SpA, no guessed spread',()=>{
 const b=createEntryBoard([mon('a','ours',0,474,'Download'),mon('x','rival',0,1,'Other'),mon('y','rival',1,2,'Other')]);const f=(x,y)=>apply(b,{type:'activate',id:'a',defenses:{x,y}});
 assert.equal(get(f({Def:90,SpD:110},{Def:120,SpD:100}),'a').stages.SpA,1);assert.equal(get(f({Def:90,SpD:111},{Def:120,SpD:100}),'a').stages.Atk,1);assert.throws(()=>apply(b,{type:'activate',id:'a',defenses:{x:{Def:90,SpD:110}}}),/resolved opposing defenses/);
});
test('Slow Start expires after five explicit turns, duplicate turn rejected',()=>{
 const b=createEntryBoard([mon('a','ours',0,486,'Slow Start'),mon('b','rival',0,1,'Other')]);let c=apply(b,{type:'activate',id:'a'});for(let i=1;i<=5;i++){assert.equal(damageStageInput(c,'a','b','physical').slowStartAttackFactor,.5);assert.equal(damageStageInput(c,'a','b','special').slowStartAttackFactor,1);assert.equal(speedStageInput(c,'a').slowStartSpeedFactor,.5);c=apply(c,{type:'end-turn',turn:i});}assert.equal(damageStageInput(c,'a','b','physical').slowStartAttackFactor,1);assert.equal(speedStageInput(c,'a').slowStartSpeedFactor,1);assert.throws(()=>apply(c,{type:'end-turn',turn:5}),/Turn mismatch/);
});
test('Resolved clear removes boosts without re-triggering Commander; damage stages are separate',()=>{
 const b=active();assert.deepEqual(damageStageInput(b,'host','foe','special'),{attackerStage:2,targetDefStage:0,targetSpDStage:0,slowStartAttackFactor:1});assert.equal(damageStageInput(b,'foe','host','physical').targetDefStage,2);const c=apply(b,{type:'clear-stages',id:'host'},{type:'commander-check'});assert.equal(get(c,'host').stages.Spe,0);assert.equal(canSwitch(c,'host'),false);assert.throws(()=>damageStageInput(b,'foe','fish','special'));
});
test('Bad identities, invalid stages and unsupported targets fail explicitly',()=>{
 assert.throws(()=>createEntryBoard([mon('x','ours',0,1,'A'),mon('y','ours',0,2,'B')]),/Duplicate/);assert.throws(()=>createEntryBoard([mon('x','ours',0,1,'A',{Atk:7})]),/Invalid/);assert.throws(()=>apply(active(),{type:'stages',id:'host',delta:{HP:1}}));assert.throws(()=>resolveFoeTargets(active(),'foe',{kind:'ally'}));assert.equal(STAGE_KEYS.length,7);
});

test('Order Up uses exact form after a resolved hit, never after passenger faint',()=>{
 for(const [form,stat] of [['tatsugiri','Atk'],['tatsugiridroopy','Def'],['tatsugiristretchy','Spe']]){
  const a=fixture();const input=a.actors.map(x=>x.id==='fish'?{...x,formId:form}:x);let b=apply(createEntryBoard(input),{type:'activate',id:'fish'},{type:'commander-check'});
  b=apply(b,{type:'order-up-hit',id:'host',hit:false});assert.equal(get(b,'host').stages[stat],2);
  b=apply(b,{type:'order-up-hit',id:'host',hit:true});assert.equal(get(b,'host').stages[stat],3);
  b=apply(b,{type:'faint',id:'fish'},{type:'order-up-hit',id:'host',hit:true});assert.equal(get(b,'host').stages[stat],3);assert.equal(canSwitch(b,'host'),false);
 }
 assert.throws(()=>apply(active(),{type:'order-up-hit',id:'host',hit:true}),/resolved passenger form/);
});
test('Commander can activate when the host enters later; Mega before host prevents activation',()=>{
 const a=createEntryBoard([mon('fish','ours',1,978,'Commander')]);
 const b=apply(a,{type:'activate',id:'fish'},{type:'commander-check'},{type:'enter',actor:mon('host','ours',0,977,'Other')},{type:'commander-check'});assert.equal(get(b,'host').stages.Spe,2);
 const c=apply(a,{type:'activate',id:'fish'},{type:'mega-ability',id:'fish',ability:'Special Order'},{type:'enter',actor:mon('host','ours',0,977,'Other')},{type:'commander-check'});assert.equal(get(c,'host').commanded,false);assert.equal(get(c,'fish').stages.SpA,1);
});

test('owned entry events match immutable events at every step without changing source actors',()=>{
 const input=[mon('host','ours',0,977,'Unaware',{Atk:-2}),mon('fish','ours',1,978,'Commander'),mon('download','rival',0,474,'Download'),mon('slow','rival',1,486,'Slow Start')];
 const source=structuredClone(input),owned=createEntryBoard(input);
 let reference=createEntryBoard(input);
 const events=[
  {type:'activate',id:'host'},
  {type:'activate',id:'fish'},
  {type:'commander-check'},
  {type:'activate',id:'download',defenses:{host:{Def:100,SpD:120}}},
  {type:'activate',id:'slow'},
  {type:'stages',id:'host',delta:{Atk:1,Def:-2}},
  {type:'faint',id:'host'},
  {type:'end-turn',turn:1},
  {type:'mega-ability',id:'fish',ability:'Special Order'},
  {type:'enter',actor:mon('copy','ours',0,973,'Costar')},
  {type:'activate',id:'copy'},
  {type:'commander-check'},
  {type:'clear-stages',id:'copy'},
  {type:'end-turn',turn:2}
 ];
 for(const event of events){
  const before=structuredClone(reference),previous=reference;
  reference=applyEntryEvent(previous,structuredClone(event));
  assert.deepEqual(previous,before);
  assert.equal(applyOwnedEntryEvent(owned,structuredClone(event)),owned);
  assert.deepEqual(owned,reference);
 }
 assert.deepEqual(input,source);
 assert.equal(get(owned,'slow').slowStartTurns,3);
 assert.equal(get(owned,'fish').stages.SpA,1);
});
