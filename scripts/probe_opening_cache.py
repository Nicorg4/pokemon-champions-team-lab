#!/usr/bin/env python3
"""Local-only experiment. Use an external hard timeout and save output under private/.
The report contains recommendation snapshots; do not commit or publish it.
Candidate wraps a scalar risk helper in memory; original HTML is unchanged.
"""
import argparse
import hashlib
import json
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ALLOWED = {
    'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d',
    'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e',
}

SETUP = r"""cfg=>{
  state.team=cfg.team;
  state.rivals=cfg.rivals.map(name=>{
    const p=findPokemonByName(name);
    if(!p)throw Error('Unknown rival');
    return{name:p.name,type1:p.t1,type2:p.t2};
  });
  if(teams[state.team]?.members?.length!==6||new Set(state.rivals.map(r=>r.name)).size!==6)throw Error('Expected six distinct rivals and six own members');
  state.revealedOpponentLead=[];state.revealedOpponentBack=[];state.revealedOpponentMega='';
  state.battleTimeline=null;
  state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};
  state.lastResults=[];state.lastRecommendation=null;state.registerDraft=null;
  state.manualPlanOverride=null;state.selectedRecommendationIndex=0;state.archetypes=[];
  state.logs=[];state.opponentIntel={};runtimeResults=[];
  window.probe={calls:0,hits:0,ms:0,openingCalls:0,openingHits:0};
  const original=rr24ActionEraseBeforeActRisk;
  const contexts=new WeakMap();
  rr24ActionEraseBeforeActRisk=function(action,board){
    const start=performance.now();
    try{
      window.probe.calls++;
      if(!openingContext||!action||!board)return original(action,board);
      let byBoard=contexts.get(openingContext);
      if(!byBoard){byBoard=new WeakMap();contexts.set(openingContext,byBoard)}
      let byAction=byBoard.get(board);
      if(!byAction){byAction=new WeakMap();byBoard.set(board,byAction)}
      if(byAction.has(action)){
        window.probe.hits++;
        if(cfg.candidate)return byAction.get(action);
      }
      const result=original(action,board);
      if(!cfg.candidate&&byAction.has(action)&&!Object.is(byAction.get(action),result))
        throw Error('unstable risk within context');
      byAction.set(action,result);
      return result;
    }finally{window.probe.ms+=performance.now()-start}
  };
  const origOpen=evaluatePreviewOpening;
  evaluatePreviewOpening=function(pair,members){
    window.probe.openingCalls++;
    const key='m4#'+members.map(m=>m.name+':'+m.battleFormName).sort().join('|')+'#'+pair.map(m=>m.name).sort().join('|');
    if(openingMemo.has(key))window.probe.openingHits++;
    return origOpen(pair,members);
  };
}"""

ANALYZE = """single=>{
  if(single){
    _analysisMemo=createAnalysisMemo();resetOpeningSearch();
    const t=teams[state.team],members=t.members.slice(0,4).map(m=>battleMemberForMode(m,'')),start=performance.now();
    const lead=bestLead(members,t);
    return{rows:[{pair:lead.pair.map(m=>m.name),score:lead.s,primary:lead.plan.primary,alternative:lead.plan.alternative,audit:lead.opening?.audit,modeRisk:lead.opening?.rr23ModeRisk,runnerUp:{pair:lead.runnerUp?.pair.map(m=>m.name),score:lead.runnerUp?.s}}],probe:window.probe,ms:performance.now()-start};
  }
  calculate();
  return{rows:JSON.parse(JSON.stringify(state.lastResults)),probe:window.probe,ms:_lastAnalyzeMs};
}"""

LIVE = """()=>{state.revealedOpponentLead=state.rivals.slice(0,2).map(r=>r.name);const p=tacticalLivePlan(selectedRecommendation());return{primary:p.primary,alternative:p.alternative,actions:p.cockpitActions}}"""


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('html',type=Path)
    p.add_argument('backup',type=Path)
    p.add_argument('--candidate',action='store_true')
    p.add_argument('--team',required=True)
    p.add_argument('--rivals',nargs=6,required=True)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--single-quartet',action='store_true')
    a=p.parse_args()
    raw=a.html.read_bytes()
    if hashlib.sha256(raw).hexdigest() not in ALLOWED:
        raise ValueError('Unknown reference SHA-256')
    if 'private' not in a.out.resolve().parts:
        raise ValueError('Save the raw local report under private/')
    with sync_playwright() as w:
        b=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        pg=b.new_page()
        errors=[]
        pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.on('dialog',lambda d:d.dismiss())
        pg.route('**/*',lambda r:r.abort())
        try:
            pg.set_content(raw.decode(),wait_until='domcontentloaded',timeout=30000)
            pg.wait_for_function("document.documentElement.dataset.teamLabReady==='true'",timeout=30000)
            print('boot',flush=True)
            pg.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""",a.backup.read_text())
            print('imported',flush=True)
            pg.evaluate(SETUP,{'team':a.team,'rivals':a.rivals,'candidate':a.candidate})
            t=time.monotonic()
            res=pg.evaluate(ANALYZE,a.single_quartet)
            res['wall']=time.monotonic()-t
            res['candidate']=a.candidate
            print('analyze',res['wall'],res['probe'],len(res['rows']),flush=True)
            if not a.single_quartet:
                res['live']=pg.evaluate(LIVE)
            res['errors']=errors
            a.out.parent.mkdir(parents=True,exist_ok=True)
            a.out.write_text(json.dumps(res,ensure_ascii=False,indent=2))
            if errors or len(res['rows'])!=(1 if a.single_quartet else 15):
                raise RuntimeError('Incomplete or erroneous experiment')
            print('done',flush=True)
        finally:
            b.close()


if __name__=='__main__':
    main()
