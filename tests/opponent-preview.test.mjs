import {test} from 'node:test';
import assert from 'node:assert/strict';
import {combinations,matchupFromSignals,createPreviewModel,leadWeights,openingScenarios} from '../src/engine/opponent-preview.mjs';
const rivals=Array.from({length:6},(_,i)=>({name:`Fixture ${i}`,type1:i<2?'Ground':'Water'}));
const ctx={rawGames:0,effectiveGames:0,currentGames:0,season:'S',knowledge:'K'};
const model=createPreviewModel({canonicalOpponentId:x=>x,adaptiveKnowledgeFor:()=>null,opponentQuartetCoherence:()=>({score:0}),opponentBringEvidence:()=>({p:2/3}),opponentPairBringEvidence:()=>({p:.4,seen:0}),opponentMatchupBringFit:()=>0,m4PairMotif:()=>({score:0,reasons:[],A:{},B:{}}),m4OpponentPairLeadPropensity:()=>({preview:1/15,givenTogether:1/6,reliability:0,hits:0}),m4OpponentLeadPropensity:()=>({preview:1/3,givenBrought:.5,reliability:0,hits:0}),opponentLeadEvidence:()=>({p:1/15})});
test('six slots generate 15 quartets and 15 pairs in stable order',()=>{
 assert.equal(combinations(rivals,4).length,15);assert.equal(combinations(rivals,2).length,15);
 assert.deepEqual(combinations([1,2,3],2),[[1,2],[1,3],[2,3]]);assert.deepEqual(combinations([],0),[[]]);assert.deepEqual(combinations([1],2),[]);assert.throws(()=>combinations([], -1));
});
test('matchup combines manual and detected evidence without duplicate signals',()=>{
 const m=matchupFromSignals({rivals,manualThreats:['Rain'],autoKnowledge:true,detected:{signals:['Rain','Tailwind','Daño especial'],fast:4}});
 assert.deepEqual(m.threats,['Rain','Tailwind','Daño especial']);assert.equal(m.speedPressure,4.95);assert.equal(m.groundPressure,true);assert.equal(m.weatherOffense,true);assert.equal(m.specialPressure,true);
 const off=matchupFromSignals({rivals,manualThreats:[],autoKnowledge:false,detected:{signals:['Rain'],fast:4}});assert.equal(off.weather,'');assert.ok(Math.abs(off.speedPressure-1.95)<1e-12); // legacy retains detected fast count
});
test('cold preview retains uncertainty and full normalized marginals',()=>{
 const bring=model.bringModel(rivals,ctx);assert.equal(bring.quartets.length,5);assert.equal(bring.ambiguous,true);assert.equal(bring.score,28);
 assert.equal(bring.monMap.size,6);assert.ok(Math.abs([...bring.monMap.values()].reduce((a,m)=>a+m.normalizedWeight,0)-1)<1e-12);
 const pairs=model.allLeadPairs(rivals,bring);assert.equal(pairs.length,15);const weighted=leadWeights(pairs,bring);assert.equal(weighted.length,6);assert.ok(weighted[0].coveredMass<100);assert.ok(Math.abs(weighted.reduce((a,x)=>a+x.weight,0)-100)<1e-10);
 assert.equal(openingScenarios(weighted,bring).length,3);
});
test('concentrated distribution and uncertainty choose scenario depth; empty preview safe',()=>{
 const rows=Array.from({length:15},(_,i)=>({score:i===0?1000:0,pair:[i]}));const bring={ambiguous:false,score:80};const weights=leadWeights(rows,bring);
 assert.equal(weights.length,4);assert.equal(openingScenarios(weights,bring).length,2);assert.equal(openingScenarios(weights,{...bring,ambiguous:true}).length,3);
 assert.deepEqual(leadWeights([],bring),[]);assert.deepEqual(openingScenarios([],bring),[]);assert.equal(model.bringModel([],ctx).quartets.length,0);
});
