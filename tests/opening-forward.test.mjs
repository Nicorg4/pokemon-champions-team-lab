import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openingActionPairs,weightedLowerQuartile,createOpeningSearch} from '../src/engine/opening-search.mjs';
import {createForwardSelection} from '../src/engine/forward-selection.mjs';
const id=x=>x, A={name:'A'}, B={name:'B'}, X={name:'X'}, Y={name:'Y'};
const action=(mon,text,kind,target)=>({mon,text,kind,target});
test('opening beam retains denial, same and split targets, and spread outside top three',()=>{
 const a=[action(A,'hit X','damage',X),action(A,'hit X2','damage',X),action(A,'hit X3','damage',X),action(A,'hit Y','damage',Y),action(A,'stop X','fakeout',X),action(A,'spread','damage')];
 const b=[action(B,'hit X','damage',X),action(B,'hit X2','damage',X),action(B,'hit X3','damage',X),action(B,'hit Y','damage',Y)];
 const pairs=openingActionPairs(a,b,[X,Y],id), keys=pairs.map(p=>p.map(x=>x.text).join('|'));
 assert.equal(keys.length,new Set(keys).size);assert.ok(keys.includes('hit Y|hit Y'));assert.ok(keys.includes('stop X|hit Y'));assert.ok(keys.includes('spread|hit X'));
});
function fixture(){
 let active=null,scored=0,simulated=0;const withField=(field,fn)=>{const prior=active;active=field;try{return fn()}finally{active=prior}};
 const fields=(pair,board)=>({board:board[0].name});const ensure=board=>assert.equal(active.board,board[0].name);
 const ports={scenarioSet:()=>[{board:[X,Y],weight:.7,modelWeight:40},{board:[Y,X],weight:.3,modelWeight:20}],battleMemberForMode:m=>({...m,battleFormName:m.name,megaActive:false}),openingFields:fields,withField,tacticalEnsureCache:ensure,tacticalTurnActionCandidates:mon=>[action(mon,'hit','damage',X),action(mon,'protect','protect')],controlProfileForPair:()=>({}),tacticalPairScore:(actions,plan,board)=>{scored++;ensure(board);return {actions,score:(board[0]===X?100:0)+actions.filter(a=>a.kind==='damage').length}},tacticalTurnActionRecord:a=>a.text,canonicalOpponentId:id,rr23ScenarioModeRisk:(a,p,board)=>{ensure(board);return {risk:board[0]===X?0:20,trRise:board[0]===Y?1:0,speedTail:0}},rr23WideModeSafety:()=>({expected:3,tail:12,leadAdjustment:-4,scenarios:[]})};
 const forward=createForwardSelection({openingFields:fields,withField,tacticalEnsureCache:ensure,m51ForwardBoardState:(a,p,board)=>{simulated++;ensure(board);return {quality:{raw:board[0]===X?-20:-80},ourFaint:.5,turn2Speed:.2,rr23ChoiceLock:{penalty:3}}}});
 return {ports,forward,active:()=>active,scored:()=>scored,simulated:()=>simulated};
}
test('scenario robustness, first-board plan, risk aggregation and scoped reuse',()=>{
 const f=fixture(),search=createOpeningSearch(f.ports),pair=[A,B],members=[A,B,{name:'C'},{name:'D'}];
 const o=search(pair,members);assert.equal(o.audit.scenarios.length,2);assert.equal(o.audit.scenarioCoverage,60);assert.ok(Math.abs(o.score-58)<1e-10);assert.equal(o.audit.downside,2);assert.equal(o.primary,'A: hit · B: hit');assert.equal(o.rr23ModeRisk.expected,6);assert.equal(o.warnings.length,1);assert.equal(f.active(),null);
 const calls=f.scored();assert.equal(search(pair,members),o);assert.equal(f.scored(),calls);assert.notEqual(createOpeningSearch(f.ports)(pair,members),o);assert.ok(f.scored()>calls);
 assert.equal(weightedLowerQuartile([{weight:.1,best:{score:1}},{weight:.9,best:{score:10}}]),10);
});
test('forward simulation only when needed, preserves audit and hard cap',()=>{
 const f=fixture(),o=createOpeningSearch(f.ports)([A,B],[A,B]);const adj=f.forward({opening:o});
 assert.equal(adj.hardMode,true);assert.equal(adj.cap,12);assert.equal(adj.penalty,12);assert.equal(adj.worst,-80);assert.equal(f.simulated(),2);assert.equal(o.audit.scenarios[0].rr23ChoiceLock,3);assert.equal(f.active(),null);
 assert.deepEqual(f.forward({opening:o}),adj);assert.equal(f.simulated(),2);
 const ordinary=f.forward({opening:{audit:{scenarios:[{forwardRaw:-100,weight:1}]}}});assert.equal(ordinary.penalty,6);assert.equal(ordinary.hardMode,false);
 assert.deepEqual(f.forward({}),{score:0,expected:null,worst:null});
});
test('field adapter restores scope even when a tactical provider throws',()=>{
 const f=fixture(),search=createOpeningSearch({...f.ports,tacticalPairScore:()=>{throw Error('fixture failure')}});
 assert.throws(()=>search([A,B],[A,B]),/fixture failure/);assert.equal(f.active(),null);
});
