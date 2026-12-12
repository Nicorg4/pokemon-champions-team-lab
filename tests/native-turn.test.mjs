import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {initializeBoard,actionCandidates,simulateTurn,createDamageOracle,actorSpeed,boardValue} from '../src/engine/native-turn.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
const roster=()=>{const {catalog,draft}=tacticalFixture();return createNativeCatalog(catalog).decisionRoster(draft);};
const board=(o,r)=>initializeBoard(o||roster().slice(0,2),r||roster().slice(2,4));
const oracle=()=>createDamageOracle();
const a=(actor,move,target=null,kind='damage')=>({actor,move,target,kind});
const mon=(b,id)=>b.actors.find(x=>x.id===id);
test('Fake Out denies a pending action, Protect blocks hit, no second-turn Fake Out',()=>{
 const b=board(),r=simulateTurn(b,[a('o1','fakeout','r3'),a('r3','tailwind',null,'tailwind'),a('r4','protect',null,'protect'),a('o2','hit','r4')],oracle());
 assert.equal(r.field.rival.tailwind,0);assert.equal(mon(r,'r4').hp,mon(b,'r4').hp);
 assert.ok(r.trace.some(x=>x.type==='cancel'&&x.actor==='r3'));assert.ok(!actionCandidates(r,mon(r,'o1')).some(x=>x.move==='fakeout'));
 assert.equal(mon(b,'r3').hp,mon(b,'r3').stats.HP);
});
test('Tailwind changes dynamic speed and Trick Room reverses next-turn speed order',()=>{
 const o=roster().slice(0,2),r=roster().slice(2,4);o[0].stats.Spe=200;o[1].stats.Spe=100;r[0].stats.Spe=150;
 const b=board(o,r),x=simulateTurn(b,[a('o1','tailwind',null,'tailwind'),a('o2','hit','r3'),a('r3','hit','o2')],oracle());
 const order=x.trace.filter(x=>x.type==='act').map(x=>x.actor);assert.deepEqual(order,['o1','o2','r3']);assert.equal(x.field.ours.tailwind,3);assert.equal(actorSpeed(x,mon(x,'o2')),200);
 const y=simulateTurn(b,[a('o2','trickroom',null,'trickroom')],oracle());assert.equal(y.field.trickRoom,4);
});
test('KO cancels action and spread retains two targets when one protects',()=>{
 const b=board();mon(b,'r3').hp=1;
 const r=simulateTurn(b,[a('o1','fakeout','r3'),a('r3','hit','o1')],oracle());
 assert.equal(mon(r,'r3').hp,0);assert.ok(r.trace.some(x=>x.type==='cancel'&&x.actor==='r3'));
 const x=simulateTurn(b,[a('r4','protect',null,'protect'),a('o2','wave')],oracle());
 assert.equal(mon(x,'r4').hp,mon(b,'r4').hp);
});
test('entry Intimidate, terrain and seed activation affect resolved stats',()=>{
 const o=roster().slice(0,2),r=roster().slice(2,4);o[0].ability='grassysurge';o[1].item='grassyseed';r[0].ability='intimidate';
 const b=board(o,r);assert.equal(b.field.terrain,'grassy');assert.equal(mon(b,'o2').stages.Def,1);
 assert.equal(mon(b,'o1').stages.Atk,-1);assert.equal(mon(b,'o2').consumed,true);
});
test('Commander integrates M12 target topology and action erasure',()=>{
 const o=roster().slice(0,2),r=roster().slice(2,4);o[0].num=977;o[0].ability='unaware';o[1].num=978;o[1].ability='commander';
 const b=board(o,r);assert.equal(mon(b,'o2').swallowedBy,'o1');assert.equal(mon(b,'o1').stages.Atk,2);
 assert.equal(actionCandidates(b,mon(b,'o2'))[0].kind,'unavailable');
 const x=simulateTurn(b,[a('r3','hit','o2'),a('o2','hit','r3')],oracle());
 assert.ok(x.trace.some(x=>x.type==='damage'&&x.to==='o1'));assert.ok(x.trace.some(x=>x.type==='cancel'&&x.actor==='o2'));
});
test('choice lock and screens persist, speed oracle cache is detached by input',()=>{
 const o=roster().slice(0,2);o[0].item='choiceband';const b=board(o),cache=oracle();
 const x=simulateTurn(b,[a('o1','hit','r3')],cache);
 assert.equal(mon(x,'o1').choiceLock,'hit');assert.ok(actionCandidates(x,mon(x,'o1')).every(x=>x.move==='hit'));
 const r1=cache.rolls(b,mon(b,'o1'),mon(b,'r3'),mon(b,'o1').moves[0],1);
 const r2=cache.rolls(b,mon(b,'o1'),mon(b,'r3'),mon(b,'o1').moves[0],1);
 assert.deepEqual(r1,r2);assert.ok(cache.metrics().hits>0);assert.ok(Number.isFinite(boardValue(x,cache).score));
});
test('priority blocker and Psychic Terrain stop grounded Fake Out',()=>{
 const o=roster().slice(0,2),r=roster().slice(2,4);r[0].ability='psychicsurge';
 const b=board(o,r),x=simulateTurn(b,[a('o1','fakeout','r3'),a('r3','tailwind',null,'tailwind')],oracle());
 assert.equal(mon(x,'r3').hp,mon(b,'r3').hp);assert.equal(x.field.rival.tailwind,3);
});
test('Mega form uses base entry and updates ability only on resolved transition',()=>{
 const o=roster().slice(0,2);o[0].ability='intimidate';o[0].mega={id:'testmega',name:'Mega test',stats:{...o[0].stats,Atk:200},types:['Fire'],ability:'drought'};
 const b=initializeBoard(o,roster().slice(2,4),1);
 assert.equal(mon(b,'o1').stats.Atk,200);assert.equal(b.field.weather,'sun');assert.equal(mon(b,'r3').stages.Atk,-1);
});

