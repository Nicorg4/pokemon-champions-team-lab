// Entirely synthetic; no game data or personal builds.
import {SOURCE_FORMAT,SOURCE_REVISION} from '../src/knowledge/native-catalog.mjs';
export function nativeFixture(){
 const keys=['HP','Atk','Def','SpA','SpD','Spe'];
 const moves=['hit','wave','guard','pulse'].map((id,i)=>({id,name:id,nonstandard:null,explicitBan:false,category:id==='guard'?'Status':'Physical',type:'Normal',power:id==='guard'?0:80,target:'normal',variablePower:false,fixedDamage:false,multihit:false,damagePrefill:{eligible:id!=='guard',reasons:id==='guard'?['not-ordinary-power']:[]}}));
 const abilities=[{id:'plain',name:'Plain',nonstandard:null,explicitBan:false},{id:'mega',name:'Mega',nonstandard:null,explicitBan:false}];
 const species=Array.from({length:6},(_,i)=>({id:'unit'+i,name:'Unit '+i,num:i+1,baseStats:Object.fromEntries(keys.map(k=>[k,100+i])),types:['Normal'],abilities:['plain'],battleOnly:[],requiredItems:[],mega:false,sourceBanned:false,nonstandard:null,learnset:moves.map(x=>x.id)}));
 species.push({...species[0],id:'unit0mega',name:'Unit 0 Mega',types:['Fire'],abilities:['mega'],battleOnly:['unit0'],mega:true,baseStats:{...species[0].baseStats,Atk:140}});
 const items=Array.from({length:6},(_,i)=>({id:'item'+i,name:'Item '+i,nonstandard:null,explicitBan:false,megaStone:{}}));
 items.push({id:'stone',name:'Stone',nonstandard:null,explicitBan:false,megaStone:{unit0:'unit0mega'}});
 const catalog={format:'team-lab-showdown-catalog-v1',provenance:{revision:SOURCE_REVISION,format:SOURCE_FORMAT,officialLegality:'unknown'},species,moves,items,abilities};
 const draft={name:'Synthetic',members:species.slice(0,6).map((s,i)=>({name:s.name,item:items[i].name,ability:'Plain',nature:'Hardy',megaForm:'',megaAbility:'',points:{HP:2,Atk:32,Def:0,SpA:0,SpD:0,Spe:32},moves:moves.map(x=>x.name)}))};
 return {catalog,draft};
}
