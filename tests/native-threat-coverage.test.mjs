import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {opponentThreatCoverage,expandedThreatHypotheses,auditThreatPlans,searchThreatCandidate,resolvedModeOutcomes,mixedThreatHypotheses,auditPreviewFinalists,trainingShadowGate,searchCommonOpenings,resolveRivalEntryModes,trainingPreviewGate,auditPreviewFinalistsParallel,evaluatePreviewFitTask} from '../src/engine/native-threat-coverage.mjs';
import {initializeBoard,simulateTurn,createDamageOracle} from '../src/engine/native-turn.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
function setup(){
 const {catalog,draft}=tacticalFixture(),sample=catalog.moves.find(m=>m.id==='protect');
 for(const id of ['reflect','lightscreen','wideguard','quickguard','ragepowder','followme','raindance','grassyterrain']){
  catalog.moves.push({...sample,id,name:id});for(const s of catalog.species)s.learnset.push(id);
 }
 const k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name);return {k,draft,names};
}
test('possible control omitted by old profiles becomes explicit one-move stress, without dropping baseline',()=>{
 const {k,names}=setup(),coverage=opponentThreatCoverage(k,names),h=expandedThreatHypotheses(k,names,[1,2]);
 assert.ok(coverage.missing>0);assert.ok(h.added.length>0);assert.equal(h.added.length%6,0);
 assert.ok(h.added.length+h.baseline.length<=96);assert.ok(h.rows.some(r=>r.remaining.length<r.missing.length));
 assert.equal(h.probabilities,null);assert.ok(h.added.every(s=>s.pair.every(m=>m.moves.length===4)));
 for(const x of h.added){const a=x.assumptions[0];assert.equal(x.pair.find(m=>m.slot===a.slot).moves.filter(m=>m.id===a.addedMove).length,1);}
});
test('supplied builds are never expanded with possible moves; strict board bound',()=>{
 const {k,names,draft}=setup(),h=expandedThreatHypotheses(k,names,[1,2],{rivalDraft:draft});
 assert.equal(h.added.length,0);assert.equal(h.rows.reduce((n,r)=>n+r.missing.length,0),0);
 assert.throws(()=>expandedThreatHypotheses(k,names,[1,2],{maxBoards:6}),/Baseline exceeds/);
});
test('fixed plans compared on common stress hypotheses; no selection or input mutation',()=>{
 const {k,draft,names}=setup(),p=[{actor:'o1',kind:'damage',move:'hit',target:'r3'},{actor:'o2',kind:'damage',move:'hit',target:'r3'}];
 // Reveal slots 3/4, targets stable regardless of field position.
 const args=[k,draft,names,[3,4],{bring:[1,2,3,4],lead:[1,2],mega:null},[p]];
 const before=JSON.stringify([draft,names,p]),r=auditThreatPlans(...args,{maxBoards:24,responseCap:4});
 assert.ok(r.baseline.plans[0].branches>0);assert.ok(r.additional.plans[0].branches>0);assert.equal(r.rankingActive,false);
 assert.equal(JSON.stringify([draft,names,p]),before);
});

