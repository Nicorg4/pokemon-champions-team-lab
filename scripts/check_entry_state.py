"""Explicit resolved-event bridge to actual M11 damage arithmetic, not a ranking fix."""
import argparse
import json
from pathlib import Path
from md_damage_candidate import query
from local_runtime import ROOT

CHECK = r'''()=>{
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function context(name,ability,side,slot,id){
   const p=findPokemonByName(name),k=speciesKnowledgeFor(p.name),identity=mdIdentity(p.name);
   assert(identity?.num&&k?.stats&&k.abilities.includes(ability),'Missing explicit catalog facts: '+name+' '+ability);
   const mon=defaultCustomMember(p);Object.assign(mon,{ability,item:'',nature:'Hardy',stats:'2 HP / 32 Atk / 32 SpA',moves:[]});
   const stats=calculateOwnBattleStats(mon,p.name);
   assert(stats?.HP&&stats?.Atk&&stats?.SpA,'Missing actual stats');
   return {actor:{id,side,slot,speciesNumber:identity.num,formId:identity.sourceId,ability},damage:{name:p.name,form:p.name,stats,types:k.types,weightkg:k.weightkg,ability,item:''}};
 }
 const host=context('Dondozo','Water Veil','ours',0,'host'),fish=context('Tatsugiri Curly','Commander','ours',1,'fish'),foe=context('Latias','Levitate','rival',0,'foe'),rock=context('Terrakion','Justified','rival',1,'rock');
 const b=createEntryBoard([host.actor,fish.actor,foe.actor,rock.actor]);
 const after=applyEntryEvent(applyEntryEvent(b,{type:'activate',id:'fish'}),{type:'commander-check'});
 assert(resolveFoeTargets(after,'rock',{kind:'single',slot:1}).targets[0]==='host','Commander single target');
 assert(resolveFoeTargets(after,'rock',{kind:'spread'}).spreadTargets===1,'Commander spread count');
 const dmg=(move,a,t,patch)=>quickDamageWithState(patch,()=>damageRollsForMove(damageMoveMeta({name:move}),a,t));
 const wave0=dmg('Wave Crash',host.damage,foe.damage,{}),wave2=dmg('Wave Crash',host.damage,foe.damage,damageStageInput(after,'host','foe','physical'));
 const manualWave=dmg('Wave Crash',{...host.damage,stats:{...host.damage.stats,Atk:host.damage.stats.Atk*2}},foe.damage,{});
 assert(!wave2.unsupported&&wave2.attack===host.damage.stats.Atk*2&&eq(wave2.rolls,manualWave.rolls),'Commander actual attack rolls');
 const order=applyEntryEvent(after,{type:'order-up-hit',id:'host',hit:true});assert(damageStageInput(order,'host','foe','physical').attackerStage===3,'Order Up resolved Curly effect');
 const count=resolveFoeTargets(after,'rock',{kind:'spread'}).spreadTargets;
 const rock0=dmg('Rock Slide',rock.damage,host.damage,{spreadTargets:true}),rock2=dmg('Rock Slide',rock.damage,host.damage,{...damageStageInput(after,'rock','host','physical'),spreadTargets:count>1});
 const manualRock=dmg('Rock Slide',rock.damage,{...host.damage,stats:{...host.damage.stats,Def:host.damage.stats.Def*2}},{spreadTargets:false});
 assert(!rock2.unsupported&&rock2.defense===host.damage.stats.Def*2&&eq(rock2.rolls,manualRock.rolls),'Commander actual defense/spread rolls');
 assert(!rock2.notes.includes('spread ×0.75')&&rock0.notes.includes('spread ×0.75'),'Spread reduction only when multiple targets');
 const mega=context('Mega Tatsugiri Curly','Special Order','ours',1,'fish');
 const sameTurn=applyEntryEvent(after,{type:'faint',id:'host'});assert(!canAct(sameTurn,'fish')&&targetable(sameTurn,'ours').includes('fish'),'KO does not restore cancelled action');
 const released=applyEntryEvent(applyEntryEvent(sameTurn,{type:'end-turn',turn:1}),{type:'mega-ability',id:'fish',ability:'Special Order'});
 const special=dmg('Dragon Pulse',mega.damage,foe.damage,damageStageInput(released,'fish','foe','special'));
 assert(special.attack===Math.floor(mega.damage.stats.SpA*1.5),'Special Order actual offensive stage');
 const drop=applyEntryEvent(released,{type:'stages',id:'fish',delta:{SpA:-2}});
 const dropped=dmg('Dragon Pulse',mega.damage,foe.damage,damageStageInput(drop,'fish','foe','special'));
 assert(dropped.attack===Math.floor(mega.damage.stats.SpA*2/3),'Stage is mutable, not constant multiplier');
 const copy=context('Flamigo','Costar','ours',1,'copy');
 let replacement=applyEntryEvent(applyEntryEvent(after,{type:'faint',id:'fish'}),{type:'enter',actor:copy.actor});
 replacement=applyEntryEvent(replacement,{type:'activate',id:'copy'});
 assert(damageStageInput(replacement,'copy','foe','physical').attackerStage===2,'Costar copies actual stage');
 assert(resolveFoeTargets(replacement,'rock',{kind:'spread'}).spreadTargets===2&&!canSwitch(replacement,'host'),'Commander host remains trapped, replacement targetable');
 const download=context('Porygon-Z','Download','ours',0,'download');
 const db=createEntryBoard([download.actor,foe.actor,rock.actor]);
 const defs=Object.fromEntries([foe,rock].map(x=>[x.actor.id,{Def:x.damage.stats.Def,SpD:x.damage.stats.SpD}]));
 const dd=applyEntryEvent(db,{type:'activate',id:'download',defenses:defs});
 const expected=Object.values(defs).reduce((n,x)=>n+x.Def-x.SpD,0)>=0?'SpA':'Atk';
 assert(dd.actors.find(x=>x.id==='download').stages[expected]===1,'Download actual fixture defenses');
 return {status:'PASS',knowledge:GAME_KNOWLEDGE_VERSION,fixtureCount:7,commander:{before:wave0.rolls,after:wave2.rolls,rockBefore:rock0.rolls,rockAfter:rock2.rolls,targets:count},specialOrder:{attack:special.attack,afterDrop:dropped.attack},download:expected,rankingIntegrated:false};
}'''


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);a=p.parse_args()
    module=(ROOT/'src/engine/entry-state.mjs').read_text().replace('export ','')
    r=query(json.loads(a.bundle.read_text()),a.projection,'()=>{'+module+';return ('+CHECK+')();}',{})
    print(json.dumps(r),flush=True)

if __name__=='__main__':main()
