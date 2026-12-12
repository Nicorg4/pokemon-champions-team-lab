"""Compare full source, Node migration, and original Chromium migration views."""
import argparse
import hashlib
import json
from pathlib import Path
from build_node_bundle import verify_bundle
from check_node_migration import FIELDS,restore,summarize


def browser_view(raw,data,chromium):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            page=browser.new_page();errors=[];console=[]
            page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:console.append(m.text) if m.type=='error' and not m.text.startswith('Failed to load resource') else None)
            page.on('dialog',lambda d:d.dismiss());page.route('**/*',lambda r:r.abort())
            page.set_content(raw.decode('utf-8'),wait_until='domcontentloaded',timeout=30000)
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'",timeout=30000)
            page.evaluate("async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}",json.dumps(data,ensure_ascii=False))
            result=page.evaluate("fields=>({engine:ENGINE_VERSION,schema:DATA_SCHEMA_VERSION,teams:Object.keys(teams),logs:state.logs.map(l=>Object.fromEntries(['id',...fields].filter(k=>Object.hasOwn(l,k)).map(k=>[k,l[k]])))})",FIELDS)
            if errors or console:raise RuntimeError('Unexpected browser errors')
            return result
        finally:browser.close()


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('html',type=Path);p.add_argument('backup',type=Path);p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args()
    bundle=verify_bundle(json.loads(a.bundle.read_text()));raw=a.html.read_bytes();data=json.loads(a.backup.read_text())
    if hashlib.sha256(raw).hexdigest()!=bundle['referenceSha256']:raise ValueError('Reference mismatch')
    node=restore(bundle,data);browser=browser_view(raw,data,a.chromium)
    equal=node==browser
    print(json.dumps({'browserNodeParity':equal,'sourceEquality':summarize(data,node),'browserLogs':len(browser['logs']),'browserPageErrors':0,'browserUnexpectedConsoleErrors':0}),flush=True)
    if not equal:raise SystemExit(1)

if __name__=='__main__':main()
