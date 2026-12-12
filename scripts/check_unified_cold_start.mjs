// Source-validated fixtures for full default M23 policy; no private teams.
// Public authored teams only; no legacy knowledge/history or private builds.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createNodeLeadPool} from './native-lead-pool.mjs';
import {openSource,projectCatalog,validateDraft} from './showdown-source.mjs';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {moveCapability} from '../src/engine/native-capabilities.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
import {searchThreatCandidate,auditPreviewFinalists} from '../src/engine/native-threat-coverage.mjs';
import {integratePreview,integratePreviewParallel,adaptIntegrated,INTEGRATED_DECISION_REVISION} from '../src/engine/native-integrated.mjs';
const source=openSource(process.argv[2]),catalog=projectCatalog(source),knowledge=createNativeCatalog(catalog);
const items=['Sitrus Berry','Leftovers','Choice Scarf','Life Orb','Focus Sash','Rocky Helmet'];
const rosters=[
 ['Venusaur','Charizard','Blastoise','Beedrill','Pidgeot','Arbok'],
 ['Rillaboom','Dragapult','Incineroar','Dondozo','Tatsugiri','Garchomp'],
 ['Lucario','Regieleki','Regidrago','Regigigas','Blastoise','Pidgeot'],
 ['Charizard','Venusaur','Rillaboom','Incineroar','Garchomp','Lucario'],
 ['Dondozo','Tatsugiri','Regidrago','Arbok','Blastoise','Regigigas'],
 ['Dragapult','Regieleki','Beedrill','Pidgeot','Lucario','Garchomp'],
 ['Incineroar','Arbok','Rillaboom','Blastoise','Venusaur','Regidrago'],
 ['Regigigas','Dondozo','Tatsugiri','Charizard','Lucario','Dragapult'],
 ['Garchomp','Pidgeot','Regieleki','Venusaur','Blastoise','Regidrago'],
 ['Beedrill','Lucario','Incineroar','Dragapult','Rillaboom','Dondozo']
];
function build(names,index){
 return {name:'Cold-start '+(index+1),members:names.map((name,i)=>{
  const f=knowledge.getOptions(name);assert.ok(f&&f.abilities.length,name);
  const supported=f.moves.map(moveCapability).filter(m=>m.supported);
  const attacks=supported.filter(m=>m.kind==='damage').sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
  const control=supported.filter(m=>m.kind!=='damage'||m.firstOnly);
  const preference=['trickroom','tailwind','fakeout','protect','taunt','helpinghand','reflect','lightscreen','followme','ragepowder','swordsdance','calmmind'];
  control.sort((a,b)=>{const rank=m=>{const j=preference.indexOf(m.id);return j<0?999:(j+index)%preference.length};return rank(a)-rank(b)||a.id.localeCompare(b.id)});
  const chosen=[...new Map([...attacks.slice(0,2),...control.slice(0,2),...attacks,...supported,...f.moves].map(m=>[m.id,m])).values()].slice(0,4);
  assert.ok(chosen.length===4&&chosen.some(m=>moveCapability(m).kind==='damage'),name+' unsupported');
  const physical=f.species.baseStats.Atk>=f.species.baseStats.SpA,slow=index%3===1;
  const ability=f.abilities.find(a=>['commander','grassysurge','drought','intimidate','slowstart','transistor','dragonsmaw'].includes(a.id))??f.abilities[0];
  return {name:f.species.name,item:items[i],ability:ability.name,nature:physical?(slow?'Brave':'Jolly'):(slow?'Quiet':'Timid'),
   megaForm:'',megaAbility:'',points:{HP:slow?32:2,Atk:physical?32:0,Def:slow?2:0,SpA:physical?0:32,SpD:0,Spe:slow?0:32},moves:chosen.map(m=>m.name)};
 })};
}