test('shadow candidate withholds complete variant families before selection',()=>{
 const {k,draft,names}=setup(),p=[{actor:'o1',kind:'damage',move:'hit',target:'r3'},{actor:'o2',kind:'damage',move:'hit',target:'r3'}];
 const selection={bring:[1,2,3,4],lead:[1,2],mega:null},before=JSON.stringify({draft,names,p,selection});
 const r=searchThreatCandidate(k,draft,names,[3,4],selection,p,{maxBoards:36,responseCap:4});
 assert.equal(r.status,'conditional-comparison');
 assert.equal(r.rankingActive,false);assert.equal(r.selectionUsedHoldout,false);assert.equal(r.automaticPromotion,false);
 assert.ok(r.verdict);for(const [key,g] of Object.entries(r.groups))assert.equal(r.deltas[key].worst,g.plans[1].worst-g.plans[0].worst);
 assert.equal(r.continuation.selectionUsed,false);assert.ok(r.continuation.cases.length>=1&&r.continuation.cases.length<=2);
 for(const c of r.continuation.cases){assert.ok(r.partition.held.includes(c.scenario));assert.equal(c.plans.length,2);assert.ok(c.plans.every(p=>p.t1Score!==null));if(r.samePlan)assert.equal(c.delta,0);}
 assert.ok(r.partition.heldFamilies.length&&r.partition.fitFamilies.length);
 assert.ok(r.partition.heldFamilies.every(x=>!r.partition.fitFamilies.includes(x)));
 assert.equal(r.partition.held.length,6*r.partition.heldFamilies.length);
 assert.equal(r.partition.fit.length,6*r.partition.fitFamilies.length);
 assert.ok(r.groups.held.plans.every(p=>p.branches>0));
 assert.equal(JSON.stringify({draft,names,p,selection}),before);
 const known=searchThreatCandidate(k,draft,names,[3,4],selection,p,{rivalDraft:draft});
 assert.equal(known.status,'insufficient-variant-families');assert.equal(known.candidate,null);
});

test('tight threat budget reaches both rival slots rather than exhausting the first',()=>{
 const {k,names}=setup(),base=expandedThreatHypotheses(k,names,[1,2],{maxBoards:96}).baseline.length;
 const h=expandedThreatHypotheses(k,names,[1,2],{maxBoards:base+12});
 assert.ok(h.rows.every(r=>r.missing.length>0));
 assert.deepEqual(h.rows.map(r=>r.addedFamilies),[1,1]);
 assert.equal(h.added.length,12);assert.equal(h.baseline.length,base);
});
test('mode outcomes distinguish cancelled setup, actual board and shared TR toggles',()=>{
 const {k,draft}=setup(),r=k.decisionRoster(draft),b=initializeBoard(r.slice(0,2),r.slice(2,4)),o=createDamageOracle();
 const actions=[{actor:'o1',kind:'damage',move:'fakeout',target:'r3'},{actor:'r3',kind:'tailwind',move:'tailwind',target:null}];
 const denied=resolvedModeOutcomes(b,actions,simulateTurn(b,actions,o));
 assert.deepEqual(denied,[{side:'rival',kind:'tailwind',acted:false,cancelled:true,endActive:false,actorSurvives:true}]);
 const alone=actions.slice(1),success=resolvedModeOutcomes(b,alone,simulateTurn(b,alone,o));
 assert.equal(success[0].acted,true);assert.equal(success[0].endActive,true);
 const room=[{actor:'o2',kind:'trickroom',move:'trickroom',target:null},{actor:'r4',kind:'trickroom',move:'trickroom',target:null}];
 const rr=resolvedModeOutcomes(b,room,simulateTurn(b,room,o));
 assert.equal(rr.length,2);assert.ok(rr.every(x=>x.acted&&!x.endActive));
});

