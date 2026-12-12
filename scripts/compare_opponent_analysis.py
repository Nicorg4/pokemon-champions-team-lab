#!/usr/bin/env python3
"""Local differential tests for the extracted effective opponent analysis."""
import argparse
import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from generate_opponent_analysis import generate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('html', type=Path)
    parser.add_argument('backup', type=Path)
    args = parser.parse_args()
    raw = args.html.read_bytes()
    source = generate(raw).replace('export function ', 'function ')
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
            page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""", args.backup.read_text())
            print("boot and import complete", flush=True)
            report = page.evaluate(r"""source=>{
              const create=new Function(source+'\nreturn createOpponentAnalysis')();
              const ports={adaptiveKnowledgeFor,rivalKnowledgeBundle,m42RawMeta,observedOpponentSignals,canonicalMoveName,canonicalAbilityName,abilityKnowledge,moveKnowledge,normalizePokemonName,megaFormsForBase,speciesKnowledgeFor,rivalDefs,eff,combo};
              const mod=create(ports),counts={profiles:0,mechanics:0,motifs:0,quartets:0,fit:0};
              const serialize=x=>JSON.stringify(x,(_,v)=>v instanceof Map?[...v]:v instanceof Set?[...v]:v);
              const compare=(key,a,b)=>{if(serialize(a)!==serialize(b))throw Error('Mismatch: '+key);counts[key]++};
              const logs=state.logs.slice(),intel=state.opponentIntel;
              const previews=logs.filter(l=>l.previewRivals?.length===6).filter((_,i)=>i%29===0).slice(0,1).map(l=>l.previewRivals.map(r=>({...r})));
              if(previews.length!==1)throw Error('Expected one complete preview');
              const reset=()=>{resetOpeningSearch();_analysisMemo=createAnalysisMemo();};
              for(const history of [false,true]){
                state.logs=history?logs:[];state.opponentIntel=history?intel:{};
                for(let i=0;i<previews.length;i++){
                  const rivals=previews[i];state.rivals=rivals;state.team=Object.keys(teams)[i];reset();
                  for(const r of rivals){
                    compare('profiles',m42OpponentCapabilityProfile(r),mod.m42OpponentCapabilityProfile(r));
                    compare('mechanics',m4OpponentMechanics(r),mod.m4OpponentMechanics(r));
                    compare('fit',opponentMatchupBringFit(r),mod.opponentMatchupBringFit(r,teams[state.team].members));
                  }
                  for(const [a,b] of combo(rivals,2).slice(0,2))compare('motifs',m4PairMotif(a,b),mod.m4PairMotif(a,b));
                  for(const group of combo(rivals,4).slice(0,1)){const entries=group.map(r=>({r,k:adaptiveKnowledgeFor(r.name)}));compare('quartets',opponentQuartetCoherence(entries),mod.opponentQuartetCoherence(entries));}
                  // Changed revealed move input, reset the legacy caches for a clean reference.
                  for(const r of rivals.slice(0,1)){const variant={...r,moves:[{name:'Trick Room'}]};reset();compare('profiles',m42OpponentCapabilityProfile(variant),mod.m42OpponentCapabilityProfile(variant));}
                }
              }
              return {counts,logs:logs.length,teams:Object.keys(teams).length,previews:previews.length};
            }""", source)
            if errors:
                raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=hashlib.sha256(raw).hexdigest(), **report, pageErrors=len(errors))), flush=True)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
