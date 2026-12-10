// Real pinned source catalog -> native runtime. Synthetic teams only.
// No legacy bundle, no private user data, no claim of game-semantic parity.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createNodeLeadPool} from './native-lead-pool.mjs';
import {openSource,projectCatalog,validateDraft} from './showdown-source.mjs';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {moveCapability} from '../src/engine/native-capabilities.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
const source=openSource(process.argv[2]),catalog=projectCatalog(source),knowledge=createNativeCatalog(catalog);
const itemNames=['Sitrus Berry','Leftovers','Choice Scarf','Life Orb','Focus Sash','Rocky Helmet'];
const names=['Venusaur','Charizard','Blastoise','Beedrill','Pidgeot','Arbok'];
const draft={name:'Authored native control fixture',members:names.map((name,i)=>{
 const f=knowledge.getOptions(name);assert.ok(f&&f.abilities.length);
 const supported=f.moves.map(moveCapability).filter(m=>m.supported);
 const attacks=supported.filter(m=>m.kind==='damage').sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
 const control=supported.filter(m=>m.kind!=='damage'||m.firstOnly);
 const chosen=[...new Map([...attacks.slice(0,2),...control.slice(0,2),...attacks,...supported].map(m=>[m.id,m])).values()].slice(0,4);
 assert.ok(chosen.length===4&&chosen.some(m=>m.kind==='damage'),name+' unsupported');
 const physical=f.species.baseStats.Atk>=f.species.baseStats.SpA;
 return {name:f.species.name,item:itemNames[i],ability:f.abilities[0].name,nature:physical?'Jolly':'Timid',
  megaForm:'',megaAbility:'',points:{HP:2,Atk:physical?32:0,Def:0,SpA:physical?0:32,SpD:0,Spe:32},moves:chosen.map(m=>m.name)};
})};
const checked=validateDraft(source,draft);assert.equal(checked.sourceValidation,'pass',JSON.stringify(checked.errors));
const preview=['Rillaboom','Dragapult','Incineroar','Dondozo','Tatsugiri','Garchomp'];
assert.equal(knowledge.previewFacts(preview).length,6);
const t=performance.now(),d=createNativeDecision(knowledge,draft,preview),result=d.analyze(),analyzeMs=performance.now()-t;
assert.equal(result.scope.totalQuartets,15);assert.equal(result.ranking.length,15);
assert.ok(result.top&&result.top.reads.length===15);
assert.equal(result.scope.probabilities,null);
assert.ok(result.top.coverage>=.75,JSON.stringify({coverage:result.top.coverage,excluded:result.top.reads.flatMap(r=>r.excluded)}));
const liveStart=performance.now(),live=d.adapt([1,2]),liveMs=performance.now()-liveStart;
assert.deepEqual(live.bring,result.top.bring);assert.ok(live.read.best);
assert.equal(live.scope.pairCount,1);
assert.ok(analyzeMs<90000,'Native Analyze exceeded diagnostic bound: '+analyzeMs);
assert.ok(liveMs<15000,'Native Live T1 exceeded diagnostic bound: '+liveMs);
console.log(JSON.stringify({status:'PASS',nativeDecision:true,sourceValidatedOwnTeam:true,legacyKernel:false,officialLegality:'unknown',
 quartetCount:result.ranking.length,leadModes:result.scope.leadModes,scenarioCount:result.scope.preview.scenarioCount,coverage:result.top.coverage,
 branches:result.metrics.branches,damage:result.metrics.damage,analyzeMs:Math.round(analyzeMs),liveMs:Math.round(liveMs),
 performanceGoal8s:analyzeMs<8000,semanticParityVerified:false}));

const reserveStart=performance.now(),reserve=d.adaptReserves([1,2]),reserveMs=performance.now()-reserveStart;
assert.deepEqual(reserve.bring,result.top.bring);assert.deepEqual(reserve.lead,result.top.lead);
assert.ok(reserve.read.best);assert.equal(reserve.scope.reservePairsPerHypothesis,6);
assert.equal(reserve.scope.scenarioCount,reserve.scope.baseHypotheses*6);
assert.equal(reserve.read.best.worstCase.board.reserves.length,4);
assert.ok(reserveMs<15000,'Reserve comparison exceeded diagnostic bound: '+reserveMs);
console.log(JSON.stringify({status:'PASS',reserveLive:true,scope:reserve.scope.scenarioCount,branches:reserve.metrics.branches,
 coverage:reserve.read.coverage,elapsedMs:Math.round(reserveMs),primary:reserve.read.best.actions,standardRankingChanged:false}));

