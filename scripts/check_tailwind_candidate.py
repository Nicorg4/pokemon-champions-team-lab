"""Test candidate in a fresh offline Chromium page; never persist modified HTML."""
import argparse, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from tailwind_candidate import patch

CHECK = r'''candidate=>{
 const make=(name,moves=[])=>{const p=findPokemonByName(name);if(!p)throw Error('Missing fixture');return {name:p.name,type1:p.t1,type2:p.t2,moves};};
 const setter=make('Whimsicott',['Tailwind']),other=make('Garchomp'),board=[setter,other];
 state.logs=[];state.opponentIntel={};state.rivals=board;state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};resetOpeningSearch();
 const denial={rows:[{target:setter,combined:1}]};
 const field=(b=board,d=null)=>m51FieldProjection([],b,d?{actionDenial:d}:null);
 const projected=field().rivalTailwindProbability,denied=field(board,denial).rivalTailwindProbability,neutral=field([]).rivalTailwindProbability;
 const response=(d=null)=>m52OpponentResponseDistribution([],[],board,d,[]).branches.filter(b=>b.control==='tailwind');
 const branches=response(),deniedBranches=response(denial);
 const weak=make('Vivillon'),prior=make('Whimsicott');
 const weakConfidence=rr23ModeProfile(weak,[weak]).tailwind,priorConfidence=rr23ModeProfile(prior,[prior]).tailwind;
 const weakProjection=field([weak]).rivalTailwindProbability,priorProjection=field([prior]).rivalTailwindProbability,otherProjection=field([other]).rivalTailwindProbability;
 if(weakConfidence!==.08||priorConfidence<.35)throw Error('Unexpected fixture confidence');
 if(candidate&&(weakProjection!==0||otherProjection!==0||priorProjection!==.62*priorConfidence))throw Error('Evidence hierarchy invariant failed');
 state.speedSimulation.trickRoom=true;const tr=field();
 state.speedSimulation.rivalTailwind=true;const active=field();const activeBranches=response();
 if(candidate){if(!(projected===.62&&denied===0&&neutral===0&&branches.length>0&&deniedBranches.length===0&&active.rivalTailwindProbability===1&&activeBranches.length===0&&tr.trickRoomProbability===1&&tr.rivalTailwindProbability===.62))throw Error('Tailwind invariant failed: '+JSON.stringify({projected,denied,neutral,branches:branches.length,deniedBranches:deniedBranches.length,active:active.rivalTailwindProbability,activeBranches:activeBranches.length,tr}));}
 else if(projected!==0||branches.length!==0)throw Error('Legacy defect not reproduced');
 return {projected,denied,neutral,weakConfidence,priorConfidence,weakProjection,priorProjection,otherProjection,branches:branches.length,deniedBranches:deniedBranches.length,active:active.rivalTailwindProbability,activeBranches:activeBranches.length,tr:tr.trickRoomProbability,trTailwind:tr.rivalTailwindProbability};
}'''

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('html',type=Path);a=p.parse_args();raw=a.html.read_bytes();modified=patch(raw)
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            for candidate in [False,True]:
                page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda r:r.abort())
                try:
                    page.set_content(modified if candidate else raw.decode(),wait_until='domcontentloaded',timeout=30000);page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'",timeout=30000)
                    report=page.evaluate(CHECK,candidate)
                    if errors:raise RuntimeError('Unexpected page errors')
                    print(json.dumps(dict(candidate=candidate,**report,pageErrors=len(errors))),flush=True)
                finally:page.close()
        finally:browser.close()
if __name__=='__main__':main()
