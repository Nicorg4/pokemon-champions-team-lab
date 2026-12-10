// Resolved speed benchmark candidate. Priority and modifiers are supplied
// by the caller, not inferred from species, items or moves.
import {battleNatures,calculateBattleStat} from './stats.mjs';
import {fixedStat} from '../engine/entry-stat.mjs';
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
function requireSide(x){
 if(!x||!integer(x.base,1,255)||!battleNatures.includes(x.nature)||!integer(x.points,0,32)||
    !integer(x.stage,-6,6)||!Array.isArray(x.modifiers)||x.modifiers.length>12||
    x.modifiers.some(n=>!integer(n,1,65535))||!integer(x.priority,-7,7))throw Error('Invalid speed side');
}
export function resolvedSpeed(side){
 requireSide(side);
 const raw=calculateBattleStat(side.base,side.points,'Spe',side.nature);
 return {raw,effective:Math.max(1,fixedStat(raw,side.stage,side.modifiers)),priority:side.priority};
}
export function compareResolvedOrder(a,b,trickRoom){
 if(typeof trickRoom!=='boolean')throw Error('Trick Room must be resolved');
 for(const x of [a,b])if(!x||!integer(x.effective,1,1000000)||!integer(x.priority,-7,7))throw Error('Invalid resolved action');
 if(a.priority!==b.priority)return {order:a.priority>b.priority?'first':'second',reason:'priority'};
 if(a.effective===b.effective)return {order:'tie',reason:'speed-tie'};
 return {order:(a.effective>b.effective)!==trickRoom?'first':'second',reason:trickRoom?'trick-room':'speed'};
}
export function speedBenchmark(own,opponent,{trickRoom,maxPoints}){
 if(typeof trickRoom!=='boolean'||!integer(maxPoints,0,32))throw Error('Invalid speed benchmark bounds');
 const currentOwn=resolvedSpeed(own),other=resolvedSpeed(opponent);
 const rows=Array.from({length:maxPoints+1},(_,points)=>{
  const s=resolvedSpeed({...own,points});
  return {points,...s,...compareResolvedOrder(s,other,trickRoom)};
 });
 const winners=rows.filter(r=>r.order==='first'),ties=rows.filter(r=>r.order==='tie');
 const current={...currentOwn,...compareResolvedOrder(currentOwn,other,trickRoom),points:own.points};
 return {scope:'resolved-speed-candidate',current,opponent:other,trickRoom,
  minimum:winners[0]??null,maximum:winners.at(-1)??null,ties,rows,
  canSave:current.order==='first'&&winners.length?Math.max(0,own.points-winners[0].points):null};
}
