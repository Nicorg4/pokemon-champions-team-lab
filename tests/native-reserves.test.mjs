import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {initializeBoard,simulateTurn,replaceFainted,actionCandidates,createDamageOracle,boardValue} from '../src/engine/native-turn.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
const roster=()=>{const {catalog,draft}=tacticalFixture();return createNativeCatalog(catalog).decisionRoster(draft);};
const get=(b,id)=>b.actors.find(a=>a.id===id);
const move=(actor,move,target=null,replacement=null)=>({actor,kind:'damage',move,target,replacement});
const sw=(actor,replacement)=>({actor,kind:'switch',replacement});
function init(o,r){return initializeBoard(o.slice(0,2),r.slice(0,2),null,null,{ownReserve:o.slice(2,4),rivalReserve:r.slice(2,4)});}
test('switch resolves before moves, attack follows field slot, no incoming action, HP/status/item persist',()=>{
 const o=roster(),r=roster();o[2].ability='intimidate';
 const b=init(o,r),oracle=createDamageOracle();get(b,'o1').hp=70;get(b,'o1').status='brn';get(b,'o1').consumed=true;get(b,'o1').stages.Atk=2;get(b,'o1').choiceLock='hit';
 const x=simulateTurn(b,[sw('o1','o3'),move('r1','hit','o1')],oracle);
 assert.equal(get(x,'o1'),undefined);assert.ok(x.trace.some(e=>e.type==='damage'&&e.to==='o3'));
 assert.equal(get(x,'r1').stages.Atk,-1);
 const benched=x.reserves.find(a=>a.id==='o1');assert.equal(benched.hp,70);assert.equal(benched.status,'brn');assert.equal(benched.consumed,true);assert.equal(benched.stages.Atk,0);assert.equal(benched.choiceLock,null);
 assert.equal(get(b,'o1').stages.Atk,2);
 const y=simulateTurn(x,[sw('o3','o1')],oracle);
 assert.equal(get(y,'o1').status,'brn');assert.equal(get(y,'o1').consumed,true);assert.ok(get(y,'o1').hp<70);
});
test('pivot damage then replacement, protected and immune targets prevent switching',()=>{
 const o=roster(),r=roster(),m=o[0].moves[0];
 o[0].moves=[{...m,id:'uturn',name:'U-turn',nativeEffect:{...m.nativeEffect,pivot:true}}];o[0].stats.Spe=250;
 const b=init(o,r),oracle=createDamageOracle();
 const x=simulateTurn(b,[move('o1','uturn','r1','o3'),move('r1','hit','o1')],oracle);
 assert.ok(x.trace.some(e=>e.type==='pivot'&&e.incoming==='o3'));
 assert.ok(x.trace.some(e=>e.type==='damage'&&e.to==='o3'));
 assert.equal(x.trace.filter(e=>e.type==='act'&&e.actor==='o3').length,0);
 const y=simulateTurn(b,[move('o1','uturn','r2','o3'),move('r2','protect')],oracle);
 assert.ok(get(y,'o1'));assert.ok(!get(y,'o3'));
 r[0].types=['Ghost'];const z=simulateTurn(init(o,r),[move('o1','uturn','r1','o3')],oracle);
 assert.ok(get(z,'o1'));assert.ok(!get(z,'o3'));
});
test('Parting Shot applies drops and switches only after successful effect',()=>{
 const o=roster(),r=roster();o[0].moves=[{...o[0].moves[0],id:'partingshot',category:'Status',name:'Parting Shot'}];
 let b=init(o,r),oracle=createDamageOracle(),x=simulateTurn(b,[move('o1','partingshot','r1','o3')],oracle);
 assert.equal(get(x,'r1').stages.Atk,-1);assert.equal(get(x,'r1').stages.SpA,-1);assert.ok(get(x,'o3'));assert.equal(get(x,'o3').first,true);
 r[0].ability='clearbody';x=simulateTurn(init(o,r),[move('o1','partingshot','r1','o3')],oracle);
 assert.ok(get(x,'o1'));assert.equal(get(x,'r1').stages.Atk,0);
});
test('forced replacement is explicit; entry effects apply and no duplicate bench reservation',()=>{
 const o=roster(),r=roster();o[2].ability='grassysurge';o[2].item='grassyseed';
 const b=init(o,r);get(b,'o1').hp=0;
 const x=replaceFainted(b,[{actor:'o1',replacement:'o3'}]);
 assert.equal(x.field.terrain,'grassy');assert.equal(get(x,'o3').stages.Def,1);assert.equal(get(x,'o3').first,true);
 assert.throws(()=>replaceFainted(b,[{actor:'o2',replacement:'o3'}]));
 assert.throws(()=>simulateTurn(init(o,r),[sw('o1','o3'),sw('o2','o3')],createDamageOracle()),/Duplicate/);
 assert.ok(actionCandidates(x,get(x,'o3')).some(a=>a.move==='fakeout'));
 assert.ok(Number.isFinite(boardValue(x,createDamageOracle()).score));
});
test('Commander host and passenger cannot switch; reserve mode does not enable old ranking pivots',()=>{
 const o=roster(),r=roster();o[0].num=977;o[1].num=978;o[1].ability='commander';
 const b=init(o,r);
 assert.ok(!actionCandidates(b,get(b,'o1')).some(a=>a.kind==='switch'));
 assert.ok(!actionCandidates(b,get(b,'o2')).some(a=>a.kind==='switch'));
 assert.ok(!actionCandidates(initializeBoard(o.slice(0,2),r.slice(0,2)),get(b,'o1')).some(a=>a.kind==='switch'));
});

test('freshly switched actor retains Fake Out for its next move opportunity; helping hand follows ally slot',()=>{
 const o=roster(),r=roster();o[1].moves=[{...o[1].moves[0],id:'helpinghand',category:'Status',priority:5,target:'adjacentAlly'}];
 const b=init(o,r),oracle=createDamageOracle();
 const x=simulateTurn(b,[sw('o1','o3'),move('o2','helpinghand','o1')],oracle);
 assert.ok(actionCandidates(x,get(x,'o3')).some(a=>a.move==='fakeout'));
 const y=simulateTurn(x,[move('o3','fakeout','r1'),move('r1','tailwind')],oracle);
 assert.equal(y.field.rival.tailwind,0);assert.equal(get(y,'o3').first,false);
});

test('explicit plans cannot select an opposing bench member or issue a bench action',()=>{
 const b=init(roster(),roster());
 assert.throws(()=>simulateTurn(b,[sw('o1','r3')],createDamageOracle()),/Invalid planned replacement/);
 assert.throws(()=>simulateTurn(b,[move('o3','hit','r1')],createDamageOracle()),/field slot/);
});
