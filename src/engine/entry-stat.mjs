// M13.4: explicit fixed-point stat projection. No automatic field/ability
// inference, speed ordering, crit or Unaware decisions. The caller owns
// modifier eligibility and ordering; the actual runtime remains separate.
import {projectEntrySpeed} from './entry-projection.mjs';
export const FIXED_ONE=4096;
export const FIXED_HALF=2048;
const positiveInt=(n,max)=>Number.isSafeInteger(n)&&n>0&&n<=max;

export function stagedStat(base,stage){
 if(!positiveInt(base,65535)||!Number.isInteger(stage)||stage<-6||stage>6)throw Error('Invalid stat or stage');
 return stage>=0?Math.floor(base*(2+stage)/2):Math.floor(base*2/(2-stage));
}

export function fixedModifierChain(modifiers){
 if(!Array.isArray(modifiers)||modifiers.some(n=>!positiveInt(n,65535)))throw Error('Invalid fixed modifier');
 let combined=FIXED_ONE;
 for(const m of modifiers){
  combined=Math.floor((combined*m+FIXED_HALF)/FIXED_ONE);
  if(!positiveInt(combined,65535))throw Error('Modifier chain outside supported range');
 }
 return combined;
}

// Pokémon-style nearest integer with exact halves rounded down. Preserve
// the legacy M11 attack-stat chain, not a post-damage multiplier.
export function fixedStat(base,stage,modifiers=[]){
 const value=stagedStat(base,stage),combined=fixedModifierChain(modifiers);
 return Math.floor((value*combined+FIXED_HALF-1)/FIXED_ONE);
}

// Slow Start is explicitly resolved, not inferred from the species/ability
// name. The external modifiers must exclude the entry factor and stages.
// The speed rounding chain is a candidate, not a certified Champions port.
export function resolvedSpeedStat(board,id,base,otherModifiers=[]){
 const {stage,speedStatFactor}=projectEntrySpeed(board,id);
 if(![1,.5].includes(speedStatFactor))throw Error('Unknown entry speed factor');
 const modifiers=[...otherModifiers,...(speedStatFactor===.5?[FIXED_HALF]:[])];
 return {stage,speedStatFactor,stat:fixedStat(base,stage,modifiers)};
}

// The real damage kernel must own its crit/Unaware/other stage rules. This
// projection exposes only the additional resolved attack-stat modifier.
export function resolvedOffenseModifier(projection,targetId){
 if(projection?.status!=='projected')throw Error('Damage target not resolved');
 const target=projection.targets.find(t=>t.id===targetId);
 if(!target||![.5,1].includes(target.offensiveStatFactor))throw Error('Damage modifier not resolved');
 return target.offensiveStatFactor===.5?FIXED_HALF:FIXED_ONE;
}