function mixedFixture(){
 const {catalog,draft}=tacticalFixture(),sample=catalog.moves.find(m=>m.id==='hit');
 for(const type of ['Ground','Ice','Ghost','Fighting','Fire','Electric','Grass']){const id=type.toLowerCase()+'hit';catalog.moves.push({...sample,id,name:id,type});for(const s of catalog.species)s.learnset.push(id);}
 for(const id of ['levitate','intimidate','prankster','drought'])catalog.abilities.push({id,name:id,nonstandard:null,explicitBan:false});
 catalog.species.slice(0,6).forEach(s=>s.abilities.push('levitate','intimidate','prankster','drought'));
 for(const id of ['focussash','choicescarf','choiceband','choicespecs','assaultvest','airballoon'])catalog.items.push({id,name:id,nonstandard:null,explicitBan:false,megaStone:{}});
 const k=createNativeCatalog(catalog);return {k,draft,names:draft.members.map(m=>m.name)};
}
test('mixed coverage expands offense, ability and items independently under same cap',()=>{
 const {k,draft,names}=mixedFixture(),defenders=k.decisionRoster(draft).slice(0,4);
 const h=mixedThreatHypotheses(k,names,[3,4],defenders),old=expandedThreatHypotheses(k,names,[3,4]);
 assert.deepEqual(h.baseline,old.baseline);assert.ok(h.added.length+h.baseline.length<=96);
 const axes=new Set(h.added.map(s=>s.assumptions[0].axis));
 for(const axis of ['offense','ability','item'])assert.ok(axes.has(axis),axis);
 const base=h.baseline.find(s=>s.id.includes('|1|base'));
 for(const s of h.added){
  const a=s.assumptions[0],changed=s.pair.find(m=>m.slot===a.slot),original=base.pair.find(m=>m.slot===a.slot);
  assert.equal(changed.moves.length,4);
  assert.equal(Number(changed.ability!==original.ability)+Number(changed.item!==original.item)+Number(changed.moves.map(x=>x.id).join()!==original.moves.map(x=>x.id).join()),1);
  assert.deepEqual(s.pair.find(m=>m.slot!==a.slot),base.pair.find(m=>m.slot!==a.slot));
 }
 assert.ok(h.rows.every(r=>r.axes.offense.remaining.length<r.axes.offense.missing.length));
 const known=mixedThreatHypotheses(k,names,[3,4],defenders,{rivalDraft:draft});
 assert.equal(known.added.length,0);
 assert.ok(known.rows.every(r=>Object.values(r.axes).every(a=>a.missing.length===0)));
});
test('mixed audit does not rewrite locked selection or infer a rival build',()=>{
 const {k,draft,names}=mixedFixture(),selection={bring:[1,2,3,4],lead:[1,2],mega:null},p=[{actor:'o1',kind:'damage',move:'hit',target:'r3'},{actor:'o2',kind:'damage',move:'hit',target:'r3'}],before=JSON.stringify([draft,names,selection,p]);
 const r=auditThreatPlans(k,draft,names,[3,4],selection,[p],{variantMode:'mixed',responseCap:4});
 assert.equal(r.scope,'mixed-factor-coverage-stress-v1');assert.equal(r.rankingActive,false);
 assert.ok(r.additional.plans[0].branches>0);assert.equal(JSON.stringify([draft,names,selection,p]),before);
});

test('prior evidence prioritizes repeated exact observations, never other-season/attempted labels',()=>{
 const {k,draft,names}=mixedFixture(),defenders=k.decisionRoster(draft).slice(0,4);
 const base=mixedThreatHypotheses(k,names,[3,4],defenders),known=new Set(base.baseline.flatMap(s=>s.pair.filter(m=>m.slot===3).flatMap(m=>m.moves.map(x=>x.id))));
 const move=k.previewFacts(names)[2].moves.find(m=>m.id.endsWith('hit')&&!known.has(m.id));assert.ok(move);
 const context={previewId:'id',previewSha256:'hash',cutoff:'2026-12-11T00:00:00Z',season:'M-9',regulation:'M-D',catalogSha256:'cat'};
 const prior={...context,scope:'prior-finalized-opponent-observations-v1',rankingActive:false,probabilities:null,rows:names.map((name,i)=>({name,sameSeason:{previews:4,moves:{labels:i===2?[{label:move.name,sessions:2},{label:'Unknown move',sessions:3}]:[]},attemptedMoves:{labels:[{label:'fakeout',sessions:4}]},items:{labels:[]},abilities:{labels:[]}},otherSeason:{moves:{labels:[{label:'taunt',sessions:20}]}}}))};
 const h=mixedThreatHypotheses(k,names,[3,4],defenders,{prior,priorContext:context,maxBoards:base.baseline.length+6});
 assert.equal(h.added.length,6);const a=h.added[0].assumptions[0];assert.equal(a.axis,'observed');assert.equal(a.addedMove,move.id);assert.equal(a.priorSessions,2);
 assert.equal(h.rows[0].observed.ignored.length,1);assert.equal(h.prior.cutoff,context.cutoff);
 assert.throws(()=>mixedThreatHypotheses(k,names,[3,4],defenders,{prior:{...prior,cutoff:'later'},priorContext:context}),/locked preview/);
 const supplied=mixedThreatHypotheses(k,names,[3,4],defenders,{prior,priorContext:context,rivalDraft:draft});
 assert.equal(supplied.added.length,0);assert.equal(supplied.prior.used,false);
 const empty={...prior,rows:prior.rows.map(r=>({...r,sameSeason:{...r.sameSeason,moves:{labels:[]}}}))};
 const without=mixedThreatHypotheses(k,names,[3,4],defenders,{prior:empty,priorContext:context});
 assert.deepEqual(without.added,base.added);assert.equal(without.prior.used,false);
});

