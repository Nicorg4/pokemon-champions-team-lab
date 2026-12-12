// Explicit damage benchmarks; no species catalogue or team scoring required.
import {battleNatures,calculateBattleStat} from './stats.mjs';
import {calculateResolvedDamage} from './resolved-damage.mjs';

const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const allowedNature=n=>battleNatures.includes(n);
const percentage=(count,total)=>100*count/total;
function checkCommon(config){
 if(!config||!allowedNature(config.nature)||!int(config.hits,1,3)||!int(config.targetPercent,0,100))throw Error('Invalid benchmark nature, hits or target percentage');
}
function exactConfig(config,keys){
 if(Object.keys(config).length!==keys.length||keys.some(k=>!Object.hasOwn(config,k)))throw Error('Expected explicit benchmark fields');
}
function satisfies(count,total,targetPercent){return count*100>=total*targetPercent;}
const statCategory=(input,offense)=>input.category==='physical'?(offense?'Atk':'Def'):(offense?'SpA':'SpD');

export function offenseBenchmark(input,config){
 checkCommon(config);exactConfig(config,['nature','hits','targetPercent','attackBase','maxPoints']);
 if(!int(config.attackBase,1,255)||!int(config.maxPoints,0,32))throw Error('Invalid offensive base stat or point budget');
 // Validate even if a particular scenario is infeasible.
 calculateResolvedDamage(input);
 const stat=statCategory(input,true),rows=[];
 for(let points=0;points<=config.maxPoints;points++){
  const attack=calculateBattleStat(config.attackBase,points,stat,config.nature);
  const damage=calculateResolvedDamage({...input,attack}),k=damage.ko[config.hits-1];
  rows.push({points,attack,min:damage.min,max:damage.max,probability:percentage(k.koCombinations,k.totalCombinations),
   meets:satisfies(k.koCombinations,k.totalCombinations,config.targetPercent)});
 }
 const first=rows.find(r=>r.meets)||null;
 return {kind:'offense',stat,evaluated:rows.length,minimum:first,bestAvailable:rows.reduce((a,b)=>b.probability>a.probability?b:a),rows};
}

export function bulkBenchmark(input,config){
 checkCommon(config);exactConfig(config,['nature','hits','targetPercent','hpBase','defenseBase','budget','chip']);
 if(!int(config.hpBase,1,255)||!int(config.defenseBase,1,255)||!int(config.budget,0,66)||!int(config.chip,0,65534))
  throw Error('Invalid bulk base stats, budget or chip HP');
 calculateResolvedDamage(input);
 const stat=statCategory(input,false),frontier=[];
 let evaluated=0,feasible=0,bestAvailable=null,minDefense=Infinity;
 for(let hpPoints=0;hpPoints<=Math.min(32,config.budget);hpPoints++){
  const maxHP=calculateBattleStat(config.hpBase,hpPoints,'HP',config.nature),currentHP=maxHP-config.chip;
  if(currentHP<=0)continue; // Already fainted is not a survival benchmark.
  let firstForHP=null;
  for(let defensePoints=0;defensePoints<=Math.min(32,config.budget-hpPoints);defensePoints++){
   const defense=calculateBattleStat(config.defenseBase,defensePoints,stat,config.nature);
   const damage=calculateResolvedDamage({...input,maxHP,currentHP,defense}),k=damage.ko[config.hits-1],alive=k.totalCombinations-k.koCombinations;
   const row={hpPoints,defensePoints,total:hpPoints+defensePoints,maxHP,currentHP,defense,min:damage.min,max:damage.max,
    probability:percentage(alive,k.totalCombinations),meets:satisfies(alive,k.totalCombinations,config.targetPercent)};
   evaluated++;
   if(!bestAvailable||row.probability>bestAvailable.probability||
     (row.probability===bestAvailable.probability&&row.total<bestAvailable.total))bestAvailable=row;
   if(row.meets){feasible++;if(firstForHP===null)firstForHP=row;}
  }
  // A previous row with less HP and no more defensive points dominates.
  if(firstForHP&&firstForHP.defensePoints<minDefense){frontier.push(firstForHP);minDefense=firstForHP.defensePoints;}
 }
 frontier.sort((a,b)=>a.total-b.total||a.hpPoints-b.hpPoints||a.defensePoints-b.defensePoints);
 return {kind:'bulk',stat,evaluated,feasible,minimum:frontier[0]||null,frontier,bestAvailable};
}
