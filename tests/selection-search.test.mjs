import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSelectionSearch} from '../src/engine/selection-search.mjs';
import {createLeadSearch} from '../src/engine/lead-search.mjs';
function combo(xs,k){if(k===0)return [[]];return xs.flatMap((x,i)=>combo(xs.slice(i+1),k-1).map(p=>[x,...p]));}
const zero=()=>({score:0});
const context={weights:{offense:1,defense:1,utility:1,synergy:1,speed:1,empirical:1},competitiveTeamSample:0,shadowEnabled:false,maxPenalty:12};
function fixture(){
  const calls={lead:0,forward:0};
  const lead=createLeadSearch({combo,pairKey:(a,b)=>a+b,pairLookup:()=>0,leadRuleAdjustment:zero,positionHistoryAdjustment:zero,hierarchicalLearning:()=>({lead:0,turn:0}),v4bHistoricalCalibration:()=>({lead:0}),leadSaturationAdjustment:zero,leadSafetyAdjustment:zero,pairInteractionAnalysis:zero,turnPlanFor:()=>({score:0,primary:'old',alternative:'old',warnings:[]}),evaluatePreviewOpening:pair=>{calls.lead++;return {score:0,primary:pair.map(m=>m.name).join('+'),alternative:'Protect',warnings:[]};}});
  const select=createSelectionSearch({combo,megaCandidatesForMembers:ms=>ms.filter(m=>m.mega).map(m=>({base:m.name,form:'Mega '+m.name})),battleMemberForMode:(m,base)=>({...m,activeMega:base===m.name}),shadowOwnEvaluations:()=>[],monScores:m=>({offense:m.power+(m.activeMega?10:0),defense:50,utility:50}),pairLookup:()=>0,pairKey:(a,b)=>a+b,bestLead:lead,rr22DeploymentAdjustedInteractions:()=>({selectionScore:0}),selectionRuleAdjustment:zero,hierarchicalLearning:()=>({selection:0}),v4bHistoricalCalibration:()=>({selection:0}),completeness:()=>0,empiricalBonus:()=>({score:50,used:0}),megaWeatherControlBonus:()=>0,explainCombo:()=>[],normalizePokemonName:x=>x,rr22SelectionForwardAdjustment:()=>{calls.forward++;return {score:-2,penalty:2};},recommendationTrust:()=>({score:50})});
  const team={members:['A','B','C','D','E','F'].map((name,i)=>({name,power:100-i*10,tags:[],mega:i<2})),synergy:{}};
  return {team,select,calls};
}
function exhaust(g){const progress=[];let n;while(!(n=g.next()).done)progress.push(n.value);return {rows:n.value,progress};}
test('composed Selection and Lead evaluate 15 quartets and both Mega modes',()=>{
 const {team,select,calls}=fixture(),{rows,progress}=exhaust(select(team,context));
 assert.equal(rows.length,15);assert.equal(new Set(rows.map(r=>r.members.map(m=>m.name).join('|'))).size,15);
 assert.equal(rows.reduce((n,r)=>n+r._rr22Modes.length,0),21);assert.equal(calls.lead,126);
 assert.equal(rows.filter(r=>r.megaAlternative).length,6);assert.equal(progress.at(-1).completed,15);
 assert.ok(rows.every(r=>r.lead.pair.length===2&&r.turn&&r.turnAlternative&&r.trust.score===50));
 assert.ok(Math.abs(rows.reduce((n,r)=>n+r.prob,0)-100)<1e-10);
 assert.ok(rows.every((r,i)=>i===0||rows[i-1].score>=r.score));
 assert.equal(calls.forward,21);
});
test('no input roster returns no result and does not call tactical ports',()=>{
 const {select,calls}=fixture();assert.deepEqual(exhaust(select({members:[]},context)).rows,[]);assert.equal(calls.lead,0);
});
