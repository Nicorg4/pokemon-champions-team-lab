import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {boundedPlans} from '../src/engine/native-decision.mjs';
import {initializeBoard,simulateTurn,createDamageOracle,actionCandidates,actionThreat} from '../src/engine/native-turn.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
// Frozen M32.4 bounded-plan implementation, independent of optimized helper.
const key=a=>[a.actor,a.move??'',a.target??'',...(a.replacement?[a.replacement]:[])].join(':');
const planKey=p=>p.map(key).sort().join('|');
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const sorted=(xs,cmp)=>[...xs].sort(cmp);
const joint=(a,b)=>a.flatMap(x=>b.map(y=>[x,y]));
const find=(b,id)=>b.actors.find(a=>a.id===id);
const isControl=(b,a)=>a.kind!=='unavailable'&&(a.kind!=='damage'||find(b,a.actor)?.moves.find(m=>m.id===a.move)?.firstOnly||!!a.replacement);
function actionsFor(b,side){const pair=b.actors.filter(a=>a.side===side);return pair.length===2?pair.map(a=>actionCandidates(b,a)):[[],[]];}
function planThreat(b,p,oracle){return sum(p.map(a=>actionThreat(b,a,oracle)));}

function referencePlans(board,side,oracle,max,optimize=false){
 const [a,b]=actionsFor(board,side);
 if(!a.length||!b.length)return {plans:[],total:0};
 const threatMemo=optimize?new Map():null;
 function threat(p){
  if(!threatMemo)return planThreat(board,p,oracle);
  return sum(p.map(action=>{
   const k=action.actor+'|'+(action.move??'')+'|'+(action.target??'');
   if(!threatMemo.has(k))threatMemo.set(k,actionThreat(board,action,oracle));
   return threatMemo.get(k);
  }));
 }
 const all=joint(a,b).filter(p=>!p[0].replacement||p[0].replacement!==p[1].replacement).map(p=>({p,key:planKey(p),threat:threat(p)}));
 const ordered=sorted(all,(a,b)=>b.threat-a.threat||a.key.localeCompare(b.key,'en'));
 const selected=new Map();
 const add=row=>{if(row&&selected.size<max)selected.set(row.key,row.p);};
 // First preserve best immediate offense and both focus-fire alternatives.
 add(ordered[0]);
 for(const target of board.actors.filter(x=>x.side!==side&&x.hp>0).map(x=>x.id))
  add(ordered.find(x=>x.p.every(a=>a.kind==='damage'&&(a.target===target||a.target===null))));
 // Keep distinct control actions on both sides of the pair, and joint
 // control+control where supported. No claim that this is exhaustive minimax.
 const strategic=[a,b].flatMap(list=>list.filter(x=>isControl(board,x)));
 const priorityKinds=['switch','parting','tailwind','trickroom','taunt','redirect','damage','help','protect','screen','wideguard','quickguard','boost','status','weather','terrain','heal'];
 strategic.sort((x,y)=>priorityKinds.indexOf(x.kind)-priorityKinds.indexOf(y.kind)||key(x).localeCompare(key(y),'en'));
 if(board.reserves){
  // Preserve a switch and pivot option for each actor before filling by
  // control priority. This is a bounded search, not exhaustive minimax.
  for(const list of [a,b]){
   for(const kind of ['switch','pivot']){
    const options=list.filter(x=>kind==='switch'?x.kind==='switch':x.kind!=='switch'&&x.replacement);
    add(ordered.find(x=>x.p.some(y=>options.some(z=>key(z)===key(y)))));
   }
  }
 }
 for(const action of strategic)add(ordered.find(x=>x.p.some(y=>key(y)===key(action))));
 add(ordered.find(x=>x.p.every(y=>isControl(board,y))));
 for(const row of ordered)add(row);
 return {plans:[...selected.values()],total:all.length};
}

test('bounded plan allocation preserves full order, distinct replacements, totals and oracle counters',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog);
 const o=k.decisionRoster(draft),r=k.decisionRoster(draft);
 o[0].moves=[{...o[0].moves[0],id:'uturn',name:'U-turn',nativeEffect:{...o[0].moves[0].nativeEffect,pivot:true}},...o[0].moves.slice(1)];
 o[1].ability='grassysurge';r[0].ability='intimidate';
 const make=(reserve)=>initializeBoard(o.slice(0,2),r.slice(0,2),null,null,reserve?{ownReserve:o.slice(2,4),rivalReserve:r.slice(2,4)}:{});
 const b=make(true);
 assert.ok(actionCandidates(b,b.actors[0]).some(a=>a.replacement));
 const boards=[make(false),b,simulateTurn(b,[],createDamageOracle())];
 for(const board of boards)for(const side of ['ours','rival'])for(const optimize of [false,true])for(const cap of [2,4,6,14,24,48]){
  const fast=createDamageOracle({keyMode:'compact'}),ref=createDamageOracle({keyMode:'compact'});
  assert.deepEqual(boundedPlans(board,side,fast,cap,optimize),referencePlans(board,side,ref,cap,optimize));
  assert.deepEqual(fast.metrics(),ref.metrics());
 }
});
test('Friend Guard cache input changes only for a live non-swallowed ally of defender',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),r=k.decisionRoster(draft);
 const b=initializeBoard(r.slice(0,2),r.slice(2,4)),[a,ally,d,guard]=b.actors,m=a.moves.find(x=>x.kind==='damage'),oracle=createDamageOracle({keyMode:'compact'});
 d.ability='friendguard';ally.ability='friendguard';guard.ability=null;
 const unguarded=oracle.rolls(b,a,d,m,1);
 guard.ability='friendguard';const reduced=oracle.rolls(b,a,d,m,1);
 assert.ok(reduced.max<unguarded.max);
 guard.swallowedBy=d.id;assert.deepEqual(oracle.rolls(b,a,d,m,1),unguarded);
 guard.swallowedBy=null;guard.hp=0;assert.deepEqual(oracle.rolls(b,a,d,m,1),unguarded);
 guard.hp=guard.stats.HP;assert.deepEqual(oracle.rolls(b,a,d,m,1),reduced);
 assert.deepEqual(oracle.metrics(),{calls:5,hits:3,size:2});
});
test('projected stage objects remain detached across actors, entry and branch copies',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),o=k.decisionRoster(draft),r=k.decisionRoster(draft);
 o[2].ability='intimidate';const b=initializeBoard(o.slice(0,2),r.slice(0,2),null,null,{ownReserve:o.slice(2,4),rivalReserve:r.slice(2,4)});
 const before=structuredClone(b),x=simulateTurn(b,[{actor:'o1',kind:'switch',replacement:'o3'}],createDamageOracle());
 assert.deepEqual(b,before);
 for(const actor of x.actors)assert.deepEqual(Object.keys(actor.stages),['Atk','Def','SpA','SpD','Spe']);
 assert.equal(x.actors.find(a=>a.id==='r1').stages.Atk,-1);
 x.actors.find(a=>a.id==='r1').stages.Atk=5;
 assert.equal(x.actors.find(a=>a.id==='r2').stages.Atk,-1);
 assert.deepEqual(b,before);
});
