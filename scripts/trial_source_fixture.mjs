// Authored public control, not a user roster or historical data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {moveCapability} from '../src/engine/native-capabilities.mjs';
const k=createNativeCatalog(JSON.parse(readFileSync(process.argv[2],'utf8')));
const names=['Venusaur','Charizard','Blastoise','Beedrill','Pidgeot','Arbok'];
const items=['Sitrus Berry','Leftovers','Choice Scarf','Life Orb','Focus Sash','Rocky Helmet'];
const draft={name:'Trial source control',members:names.map((name,i)=>{
 const f=k.getOptions(name),supported=f.moves.map(moveCapability).filter(m=>m.supported);
 const attacks=supported.filter(m=>m.kind==='damage').sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
 const control=supported.filter(m=>m.kind!=='damage'||m.firstOnly);
 const selected=[...new Map([...attacks.slice(0,2),...control.slice(0,2),...attacks,...supported].map(m=>[m.id,m])).values()].slice(0,4);
 assert.equal(selected.length,4);assert.ok(selected.some(m=>m.kind==='damage'));
 const physical=f.species.baseStats.Atk>=f.species.baseStats.SpA;
 return {name:f.species.name,item:items[i],ability:f.abilities[0].name,nature:physical?'Jolly':'Timid',
  megaForm:'',megaAbility:'',points:{HP:2,Atk:physical?32:0,Def:0,SpA:physical?0:32,SpD:0,Spe:32},moves:selected.map(m=>m.name)};
})};
let added=0;
for(const m of draft.members){
 if(added===2)break;
 const g=k.getOptions(m.name).megas.find(x=>!draft.members.some(y=>y.item===x.item.name));
 if(!g)continue;
 m.item=g.item.name;m.megaForm=g.form.name;m.megaAbility=g.abilities[0].name;added++;
}
assert.equal(added,2);
const rivals=['Rillaboom','Dragapult','Incineroar','Dondozo','Tatsugiri','Garchomp'];
assert.equal(k.previewFacts(rivals).length,6);
const a=k.auditTeam(draft);assert.equal(a.projectionCheck,'pass',JSON.stringify(a.errors));
console.log(JSON.stringify({draft,rivals}));
