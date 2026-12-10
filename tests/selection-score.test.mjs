import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoreSelectionMode,forwardGate} from '../src/engine/selection-score.mjs';
const base={individual:Array.from({length:4},()=>({offense:50,defense:50,utility:50})),pairSynergy:0,completeness:0,interactionScore:0,leadScore:50,selectionRuleScore:0,leadRuleScore:0,selectionLearning:0,historicalCalibration:0,competitiveTeamSample:0,empirical:50,weights:{offense:1,defense:1,utility:1,synergy:1,speed:1,empirical:1},megaWeatherBonus:0,megaCandidateCount:0,shadowExpected:[50,50,50,50],shadowMean:50,shadowEnabled:false};
test('score preserves weighted inputs, cold-start cap, asymmetric rules and Mega cost',()=>{
 const r=scoreSelectionMode(base);assert.equal(r.score,47.5);assert.equal(r.syn,35);
 assert.equal(scoreSelectionMode({...base,selectionLearning:99}).score,r.score+8);
 assert.equal(scoreSelectionMode({...base,selectionLearning:99,competitiveTeamSample:6}).score,r.score+12);
 assert.equal(scoreSelectionMode({...base,selectionRuleScore:-100}).score,r.score-22);
 assert.equal(scoreSelectionMode({...base,selectionRuleScore:100}).score,r.score+8);
 assert.equal(scoreSelectionMode({...base,megaCandidateCount:2}).score,r.score-3.5);
});
test('shadow assist bounded and absent values use mean',()=>{
 const r=scoreSelectionMode({...base,shadowEnabled:true,shadowExpected:[100,100,100,undefined]});assert.equal(r.shadowQuartet,87.5);assert.equal(r.shadowAssist,3.5);
 assert.throws(()=>scoreSelectionMode({...base,individual:[]}),/four-member/);
});
test('forward gate retains ties and contenders at the effective 12-point bound',()=>{
 assert.deepEqual(forwardGate([80,80,68,67.95,67.94,20],12),{cutoff:67.95,eligible:[true,true,true,true,false,false]});
 assert.deepEqual(forwardGate([],12),{cutoff:null,eligible:[]});assert.throws(()=>forwardGate([NaN],12));
});
test('under penalty-only bound no skipped mode can win, but lower ranks not guaranteed',()=>{
 for(let max=13;max<=100;max++)for(let bound=0;bound<=12;bound++){
   const scores=Array.from({length:max},(_,i)=>i+1),gate=forwardGate(scores,bound);
   for(let i=0;i<scores.length;i++)if(!gate.eligible[i])assert.ok(scores[i]<Math.max(1,max-bound));
 }
});
