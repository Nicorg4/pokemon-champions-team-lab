import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {capabilityProfile,moveCapability} from '../src/engine/native-capabilities.mjs';
import {damageInput,calculateResolvedDamage,resolvedDamageRolls} from '../src/domain/resolved-damage.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
test('catalog decision facts preserve detached builds and six exact rivals',()=>{
 const {catalog,draft}=tacticalFixture(),k=createNativeCatalog(catalog),r=k.decisionRoster(draft);
 assert.equal(r.length,6);assert.equal(r[0].stats.Atk,152);r[0].stats.Atk=1;
 assert.equal(k.decisionRoster(draft)[0].stats.Atk,152);
 assert.equal(k.previewFacts(draft.members.map(x=>x.name)).length,6);
 assert.throws(()=>k.previewFacts(Array(6).fill('Unit 0')));
});
test('capabilities are derived from build moves; unknown effects are explicit',()=>{
 const {catalog,draft}=tacticalFixture(),r=createNativeCatalog(catalog).decisionRoster(draft);
 const p=capabilityProfile(r[0]);assert.deepEqual(p.physical,['hit','fakeout']);assert.deepEqual(p.special,['wave']);
 assert.ok(p.control.some(x=>x.id==='tailwind'));assert.equal(p.abilityCoverage,'unmodeled');
 const missing={...r[0].moves[0]};delete missing.nativeEffect;assert.equal(moveCapability(missing).supported,false);
 const pivot={...r[0].moves[0],nativeEffect:{...r[0].moves[0].nativeEffect,pivot:true}};
 assert.equal(moveCapability(pivot).reason,'pivot-replacement-not-modeled');
});
test('hot-loop damage port equals complete calculator without KO distribution',()=>{
 for(const input of [damageInput(),damageInput({critical:true,attackStage:2}),damageInput({abilityImmune:true})]){
  const {ko,...full}=calculateResolvedDamage(input);assert.deepEqual(resolvedDamageRolls(input),full);assert.equal(ko.length,3);
 }
});
