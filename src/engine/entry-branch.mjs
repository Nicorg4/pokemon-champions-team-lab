// M13.3: an explicit, resolved-event branch. No autonomous battle order,
// move effects, forced switching, or opponent ability inference.
import {applyEntryEvent,canAct} from './entry-state.mjs';
import {entryStateKey,projectEntryAction} from './entry-projection.mjs';

export const ENTRY_BRANCH_REVISION='entry-branch-v3';
const copy=value=>JSON.parse(JSON.stringify(value));
const find=(b,id)=>b.actors.find(a=>a.id===id);
const text=x=>typeof x==='string'&&x.trim().length>0;
const abilityKey=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');

export function createEntryBranch(board,retiredIds=[]){
 if(!Array.isArray(retiredIds)||retiredIds.some(id=>!text(id)))throw Error('Invalid retired occupancy IDs');
 const ids=[...retiredIds,...board.actors.map(a=>a.id)];
 if(new Set(ids).size!==ids.length)throw Error('Duplicate lifetime occupancy ID');
 return {board:copy(board),usedIds:ids,spentIds:[],turnStartIds:board.actors.map(a=>a.id)};
}

export function applyBranchEvent(branch,event){
 const current=branch.board;
 let next,usedIds=[...branch.usedIds];
 if(event.type==='enter'){
  const id=event.actor?.id;
  if(usedIds.includes(id))throw Error('Occupancy ID cannot be reused in a branch');
  const prior=current.actors.find(a=>a.side===event.actor?.side&&a.slot===event.actor?.slot);
  // Only resolved ordinary switches/replacements. Forced switches need a
  // separate mechanical contract, not a bypass of the cancellation gate.
  if(prior&&!prior.fainted&&!canAct(current,prior.id))throw Error('Entry from unavailable occupancy');
  next=applyEntryEvent(current,event);
  usedIds.push(id);
 }else if(event.type==='mega-form'){
  const actor=find(current,event.id);
  if(!actor||!canAct(current,event.id)||!text(event.formId)||event.formId===actor.formId||
     !text(event.ability)||!text(actor.ability))throw Error('Expected explicit resolved Mega form and abilities');
  // Eligibility and identity mapping are external. Same-ability identity
  // change does not itself request an entry effect. A changed ability uses
  // the existing M12 resolved activation path (including explicit defenses).
  next=abilityKey(actor.ability)===abilityKey(event.ability)
   ?copy(current):applyEntryEvent(current,{...event,type:'mega-ability'});
  find(next,event.id).formId=event.formId;
  next.events.push({turn:next.turn,type:'mega-form',id:event.id,formId:event.formId});
 }else{
  if(event.type==='mega-ability')throw Error('Branch requires Mega form identity');
  next=applyEntryEvent(current,event);
 }
 return {board:next,usedIds,spentIds:event.type==='end-turn'?[]:[...branch.spentIds],turnStartIds:event.type==='end-turn'?next.actors.map(a=>a.id):[...branch.turnStartIds]};
}

// A key fragment: external field/HP/build/evidence/action context must still
// participate in any evaluation cache key. Lifetime IDs constrain transitions.
export function entryBranchKey(branch){
 return JSON.stringify([ENTRY_BRANCH_REVISION,entryStateKey(branch.board),[...branch.usedIds].sort(),[...branch.spentIds].sort(),[...branch.turnStartIds].sort()]);
}

// Explicit schedule chosen by the caller. A selected action is tied to its
// original occupancy. No new entrant inherits a pending action. Resolver
// supplies resolved effects, including for status/other target classes;
// unsupported or unknown resolution must stop, never become a neutral score.
// This runs a supplied plan, not a complete autonomous turn simulator.
export function runEntryPlan(input,steps,resolve){
 if(!Array.isArray(steps)||typeof resolve!=='function')throw Error('Explicit schedule and resolver required');
 const selected=steps.filter(s=>s?.type==='action').map(s=>s.action?.actorId);
 if(selected.some(id=>!find(input.board,id)||input.spentIds.includes(id)||!input.turnStartIds.includes(id))||new Set(selected).size!==selected.length)
  throw Error('Each selected action needs a distinct initial occupancy with an unspent action');
 if(steps.some((s,i)=>!['event','action'].includes(s?.type)||
  (s.type==='event'&&s.event?.type==='end-turn'&&i!==steps.length-1)))
  throw Error('Invalid schedule or premature end turn');
 let branch=copy(input);
 const trace=[];
 for(let i=0;i<steps.length;i++){
  const step=steps[i];
  if(step.type==='event'){
   branch=applyBranchEvent(branch,step.event);
   trace.push({index:i,status:'event',type:step.event.type});
   continue;
  }
  const action=step.action,actor=find(branch.board,action.actorId);
  if(!actor){branch.spentIds.push(action.actorId);trace.push({index:i,actorId:action.actorId,status:'blocked',reason:'occupancy-replaced'});continue;}
  const projection=projectEntryAction(branch.board,action);
  if(projection.status==='blocked'){
   branch.spentIds.push(action.actorId);
   trace.push({index:i,actorId:action.actorId,status:'blocked',reason:projection.reason});continue;
  }
  // The resolver never receives mutable references into the branch.
  const result=resolve(copy({board:branch.board,action,projection}));
  if(result?.status==='unresolved'&&text(result.reason)){
   trace.push({index:i,actorId:action.actorId,status:'unresolved',reason:result.reason});
   return {status:'incomplete',branch,trace};
  }
  if(result?.status!=='resolved'||!Array.isArray(result.events)||
    result.events.some(e=>e?.type==='end-turn'))throw Error('Invalid resolved action effects');
  if(action.kind==='switch'){
   const first=result.events[0];
   if(first?.type!=='enter'||first.actor?.side!==actor.side||first.actor?.slot!==actor.slot)
    throw Error('Resolved switch requires replacement in its own slot');
  }
  for(const event of result.events)branch=applyBranchEvent(branch,event);
  branch.spentIds.push(action.actorId);
  trace.push({index:i,actorId:action.actorId,status:'resolved',projection:copy(projection)});
 }
 return {status:'resolved-plan',branch,trace};
}
