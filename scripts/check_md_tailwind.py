"""Real generated-forward port tests for the M12 Tailwind candidate."""
import argparse
import json
from pathlib import Path
from md_damage_candidate import query
from md_tailwind_candidate import patch_mechanics, RETURN
from generate_opponent_analysis import replace_once
from probe_scoped_risk_cache import adapter

CHECK=r'''cfg=>{
 const {createForwardMechanics}=new Function(cfg.source+'\nreturn {createForwardMechanics}')();
 const readSpeedSimulation=()=>state.speedSimulation;
 const forward=createForwardMechanics(eval('({'+cfg.forwardPorts.replace('opponentControlProfile,','opponentControlProfile:(...args)=>opponentControlProfile(...args),')+'})'));
 const r=(name,moves=[])=>{const p=findPokemonByName(name);if(!p)throw Error('Unknown fixture');return {name:p.name,type1:p.t1,type2:p.t2,moves}};
 const one=(rival,denied=0,active=false,tr=false)=>{
   const board=[rival];state.rivals=board;state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:active,trickRoom:tr};resetOpeningSearch();
   const denial={rows:[{target:rival,combined:denied}]};
   const field=forward.m51FieldProjection([],board,{actionDenial:denial,trickRoomCoverage:{rows:[],min:0}});
   const response=forward.m52OpponentResponseDistribution([],[],board,denial,[]).branches.filter(b=>b.control==='tailwind');
   return {confidence:rr23ModeProfile(rival,board).tailwind,projected:field.rivalTailwindProbability,tr:field.trickRoomProbability,branches:response.length,branchProbability:response.reduce((s,b)=>s+b.prob,0)};
 };
 const revealed=r('Whimsicott',['Tailwind']),prior=r('Whimsicott'),legal=r('Emolga'),none=r('Dondozo');
 return {revealed:one(revealed),denied:one(revealed,1),prior:one(prior),legal:one(legal),none:one(none),active:one(revealed,0,true),tr:one(revealed,0,false,true)};
}'''


def check(bundle,projection):
    mechanics,*_=adapter(bundle,False)
    control={**mechanics,'source':replace_once(mechanics['source'],RETURN,RETURN.replace('};',',m51FieldProjection,m52OpponentResponseDistribution};'))}
    candidate=patch_mechanics(mechanics,diagnostic=True)
    old=query(bundle,projection,CHECK,control);new=query(bundle,projection,CHECK,candidate)
    def near(x,y):return abs(x-y)<1e-9
    for key in old:
        assert old[key]['confidence']==new[key]['confidence'],key
    assert old['revealed']['confidence']==1 and old['revealed']['projected']==0 and old['revealed']['branches']==0
    assert near(new['revealed']['projected'],.62) and new['revealed']['branches']==1
    assert new['denied']['projected']==0 and new['denied']['branches']==0
    assert new['prior']['confidence']>=.35 and near(new['prior']['projected'],.62*new['prior']['confidence']) and new['prior']['branches']==1
    assert 0<new['legal']['confidence']<.35 and new['legal']['projected']==0 and new['legal']['branches']==0
    assert new['none']['confidence']==0 and new['none']['projected']==0 and new['none']['branches']==0
    assert new['active']['projected']==1 and new['active']['branches']==0
    assert new['tr']['tr']==1 and near(new['tr']['projected'],.62)
    return {'status':'PASS','old':old,'new':new}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);a=p.parse_args();print(json.dumps(check(json.loads(a.bundle.read_text()),a.projection)),flush=True)

if __name__=='__main__':main()