test('preview challenger compares common 15 pair universes and never selects on withheld variants',()=>{
 const {k,draft,names}=mixedFixture(),a={rank:1,bring:[1,2,3,4],lead:[1,2],mega:null},b={rank:2,bring:[1,2,3,5],lead:[1,2],mega:null},preview={revision:'native-decision-m23-v1',top:a,ranking:[a,b]},before=JSON.stringify([draft,names,preview]);
 const r=auditPreviewFinalists(k,draft,names,preview,{maxFinalists:2,maxFamilies:2,responseCap:2});
 assert.equal(r.partition.length,15);assert.equal(r.rows.length,2);assert.equal(r.automaticPromotion,false);assert.equal(r.selectionUsedHoldout,false);
 for(const u of r.partition){assert.ok(u.heldFamilies.every(id=>!u.fitFamilies.includes(id)));assert.equal(u.held.length,6*u.heldFamilies.length);}
 for(const row of r.rows){assert.equal(row.reads.length,15);for(const read of row.reads){const u=r.partition.find(x=>x.pair.join()===read.pair.join());if(read.fit)assert.equal(read.fit.hypotheses,u.baseline.length+u.fit.length);}}
 assert.equal(JSON.stringify([draft,names,preview]),before);
});

test('training gate rejects worst-only tradeoffs before reserved evaluation',()=>{
 const a=[{actor:'o1',kind:'damage',move:'hit',target:'r3'}],b=[{actor:'o1',kind:'damage',move:'wave',target:null}];
 const group=(w,m,unsupported=0)=>({hypotheses:12,covered:12,plans:[{worst:0,mean:1,unsupported:0,branches:48},{worst:w,mean:m,unsupported,branches:48}]});
 assert.equal(trainingShadowGate(a,b,group(.06,-.1),group(.01,-.14)).reason,'training-regression');
 assert.equal(trainingShadowGate(a,b,group(.06,1),group(.01,1)).selected,'candidate');
 assert.equal(trainingShadowGate(a,b,group(0,2),group(0,2)).reason,'no-worst-improvement');
 assert.equal(trainingShadowGate(a,b,group(.1,2),group(.1,2,1)).reason,'incomplete-training-coverage');
 assert.equal(trainingShadowGate(a,a,group(0,1),group(0,1)).selected,'original');
});

