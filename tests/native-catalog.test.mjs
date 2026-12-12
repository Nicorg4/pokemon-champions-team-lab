import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {nativeFixture} from './native-fixture.mjs';
const setup=()=>{const {catalog,draft}=nativeFixture();return {catalog,draft,k:createNativeCatalog(catalog)};};
test('projected audit computes stats without certifying official legality or upstream validation',()=>{
 const {k,draft}=setup();const r=k.auditTeam(draft);assert.equal(r.projectionCheck,'pass');
 assert.equal(r.officialLegality,'unknown');assert.equal(r.upstreamTeamValidator,'not-run');
 assert.deepEqual(r.rows[0].build.stats,{HP:177,Atk:152,Def:120,SpA:120,SpD:120,Spe:152});
 assert.equal(r.rows[0].build.points,66);
});
test('source facts are detached from caller and returned lists',()=>{
 const {k,catalog,draft}=setup();catalog.species[0].baseStats.Atk=1;
 k.lists().species[0].baseStats.Atk=2;k.getOptions('Unit 0').species.baseStats.Atk=3;
 assert.equal(k.auditTeam(draft).rows[0].build.stats.Atk,152);
});
test('unknown missing move pool does not become an illegal or confirmed move',()=>{
 const {catalog,draft}=setup();catalog.species[0].learnset=null;
 const r=createNativeCatalog(catalog).auditTeam(draft);assert.equal(r.projectionCheck,'unknown');assert.equal(r.errors.length,0);assert.equal(r.unknown.length,4);
});
test('item and species duplicate identity checks are canonical',()=>{
 const {k,draft}=setup();draft.members[1].name='unit0';draft.members[1].item='item0';
 const r=k.auditTeam(draft);assert.equal(r.projectionCheck,'fail');assert.ok(r.errors.some(x=>x.includes('Species Clause')));assert.ok(r.errors.some(x=>x.includes('item duplicado')));
});
test('same national species different selectable form still conflicts',()=>{
 const {catalog,draft}=setup();catalog.species.push({...catalog.species[0],id:'alternate',name:'Alternate'});draft.members[1].name='Alternate';
 assert.ok(createNativeCatalog(catalog).auditTeam(draft).errors.some(x=>x.includes('Species Clause')));
});
test('explicit Mega can coexist with another candidate, but battle-only base rejected',()=>{
 const {k,draft}=setup();Object.assign(draft.members[0],{item:'Stone',megaForm:'Unit 0 Mega',megaAbility:'Mega'});
 const good=k.auditTeam(draft);assert.equal(good.projectionCheck,'pass');assert.equal(good.rows[0].build.mega.stats.Atk,192);
 draft.members[0].name='Unit 0 Mega';assert.equal(k.auditTeam(draft).projectionCheck,'fail');
});
test('stone without explicit form, wrong ability and overbudget rejected',()=>{
 const {k,draft}=setup();draft.members[0].item='Stone';draft.members[1].ability='Mega';draft.members[2].points.Def=1;
 assert.equal(k.auditTeam(draft).errors.length,3);
});
test('nonstandard item and move filtered and rejected',()=>{
 const {catalog,draft}=setup();catalog.items[0].nonstandard='Past';catalog.moves[0].nonstandard='Past';
 const k=createNativeCatalog(catalog);assert.equal(k.lists().items.length,6);assert.equal(k.getOptions('unit0').moves.length,3);assert.equal(k.auditTeam(draft).projectionCheck,'fail');
});
test('prefill exact stats and typing, explicit Mega; no inferred modifier or spread',()=>{
 const {k,draft}=setup();const a=draft.members[0],d=draft.members[1];Object.assign(a,{item:'Stone',megaForm:'Unit 0 Mega',megaAbility:'Mega'});
 const x=k.prepareDamage({attacker:a,defender:d,move:'hit',attackerMega:true});
 assert.equal(x.input.attack,192);assert.equal(x.input.defense,121);assert.deepEqual(x.input.attackerTypes,['Fire']);
 assert.equal(x.input.spreadTargets,1);assert.deepEqual(x.input.attackModifiers,[]);assert.equal(x.defenderBase.HP,101);
 assert.throws(()=>k.prepareDamage({attacker:a,defender:d,move:'guard'}));
});
test('catalog rejects wrong provenance, malformed stats, and conflicting identities',()=>{
 for(const mutate of [c=>c.provenance.revision='wrong',c=>c.species[0].baseStats.HP=0,c=>c.species.push({...c.species[0],name:'Conflict'})]){
  const {catalog}=setup();mutate(catalog);assert.throws(()=>createNativeCatalog(catalog));
 }
});
test('dynamic/fixed/multihit metadata blocks ordinary damage prefill',()=>{
 for(const flag of ['variablePower','fixedDamage','multihit']){
  const {catalog,draft}=setup();catalog.moves[0][flag]=true;const k=createNativeCatalog(catalog);
  assert.throws(()=>k.prepareDamage({attacker:draft.members[0],defender:draft.members[1],move:'hit'}));
 }
});

