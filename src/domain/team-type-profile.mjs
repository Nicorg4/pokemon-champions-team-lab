// Type-only team diagnostics, not tactical scoring, damage or opponent priors.
import {battleTypes,eff} from './types.mjs';
const validTypes=types=>Array.isArray(types)&&types.length>=1&&types.length<=2&&new Set(types).size===types.length&&types.every(t=>battleTypes.includes(t));
function checkRoster(roster){
 if(!Array.isArray(roster)||roster.length!==6||new Set(roster.map(r=>r?.slot)).size!==6)throw Error('Expected six distinct roster slots');
 for(const r of roster){
  if(!r||!Number.isInteger(r.slot)||r.slot<1||r.slot>6||typeof r.name!=='string'||!validTypes(r.types)||!Number.isInteger(r.speed)||r.speed<1||
    !Array.isArray(r.attacks)||r.attacks.some(a=>typeof a.name!=='string'||!battleTypes.includes(a.type)))throw Error('Invalid coverage member');
  if(r.mega&&(!validTypes(r.mega.types)||!Number.isInteger(r.mega.speed)||r.mega.speed<1||typeof r.mega.name!=='string'))throw Error('Invalid Mega coverage member');
 }
}
export function teamTypeProfiles(roster){
 checkRoster(roster);
 const modes=[null,...roster.filter(r=>r.mega).map(r=>r.slot)];
 return modes.map(activeMega=>{
  const members=roster.map(r=>{const f=activeMega===r.slot?r.mega:r;return {slot:r.slot,name:f.name,types:[...f.types],speed:f.speed,attacks:r.attacks.map(x=>({...x}))};});
  const defense=battleTypes.map(type=>{
   const rows=members.map(m=>({slot:m.slot,multiplier:eff(type,m.types)}));
   return {type,weak:rows.filter(x=>x.multiplier>1).map(x=>x.slot),quadWeak:rows.filter(x=>x.multiplier===4).map(x=>x.slot),
    resist:rows.filter(x=>x.multiplier>0&&x.multiplier<1).map(x=>x.slot),immune:rows.filter(x=>x.multiplier===0).map(x=>x.slot),
    neutral:rows.filter(x=>x.multiplier===1).map(x=>x.slot),rows};
  });
  const offense=battleTypes.map(type=>{
   const rows=members.map(m=>({slot:m.slot,moves:m.attacks.filter(a=>eff(a.type,[type])>1).map(a=>({name:a.name,type:a.type,stab:m.types.includes(a.type)}))}));
   return {type,superEffective:rows.filter(r=>r.moves.length).map(r=>r.slot),stabSuperEffective:rows.filter(r=>r.moves.some(a=>a.stab)).map(r=>r.slot),rows};
  });
  return {activeMega,members,defense,offense,speedOrder:[...members].sort((a,b)=>b.speed-a.speed||a.slot-b.slot).map(m=>({slot:m.slot,name:m.name,speed:m.speed}))};
 });
}
