"""M13.5: isolated actual-kernel Slow Start diagnostic; no session activation."""
import argparse
import json
from pathlib import Path
from generate_opponent_analysis import replace_once
from md_damage_candidate import transform
from node_runtime import Worker, WORKER
from local_runtime import ROOT

REVISION='resolved-offense-diagnostic-v1'
ANCHOR="  const mdBoost=mdOffenseModifier(attacker.ability,moveType);if(mdBoost){mods.push(mdBoost.fixed);notes.push(mdBoost.name+' offensive stat ×'+(mdBoost.fixed===6144?'1.5':'1.3'));}"
PATCH=ANCHOR+"""
  const mdEntryFixed=mdResolvedOffenseFixed(attacker.ability,meta.category);
  if(mdEntryFixed!==null){mods.push(mdEntryFixed);notes.push('Resolved Slow Start offensive stat ×0.5');}"""
INSTALL=r'''
let mdEntryOffenseScope=null;
function mdResolvedOffenseFixed(ability,category){
 if(!mdEntryOffenseScope||mdEntryOffenseScope.fixed===4096)return null;
 if(String(ability??'').toLowerCase().replace(/[^a-z0-9]/g,'')!=='slowstart'||category!=='physical')
  throw Error('Resolved offense scope does not match physical Slow Start');
 if(++mdEntryOffenseScope.uses!==1)throw Error('Resolved offense modifier consumed twice');
 return mdEntryOffenseScope.fixed;
}
function mdWithResolvedOffense(fixed,fn){
 if(![2048,4096].includes(fixed)||typeof fn!=='function'||mdEntryOffenseScope)
  throw Error('Invalid or nested resolved offense scope');
 const scope={fixed,uses:0};mdEntryOffenseScope=scope;
 try{
  const result=fn();
  if(!result||typeof result.then==='function')throw Error('Synchronous resolved damage result required');
  if(fixed===2048&&scope.uses!==1&&!result.immune&&!result.unsupported)
   throw Error('Resolved offense modifier not consumed');
  return result;
 }finally{mdEntryOffenseScope=null;}
}
'''

def patch_offense(source):
    return replace_once(source,ANCHOR,PATCH)+'\n'+INSTALL+'\n'

def setup(root=ROOT):
    modules=[]
    for name in ('entry-state.mjs','entry-projection.mjs','entry-stat.mjs'):
        raw=(root/'src/engine'/name).read_text()
        modules.append('\n'.join(line for line in raw.splitlines() if not line.startswith('import ')).replace('export ',''))
    return '()=>{\n'+'\n'.join(modules)+'\nreturn ('+CHECK+')();}'

CHECK=r'''()=>{
 const assert=(x,msg)=>{if(!x)throw Error(msg)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const stats={HP:180,Atk:123,Def:111,SpA:137,SpD:119,Spe:123};
 const attacker={name:'Fixture user',form:'Fixture user',stats,types:['Normal'],ability:'Slow Start',item:''};
 const defender={name:'Fixture target',stats,types:['Normal'],ability:'',item:''};
 const meta=category=>({name:'Fixture Water',type:'Water',category,power:80,accuracy:100,priority:0,target:'single',tags:['damage']});
 const initial=createEntryBoard([{id:'a',side:'ours',slot:0,speciesNumber:486,ability:'Slow Start'},{id:'r',side:'rival',slot:0,speciesNumber:1,ability:'Other'}]);
 const active=applyEntryEvent(initial,{type:'activate',id:'a'});
 const project=(b,category)=>projectEntryAction(b,{actorId:'a',kind:'move',category,target:{kind:'single',slot:0}});
 const raw=(a,m,patch)=>quickDamageWithState(patch,()=>damageRollsForMove(m,a,defender));
 let checks=0;
 for(const category of ['physical','special'])for(const stage of [-2,-1,0,1,2])for(const item of ['',category==='physical'?'Choice Band':'Choice Specs']){
  const a={...attacker,item},m=meta(category),base=category==='physical'?stats.Atk:stats.SpA;
  const b=applyEntryEvent(active,{type:'stages',id:'a',delta:{[category==='physical'?'Atk':'SpA']:stage}});
  const p=project(b,category),fixed=resolvedOffenseModifier(p,'r');
  const patch={...p.targets[0].stages,spreadTargets:false};
  const normal=raw(a,m,patch);
  const actual=mdWithResolvedOffense(fixed,()=>raw(a,m,patch));
  const other=item?[6144]:[];
  assert(normal.attack===fixedStat(base,stage,other),'Unscoped M11 baseline');
  const expected=fixedStat(base,stage,[...other,...(fixed===2048?[fixed]:[])]);
  assert(!actual.unsupported&&actual.attack===expected,'Resolved attack-stat chain');
  const defense=category==='physical'?stats.Def:stats.SpD,neutral=Math.floor(Math.floor(22*80*expected/defense)/50)+2;
  assert(eq(actual.rolls,Array.from({length:16},(_,i)=>Math.floor(neutral*(85+i)/100))),'Resolved damage rolls');
  assert(eq(raw(a,m,patch).rolls,normal.rolls),'Scope does not leak to baseline');checks++;
 }
 let expired=active;for(let t=1;t<=5;t++)expired=applyEntryEvent(expired,{type:'end-turn',turn:t});
 assert(resolvedOffenseModifier(project(expired,'physical'),'r')===4096,'Expired offense');
 assert(resolvedSpeedStat(active,'a',123).stat===61&&resolvedSpeedStat(expired,'a',123).stat===123,'Candidate speed arithmetic only');
 return {status:'PASS',checks,rankingIntegrated:false,speedKernelVerified:false,knowledge:GAME_KNOWLEDGE_VERSION};
}'''

def query(bundle,projection,timeout=30):
    kernel=patch_offense(transform(bundle,projection))
    initial={'phase':'init','kernel':kernel,'projectedBackup':{'state':{'engineVersion':52,'dataSchemaVersion':36,'logs':[],'opponentIntel':{}},'teams':{}},'mechanics':None,'install':'()=>{}','setup':'cfg=>{window.runtimeGenerator=(function*(){})();return ('+setup()+')(cfg)}','effective':'()=>({})','preview':'()=>({catalogOnly:true})','revealCode':'()=>null','config':{}}
    with Worker(['node',str(WORKER)],timeout) as worker:
        worker.send(initial);result=worker.receive('input')['metadata'];worker.send({'phase':'analyze'});worker.receive('preview');worker.send({'phase':'finish'});worker.receive('complete');worker.finish()
    return {'revision':REVISION,**result}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);a=p.parse_args()
    print(json.dumps(query(json.loads(a.bundle.read_text()),a.projection)),flush=True)

if __name__=='__main__':
    main()
