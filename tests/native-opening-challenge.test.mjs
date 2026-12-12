import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision,compareResolvedOpenings} from '../src/engine/native-decision.mjs';
import {initializeBoard} from '../src/engine/native-turn.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
function fixture(){
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog);
 return {k,draft,roster:k.decisionRoster(draft)};
}
function denialBoard(blocked=false){
 const {roster:r}=fixture(),o=r.slice(0,2),f=r.slice(2,4);
 // The threatening attacker is faster and can KO either partner. A
 // slow all-offense opening loses an action. Priority denial prevents it.
 o[0].moves=o[0].moves.filter(m=>['hit','fakeout'].includes(m.id));
 o[1].moves=o[1].moves.filter(m=>m.id==='hit');
 f[0].moves=f[0].moves.filter(m=>m.id==='hit');
 f[1].moves=f[1].moves.filter(m=>m.id==='trickroom');
 o[0].stats={...o[0].stats,Spe:80,Atk:120,HP:100,Def:60};
 o[1].stats={...o[1].stats,Spe:70,Atk:120,HP:100,Def:60};
 f[0].stats={...f[0].stats,Spe:200,Atk:300,HP:200,Def:100};
 f[1].stats={...f[1].stats,Spe:40,Atk:1,HP:200,Def:100};
 if(blocked)f[0].ability='innerfocus';
 return initializeBoard(o,f);
}
test('broader opening pool recovers priority denial omitted by two-plan damage shortlist',()=>{
 const b=denialBoard(),before=JSON.stringify(b);
 const x=compareResolvedOpenings([{id:'denial',board:b}],{baselinePlans:2,baselineGroupPlans:2,baselineRivalPlans:2,ownPlans:24,rivalPlans:24});
 assert.equal(x.status,'conditional-comparison');
 assert.ok(x.baseline.actions.every(a=>a.move!=='fakeout'));
 assert.ok(x.candidate.actions.some(a=>a.move==='fakeout'&&a.target==='r3'),JSON.stringify(x.candidate.actions));
 assert.ok(x.delta>0);assert.equal(JSON.stringify(b),before);
 assert.ok(x.scope.perHypothesis[0].ownActionsCovered===x.scope.perHypothesis[0].ownActions);
});
test('priority immunity removes denial effect, not an unconditional bonus for Fake Out',()=>{
 const b=denialBoard(true),x=compareResolvedOpenings([{id:'immune',board:b}],{baselinePlans:2,baselineGroupPlans:2,baselineRivalPlans:2,ownPlans:24,rivalPlans:24});
 assert.ok(x.candidate.worstCase.trace.some(e=>e.type==='act'&&e.actor==='r3'));
 assert.ok(!x.candidate.actions.some(a=>a.move==='fakeout'&&a.target==='r3'),JSON.stringify(x.candidate.actions));
});
test('full challenge uses a shared plan and preserves locked selection and preview',()=>{
 const {k,draft}=fixture(),names=draft.members.map(m=>m.name),d=createNativeDecision(k,draft,names,{rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:2}});
 assert.throws(()=>d.challengeOpening([1,2]),/Analyze/);
 const p=d.analyze(),before=JSON.stringify(p),old=d.adaptReserves([1,2]),x=d.challengeOpening([1,2]);
 assert.equal(x.scope.hypotheses,6);assert.equal(x.scope.covered,6);assert.equal(x.scope.probabilities,null);
 assert.deepEqual(x.bring,p.top.bring);assert.deepEqual(x.lead,p.top.lead);
 assert.equal(x.baseline.key,old.read.best.key);
 assert.equal(x.baseline.branches,x.candidate.branches);
 assert.ok(x.delta>=0);assert.equal(JSON.stringify(p),before);
});

test('Wide Guard is selected against lethal spread but not given a bonus against single-target damage',()=>{
 const {roster:r}=fixture(),own=r.slice(0,2),rival=r.slice(2,4);
 const guard={...own[0].moves.find(m=>m.id==='tailwind'),id:'wideguard',name:'Wide Guard',priority:3};
 own[0].moves=[own[0].moves.find(m=>m.id==='hit'),guard];own[1].moves=own[1].moves.filter(m=>m.id==='hit');
 own.forEach(x=>x.stats={...x.stats,HP:100,Def:60,SpD:60,Spe:70,Atk:150});
 rival[0].moves=rival[0].moves.filter(m=>m.id==='wave');
 rival[0].stats={...rival[0].stats,HP:200,SpA:350,Atk:350,Spe:200};
 rival[1].moves=rival[1].moves.filter(m=>m.id==='trickroom');rival[1].stats={...rival[1].stats,HP:200,Spe:40};
 const settings={baselinePlans:2,baselineGroupPlans:2,baselineRivalPlans:2,ownPlans:24,rivalPlans:24};
 const x=compareResolvedOpenings([{id:'spread',board:initializeBoard(own,rival)}],settings);
 assert.ok(x.candidate.actions.some(a=>a.move==='wideguard'));assert.ok(x.delta>0);
 assert.ok(x.candidate.worstCase.board.actors.filter(a=>a.side==='ours').every(a=>a.hp===a.maxHP));
 rival[0].moves=[{...rival[0].moves[0],target:'normal'}];
 const y=compareResolvedOpenings([{id:'single',board:initializeBoard(own,rival)}],settings);
 assert.ok(!y.candidate.actions.some(a=>a.move==='wideguard'));
});
test('withheld response evaluation cannot change selected plan or narrow comparison',()=>{
 const {roster:r}=fixture(),b=initializeBoard(r.slice(0,2),r.slice(2,4),null,null,{ownReserve:r.slice(4,6),rivalReserve:r.slice(0,2)});
 const s={ownPlans:10,rivalPlans:8,baselinePlans:4,baselineGroupPlans:4,baselineRivalPlans:4};
 const a=compareResolvedOpenings([{id:'a',board:b}],{...s,holdoutLimit:0}),x=compareResolvedOpenings([{id:'a',board:b}],{...s,holdoutLimit:6});
 assert.deepEqual(x.candidate,a.candidate);assert.deepEqual(x.baseline,a.baseline);
 assert.equal(x.metrics.branches,a.metrics.branches);assert.equal(a.holdout.sampled,0);
 assert.ok(x.holdout.available>=6);assert.equal(x.holdout.sampled,6);assert.equal(x.holdout.selectionUsed,false);
 assert.ok(Number.isFinite(x.holdout.delta));assert.ok(x.holdout.branches>=6);
});
