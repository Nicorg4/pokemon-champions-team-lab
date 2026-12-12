"""M13.8: connect the explicit branch executor to the M11 real damage query."""
import argparse
import json
from pathlib import Path
from check_entry_state import CHECK
from generate_opponent_analysis import replace_once
from local_runtime import ROOT
from md_damage_candidate import query

ANCHOR=" return {status:'PASS',knowledge:GAME_KNOWLEDGE_VERSION,"
BRANCH_CHECK=r'''
 const branch=()=>createEntryBranch(b);
 const event=e=>({type:'event',event:e});
 const act=(actorId,category,target)=>({type:'action',action:{actorId,kind:'move',category,target}});
 const start=[event({type:'activate',id:'fish'}),event({type:'commander-check'})];
 const actions=[...start,act('rock','physical',{kind:'spread'}),act('fish','special',{kind:'single',slot:0}),act('host','physical',{kind:'single',slot:0})];
 const contexts={host:host.damage,fish:fish.damage,foe:foe.damage,rock:rock.damage};
 const moves={rock:'Rock Slide',host:'Wave Crash',foe:'Dragon Pulse'};
 function resolvePlan(steps,hostKO){
  const rolls=[];
  const run=runEntryPlan(branch(),steps,({action,projection})=>{
   assert(projection.status==='projected','Expected resolved ordinary attack');
   const effects=[];
   for(const target of projection.targets){
    const row=dmg(moves[action.actorId],contexts[action.actorId],contexts[target.id],legacyEntryDamagePatch(projection,target.id));
    assert(!row.unsupported&&!row.immune&&row.rolls.length===16,'Expected actual supported damage');
    rolls.push({actor:action.actorId,target:target.id,rolls:row.rolls});
    // Explicit scenario: host has one current HP, and this attack hits.
    // No accuracy inference or full HP simulation is asserted.
    if(hostKO&&action.actorId==='rock'&&target.id==='host'){
     assert(Math.min(...row.rolls)>=1,'Fixture guarantees faint on hit');
     effects.push({type:'faint',id:'host'});
    }
   }
   return {status:'resolved',events:effects};
  });
  assert(run.status==='resolved-plan','Expected complete explicit plan');
  return {run,rolls};
 }
 const normalBranch=resolvePlan(actions,false);
 assert(eq(normalBranch.rolls,[{actor:'rock',target:'host',rolls:rock2.rolls},{actor:'host',target:'foe',rolls:wave2.rolls}]),'Real branch damage parity');
 assert(normalBranch.run.trace[3].status==='blocked','Swallowed action never calls damage resolver');
 const koBranch=resolvePlan([...actions,act('foe','special',{kind:'single',slot:1})],true);
 assert(koBranch.run.trace[3].status==='blocked'&&koBranch.run.trace[4].status==='blocked','Released passenger and fainted host actions stay cancelled');
 const directFish=dmg('Dragon Pulse',foe.damage,fish.damage,{...damageStageInput(sameTurn,'foe','fish','special'),spreadTargets:false});
 assert(eq(koBranch.rolls,[{actor:'rock',target:'host',rolls:rock2.rolls},{actor:'foe',target:'fish',rolls:directFish.rolls}]),'Real damage after resolved KO and target release');
 assert(eq(targetable(koBranch.run.branch.board,'ours'),['fish']),'Updated target topology');
 assert(!b.actors.find(a=>a.id==='host').fainted&&!b.actors.find(a=>a.id==='fish').activated,'Branches preserve original fixture');
'''

def branch_check(check=CHECK):
    return replace_once(check,ANCHOR,BRANCH_CHECK+" return {status:'PASS',branchCases:2,branchDamageCalls:4,knowledge:GAME_KNOWLEDGE_VERSION,")

def build_setup(root=ROOT):
    def read(name):
        source=(root/'src/engine'/name).read_text()
        return '\n'.join(line for line in source.splitlines() if not line.startswith('import ')).replace('export ','')
    # Isolate branch-private helper names, which overlap M12 internals.
    return ('()=>{\n'+read('entry-state.mjs')+'\n'+read('entry-projection.mjs')+'\n'
            +'const {createEntryBranch,runEntryPlan}=(()=>{\n'+read('entry-branch.mjs')
            +'\nreturn {createEntryBranch,runEntryPlan};})();\nreturn ('+branch_check()+')();}')

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);a=p.parse_args()
    r=query(json.loads(a.bundle.read_text()),a.projection,build_setup(),{})
    print(json.dumps(r),flush=True)

if __name__=='__main__':
    main()
