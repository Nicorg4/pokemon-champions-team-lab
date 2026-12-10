"""M13.2: differential diagnostic for entry projections and real M11 damage."""
import argparse
import json
from pathlib import Path

from check_entry_state import CHECK
from generate_opponent_analysis import replace_once
from local_runtime import ROOT
from md_damage_candidate import query

IMPORT_LINE = "import {STAGE_KEYS,canAct,canSwitch,resolveFoeTargets,damageStageInput,speedStageInput} from './entry-state.mjs';"
AFTER = " const after=applyEntryEvent(applyEntryEvent(b,{type:'activate',id:'fish'}),{type:'commander-check'});"
PORT_CHECK = r'''
 const projectionPatch=(board,actorId,targetId,category,kind='single')=>{
  const target=board.actors.find(a=>a.id===targetId);
  assert(!!target,'Missing occupancy for damage projection');
  return legacyEntryDamagePatch(projectEntryAction(board,{actorId,kind:'move',category,target:{kind,slot:target.slot}}),targetId);
 };
 const redirect=projectEntryAction(after,{actorId:'rock',kind:'move',category:'physical',target:{kind:'single',slot:1}});
 assert(redirect.reason==='commander-redirect'&&redirect.targets[0].id==='host','Projection redirects actual target');
 assert(eq(legacyEntryDamagePatch(redirect,'host'),projectionPatch(after,'rock','host','physical')),'Redirect stage parity');
 assert(projectEntryAction(after,{actorId:'fish',kind:'move',category:'special',target:{kind:'single',slot:0}}).status==='blocked','Projection rejects swallowed action');
 assert(!entryActionGate(after,'host','switch').allowed,'Projection rejects trapped switch');
 assert(entryStateKey(b)!==entryStateKey(after),'Resolved state invalidates key fragment');
 assert(eq(projectEntrySpeed(after,'host'),{stage:2,speedStatFactor:1}),'Projected speed stage');
'''

# Keep the existing M12 checks and manual stat/damage controls. Change only
# how the exact same resolved state is supplied to their damage consumer.
REPLACEMENTS = (
    ("damageStageInput(after,'host','foe','physical')",
     "projectionPatch(after,'host','foe','physical')"),
    ("{...damageStageInput(after,'rock','host','physical'),spreadTargets:count>1}",
     "projectionPatch(after,'rock','host','physical','spread')"),
    ("damageStageInput(released,'fish','foe','special')",
     "projectionPatch(released,'fish','foe','special')"),
    ("damageStageInput(drop,'fish','foe','special')",
     "projectionPatch(drop,'fish','foe','special')"),
)

def projected_check(check=CHECK):
    check = replace_once(check, AFTER, AFTER + PORT_CHECK)
    for old, new in REPLACEMENTS:
        check = replace_once(check, old, new)
    return check

def build_setup(root=ROOT):
    entry = (root/'src/engine/entry-state.mjs').read_text().replace('export ', '')
    adapter = (root/'src/engine/entry-projection.mjs').read_text()
    adapter = replace_once(adapter, IMPORT_LINE, '').replace('export ', '')
    return ('()=>{\n'+entry+'\n'+adapter+'\n'
            +'const baseline=('+CHECK+')();\n'
            +'const candidate=('+projected_check()+')();\n'
            +"if(JSON.stringify(baseline)!==JSON.stringify(candidate))throw Error('Entry projection diagnostic mismatch');\n"
            +"return {status:'PASS',comparison:'m12-direct-vs-m13-projection',revision:ENTRY_PROJECTION_REVISION,baseline,candidate,rankingIntegrated:false};\n}")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('bundle',type=Path)
    p.add_argument('projection',type=Path)
    a=p.parse_args()
    result=query(json.loads(a.bundle.read_text()),a.projection,build_setup(),{})
    print(json.dumps(result),flush=True)

if __name__=='__main__':
    main()
