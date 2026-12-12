import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLeadSearch} from '../src/engine/lead-search.mjs';
const members=['A','B','C','D'].map(name=>({name,tags:[]}));
const combo=(xs,k)=>xs.flatMap((x,i)=>xs.slice(i+1).map(y=>[x,y]));
function fixture(opening){
 const zero=()=>({score:0});
 const calls=[];
 return {calls,search:createLeadSearch({combo,pairKey:(a,b)=>a+b,pairLookup:()=>0,leadRuleAdjustment:zero,positionHistoryAdjustment:zero,hierarchicalLearning:()=>({lead:0,turn:0}),v4bHistoricalCalibration:()=>({lead:0}),leadSaturationAdjustment:zero,leadSafetyAdjustment:()=>({score:-10,notes:['fixture'],scenarioCount:3}),pairInteractionAnalysis:zero,turnPlanFor:()=>({score:0,primary:'old',alternative:'old alt',warnings:['initial']}),evaluatePreviewOpening:pair=>{calls.push(pair.map(x=>x.name).join(''));return opening(pair);}})};
}
test('all six pairs evaluated, opening authority and runner-up preserved',()=>{
 const {calls,search}=fixture(pair=>({score:pair[0].name==='C'?160:0,primary:'attack',alternative:'protect',warnings:['opening'],rr23ModeRisk:{leadAdjustment:-2}}));
 const result=search(members,{synergy:{}});
 assert.equal(calls.length,6);assert.deepEqual(result.pair.map(x=>x.name),['C','D']);
 assert.equal(result.s,50+40*Math.tanh(1)-4.8-2);
 assert.equal(result.runnerUp.key,'AB');assert.equal(result.plan.primary,'attack');assert.deepEqual(result.plan.warnings,['initial','opening']);
 assert.equal(result.opening.audit.wideDistributionSafety.applied,-4.8);
});
test('fallback tag heuristics and empty candidate behavior are preserved',()=>{
 const {search}=fixture(()=>null);const result=search([{name:'A',tags:['fakeout']},{name:'B',tags:['setup']},{name:'C',tags:[]}],{synergy:{}});
 assert.equal(result.key,'AB');assert.equal(result.s,9);assert.equal(search([],{synergy:{}}),undefined);
});