const previewBefore=JSON.stringify(result),quartetStart=performance.now(),quartets=d.compareQuartets(()=>{},{optimize:true}),quartetMs=performance.now()-quartetStart;
assert.equal(quartets.scope.scenarioCount,result.scope.preview.scenarioCount*6);
assert.equal(quartets.ranking.length,15);assert.ok(quartets.top.reads.length===15);
assert.equal(JSON.stringify(result),previewBefore);
assert.ok(quartetMs<90000,'Reserve preview exceeded diagnostic bound: '+quartetMs);
const t2Start=performance.now(),t2=d.adaptTwoTurn([1,2]),t2Ms=performance.now()-t2Start;
assert.equal(t2.read.best.key,reserve.read.best.key);assert.equal(t2.read.best.worst,reserve.read.best.worst);
assert.ok(t2.read.best.continuation);assert.ok(t2Ms<15000);
console.log(JSON.stringify({status:'PASS',reservePreview:true,quartets:quartets.ranking.length,scenarioCount:quartets.scope.scenarioCount,
 branches:quartets.metrics.branches,elapsedMs:Math.round(quartetMs),coverage:quartets.top.coverage,
 baselineBring:result.top.bring,comparisonBring:quartets.top.bring,baselineRank:quartets.top.baselineRank,
 conditionalT2:true,t2Branches:t2.metrics.continuationBranches,t2Ms:Math.round(t2Ms),t2Status:t2.read.best.continuation.status,
 semanticParityVerified:false}));

const controlStart=performance.now(),controlQuartets=d.compareQuartets(()=>{},{optimize:false}),controlMs=performance.now()-controlStart;
const {metrics:fastMetrics,...fastResult}=quartets,{metrics:controlMetrics,...controlResult}=controlQuartets;
assert.deepEqual(fastResult,controlResult);assert.equal(fastMetrics.branches,controlMetrics.branches);
assert.ok(fastMetrics.damage.calls<controlMetrics.damage.calls);
console.log(JSON.stringify({status:'PASS',reserveOptimizationParity:true,branches:fastMetrics.branches,optimizedMs:Math.round(quartetMs),controlMs:Math.round(controlMs),
 optimizedDamageCalls:fastMetrics.damage.calls,controlDamageCalls:controlMetrics.damage.calls,optimization:'threat-reuse-only',
 performanceGoal8s:quartetMs<8000}));

assert.ok(t2.read.accuracy?.candidates.length);
assert.equal(t2.read.accuracy.allHitKey,reserve.read.best.key);
console.log(JSON.stringify({status:'PASS',baseAccuracyComparison:true,statusDetail:t2.read.accuracy.status,
 preferredKey:t2.read.accuracy.preferredKey,allHitKey:t2.read.accuracy.allHitKey,
 candidates:t2.read.accuracy.candidates.map(({key,worstExpected,allHitWorst,coverage,realizations})=>({key,worstExpected,allHitWorst,coverage,realizations})),
 accuracyBranches:t2.metrics.accuracyBranches,officialGameVerified:false}));

const challengeStart=performance.now(),challenge=d.challengeOpening([1,2]),challengeMs=performance.now()-challengeStart;
assert.equal(challenge.baseline.key,reserve.read.best.key);
assert.equal(challenge.baseline.branches,challenge.candidate.branches);
assert.ok(challenge.delta>=0);assert.equal(challenge.scope.hypotheses,reserve.scope.scenarioCount);
assert.ok(challengeMs<30000);assert.equal(JSON.stringify(result),previewBefore);
console.log(JSON.stringify({status:'PASS',openingChallenge:true,hypotheses:challenge.scope.hypotheses,covered:challenge.scope.covered,
 candidates:challenge.scope.ownCandidates,responsePlans:challenge.scope.responsePlans,responseUniverse:challenge.scope.responseUniverse,
 baseline:challenge.baseline.actions,candidate:challenge.candidate.actions,delta:challenge.delta,
 branches:challenge.metrics.branches,elapsedMs:Math.round(challengeMs),semanticParityVerified:false}));

assert.equal(challenge.holdout.selectionUsed,false);
assert.ok(challenge.holdout.sampled>0);
console.log(JSON.stringify({status:'PASS',openingResponseHoldout:true,sampled:challenge.holdout.sampled,available:challenge.holdout.available,
 hypotheses:challenge.holdout.hypotheses,delta:challenge.holdout.delta,branches:challenge.holdout.branches,selectionUsed:false,independentGameEvidence:false}));

const refineStart=performance.now(),refined=d.refineQuartet(quartets.top.bring),refineMs=performance.now()-refineStart;
assert.equal(refined.scope.leadPairs,6);assert.equal(refined.scope.modesAttempted,6);
assert.equal(refined.ranking.length+refined.excluded.length,6);
assert.ok(refined.baseline&&refined.top);assert.deepEqual(refined.bring,quartets.top.bring);
for(const k of ['coverage','lowerQuartile','mean','worst'])assert.equal(refined.baseline[k],quartets.top[k]);
assert.equal(JSON.stringify(result),previewBefore);assert.ok(refineMs<90000);
console.log(JSON.stringify({status:'PASS',reserveLeadRefinement:true,bring:refined.bring,baselineLead:refined.baseline.lead,
 refinedLead:refined.top.lead,baselineLowerQuartile:refined.baseline.lowerQuartile,refinedLowerQuartile:refined.top.lowerQuartile,
 modes:refined.scope.modesAttempted,branches:refined.metrics.branches,elapsedMs:Math.round(refineMs),semanticParityVerified:false}));

