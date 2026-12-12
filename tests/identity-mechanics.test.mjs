import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizePokemonName as normalize,createIdentityLookup} from '../src/knowledge/identity.mjs';
import {createMechanicLookup,createMoveCoverage} from '../src/knowledge/mechanic-lookup.mjs';
const roster=[{name:'Sample',id:'sample'},{name:'Mega Sample X',id:'sample-mega-x'},{name:'Mega Sample Y',id:'sample-mega-y'},{name:'Other Eternal',id:'other-eternal'},{name:'Mega Other',id:'other-mega'},{name:'Sample Alola',id:'sample-alola'}];
const identity=createIdentityLookup({roster,megaFallbacks:{'other eternal':'mega other'}});
test('normalization and regional and Mega aliases preserve exact identity',()=>{
  assert.equal(normalize('Pókemon de Alola'),'pokemon alola');
  assert.equal(identity.findPokemonByName('Alolan Sample'),roster[5]);
  assert.equal(identity.findPokemonByName('Sample Mega Y'),roster[2]);
  assert.equal(identity.canonicalOpponentId('Sample Mega Y'),'sample');
  assert.equal(identity.findPokemonByName('unknown'),null);
});
test('Mega selection distinguishes explicit form, stone suffix, and false flag',()=>{
  assert.equal(identity.inferMegaFormForMember({name:'Sample',item:'Sampleite Y'}),'Mega Sample Y');
  assert.equal(identity.inferMegaFormForMember({name:'Sample',item:'Sampleite Z'}),'');
  assert.equal(identity.inferMegaFormForMember({name:'Sample',isMega:false,megaForm:'Mega Sample X'}),'');
  assert.equal(identity.inferMegaFormForMember({name:'Sample',megaForm:'Sample Mega X'}),'Mega Sample X');
  assert.equal(identity.inferMegaFormForMember({name:'Other Eternal',isMega:true}),'Mega Other');
  assert.equal(identity.isMegaStone('Eviolite'),false);
  assert.equal(identity.isMegaStone('Inventedite'),true); // recognition heuristic, not proof of legality
});
const moves={'Test Attack':{name:'Test Attack',type:'Fire',power:80,category:'special',tags:[]},'Test Control':{name:'Test Control',type:'Normal',power:0,category:'status',tags:['speed-reversal']},'Test Unknown Status':{type:'Normal',category:'status'},'Test Variable':{name:'Test Variable',type:'Normal',power:20,category:'physical',tags:['variable-hit']}};
const moveKnowledge=name=>Object.entries(moves).find(([key])=>normalize(key)===normalize(name))?.[1]||null;
const mechanics=createMechanicLookup({items:{'Test Item':{tags:[]}},abilities:{'test ability':{tags:[]}},itemAliases:{'test item':'Test Item'},abilityAliases:{'test ability':'Test Ability'},moveAliases:{'test alias':'Test Attack'},moveCatalog:moves,moveKnowledge,normalize});
const coverage=createMoveCoverage({moveKnowledge,ownMoveMeta:{},damageMoveMeta:({name})=>moveKnowledge(name),normalize});
test('canonical mechanics distinguish names and misses',()=>{
  assert.equal(mechanics.canonicalItemName(' TEST ITEM '),'Test Item');
  assert.equal(mechanics.canonicalAbilityName('test ability'),'Test Ability');
  assert.equal(mechanics.canonicalMoveName('test alias'),'Test Attack');
  assert.equal(mechanics.canonicalMoveName('Test Item'),'');
  assert.equal(mechanics.canonicalOrRawMoveName('unknown'),'unknown');
  assert.equal(mechanics.itemKnowledge('unknown'),null);
});
test('move coverage retains conditional and heuristic semantics',()=>{
  assert.equal(coverage.vMoveCoverage('Test Attack').level,'damage');
  assert.equal(coverage.vMoveCoverage('Test Control').level,'tactical');
  assert.equal(coverage.vMoveCoverage('Test Unknown Status').level,'partial');
  assert.equal(coverage.vMoveCoverage('Test Variable').level,'partial');
  assert.equal(coverage.vMoveCoverage('unknown').level,'missing');
  assert.ok(coverage.v3rMoveCapabilities('Test Control').has('trick-room'));
});
