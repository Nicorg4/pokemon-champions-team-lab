import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
import {prepareCases,resolveReveal} from '../scripts/prepare_native_review.mjs';
import {readCases} from '../scripts/compare_native_private.mjs';
function fixture(){
 const {catalog,draft}=tacticalFixture();
 catalog.species.find(s=>s.id==='unit0mega').name='Unit 0-Mega';
 const k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name);
 const log=(id,reveal)=>({id,team:'test',previewRivals:names.map(name=>({name})),rivalLead:reveal,
  result:'Victoria',recommended:{names:['future']},rivals:[{name:'future'}],battleTimeline:{turns:[]}});
 return {k,draft,names,backup:{teams:{test:{}},state:{engineVersion:51,dataSchemaVersion:36,logs:[
  log('direct',[names[0],names[1]]),log('mega',['Mega Unit 0',names[2]]),log('bad',['Mega Unit 0 X',names[2]]),log('dup',[names[0],'Mega Unit 0'])]}}};
}
test('catalog source Mega alias maps only reveal to unique base preview slot',()=>{
 const {k,draft,names,backup}=fixture(),before=JSON.stringify(backup);
 const p=prepareCases(k,backup,draft,'test'),rows=readCases(p);
 assert.equal(rows.length,2);assert.equal(p.report.excluded,2);
 assert.deepEqual(rows[1].rivals,names);assert.deepEqual(rows[1].reveal,[1,3]);
 assert.equal(rows[1].context.identityResolution[0].kind,'source-mega-stone-form-identity');
 assert.equal(rows[1].context.megaActivation,'not-inferred');
 assert.equal(rows[1].actualSelection,undefined);assert.equal(rows[1].rivalDraft,undefined);
 assert.ok(!JSON.stringify(rows).includes('Victoria'));assert.ok(!JSON.stringify(rows).includes('future'));
 assert.equal(JSON.stringify(backup),before);
});
test('invalid current build or missing/ambiguous identity is not repaired from historical outcomes',()=>{
 const {k,draft,names,backup}=fixture();draft.members[0].moves[0]='unrecognized';
 const p=prepareCases(k,backup,draft,'test');
 assert.equal(p.cases.length,0);assert.equal(p.report.reason,'current-build-audit-failed');
 assert.throws(()=>resolveReveal(k,k.previewFacts(names),[names[0],'Mega Unit 0']),/Duplicate/);
 assert.throws(()=>prepareCases(k,backup,draft,'unknown'),/team key/);
});
