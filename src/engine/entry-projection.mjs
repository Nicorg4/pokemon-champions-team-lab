// M13.1: resolved entry-state consumer ports. No event-order inference,
// target-class inference, strategy weights or production runtime activation.
import {STAGE_KEYS,canAct,canSwitch,resolveFoeTargets,damageStageInput,speedStageInput} from './entry-state.mjs';

export const ENTRY_PROJECTION_REVISION='entry-projection-v2';

// These gates describe only restrictions covered by entry-state. They are
// not a complete move/switch legality check.
export function entryActionGate(board,actorId,kind){
 if(!['move','switch'].includes(kind))throw Error('Unknown action kind');
 if(!canAct(board,actorId))return {allowed:false,reason:'actor-unavailable'};
 if(kind==='switch'&&!canSwitch(board,actorId))return {allowed:false,reason:'entry-switch-lock'};
 return {allowed:true,reason:null};
}

// A caller must classify ordinary opposing attacks explicitly. Unknown
// target classes and unresolved retargets stay unresolved, not illegal.
// Each damage projection refers to the actual occupancy ID, not a name.
export function projectEntryAction(board,action){
 const gate=entryActionGate(board,action.actorId,action.kind);
 if(!gate.allowed)return {status:'blocked',reason:gate.reason};
 if(action.kind==='switch')return {status:'switch-eligible'};
 const target=action.target;
 if(!['physical','special'].includes(action.category)||!target||
    !['single','spread'].includes(target.kind))
  return {status:'unresolved',reason:'unsupported-target-or-category'};
 const resolved=resolveFoeTargets(board,action.actorId,target);
 if(!resolved.targets.length)return {status:'unresolved',reason:resolved.reason};
 // Stable slot ordering is representation only; actual hit/event order is external.
 const targets=[...resolved.targets].sort((a,b)=>board.actors.find(x=>x.id===a).slot-board.actors.find(x=>x.id===b).slot).map(id=>{
  const {slowStartAttackFactor,...stages}=damageStageInput(board,action.actorId,id,action.category);
  return {id,stages,offensiveStatFactor:slowStartAttackFactor};
 });
 return {status:'projected',reason:resolved.reason,spreadTargets:resolved.spreadTargets,targets};
}

// The existing damage kernel accepts stage fields and a boolean spread
// flag, but does not consume the Slow Start factor. Fail closed rather
// than silently overestimating physical damage. Pass *unstaged* base stats
// to the kernel; critical hits/Unaware and other rules remain its job.
export function legacyEntryDamagePatch(projection,targetId){
 if(projection.status!=='projected')throw Error('Damage target not resolved');
 const target=projection.targets.find(t=>t.id===targetId);
 if(!target)throw Error('Damage target not resolved');
 if(target.offensiveStatFactor!==1)throw Error('Slow Start damage modifier not integrated');
 return {...target.stages,spreadTargets:projection.spreadTargets>1};
}

// The speed consumer must own the rounding chain and apply the returned
// factor exactly once. Do not pre-scale stats and also supply the stage.
export function projectEntrySpeed(board,actorId){
 const {stage,slowStartSpeedFactor}=speedStageInput(board,actorId);
 return {stage,speedStatFactor:slowStartSpeedFactor};
}

// This is ONLY the resolved-entry-state portion of a cache key. Field,
// HP, moves, items, builds, evidence, etc. still belong in the outer key.
// Ignore audit events: two paths with the same represented mechanical
// state must have the same key. Sort by fixed side/slot, not display name.
export function entryStateKey(board){
 const actors=[...board.actors].sort((a,b)=>
  (a.side==='ours'?0:1)-(b.side==='ours'?0:1)||a.slot-b.slot);
 return JSON.stringify([ENTRY_PROJECTION_REVISION,board.turn,actors.map(a=>[
  a.id,a.side,a.slot,a.speciesNumber,a.formId,a.ability,
  STAGE_KEYS.map(k=>a.stages[k]),a.fainted,a.activated,a.swallowedBy,
  a.commanded,a.actionBlockedTurn,a.slowStartTurns
 ])]);
}
