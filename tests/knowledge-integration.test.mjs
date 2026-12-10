import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createKnowledge} from '../src/knowledge/knowledge.mjs';
function fixture(){
 const moveCatalog=Object.fromEntries(['A','B','C','D'].map(name=>[name,{name,type:'Fire',category:'special',power:80,tags:[]}]));
 const roster=[{name:'Fixture',id:'fixture',t1:'Fire',t2:'None'}];
 return {roster,megaFallbacks:{},core:{fixture:{stats:[100,100,100,100,100,100],abilities:['Test Ability'],types:['Fire']}},capabilities:{},learnsets:{fixture:{moves:['A','B','C','D']}},speciesAliases:{},ambiguousForms:new Set(),moveCatalog,items:{'Test Item':{}},abilities:{'test ability':{}},itemAliases:{'test item':'Test Item'},abilityAliases:{'test ability':'Test Ability'},moveAliases:{},ownMoveMeta:{},damageMoveMeta:({name})=>moveCatalog[name],baseOverrides:{},previewNames:new Set(['Fixture']),natureEffects:{Hardy:[null,null]}};
}
const member={name:'Fixture',nature:'Hardy',stats:'32 HP/32 SpA/2 Spe',ability:'Test Ability',item:'Test Item',moves:['A','B','C','D'].map(name=>({name}))};
test('composed knowledge works on a synthetic roster without browser or history',()=>{
 const k=createKnowledge(fixture());assert.equal(k.calculateOwnBattleStats(member).HP,207);
 assert.equal(k.vBuildAudit(member).ready,true);assert.equal(k.vMoveCoverage('A').level,'damage');
 assert.equal(k.vBuildAudit({...member,stats:'99 HP'}).ready,false);
 assert.equal(k.vBuildAudit({...member,name:'Unknown'}).ready,false);
});
test('separate catalog snapshots do not share indexes',()=>{
 const one=fixture(),two=fixture();two.moveCatalog.A={...two.moveCatalog.A,power:120};
 const first=createKnowledge(one),second=createKnowledge(two);
 assert.equal(first.moveKnowledge('A').power,80);assert.equal(second.moveKnowledge('A').power,120);
});
