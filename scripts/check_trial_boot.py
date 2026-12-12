"""Regression: deferred module race, no-backup startup and fail-closed boot."""
import base64
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from local_app import ROOT,Server
from data_workspace import DataWorkspace
from native_journal import NativeJournal
from native_drafts import DraftStore
from trial_sprites import LocalSprites

def main():
    raw=subprocess.check_output(['node','--input-type=module','-e',"import {tacticalFixture} from './tests/tactical-fixture.mjs';console.log(JSON.stringify(tacticalFixture().catalog));"],cwd=ROOT)
    sha=hashlib.sha256(raw).hexdigest()
    private=ROOT/'private';private.mkdir(exist_ok=True)
    exe=shutil.which('chromium') or shutil.which('google-chrome') or shutil.which('chromium-browser')
    if not exe:raise RuntimeError('Chromium required')
    with tempfile.TemporaryDirectory(dir=private) as temp:
        path=Path(temp)
        catalog=json.loads(raw);species=catalog['species'][0]
        folder=path/'sprites';folder.mkdir()
        (folder/(species['id']+'.png')).write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Wl1sAAAAASUVORK5CYII='))
        app=DataWorkspace(None,{'sha256':sha,'catalog':catalog},NativeJournal(path/'native.sqlite3',sha),trial=True,drafts=DraftStore(path/'drafts.sqlite3',sha),sprites=LocalSprites(folder,catalog))
        server=Server(app);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as w:
                browser=w.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
                try:
                    page=browser.new_page()
                    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                    remote=[]
                    pixel=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Wl1sAAAAASUVORK5CYII=')
                    def sprite_route(route):
                        remote.append((route.request.url,route.request.headers.get('referer')))
                        route.fulfill(status=200,content_type='image/png',body=pixel)
                    page.route('https://play.pokemonshowdown.com/sprites/**',sprite_route)
                    # Deliberately delay a later deferred script while the
                    # first script and the loopback API remain available.
                    def slow(route):
                        time.sleep(1.2);route.continue_()
                    page.route('**/native-builder.js',slow)
                    page.goto(server.origin,wait_until='domcontentloaded',timeout=15000)
                    expect(page.locator('#status')).to_contain_text('Listo.',timeout=15000)
                    assert page.evaluate('()=>window.teamLabReady===true && window.nativeTrialReady===true')
                    expect(page.locator('#setup')).to_be_hidden()
                    expect(page.locator('#builder')).to_be_hidden()
                    expect(page.locator('#native-builder')).to_be_visible()
                    expect(page.locator('#trial-nav-battle')).to_be_visible()
                    expect(page.locator('#trial-stage-1')).to_be_hidden()
                    expect(page.locator('#trial-view-log')).to_be_hidden()
                    page.click('#trial-edit-0')
                    page.select_option('#native-0-name',species['name'])
                    page.click('#trial-editor-close')
                    expect(page.locator('#trial-roster .trial-sprite.has-sprite')).to_have_count(1)
                    assert page.locator('#trial-roster .trial-sprite img').evaluate('(img)=>img.naturalWidth===1')
                    assert page.request.get(server.origin+'/trial-sprite/unknown.png').status==404
                    assert not remote,remote
                    other=catalog['species'][1]
                    page.click('#trial-edit-1')
                    page.select_option('#native-1-name',other['name'])
                    page.click('#trial-editor-close')
                    expect(page.locator('#trial-roster .trial-sprite.has-sprite')).to_have_count(2)
                    assert remote and all(ref is None for _,ref in remote),remote
                    assert page.locator('#trial-roster img').nth(1).get_attribute('src').startswith('https://play.pokemonshowdown.com/sprites/gen5/')
                    page.click('#trial-nav-settings')
                    page.uncheck('#trial-remote-sprites')
                    page.click('#trial-nav-battle')
                    expect(page.locator('#trial-roster .trial-sprite.has-sprite')).to_have_count(1)
                    assert page.locator('#trial-roster img').count()==1
                    assert page.evaluate("localStorage.getItem('team-lab-remote-sprites')")=='off'
                    page.click('#trial-nav-settings')
                    page.check('#trial-remote-sprites')
                    page.click('#trial-nav-battle')
                    expect(page.locator('#trial-roster .trial-sprite.has-sprite')).to_have_count(2)
                    page.set_viewport_size({'width':390,'height':844})
                    assert page.evaluate('()=>document.documentElement.scrollWidth<=window.innerWidth'), page.evaluate("()=>Array.from(document.querySelectorAll('body *')).filter(x=>x.getClientRects().length&&x.getBoundingClientRect().right>innerWidth+1).slice(0,15).map(x=>[x.tagName,x.id,x.className,x.getBoundingClientRect().right])")
                    assert not errors,errors
                    page.close()
                    # A missing dependency must not produce fake readiness
                    # or leave the unrelated compatibility controls visible.
                    page=browser.new_page()
                    page.route('**/native-builder.js',lambda r:r.abort())
                    page.goto(server.origin,wait_until='domcontentloaded',timeout=15000)
                    expect(page.locator('#status')).to_contain_text('Falta un módulo de la interfaz nativa',timeout=15000)
                    assert page.evaluate('()=>window.teamLabReady===false && window.nativeTrialReady===false')
                    expect(page.locator('#setup')).to_be_hidden()
                    expect(page.locator('#builder')).to_be_hidden()
                    expect(page.locator('#native-decision')).to_be_hidden()
                    page.close()
                    # A fetched but malformed catalog is also not readiness.
                    page=browser.new_page()
                    page.route('**/api/native/catalog',lambda r:r.fulfill(json={'sha256':sha,'catalog':{'format':'invalid'}}))
                    page.goto(server.origin,wait_until='domcontentloaded',timeout=15000)
                    expect(page.locator('#status')).to_contain_text('No se pudo iniciar Team Lab:',timeout=15000)
                    assert page.evaluate('()=>window.teamLabReady===false && window.nativeTrialReady===false')
                    expect(page.locator('#native-decision')).to_be_hidden()
                    page.close()
                finally:browser.close()
        finally:server.shutdown();thread.join(timeout=10);server.server_close()
    print(json.dumps({'status':'PASS','slowDeferredModule':True,'noBackup':True,'localSprite':True,'remoteSpriteRouted':True,'remoteOptOut':True,'noSpriteReferrer':True,'missingModuleFailsClosed':True,'invalidCatalogFailsClosed':True,'pageErrors':len(errors)}))
if __name__=='__main__':main()