const cases=[
 {team:0,opponent:1,megas:2,known:false},
 {team:1,opponent:2,megas:0,known:false},
 {team:2,opponent:3,megas:1,known:true}
];
const rows=[];
function addMegas(draft,count){
 let added=0;
 for(const m of draft.members){
  if(added===count)break;
  const f=knowledge.getOptions(m.name),g=f.megas.find(x=>!draft.members.some(y=>y.item===x.item.name));
  if(!g)continue;
  m.item=g.item.name;m.megaForm=g.form.name;m.megaAbility=g.abilities[0].name;added++;
 }
 assert.equal(added,count,'fixture must contain requested Mega candidates');
}
for(const c of cases){
 const draft=build(rosters[c.team],c.team);addMegas(draft,c.megas);
 const check=validateDraft(source,draft);assert.equal(check.sourceValidation,'pass',JSON.stringify(check.errors));
 const rivals=rosters[c.opponent],rivalDraft=c.known?build(rivals,c.opponent):null;
 if(rivalDraft)assert.equal(validateDraft(source,rivalDraft).sourceValidation,'pass');
 const start=performance.now(),d=createNativeDecision(knowledge,draft,rivals,{rivalDraft,keyMode:'compact'}),p=d.analyzeUnified(),elapsed=performance.now()-start;
 const directStart=performance.now(),options={rivalDraft,keyMode:'compact',pressureMode:'direct'};
 const directSession=createNativeDecision(knowledge,draft,rivals,options),direct=directSession.analyzeUnified(),directMs=performance.now()-directStart;
 assert.deepEqual(direct,p);
 const parallelRows=[];
 for(const count of (c.team===0?[2,4]:[2])){
  const pt=performance.now(),session=createNativeDecision(knowledge,draft,rivals,options),pool=createNodeLeadPool({catalog,draft,rivals,options},count);
  let candidate;try{candidate=await session.analyzeUnifiedParallel(pool.execute);}finally{await pool.close();}
  const ms=performance.now()-pt;assert.deepEqual(candidate,p);
  parallelRows.push({workers:count,ms:Math.round(ms),session});
 }
 const b=d.analyze(),snapshot=JSON.stringify(p);
 assert.equal(p.revision,'native-decision-m23-v1');assert.equal(p.ranking.length,15);
 assert.ok(p.top?.reads.length===15&&p.top.coverage>=.5);
 assert.equal(p.scope.probabilities,null);assert.equal(p.metrics.reusedModes,1);
 const ownMegaCount=p.top.bring.filter(slot=>draft.members[slot-1].megaForm).length;
 assert.equal(p.scope.leadModes,6+3*ownMegaCount);
 const previewStart=performance.now(),previewAudit=auditPreviewFinalists(knowledge,draft,rivals,p,{rivalDraft}),previewAuditMs=Math.round(performance.now()-previewStart);
 assert.equal(JSON.stringify(p),snapshot);assert.equal(previewAudit.automaticPromotion,false);assert.equal(previewAudit.selectionUsedHoldout,false);assert.equal(previewAudit.partition.length,15);
 assert.equal(previewAudit.proposal.selectionUsedHoldout,false);
 if(c.known){assert.ok(previewAudit.partition.every(u=>!u.fit.length&&!u.held.length));assert.ok(!previewAudit.held?.complete);}
 const previewComparison={ms:previewAuditMs,status:previewAudit.status,verdict:previewAudit.verdict??null,selectedRank:previewAudit.selectedRank,proposal:previewAudit.proposal,
  completeReads:previewAudit.rows.reduce((n,x)=>n+x.reads.filter(y=>y.complete).length,0),totalReads:previewAudit.rows.reduce((n,x)=>n+x.reads.length,0),searchBranches:previewAudit.searchBranches,
  rows:previewAudit.rows.map(x=>({rank:x.rank,complete:x.complete,worst:x.worst,meanPairWorst:x.meanPairWorst,unavailablePairs:x.reads.filter(y=>!y.complete).map(y=>({pair:y.pair,status:y.searchStatus}))})),
  held:previewAudit.held?{complete:previewAudit.held.complete,coveredPairs:previewAudit.held.coveredPairs,deltaWorst:previewAudit.held.deltaWorst,deltaMeanPairWorst:previewAudit.held.deltaMeanPairWorst}:null};
 const integrationStart=performance.now(),integrated=integratePreview(knowledge,draft,rivals,p,{rivalDraft}),integrationMs=Math.round(performance.now()-integrationStart),integratedSaved=JSON.stringify(integrated);
 assert.equal(integrated.revision,INTEGRATED_DECISION_REVISION);
 assert.equal(integrated.candidatePolicy.selectedControlRank,previewAudit.proposal.selectedRank);
 assert.deepEqual(integrated.candidatePolicy.controlTop,{bring:p.top.bring,lead:p.top.lead,mega:p.top.mega});
 assert.equal(integrated.candidatePolicy.learningActive,false);
 assert.equal(integrated.candidatePolicy.selectionUsedHoldout,false);
 const mixedPool=createNodeLeadPool({catalog,draft,rivals,options},2),parallelMixedStart=performance.now();
 let parallelIntegrated;try{parallelIntegrated=await integratePreviewParallel(knowledge,draft,rivals,p,mixedPool.execute,{rivalDraft});}finally{await mixedPool.close();}
 const parallelMixedMs=Math.round(performance.now()-parallelMixedStart);
 assert.deepEqual(parallelIntegrated,integrated);
 const chosen=p.ranking.find(x=>x.rank===integrated.candidatePolicy.selectedControlRank);
 assert.deepEqual(integrated.top.bring,chosen.bring);assert.deepEqual(integrated.top.lead,chosen.lead);assert.equal(integrated.top.mega,chosen.mega);
 const integration={previewExtraMs:integrationMs,parallelMixedMs,fullMixedSnapshotParity:true,controlRank:integrated.candidatePolicy.selectedControlRank,bring:integrated.top.bring,lead:integrated.top.lead,mega:integrated.top.mega,
  source:integrated.candidatePolicy.previewPlanSource,trainingReason:integrated.candidatePolicy.reason,validation:integrated.candidatePolicy.validation??null,lives:[]};
 const supported=p.top.reads.filter(x=>x.best).sort((a,b)=>a.best.worst-b.best.worst);
 const reads=[supported[0],supported.at(-1)].filter((x,i,a)=>a.indexOf(x)===i);
 const lives=[];
 for(const r of reads){
  const t=performance.now(),x=d.adaptUnified(r.leadSlots),ms=performance.now()-t;
  assert.deepEqual(directSession.adaptUnified(r.leadSlots),x);
  for(const v of parallelRows)assert.deepEqual(v.session.adaptUnified(r.leadSlots),x);
  assert.equal(x.revision,p.revision);assert.ok(x.read.best);assert.deepEqual(x.bring,p.top.bring);
  assert.deepEqual(x.lead,p.top.lead);assert.equal(x.mega,p.top.mega);
  assert.equal(x.comparison.diagnostics.selectionUsed,false);
  assert.equal(x.comparison.holdout.selectionUsed,false);
  assert.ok(x.comparison.delta>=0);
  assert.equal(JSON.stringify(p),snapshot);assert.ok(ms<30000);
  const shadow=searchThreatCandidate(knowledge,draft,rivals,r.leadSlots,{bring:x.bring,lead:x.lead,mega:x.mega},x.read.best.plan,{rivalDraft,responseCap:8,variantMode:'mixed'});
  assert.equal(shadow.automaticPromotion,false);assert.equal(shadow.selectionUsedHoldout,false);
  if(c.known)assert.equal(shadow.status,'insufficient-variant-families');
  if(shadow.proposal){assert.equal(shadow.proposal.selectionUsedHoldout,false);if(shadow.proposal.selected==='original'&&shadow.proposal.heldDelta)assert.deepEqual(shadow.proposal.heldDelta,{worst:0,mean:0});}
  if(shadow.partition){assert.ok(shadow.partition.heldFamilies.every(f=>!shadow.partition.fitFamilies.includes(f)));assert.equal(shadow.partition.held.length,6*shadow.partition.heldFamilies.length);}
  assert.equal(JSON.stringify(p),snapshot);
  const intStart=performance.now(),il=adaptIntegrated(knowledge,draft,rivals,d,integrated,r.leadSlots,{}, {rivalDraft}),intMs=Math.round(performance.now()-intStart);
  assert.equal(il.revision,INTEGRATED_DECISION_REVISION);assert.deepEqual(il.bring,integrated.top.bring);assert.deepEqual(il.lead,integrated.top.lead);assert.equal(il.mega,integrated.top.mega);
  assert.equal(il.candidatePolicy.selectionOverride,false);assert.equal(il.candidatePolicy.selectionUsedHoldout,false);
  const controlSame=d.adaptUnified(r.leadSlots,{bring:il.bring,lead:il.lead,mega:il.mega});
  if(il.candidatePolicy.livePlanSource==='mixed-training'){
   assert.deepEqual(il.read.alternative,controlSame.read.best);assert.equal(il.candidatePolicy.proposal.selected,'candidate');
  }else assert.deepEqual(il.read,controlSame.read);
  assert.equal(JSON.stringify(integrated),integratedSaved);assert.equal(JSON.stringify(p),snapshot);
  integration.lives.push({reveal:r.leadSlots,ms:intMs,source:il.candidatePolicy.livePlanSource,reason:il.candidatePolicy.reason,coverage:il.read.coverage,validation:il.candidatePolicy.validation?.verdict??null,proposal:il.candidatePolicy.proposal});
  lives.push({reveal:r.leadSlots,ms:Math.round(ms),coverage:x.read.coverage,branches:x.metrics.branches,shadow:{status:shadow.status,verdict:shadow.verdict??null,samePlan:shadow.samePlan??null,proposal:shadow.proposal??null,deltas:shadow.deltas??null,fitFamilies:shadow.partition?.fitFamilies.length??0,heldFamilies:shadow.partition?.heldFamilies.length??0},
   accuracyBranches:x.metrics.accuracyBranches,continuationBranches:x.metrics.continuationBranches,
   changedPlan:x.read.best.key!==x.comparison.baseline.key,holdoutDelta:x.comparison.holdout.delta});
 }
 assert.ok(elapsed<90000,'Full unified preview diagnostic bound exceeded: '+elapsed);
 const row={team:c.team+1,opponent:c.opponent+1,ownMegaCandidates:c.megas,knownRivalDraft:c.known,
  previewMs:Math.round(elapsed),directMs:Math.round(directMs),parallel:parallelRows.map(({workers,ms})=>({workers,ms})),branches:p.metrics.branches,coverage:p.top.coverage,modes:p.scope.leadModes,
  baselineBring:b.top.bring,unifiedBring:p.top.bring,baselineLead:b.top.lead,unifiedLead:p.top.lead,previewComparison,integration,lives};
 rows.push(row);console.log(JSON.stringify({status:'PASS',unifiedColdStartCase:true,...row}));
}
console.log(JSON.stringify({status:'PASS',unifiedColdStart:true,teams:rows.length,reveals:rows.reduce((s,x)=>s+x.lives.length,0),
 previewMs:[Math.min(...rows.map(x=>x.previewMs)),Math.max(...rows.map(x=>x.previewMs))],
 liveMs:[Math.min(...rows.flatMap(x=>x.lives.map(y=>y.ms))),Math.max(...rows.flatMap(x=>x.lives.map(y=>y.ms)))],
 totalBranches:rows.reduce((s,x)=>s+x.branches,0),officialGameVerified:false,semanticParityVerified:false,
 defaultBounds:true,keyMode:'compact',allBelow8s:rows.every(x=>x.previewMs<8000)}));