const unifiedStart=performance.now(),unifiedSession=createNativeDecision(knowledge,draft,preview),unified=unifiedSession.analyzeUnified(),unifiedMs=performance.now()-unifiedStart;
assert.equal(unified.revision,'native-decision-m23-v1');assert.equal(unified.ranking.length,15);
assert.deepEqual(unified.top.bring,quartets.top.bring);assert.deepEqual(unified.top.lead,refined.top.lead);
assert.equal(unified.top.lowerQuartile,refined.top.lowerQuartile);
assert.equal(unified.metrics.reusedModes,1);assert.ok(unified.metrics.refinementBranches<refined.metrics.branches);
const unifiedBefore=JSON.stringify(unified),unifiedLiveStart=performance.now(),ul=unifiedSession.adaptUnified([1,2]),unifiedLiveMs=performance.now()-unifiedLiveStart;
assert.equal(ul.revision,unified.revision);assert.ok(ul.read.best);
assert.ok(Buffer.byteLength(JSON.stringify({input:{draft,rivals:preview},preview:unified}))<4*1024*1024,'Preview exceeds journal size');
assert.ok(Buffer.byteLength(JSON.stringify({id:'fixture',live:ul}))<4*1024*1024,'Live exceeds journal size');
assert.deepEqual(ul.bring,unified.top.bring);assert.deepEqual(ul.lead,unified.top.lead);
assert.equal(ul.comparison.diagnostics.selectionUsed,false);assert.equal(ul.comparison.holdout.selectionUsed,false);
assert.equal(JSON.stringify(unified),unifiedBefore);assert.ok(unifiedMs<90000&&unifiedLiveMs<30000);
console.log(JSON.stringify({status:'PASS',unifiedDecision:true,analyzeMs:Math.round(unifiedMs),liveMs:Math.round(unifiedLiveMs),branches:unified.metrics,
 liveBranches:ul.metrics.branches,accuracyBranches:ul.metrics.accuracyBranches,continuationBranches:ul.metrics.continuationBranches,
 coverage:unified.top.coverage,bring:unified.top.bring,lead:unified.top.lead,liveCoverage:ul.read.coverage,performanceGoal8s:unifiedMs<8000,semanticParityVerified:false}));

const compactStart=performance.now(),compactSession=createNativeDecision(knowledge,draft,preview,{keyMode:'compact'}),compact=compactSession.analyzeUnified(),compactMs=performance.now()-compactStart;
assert.deepEqual(compact,unified);
const compactLiveStart=performance.now(),compactLive=compactSession.adaptUnified([1,2]),compactLiveMs=performance.now()-compactLiveStart;
assert.deepEqual(compactLive,ul);
console.log(JSON.stringify({status:'PASS',compactKeyParity:true,controlAnalyzeMs:Math.round(unifiedMs),compactAnalyzeMs:Math.round(compactMs),
 controlLiveMs:Math.round(unifiedLiveMs),compactLiveMs:Math.round(compactLiveMs),branches:compact.metrics.branches,
 performanceGoal8s:compactMs<8000}));


const directStart=performance.now(),directSession=createNativeDecision(knowledge,draft,preview,{keyMode:'compact',pressureMode:'direct'}),direct=directSession.analyzeUnified(),directMs=performance.now()-directStart;
assert.deepEqual(direct,compact);
const directLiveStart=performance.now(),directLive=directSession.adaptUnified([1,2]),directLiveMs=performance.now()-directLiveStart;
assert.deepEqual(directLive,compactLive);
console.log(JSON.stringify({status:'PASS',directPressureParity:true,controlAnalyzeMs:Math.round(compactMs),directAnalyzeMs:Math.round(directMs),
 controlLiveMs:Math.round(compactLiveMs),directLiveMs:Math.round(directLiveMs),branches:direct.metrics.branches,performanceGoal8s:directMs<8000}));

const parallelStart=performance.now(),options={keyMode:'compact',pressureMode:'direct'},parallelSession=createNativeDecision(knowledge,draft,preview,options);
const pool=createNodeLeadPool({catalog,draft,rivals:preview,options},2);
let parallel;
try{parallel=await parallelSession.analyzeUnifiedParallel(pool.execute);}finally{await pool.close();}
const parallelMs=performance.now()-parallelStart;
assert.deepEqual(parallel,direct);
assert.deepEqual(parallelSession.adaptUnified([1,2]),directLive);
console.log(JSON.stringify({status:'PASS',parallelPreviewParity:true,workers:2,controlAnalyzeMs:Math.round(directMs),parallelAnalyzeMs:Math.round(parallelMs),
 branches:parallel.metrics.branches,performanceGoal8s:parallelMs<8000}));
