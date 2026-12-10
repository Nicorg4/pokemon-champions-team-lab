#!/usr/bin/env python3
"""Local diagnostic for openingPairMemo ownership; no production changes.
Run with trusted local HTML/backup and an external hard timeout. Only aggregate
counts and hashes of selected outputs are printed; keep reports local.
"""
import argparse
import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ALLOWED = {
    'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d',
    'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e',
}

PROBE = r"""cfg=>{
  state.team=cfg.team;
  state.rivals=cfg.rivals.map(name=>{
    const p=findPokemonByName(name);if(!p)throw Error('Unknown rival');
    return{name:p.name,type1:p.t1,type2:p.t2};
  });
  if(teams[cfg.team]?.members?.length!==6||new Set(state.rivals.map(r=>r.name)).size!==6)
    throw Error('Expected six own members and six distinct rivals');
  state.revealedOpponentLead=[];state.revealedOpponentBack=[];state.revealedOpponentMega='';
  state.battleTimeline=null;
  state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};
  state.lastResults=[];state.lastRecommendation=null;state.registerDraft=null;
  state.manualPlanOverride=null;state.selectedRecommendationIndex=0;state.archetypes=[];
  if(!cfg.history){state.logs=[];state.opponentIntel={};}
  runtimeResults=[];_analysisMemo=createAnalysisMemo();resetOpeningSearch();
  const counts={writes:0,hits:0,changedHits:0,scoreChangedHits:0,notesChangedHits:0,changedEntries:0,maxAbsoluteScoreDrift:0};
  const snapshots=new Map(),cache=openingPairMemo,set=cache.set,get=cache.get;
  const copy=v=>({...v,notes:[...(v.notes||[])]});
  const snap=v=>({score:v.score,notes:JSON.stringify(v.notes||[])});
  cache.set=function(key,value){
    counts.writes++;snapshots.set(key,snap(value));
    return set.call(this,key,cfg.copy?copy(value):value);
  };
  cache.get=function(key){
    const v=get.call(this,key);
    if(v&&snapshots.has(key)){
      counts.hits++;const s=snapshots.get(key),n=snap(v);
      const sc=!Object.is(s.score,n.score),nc=s.notes!==n.notes;
      if(sc||nc)counts.changedHits++;
      if(sc){counts.scoreChangedHits++;counts.maxAbsoluteScoreDrift=Math.max(counts.maxAbsoluteScoreDrift,Math.abs(n.score-s.score))}
      if(nc)counts.notesChangedHits++;
    }
    return cfg.copy&&v?copy(v):v;
  };
  const all=teams[state.team].members.map(m=>battleMemberForMode(m,'')),pair=all.slice(0,2);
  const sets=[all.slice(0,4),[...pair,...all.slice(4,6)]],results=[];
  for(const i of cfg.reverse?[1,0]:[0,1]){
    const r=evaluatePreviewOpening(pair,sets[i]);
    if(!r?.primary)throw Error('Incomplete opening');
    results[i]={score:r.score,primary:r.primary,alternative:r.alternative,audit:r.audit};
  }
  for(const [k,v] of cache){
    const s=snapshots.get(k),n=snap(v);
    if(s&&(!Object.is(s.score,n.score)||s.notes!==n.notes))counts.changedEntries++;
  }
  return{...counts,cacheSize:cache.size,history:state.logs.length,results};
}"""


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('html', type=Path)
    p.add_argument('backup', type=Path)
    p.add_argument('--team', required=True)
    p.add_argument('--rivals', nargs=6, required=True)
    p.add_argument('--history', action='store_true')
    p.add_argument('--copy', action='store_true')
    p.add_argument('--reverse', action='store_true')
    a = p.parse_args()
    raw = a.html.read_bytes()
    if hashlib.sha256(raw).hexdigest() not in ALLOWED:
        raise ValueError('Unrecognized reference')
    with sync_playwright() as w:
        browser = w.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                    args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            page = browser.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: d.dismiss())
            page.route('**/*', lambda r: r.abort())
            page.set_content(raw.decode(), wait_until='domcontentloaded')
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
            page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""", a.backup.read_text())
            result = page.evaluate(PROBE, dict(team=a.team, rivals=a.rivals, history=a.history, copy=a.copy, reverse=a.reverse))
            if errors:
                raise RuntimeError('Unexpected page errors')
            rows = result.pop('results')
            result['resultHashes'] = [hashlib.sha256(json.dumps(row, sort_keys=True).encode()).hexdigest() for row in rows]
            print(json.dumps(dict(**result, pageErrors=len(errors), copy=a.copy, reverse=a.reverse)), flush=True)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
