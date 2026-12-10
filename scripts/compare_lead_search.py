#!/usr/bin/env python3
"""Compare legacy lead ranking against extracted orchestration for one quartet."""
import argparse
import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from generate_opponent_analysis import ALLOWED


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('html', type=Path)
    p.add_argument('backup', type=Path)
    a = p.parse_args()
    raw = a.html.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest not in ALLOWED:
        raise ValueError('Unrecognized reference')
    source = (Path(__file__).resolve().parents[1] / 'src/engine/lead-search.mjs').read_text().replace('export function ', 'function ')
    with sync_playwright() as w:
        browser = w.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            page = browser.new_page()
            errors = []
            page.on('pageerror', lambda _: errors.append('pageerror'))
            page.on('dialog', lambda d: d.dismiss())
            page.route('**/*', lambda r: r.abort())
            page.set_content(raw.decode(), wait_until='domcontentloaded', timeout=30000)
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'", timeout=30000)
            page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""", a.backup.read_text())
            report = page.evaluate(r"""source=>{
              const create=new Function(source+'\nreturn createLeadSearch')();
              const preview=state.logs.find(l=>l.previewRivals?.length===6);
              if(!preview)throw Error('Missing complete preview');
              state.team=Object.keys(teams)[0];state.rivals=preview.previewRivals.map(r=>({...r}));state.logs=[];state.opponentIntel={};state.archetypes=[];state.revealedOpponentLead=[];state.revealedOpponentBack=[];state.revealedOpponentMega='';state.battleTimeline=null;state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};state.lastResults=[];state.lastRecommendation=null;state.registerDraft=null;state.manualPlanOverride=null;state.selectedRecommendationIndex=0;
              const reset=()=>{_analysisMemo=createAnalysisMemo();resetOpeningSearch();BUILD_CAPABILITY_CACHE.clear();TEAM_MODE_CACHE.clear();};
              const t=teams[state.team];
              const ports={combo,pairKey,pairLookup,leadRuleAdjustment,positionHistoryAdjustment,hierarchicalLearning,v4bHistoricalCalibration,leadSaturationAdjustment,leadSafetyAdjustment,pairInteractionAnalysis,turnPlanFor,evaluatePreviewOpening};
              const run=fn=>{reset();const members=t.members.slice(0,4).map(m=>battleMemberForMode(m,''));const result=fn(members,t);if(!result?.pair||!result.runnerUp)throw Error('Incomplete result');return JSON.stringify(result,(_,v)=>v instanceof Map?[...v]:v instanceof Set?[...v]:v);};
              const baseline=run(bestLead),candidate=run(create(ports));
              if(baseline!==candidate)throw Error('Lead result mismatch');
              return {comparison:1,scope:'one quartet, six pairs, zero execution history, full selected result and runner-up'};
            }""", source)
            if errors:
                raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=digest, **report, pageErrors=len(errors))), flush=True)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
