"""Native Analyze / Live T1 E2E through actual Chromium worker + server."""
import hashlib
import json
import shutil
import subprocess
import threading
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from data_workspace import DataWorkspace
from local_app import Server,ROOT
from native_journal import NativeJournal

def main():
    fixture=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {tacticalFixture} from './tests/tactical-fixture.mjs';console.log(JSON.stringify(tacticalFixture()));"],cwd=ROOT))
    raw=json.dumps(fixture['catalog']).encode()
    payload={'sha256':hashlib.sha256(raw).hexdigest(),'catalog':fixture['catalog']}
    errors=[]
    with tempfile.TemporaryDirectory() as temp, Server(DataWorkspace(None,payload,NativeJournal(Path(temp)/'private'/'native.sqlite3',payload['sha256'])),0) as server:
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
                    expect(page.locator('#native-decision')).to_be_visible()
                    encoded=json.dumps(fixture['draft']).encode()
                    page.locator('#native-import').set_input_files({'name':'own.json','mimeType':'application/json','buffer':encoded})
                    expect(page.locator('#native-result')).to_contain_text('Draft cargado')
                    page.locator('#native-rival-draft').set_input_files({'name':'rival.json','mimeType':'application/json','buffer':encoded})
                    expect(page.locator('#native-rival-status')).to_contain_text('Draft rival aportado')
                    page.click('#native-analyze')
                    expect(page.locator('#native-analysis-status')).to_contain_text('15/15 cuartetos',timeout=90000)
                    expect(page.locator('#native-selection')).to_contain_text('Bring 4')
                    assert page.locator('#native-ranking tr').count()==15
                    page.click('#native-compare-quartets')
                    expect(page.locator('#native-quartet-result')).to_contain_text('15/15 cuartetos',timeout=90000)
                    with page.expect_download() as ev:page.click('#native-export-quartets')
                    quartets=json.loads(Path(ev.value.path()).read_text())
                    assert quartets['comparison']['scope']['scenarioCount']==90
                    assert quartets['comparison']['scope']['rowsRanked']==15
                    page.click('#native-refine-lead')
                    expect(page.locator('#native-refine-result')).to_contain_text('Lead refinado',timeout=90000)
                    with page.expect_download() as ev:page.click('#native-export-refined')
                    refined=json.loads(Path(ev.value.path()).read_text())
                    assert refined['comparison']['scope']['leadPairs']==6
                    page.click('#native-use-refined')
                    assert page.locator('#native-own-lead-1').input_value()==str(refined['comparison']['top']['lead'][0])
                    assert page.locator('#native-own-lead-2').input_value()==str(refined['comparison']['top']['lead'][1])
                    # Restore the M16 recommendation for the existing journal
                    # attribution test; the refined selection is experimental.
                    page.select_option('#native-bring-row','0')
                    page.dispatch_event('#native-bring-row','change')
                    page.click('#native-save-preview')
                    expect(page.locator('#native-journal-status')).to_contain_text('Preview registrado')
                    expect(page.locator('#native-prior-evidence')).to_contain_text('0 feedback anteriores')
                    page.select_option('#native-reveal-1','1');page.select_option('#native-reveal-2','2')
                    page.click('#native-adapt')
                    expect(page.locator('#native-live-result')).to_contain_text('T1 principal adaptado',timeout=30000)
                    page.select_option('#native-reveal-2','3')
                    expect(page.locator('#native-live-result')).to_contain_text('Volvé a adaptar')
                    expect(page.locator('#native-save-reveal')).to_be_disabled()
                    page.select_option('#native-reveal-2','2')
                    page.click('#native-adapt')
                    expect(page.locator('#native-live-result')).to_contain_text('T1 principal adaptado',timeout=30000)
                    page.click('#native-compare-reserves')
                    expect(page.locator('#native-reserve-result')).to_contain_text('T1 con reservas · principal',timeout=30000)
                    with page.expect_download() as ev:page.click('#native-export-reserves')
                    comparison=json.loads(Path(ev.value.path()).read_text())
                    assert comparison['format']=='team-lab-native-reserve-comparison-v1'
                    assert comparison['comparison']['scope']['reservePairsPerHypothesis']==6
                    assert comparison['comparison']['reveal']==[1,2]
                    expect(page.locator('#native-compare-quartets')).to_be_disabled()
                    page.click('#native-compare-t2')
                    expect(page.locator('#native-t2-result')).to_contain_text('T2 condicional',timeout=30000)
                    with page.expect_download() as ev:page.click('#native-export-t2')
                    t2=json.loads(Path(ev.value.path()).read_text())
                    assert t2['comparison']['read']['best']['continuation']
                    assert t2['comparison']['read']['best']['key']==comparison['comparison']['read']['best']['key']
                    page.locator('details').filter(has=page.get_by_text('Auditoría de apertura M22',exact=True)).locator('summary').click()
                    page.click('#native-challenge')
                    expect(page.locator('#native-challenge-result')).to_contain_text('M22 · candidato',timeout=30000)
                    with page.expect_download() as ev:page.click('#native-export-challenge')
                    challenge=json.loads(Path(ev.value.path()).read_text())
                    assert challenge['comparison']['baseline']['key']==comparison['comparison']['read']['best']['key']
                    assert challenge['comparison']['delta']>=0
                    assert challenge['comparison']['bring']==comparison['comparison']['bring']
                    page.click('#native-save-reveal')
                    expect(page.locator('#native-feedback-status')).to_contain_text('Reveal registrado')
                    expect(page.locator('#native-adapt')).to_be_disabled()
                    expect(page.locator('#native-reveal-1')).to_be_disabled()
                    page.select_option('#native-feedback-selection','yes')
                    page.select_option('#native-feedback-lead','yes')
                    page.select_option('#native-feedback-turn','no')
                    page.select_option('#native-feedback-plan','primary')
                    page.select_option('#native-feedback-adherence','yes')
                    page.select_option('#native-feedback-result','win')
                    page.fill('#native-feedback-notes','Original session note')
                    page.click('#native-save-feedback')
                    expect(page.locator('#native-feedback-status')).to_contain_text('Feedback registrado')
                    expect(page.locator('#native-history-status')).to_contain_text('1 sesiones')
                    with page.expect_download() as ev:page.click('#native-export-session')
                    stored=json.loads(Path(ev.value.path()).read_text())
                    assert stored['events']['feedback']['body']['turn']=='no'
                    assert stored['events']['feedback']['body']['result']=='win'
                    assert stored['events']['feedback']['body']['notes']=='Original session note'
                    assert stored['events']['reveal']['previous']==stored['events']['preview']['sha256']
                    with page.expect_download() as ev:page.click('#native-export-analysis')
                    record=json.loads(Path(ev.value.path()).read_text())
                    assert record['format']=='team-lab-native-analysis-v1'
                    assert record['live']['bring']==record['preview']['top']['bring']
                    assert record['live']['lead']==record['preview']['top']['lead']
                    assert record['live']['reveal']==[1,2]
                    assert record['preview']['scope']['probabilities'] is None
                    page.select_option('#native-engine-revision','native-decision-m23-v1')
                    page.click('#native-analyze')
                    expect(page.locator('#native-analysis-status')).to_contain_text('15/15 cuartetos',timeout=90000)
                    expect(page.locator('#native-selection')).to_contain_text('native-decision-m23-v1')
                    expect(page.locator('#native-quartet-panel')).to_be_hidden()
                    page.click('#native-save-preview')
                    expect(page.locator('#native-prior-evidence')).to_contain_text('0 feedback anteriores')
                    page.select_option('#native-reveal-1','1');page.select_option('#native-reveal-2','2')
                    page.click('#native-adapt')
                    expect(page.locator('#native-live-result')).to_contain_text('M23 · diferencia',timeout=30000)
                    expect(page.locator('#native-reserve-panel')).to_be_hidden()
                    page.click('#native-save-reveal')
                    expect(page.locator('#native-feedback-status')).to_contain_text('Reveal registrado')
                    expect(page.locator('#native-live-evidence')).to_contain_text('0 sesiones con contexto exacto')
                    assert page.locator('#native-feedback-notes').input_value()==''
                    for key in ('selection','lead','turn','plan','adherence','result'):
                        assert page.locator('#native-feedback-'+key).input_value()=='unknown'
                    page.select_option('#native-feedback-plan','primary')
                    page.select_option('#native-feedback-adherence','yes')
                    page.select_option('#native-feedback-turn','partial')
                    page.click('#native-save-feedback')
                    expect(page.locator('#native-feedback-status')).to_contain_text('Feedback registrado')
                    with page.expect_download() as ev:page.click('#native-export-analysis')
                    unified=json.loads(Path(ev.value.path()).read_text())
                    assert unified['input']['engineRevision']==unified['preview']['revision']==unified['live']['revision']=='native-decision-m23-v1'
                    assert unified['live']['bring']==unified['preview']['top']['bring']
                    assert unified['live']['lead']==unified['preview']['top']['lead']
                    assert unified['live']['comparison']['holdout']['selectionUsed'] is False
                    assert unified['live']['comparison']['diagnostics']['selectionUsed'] is False
                    assert unified['live']['comparison']['diagnostics']['continuation'][0]['key']==unified['live']['read']['best']['key']
                    page.select_option('#native-engine-revision','native-decision-m31-v1')
                    page.click('#native-analyze')
                    expect(page.locator('#native-analysis-status')).to_contain_text('15/15 cuartetos',timeout=90000)
                    expect(page.locator('#native-selection')).to_contain_text('M31 integrado')
                    page.click('#native-save-preview')
                    expect(page.locator('#native-journal-status')).to_contain_text('Preview registrado')
                    page.select_option('#native-reveal-1','1')
                    expect(page.locator('#native-bring-row')).to_be_disabled()
                    page.select_option('#native-reveal-2','2')
                    page.click('#native-adapt')
                    expect(page.locator('#native-live-result')).to_contain_text('M31 · gate táctico',timeout=60000)
                    page.click('#native-save-reveal')
                    expect(page.locator('#native-feedback-status')).to_contain_text('Reveal registrado')
                    with page.expect_download() as ev:page.click('#native-export-analysis')
                    integrated=json.loads(Path(ev.value.path()).read_text())
                    assert integrated['input']['engineRevision']==integrated['preview']['revision']==integrated['live']['revision']=='native-decision-m31-v1'
                    assert integrated['live']['bring']==integrated['preview']['top']['bring']
                    assert integrated['live']['candidatePolicy']['selectionUsedHoldout'] is False
                    assert integrated['preview']['candidatePolicy']['learningActive'] is False
                    page.fill('#native-name','Edited draft')
                    expect(page.locator('#native-analysis-result')).to_be_hidden()
                    expect(page.locator('#native-analysis-status')).to_contain_text('Entradas modificadas')
                    page.click('#native-analyze');page.click('#native-cancel')
                    expect(page.locator('#native-analysis-status')).to_contain_text('cancelado')
                    page.set_viewport_size({'width':390,'height':844})
                    assert page.evaluate('()=>document.documentElement.scrollWidth<=window.innerWidth')
                    assert not errors,errors
                finally:browser.close()
        finally:server.shutdown();thread.join()
    print(json.dumps({'status':'PASS','nativeAnalyze':True,'nativeLiveT1':True,'worker':True,'previewSnapshot':True,'journalFeedback':True,'reserveComparison':True,'quartetComparison':True,'conditionalT2':True,'openingChallenge':True,'leadRefinement':True,'unifiedJournal':True,'cancel':True,'pageErrors':len(errors)}))
if __name__=='__main__':main()
