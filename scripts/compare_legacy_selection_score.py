#!/usr/bin/env python3
"""Instrument the exact reference generator, compare extracted arithmetic in situ.
No recommendations or personal data are printed. Run with a hard process timeout.
"""
import hashlib,json,sys,time
from pathlib import Path
from playwright.sync_api import sync_playwright
ALLOWED={'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d','acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}
ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/'src/engine/selection-score.mjs').read_text().replace('export function ','function ')
raw=Path(sys.argv[2]).read_bytes();digest=hashlib.sha256(raw).hexdigest()
if digest not in ALLOWED:raise ValueError('Unrecognized reference')
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    try:
        page=browser.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.dismiss());page.route('**/*',lambda r:r.abort())
        page.set_content(raw.decode(),wait_until='domcontentloaded',timeout=30000);page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
        page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""",Path(sys.argv[1]).read_text())
        page.evaluate(r"""source=>{
          window.selectionCheck=new Function(source+'\nreturn {scoreSelectionMode,forwardGate}')();window.selectionChecks={mode:0,gate:0};
          const p=state.logs.find(l=>l.previewRivals?.length===6);if(!p)throw Error('Missing preview');
          state.team=Object.keys(teams)[0];state.rivals=p.previewRivals.map(r=>({...r}));state.logs=[];state.opponentIntel={};state.archetypes=[];state.revealedOpponentLead=[];state.revealedOpponentBack=[];state.revealedOpponentMega='';state.battleTimeline=null;state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};state.lastResults=[];state.lastRecommendation=null;state.registerDraft=null;state.manualPlanOverride=null;state.selectedRecommendationIndex=0;
          let text=calculateSteps.toString();
          const replace=(old,next)=>{if(text.split(old).length!==2)throw Error('Unexpected generator boundary');text=text.replace(old,next)};
          replace('syn=clamp(35+syn*3.3+completeness(members)+interactions.selectionScore);','const rawPairSynergy=syn,complete=completeness(members);syn=clamp(35+syn*3.3+complete+interactions.selectionScore);');
          replace('score=Math.max(1,score+ruleImpact+selectionLearningImpact+megaWeatherControlBonus(activeMegaBase,rawMembers));','const weatherBonus=megaWeatherControlBonus(activeMegaBase,rawMembers);score=Math.max(1,score+ruleImpact+selectionLearningImpact+weatherBonus);');
          replace('const preForwardScore=score,forwardSelection=',`const actual=window.selectionCheck.scoreSelectionMode({individual:indiv,pairSynergy:rawPairSynergy,completeness:complete,interactionScore:interactions.selectionScore,leadScore:lead.s,selectionRuleScore:selectionRules.score,leadRuleScore:lead.rules.score,selectionLearning:selectionLearning.selection,historicalCalibration:historicalCalibration.selection,competitiveTeamSample:state.logs.filter(l=>l.team===state.team&&isCompetitiveLog(l)).length,empirical:emp.score,weights:w,megaWeatherBonus:weatherBonus,megaCandidateCount:candidates.length,shadowExpected:members.map(m=>shadowMap.get(m.name)),shadowMean,shadowEnabled:state.algorithm?.shadowAssist});const expected={score,offense,defense,utility,syn,selectionLearningCap,selectionLearningImpact,shadowQuartet,shadowAssist};if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Selection arithmetic mismatch');window.selectionChecks.mode++;const preForwardScore=score,forwardSelection=`);
          replace('for(let ri=0;ri<results.length;ri++){',`const gate=window.selectionCheck.forwardGate(allModes.map(m=>m.preForwardScore??m.score),RR23_FORWARD_MAX_PENALTY);if(gate.cutoff!==forwardCutoff||!gate.eligible.every((v,i)=>v===((allModes[i].preForwardScore??allModes[i].score)>=forwardCutoff)))throw Error('Gate mismatch');window.selectionChecks.gate++;for(let ri=0;ri<results.length;ri++){`);
          window.selectionProbe=(0,eval)('('+text+')')();
        }""",source)
        start=time.monotonic()
        for i in range(64):
            r=page.evaluate("""()=>{const n=window.selectionProbe.next();return {done:n.done,count:n.done?n.value?.length:0}}""")
            if r['done']:break
        else:raise RuntimeError('Incomplete generator')
        report=page.evaluate("""()=>({checks:window.selectionChecks,rows:state.lastResults.length,distinct:new Set(state.lastResults.map(r=>[...r.names].sort().join('|'))).size,penaltyBound:RR23_FORWARD_MAX_PENALTY})""")
        if errors or report['rows']!=15 or report['distinct']!=15 or report['checks']['gate']!=1:raise RuntimeError('Incomplete or erroneous analysis')
        print(json.dumps(dict(sha256=digest,**report,seconds=round(time.monotonic()-start,3),pageErrors=len(errors))),flush=True)
    finally:browser.close()
