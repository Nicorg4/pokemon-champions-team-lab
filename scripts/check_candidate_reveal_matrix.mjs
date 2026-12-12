// Public, source-validated two-context reveal matrix. No private teams,
// recorded battles, ranking weights, prior usage or game win probabilities.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {moveCapability} from '../src/engine/native-capabilities.mjs';
import {initializeBoard,actionCandidates} from '../src/engine/native-turn.mjs';
import {prepareCandidateContext,compareReveal,compareCandidates} from './compare_native_candidates.mjs';

const path=process.argv[2];if(!path)throw Error('Expected projected pinned catalog');
const catalog=JSON.parse(readFileSync(path,'utf8')),knowledge=createNativeCatalog(catalog);
const fixture=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('./trial_source_fixture.mjs',import.meta.url)),path],{encoding:'utf8',timeout:30000}));
const {draft,rivals}=fixture;
const items=['Assault Vest','Choice Specs','Sitrus Berry','Leftovers','Focus Sash','Life Orb'];
const abilities=['grassysurge','clearbody','intimidate','unaware','commander','roughskin'];
// Authored role/coverage stress fixture, not claims about current usage.
// Four source-resolved supported moves; fixed choice of mechanics to cover
// terrain, priority, pivot, Commander, setup and Choice lock.
const required=[['fakeout','grassyglide','woodhammer'],['shadowball','dracometeor','dragonpulse'],['fakeout','partingshot','flareblitz'],['protect','waterfall','earthquake'],['protect','muddywater','dracometeor'],['earthquake','rockslide','protect']];
const rivalDraft={name:'Public explicit rival stress fixture',members:rivals.map((name,i)=>{
 const f=knowledge.getOptions(name),moves=f.moves.map(x=>moveCapability(x,{reserveMode:true})).filter(x=>x.supported);
 const chosen=required[i].map(id=>{const m=moves.find(x=>x.id===id);assert.ok(m,name+' missing required supported mechanic '+id);return m;});
 const extra=moves.filter(x=>x.kind==='damage'&&!chosen.some(y=>y.id===x.id)).sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
 assert.ok(extra.length,name+' missing fourth damage move');
 const ability=f.abilities.find(x=>x.id===abilities[i]);assert.ok(ability,name+' missing ability');
 const physical=f.species.baseStats.Atk>=f.species.baseStats.SpA&&i!==1,slow=i===3;
 return {name:f.species.name,item:items[i],ability:ability.name,nature:physical?(slow?'Brave':'Jolly'):'Timid',megaForm:'',megaAbility:'',
  points:{HP:slow?32:2,Atk:physical?32:0,Def:slow?2:0,SpA:physical?0:32,SpD:0,Spe:slow?0:32},moves:[...chosen,i===3?(f.moves.find(x=>x.id==='orderup')??extra[0]):extra[0]].map(x=>x.name)};
})};
const audit=knowledge.auditTeam(rivalDraft);assert.equal(audit.projectionCheck,'pass',JSON.stringify(audit.errors));
const pairs=xs=>xs.flatMap((a,i)=>xs.slice(i+1).map(b=>[a,b]));
const slots=[1,2,3,4,5,6],reveals=pairs(slots);
const ownRoster=knowledge.decisionRoster(draft),rivalRoster=knowledge.decisionRoster(rivalDraft);
const moveKey=a=>JSON.stringify([a.actor,a.kind,a.move??null,a.target??null,a.replacement??null]);
function validateExactPlan(selection,reveal,plan){
 // With supplied opposing builds and no Mega candidates, all six possible
 // rival benches are explicit model boards. Test selection-time legality
 // only; a plan can still be interrupted during execution.
 let checked=0,invalid=0,commanderBoards=0;
 const own=selection.lead.map(s=>ownRoster[s-1]),ownReserve=selection.bring.filter(s=>!selection.lead.includes(s)).map(s=>ownRoster[s-1]);
 const rival=reveal.map(s=>rivalRoster[s-1]);
 for(const rest of pairs(slots.filter(s=>!reveal.includes(s)))){
  const board=initializeBoard(own,rival,selection.mega,null,{ownReserve,rivalReserve:rest.map(s=>rivalRoster[s-1])});
  assert.ok(board,'explicit entry board');
  if(board.actors.some(a=>a.swallowedBy))commanderBoards++;
  const ownActors=board.actors.filter(a=>a.side==='ours');
  const available=new Map(ownActors.map(a=>[a.id,new Set(actionCandidates(board,a).map(moveKey))]));
  const legal=plan?.actions?.length===2&&new Set(plan.actions.map(a=>a.actor)).size===2&&plan.actions.every(a=>available.get(a.actor)?.has(moveKey(a)))&&!(plan.actions[0].replacement&&plan.actions[0].replacement===plan.actions[1].replacement);
  checked++;if(!legal)invalid++;
 }
 return {checked,invalid,commanderBoards};
}
function semantic(row){
 const {controlLiveMs,candidateLiveMs,...common}=row.common;
 return {m23:row.m23,m31:row.m31,reveal:row.reveal,lockedSelection:row.lockedSelection,selectionSource:row.selectionSource,
  common,ownM31:row.ownM31?row.ownM31.live:null,supported:row.supported,previewSnapshotsUnchanged:row.previewSnapshotsUnchanged};
}
const outcomes=[];
for(const supplied of [false,true]){
 const input={draft,rivals,rivalDraft:supplied?rivalDraft:null},original=JSON.stringify(input),t=performance.now();
 const ctx=await prepareCandidateContext(catalog,input,{workers:2});
 const previewMs=Math.round(performance.now()-t);
 assert.ok(ctx.a&&ctx.b);assert.equal(ctx.m23.top.reads.length,15);assert.equal(ctx.m31.top.reads.length,15);
 const rows=[],legality={checked:0,invalid:0,commanderBoards:0};let failed=0;
 for(const reveal of reveals){
  const r=compareReveal(ctx,{id:'pair-'+reveal.join('-'),reveal});rows.push(r);
  if(!r.supported)failed++;
  if(supplied&&r.supported){
   for(const view of [r.common.m23,r.common.m31,...(r.ownM31?[r.ownM31.live]:[])]){
    for(const plan of [view.primary,view.alternative].filter(Boolean)){
     const x=validateExactPlan(view.selection,reveal,plan);
     for(const k of Object.keys(legality))legality[k]+=x[k];
    }
   }
   assert.equal(r.common.m31.policy.planSource,'M23-same-selection','known builds do not invent hidden variant families');
   assert.equal(r.common.primaryChanged,false);
  }
  const selected=r.common?.selectedHeldDelta,raw=r.common?.rawChallengerHeldDelta;
  if(selected&&r.common.m31.policy.planSource==='M23-same-selection')assert.deepEqual(selected,{worst:0,mean:0});
  console.log(JSON.stringify({matrixPair:true,evidence:supplied?'supplied':'unknown',reveal,supported:r.supported,
   source:r.common?.m31.policy.planSource??null,primaryChanged:r.common?.primaryChanged??null,
   selectedHeldDelta:selected??null,rawChallengerHeldDelta:raw??null,liveMs:r.common?.candidateLiveMs??null}));
 }
 // Counterfactual reveals do not become known evidence. Repeating a case
 // after every other reveal must reproduce its complete report semantics.
 const first=compareReveal(ctx,{id:'repeat',reveal:reveals[0]});
 assert.deepEqual(semantic(first),semantic(rows[0]));
 assert.equal(JSON.stringify(input),original);
 // Check the actual batch wrapper on the supplied-build context. A second
 // independent preview agrees with the reused context's outputs.
 if(supplied){
  const pack={format:'team-lab-private-review-v1',cases:[{id:'one',...input,reveal:reveals[0]},{id:'two',...input,reveal:reveals.at(-1)}]};
  const result=await compareCandidates(catalog,pack,{workers:2});
  assert.equal(result.status,'PASS');assert.equal(result.summary.previewContexts,1);assert.equal(result.summary.reusedPreviews,1);
  assert.deepEqual(semantic(result.rows[0]),semantic(rows[0]));assert.deepEqual(semantic(result.rows[1]),semantic(rows.at(-1)));
 }
 const deltas=rows.map(r=>r.common?.selectedHeldDelta).filter(Boolean);
 const raw=rows.map(r=>r.common?.rawChallengerHeldDelta).filter(Boolean);
 const sign=xs=>({comparable:xs.length,negativeWorst:xs.filter(d=>d.worst<0).length,positiveWorst:xs.filter(d=>d.worst>0).length,zeroWorst:xs.filter(d=>d.worst===0).length,negativeMean:xs.filter(d=>d.mean<0).length});
 const count=predicate=>rows.filter(predicate).length;
 const summary={evidence:supplied?'supplied':'unknown',pairs:rows.length,supported:rows.length-failed,previewMs,
  bringChanged:ctx.base.bringChanged,leadChanged:ctx.base.leadChanged,megaChanged:ctx.base.megaChanged,
  selectedControlRank:ctx.m31.candidatePolicy.selectedControlRank,previewSelectedHeldDelta:ctx.m31.candidatePolicy.proposal?.heldDelta??null,
  primaryChanged:count(r=>r.common?.primaryChanged===true),mixedPlanSelected:count(r=>r.common?.m31.policy.planSource==='mixed-training'),
  selectedHeld:sign(deltas),rawChallengerHeld:sign(raw),modelPlanChecks:supplied?legality:null,
  repeatAfterAllReveals:true,independentBatchParity:supplied,previewSnapshotsUnchanged:count(r=>r.previewSnapshotsUnchanged),
  liveMs:{min:Math.min(...rows.map(r=>r.common?.candidateLiveMs??Infinity)),max:Math.max(...rows.map(r=>r.common?.candidateLiveMs??0))}};
 outcomes.push(summary);console.log(JSON.stringify({matrixContext:true,...summary}));
 assert.equal(failed,0,'unsupported reveal');assert.equal(legality.invalid,0,'invalid plan on supplied-build model board');
 if(supplied)assert.ok(legality.commanderBoards>0,'Commander entry exercised');
}
console.log(JSON.stringify({status:'PASS',scope:'candidate-reveal-matrix-v1',contexts:outcomes.length,reveals:outcomes.reduce((s,x)=>s+x.pairs,0),
 outcomes,officialLegality:'unknown',independentGameEvidence:false,competitiveSuperiorityVerified:false,learningActive:false,automaticPromotion:false}));
