import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teamTypeProfiles} from '../src/domain/team-type-profile.mjs';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {nativeFixture} from './native-fixture.mjs';
const fixture=()=>Array.from({length:6},(_,i)=>({slot:i+1,name:'Unit '+i,types:i===0?['Fire','Flying']:i===1?['Ground']:['Normal'],speed:120+i,attacks:[{name:'Attack',type:i===0?'Fire':'Normal'}],mega:i<2?{name:'Mega '+i,types:['Water'],speed:180+i}:null}));
test('separate no-Mega and one-Mega profiles never combine forms',()=>{
 const x=fixture(),before=JSON.stringify(x),p=teamTypeProfiles(x);
 assert.deepEqual(p.map(x=>x.activeMega),[null,1,2]);
 assert.deepEqual(p[1].members[0].types,['Water']);assert.deepEqual(p[1].members[1].types,['Ground']);
 assert.deepEqual(p[2].members[0].types,['Fire','Flying']);assert.equal(JSON.stringify(x),before);
});
test('type defense distinguishes immunity, resistance, weakness and 4x weakness',()=>{
 const r=teamTypeProfiles(fixture())[0];
 const rock=r.defense.find(x=>x.type==='Rock'),electric=r.defense.find(x=>x.type==='Electric');
 assert.deepEqual(rock.quadWeak,[1]);assert.deepEqual(rock.resist,[2]);assert.deepEqual(electric.immune,[2]);
 assert.equal(electric.rows.find(x=>x.slot===2).multiplier,0);
 for(const row of r.defense)assert.equal(row.weak.length+row.resist.length+row.immune.length+row.neutral.length,6);
});
test('offense counts real listed move types and STAB changes with selected Mega',()=>{
 const r=teamTypeProfiles(fixture());
 assert.deepEqual(r[0].offense.find(x=>x.type==='Grass').stabSuperEffective,[1]);
 assert.deepEqual(r[1].offense.find(x=>x.type==='Grass').superEffective,[1]);
 assert.deepEqual(r[1].offense.find(x=>x.type==='Grass').stabSuperEffective,[]);
 assert.deepEqual(r[0].offense.find(x=>x.type==='Ghost').superEffective,[]);
});
test('speed order uses raw stats and retains ties, not order probability',()=>{
 const x=fixture();x[0].speed=x[1].speed=150;
 const r=teamTypeProfiles(x);assert.deepEqual(r[0].speedOrder.slice(0,2).map(x=>x.slot),[1,2]);
 assert.equal(r[1].speedOrder[0].speed,180);
});
test('profile fails closed on malformed or duplicate slots',()=>{
 const x=fixture();x[1].slot=1;assert.throws(()=>teamTypeProfiles(x));assert.throws(()=>teamTypeProfiles(fixture().slice(1)));
});
test('native coverage excludes status and flags unsupported damaging moves explicitly',()=>{
 const {catalog,draft}=nativeFixture();catalog.moves[0].damagePrefill={eligible:false,reasons:['conditional']};
 const k=createNativeCatalog(catalog);const r=k.profileTeam(draft);
 assert.equal(r.omitted.length,6);assert.ok(r.omitted.every(x=>x.move==='hit'));
 assert.equal(r.profiles[0].members[0].attacks.length,2);
 draft.members[1].item=draft.members[0].item;assert.throws(()=>k.profileTeam(draft));
});
