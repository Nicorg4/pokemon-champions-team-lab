"""Real browser -> loopback synthetic-data E2E; no private engine required."""
import json
import shutil
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from data_workspace import DataWorkspace
from local_app import Server

def main():
    fixture={'state':{'engineVersion':51,'dataSchemaVersion':36,'logs':[{
        'id':'fixture','team':'Example','date':'2026-01-01','season':'S','result':'Victoria','p1':'A',
        'selectionWorked':'Sí','battleTimeline':{'turns':[{'turn':1,'our':[{'name':'A','attemptedMove':'Protect','move':'','fainted':False}],'opp':[],'field':{'trickRoom':False}}]}}]},'teams':{}}
    fixture['state']['unknownMetadata']=9007199254740993
    raw=(' '+json.dumps(fixture,ensure_ascii=False,indent=3)+'\n').encode()
    errors=[]
    with Server(DataWorkspace(raw),0) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as w:
                executable=shutil.which('chromium') or shutil.which('google-chrome') or shutil.which('chromium-browser')
                if not executable:raise RuntimeError('Real Chromium/Chrome required')
                browser=w.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
                try:
                    page=browser.new_page(viewport={'width':1100,'height':900},accept_downloads=True)
                    page.on('pageerror',lambda e:errors.append(str(e)))
                    page.goto(server.origin,wait_until='domcontentloaded')
                    expect(page.locator('#status')).to_contain_text('Listo.')
                    assert page.locator('#setup').is_hidden() and page.locator('#builder').is_hidden()
                    page.click('#legacy-search')
                    expect(page.locator('#legacy-rows tr')).to_have_count(1)
                    page.locator('#legacy-rows button').click()
                    expect(page.locator('#legacy-timeline')).to_be_visible()
                    page.locator('#legacy-timeline summary').click()
                    assert 'attemptedMove: Protect' in page.locator('#legacy-timeline').inner_text()
                    with page.expect_download() as event:page.click('#export-original')
                    downloaded=Path(event.value.path()).read_bytes()
                    assert downloaded==raw and json.loads(downloaded)==fixture
                    page.fill('#damage-attack','137');page.fill('#damage-defense','119');page.select_option('#damage-category','special')
                    page.click('#damage-calculate')
                    expect(page.locator('#damage-output')).to_contain_text('35–42 HP')
                    page.fill('#damage-attack','0');page.click('#damage-calculate')
                    expect(page.locator('#damage-output')).to_contain_text('Invalid attack')
                    page.click('#damage-reset');assert page.locator('#damage-attack').input_value()=='123'
                    page.locator('#benchmarks summary').click()
                    page.fill('#benchmark-targetPercent','0');page.click('#benchmark-run')
                    expect(page.locator('#benchmark-output')).to_contain_text('Inversión mínima')
                    expect(page.locator('#benchmark-output')).to_contain_text('0 SP')
                    page.select_option('#benchmark-kind','bulk');page.fill('#benchmark-budget','2');page.click('#benchmark-run')
                    expect(page.locator('#benchmark-output')).to_contain_text('6 combinaciones evaluadas')
                    expect(page.locator('#benchmark-output')).to_contain_text('0 total')
                    page.set_viewport_size({'width':390,'height':844})
                    assert page.evaluate('()=>document.documentElement.scrollWidth<=window.innerWidth')
                    assert not errors,errors
                finally:browser.close()
        finally:server.shutdown();thread.join()
    print(json.dumps({'status':'PASS','realBrowserToServer':True,'syntheticBackup':True,'timeline':True,'download':True,'exactOriginalBytes':True,'damage':True,'mobile':True,'pageErrors':len(errors)}))

if __name__=='__main__':main()
