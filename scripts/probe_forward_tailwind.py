#!/usr/bin/env python3
"""Characterize the legacy rival Tailwind forward-projection contract, without patches."""
import hashlib
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from generate_opponent_analysis import ALLOWED

raw=Path(sys.argv[1]).read_bytes()
digest=hashlib.sha256(raw).hexdigest()
if digest not in ALLOWED:raise ValueError('Unrecognized reference')
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    try:
        page=browser.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda r:r.abort())
        page.set_content(raw.decode(),wait_until='domcontentloaded',timeout=30000)
        page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'",timeout=30000)
        report=page.evaluate(r"""()=>{
          const p=findPokemonByName('Whimsicott');if(!p)throw Error('Fixture missing');
          const board=[{name:p.name,type1:p.t1,type2:p.t2,moves:['Tailwind']}];
          state.rivals=board;state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};resetOpeningSearch();
          const control=controlProfileForPair(board),f=m51FieldProjection([],board,null);
          const prior=controlProfileForPair;let forcedError=null;
          try{controlProfileForPair=(...args)=>({...prior(...args),tailwind:true});m51FieldProjection([],board,null)}catch(e){forcedError={name:e.name,missingSymbol:/opponentControlProfile/.test(e.message)}}finally{controlProfileForPair=prior}
          return {signalTailwind:control.signals.has('Tailwind'),tailwindFieldPresent:Object.hasOwn(control,'tailwind'),legacyProjectedProbability:f.rivalTailwindProbability,opponentControlProfileType:typeof opponentControlProfile,forcedError};
        }""")
        if(errors):raise RuntimeError('Unexpected page errors')
        print(json.dumps(dict(sha256=digest,**report,pageErrors=len(errors))),flush=True)
    finally:browser.close()
