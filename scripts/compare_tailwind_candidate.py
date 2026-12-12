"""Paired semantic candidate smoke; output changes are diagnostics, not parity assertions."""
import argparse, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from tailwind_candidate import patch
import compare_opening_integration as harness


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('html',type=Path);p.add_argument('backup',type=Path)
    p.add_argument('--team',required=True);p.add_argument('--preview-index',type=int,required=True)
    a=p.parse_args()
    if a.preview_index<0:raise ValueError('Invalid preview index')
    raw=a.html.read_bytes();modified=patch(raw).encode();backup=a.backup.read_text()
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            base=harness.run(browser,raw,backup,'',a.team,False,a.preview_index,False)
            candidate=harness.run(browser,modified,backup,'',a.team,False,a.preview_index,False)
            b,c=base[0],candidate[0]
            if base[2]!=candidate[2]:raise RuntimeError('Import/fixture mismatch')
            key=lambda r:tuple(sorted(r['names']))
            before={key(r):r for r in b['rows']};after={key(r):r for r in c['rows']}
            if before.keys()!=after.keys():raise RuntimeError('Quartet enumeration changed')
            delta=[after[k]['score']-v['score'] for k,v in before.items()]
            print(json.dumps(dict(status='STRUCTURAL_PASS',quartets=len(delta),changedScores=sum(abs(x)>1e-9 for x in delta),maxAbsoluteScoreDelta=max(map(abs,delta)),sameTopQuartet=key(b['rows'][0])==key(c['rows'][0]),sameTopLead=b['rows'][0]['lead']==c['rows'][0]['lead'],sameTopT1=b['rows'][0]['turn']==c['rows'][0]['turn'],sameLive=b['live']==c['live'],sameFullRows=b['rows']==c['rows'])),flush=True)
        finally:browser.close()
if __name__=='__main__':main()
