"""Native builder and damage workflow, real Chromium and local server.
Only synthetic fixtures; no external code or network in browser."""
import hashlib
import json
import shutil
import subprocess
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from data_workspace import DataWorkspace
from local_app import Server,ROOT

def main():
    fixture=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {nativeFixture} from './tests/native-fixture.mjs'; console.log(JSON.stringify(nativeFixture()));"],cwd=ROOT))
    raw=json.dumps(fixture['catalog']).encode()
    payload={'sha256':hashlib.sha256(raw).hexdigest(),'catalog':fixture['catalog']}
    errors=[]
    with Server(DataWorkspace(None,payload),0) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as w:
                exe=shutil.which('chromium') or shutil.which('google-chrome') or shutil.which('chromium-browser')
                if not exe:raise RuntimeError('Chromium required')
                browser=w.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
                try:
                    page=browser.new_page(viewport={'width':1100,'height':900},accept_downloads=True)
                    page.on('pageerror',lambda e:errors.append(str(e)))
                    page.goto(server.origin,wait_until='domcontentloaded')
                    expect(page.locator('#status')).to_contain_text('Listo.')
                    expect(page.locator('#native-builder')).to_be_visible()
                    assert page.locator('#setup').is_hidden() and page.locator('#legacy-data').is_hidden()
                    page.locator('#native-import').set_input_files({'name':'fixture.json','mimeType':'application/json','buffer':json.dumps(fixture['draft']).encode()})
                    expect(page.locator('#native-result')).to_contain_text('Draft cargado')
                    page.click('#native-audit')
                    expect(page.locator('#native-result')).to_contain_text('Auditoría proyectada: pass')
                    expect(page.locator('#native-result')).to_contain_text('Atk 152')
                    page.select_option('#native-0-item','Stone')
                    page.select_option('#native-0-megaForm','Unit 0 Mega')
                    page.select_option('#native-0-megaAbility','Mega')
                    page.click('#native-audit')
                    expect(page.locator('#native-result')).to_contain_text('Atk 192')
                    page.click('#native-profile')
                    expect(page.locator('#native-profile-result')).to_contain_text('Speed sin campo')
                    expect(page.locator('#native-profile-result')).to_contain_text('Modos y sinergias de la build')
                    page.select_option('#native-profile-mode','1')
                    expect(page.locator('#native-profile-result')).to_contain_text('Unit 0 Mega')
                    with page.expect_download() as ev:page.click('#native-export')
                    exported=json.loads(Path(ev.value.path()).read_text())
                    assert exported['members'][0]['megaForm']=='Unit 0 Mega'
                    page.locator('#native-builder > details > summary').click()
                    page.select_option('#native-attacker','0');page.select_option('#native-defender','1')
                    page.select_option('#native-move','hit');page.check('#native-atk-mega')
                    page.click('#native-prepare')
                    expect(page.locator('#native-damage-status')).to_contain_text('Potencia base')
                    assert page.locator('#damage-attack').input_value()=='192'
                    assert page.locator('#damage-defender1').input_value()=='Normal'
                    assert page.locator('#damage-attacker1').input_value()=='Fire'
                    assert page.locator('#benchmark-maxPoints').input_value()=='32'
                    assert page.locator('#benchmark-budget').input_value()=='2'
                    page.click('#damage-calculate')
                    expect(page.locator('#damage-output')).to_contain_text('HP')
                    page.fill('#damage-attack','191')
                    expect(page.locator('#damage-output')).to_have_text('')
                    expect(page.locator('#damage-context')).to_contain_text('Escenario editado')
                    page.click('#native-prepare-speed');assert page.locator('#speed-own-points').input_value()=='32'
                    assert page.locator('#speed-budget').input_value()=='32'
                    page.click('#speed-run');expect(page.locator('#speed-output')).to_contain_text('Actúa después')
                    page.fill('#native-0-Def','1')
                    page.click('#native-audit')
                    expect(page.locator('#native-result')).to_contain_text('Auditoría proyectada: fail')
                    page.set_viewport_size({'width':390,'height':844})
                    assert page.evaluate('()=>document.documentElement.scrollWidth<=window.innerWidth')
                    assert not errors,errors
                finally:browser.close()
        finally:server.shutdown();thread.join()
    print(json.dumps({'status':'PASS','nativeBuilder':True,'draftImportExport':True,'damagePrefill':True,'pageErrors':len(errors)}))
if __name__=='__main__':main()
