import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEntryBoard} from '../src/engine/entry-state.mjs';
import {createEntryBranch,applyBranchEvent,entryBranchKey,runEntryPlan} from '../src/engine/entry-branch.mjs';
const mon=(id,side,slot,speciesNumber,ability,formId=null)=>({id,side,slot,speciesNumber,ability,formId});
const fixture=()=>createEntryBranch(createEntryBoard([mon('host','ours',0,977,'Unaware','dondozo'),mon('fish','ours',1,978,'Commander','tatsugiri'),mon('r0','rival',0,1,'Other','r0-form'),mon('r1','rival',1,2,'Other','r1-form')]));
const event=e=>({type:'event',event:e});
const move=(id,slot=0,category='physical')=>({type:'action',action:{actorId:id,kind:'move',category,target:{kind:'single',slot}}});
const active=()=>[{type:'activate',id:'fish'},{type:'commander-check'}].reduce(applyBranchEvent,fixture());
const done=(events=[])=>({status:'resolved',events});
const actor=(b,id)=>b.board.actors.find(a=>a.id===id);

test('lifetime identity cannot be recycled after two ordinary replacements',()=>{
 let b=fixture();
 b=applyBranchEvent(b,{type:'enter',actor:mon('n1','rival',0,3,'Other')});
 b=applyBranchEvent(b,{type:'enter',actor:mon('n2','rival',0,4,'Other')});
 assert.throws(()=>applyBranchEvent(b,{type:'enter',actor:mon('r0','rival',0,1,'Other')}),/cannot be reused/);
 assert.throws(()=>createEntryBranch(b.board,['n2']),/Duplicate lifetime/);
 assert.notEqual(entryBranchKey(b),entryBranchKey(createEntryBranch(b.board)));
});
test('Mega form and changed ability are captured together, without resetting stages',()=>{
 let b=fixture();
 b=applyBranchEvent(b,{type:'stages',id:'fish',delta:{SpA:-2}});
 b=applyBranchEvent(b,{type:'mega-form',id:'fish',formId:'tatsugiri-mega',ability:'Special Order'});
 assert.equal(actor(b,'fish').formId,'tatsugiri-mega');
 assert.equal(actor(b,'fish').stages.SpA,-1);
 assert.throws(()=>applyBranchEvent(b,{type:'mega-ability',id:'fish',ability:'Commander'}),/form identity/);
 assert.notEqual(entryBranchKey(b),entryBranchKey(fixture()));
});
test('same ability form identity change does not itself reactivate resolved ability',()=>{
 let b=applyBranchEvent(fixture(),{type:'activate',id:'r0'});
 let c=applyBranchEvent(b,{type:'mega-form',id:'r0',formId:'different-form',ability:'Other'});
 assert.equal(actor(c,'r0').activated,true);
 assert.deepEqual(actor(c,'r0').stages,actor(b,'r0').stages);
 assert.notEqual(entryBranchKey(b),entryBranchKey(c));
 assert.throws(()=>applyBranchEvent(active(),{type:'mega-form',id:'fish',formId:'new',ability:'Special Order'}),/explicit resolved Mega/);
});
test('resolved schedule blocks a selected swallowed action and routes rival hit to actual host',()=>{
 const calls=[];
 const r=runEntryPlan(fixture(),[event({type:'activate',id:'fish'}),event({type:'commander-check'}),move('fish'),move('r0',1)],x=>{
  calls.push(x);return done();
 });
 assert.equal(r.status,'resolved-plan');assert.equal(calls.length,1);
 assert.equal(r.trace[2].status,'blocked');assert.equal(calls[0].projection.targets[0].id,'host');
 assert.equal(calls[0].projection.targets[0].stages.targetDefStage,2);
});
test('host KO changes target topology but cannot restore fish action this turn',()=>{
 const r=runEntryPlan(active(),[move('r0',0),move('fish'),move('r1',1),event({type:'end-turn',turn:1})],x=>
  x.action.actorId==='r0'?done([{type:'faint',id:'host'}]):done());
 assert.equal(r.trace[1].status,'blocked');assert.equal(r.trace[2].projection.targets[0].id,'fish');
 assert.equal(r.branch.board.turn,2);
 assert.throws(()=>applyBranchEvent(applyBranchEvent(active(),{type:'faint',id:'host'}),{type:'enter',actor:mon('n','ours',1,3,'Other')}),/unavailable occupancy/);
 assert.equal(runEntryPlan(r.branch,[move('fish')],()=>done()).trace[0].status,'resolved');
});
test('new occupant never inherits an old selected move',()=>{
 const r=runEntryPlan(fixture(),[event({type:'enter',actor:mon('new','rival',0,3,'Other')}),move('r0')],()=>{throw Error('not reached')});
 assert.equal(r.trace[1].reason,'occupancy-replaced');
 assert.throws(()=>runEntryPlan(fixture(),[move('new')],()=>done()),/distinct initial/);
 assert.throws(()=>runEntryPlan(fixture(),[move('r0'),move('r0')],()=>done()),/distinct initial/);
});
test('explicit ordinary switch must enter its own slot; trapped switch never resolves',()=>{
 const switchStep={type:'action',action:{actorId:'host',kind:'switch'}};
 const r=runEntryPlan(active(),[switchStep],()=>{throw Error('not reached')});
 assert.equal(r.trace[0].reason,'entry-switch-lock');
 assert.throws(()=>runEntryPlan(fixture(),[switchStep],()=>done()),/own slot/);
 const good=runEntryPlan(fixture(),[switchStep],()=>done([{type:'enter',actor:mon('new','ours',0,3,'Other')}]));
 assert.equal(actor(good.branch,'new').slot,0);
});
test('unresolved action terminates branch before future events; no implicit zero',()=>{
 const r=runEntryPlan(fixture(),[move('host',0,'status'),event({type:'faint',id:'r0'})],x=>{
  assert.equal(x.projection.status,'unresolved');return {status:'unresolved',reason:'status-not-modeled'};
 });
 assert.equal(r.status,'incomplete');assert.equal(r.trace.length,1);
 assert.equal(actor(r.branch,'r0').fainted,false);
});
test('external explicit status resolution can update stages; subsequent projection sees them',()=>{
 const r=runEntryPlan(fixture(),[move('fish',0,'status'),move('host')],x=>
  x.action.actorId==='fish'?done([{type:'stages',id:'host',delta:{Atk:2}}]):done());
 assert.equal(r.trace[1].projection.targets[0].stages.attackerStage,2);
});
test('forks remain independent and resolver mutation cannot alter branch',()=>{
 const b=fixture(),before=JSON.stringify(b);
 const a=runEntryPlan(b,[move('r0')],x=>{x.board.actors[0].stages.Atk=6;return done([{type:'stages',id:'host',delta:{Atk:-1}}]);});
 const c=runEntryPlan(b,[move('r0')],()=>done());
 assert.equal(actor(a.branch,'host').stages.Atk,-1);
 assert.equal(actor(c.branch,'host').stages.Atk,0);assert.equal(JSON.stringify(b),before);
});
test('early or action-internal end-turn cannot invalidate pending schedule',()=>{
 assert.throws(()=>runEntryPlan(fixture(),[event({type:'end-turn',turn:1}),move('host')],()=>done()),/premature/);
 assert.throws(()=>runEntryPlan(fixture(),[move('host')],()=>done([{type:'end-turn',turn:1}])),/Invalid resolved/);
});

