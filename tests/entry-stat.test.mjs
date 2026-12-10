import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEntryBoard,applyEntryEvent} from '../src/engine/entry-state.mjs';
import {projectEntryAction} from '../src/engine/entry-projection.mjs';
import {stagedStat,fixedModifierChain,fixedStat,resolvedSpeedStat,resolvedOffenseModifier} from '../src/engine/entry-stat.mjs';
const board=()=>createEntryBoard([{id:'a',side:'ours',slot:0,speciesNumber:486,ability:'Slow Start'},{id:'r',side:'rival',slot:0,speciesNumber:1,ability:'Other'}]);
const active=()=>applyEntryEvent(board(),{type:'activate',id:'a'});
const project=(b,category)=>projectEntryAction(b,{actorId:'a',kind:'move',category,target:{kind:'single',slot:0}});
test('stage arithmetic floors before modifier chain',()=>{
 assert.deepEqual([-6,-2,-1,0,1,2,6].map(s=>stagedStat(123,s)),[30,61,82,123,184,246,492]);
 assert.equal(fixedStat(123,1,[2048]),92);
 assert.equal(fixedStat(123,-2,[2048]),30);
});
test('fixed chain matches M11 rounding for all supported stages and representative modifiers',()=>{
 const mods=[[],[2048],[6144],[6144,2048],[5325],[5325,6144],[4915,2048]];
 for(const base of [1,2,99,123,137,255,511])for(let stage=-6;stage<=6;stage++)for(const m of mods){
  const expected=Math.ceil(Math.floor(base*(stage>=0?(2+stage)/2:2/(2-stage)))*m.reduce((a,b)=>Math.floor((a*b+2048)/4096),4096)/4096-.5);
  // JS Math.ceil can represent a mathematical zero as -0.
  assert.equal(fixedStat(base,stage,m),expected===0?0:expected);
 }
 assert.equal(fixedModifierChain([6144,2048]),3072);
 assert.equal(fixedStat(123,0,[2048]),61);
});
test('resolved speed uses explicit timer and stage once; no inferred ability activation',()=>{
 let b=active();
 assert.equal(resolvedSpeedStat(board(),'a',123).stat,123);
 assert.equal(resolvedSpeedStat(b,'a',123).stat,61);
 b=applyEntryEvent(b,{type:'stages',id:'a',delta:{Spe:2}});
 assert.equal(resolvedSpeedStat(b,'a',123).stat,123);
 assert.equal(resolvedSpeedStat(b,'a',123,[6144]).stat,184);
 for(let turn=1;turn<=5;turn++)b=applyEntryEvent(b,{type:'end-turn',turn});
 assert.equal(resolvedSpeedStat(b,'a',123).stat,246);
});
test('offensive modifier is only a resolved physical stat factor',()=>{
 assert.equal(resolvedOffenseModifier(project(active(),'physical'),'r'),2048);
 assert.equal(resolvedOffenseModifier(project(active(),'special'),'r'),4096);
 assert.equal(resolvedOffenseModifier(project(board(),'physical'),'r'),4096);
 assert.throws(()=>resolvedOffenseModifier(project(active(),'physical'),'missing'),/not resolved/);
});
test('unsupported numeric state fails explicitly',()=>{
 for(const n of [0,-1,Infinity,1.5,65536])assert.throws(()=>stagedStat(n,0));
 for(const s of [-7,7,.5,NaN])assert.throws(()=>stagedStat(100,s));
 for(const m of [[0],[-1],[1.5],[Infinity],[65535,65535]])assert.throws(()=>fixedModifierChain(m));
});
