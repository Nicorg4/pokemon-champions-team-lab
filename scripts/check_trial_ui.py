"""Actual trial CLI and Chromium restart; synthetic data only."""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from local_app import ROOT

def main():
    private=ROOT/'private';private.mkdir(exist_ok=True)
    capture=Path(os.environ['TRIAL_UI_CAPTURE']) if os.environ.get('TRIAL_UI_CAPTURE') else None
    if capture:capture.mkdir(parents=True,exist_ok=True)
    def shot(page,name):
        if capture:page.screenshot(path=str(capture/(name+'.png')),full_page=True)
    fixture=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {tacticalFixture} from './tests/tactical-fixture.mjs';console.log(JSON.stringify(tacticalFixture()));"],cwd=ROOT))
    with tempfile.TemporaryDirectory(dir=private) as temp:
        p=Path(temp);catalog=p/'catalog.json';config=p/'trial.json';journal=p/'native.sqlite3';backup=p/'source.json'
        raw=json.dumps(fixture['catalog']).encode();catalog.write_bytes(raw)
        legacy={'name':'Synthetic backup','members':[{'name':m['name'],'item':m['item'],'ability':m['ability'],'nature':m['nature'],'stats':'2 HP / 32 Atk / 32 Spe','moves':[{'name':x} for x in m['moves']]} for m in fixture['draft']['members']]}
        logs=[{'id':f'old-{i:02}', 'team':'synthetic','season':'Historical','result':'Victoria' if i==0 else 'Derrota','date':f'2026-01-{i+1:02}'} for i in range(26)]
        original=json.dumps({'state':{'engineVersion':51,'dataSchemaVersion':36,'logs':logs},'teams':{'synthetic':legacy}}).encode();backup.write_bytes(original)
        prefix=[sys.executable,'scripts/trial.py','--config',str(config)]
        subprocess.run([*prefix,'init','--catalog',str(catalog.relative_to(ROOT)),'--sha256',hashlib.sha256(raw).hexdigest(),'--backup',str(backup.relative_to(ROOT)),'--journal',str(journal.relative_to(ROOT)),'--port','0'],cwd=ROOT,check=True,timeout=10)
        report=json.loads(subprocess.check_output([*prefix,'check'],cwd=ROOT,timeout=10))
        assert report['status']=='PASS' and report['backup']['engine']==51
        exe=shutil.which('chromium') or shutil.which('google-chrome') or shutil.which('chromium-browser')
        if not exe:raise RuntimeError('Chromium required')
        errors=[]
        def start():
            proc=subprocess.Popen([*prefix,'run','--no-browser'],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
            return proc
        def stop(proc):
            proc.terminate()
            try:out,err=proc.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill();proc.communicate();raise
            assert proc.returncode==0,(out,err)
        with sync_playwright() as w:
            browser=w.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
            try:
                for phase in (1,2):
                    proc=start()
                    try:
                        # Readiness is bounded by the CI job timeout; the
                        # subprocess emits one local URL before serving.
                        line=proc.stdout.readline().strip()
                        assert line.startswith('Competitive Trial 0.1.0-rc.1'),line
                        page=browser.new_page(accept_downloads=True,viewport={'width':1440,'height':900})
                        page.add_init_script("localStorage.setItem('team-lab-remote-sprites','off')")
                        page.on('pageerror',lambda e:errors.append(str(e)))
                        page.goto(line.split()[-1],wait_until='domcontentloaded',timeout=15000)
                        expect(page.locator('#status')).to_contain_text('Listo.')
                        assert page.evaluate('()=>window.teamLabReady===true && window.nativeTrialReady===true')
                        expect(page.locator('#product-version')).to_contain_text('0.1.0-rc.1')
                        assert page.locator('#native-engine-revision').input_value()=='native-decision-m23-v1'
                        assert page.locator('#native-workers').input_value()==('2' if page.evaluate('()=>navigator.hardwareConcurrency>=2') else '0')
                        if phase==1:
                            # Hold the first real API call, verify exclusive
                            # draft operation, then release without mocking data.
                            page.evaluate("""()=>{window.__originalDraftApi=api;api=async(path,data)=>{if(path==='native/clone')await new Promise(resolve=>window.__releaseClone=resolve);return window.__originalDraftApi(path,data)}}""")
                            page.locator('#trial-team-library [data-source=legacy]').click()
                            expect(page.locator('#native-name')).to_be_disabled()
                            expect(page.locator('#trial-add-team')).to_be_disabled()
                            expect(page.locator('#trial-step-1')).to_be_disabled()
                            expect(page.locator('#native-analyze')).to_be_disabled()
                            page.evaluate("()=>{api=window.__originalDraftApi;window.__releaseClone()}")
                            expect(page.locator('#native-result')).to_contain_text('Copia de builds')
                            expect(page.locator('#native-name')).to_be_enabled()
                            expect(page.locator('#trial-roster .trial-mon')).to_have_count(6)
                            expect(page.locator('#native-legacy-team')).to_be_hidden()
                            expect(page.locator('#native-save-draft')).to_be_visible()
                            assert page.evaluate("()=>document.querySelector('main').lastElementChild.tagName==='FOOTER'")
                            expect(page.locator('#native-members > details')).to_have_count(6)
                            assert page.evaluate("()=>Array.from(document.querySelectorAll('[id]')).every(n=>document.querySelectorAll('#'+CSS.escape(n.id)).length===1)")
                            expect(page.locator('#trial-roster .trial-mon-identity')).to_have_count(6)
                            expect(page.locator('#trial-roster .trial-move')).to_have_count(24)
                            expect(page.locator('#trial-build-check')).to_have_attribute('data-audit','pass')
                            page.locator('#trial-team-sources > summary').click()
                            page.fill('#trial-team-search','nonexistent team')
                            expect(page.locator('#trial-team-library [data-source=legacy]')).to_be_hidden()
                            expect(page.locator('#trial-add-team')).to_be_visible()
                            page.fill('#trial-team-search','Synthetic')
                            expect(page.locator('#trial-team-library [data-source=legacy]')).to_be_visible()
                            page.fill('#trial-team-search','')
                            page.locator('#trial-team-sources > summary').click()
                            expect(page.locator('#trial-team-library [data-source=legacy]')).to_have_attribute('aria-pressed','true')
                            for width,height,cols in [(1440,900,3),(1366,768,3),(390,844,1)]:
                                page.set_viewport_size({'width':width,'height':height})
                                assert page.locator('#trial-roster').evaluate("(n)=>getComputedStyle(n).gridTemplateColumns.split(' ').length")==cols
                                assert page.evaluate("()=>document.documentElement.scrollWidth<=window.innerWidth+1")
                                assert page.locator('#trial-roster .trial-move').evaluate_all("(nodes)=>nodes.every(n=>n.getBoundingClientRect().height>0 && n.scrollWidth<=n.clientWidth+1)")
                                shot(page,f'01-your-team-{width}')
                            page.set_viewport_size({'width':1440,'height':900})
                            shot(page,'01-your-team')
                            # Legacy pages must not unlock an unavailable recommendation.
                            page.click('#trial-nav-log');page.click('#trial-log-legacy')
                            expect(page.locator('#legacy-summary')).to_contain_text('1–25')
                            expect(page.locator('#legacy-prev')).to_be_disabled()
                            expect(page.locator('#legacy-next')).to_be_enabled()
                            page.click('#legacy-next')
                            expect(page.locator('#legacy-summary')).to_contain_text('26–26')
                            expect(page.locator('#legacy-rows tr')).to_have_count(1)
                            expect(page.locator('#legacy-next')).to_be_disabled()
                            page.click('#legacy-prev')
                            expect(page.locator('#legacy-summary')).to_contain_text('1–25')
                            page.select_option('#legacy-result','Victoria');page.click('#legacy-search')
                            expect(page.locator('#legacy-summary')).to_contain_text('1 de 26')
                            expect(page.locator('#legacy-next')).to_be_disabled()
                            page.locator('#legacy-rows button').click()
                            expect(page.locator('#legacy-record')).to_contain_text('old-00')
                            expect(page.locator('#trial-step-2')).to_be_disabled()
                            page.click('#trial-nav-battle')
                            expect(page.locator('#trial-step-2')).to_be_disabled()
                            expect(page.locator('#trial-stage-0')).to_be_visible()
                            expect(page.locator('#trial-stage-1')).to_be_hidden()
                            expect(page.locator('#trial-draft-state')).to_contain_text('Sin cambios pendientes')
                            page.fill('#native-name','Unsaved change')
                            expect(page.locator('#trial-draft-state')).to_contain_text('cambios sin guardar')
                            page.once('dialog',lambda dialog:dialog.dismiss())
                            page.click('#trial-add-team')
                            assert page.locator('#native-name').input_value()=='Unsaved change'
                            page.fill('#native-name','Synthetic backup')
                            expect(page.locator('#trial-draft-state')).to_contain_text('Sin cambios pendientes')
                            expect(page.locator('#trial-team-library [data-source=legacy]')).to_have_attribute('aria-pressed','true')
                            expect(page.locator('#damage-tool')).to_be_hidden()
                            page.click('#trial-edit-0')
                            expect(page.locator('#trial-editor')).to_be_visible()
                            expect(page.locator('#trial-editor-search-0-name')).to_be_visible()
                            expect(page.locator('#trial-editor-search-0-move-0')).to_be_visible()
                            expect(page.locator('#trial-editor-build-summary')).to_have_attribute('data-status','projected')
                            expect(page.locator('#trial-editor-build-summary table')).to_be_visible()
                            original_sp=page.locator('#native-0-HP').input_value()
                            page.fill('#native-0-HP','33')
                            expect(page.locator('#trial-editor-build-summary')).to_have_attribute('data-status','incomplete')
                            page.fill('#native-0-HP',original_sp)
                            expect(page.locator('#trial-editor-build-summary')).to_have_attribute('data-status','projected')
                            shot(page,'02-edit-build')
                            assert page.locator('#native-0-name').input_value()==fixture['draft']['members'][0]['name']
                            original_nature=page.locator('#native-0-nature').input_value()
                            page.select_option('#native-0-nature','Hardy' if original_nature!='Hardy' else 'Jolly')
                            page.click('#trial-editor-cancel')
                            assert page.locator('#native-0-nature').input_value()==original_nature
                            expect(page.locator('#trial-editor')).to_be_hidden()
                            expect(page.locator('#native-members > details')).to_have_count(6)
                            page.click('#trial-edit-5')
                            expect(page.locator('#trial-editor')).to_be_visible()
                            assert page.locator('#native-5-name').input_value()==fixture['draft']['members'][5]['name']
                            page.click('#trial-editor-close')
                            expect(page.locator('#native-members > details')).to_have_count(6)
                            page.click('#trial-nav-damage')
                            expect(page.locator('#damage-tool')).to_be_visible()
                            page.click('#trial-tool-speed')
                            expect(page.locator('#speed-tool')).to_be_visible()
                            expect(page.locator('#damage-tool')).to_be_hidden()
                            page.click('#speed-run')
                            expect(page.locator('#speed-output')).to_contain_text('Speed')
                            page.click('#trial-tool-damage')
                            page.click('#damage-calculate')
                            expect(page.locator('#damage-output .damage-range progress')).to_have_count(2)
                            shot(page,'03-damage')
                            expect(page.locator('#native-builder')).to_be_hidden()
                            page.click('#trial-nav-stats')
                            expect(page.locator('#trial-stats-status')).to_contain_text('Fuentes separadas')
                            expect(page.locator('#trial-stats-grid')).to_contain_text('Native · resultados registrados')
                            page.click('#trial-stats-source-native')
                            expect(page.locator('#trial-stats-legacy-panel')).to_be_hidden()
                            page.click('#trial-stats-category-pokemon')
                            expect(page.locator('#trial-native-breakdown [data-stats-category=pokemon]')).to_be_visible()
                            expect(page.locator('#trial-stats-grid [data-stats-category=overview]').first).to_be_hidden()
                            page.click('#trial-stats-category-feedback')
                            expect(page.locator('#trial-stats-grid [data-stats-category=feedback]').first).to_be_visible()
                            page.click('#trial-stats-source-both')
                            page.click('#trial-stats-category-overview')
                            shot(page,'04-stats')
                            page.click('#trial-nav-battle')
                            expect(page.locator('#trial-stage-0')).to_be_visible()
                            page.click('#native-save-draft')
                            expect(page.locator('#native-saved-status')).to_contain_text('Revisión guardada')
                            page.click('#trial-nav-battle')
                            page.click('#trial-step-1')
                            page.fill('#trial-rival-search-0',fixture['draft']['members'][0]['name'])
                            page.locator('#trial-rival-results-0 button').get_by_text(fixture['draft']['members'][0]['name'],exact=True).click()
                            assert page.locator('#native-rival-0').input_value()==fixture['draft']['members'][0]['name']
                            expect(page.locator('#trial-rival-check')).to_contain_text('1/6')
                            expect(page.locator('#trial-rival-evidence')).to_contain_text('posibilidades')
                            page.locator('#native-rival-draft').set_input_files({'name':'rival.json','mimeType':'application/json','buffer':json.dumps(fixture['draft']).encode()})
                            expect(page.locator('#native-rival-status')).to_contain_text('Draft rival aportado')
                            page.click('#trial-nav-settings')
                            page.select_option('#native-workers','2')
                            shot(page,'05-settings')
                            page.click('#trial-nav-battle')
                            page.click('#trial-step-1')
                            expect(page.locator('#trial-rival-check')).to_contain_text('6/6')
                            expect(page.locator('#trial-rival-evidence')).to_contain_text('draft rival aportado')
                            expect(page.locator('#trial-rival-threats')).to_contain_text('Speed control')
                            shot(page,'06-opponent-preview')
                            page.click('#native-analyze')
                            expect(page.locator('#native-analysis-status')).to_contain_text('15/15 cuartetos',timeout=90000)
                            expect(page.locator('#trial-stage-2')).to_be_visible()
                            expect(page.locator('#trial-bring-cards > article')).to_have_count(4)
                            expect(page.locator('#trial-bring-cards [data-position=lead]')).to_have_count(2)
                            expect(page.locator('#trial-bring-cards [data-position=back]')).to_have_count(2)
                            assert page.locator('#trial-bring-cards > article').evaluate_all("(nodes)=>nodes.map(n=>n.dataset.position)")==['lead','lead','back','back']
                            expect(page.locator('.trial-preview-plan')).to_have_attribute('open','')
                            expect(page.locator('#native-preview-reads .native-plan-card')).to_have_count(2)
                            expect(page.locator('#native-read-picker')).to_be_visible()
                            expect(page.locator('#trial-option-0')).to_have_attribute('aria-pressed','true')
                            page.click('#trial-option-1')
                            assert page.locator('#native-bring-row').input_value()=='1'
                            expect(page.locator('#trial-option-1')).to_have_attribute('aria-pressed','true')
                            expect(page.locator('#trial-live-selection')).to_have_attribute('data-override','true')
                            expect(page.locator('#trial-live-selection')).to_contain_text('T1 de preview corresponde')
                            expect(page.locator('#trial-bring-cards [data-position=lead]')).to_have_count(2)
                            page.click('#trial-option-0')
                            assert page.locator('#native-bring-row').input_value()=='0'
                            expect(page.locator('#trial-live-selection')).to_have_attribute('data-override','false')
                            shot(page,'07-recommendation')
                            expect(page.locator('#trial-stage-0')).to_be_hidden()
                            expect(page.locator('#trial-stage-1')).to_be_hidden()
                            expect(page.locator('#native-adapt')).to_be_disabled()
                            expect(page.locator('#trial-reveal-1')).to_be_disabled()
                            page.click('#trial-nav-damage')
                            page.click('#trial-nav-battle')
                            expect(page.locator('#trial-stage-2')).to_be_visible()
                            page.click('#trial-step-0')
                            page.click('#trial-edit-0')
                            page.select_option('#native-0-nature','Hardy' if original_nature!='Hardy' else 'Jolly')
                            page.keyboard.press('Escape')
                            page.click('#trial-step-2')
                            expect(page.locator('#trial-bring-cards > article')).to_have_count(4)
                            page.click('#native-save-preview')
                            expect(page.locator('#native-journal-status')).to_contain_text('Preview registrado')
                            expect(page.locator('.native-opponent-history')).to_contain_text('Season actual: 0 sesiones')
                            with page.expect_download() as ev:page.click('#native-export-analysis')
                            original_preview=json.loads(Path(ev.value.path()).read_text())
                            page.reload(wait_until='domcontentloaded')
                            expect(page.locator('#status')).to_contain_text('Listo.')
                            page.click('#trial-nav-log')
                            expect(page.locator('#trial-log-table')).to_contain_text('Synthetic backup')
                            page.locator('#trial-log-table').get_by_role('button',name='Ver').click()
                            page.click('#native-resume-preview')
                            expect(page.locator('#native-journal-status')).to_contain_text('recuperado sin reescritura',timeout=90000)
                            page.locator('#native-preview-challenge-panel > summary').click()
                            page.click('#native-preview-challenge')
                            expect(page.locator('#native-preview-challenge-result')).to_contain_text('Comparación pre-reveal',timeout=90000)
                            with page.expect_download() as ev:page.click('#native-preview-challenge-export')
                            pc=json.loads(Path(ev.value.path()).read_text())
                            assert pc['diagnostic']['automaticPromotion'] is False and len(pc['diagnostic']['partition'])==15
                            assert pc['preview']==original_preview['preview']
                            page.locator('#native-preview-challenge-panel > summary').click()
                            with page.expect_download() as ev:page.click('#native-export-analysis')
                            resumed=json.loads(Path(ev.value.path()).read_text())
                            assert resumed['preview']==original_preview['preview'] and resumed['input']==original_preview['input']
                            page.click('#trial-reveal-1')
                            expect(page.locator('#native-preview-challenge')).to_be_disabled()
                            page.click('#trial-reveal-1')
                            expect(page.locator('#native-preview-challenge')).to_be_disabled()
                            page.click('#trial-reveal-1');page.click('#trial-reveal-2')
                            expect(page.locator('#trial-reveal-1')).to_have_attribute('aria-pressed','true')
                            expect(page.locator('#trial-reveal-count')).to_contain_text('2/2')
                            page.click('#trial-reveal-3')
                            assert page.locator('#native-reveal-1').input_value()=='1'
                            assert page.locator('#native-reveal-2').input_value()=='2'
                            page.click('#trial-reveal-1');page.click('#trial-reveal-1')
                            assert page.locator('#native-reveal-1').input_value()=='2'
                            assert page.locator('#native-reveal-2').input_value()=='1'
                            page.click('#trial-reveal-2');page.click('#trial-reveal-2')
                            assert page.locator('#native-reveal-1').input_value()=='1'
                            assert page.locator('#native-reveal-2').input_value()=='2'
                            page.click('#native-adapt')
                            expect(page.locator('#native-preview-challenge')).to_be_disabled()
                            expect(page.locator('#native-live-result')).to_contain_text('T1 principal adaptado',timeout=30000)
                            expect(page.locator('#native-threat-coverage')).to_contain_text('Cobertura de amenazas')
                            with page.expect_download() as ev:page.click('#native-export-analysis')
                            before_audit=json.loads(Path(ev.value.path()).read_text())
                            page.locator('#native-threat-audit-panel > summary').click()
                            page.click('#native-threat-audit')
                            expect(page.locator('#native-threat-result')).to_contain_text('Auditoría M31',timeout=30000)
                            with page.expect_download() as ev:page.click('#native-threat-export')
                            threat=json.loads(Path(ev.value.path()).read_text())
                            assert threat['diagnostic']['rankingActive'] is False and threat['live']==before_audit['live']
                            assert threat['diagnostic']['variantMode']=='mixed' and all('axes' in row for row in threat['diagnostic']['rows'])
                            page.click('#native-threat-shadow')
                            expect(page.locator('#native-threat-shadow-result')).to_contain_text('Candidato experimental',timeout=30000)
                            with page.expect_download() as ev:page.click('#native-threat-shadow-export')
                            shadow=json.loads(Path(ev.value.path()).read_text())
                            assert shadow['diagnostic']['automaticPromotion'] is False and shadow['live']==before_audit['live']
                            assert shadow['diagnostic']['variantMode']=='mixed'
                            page.select_option('#native-threat-mode','control')
                            expect(page.locator('#native-threat-shadow-export')).to_be_disabled()
                            with page.expect_download() as ev:page.click('#native-export-analysis')
                            assert json.loads(Path(ev.value.path()).read_text())==before_audit
                            page.locator('#native-threat-audit-panel > summary').click()
                            shot(page,'08-live')
                            page.click('#native-save-reveal')
                            expect(page.locator('#native-feedback-status')).to_contain_text('Reveal registrado')
                            register=page.locator('#native-register-live')
                            expect(register).to_contain_text('Quick T1')
                            expect(register.locator('.register-quick-side')).to_have_count(2)
                            expect(register.locator('.register-quick-actor')).to_have_count(4)
                            expect(register.locator('.register-quick-art')).to_have_count(4)
                            expect(register.locator('.register-timeline-actors')).to_have_count(0)
                            expect(page.locator('#native-feedback-fields')).to_be_hidden()
                            register.get_by_role('button',name='Confirmar Bring y Lead usados').click()
                            quick_own=register.locator('.register-quick-side[data-side=our] .register-quick-actor').first
                            quick_own.get_by_label('Movimiento ejecutado').select_option('hit')
                            quick_own.get_by_label('Objetivo por lado / slot').select_option('r1')
                            quick_rival=register.locator('.register-quick-side[data-side=opp] .register-quick-actor').first
                            quick_rival.get_by_label('Movimiento ejecutado').fill('wave')
                            expect(quick_rival.get_by_label('Acción observada')).to_have_value('move')
                            quick_rival.get_by_label('Objetivo por lado / slot').select_option('o'+quick_own.get_attribute('data-slot'))
                            expect(page.locator('#trial-register-view')).to_be_visible()
                            expect(page.locator('#trial-briefing-view')).to_be_hidden()
                            page.set_viewport_size({'width':1366,'height':768})
                            page.evaluate('()=>window.scrollTo(0,0)')
                            bounds=register.locator('.register-quick-grid').bounding_box()
                            assert bounds and bounds['y']>=0 and bounds['y']+bounds['height']<=768+1,bounds
                            actions=register.locator('.register-quick-actions').bounding_box()
                            assert actions and actions['y']+actions['height']<=768+1,actions
                            assert page.evaluate("()=>getComputedStyle(document.querySelector('.register-quick-grid')).gridTemplateColumns.split(' ').length===2")
                            if capture:page.screenshot(path=str(capture/'08a-register-viewport-1366.png'))
                            page.set_viewport_size({'width':390,'height':844})
                            assert page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth+1')
                            shot(page,'08a-register-390')
                            page.set_viewport_size({'width':1440,'height':900})
                            page.click('#trial-subview-briefing')
                            expect(page.locator('#trial-briefing-view')).to_be_visible()
                            page.click('#trial-subview-register')
                            expect(register).to_be_visible()
                            register.get_by_role('button',name='Full logger').click()
                            expect(register.locator('.register-timeline-actors .register-actor')).to_have_count(4)
                            own=register.locator('.register-timeline-actors .register-actor').first
                            expect(own.get_by_label('Movimiento ejecutado')).to_have_value('hit')
                            expect(own.get_by_label('Objetivo por lado / slot')).to_have_value('r1')
                            own.get_by_text('Objetivo observado en texto',exact=False).click()
                            own.get_by_label('Objetivo observado',exact=True).fill('Rival observado')
                            rival=register.locator('.register-timeline-actors .register-actor').nth(2)
                            expect(rival.get_by_label('Movimiento ejecutado')).to_have_value('wave')
                            rival.get_by_label('Acción observada').select_option('none')
                            rival.get_by_text('Detalles observados',exact=False).click()
                            rival.get_by_label('Movimiento intentado (no implica ejecutado)').fill('protect')
                            register.get_by_role('button',name='Guardar borrador / Turno 1').click()
                            expect(register.locator('.register-status')).to_contain_text('Revisión 1 guardada')
                            page.click('#trial-nav-damage');page.click('#trial-nav-battle')
                            expect(register.locator('.register-timeline-actors .register-actor').first.get_by_label('Movimiento ejecutado')).to_have_value('hit')
                            register.get_by_role('button',name='+ Turno').click()
                            register.locator('.register-timeline-actors .register-actor').first.get_by_label('Pokémon activo').select_option(str(page.locator('#native-own-lead-1').input_value()))
                            register.get_by_role('button',name='Guardar borrador / Turno 1').click()
                            expect(register.locator('.register-status')).to_contain_text('Revisión 2 guardada')
                            # Register direct observations, independent of T1/T2.
                            register.get_by_text('Rivales observados · reservas',exact=False).click()
                            register.get_by_label('Reserva rival observada 1').select_option('3')
                            expect(register.locator('.register-rival-observations')).to_have_attribute('open','')
                            direct=register.locator('.register-rival-observations .register-actor').nth(2)
                            direct.get_by_role('button',name='Agregar observación').click()
                            expect(register.locator('.register-rival-observations')).to_have_attribute('open','')
                            direct.get_by_label('Move observado 1').fill('wave')
                            direct.get_by_label('Item observado').fill('Observed item')
                            register.get_by_role('button',name='Guardar borrador / Turno 1').click()
                            expect(register.locator('.register-status')).to_contain_text('Revisión 3 guardada')
                            page.select_option('#native-feedback-turn','partial')
                            page.fill('#native-feedback-notes','Pending draft note')
                            page.locator('#native-feedback-panel').get_by_role('button',name='Guardar feedback como borrador').click()
                            expect(register.locator('.register-status')).to_contain_text('Revisión 4 guardada')
                            shot(page,'08b-register')
                        else:
                            page.locator('#trial-team-library [data-source=saved]').first.click()
                            expect(page.locator('#native-saved-status')).to_contain_text('Revisión recuperada')
                            assert page.locator('#native-name').input_value()=='Synthetic backup'
                            page.click('#trial-step-1')
                            page.get_by_text('Pegar preview rival',exact=True).click()
                            page.fill('#native-rival-paste','unknown, wrong')
                            page.click('#native-apply-preview')
                            expect(page.locator('#native-paste-status')).to_contain_text('exactamente seis')
                            page.fill('#native-rival-paste',', '.join(m['name'] for m in fixture['draft']['members']))
                            page.click('#native-apply-preview')
                            expect(page.locator('#native-paste-status')).to_contain_text('Seis rivales cargados')
                            assert page.locator('#native-rival-0').input_value()==fixture['draft']['members'][0]['name']
                            page.click('#trial-step-1')
                            page.click('#native-next-match')
                            assert page.locator('#native-rival-0').input_value()==''
                            assert page.locator('#native-name').input_value()=='Synthetic backup'
                            page.click('#trial-nav-log')
                            expect(page.locator('#trial-log-table')).to_contain_text('Synthetic backup')
                            page.click('#trial-log-quick-reveal')
                            assert page.locator('#trial-log-phase').input_value()=='reveal'
                            expect(page.locator('#trial-log-quick-reveal')).to_have_attribute('aria-pressed','true')
                            expect(page.locator('#trial-log-status')).to_contain_text('1 de 1')
                            page.locator('#trial-log-table').get_by_role('button',name='Ver').click()
                            expect(page.locator('#native-review-result')).to_contain_text('Feedback pendiente')
                            register=page.locator('#native-register-review')
                            expect(register.locator('.register-status')).to_contain_text('Revisión 4 guardada')
                            expect(page.locator('#native-review-field-turn')).to_have_value('partial')
                            expect(page.locator('#native-review-notes')).to_have_value('Pending draft note')
                            register.get_by_role('button',name='T1',exact=True).click()
                            expect(register.locator('.register-timeline-actors .register-actor').first.get_by_label('Movimiento ejecutado')).to_have_value('hit')
                            expect(register).to_contain_text('attemptedMove: protect')
                            shot(page,'09-log')
                            page.select_option('#native-review-field-plan','primary')
                            page.select_option('#native-review-field-adherence','yes')
                            page.select_option('#native-review-field-turn','partial')
                            page.fill('#native-review-notes','Observed target and partial execution.')
                            page.click('#native-review-save')
                            expect(page.locator('#native-review-status')).to_contain_text('Feedback pendiente guardado')
                            with page.expect_download() as ev:page.click('#native-export-session')
                            r=json.loads(Path(ev.value.path()).read_text())
                            assert r['events']['feedback']['body']['turn']=='partial'
                            assert len(r['register']['revisions'])==5
                            assert r['register']['revisions'][-1]['body']['draft']['rivalBack']==[3]
                            assert r['register']['revisions'][-1]['body']['draft']['rivalObservations'][0]['moves']==['wave']
                            assert r['register']['revisions'][-1]['body']['kind']=='final'
                            assert r['register']['revisions'][-1]['body']['draft']['turns'][0]['our'][0]['targetRef']=='r1'
                            assert r['register']['revisions'][-1]['body']['draft']['turns'][0]['opp'][0]['move']==''
                            assert r['register']['revisions'][-1]['body']['draft']['turns'][0]['opp'][0]['attemptedMove']=='protect'
                            assert r['events']['feedback']['body']['notes']=='Observed target and partial execution.'
                            assert r['events']['feedback']['previous']==r['events']['reveal']['sha256']
                            assert r['events']['preview']['body']['preview']['revision']=='native-decision-m23-v1'
                            assert r['events']['preview']['body']['input']['execution']['workers']==2
                            page.click('#trial-nav-stats')
                            expect(page.locator('#trial-native-breakdown')).to_contain_text('1 previews · 1 selecciones registradas')
                            expect(page.locator('#trial-native-breakdown')).to_contain_text('Pokémon propios')
                            expect(page.locator('#trial-native-breakdown')).to_contain_text('Synthetic backup')
                            expect(page.locator('#trial-stats-grid')).to_contain_text('Register · calidad de evidencia')
                            shot(page,'10-native-breakdown')
                            # Re-run identical inputs with four real browser
                            # workers and compare full semantic snapshots.
                            page.click('#trial-nav-battle')
                            page.click('#trial-step-1')
                            page.locator('#native-rival-draft').set_input_files({'name':'rival.json','mimeType':'application/json','buffer':json.dumps(fixture['draft']).encode()})
                            expect(page.locator('#native-rival-status')).to_contain_text('Draft rival aportado')
                            page.click('#trial-nav-settings')
                            page.select_option('#native-workers','4')
                            page.click('#trial-nav-battle')
                            page.click('#trial-step-1')
                            page.click('#native-analyze')
                            expect(page.locator('#native-analysis-status')).to_contain_text('15/15 cuartetos',timeout=90000)
                            with page.expect_download() as ev:page.click('#native-export-analysis')
                            control=json.loads(Path(ev.value.path()).read_text())
                            assert control['preview']==r['events']['preview']['body']['preview']
                            page.click('#trial-step-1')
                            page.click('#native-next-match')
                            page.click('#trial-nav-battle')
                            page.click('#trial-step-1')
                            page.locator('#native-rival-draft').set_input_files({'name':'rival.json','mimeType':'application/json','buffer':json.dumps(fixture['draft']).encode()})
                            expect(page.locator('#native-rival-status')).to_contain_text('Draft rival aportado')
                            page.click('#native-analyze');page.click('#native-cancel')
                            expect(page.locator('#native-analysis-status')).to_contain_text('cancelado')

                        page.close()
                    finally:stop(proc)
            finally:browser.close()
        pack=p/'evidence.json'
        summary=json.loads(subprocess.check_output([*prefix,'export',str(pack.relative_to(ROOT))],cwd=ROOT,timeout=15))
        assert summary['sessions']==1 and summary['draftRevisions']==1
        exported=json.loads(pack.read_bytes())
        assert exported['sessions'][0]==r
        assert exported['draftRevisions'][0]['draft']['name']=='Synthetic backup'
        assert exported['sourceBackup']['engine']==51 and 'logs' not in exported
        assert subprocess.run([*prefix,'export',str(pack.relative_to(ROOT))],cwd=ROOT,capture_output=True,timeout=10).returncode!=0
        assert backup.read_bytes()==original and catalog.read_bytes()==raw
        assert journal.is_file() and journal.with_name('native-drafts.sqlite3').is_file()
        restored=p/'restored.sqlite3';restored_config=p/'restored.json'
        restored_prefix=[sys.executable,'scripts/trial.py','--config',str(restored_config)]
        subprocess.run([*restored_prefix,'init','--catalog',str(catalog.relative_to(ROOT)),'--sha256',hashlib.sha256(raw).hexdigest(),'--backup',str(backup.relative_to(ROOT)),'--journal',str(restored.relative_to(ROOT)),'--port','0'],cwd=ROOT,check=True,timeout=15)
        restore=json.loads(subprocess.check_output([*restored_prefix,'restore',str(pack.relative_to(ROOT))],cwd=ROOT,timeout=15))
        assert restore['status']=='PASS' and restore['registerRevisions']==len(r['register']['revisions'])
        restored_pack=p/'restored-evidence.json'
        subprocess.check_output([*restored_prefix,'export',str(restored_pack.relative_to(ROOT))],cwd=ROOT,timeout=15)
        restored_data=json.loads(restored_pack.read_bytes())
        for key in ('sessions','draftRevisions','sourceBackup','currentCatalogSha256'):assert restored_data[key]==exported[key],key
        assert not errors,errors
    print(json.dumps({'status':'PASS','trialCLI':True,'parallelAnalyze':True,'separateViews':True,'threeBattleSteps':True,'editorDialog':True,'responsiveRoster':True,'visibleConditionalT1':True,'leadBackHierarchy':True,'draftState':True,'serializedDraftOperations':True,'cancelDirtyReplacement':True,'catalogRivalReadout':True,'liveQuartetChoices':True,'nativeAnalytics':True,'navigationPreservesPreview':True,'legacyBidirectionalPagination':True,'legacyActionsPreserveStepGate':True,'fourWorkerParity':True,'parallelCancel':True,'realRestart':True,'draftRecovery':True,'registerTimelineRecovery':True,'registerSubview':True,'registerViewport':True,'savedPreviewResume':True,'registerAtomicFinalize':True,'pendingFeedbackRecovery':True,'sourceBytesPreserved':True,'evidencePack':True,'restoreExactPack':True,'pageErrors':len(errors)}))
if __name__=='__main__':main()
