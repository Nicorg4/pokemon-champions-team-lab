"""Check the actual offensive-stat and type-item paths in the trusted M-D kernel."""
import argparse
import json
from pathlib import Path
from md_damage_candidate import query, RULES, REVISION
from md_candidate import query as baseline

CHECK=r'''()=>{
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const stats={HP:180,Atk:123,Def:111,SpA:137,SpD:119,Spe:100};
 const defender={name:'Fixture target',stats,types:['Normal'],ability:'',item:''};
 const actor={name:'Fixture user',form:'Fixture user',stats,types:['Normal'],ability:'',item:''};
 const meta=(name,type,category)=>({name,type,category,power:80,accuracy:100,priority:0,target:'single',tags:['damage']});
 const move=(type,cat)=>meta('Fixture '+type,type,cat);
 const round=x=>Math.ceil(x-.5),chain=xs=>xs.reduce((a,b)=>Math.floor((a*b+2048)/4096),4096);
 const off=(v,stage,mods)=>round(Math.floor(v*(stage>=0?(2+stage)/2:2/(2-stage)))*chain(mods)/4096);
 const calc=(m,a,t,patch={})=>quickDamageWithState(patch,()=>damageRollsForMove(m,a,t));
 let statChecks=0,rollChecks=0,itemChecks=0;
 for(const [name,type,fixed] of [['Transistor','Electric',5325],["Dragon's Maw",'Dragon',6144]]){
   assert(canonicalAbilityName(name)===name,'Ability alias');
   for(const cat of ['physical','special'])for(const stage of [-2,0,2])for(const item of ['',cat==='physical'?'Choice Band':'Choice Specs']){
     const a={...actor,ability:name,item},m=move(type,cat),patch={attackerStage:stage},r=calc(m,a,defender,patch),expected=off(cat==='physical'?stats.Atk:stats.SpA,stage,[...(item?[6144]:[]),fixed]);
     assert(r.attack===expected,'offensive stat chain: '+name+' '+cat+' '+stage+' '+item);statChecks++;
     const defense=cat==='physical'?stats.Def:stats.SpD,base=Math.floor(Math.floor(22*80*expected/defense)/50)+2;
     assert(same(r.rolls,Array.from({length:16},(_,i)=>Math.floor(base*(85+i)/100))),'exact neutral rolls');rollChecks++;
     assert(same(calc(move('Water',cat),a,defender,patch).rolls,calc(move('Water',cat),{...a,ability:''},defender,patch).rolls),'off-type unchanged');rollChecks++;
   }
 }
 const electric={...actor,ability:'Transistor'},dragon={...actor,ability:"Dragon's Maw"};
 const pulse=meta('Terrain Pulse','Normal','special');
 assert(calc(pulse,electric,defender,{terrain:'Electric'}).attack===off(stats.SpA,0,[5325]),'resolved electric Terrain Pulse');
 assert(calc(pulse,electric,defender,{terrain:'None'}).attack===stats.SpA,'no terrain boost');
 assert(calc(move('Electric','special'),electric,{...defender,types:['Ground']}).immune,'type immunity');
 assert(calc(move('Electric','special'),electric,{...defender,ability:'Volt Absorb'}).immune,'ability immunity');
 assert(calc(move('Dragon','special'),dragon,{...defender,types:['Fairy']}).immune,'fairy immunity');
 for(const [item,type] of Object.entries(DAMAGE_TYPE_ITEMS)){
   if(!mdItems.has(mdId(item)))continue;
   assert(canonicalItemName(item)===item,'type item alias '+item);assert(itemKnowledge(item),'type item knowledge '+item);
   const a={...actor,item},other=type==='Normal'?'Water':'Normal';
   const r=calc(move(type,'special'),a,{...defender,types:['Electric']});assert(r.bp===round(80*4915/4096),'type item BP '+item);
   assert(calc(move(other,'special'),a,{...defender,types:['Electric']}).bp===80,'off-type item '+item);itemChecks++;
 }
 const combined=calc(move('Electric','special'),{...electric,item:'Magnet'},defender);
 assert(combined.attack===off(stats.SpA,0,[5325])&&combined.bp===round(80*4915/4096),'item and ability applied once, separate chains');
 // Exact real own/rival tactical provider path on a newly supported single-ability species.
 const p=findPokemonByName('Regieleki'),rival={name:p.name,type1:p.t1,type2:p.t2};
 const targetP=findPokemonByName('Latias'),own=defaultCustomMember(targetP);Object.assign(own,{ability:'Levitate',nature:'Timid',stats:'2 HP / 32 SpA / 32 Spe',moves:[]});
 state.rivals=[rival];state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};resetOpeningSearch();
 const row={name:'Thunderbolt',meta:damageMoveMeta({name:'Thunderbolt'}),source:'fixture',weight:1};
 const d=tacticalRivalDamage(rival,row,own,[rival]);assert(d?.supported&&d.notes.some(n=>n.includes('Transistor offensive stat')),'tactical rival damage');
 const forward=rr21RawRivalDamage(rival,row,own,[rival],{defStage:1});assert(forward?.supported&&forward.notes.some(n=>n.includes('Transistor offensive stat')),'forward state damage');
 const mon=defaultCustomMember(p);Object.assign(mon,{ability:'Transistor',nature:'Timid',stats:'2 HP / 32 SpA / 32 Spe',moves:[]});
 const t={name:targetP.name,type1:targetP.t1,type2:targetP.t2};state.rivals=[t];resetOpeningSearch();
 const o=tacticalOwnDamage(mon,{name:'Thunderbolt'},t,[t]);assert(o.supported&&o.notes.some(n=>n.includes('Transistor offensive stat')),'tactical own damage');
 // Legal possibilities are not converted into observed usage or priors.
 for(const name of ['Regieleki','Regidrago']){const b=rivalKnowledgeBundle(name);assert(!b.observed.evidenceGames&&!b.meta.moves.length,'no invented evidence');}
 return {knowledge:GAME_KNOWLEDGE_VERSION,statChecks,rollChecks,itemChecks,immunityChecks:3,resolvedTypeChecks:2,tacticalPaths:3,newItems:mdNewTypeItems,remainingAbilities:mdCandidateData.unsupported.abilities};
}'''

CONTROL=r'''()=>{const meta={name:'Fixture',type:'Electric',category:'special',power:80,accuracy:100,priority:0,target:'single',tags:['damage']},stats={HP:180,Atk:123,Def:111,SpA:137,SpD:119,Spe:100},a={name:'Fixture',stats,types:['Normal'],ability:'Transistor',item:''},t={name:'Target',stats,types:['Normal'],ability:'',item:''};const r=quickDamageWithState({},()=>damageRollsForMove(meta,a,t));return {attack:r.attack,rolls:r.rolls,sharpBeakRecognized:!!canonicalItemName('Sharp Beak')};}'''


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);a=p.parse_args();bundle=json.loads(a.bundle.read_text())
    old=baseline(bundle,a.projection,CONTROL,{});new=query(bundle,a.projection,CONTROL,{})
    assert old['attack']==137 and new['attack']==178 and not old['sharpBeakRecognized'] and new['sharpBeakRecognized']
    r=query(bundle,a.projection,CHECK,{})
    assert r['knowledge']==REVISION and (r['statChecks'],r['rollChecks'],r['itemChecks'])==(24,48,18)
    print(json.dumps({'status':'PASS','controlAttack':old['attack'],'candidateAttack':new['attack'],'controlRolls':old['rolls'],'candidateRolls':new['rolls'],**r}),flush=True)

if __name__=='__main__':main()