console.log(JSON.stringify({status:'PASS',unifiedParallelColdStart:true,teams:rows.length,reveals:rows.reduce((s,x)=>s+x.lives.length,0),
 comparisons:rows.map(x=>({team:x.team,control:x.previewMs,direct:x.directMs,parallel:x.parallel,branches:x.branches})),
 fullSnapshotParity:true,allTwoWorkerBelow8s:rows.every(x=>x.parallel.find(p=>p.workers===2).ms<8000)}));

const shadows=rows.flatMap(r=>r.lives.map(l=>l.shadow));
assert.ok(shadows.some(s=>s.status==='conditional-comparison'),'Expected at least one comparable unknown-rival shadow search');
console.log(JSON.stringify({status:'PASS',threatShadowColdStart:true,variantMode:'mixed',cases:shadows.length,comparable:shadows.filter(s=>s.status==='conditional-comparison').length,results:shadows,automaticPromotion:false,independentGameEvidence:false}));

console.log(JSON.stringify({status:'PASS',mixedPreviewColdStart:true,teams:rows.length,comparisons:rows.map(r=>({team:r.team,knownRivalDraft:r.knownRivalDraft,...r.previewComparison})),automaticPromotion:false,independentGameEvidence:false}));

console.log(JSON.stringify({status:'PASS',integratedColdStart:true,teams:rows.length,reveals:rows.reduce((s,x)=>s+x.integration.lives.length,0),rows:rows.map(x=>({team:x.team,knownRivalDraft:x.knownRivalDraft,...x.integration})),learningActive:false,independentGameEvidence:false}));
