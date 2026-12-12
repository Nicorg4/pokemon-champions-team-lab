// Broad source-validated cold-start coverage with bounded search.
// Public authored teams only; no legacy knowledge/history or private builds.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {openSource,projectCatalog,validateDraft} from './showdown-source.mjs';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {moveCapability} from '../src/engine/native-capabilities.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
const source=openSource(process.argv[2]),knowledge=createNativeCatalog(projectCatalog(source));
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
const previewIndices=[1,2,3,4,5];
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
let results=[],failed=[];
for(const [i,names] of rosters.entries()){
 const draft=build(names,i),checked=validateDraft(source,draft);
 assert.equal(checked.sourceValidation,'pass',JSON.stringify({team:i+1,errors:checked.errors}));
 for(const delta of previewIndices){
  const rivals=rosters[(i+delta)%rosters.length],start=performance.now();
  const d=createNativeDecision(knowledge,draft,rivals,{settings:{ownPlans:4,rivalPlans:3,groupPlans:6}}),r=d.analyze();
  const analyzeMs=performance.now()-start;
  const row={team:i+1,preview:(i+delta)%rosters.length+1,rows:r.ranking.length,coverage:r.top?.coverage??0,branches:r.metrics.branches,analyzeMs:Math.round(analyzeMs)};
  try{
   assert.equal(r.scope.totalQuartets,15);assert.equal(r.ranking.length,15);
   assert.ok(r.top&&r.top.reads.length===15);assert.ok(r.top.coverage>=.5);
   const before=JSON.stringify(r),selected=[...r.top.bring],lead=[...r.top.lead];
   const available=r.top.reads.find(x=>x.best);assert.ok(available);
   const liveStart=performance.now(),live=d.adapt(available.leadSlots);
   row.liveMs=Math.round(performance.now()-liveStart);
   assert.deepEqual(live.bring,selected);assert.deepEqual(live.lead,lead);assert.ok(live.read.best);
   assert.equal(JSON.stringify(r),before,'reveal changed preview snapshot');
   assert.equal(r.scope.probabilities,null);
   assert.ok(analyzeMs<90000&&row.liveMs<15000);
   results.push(row);
  }catch(e){failed.push({...row,error:String(e)});}
 }
 console.log(JSON.stringify({team:i+1,completed:results.length,failed:failed.length}));
}
const summary={status:failed.length?'FAIL':'PASS',teams:rosters.length,previews:results.length,failed,settings:{ownPlans:4,rivalPlans:3,groupPlans:6},
 totalBranches:results.reduce((s,r)=>s+r.branches,0),minCoverage:Math.min(...results.map(r=>r.coverage)),
 analyzeMs:[Math.min(...results.map(r=>r.analyzeMs)),Math.max(...results.map(r=>r.analyzeMs))],
 liveMs:[Math.min(...results.map(r=>r.liveMs)),Math.max(...results.map(r=>r.liveMs))],
 officialGameVerified:false,semanticParityVerified:false};
console.log(JSON.stringify(summary));assert.equal(failed.length,0);assert.equal(results.length,50);
