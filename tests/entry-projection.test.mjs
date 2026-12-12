import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEntryBoard,applyEntryEvent} from '../src/engine/entry-state.mjs';
import {entryActionGate,projectEntryAction,legacyEntryDamagePatch,projectEntrySpeed,entryStateKey} from '../src/engine/entry-projection.mjs';

const mon=(id,side,slot,speciesNumber,ability,stages={})=>({id,side,slot,speciesNumber,ability,stages});
const base=()=>createEntryBoard([mon('host','ours',0,977,'Unaware'),mon('passenger','ours',1,978,'Commander'),mon('r0','rival',0,1,'Other'),mon('r1','rival',1,2,'Other')]);
const apply=(b,...events)=>events.reduce(applyEntryEvent,b);
const active=()=>apply(base(),{type:'activate',id:'passenger'},{type:'commander-check'});
const attack=(actorId,kind='single',slot=0,category='physical')=>({actorId,kind:'move',category,target:{kind,slot}});

test('entry restriction gate does not erase the commanding host move',()=>{
 const b=active();
 assert.deepEqual(entryActionGate(b,'host','move'),{allowed:true,reason:null});
 assert.deepEqual(entryActionGate(b,'host','switch'),{allowed:false,reason:'entry-switch-lock'});
 for(const kind of ['move','switch'])assert.equal(entryActionGate(b,'passenger',kind).allowed,false);
 assert.equal(projectEntryAction(b,attack('passenger')).status,'blocked');
 assert.equal(projectEntryAction(base(),{actorId:'host',kind:'switch'}).status,'switch-eligible');
});

test('single target redirects to the host occupancy with its actual defense stages',()=>{
 const b=active(),p=projectEntryAction(b,attack('r0','single',1));
 assert.equal(p.status,'projected');assert.equal(p.reason,'commander-redirect');
 assert.deepEqual(p.targets.map(t=>t.id),['host']);
 assert.deepEqual(legacyEntryDamagePatch(p,'host'),{attackerStage:0,targetDefStage:2,targetSpDStage:2,spreadTargets:false});
 assert.throws(()=>legacyEntryDamagePatch(p,'passenger'),/not resolved/);
});

test('spread target count is based on live target topology',()=>{
 const ordinary=projectEntryAction(base(),attack('r0','spread'));
 const commanded=projectEntryAction(active(),attack('r0','spread'));
 assert.equal(ordinary.spreadTargets,2);
 assert.equal(legacyEntryDamagePatch(ordinary,'host').spreadTargets,true);
 assert.equal(commanded.spreadTargets,1);
 assert.equal(legacyEntryDamagePatch(commanded,'host').spreadTargets,false);
});

test('KO releases targeting but does not restore a cancelled action in the same turn',()=>{
 const b=apply(active(),{type:'faint',id:'host'});
 assert.equal(projectEntryAction(b,attack('r0','single',1)).targets[0].id,'passenger');
 assert.equal(projectEntryAction(b,attack('passenger')).status,'blocked');
 assert.equal(entryActionGate(b,'passenger','switch').allowed,false);
 const next=apply(b,{type:'end-turn',turn:1});
 assert.equal(projectEntryAction(next,attack('passenger')).status,'projected');
});

test('replacement occupancy is targetable and has independently copied stages',()=>{
 const b=apply(active(),{type:'faint',id:'passenger'},{type:'enter',actor:mon('copy','ours',1,973,'Costar')},{type:'activate',id:'copy'});
 const spread=projectEntryAction(b,attack('r0','spread'));
 assert.deepEqual(spread.targets.map(t=>t.id),['host','copy']);
 assert.equal(legacyEntryDamagePatch(spread,'copy').targetDefStage,2);
 assert.equal(legacyEntryDamagePatch(projectEntryAction(b,attack('copy')),'r0').attackerStage,2);
 assert.equal(entryActionGate(b,'host','switch').allowed,false);
});

test('unknown target classes, status moves, and empty slot retargets remain unresolved',()=>{
 const b=apply(base(),{type:'faint',id:'r1'});
 assert.equal(projectEntryAction(b,attack('host','single',1)).reason,'retarget-unresolved');
 assert.equal(projectEntryAction(b,attack('host','ally')).status,'unresolved');
 assert.equal(projectEntryAction(b,attack('host','single',0,'status')).status,'unresolved');
 assert.throws(()=>projectEntryAction(b,attack('host','single',7)),/Unsupported target/);
 assert.throws(()=>projectEntryAction(b,attack('missing')),/Unknown actor/);
});

