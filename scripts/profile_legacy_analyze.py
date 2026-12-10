#!/usr/bin/env python3
"""Local-only Engine 52 diagnostic. Run under an external hard timeout.
Requires Playwright Python and Chromium. No raw backup, team names, or plans printed.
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


def emit(**data):
    print(json.dumps(data), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('html', type=Path)
    parser.add_argument('backup', type=Path)
    parser.add_argument('--team', required=True)
    parser.add_argument('--rivals', nargs=6, required=True)
    parser.add_argument('--chromium', default='/usr/bin/chromium')
    parser.add_argument('--zero-history', action='store_true')
    parser.add_argument('--profile', action='store_true')
    args = parser.parse_args()
    raw = args.html.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest not in ALLOWED:
        raise ValueError('Unrecognized legacy HTML')
    emit(stage='reference', sha256=digest, zeroHistory=args.zero_history, profiling=args.profile)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium, headless=True,
                                    args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            page = browser.new_page()
            errors = []
            page.on('pageerror', lambda _: errors.append('pageerror'))
            page.on('dialog', lambda dialog: dialog.dismiss())
            page.route('**/*', lambda route: route.abort())
            t = time.monotonic()
            page.set_content(raw.decode('utf-8'), wait_until='domcontentloaded', timeout=15000)
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'", timeout=15000)
            emit(stage='boot', seconds=time.monotonic()-t)
            t = time.monotonic()
            imported = page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}));return {logs:state.logs.length,teams:Object.keys(teams).length}}""", args.backup.read_text())
            emit(stage='import', seconds=time.monotonic()-t, **imported)
            setup = page.evaluate("""cfg=>{
                if(teams[cfg.team]?.members?.length!==6)throw Error('Expected a six-member team');
                state.team=cfg.team;
                state.rivals=cfg.rivals.map(name=>{const p=findPokemonByName(name);if(!p)throw Error('Unrecognized rival');return{name:p.name,type1:p.t1,type2:p.t2}});
                if(new Set(state.rivals.map(r=>r.name)).size!==6)throw Error('Expected six distinct rivals');
                state.revealedOpponentLead=[];state.revealedOpponentBack=[];state.revealedOpponentMega='';state.battleTimeline=null;
                state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};
                state.lastResults=[];state.lastRecommendation=null;state.registerDraft=null;state.manualPlanOverride=null;state.selectedRecommendationIndex=0;state.archetypes=[];
                if(cfg.zeroHistory){state.logs=[];state.opponentIntel={};}
                window.diagProfile={};
                if(cfg.profile)for(const key of ['bestLead','evaluatePreviewOpening','rr22SelectionForwardAdjustment','shadowOwnEvaluations','hierarchicalLearning','monScores']){
                    const original=window[key];if(typeof original!=='function')continue;
                    window[key]=function(...args){const t=performance.now();try{return original.apply(this,args)}finally{const r=window.diagProfile[key]||={calls:0,ms:0};r.calls++;r.ms+=performance.now()-t}};
                }
                window.diagSteps=calculateSteps();return {logs:state.logs.length,rivals:state.rivals.length};
            }""", dict(team=args.team, rivals=args.rivals, zeroHistory=args.zero_history, profile=args.profile))
            emit(stage='setup', **setup)
            t = time.monotonic()
            for index in range(64):
                start = time.monotonic()
                emit(stage='step_start', index=index)
                result = page.evaluate("""()=>{const next=window.diagSteps.next();return next.done?{done:true,count:next.value?.length,profile:window.diagProfile}:{done:false,progress:next.value}}""")
                emit(stage='step_end', index=index, seconds=time.monotonic()-start, **result)
                if result['done']:
                    break
            else:
                raise RuntimeError('Step limit reached without completion')
            checks = page.evaluate("""()=>{const rows=state.lastResults||[];return {count:rows.length,uniqueQuartets:new Set(rows.map(r=>[...r.names].sort().join('|'))).size,wellFormed:rows.every(r=>r.names.length===4&&new Set(r.names).size===4&&r.lead.length===2&&new Set(r.lead).size===2&&r.lead.every(n=>r.names.includes(n))&&typeof r.turn==='string'&&r.turn.trim().length>0&&Number.isFinite(r.score))}}""")
            emit(stage='analyze_complete', seconds=time.monotonic()-t, **checks, pageErrors=len(errors))
            if result['count'] != 15 or checks['count'] != 15 or checks['uniqueQuartets'] != 15 or not checks['wellFormed'] or errors:
                raise RuntimeError('Analyze structural checks failed')
            t = time.monotonic()
            live = page.evaluate("""()=>{state.revealedOpponentLead=state.rivals.slice(0,2).map(r=>r.name);const p=tacticalLivePlan(selectedRecommendation());return {primary:typeof p.primary==='string'&&p.primary.trim().length>0,alternative:typeof p.alternative==='string'&&p.alternative.trim().length>0,actions:p.cockpitActions?.length||0}}""")
            emit(stage='live_t1', seconds=time.monotonic()-t, **live, pageErrors=len(errors))
            if not live['primary'] or live['actions'] != 2 or errors:
                raise RuntimeError('Live T1 structural checks failed')
            emit(stage='complete', status='PASS', scope='Structural smoke only; no tactical correctness or legal-action claim')
        finally:
            browser.close()


if __name__ == '__main__':
    main()
