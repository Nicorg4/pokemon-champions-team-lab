// Deterministic resolved-event component for Champions doubles, M-D.
// Does not choose event order, infer rival abilities, or implement full combat.
export const STAGE_KEYS=Object.freeze(['Atk','Def','SpA','SpD','Spe','accuracy','evasion']);
const combatStats=STAGE_KEYS.slice(0,5);
// Fresh independent object in the declared STAGE_KEYS order.
const blank=()=>({Atk:0,Def:0,SpA:0,SpD:0,Spe:0,accuracy:0,evasion:0});
const clamp=n=>Math.max(-6,Math.min(6,n));
const abilityKey=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
// Species IDs are an explicit restriction of the Commander mechanic, not a
// strategic rule. No name-based team or recommendation decision is made here.
const COMMANDER={passenger:978,host:977};
const ORDER_UP_STAT={tatsugiri:'Atk',tatsugiridroopy:'Def',tatsugiristretchy:'Spe'};
const sides=['ours','rival'];
const find=(board,id)=>{const a=board.actors.find(x=>x.id===id);if(!a)throw Error('Unknown actor');return a;};
const live=a=>!a.fainted;
function copyStages(value={}){
 if(Object.keys(value).some(k=>!STAGE_KEYS.includes(k))||Object.values(value).some(n=>!Number.isInteger(n)||n<-6||n>6))throw Error('Invalid stat stages');
 return {...blank(),...value};
}
function actor(raw){
 if(!raw||typeof raw.id!=='string'||!raw.id||!sides.includes(raw.side)||![0,1].includes(raw.slot)||!Number.isInteger(raw.speciesNumber)||raw.speciesNumber<=0||!(raw.ability===null||typeof raw.ability==='string'))throw Error('Invalid actor');
 if(raw.formId!=null&&typeof raw.formId!=='string')throw Error('Invalid form identity');
 return {id:raw.id,side:raw.side,slot:raw.slot,speciesNumber:raw.speciesNumber,formId:raw.formId??null,ability:raw.ability,stages:copyStages(raw.stages),fainted:false,activated:false,swallowedBy:null,commanded:false,actionBlockedTurn:null,slowStartTurns:0};
}
export function createEntryBoard(actors){
 const result={turn:1,actors:actors.map(actor),events:[]};
 if(new Set(result.actors.map(a=>a.id)).size!==result.actors.length||new Set(result.actors.map(a=>a.side+':'+a.slot)).size!==result.actors.length)throw Error('Duplicate actor or slot');
 return result;
}
export function canAct(board,id){const a=find(board,id);return live(a)&&!a.swallowedBy&&a.actionBlockedTurn!==board.turn;}
export function canSwitch(board,id){const a=find(board,id);return live(a)&&!a.swallowedBy&&!a.commanded;}
export function targetable(board,side){return board.actors.filter(a=>a.side===side&&live(a)&&!a.swallowedBy).map(a=>a.id);}
function addStages(a,delta){
 if(Object.keys(delta).some(k=>!STAGE_KEYS.includes(k))||Object.values(delta).some(n=>!Number.isInteger(n)))throw Error('Invalid stage delta');
 for(const [k,v] of Object.entries(delta))a.stages[k]=clamp(a.stages[k]+v);
}
function record(b,type,id,details={}){b.events.push({turn:b.turn,type,id,...details});}
function activate(b,a,event){
 if(!live(a)||a.swallowedBy)throw Error('Actor cannot activate');
 if(a.activated)throw Error('Ability already activated for this entry');
 if(a.ability===null)throw Error('Explicit ability required');
 const key=abilityKey(a.ability);
 if(key==='specialorder'){addStages(a,{SpA:1});record(b,'boost',a.id,{ability:a.ability,delta:{SpA:1}});}
 if(key==='costar'){
  const ally=b.actors.find(x=>x.side===a.side&&x.id!==a.id&&live(x)&&!x.swallowedBy);
  if(ally){a.stages={...ally.stages};record(b,'copy-stages',a.id,{from:ally.id,stages:{...a.stages}});}
 }
 if(key==='download'){
  const foes=targetable(b,a.side==='ours'?'rival':'ours');
  // Resolved defenses must come from the caller (not a fabricated common spread).
  const d=event.defenses;
  if(foes.length){
   if(!d||Object.keys(d).length!==foes.length||foes.some(id=>!Object.hasOwn(d,id)||!['Def','SpD'].every(k=>Number.isFinite(d[id]?.[k])&&d[id][k]>0)))throw Error('Download requires resolved opposing defenses');
   const stat=foes.reduce((n,id)=>n+d[id].Def-d[id].SpD,0)>=0?'SpA':'Atk';
   addStages(a,{[stat]:1});record(b,'boost',a.id,{ability:a.ability,delta:{[stat]:1}});
  }
 }
 if(key==='slowstart'){a.slowStartTurns=5;record(b,'timer',a.id,{turns:5});}
 a.activated=true;
}
function commanderCheck(b){
 for(const passenger of b.actors){
  if(!live(passenger)||passenger.swallowedBy||!passenger.activated||passenger.speciesNumber!==COMMANDER.passenger||abilityKey(passenger.ability)!=='commander')continue;
  const host=b.actors.find(a=>a.side===passenger.side&&live(a)&&a.id!==passenger.id&&a.speciesNumber===COMMANDER.host&&!a.commanded&&!a.swallowedBy);
  if(!host)continue;
  passenger.swallowedBy=host.id;passenger.actionBlockedTurn=b.turn;host.commanded=true;
  const delta=Object.fromEntries(combatStats.map(k=>[k,2]));addStages(host,delta);
  record(b,'commander',passenger.id,{host:host.id,delta});
 }
}
// The caller supplies already resolved events, in battle order. This module
// deliberately does not model ability suppression, boost prevention, crit
// volatiles, residual damage, forced switches, or the complete move engine.
export function applyEntryEvent(board,event){
 const b={turn:board.turn,actors:board.actors.map(a=>({...a,stages:{...a.stages}})),events:board.events.map(e=>({...e,...(e.delta?{delta:{...e.delta}}:{}),...(e.stages?{stages:{...e.stages}}:{})}))};
 return applyOwnedEntryEvent(b,event);
}
// Fast path for an explicitly exclusive board, just created by the caller.
// Do not use on externally shared or persisted state. On failure discard it;
// unlike applyEntryEvent, this function does not promise rollback on throw.
// Both APIs use the same event implementation and validations.
export function applyOwnedEntryEvent(b,event){
 if(event.type==='commander-check'){commanderCheck(b);return b;}
 if(event.type==='end-turn'){
  if(event.turn!==b.turn)throw Error('Turn mismatch');
  for(const a of b.actors)if(live(a)&&a.slowStartTurns>0)a.slowStartTurns--;
  b.turn++;return b;
 }
 if(event.type==='enter'){
  const next=actor(event.actor);if(b.actors.some(a=>a.id===next.id))throw Error('Entry requires new occupancy ID');
  const prior=b.actors.find(a=>a.side===next.side&&a.slot===next.slot);
  if(prior&&live(prior)&&!canSwitch(b,prior.id))throw Error('Slot is trapped');
  if(prior)b.actors=b.actors.filter(a=>a!==prior);
  next.stages=blank();b.actors.push(next);record(b,'enter',next.id);return b;
 }
 const a=find(b,event.id);
 if(event.type==='activate'){activate(b,a,event);return b;}
 if(event.type==='mega-ability'){
  if(!canAct(b,a.id)||typeof event.ability!=='string'||!event.ability||abilityKey(event.ability)===abilityKey(a.ability))throw Error('Expected resolved change of active ability');
  a.ability=event.ability;a.activated=false;a.slowStartTurns=0;activate(b,a,event);return b;
 }
 if(event.type==='faint'){
  if(!live(a))throw Error('Actor already fainted');
  a.fainted=true;a.swallowedBy=null;a.slowStartTurns=0;
  for(const x of b.actors)if(x.swallowedBy===a.id){x.swallowedBy=null;x.actionBlockedTurn=b.turn;}
  record(b,'faint',a.id);return b;
 }
 if(event.type==='order-up-hit'){
  // Only the post-hit effect is modeled; the caller resolves hit/protect/immunity.
  if(!canAct(b,a.id)||typeof event.hit!=='boolean')throw Error('Expected resolved Order Up action');
  const passenger=b.actors.find(x=>live(x)&&x.swallowedBy===a.id);
  if(event.hit&&a.commanded&&passenger){
   const stat=ORDER_UP_STAT[passenger.formId];
   if(!stat)throw Error('Order Up requires resolved passenger form');
   addStages(a,{[stat]:1});record(b,'boost',a.id,{move:'Order Up',delta:{[stat]:1}});
  }
  return b;
 }
 if(event.type==='stages'||event.type==='clear-stages'){
  if(!live(a))throw Error('Fainted actor');
  if(event.type==='stages')addStages(a,event.delta);else a.stages=blank();
  return b;
 }
 throw Error('Unknown event');
}
// Ordinary opposing single-target and all-foe spread attacks only. Other target
// classes, immunity, protection, and default retargeting are external ports.
export function resolveFoeTargets(board,attackerId,{kind,slot}){
 if(!canAct(board,attackerId))return {targets:[],spreadTargets:0,reason:'actor-unavailable'};
 const a=find(board,attackerId),side=a.side==='ours'?'rival':'ours';
 if(kind==='spread'){const targets=targetable(board,side);return {targets,spreadTargets:targets.length,reason:'all-targetable-foes'};}
 if(kind!=='single'||![0,1].includes(slot))throw Error('Unsupported target class');
 const target=board.actors.find(x=>x.side===side&&x.slot===slot);
 if(!target||!live(target))return {targets:[],spreadTargets:0,reason:'retarget-unresolved'};
 if(target.swallowedBy)return {targets:[target.swallowedBy],spreadTargets:1,reason:'commander-redirect'};
 return {targets:[target.id],spreadTargets:1,reason:'selected-slot'};
}
// A narrow projection contract for the existing damage calculator. No extra
// modifier is added to final damage; stages are supplied before rounding.
export function damageStageInput(board,attackerId,defenderId,category){
 const a=find(board,attackerId),d=find(board,defenderId);
 if(!canAct(board,a.id)||!live(d)||d.swallowedBy||a.side===d.side||!['physical','special'].includes(category))throw Error('Unsupported damage state');
 return {attackerStage:a.stages[category==='physical'?'Atk':'SpA'],targetDefStage:d.stages.Def,targetSpDStage:d.stages.SpD,slowStartAttackFactor:category==='physical'&&a.slowStartTurns>0?.5:1};
}

// Consumers must apply the temporary factor in their own rounding chain.
export function speedStageInput(board,id){const a=find(board,id);if(!live(a)||a.swallowedBy)throw Error('Unavailable speed state');return {stage:a.stages.Spe,slowStartSpeedFactor:a.slowStartTurns>0?.5:1};}