test('physical and special projections use separate attacker stages, no final damage multiplier',()=>{
 const b=apply(base(),{type:'stages',id:'host',delta:{Atk:3,SpA:-2}},{type:'stages',id:'r0',delta:{Def:-1,SpD:4}});
 assert.deepEqual(legacyEntryDamagePatch(projectEntryAction(b,attack('host')),'r0'),{attackerStage:3,targetDefStage:-1,targetSpDStage:4,spreadTargets:false});
 assert.deepEqual(legacyEntryDamagePatch(projectEntryAction(b,attack('host','single',0,'special')),'r0'),{attackerStage:-2,targetDefStage:-1,targetSpDStage:4,spreadTargets:false});
});

test('Slow Start cannot silently fall through to legacy physical damage; speed factor explicit',()=>{
 let b=createEntryBoard([mon('a','ours',0,486,'Slow Start',{Spe:2}),mon('r','rival',0,1,'Other')]);
 b=apply(b,{type:'activate',id:'a'});
 const p=projectEntryAction(b,attack('a'));
 assert.equal(p.targets[0].offensiveStatFactor,.5);
 assert.throws(()=>legacyEntryDamagePatch(p,'r'),/not integrated/);
 assert.equal(legacyEntryDamagePatch(projectEntryAction(b,attack('a','single',0,'special')),'r').attackerStage,0);
 assert.deepEqual(projectEntrySpeed(b,'a'),{stage:2,speedStatFactor:.5});
 for(let turn=1;turn<=5;turn++)b=apply(b,{type:'end-turn',turn});
 assert.deepEqual(projectEntrySpeed(b,'a'),{stage:2,speedStatFactor:1});
 assert.equal(legacyEntryDamagePatch(projectEntryAction(b,attack('a')),'r').attackerStage,0);
});

test('entry key changes for boosts, ability activation, topology, turn, replacement and Mega',()=>{
 const b=base(),a=apply(b,{type:'activate',id:'passenger'}),c=apply(a,{type:'commander-check'});
 const dropped=apply(c,{type:'stages',id:'host',delta:{Atk:-1}});
 const released=apply(c,{type:'faint',id:'host'});
 const next=apply(released,{type:'end-turn',turn:1});
 const mega=apply(next,{type:'mega-ability',id:'passenger',ability:'Special Order'});
 const replacement=apply(next,{type:'enter',actor:mon('new-host','ours',0,977,'Unaware')});
 const keys=[b,a,c,dropped,released,next,mega,replacement].map(entryStateKey);
 assert.equal(new Set(keys).size,keys.length);
});

test('entry key includes all represented state fields and excludes audit-only history',()=>{
 const b=active(),key=entryStateKey(b);
 assert.equal(entryStateKey({...b,actors:[...b.actors].reverse(),events:[]}),key);
 const changes={id:'other-id',side:'rival',slot:1,speciesNumber:999,formId:'other-form',ability:'Other',stages:{...b.actors[0].stages,accuracy:1},fainted:true,activated:true,swallowedBy:'r0',commanded:false,actionBlockedTurn:1,slowStartTurns:3};
 for(const [field,value] of Object.entries(changes)){
  const actors=b.actors.map((a,i)=>i===0?{...a,[field]:value}:a);
  assert.notEqual(entryStateKey({...b,actors}),key,field);
 }
 assert.notEqual(entryStateKey({...b,turn:2}),key);
});

test('projections and keys never mutate resolved board or share mutable stage vectors',()=>{
 const b=active(),before=JSON.stringify(b);
 for(const a of b.actors){Object.freeze(a.stages);Object.freeze(a);}
 Object.freeze(b.actors);Object.freeze(b);
 const p=projectEntryAction(b,attack('host'));
 p.targets[0].stages.attackerStage=-6;
 assert.equal(legacyEntryDamagePatch(projectEntryAction(b,attack('host')),'r0').attackerStage,2);
 entryStateKey(b);projectEntrySpeed(b,'host');
 assert.equal(JSON.stringify(b),before);
});

test('spread projection is invariant to actor array order, consistent with state key',()=>{
 const b=base(),reordered={...b,actors:[...b.actors].reverse()};
 assert.equal(entryStateKey(b),entryStateKey(reordered));
 assert.deepEqual(projectEntryAction(b,attack('r0','spread')),projectEntryAction(reordered,attack('r0','spread')));
});
