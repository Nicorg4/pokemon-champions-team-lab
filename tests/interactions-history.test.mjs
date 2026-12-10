import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInteractionAnalyzer} from '../src/engine/interactions.mjs';
import {createBattleContext,historyBeforeDecision} from '../src/engine/battle-context.mjs';
import {buildOpponentHistoryIndex,contextWeight} from '../src/engine/opponent-history.mjs';
const analyzer=createInteractionAnalyzer({hydratedOwnMove:m=>m,abilityKnowledge:a=>a==='Fixture Absorb'?{tags:['electric-immunity','spa-boost']}:null,eff:(type,defs)=>type==='Ground'&&defs.includes('Flying')?0:1,ownSpeedModel:m=>({exactSpeed:m.speed}),speedPairProbability:()=>.5,canonicalItemName:x=>x,normalizePokemonName:x=>String(x||'').toLowerCase(),ownBattleAbility:m=>m.ability,profileFor:m=>({capabilities:m.caps||{}})});
const mon=(name,extra={})=>({name,moves:[],types:[],speed:100,...extra});
const moves=(...names)=>names.map(name=>({name}));
test('terrain, screen, fake out, helping hand and pivot relationships use mechanics not names',()=>{
 const source=mon('A',{ability:'Grassy Surge',moves:moves('Light Screen','Fake Out','Helping Hand','Parting Shot')});
 const user=mon('B',{item:'Grassy Seed',moves:moves('Grassy Glide','Steel Roller','Swords Dance'),caps:{'physical-offense':{score:70},'intimidate':{score:55}}});
 const r=analyzer.teamInteractionAnalysis([source,user]);
 assert.deepEqual(r.portableInteractions.map(x=>x.kind),['terrain→seed','terrain→priority','terrain→consumer','fakeout→setup','screen→setup','helping-hand→burst','pivot→reentry']);
 assert.equal(r.selectionScore,14.5);
 assert.equal(analyzer.pairInteractionAnalysis([source,user]).score,12.75);
 const renamed=analyzer.teamInteractionAnalysis([{...source,name:'X'},{...user,name:'Y'}]);
 assert.equal(renamed.selectionScore,r.selectionScore);
 assert.deepEqual(renamed.records.map(x=>x.kind),r.records.map(x=>x.kind));
 assert.ok(!analyzer.portableInteractions([{...source,ability:'Other'},user]).some(x=>x.kind.startsWith('terrain')));
});
test('ally immunity, beneficial proc and ordering preserve legacy scores',()=>{
 const source=mon('A',{types:['Electric'],speed:120,moves:[{name:'Fixture Spread',power:90,type:'Electric',target:'all-adjacent'}]});
 const ally=mon('B',{ability:'Fixture Absorb',tags:['special']});
 const r=analyzer.allySpreadInteractions([source,ally]);
 assert.equal(r.length,1);assert.equal(r[0].score,18);assert.equal(r[0].attackerFirst,true);
 assert.equal(analyzer.allySpreadInteractions([{...source,speed:80},ally])[0].score,15);
 assert.equal(analyzer.allySpreadInteractions([source,{...ally,ability:'Other'}]).length,0);
 const ground=mon('G',{moves:[{name:'Fixture Quake',power:90,type:'Ground',target:'all-other'}]});
 assert.equal(analyzer.allySpreadInteractions([ground,mon('F',{types:['Flying']})])[0].kind,'safe-spread');
 assert.equal(analyzer.allySpreadInteractions([ground,mon('F',{item:'Air Balloon'})])[0].reason,'Air Balloon (intact)');
});
const context=createBattleContext({gameVersion:'fixture',regulation:'fixture',season:'S2',knowledgeRevision:'K2',decisionTimestamp:'2026-01-03T00:00:00Z'});
const log=(time,extra={})=>({createdAt:time,season:'S2',knowledgeVersion:'K2',previewRivals:[{name:'A'},{name:'B'},{name:'C'}],rivals:[{name:'A'},{name:'B'}],rivalLead:['A','B'],...extra});
const ports={availableAt:l=>l.createdAt,isEligible:l=>!l.invalid,leadSlotId:x=>String(x||'').toLowerCase()};
test('decision context requires explicit fields and unambiguous timestamp',()=>{
 assert.ok(Object.isFrozen(context));assert.equal(context.decisionMs,Date.parse(context.decisionTimestamp));
 assert.throws(()=>createBattleContext({...context,decisionTimestamp:'2026-01-03'}),/timestamp/);
 assert.throws(()=>createBattleContext({...context,regulation:''}),/regulation/);
 assert.throws(()=>createBattleContext({...context,decisionTimestamp:'2026-01-03T00:00:00'}),/timestamp/);
});
test('exclude future, equal, unknown and ineligible observations before indexing',()=>{
 const past=log('2026-01-01T00:00:00Z');
 const logs=[past,log(context.decisionTimestamp),log('2026-01-04T00:00:00Z'),log('2026-01-01'),log(null),log('2026-01-02T00:00:00Z',{invalid:true})];
 assert.deepEqual(historyBeforeDecision(logs,context,ports),{accepted:[past],excluded:{unverifiedTime:2,atOrAfterDecision:2,ineligible:1}});
 const a=buildOpponentHistoryIndex([past],context,ports),b=buildOpponentHistoryIndex(logs,context,ports);
 assert.deepEqual(a.mons,b.mons);assert.deepEqual(a.pairs,b.pairs);assert.equal(a.effectiveLogs,b.effectiveLogs);
 assert.equal(b.mons.get('c').bringHits,0);assert.equal(b.pairs.get('a|b').leadHits,b.effectiveLogs);
 assert.equal(b.logs,1);
});
test('RR2.5 context weighting and independent rebuilds',()=>{
 const prior=log(0,{season:'S1',knowledgeVersion:'K1'}),current=log(1);
 assert.equal(contextWeight(current,0,30,context),1.35);
 assert.equal(contextWeight(prior,0,30,context),.18);
 const a=buildOpponentHistoryIndex([current,prior],context,ports);
 assert.equal(a.currentContextGames,1);assert.equal(a.logs,2);
 const b=buildOpponentHistoryIndex([prior],context,ports);
 assert.equal(b.currentContextGames,0);assert.equal(b.logs,1);assert.equal(a.logs,2);
 assert.equal(buildOpponentHistoryIndex([],context,ports).mons.size,0);
});
