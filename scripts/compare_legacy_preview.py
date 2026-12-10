#!/usr/bin/env python3
"""Local-only preview aggregation parity; no individual recommendations printed."""
import hashlib,json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ALLOWED={'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d','acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}
ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/'src/engine/opponent-preview.mjs').read_text().replace('export function ','function ')
raw=Path(sys.argv[2]).read_bytes(); digest=hashlib.sha256(raw).hexdigest()
if digest not in ALLOWED: raise ValueError('Unrecognized reference')
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    try:
        page=browser.new_page(); errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.dismiss());page.route('**/*',lambda r:r.abort())
        page.set_content(raw.decode(),wait_until='domcontentloaded',timeout=30000)
        page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
        page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""",Path(sys.argv[1]).read_text())
        result=page.evaluate(r"""source=>{
          const mod=new Function(source+'\nreturn {combinations,matchupFromSignals,createPreviewModel,leadWeights,openingScenarios}')();
          const model=mod.createPreviewModel({canonicalOpponentId,adaptiveKnowledgeFor,opponentQuartetCoherence,opponentBringEvidence,opponentPairBringEvidence,opponentMatchupBringFit,m4PairMotif,m4OpponentPairLeadPropensity,m4OpponentLeadPropensity,opponentLeadEvidence});
          const counts={combinations:0,matchup:0,bring:0,pairs:0,weights:0,scenarios:0};
          const serialize=x=>JSON.stringify(x,(_,v)=>v instanceof Map?[...v]:v instanceof Set?[...v]:v);
          const compare=(key,a,b)=>{const aa=serialize(a),bb=serialize(b);if(aa!==bb)throw Error('Mismatch '+key);counts[key]++};
          for(let n=0;n<=6;n++)for(let k=0;k<=6;k++){const arr=Array.from({length:n},(_,i)=>i);compare('combinations',combo(arr,k),mod.combinations(arr,k));}
          const originalLogs=state.logs.slice(),originalIntel=state.opponentIntel;
          const previews=originalLogs.filter(l=>l.previewRivals?.length===6).filter((_,i)=>i%29===0).slice(0,5).map(l=>l.previewRivals.map(r=>({...r})));
          if(previews.length!==5)throw Error('Expected five complete previews');
          const reset=()=>{_analysisMemo=null;resetOpeningSearch();_opponentBringCache={key:'',value:null};M4_HISTORY_CACHE={key:'',value:null};M4_LEAD_CACHE={key:'',all:null,weighted:null};RR25_CONTEXT_CACHE.key='';};
          let i=0;
          for(const teamKey of Object.keys(teams))for(const history of [false,true]){
            state.team=teamKey;state.rivals=previews[i%previews.length].map(r=>({...r}));i++;
            state.logs=history?originalLogs:[];state.opponentIntel=history?originalIntel:{};
            state.archetypes=[];reset();
            const ctx=rr25ContextSummary();
            for(const auto of [false,true]){state.algorithm.autoKnowledge=auto;state.archetypes=auto?['Tailwind']:[];reset();compare('matchup',matchupProfile(),mod.matchupFromSignals({rivals:state.rivals,manualThreats:state.archetypes,autoKnowledge:auto,detected:detectOpponentKnowledge()}));}
            const expected=opponentBringModel(),actual=model.bringModel(state.rivals,ctx);compare('bring',expected,actual);
            const pairs=model.allLeadPairs(state.rivals,actual);compare('pairs',m4AllOpponentLeadPairs(),pairs);
            const weighted=mod.leadWeights(pairs,actual);compare('weights',opponentLeadWeights(),weighted);compare('scenarios',m4OpeningScenarioSet(),mod.openingScenarios(weighted,actual));
          }
          return {...counts,teams:Object.keys(teams).length,logs:originalLogs.length,previews:previews.length};
        }""",source)
        if errors:raise RuntimeError('Unexpected page errors')
        print(json.dumps(dict(sha256=digest,**result,pageErrors=len(errors))),flush=True)
    finally:browser.close()
