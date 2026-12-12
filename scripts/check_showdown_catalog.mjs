// Actual pinned upstream execution; generated data stays private, no user files.
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {openSource,projectCatalog,validateDraft,REVISION} from './showdown-source.mjs';
const source=openSource(process.argv[2]),catalog=projectCatalog(source);
assert.equal(catalog.provenance.revision,REVISION);
assert.equal(catalog.provenance.officialLegality,'unknown');
assert.ok(catalog.counts.sourceSelectable>=200);
assert.ok(catalog.counts.sourceWithMovePool>=200);
const indexed=new Map(catalog.species.map(s=>[s.id,s]));
const moves=new Map(catalog.moves.map(m=>[m.id,m]));
assert.equal(indexed.size,catalog.species.length);
assert.equal(moves.size,catalog.moves.length);
for(const m of catalog.moves)assert.equal(m.name,source.dex.moves.get(m.id).name);
assert.ok(indexed.get('tatsugiri')?.num===978);
assert.ok(indexed.get('regieleki')?.learnset?.includes('thunderbolt'));
assert.equal(indexed.get('rotomwash')?.num,indexed.get('rotomheat')?.num);
assert.ok(catalog.items.some(x=>Object.keys(x.megaStone).length));
assert.ok(catalog.moves.every(x=>x.category&&x.target&&x.type));
const names=['venusaur','charizard','blastoise','beedrill','pidgeot','arbok'];
const items=['Sitrus Berry','Leftovers','Choice Scarf','Life Orb','Focus Sash','Rocky Helmet'];
const draft={name:'Synthetic source fixture',members:names.map((key,i)=>{
 const s=indexed.get(key);assert.ok(s&&!s.nonstandard&&!s.sourceBanned&&s.learnset?.length>=4);
 const ability=source.dex.abilities.get(s.abilities[0]).name;
 const choices=s.learnset.filter(k=>moves.has(k)&&!moves.get(k).nonstandard&&!moves.get(k).explicitBan).slice(0,4).map(k=>moves.get(k).name);
 assert.equal(choices.length,4);
 return {name:s.name,item:items[i],ability,nature:'Hardy',megaForm:'',megaAbility:'',points:{HP:2,Atk:32,Def:0,SpA:0,SpD:0,Spe:32},moves:choices};
})};
const before=JSON.stringify(draft);
const native=createNativeCatalog(catalog);
const projected=native.auditTeam(draft);
assert.equal(projected.projectionCheck,'pass',JSON.stringify(projected));
assert.equal(native.lists().species.length,catalog.counts.sourceSelectable);
const profile=native.profileTeam(draft);
assert.equal(profile.profiles.length,1);assert.equal(profile.profiles[0].defense.length,18);
const megaRows=catalog.species.filter(s=>s.mega&&!s.nonstandard&&!s.sourceBanned&&/^(.+?)[ -]Mega(?:[ -](.+))?$/i.test(s.name));
for(const s of megaRows){
 const m=s.name.match(/^(.+?)[ -]Mega(?:[ -](.+))?$/i),alias='Mega '+m[1]+(m[2]?' '+m[2]:'');
 assert.equal(native.getOptions(alias)?.species.id,s.id,alias);
}
assert.ok(megaRows.length>50);
const candidate=draft.members.flatMap((a,i)=>a.moves.map(name=>({a,i,name,m:source.dex.moves.get(name)}))).find(x=>moves.get(x.m.id)?.damagePrefill?.eligible);
assert.ok(candidate,'No ordinary move in the actual fixture');
const prepared=native.prepareDamage({attacker:candidate.a,defender:draft.members[(candidate.i+1)%6],move:candidate.name});
assert.equal(prepared.input.power,candidate.m.basePower);
assert.equal(prepared.input.spreadTargets,1);
for(const id of ['bodypress','foulplay','seismictoss','doublehit','psyshock']){
 const m=moves.get(id);if(m)assert.equal(m.damagePrefill.eligible,false,id);
}

const good=validateDraft(source,draft);
assert.equal(good.sourceValidation,'pass',JSON.stringify(good.errors));assert.equal(JSON.stringify(draft),before);
const edit=fn=>{const copy=JSON.parse(before);fn(copy);return validateDraft(source,copy);};
for(const result of [
 edit(d=>{d.members[1]={...d.members[0],item:items[1]};}),
 edit(d=>{d.members[1].item=d.members[0].item;}),
 edit(d=>{d.members[0].points.Def=1;}),
 edit(d=>{d.members[0].moves[0]='Not a real move';}),
 edit(d=>{d.members[0].megaForm='Charizard-Mega-X';d.members[0].megaAbility='Tough Claws';}),
 edit(d=>{d.members[0].moves[0]='Spacial Rend';}),
 edit(d=>{d.members[0].item='Clear Amulet';})
])assert.equal(result.sourceValidation,'fail',JSON.stringify(result));
console.log(JSON.stringify({status:'PASS',counts:catalog.counts,positiveTeams:1,negativeTeams:7,nativeProjection:true,nativeDamagePrefill:true,nativeProfile:true,megaAliases:megaRows.length,officialLegality:'unknown',legacyKernel:false}));