test('partial plans consume resolved or blocked actions once, and end-turn resets the budget',()=>{
 const b=active(),r=runEntryPlan(b,[move('host'),move('fish'),move('r0',0,'status')],x=>
  x.action.actorId==='r0'?{status:'unresolved',reason:'unknown'}:done());
 assert.equal(r.status,'incomplete');
 assert.deepEqual(r.branch.spentIds,['host','fish']);
 assert.notEqual(entryBranchKey(r.branch),entryBranchKey(b));
 for(const id of ['host','fish'])assert.throws(()=>runEntryPlan(r.branch,[move(id)],()=>done()),/unspent/);
 const next=runEntryPlan(r.branch,[move('r0'),event({type:'end-turn',turn:1})],()=>done());
 assert.deepEqual(next.branch.spentIds,[]);
 assert.equal(runEntryPlan(next.branch,[move('host')],()=>done()).trace[0].status,'resolved');
});

test('split plans cannot grant a new entrant an extra action in the same turn',()=>{
 const b=runEntryPlan(fixture(),[{type:'action',action:{actorId:'host',kind:'switch'}}],()=>done([{type:'enter',actor:mon('entrant','ours',0,3,'Other')}])).branch;
 assert.throws(()=>runEntryPlan(b,[move('entrant')],()=>done()),/distinct initial/);
 const next=applyBranchEvent(b,{type:'end-turn',turn:1});
 assert.equal(runEntryPlan(next,[move('entrant')],()=>done()).trace[0].status,'resolved');
});
