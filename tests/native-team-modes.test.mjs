import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {teamModeReport} from '../src/engine/native-team-modes.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
const setup=()=>{const {catalog,draft}=tacticalFixture();return createNativeCatalog(catalog).decisionRoster(draft);};
const move=(r,id,patch={})=>({...r[0].moves[0],id,name:id,...patch});
test('I5b terrain seed, priority and consumer links are generic, conditional, and Mega-exclusive',()=>{
 const r=setup();r[0].ability='grassysurge';r[1].item='grassyseed';
 r[1].moves=[move(r,'grassyglide'),move(r,'steelroller')];
 r[2].types=['Flying'];r[2].moves=[move(r,'grassyglide')];
 r[0].mega={id:'form',name:'Form',types:['Fire'],ability:'drought',stats:r[0].stats};
 const before=JSON.stringify(r),report=teamModeReport(r),base=report.profiles[0],mega=report.profiles[1];
 for(const kind of ['terrain-seed','terrain-priority','terrain-consumer'])assert.ok(base.links.some(x=>x.kind===kind&&x.sourceSlot===1&&x.consumerSlot===2));
 assert.ok(!base.links.some(x=>x.kind==='terrain-priority'&&x.consumerSlot===3));
 assert.ok(!mega.links.some(x=>x.kind.startsWith('terrain-')&&x.sourceSlot===1));
 assert.equal(JSON.stringify(r),before);assert.equal(report.rankingActive,false);
});
test('screen, Fake Out, redirection, helping hand and pivot links use moves not species',()=>{
 const r=setup();
 r[0].moves=['reflect','fakeout','followme','helpinghand','partingshot'].map(id=>move(r,id,{category:id==='fakeout'?'Physical':'Status'}));
 r[1].moves=[move(r,'swordsdance',{category:'Status'}),move(r,'hit',{category:'Physical'})];r[1].ability='intimidate';
 const p=teamModeReport(r).profiles[0];
 for(const kind of ['screen-setup','flinch-setup','redirection-setup','help-burst','pivot-entry'])assert.ok(p.links.some(x=>x.kind===kind&&x.sourceSlot===1&&x.consumerSlot===2),kind);
 const renamed=r.map((m,i)=>({...m,id:'rename'+i,name:'Other '+i}));
 assert.deepEqual(teamModeReport(renamed).profiles[0].links,p.links);
});
test('weather, spread immunity, and actual speed ordering by mode',()=>{
 const r=setup();r[0].ability='drizzle';r[1].ability='swiftswim';
 r[0].moves.push(move(r,'earthquake',{type:'Ground',target:'allAdjacent'}));
 r[1].ability='levitate';r[2].ability='swiftswim';
 const p=teamModeReport(r).profiles[0];
 assert.ok(p.links.some(x=>x.kind==='weather-speed'&&x.consumerSlot===3));
 assert.ok(p.links.some(x=>x.kind==='safe-spread'&&x.consumerSlot===2));
 for(const m of p.modes)assert.deepEqual(m.attackers.map(x=>x.speed),[...m.attackers.map(x=>x.speed)].sort((a,b)=>m.kind==='trickroom'?a-b:b-a));
});