test('rocky helmet chip remains integer and wide guard blocks spread with one live target',()=>{
 const o=roster().slice(0,2),r=roster().slice(2,4);r[0].item='rockyhelmet';
 o[0].moves[0].flags.push('contact');const b=board(o,r),c=oracle();
 const x=simulateTurn(b,[a('o1','hit','r3')],c);assert.ok(Number.isInteger(mon(x,'o1').hp));
 const wide={...r[1].moves[2],id:'wideguard',name:'Wide Guard',category:'Status',priority:3,target:'allySide'};
 r[1].moves=[wide,...r[1].moves.slice(0,3)];const y=board(o,r);mon(y,'r3').hp=0;
 const z=simulateTurn(y,[a('r4','wideguard',null,'wideguard'),a('o2','wave')],c);assert.equal(mon(z,'r4').hp,mon(y,'r4').hp);
});

test('Feint breaks side guards before partner damage but cannot bypass Psychic Terrain',()=>{
 const o=roster().slice(0,2),r=roster().slice(2,4);
 const hit=o[0].moves.find(m=>m.id==='hit'),feint={...hit,id:'feint',name:'Feint',power:30,priority:2,flags:[]};
 o[0].moves=[feint];const guard=id=>({...r[0].moves.find(m=>m.id==='protect'),id,name:id,priority:3,target:'allySide'});
 for(const id of ['quickguard','wideguard']){
  r[0].moves=[guard(id)];const b=board(o,r);
  const x=simulateTurn(b,[a('r3',id,null,id),a('o1','feint','r3'),a('o2','wave')],oracle());
  assert.ok(x.trace.some(t=>t.type==='break-protection'));
  assert.ok(x.trace.some(t=>t.type==='damage'&&t.from==='o2'&&t.to==='r3'));
 }
 r[0].ability='psychicsurge';const b=board(o,r);
 const x=simulateTurn(b,[a('o1','feint','r3')],oracle());
 assert.equal(mon(x,'r3').hp,mon(b,'r3').hp);assert.ok(!x.trace.some(t=>t.type==='break-protection'));
});

test('compact fast damage keys match reference across resolved modifier changes and eviction',()=>{
 const fast=createDamageOracle({keyMode:'compact',maxEntries:7}),ref=createDamageOracle({keyMode:'compact',compactReference:true,maxEntries:7});
 const initial=board(),b=structuredClone(initial),x=mon(b,'o1'),y=mon(b,'r3'),m={...x.moves.find(m=>m.kind==='damage')};
 let count=0;
 const compare=()=>{for(const targets of [1,2,3]){const a=fast.rolls(b,x,y,m,targets),r=ref.rolls(b,x,y,m,targets);assert.deepEqual(a,r);assert.deepEqual(fast.rolls(b,x,y,m,targets),ref.rolls(b,x,y,m,targets));count+=2;}};
 for(const category of ['Physical','Special']){
  m.category=category;
  for(const type of ['Fire','Water','Electric','Grass','Ground','Dragon','Normal']){
   m.type=type;
   for(const [ability,item,defAbility,defItem,weather,terrain] of [
    ['adaptability','lifeorb','filter','assaultvest','sun','grassy'],
    ['guts','choiceband','multiscale','airballoon','rain','misty'],
    ['unaware','choicespecs','friendguard','sitrusberry','sand','electric'],
    ['technician','expertbelt','furcoat','leftovers','snow','psychic'],
    ['flashfire','charcoal','levitate','clearamulet','neutral',null]
   ]){
    Object.assign(x,{ability,item,status:'brn',flashFire:true,help:true,consumed:false,hp:Math.floor(x.stats.HP/3)});
    Object.assign(y,{ability:defAbility,item:defItem,consumed:false,hp:y.stats.HP});
    Object.assign(b.field,{weather,terrain});b.field.rival.physical=3;b.field.rival.special=3;
    x.stages.Atk=-2;x.stages.SpA=2;y.stages.Def=2;y.stages.SpD=-2;compare();
    x.consumed=true;y.consumed=true;y.hp-=1;m.critical=true;compare();m.critical=false;
   }
  }
 }
 assert.ok(count>800);assert.deepEqual(fast.metrics(),ref.metrics());
});
