#!/usr/bin/env python3
"""Compare full hybrid orchestration, joint risk and effective forward board mechanics.
Local trusted inputs only. Print aggregate counts, never raw plans.
Use an external hard timeout. Tactical and learning ports remain legacy.
"""
import argparse, hashlib, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from generate_opponent_analysis import ALLOWED
from generate_forward_mechanics import generate, FORWARD_PORTS, RISK_PORTS
ROOT=Path(__file__).resolve().parents[1]
SETUP=r"""cfg=>{
  const previews=state.logs.filter(l=>l.team===cfg.team&&l.previewRivals?.length===6&&l.previewRivals.every(r=>r.name?.trim()&&findPokemonByName(r.name))&&new Set(l.previewRivals.map(r=>canonicalOpponentId(r.name))).size===6);
  const preview=previews[cfg.previewIndex];
  if(!preview||teams[cfg.team]?.members?.length!==6)throw Error('Missing complete fixture');
  const imported={logs:state.logs.length,teams:Object.keys(teams).length};
  state.team=cfg.team;state.rivals=preview.previewRivals.map(r=>({...r}));if(!cfg.keepHistory){state.logs=[];state.opponentIntel={};}state.archetypes=[];
  state.revealedOpponentLead=[];state.revealedOpponentBack=[];state.revealedOpponentMega='';state.battleTimeline=null;state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};
  state.lastResults=[];state.lastRecommendation=null;state.registerDraft=null;state.manualPlanOverride=null;state.selectedRecommendationIndex=0;state.battleSessionId='local-parity-fixture';runtimeResults=[];
  BUILD_CAPABILITY_CACHE.clear();TEAM_MODE_CACHE.clear();
  const observed={forward:[],riskCount:0,jointCount:0};window.mechanicsObserved=observed;
  let forwardPort=m51ForwardBoardState,riskPort=rr23ScenarioModeRisk,jointPort=rr25JointTurnAdjustment;
  if(cfg.modular){
    const readSpeedSimulation=()=>state.speedSimulation,readPreviewRivals=()=>state.rivals;
    const generated=new Function(cfg.generated+'\nreturn {createForwardMechanics,createJointRisk}')();
    // Legacy references this undefined symbol only on a conditional branch.
    // Preserve lazy resolution; do not silently supply a different mechanic.
    const forward=generated.createForwardMechanics(eval('({'+cfg.forwardPorts.replace('opponentControlProfile,','opponentControlProfile:(...args)=>opponentControlProfile(...args),')+'})'));
    const risk=generated.createJointRisk(eval('({'+cfg.riskPorts+'})'));
    forwardPort=forward.m51ForwardBoardState;riskPort=risk.rr23ScenarioModeRisk;jointPort=risk.rr25JointTurnAdjustment;
  }
  m51ForwardBoardState=function(...args){const f=forwardPort(...args);observed.forward.push(JSON.stringify(f));return f};
  rr23ScenarioModeRisk=function(...args){observed.riskCount++;return riskPort(...args)};
  rr25JointTurnAdjustment=function(...args){observed.jointCount++;return jointPort(...args)};
  if(cfg.modular){
    const {createSelectionSearch,createLeadSearch,createOpeningSearch,createForwardSelection}=new Function(cfg.source+'\nreturn {createSelectionSearch,createLeadSearch,createOpeningSearch,createForwardSelection}')();
    const withField=(field,fn)=>{const prior=openingContext;openingContext=field;try{return fn()}finally{openingContext=prior}};
    const evaluatePreviewOpening=createOpeningSearch({scenarioSet:m4OpeningScenarioSet,battleMemberForMode,openingFields,withField,tacticalEnsureCache,tacticalTurnActionCandidates,controlProfileForPair,tacticalPairScore,tacticalTurnActionRecord,canonicalOpponentId,rr23ScenarioModeRisk,rr23WideModeSafety});
    const rr22SelectionForwardAdjustment=createForwardSelection({openingFields,withField,tacticalEnsureCache,m51ForwardBoardState,maxPenalty:RR23_FORWARD_MAX_PENALTY});
    const lead=createLeadSearch({combo,pairKey,pairLookup,leadRuleAdjustment,positionHistoryAdjustment,hierarchicalLearning,v4bHistoricalCalibration,leadSaturationAdjustment,leadSafetyAdjustment,pairInteractionAnalysis,turnPlanFor,evaluatePreviewOpening});
    window.modularSelection=createSelectionSearch({combo,megaCandidatesForMembers,battleMemberForMode,shadowOwnEvaluations,monScores,pairLookup,pairKey,bestLead:lead,rr22DeploymentAdjustedInteractions,selectionRuleAdjustment,hierarchicalLearning,v4bHistoricalCalibration,completeness,empiricalBonus,megaWeatherControlBonus,explainCombo,normalizePokemonName,rr22SelectionForwardAdjustment,recommendationTrust});
    const text=calculateSteps.toString(),start=text.indexOf('  const scoreMode='),end=text.indexOf('runtimeResults=results;');
    if(start<0||end<=start)throw Error('Unknown legacy boundary');
    const replacement='  const results=yield* window.modularSelection(t,{weights:state.weights,competitiveTeamSample:state.logs.filter(l=>l.team===state.team&&isCompetitiveLog(l)).length,shadowEnabled:state.algorithm?.shadowAssist,maxPenalty:RR23_FORWARD_MAX_PENALTY});const trust=results[0]?.trust;';
    window.selectionGenerator=(0,eval)('('+text.slice(0,start)+replacement+text.slice(end)+')')();
  }else window.selectionGenerator=calculateSteps();
  return {...imported,rivals:state.rivals.length,history:state.logs.length};
}"""
RESULT=r"""()=>{
  if(openingContext!==null)throw Error('Leaked opening context');
  const rows=state.lastResults;
  if(rows.length!==15||new Set(rows.map(r=>[...r.names].sort().join('|'))).size!==15||rows.some(r=>r.names.length!==4||r.lead.length!==2||!r.turn||!Number.isFinite(r.score)))throw Error('Incomplete recommendations');
  const modes=runtimeResults.reduce((a,r)=>a+(r._rr22Modes||[r]).length,0);
  const forward=runtimeResults.flatMap(r=>r._rr22Modes||[r]).filter(r=>!r.forwardSelection?.skippedByPerformanceGate).length;
  state.revealedOpponentLead=state.rivals.slice(0,2).map(r=>r.name);
  const p=tacticalLivePlan(selectedRecommendation());
  if(!p?.primary||!Array.isArray(p.cockpitActions)||p.cockpitActions.length!==2)throw Error('Incomplete Live T1');
  return {rows,modes,forward,mechanics:window.mechanicsObserved,live:{primary:p.primary,alternative:p.alternative,actions:p.cockpitActions}};
}"""
def run(browser,raw,backup,source,generated,team,modular,preview_index,keep_history):
    page=browser.new_page();errors=[];console_errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda msg:console_errors.append(msg.text) if msg.type=='error' and not msg.text.startswith('Failed to load resource') else None)
    page.on('dialog',lambda d:d.dismiss());page.route('**/*',lambda r:r.abort())
    try:
        page.set_content(raw.decode(),wait_until='domcontentloaded',timeout=30000)
        page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'",timeout=30000)
        page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""",backup)
        imported=page.evaluate(SETUP,dict(modular=modular,source=source,generated=generated,forwardPorts=FORWARD_PORTS,riskPorts=RISK_PORTS,team=team,previewIndex=preview_index,keepHistory=keep_history))
        start=time.monotonic();progress=[]
        for _ in range(80):
            step=page.evaluate("""()=>{const n=window.selectionGenerator.next();return {done:n.done,progress:n.done?null:n.value}}""")
            if step['done']:break
            progress.append(step['progress'])
        else:raise RuntimeError('Incomplete generator')
        seconds=time.monotonic()-start
        result=page.evaluate(RESULT)
        if errors or console_errors:raise RuntimeError('Unexpected page or console error')
        print(json.dumps(dict(modular=modular,imported=imported,seconds=round(seconds,3),rows=len(result['rows']),modes=result['modes'],forward=result['forward'],forwardCalls=len(result['mechanics']['forward']),riskCalls=result['mechanics']['riskCount'],jointCalls=result['mechanics']['jointCount'],pageErrors=len(errors),consoleErrors=len(console_errors))),flush=True)
        return result,progress,imported
    finally:page.close()
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('html',type=Path);p.add_argument('backup',type=Path);p.add_argument('--team',required=True);p.add_argument('--preview-index',type=int,default=0);p.add_argument('--keep-history',action='store_true');a=p.parse_args()
    if a.preview_index<0:raise ValueError('Preview index must be nonnegative')
    raw=a.html.read_bytes();digest=hashlib.sha256(raw).hexdigest()
    if digest not in ALLOWED:raise ValueError('Unrecognized reference')
    backup=a.backup.read_text();source='\n'.join((ROOT/'src/engine'/f).read_text() for f in ['selection-score.mjs','lead-search.mjs','selection-search.mjs','opening-search.mjs','forward-selection.mjs'])
    source='\n'.join(l for l in source.splitlines() if not l.startswith('import ')).replace('export function ','function ')
    generated=generate(raw).replace('export function ','function ')
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            control=run(browser,raw,backup,source,generated,a.team,False,a.preview_index,a.keep_history);candidate=run(browser,raw,backup,source,generated,a.team,True,a.preview_index,a.keep_history)
            for key in ['rows','modes','forward','live','mechanics']:
                if control[0][key]!=candidate[0][key]:raise RuntimeError('Mismatch: '+key)
            if control[1:]!=candidate[1:]:raise RuntimeError('Mismatch: progress/import')
            print(json.dumps(dict(sha256=digest,status='PASS',recommendations=len(control[0]['rows']),liveParity=True,progressSteps=len(control[1]))),flush=True)
        finally:browser.close()
if __name__=='__main__':main()