test('legacy projection without explicit damage metadata or special rules cannot prefill',()=>{
 for(const mutate of [m=>delete m.damagePrefill,m=>m.damagePrefill={eligible:false,reasons:['special-stat-or-damage-rules']}]){
  const {catalog,draft}=setup();mutate(catalog.moves[0]);const k=createNativeCatalog(catalog);
  assert.equal(k.auditTeam(draft).projectionCheck,'pass');
  assert.throws(()=>k.prepareDamage({attacker:draft.members[0],defender:draft.members[1],move:'hit'}));
 }
});

test('legacy form order and explicit base forme aliases use source data without guessing',()=>{
 const {catalog,draft}=nativeFixture();catalog.species[1].baseForm='Original';
 const k=createNativeCatalog(catalog);Object.assign(draft.members[0],{item:'Stone',megaForm:'Mega Unit 0',megaAbility:'Mega'});
 draft.members[1].name='Unit 1 Original';const before=JSON.stringify(draft),r=k.canonicalDraft(draft);
 assert.equal(r.draft.members[0].megaForm,'Unit 0 Mega');assert.equal(r.draft.members[1].name,'Unit 1');
 assert.equal(r.changes.length,2);assert.equal(k.auditTeam(r.draft).projectionCheck,'pass');assert.equal(JSON.stringify(draft),before);
 assert.equal(k.getOptions('Mega Unit'),null);
});

test('native speed prefill preserves nature, exact form and remaining budget',()=>{
 const {catalog,draft}=nativeFixture();catalog.species.at(-1).baseStats.Spe=150;
 const k=createNativeCatalog(catalog),a=draft.members[0],d=draft.members[1];
 Object.assign(a,{item:'Stone',megaForm:'Unit 0 Mega',megaAbility:'Mega'});
 const r=k.prepareSpeed({attacker:a,defender:d,attackerMega:true});
 assert.equal(r.own.base,150);assert.equal(r.opponent.base,101);assert.equal(r.own.points,32);assert.equal(r.maxPoints,32);
 assert.deepEqual(r.own.modifiers,[]);assert.equal(r.own.priority,0);
 a.points.Spe=10;a.points.Def=20;
 assert.equal(k.prepareSpeed({attacker:a,defender:d}).maxPoints,12);
});

test('damage benchmark budgets reserve the points in all other stats',()=>{
 const {catalog,draft}=nativeFixture();const k=createNativeCatalog(catalog),a=draft.members[0],d=draft.members[1];
 a.points.Atk=12;a.points.Def=20;
 d.points.HP=12;d.points.Atk=10;d.points.Def=12;d.points.Spe=32;
 const r=k.prepareDamage({attacker:a,defender:d,move:'hit'});
 assert.equal(r.offensiveBudget,12);assert.equal(r.bulkBudget,24);
 d.points={HP:0,Atk:0,Def:0,SpA:0,SpD:0,Spe:0};
 assert.equal(k.prepareDamage({attacker:a,defender:d,move:'hit'}).bulkBudget,64);
});