test('common-plan search intersects target availability across hidden entry ability variants',()=>{
 const {k,draft}=setup(),r=k.decisionRoster(draft);
 const own=r.slice(0,2),host={...r[2],num:977},passenger={...r[3],num:978},options={ownReserve:r.slice(2,4),rivalReserve:r.slice(4,6)};
 const a=initializeBoard(own,[host,passenger],null,null,options),b=initializeBoard(own,[host,{...passenger,ability:'commander'}],null,null,options);
 assert.equal(b.actors.find(x=>x.id==='r4').swallowedBy,'r3');
 const boards=[{id:'plain',board:a},{id:'mode',board:b}],before=JSON.stringify(boards);
 const s=searchCommonOpenings(boards,{ownCap:8,responseCap:4});
 assert.equal(s.status,'conditional-comparison');assert.ok(s.candidate);
 assert.ok(s.scope.commonActions.every(x=>x.common<x.maxAvailable));
 assert.ok(s.candidate.plan.every(x=>x.target!=='r4'));
 assert.equal(s.candidate.unsupported,0);assert.equal(JSON.stringify(boards),before);
 const absent=searchCommonOpenings([...boards,{id:'unknown',board:null}]);
 assert.equal(absent.candidate,null);assert.deepEqual(absent.scope.excluded,[{id:'unknown',reason:'unresolved-board'}]);
});
test('disjoint own action availability abstains rather than inventing unavailable action',()=>{
 const {k,draft}=setup(),r=k.decisionRoster(draft),a=initializeBoard(r.slice(0,2),r.slice(2,4)),b=structuredClone(a);
 b.actors.find(x=>x.id==='o1').blocked=true;
 const result=searchCommonOpenings([{id:'a',board:a},{id:'b',board:b}]);
 assert.equal(result.status,'no-common-action');assert.equal(result.candidate,null);assert.equal(result.scope.commonActions[0].common,0);
});

test('entry-blocked Mega hypotheses are explicitly repaired using available base abilities',()=>{
 const {k,draft}=setup(),r=k.decisionRoster(draft),host={...r[2],num:977},passenger={...r[3],num:978,ability:'commander',item:'stone',mega:{id:'syntheticmega',name:'Mega',stats:r[3].stats,types:r[3].types,ability:'specialorder'}};
 const pair=[host,passenger],s={id:'mega-mode',leadSlots:[3,4],pair,mega:4,assumptions:[],reservePool:r.slice(4,6)},initial={scenarios:[s],coverage:{scenarioCount:1}};
 const facts=[{slot:4,abilities:[{id:'commander'},{id:'stormdrain'}]}],before=JSON.stringify(initial);
 assert.equal(initializeBoard(r.slice(0,2),pair,null,4),null);
 const repaired=resolveRivalEntryModes(initial,facts,r.slice(0,4));
 assert.equal(repaired.scenarios.length,1);assert.equal(repaired.scenarios[0].mega,4);
 assert.equal(repaired.scenarios[0].pair[1].ability,'stormdrain');assert.ok(initializeBoard(r.slice(0,2),repaired.scenarios[0].pair,null,4));
 assert.equal(repaired.entryFeasibility.adjustments[0].original,'mega-mode');assert.equal(JSON.stringify(initial),before);
 const supplied=resolveRivalEntryModes(initial,facts,r.slice(0,4),{supplied:true});
 assert.equal(supplied.scenarios[0].mega,null);assert.deepEqual(supplied.scenarios[0].pair,pair);assert.equal(supplied.entryFeasibility.adjustments[0].supplied,true);
 assert.ok(initializeBoard(r.slice(0,2),supplied.scenarios[0].pair));
 const duplicate=resolveRivalEntryModes({...initial,scenarios:[{...s,id:'existing-base',mega:null},s]},facts,r.slice(0,4),{supplied:true});
 assert.equal(duplicate.scenarios.length,1);assert.equal(duplicate.entryFeasibility.adjustments[0].replacement,'existing-base');
});

test('preview proposal requires complete fit coverage and aggregate nonregression before held',()=>{
 const row=(rank,worst,meanPairWorst,complete=true)=>({rank,worst,meanPairWorst,complete,reads:Array.from({length:15},()=>({complete}))});
 const a=row(1,-2,-.8),b=row(2,-1.5,-.4);
 assert.equal(trainingPreviewGate(a,b).selectedRank,2);
 assert.equal(trainingPreviewGate(a,row(2,-1.5,-1)).reason,'training-regression');
 assert.equal(trainingPreviewGate(a,row(2,-2,-.4)).reason,'no-worst-improvement');
 assert.equal(trainingPreviewGate(a,row(2,-1.5,-.4,false)).reason,'incomplete-training-coverage');
 assert.equal(trainingPreviewGate(a,null).selectedRank,1);
 const before=JSON.stringify([a,b]),r=trainingPreviewGate(a,b);assert.equal(r.selectionUsedHoldout,false);assert.equal(JSON.stringify([a,b]),before);
});

