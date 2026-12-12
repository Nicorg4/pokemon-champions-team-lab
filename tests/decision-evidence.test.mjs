import {test} from 'node:test';
import assert from 'node:assert/strict';
import {modelEvidence} from '../src/domain/decision-evidence.mjs';
const plan=key=>({key,actions:[{actor:'o1',move:'hit'},{actor:'o2',move:'protect'}]});
const preview=()=>({revision:'native-decision-m31-v1',status:'experimental-partial',
 top:{bring:[1,2,3,4],reads:[{leadSlots:[1,2],coverage:1,excluded:[],best:plan('a')},{leadSlots:[1,3],coverage:.5,excluded:[{reason:'x'}],best:plan('b')},{leadSlots:[1,4],coverage:0,excluded:[],best:null}]},
 ranking:[{},{}],coverage:[{slot:1,name:'Synthetic',supported:['hit'],unsupported:[{id:'x'}],ability:'partial',item:'unknown'},{slot:5,name:'Unselected',unsupported:[{id:'x'}]}],
 candidatePolicy:{selectedControlRank:1,previewPlanSource:'mixed-training',reason:'training-regression',compared:[{rank:1,complete:true,completePairs:15},{rank:2,complete:false,completePairs:14}],
 validation:{complete:true,coveredPairs:15,deltaWorst:-1,deltaMeanPairWorst:-.2,verdict:'observed-model-regression'},proposal:{heldDelta:{worst:0,meanPairWorst:0}}}});
test('cold-start model coverage does not invent history or conflate held challenger with selected policy',()=>{
 const p=preview(),before=structuredClone(p),r=modelEvidence(p,'preview');
 assert.deepEqual(p,before);assert.equal(r.probability,null);assert.equal(r.confidenceCalibrated,false);assert.equal(r.historyUsed,false);
 assert.deepEqual(r.pairs,{expected:15,represented:3,withPlan:2,complete:1,invalid:0,duplicates:0});
 assert.deepEqual(r.quartetCandidates,{covered:2,total:15});
 assert.equal(r.selectedCapabilities.length,1);assert.equal(r.selectedCapabilities[0].unsupported,1);
 assert.deepEqual(r.comparison.rawChallengerHeldDelta,{worst:-1,mean:-.2});
 assert.deepEqual(r.comparison.selectedVsControlHeldDelta,{worst:0,mean:0});assert.equal(r.comparison.heldSelectionUsed,false);
 assert.deepEqual(r.comparison.selectedFitPairs,{covered:15,total:15});
});
test('unknown and duplicated pair coverage cannot masquerade as complete',()=>{
 const p=preview();p.top.reads.push({leadSlots:[2,1],coverage:1,excluded:[],best:plan('a')},{leadSlots:[1,1],coverage:1,excluded:[],best:plan('c')});
 p.candidatePolicy.validation={complete:false,coveredPairs:0,deltaWorst:0,deltaMeanPairWorst:0};p.candidatePolicy.proposal.heldDelta=null;
 const r=modelEvidence(p,'preview');assert.equal(r.pairs.duplicates,1);assert.equal(r.pairs.invalid,1);assert.equal(r.pairs.complete,0);assert.equal(r.comparison.rawChallengerHeldDelta,null);
 const none=modelEvidence({ranking:[],top:null},'preview');assert.equal(none.pairs.withPlan,0);assert.equal(none.probability,null);
});
test('live scope distinguishes sampled response coverage from mixed joint plan coverage and no plan',()=>{
 const l={revision:'native-decision-m23-v1',bring:[1,2,3,4],read:{best:plan('a'),alternative:plan('b'),coverage:.5},
 scope:{covered:2,hypotheses:4,responsePlans:12,responseUniverse:50},
 comparison:{holdout:{sampled:3,available:38,delta:-.1},diagnostics:{accuracy:{preferredKey:'b'}}}};
 const c=modelEvidence(l,'live',preview().coverage);assert.deepEqual(c.hypotheses,{covered:2,total:4});assert.deepEqual(c.sampledResponses,{covered:12,total:50});
 assert.deepEqual(c.comparison.heldResponses,{covered:3,total:38});assert.equal(c.comparison.accuracyPreferredKey,'b');assert.equal(c.primaryPresent,true);
 l.revision='native-decision-m31-v1';l.comparison=null;l.scope={covered:4,hypotheses:4,jointAvailable:50,jointEvaluated:12};
 l.candidatePolicy={livePlanSource:'mixed-training',proposal:{selected:'candidate',heldDelta:{worst:-.3,mean:0}},validation:{deltas:{held:{worst:-.3,mean:0}}}};
 const m=modelEvidence(l,'live');assert.equal(m.sampledResponses,null);assert.deepEqual(m.jointPlans,{covered:12,total:50});
 assert.equal(m.comparison.selectedVsControlHeldDelta.worst,-.3);assert.equal(m.comparison.heldSelectionUsed,false);
 assert.equal(modelEvidence({read:{best:null},scope:{hypotheses:0,covered:0}},'live').primaryPresent,false);
});
