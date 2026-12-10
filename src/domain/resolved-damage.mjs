// Independent level-50 ordinary single-hit damage arithmetic.
// Inputs are resolved battle facts, not species/build/move legality or guesses.
// Reference: https://pokespread.com/articles/pokemon-champions-damage-formula/
// Candidate; cross-kernel and in-game differential validation still required.
import {eff,battleTypes} from './types.mjs';
import {fixedStat,fixedModifierChain} from '../engine/entry-stat.mjs';

export const DAMAGE_REVISION='resolved-damage-v1';
const ONE=4096;
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const types=x=>Array.isArray(x)&&x.length>=1&&x.length<=2&&new Set(x).size===x.length&&x.every(t=>battleTypes.includes(t));
const modifiers=x=>Array.isArray(x)&&x.length<=12&&x.every(v=>integer(v,1,65535));
const roundFixed=(value,modifier)=>Math.floor((value*modifier+2047)/ONE);
const chain=x=>fixedModifierChain(x);
const flags=['critical','ignoreAttackStage','ignoreDefenseStage','burnPenalty','abilityImmune','adaptability'];
const required=['power','attack','defense','maxHP','currentHP','category','moveType','attackerTypes','defenderTypes','attackStage','defenseStage','spreadTargets','weather','attackModifiers','defenseModifiers','powerModifiers','finalModifiers',...flags];

function checked(input){
 if(!input||typeof input!=='object'||Object.keys(input).length!==required.length||required.some(k=>!Object.hasOwn(input,k)))throw Error('Expected explicit resolved damage fields');
 for(const k of ['power','attack','defense','maxHP','currentHP'])if(!integer(input[k],1,k==='power'?1000:65535))throw Error('Invalid '+k);
 if(input.currentHP>input.maxHP)throw Error('Current HP exceeds max HP');
 if(!['physical','special'].includes(input.category)||!battleTypes.includes(input.moveType)||!types(input.attackerTypes)||!types(input.defenderTypes))throw Error('Invalid category or typing');
 for(const k of ['attackStage','defenseStage'])if(!integer(input[k],-6,6))throw Error('Invalid '+k);
 if(!integer(input.spreadTargets,1,3)||!['neutral','sun','rain'].includes(input.weather))throw Error('Invalid resolved field');
 for(const k of ['attackModifiers','defenseModifiers','powerModifiers','finalModifiers'])if(!modifiers(input[k]))throw Error('Invalid '+k);
 for(const k of flags)if(typeof input[k]!=='boolean')throw Error('Invalid '+k);
 if(input.category==='special'&&input.burnPenalty)throw Error('Burn penalty must be resolved for physical damage only');
 return input;
}

export function damageInput(overrides={}){
 // Explicit neutral default for interactive scenarios; caller can inspect all fields.
 return {power:80,attack:123,defense:111,maxHP:180,currentHP:180,category:'physical',
  moveType:'Water',attackerTypes:['Normal'],defenderTypes:['Normal'],attackStage:0,defenseStage:0,
  spreadTargets:1,weather:'neutral',attackModifiers:[],defenseModifiers:[],powerModifiers:[],finalModifiers:[],
  critical:false,ignoreAttackStage:false,ignoreDefenseStage:false,burnPenalty:false,abilityImmune:false,adaptability:false,...overrides};
}

// KO odds conditional on independent landed hits, identical rolls and unchanged
// conditions. Stop after each KO; no residual damage, healing, sash, crit chance,
// accuracy, variable power or subsequent state transitions inferred.
export function koDistribution(rolls,currentHP,hits=3){
 if(!Array.isArray(rolls)||rolls.length!==16||rolls.some(v=>!integer(v,0,1000000000))||
  !integer(currentHP,1,65535)||!integer(hits,1,3))throw Error('Invalid KO distribution');
 let alive=new Map([[currentHP,1]]),total=1;
 const result=[];
 for(let i=1;i<=hits;i++){
  const next=new Map();total*=16;
  for(const [hp,count] of alive)for(const damage of rolls)if(damage<hp)next.set(hp-damage,(next.get(hp-damage)||0)+count);
  const survivors=[...next.values()].reduce((a,b)=>a+b,0);
  result.push({hits:i,koCombinations:total-survivors,totalCombinations:total,probability:(total-survivors)/total});
  alive=next;
 }
 return result;
}

// Hot-loop port: identical arithmetic, without building a multi-hit distribution.
export function resolvedDamageRolls(input){
 const x=checked(input);
 const attackStage=x.ignoreAttackStage||(x.critical&&x.attackStage<0)?0:x.attackStage;
 const defenseStage=x.ignoreDefenseStage||(x.critical&&x.defenseStage>0)?0:x.defenseStage;
 const attack=Math.max(1,fixedStat(x.attack,attackStage,x.attackModifiers));
 const defense=Math.max(1,fixedStat(x.defense,defenseStage,x.defenseModifiers));
 const power=Math.max(1,roundFixed(x.power,chain(x.powerModifiers)));
 const baseDamage=Math.floor(Math.floor(22*power*attack/defense)/50)+2;
 const spread=x.spreadTargets>1?3072:ONE;
 const weather=x.weather==='sun'?(x.moveType==='Fire'?6144:x.moveType==='Water'?2048:ONE):
  x.weather==='rain'?(x.moveType==='Water'?6144:x.moveType==='Fire'?2048:ONE):ONE;
 const critical=x.critical?6144:ONE;
 const adjustedBase=roundFixed(roundFixed(roundFixed(baseDamage,spread),weather),critical);
 const stab=x.attackerTypes.includes(x.moveType)?(x.adaptability?8192:6144):ONE;
 const effectiveness=eff(x.moveType,x.defenderTypes);
 const immune=x.abilityImmune||effectiveness===0;
 const final=chain(x.finalModifiers);
 const rolls=Array.from({length:16},(_,i)=>{
  if(immune)return 0;
  const random=Math.floor(adjustedBase*(85+i)/100);
  const typed=Math.floor(roundFixed(random,stab)*effectiveness);
  const burned=x.burnPenalty?Math.floor(typed/2):typed;
  return Math.max(1,roundFixed(burned,final));
 });
 return {revision:DAMAGE_REVISION,scope:'resolved-ordinary-single-hit-candidate',immune,
  min:rolls[0],max:rolls[15],rolls,percent:{min:rolls[0]*100/x.maxHP,max:rolls[15]*100/x.maxHP},
  survivesGuaranteed:rolls[15]<x.currentHP,
  trace:{power,attack,defense,attackStage,defenseStage,baseDamage,spread:spread/ONE,
   weather:weather/ONE,critical:critical/ONE,adjustedBase,stab:stab/ONE,effectiveness,
   burn:x.burnPenalty?.5:1,final:final/ONE}};
}

export function calculateResolvedDamage(input){const r=resolvedDamageRolls(input);return {...r,ko:koDistribution(r.rolls,input.currentHP)};}