test('common search response reuse and threat memoization preserve all results',()=>{
 const {k,draft}=setup(),r=k.decisionRoster(draft),own=r.slice(0,2),options={ownReserve:r.slice(2,4),rivalReserve:r.slice(4,6)};
 const boards=[{id:'one',board:initializeBoard(own,r.slice(2,4),null,null,options)},{id:'two',board:initializeBoard(own,r.slice(2,4).map(x=>({...x,ability:'intimidate'})),null,null,options)}];
 assert.deepEqual(searchCommonOpenings(boards,{ownCap:8,responseCap:6}),searchCommonOpenings(boards,{ownCap:8,responseCap:6,reference:true}));
 const names=draft.members.map(m=>m.name),a={rank:1,bring:[1,2,3,4],lead:[1,2],mega:null},b={rank:2,bring:[1,2,3,5],lead:[1,2],mega:null},preview={revision:'native-decision-m23-v1',top:a,ranking:[a,b]};
 const opts={maxFinalists:2,maxFamilies:2,responseCap:2};
 assert.deepEqual(auditPreviewFinalists(k,draft,names,preview,opts),auditPreviewFinalists(k,draft,names,preview,{...opts,reference:true}));
});

test('mixed fit parallel assembly preserves full audit and keeps held boards out of workers',async()=>{
 const {k,draft}=setup(),names=draft.members.map(m=>m.name),a={rank:1,bring:[1,2,3,4],lead:[1,2],mega:null},b={rank:2,bring:[1,2,3,5],lead:[1,2],mega:null},preview={revision:'native-decision-m23-v1',top:a,ranking:[a,b]};
 const options={maxFinalists:2,maxFamilies:2,responseCap:2},expected=auditPreviewFinalists(k,draft,names,preview,options),held=new Set(expected.partition.flatMap(x=>x.held)),progress=[];
 const execute=async(tasks,done)=>{
  assert.equal(tasks.length,15);
  assert.ok(tasks.every(t=>!Object.hasOwn(t,'held')&&t.train.every(s=>!held.has(s.id))));
  const out=[];
  for(const task of [...tasks].reverse()){const v=evaluatePreviewFitTask(structuredClone(task));out[task.index]=v;done(v);}
  return out;
 };
 const actual=await auditPreviewFinalistsParallel(k,draft,names,preview,execute,{...options,onProgress:x=>progress.push(x)});
 assert.deepEqual(actual,expected);assert.equal(progress.at(-1).completed,30);
 await assert.rejects(auditPreviewFinalistsParallel(k,draft,names,preview,async()=>[],options),/Incomplete mixed/);
 await assert.rejects(auditPreviewFinalistsParallel(k,draft,names,preview,async(tasks,done)=>(await execute(tasks,done)).reverse(),options),/Invalid mixed task result/);
});

test('preview shared universe matches regeneration and does not retain input across calls',()=>{
 const {k,draft}=setup(),names=draft.members.map(m=>m.name),a={rank:1,bring:[1,2,3,4],lead:[1,2],mega:null},b={rank:2,bring:[1,2,3,5],lead:[1,2],mega:null},preview={revision:'native-decision-m23-v1',top:a,ranking:[a,b]};
 const options={maxFinalists:2,maxFamilies:2,responseCap:2},before=JSON.stringify(draft);
 const unknown=auditPreviewFinalists(k,draft,names,preview,options);
 const supplied=auditPreviewFinalists(k,draft,names,preview,{...options,rivalDraft:draft});
 assert.deepEqual(supplied,auditPreviewFinalists(k,draft,names,preview,{...options,rivalDraft:draft,reference:true}));
 assert.ok(supplied.partition.every(p=>!p.fit.length&&!p.held.length));
 assert.deepEqual(unknown,auditPreviewFinalists(k,draft,names,preview,options));
 assert.equal(JSON.stringify(draft),before);
});
