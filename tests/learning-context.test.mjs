import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {projectLearningContext} from '../src/domain/learning-context.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
function fixture(){
 const {catalog,draft}=tacticalFixture();
 const rivals=draft.members.map(x=>x.name);
 return {catalog,input:{draft,rivals,catalogSha256:'a'.repeat(64),season:'S',regulation:'M-D'}};
}
test('project actual build mechanics, exact stats and unknown rival possibilities separately',()=>{
 const {catalog,input}=fixture(),k=createNativeCatalog(catalog),before=structuredClone(input);
 const p=projectLearningContext(k,input);
 assert.deepEqual(input,before);assert.equal(p.rankingActive,false);
 assert.equal(p.rival.kind,'source-possibilities');assert.ok(p.rival.members[0].possibleRoles.includes('kind:trickroom'));
 assert.ok(!p.own[0].roles.includes('kind:trickroom'));
 assert.ok(p.own[0].roles.includes('first-turn-only'));assert.ok(p.own[0].roles.includes('damage:Special:Water'));
 assert.equal(p.own[0].base.stats.Spe,k.decisionRoster(input.draft)[0].stats.Spe);
 const provided=projectLearningContext(k,{...input,rivalDraft:input.draft});
 assert.equal(provided.rival.kind,'caller-provided-builds');assert.ok(!provided.rival.members[0].roles.includes('kind:trickroom'));
 assert.throws(()=>projectLearningContext(k,{...input,rivalDraft:{...input.draft,members:[...input.draft.members].reverse()}}),/does not match/);
});
test('different stat allocation and item do not disappear behind same role signature',()=>{
 const {catalog,input}=fixture(),k=createNativeCatalog(catalog),a=projectLearningContext(k,input);
 const changed=structuredClone(input);changed.draft.members[0].points.Spe=31;
 changed.draft.members[0].points.Def=1;changed.draft.members[0].item='Item 0';
 const b=projectLearningContext(k,changed);
 assert.deepEqual(a.own[0].roles,b.own[0].roles);
 assert.notDeepEqual(a.own[0].base.stats,b.own[0].base.stats);assert.notEqual(a.own[0].item,b.own[0].item);
 assert.deepEqual(a.own.slice(1),b.own.slice(1));
});
test('role projection records unmodeled moves and separate base/Mega modes',()=>{
 const {catalog,input}=fixture(),k=createNativeCatalog(catalog);
 input.draft.members[0].item='Stone';input.draft.members[0].megaForm='Unit 0 Mega';input.draft.members[0].megaAbility='Mega';
 const p=projectLearningContext(k,input);
 assert.equal(p.own[0].base.types[0],'Normal');assert.equal(p.own[0].mega.types[0],'Fire');
 assert.deepEqual(p.modes.map(x=>x.activeMega),[null,1]);
 const changed=structuredClone(catalog);changed.moves.find(x=>x.id==='wave').nativeEffect.unsupported=true;
 const q=projectLearningContext(createNativeCatalog(changed),input);
 assert.equal(q.own[0].moves.find(x=>x.id==='wave').supported,false);
 assert.ok(!q.own[0].roles.includes('damage:Special:Water'));
});
