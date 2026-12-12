"""Clean extracted candidate + real pinned catalog + actual Chromium.

Authored public fixture only, with an unknown opposing draft. The
secondary catalog is already inert JSON; no upstream runtime is used.
"""
import hashlib
import json
import os
import queue
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]

def run(args,timeout=30):
    return subprocess.check_output(args,cwd=ROOT,timeout=timeout)
def ready(proc):
    q=queue.Queue()
    t=threading.Thread(target=lambda:q.put(proc.stdout.readline()),daemon=True);t.start()
    line=q.get(timeout=20).strip()
    if not line.startswith('Competitive Trial 0.1.0-rc.1') or not line.split()[-1].startswith('http://127.0.0.1:'):raise RuntimeError('Trial failed to start: '+line)
    return line.split()[-1]
def stop(proc):
    if proc.poll() is None:proc.terminate()
    try:out,err=proc.communicate(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill();proc.communicate();raise
    if proc.returncode!=0:raise RuntimeError('Trial exit: '+str(proc.returncode)+' '+err)
    if 'Traceback' in err:raise RuntimeError(err)
def main():
    catalog=ROOT/'private/catalog/showdown-md.json'
    raw=catalog.read_bytes();sha=hashlib.sha256(raw).hexdigest()
    fixture=json.loads(run(['node','scripts/trial_source_fixture.mjs',str(catalog)]))
    draft=fixture['draft'];rivals=fixture['rivals']
    def legacy(m):
        x={'name':m['name'],'item':m['item'],'ability':m['ability'],'nature':m['nature'],'stats':' / '.join(str(v)+' '+k for k,v in m['points'].items() if v),'moves':[{'name':x} for x in m['moves']]}
        if m['megaForm']:
            x.update(isMega=True,baseSpecies=m['name'],baseAbility=m['ability'],megaForm=m['megaForm'],megaAbility=m['megaAbility'])
        return x
    input_path=ROOT/'private'/'authored-source-backup.json'
    # Authored labels exercise historical read-only UI; NOT played matches.
    sample_logs=[{'id':'authored-'+str(i),'team':'fixture','season':'M-9' if i<4 else 'M-8','date':'2026-12-03','result':result,
                  'selectionWorked':selection,'leadWorked':lead,'turnWorked':turn,'p1':draft['members'][0]['name'],'p2':draft['members'][1]['name'],
                  'p3':draft['members'][2]['name'],'p4':draft['members'][3]['name']}
                 for i,(result,selection,lead,turn) in enumerate([
                   ('Victoria','Sí','Sí','Parcialmente'),('Derrota','No','Parcialmente','No'),('Victoria','Sí','Sí','Sí'),
                   ('Victoria','Parcialmente','Sí','Sí'),('Derrota','Sí','No','No'),('','', '','')])]
    original=json.dumps({'state':{'engineVersion':52,'dataSchemaVersion':36,'logs':sample_logs},'teams':{'fixture':{'name':draft['name'],'members':[legacy(m) for m in draft['members']]}}}).encode()
    with input_path.open('xb') as f:f.write(original)
    from check_trial_acceptance import audit_inputs
    acceptance=audit_inputs(input_path,catalog=catalog,sha=sha)
    assert acceptance['backup']['status']=='PASS' and acceptance['backup']['recordDetails']==6 and acceptance['catalog']['status']=='PASS'
    assert acceptance['status']=='NOT_READY' and not acceptance['visualParityVerified']
    print(json.dumps(acceptance))
    run([sys.executable,'scripts/prepare_trial.py','--catalog',str(catalog),'--sha256',sha,'--backup',str(input_path),'--port','0'])
    prefix=[sys.executable,'scripts/trial.py']
    report=json.loads(run([*prefix,'check']));assert report['trialVersion']=='0.1.0-rc.1' and report['catalogSha256']==sha and report['backup']['teams']==1
    teams=json.loads(run([*prefix,'teams']));assert teams['teams']==[{'key':'fixture','name':draft['name']}]
    audit=json.loads(run([*prefix,'audit','--team','fixture']))
    assert audit['status']=='PROJECTED_PASS' and len(audit['members'])==6
    assert sum(x['mega'] is not None for x in audit['members'])==2
    assert audit['officialLegality']=='unknown' and not audit['learningActive']
    exe=shutil.which('chromium') or shutil.which('google-chrome') or shutil.which('chromium-browser')
    if not exe:raise RuntimeError('Chromium required')
    failures=[];preview_ms=live_ms=None
    capture=Path(os.environ['TRIAL_SOURCE_UI_CAPTURE']) if os.environ.get('TRIAL_SOURCE_UI_CAPTURE') else None
    if capture:capture.mkdir(parents=True,exist_ok=True)
    def shot(page,name):
        if capture:page.screenshot(path=str(capture/(name+'.png')),full_page=True)
    def layout(page,name,selectors):
        for width,height in ((1600,900),(1366,768),(390,844)):
            page.set_viewport_size({'width':width,'height':height})
            assert page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth+1'),page.evaluate("()=>Array.from(document.querySelectorAll('body *')).filter(x=>x.getClientRects().length&&x.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(x=>[x.tagName,x.id,x.className,x.getBoundingClientRect().right])")
            for selector in selectors:expect(page.locator(selector)).to_be_visible()
            page.evaluate('()=>window.scrollTo(0,0)')
            if width>=1101:
                for selector in ({'01-real-catalog-team':['#trial-roster','#trial-continue'],'03-real-catalog-preview':['#native-rivals','#native-analyze'],'04-real-catalog-recommendation':['#trial-bring-cards','#native-save-preview','#native-preview-reads .native-plan-card:first-child','#native-preview-reads .native-plan-card:nth-child(2)']}.get(name,[])):
                    bounds=page.locator(selector).bounding_box()
                    assert bounds and bounds['y']>=0 and bounds['y']+bounds['height']<=height+1,(name,width,selector,bounds)
                if capture:page.screenshot(path=str(capture/(name+'-viewport-'+str(width)+'.png')))
            shot(page,name+'-'+str(width))
        page.set_viewport_size({'width':1600,'height':900})
    def start():
        return subprocess.Popen([*prefix,'run','--no-browser'],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            for phase in (1,2,3,4):
                proc=start()
                try:
                    url=ready(proc);page=browser.new_page(accept_downloads=True,viewport={'width':1600,'height':900})
                    # The clean package gate is deterministic and does not depend on CDN availability.
                    page.add_init_script("localStorage.setItem('team-lab-remote-sprites','off')")
                    page.on('pageerror',lambda e:failures.append('page: '+str(e)))
                    page.on('console',lambda m:failures.append('console: '+m.text+' · '+str(m.location)) if m.type=='error' else None)
                    page.on('response',lambda r:failures.append('http: '+str(r.status)+' '+r.url) if r.status>=400 else None)
                    page.goto(url,wait_until='domcontentloaded',timeout=15000)
                    expect(page.locator('#status')).to_contain_text('Listo.',timeout=30000)
                    assert page.evaluate('()=>window.teamLabReady===true && window.nativeTrialReady===true')
                    assert page.request.get(url+'/favicon.svg').status==200
                    expect(page.locator('#product-version')).to_contain_text('0.1.0-rc.1')
                    if phase==1:
                        page.locator('#trial-team-library [data-source=legacy]').click()
                        expect(page.locator('#native-result')).to_contain_text('Copia de builds')
                        shot(page,'01-real-catalog-team')
                        layout(page,'01-real-catalog-team',['#trial-roster','#trial-continue'])
                        page.click('#trial-edit-0')
                        expect(page.locator('#trial-editor')).to_be_visible()
                        shot(page,'02-real-catalog-editor')
                        page.set_viewport_size({'width':1366,'height':768})
                        for selector in ['#trial-editor-close','#native-0-HP','#native-0-Spe']:
                            bounds=page.locator(selector).bounding_box()
                            assert bounds and bounds['y']>=0 and bounds['y']+bounds['height']<=768,(selector,bounds)
                        if capture:page.screenshot(path=str(capture/'02-real-catalog-editor-viewport-1366.png'))
                        page.set_viewport_size({'width':390,'height':844})
                        assert page.locator('#trial-editor').evaluate('n=>n.scrollWidth<=n.clientWidth+1')
                        page.locator('#native-0-Spe').scroll_into_view_if_needed()
                        expect(page.locator('#trial-editor-close')).to_be_visible()
                        page.set_viewport_size({'width':1600,'height':900})
                        page.click('#trial-editor-cancel')
                        with page.expect_download() as dl:page.click('#native-export')
                        assert json.loads(Path(dl.value.path()).read_text())==draft
                        page.click('#native-save-draft')
                        expect(page.locator('#native-saved-status')).to_contain_text('Revisión guardada')
                        page.click('#trial-step-1')
                        page.fill('#trial-rival-search-0',rivals[0])
                        page.locator('#trial-rival-results-0 button').get_by_text(rivals[0],exact=True).click()
                        assert page.locator('#native-rival-0').input_value()==rivals[0]
                        page.get_by_text('Pegar preview rival',exact=True).click()
                        page.fill('#native-rival-paste',', '.join(rivals));page.click('#native-apply-preview')
                        expect(page.locator('#native-paste-status')).to_contain_text('Seis rivales cargados')
                        page.click('#trial-nav-settings')
                        page.select_option('#native-workers','2')
                        page.click('#trial-nav-battle')
                        page.click('#trial-step-1')
                        shot(page,'03-real-catalog-preview')
                        layout(page,'03-real-catalog-preview',['#native-rivals','#trial-rival-read','#native-analyze'])
                        t=time.perf_counter();page.click('#native-analyze')
                        expect(page.locator('#native-analysis-status')).to_contain_text('15/15 cuartetos',timeout=90000)
                        preview_ms=round((time.perf_counter()-t)*1000)
                        expect(page.locator('#native-adapt')).to_be_disabled()
                        expect(page.locator('#trial-reveal-1')).to_be_disabled()
                        shot(page,'04-real-catalog-recommendation')
                        layout(page,'04-real-catalog-recommendation',['#trial-bring-cards','#trial-option-0','#native-read-picker'])
                        expect(page.locator('#trial-briefing-progress')).to_have_attribute('data-phase','preview')
                        expect(page.locator('#trial-briefing-jump')).to_be_hidden()
                        expect(page.locator('#native-save-preview')).to_be_visible()
                        expect(page.locator('#native-adapt')).to_be_disabled()
                        page.click('#native-save-preview')
                        expect(page.locator('#native-journal-status')).to_contain_text('Preview registrado')
                        expect(page.locator('#trial-briefing-progress')).to_have_attribute('data-phase','reveal')
                        expect(page.locator('#native-prior-evidence .native-learning-shadow')).to_have_attribute('data-matched','0')
                        expect(page.locator('#native-prior-evidence .native-learning-shadow > summary')).to_have_text('Learning / Confidence · shadow (no activo)')
                        page.locator('#native-preview-challenge-panel > summary').click()
                        started=time.perf_counter();page.click('#native-preview-challenge')
                        expect(page.locator('#native-preview-challenge-result')).to_contain_text('Comparación pre-reveal',timeout=90000)
                        challenge_ms=round((time.perf_counter()-started)*1000)
                        with page.expect_download() as ev:page.click('#native-preview-challenge-export')
                        preview_challenge=json.loads(Path(ev.value.path()).read_text())
                        report_challenge=preview_challenge['diagnostic']
                        assert report_challenge['automaticPromotion'] is False and len(report_challenge['partition'])==15
                        assert report_challenge['selectionUsedHoldout'] is False
                        page.locator('#native-preview-challenge-panel > summary').click()
                        page.click('#trial-reveal-1');page.click('#trial-reveal-2')
                        expect(page.locator('#native-preview-challenge')).to_be_disabled()
                        expect(page.locator('#trial-reveal-count')).to_contain_text('2/2')
                        expect(page.locator('#trial-briefing-jump')).to_have_attribute('data-target','native-adapt')
                        t=time.perf_counter();page.click('#native-adapt')
                        expect(page.locator('#native-live-result')).to_contain_text('T1 principal adaptado',timeout=30000)
                        live_ms=round((time.perf_counter()-t)*1000)
                        expect(page.locator('#trial-briefing-progress')).to_have_attribute('data-phase','live')
                        assert page.locator('#native-record-live').evaluate("n=>n.closest('#trial-live-workspace')!==null")
                        expect(page.locator('#native-threat-coverage')).to_contain_text('Cobertura de amenazas')
                        page.locator('#native-threat-audit-panel > summary').click()
                        started=time.perf_counter();page.click('#native-threat-shadow')
                        expect(page.locator('#native-threat-shadow-result')).to_contain_text('Candidato experimental',timeout=90000)
                        shadow_ms=round((time.perf_counter()-started)*1000)
                        with page.expect_download() as ev:page.click('#native-threat-shadow-export')
                        shadow_ui=json.loads(Path(ev.value.path()).read_text())
                        assert shadow_ui['diagnostic']['automaticPromotion'] is False and shadow_ui['diagnostic']['variantMode']=='mixed' and shadow_ui['diagnostic']['status']=='conditional-comparison'
                        page.locator('#native-threat-audit-panel > summary').click()
                        shot(page,'05-real-catalog-live')
                        page.click('#native-save-reveal')
                        expect(page.locator('#native-feedback-status')).to_contain_text('Reveal registrado')
                        expect(page.locator('#native-live-evidence .native-learning-shadow')).to_have_attribute('data-matched','0')
                        register=page.locator('#native-register-live')
                        expect(register).to_contain_text('Quick T1')
                        expect(register.locator('.register-quick-side')).to_have_count(2)
                        register.get_by_role('button',name='Confirmar Bring y Lead usados').click()
                        own=register.locator('.register-quick-side[data-side=our] .register-quick-actor').first
                        actual_slot=int(own.get_attribute('data-slot'))
                        own.get_by_label('Movimiento ejecutado').select_option(draft['members'][actual_slot-1]['moves'][0])
                        register.get_by_role('button',name='Save Turn 1').click()
                        expect(register.locator('.register-status')).to_contain_text('Revisión 1 guardada')
                        page.set_viewport_size({'width':1366,'height':768})
                        page.evaluate('()=>window.scrollTo(0,0)')
                        if capture:page.screenshot(path=str(capture/'05b-real-catalog-register-viewport-1366.png'))
                        page.set_viewport_size({'width':1600,'height':900})
                        shot(page,'05b-real-catalog-register')
                    elif phase==2:
                        page.locator('#trial-team-library [data-source=saved]').first.click()
                        expect(page.locator('#native-saved-status')).to_contain_text('Revisión recuperada')
                        assert page.locator('#native-name').input_value()==draft['name']
                        page.click('#trial-nav-log')
                        expect(page.locator('#trial-log-table')).to_contain_text(draft['name'])
                        page.locator('#trial-log-table').get_by_role('button',name='Ver').click()
                        expect(page.locator('#native-review-result')).to_contain_text('Feedback pendiente')
                        expect(page.locator('#native-register-review .register-status')).to_contain_text('Revisión 1 guardada')
                        page.select_option('#native-review-field-plan','primary')
                        page.select_option('#native-review-field-adherence','yes')
                        page.select_option('#native-review-field-turn','partial')
                        page.select_option('#native-review-field-result','win')
                        page.fill('#native-review-notes','Authored source control; no actual match.')
                        page.click('#native-review-save')
                        expect(page.locator('#native-review-status')).to_contain_text('Feedback pendiente guardado')
                        shot(page,'06-real-catalog-log')
                        page.click('#trial-log-legacy')
                        expect(page.locator('#legacy-summary')).to_contain_text('6 de 6')
                        expect(page.locator('#trial-native-log')).to_be_hidden()
                        shot(page,'06b-legacy-log')
                        page.click('#trial-log-native')
                        with page.expect_download() as ev:page.click('#native-export-session')
                        record=json.loads(Path(ev.value.path()).read_text())
                        page.click('#trial-nav-stats')
                        expect(page.locator('#trial-stats-status')).to_contain_text('Fuentes separadas')
                        expect(page.locator('#trial-legacy-stats-grid')).to_contain_text('6 / 6')
                        expect(page.locator('#trial-legacy-breakdown')).to_contain_text('6 Bring completos')
                        expect(page.locator('#trial-legacy-breakdown')).to_contain_text('Leads propios · p1/p2')
                        page.select_option('#trial-legacy-stats-matchType','ranked')
                        expect(page.locator('#trial-legacy-stats-grid')).to_contain_text('0 / 6')
                        page.select_option('#trial-legacy-stats-matchType','')
                        shot(page,'07-real-catalog-stats')
                        page.select_option('#trial-legacy-stats-season','M-9')
                        expect(page.locator('#trial-legacy-stats-grid')).to_contain_text('4 / 6')
                        expect(page.locator('#trial-legacy-breakdown')).to_contain_text('4 Bring completos')
                        expect(page.locator('#trial-stats-grid')).to_contain_text('Native · resultados registrados')
                        page.click('#trial-stats-category-leads')
                        expect(page.locator('#trial-legacy-breakdown [data-stats-category=leads]')).to_be_visible()
                        page.click('#trial-stats-source-legacy')
                        expect(page.locator('#trial-stats-native-panel')).to_be_hidden()
                        assert page.locator('#trial-legacy-stats-season').input_value()=='M-9'
                        page.set_viewport_size({'width':390,'height':844})
                        assert page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth+1')
                        page.set_viewport_size({'width':1600,'height':900})
                        page.click('#trial-stats-source-both');page.click('#trial-stats-category-overview')
                        page.click('#trial-nav-damage');shot(page,'08-real-catalog-damage')
                        page.click('#trial-tool-speed');expect(page.locator('#speed-tool')).to_be_visible()
                        page.click('#trial-tool-damage');expect(page.locator('#damage-tool')).to_be_visible()
                        page.click('#trial-nav-settings');shot(page,'09-real-catalog-settings')
                        with page.expect_download() as ev:page.click('#export-original')
                        assert Path(ev.value.path()).read_bytes()==original
                    elif phase==3:
                        page.locator('#trial-team-library [data-source=saved]').first.click()
                        expect(page.locator('#native-saved-status')).to_contain_text('Revisión recuperada')
                        page.click('#trial-nav-settings')
                        page.select_option('#native-engine-revision','native-decision-m31-v1')
                        expect(page.locator('#product-version')).to_contain_text('M31 · experimental')
                        expect(page.locator('#trial-config-context')).to_contain_text('Learning inactivo')
                        expect(page.locator('#trial-backup-manifest')).to_contain_text('Engine 52 · Schema 36')
                        page.set_viewport_size({'width':390,'height':844})
                        assert page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth+1')
                        page.set_viewport_size({'width':1600,'height':900})
                        page.select_option('#native-workers','2')
                        page.click('#trial-nav-battle');page.click('#trial-step-1')
                        page.get_by_text('Pegar preview rival',exact=True).click()
                        page.fill('#native-rival-paste',', '.join(rivals));page.click('#native-apply-preview')
                        started=time.perf_counter();page.click('#native-analyze')
                        expect(page.locator('#native-selection')).to_contain_text('M31 integrado',timeout=90000)
                        integrated_preview_ms=round((time.perf_counter()-started)*1000)
                        integrated_timing=json.loads(page.locator('#native-analysis-status').get_attribute('data-performance'))
                        assert integrated_timing['workers']==2 and all(integrated_timing[k]>=0 for k in ('setupMs','controlMs','mixedMs','coverageMs'))
                        assert integrated_timing['controlMs']>0 and integrated_timing['mixedMs']>0
                        expect(page.locator('#native-analysis-warnings .native-model-evidence > summary')).to_have_text('Cobertura del modelo · independiente del historial')
                        expect(page.locator('#trial-bring-cards > article')).to_have_count(4)
                        page.click('#native-save-preview')
                        expect(page.locator('#native-journal-status')).to_contain_text('Preview registrado')
                        expect(page.locator('#native-prior-evidence .native-learning-shadow')).to_have_attribute('data-matched','0')
                        expect(page.locator('#native-prior-evidence .native-learning-shadow > summary')).to_have_text('Learning / Confidence · shadow (no activo)')
                        with page.expect_download() as ev:page.click('#native-export-analysis')
                        integrated_saved=json.loads(Path(ev.value.path()).read_text())
                        assert integrated_saved['preview']['candidatePolicy']['selectedControlRank']==report_challenge['proposal']['selectedRank']
                        assert integrated_saved['preview']['top']['reads'][0]['best']['actions']
                        shot(page,'10-integrated-preview')
                    else:
                        page.click('#trial-nav-log')
                        page.select_option('#trial-log-revision','native-decision-m31-v1')
                        expect(page.locator('#trial-log-table')).to_contain_text('native-decision-m31-v1')
                        page.locator('#trial-log-table').get_by_role('button',name='Ver').click()
                        started=time.perf_counter();page.click('#native-resume-preview')
                        expect(page.locator('#native-journal-status')).to_contain_text('recuperado sin reescritura',timeout=90000)
                        expect(page.locator('#native-prior-evidence .native-learning-shadow')).to_have_attribute('data-matched','0')
                        integrated_resume_ms=round((time.perf_counter()-started)*1000)
                        with page.expect_download() as ev:page.click('#native-export-analysis')
                        assert json.loads(Path(ev.value.path()).read_text())==integrated_saved
                        page.click('#trial-reveal-1')
                        expect(page.locator('#native-bring-row')).to_be_disabled()
                        page.click('#trial-reveal-2')
                        started=time.perf_counter();page.click('#native-adapt')
                        expect(page.locator('#native-live-result')).to_contain_text('M31 · gate táctico',timeout=60000)
                        integrated_live_ms=round((time.perf_counter()-started)*1000)
                        expect(page.locator('#native-live-result .native-model-evidence > summary')).to_have_text('Cobertura del modelo · independiente del historial')
                        shot(page,'11-integrated-live')
                        page.click('#native-save-reveal')
                        expect(page.locator('#native-feedback-status')).to_contain_text('Reveal registrado')
                        expect(page.locator('#native-live-evidence .native-learning-shadow')).to_have_attribute('data-matched','0')
                        expect(page.locator('#trial-register-view')).to_be_visible()
                        page.click('#trial-subview-briefing')
                        expect(page.locator('#trial-briefing-view')).to_be_visible()
                        with page.expect_download() as ev:page.click('#native-export-analysis')
                        integrated_live=json.loads(Path(ev.value.path()).read_text())
                        assert integrated_live['preview']==integrated_saved['preview']
                        assert integrated_live['live']['bring']==integrated_saved['preview']['top']['bring']
                        assert integrated_live['live']['candidatePolicy']['selectionUsedHoldout'] is False
                    page.close()
                finally:stop(proc)
        finally:browser.close()
    pack=ROOT/'private'/'source-control-evidence.json'
    exported=json.loads(run([*prefix,'export',str(pack.relative_to(ROOT))]))
    assert exported['sessions']==2 and exported['draftRevisions']==1
    data=json.loads(pack.read_bytes());by_revision={r['events']['preview']['body']['preview']['revision']:r for r in data['sessions']}
    assert by_revision['native-decision-m23-v1']==record
    integrated_record=by_revision['native-decision-m31-v1']
    assert integrated_record['events']['preview']['body']['preview']==integrated_saved['preview']
    assert integrated_record['events']['reveal']['body']==integrated_live['live']
    integrated_path=ROOT/'private'/'integrated-control-session.json';integrated_path.write_text(json.dumps(integrated_record))
    integrated_replay=json.loads(run(['node','scripts/replay_native.mjs',str(catalog),str(integrated_path)],timeout=120))
    assert integrated_replay['status']=='PASS' and integrated_replay['previewMatch'] and integrated_replay['liveMatch']
    # Current-build M23/M31 comparison, no history or labels enter Analyze.
    case_path=ROOT/'private'/'candidate-control-cases.json'
    case_path.write_text(json.dumps({'format':'team-lab-private-review-v1','cases':[{'id':'authored-control','draft':draft,'rivals':rivals,'reveal':[1,2]}]}))
    candidate_path=ROOT/'private'/'candidate-control-review.json'
    candidate_summary=json.loads(run(['node','scripts/compare_native_candidates.mjs',str(catalog),sha,str(case_path),str(candidate_path),'2'],timeout=150))
    assert candidate_summary['status']=='PASS' and candidate_summary['cases']==candidate_summary['supported']==candidate_summary['previewSnapshotsUnchanged']==1
    assert not candidate_summary['learningActive'] and not candidate_summary['historicalReplayVerified']
    candidate_row=json.loads(candidate_path.read_bytes())['rows'][0]
    assert candidate_row['m23']['selection']=={k:record['events']['preview']['body']['preview']['top'][k] for k in ('bring','lead','mega')}
    assert candidate_row['m31']['selection']=={k:integrated_saved['preview']['top'][k] for k in ('bring','lead','mega')}
    assert candidate_row['common']['m23']['selection']==candidate_row['common']['m31']['selection']==candidate_row['lockedSelection']
    print(json.dumps(candidate_summary))
    from check_native_learning_source import verify_source_shadow
    print(json.dumps(verify_source_shadow(integrated_record,record,catalog=catalog)))
    print(json.dumps({'status':'PASS','integratedSourceUI':True,'previewMs':integrated_preview_ms,'stageTiming':integrated_timing,'resumeMs':integrated_resume_ms,'liveMs':integrated_live_ms,'controlRank':integrated_saved['preview']['candidatePolicy']['selectedControlRank'],'previewPlanSource':integrated_saved['preview']['candidatePolicy']['previewPlanSource'],'livePlanSource':integrated_live['live']['candidatePolicy']['livePlanSource'],'sameSnapshotAfterRestart':True,'replay':integrated_replay,'learningActive':False}))
    assert data['draftRevisions'][0]['draft']==draft
    assert len(record['register']['revisions'])==2 and record['register']['revisions'][-1]['body']['kind']=='final'
    events=record['events'];pre=events['preview'];live=events['reveal'];fb=events['feedback']
    assert pre['body']['input']['rivalDraft'] is None and pre['body']['input']['rivals']==rivals
    assert pre['body']['preview']['revision']==live['body']['revision']=='native-decision-m23-v1'
    assert preview_challenge['preview']==pre['body']['preview']
    assert pre['body']['input']['execution']['workers']==2
    assert live['body']['reveal']==[1,2] and live['body']['read']['best'] and live['body']['read']['alternative']
    assert pre['availableAt']<live['availableAt']<fb['availableAt']
    assert fb['body']['notes']=='Authored source control; no actual match.'
    assert fb['previous']==live['sha256'] and live['previous']==pre['sha256']
    assert data['sourceBackup']['sha256']==hashlib.sha256(original).hexdigest()
    assert input_path.read_bytes()==original and (ROOT/'private/backup.json').read_bytes()==original and catalog.read_bytes()==raw
    record_path=ROOT/'private'/'source-control-session.json'
    with record_path.open('x',encoding='utf8') as f:json.dump(record,f)
    replay=json.loads(run(['node','scripts/replay_native.mjs',str(catalog),str(record_path)],timeout=90))
    assert replay['status']=='PASS' and replay['previewMatch'] and replay['liveMatch']
    threats=[json.loads(line) for line in run(['node','scripts/check_native_threat_coverage.mjs',str(catalog),str(record_path)],timeout=90).splitlines() if line.strip()]
    assert [t['scope'] for t in threats]==['one-move-coverage-stress-v1','threat-shadow-candidate-v1','mixed-factor-coverage-stress-v1','threat-shadow-candidate-v1']
    assert threats[-1]['variantMode']=='mixed'
    for threat in threats:
        assert threat['status']=='PASS' and threat['rankingActive'] is False
        print(json.dumps(threat))
    assert not failures,failures
    assert all(x['complete'] for x in report_challenge['rows']), 'Public reference must recover complete preview coverage'
    assert report_challenge['held']['complete'] and report_challenge['held']['coveredPairs']==15
    assert report_challenge['proposal']['selectionUsedHoldout'] is False
    print(json.dumps({'status':'PASS','scope':report_challenge['scope'],'selectedRank':report_challenge['selectedRank'],'proposal':report_challenge['proposal'],'comparison':report_challenge['status'],'verdict':report_challenge.get('verdict'),'searchBranches':report_challenge['searchBranches'],'rows':[{**{k:x[k] for k in ('rank','bring','lead','mega','complete','worst','meanPairWorst')},'incomplete':[{'pair':y['pair'],'status':y['searchStatus'],'scope':y['searchScope']} for y in x['reads'] if not y['complete']]} for x in report_challenge['rows']],'entryAdjustments':[a for u in report_challenge['partition'] for a in u['entryFeasibility']['adjustments']],'held':{k:v for k,v in (report_challenge.get('held') or {}).items() if k!='rows'},'rankingActive':False,'automaticPromotion':False}))
    print(json.dumps({'status':'PASS','actualCatalog':True,'sourceOnlyPackage':True,'responsiveRealCatalog':True,'legacyAnalytics':True,'registerRestart':True,'unknownRivalDraft':True,
      'trialVersion':report['trialVersion'],'catalogSha256':sha,'ownMegaCandidates':2,'previewMs':preview_ms,'liveMs':live_ms,'previewChallengeMs':challenge_ms,'shadowMs':shadow_ms,
      'previewBranches':pre['body']['preview']['metrics']['branches'],'coverage':pre['body']['preview']['top']['coverage'],
      'liveCoverage':live['body']['read']['coverage'],'replay':True,'realRestart':True,'feedback':True,'sourceBytesPreserved':True,
      'pageConsoleHttpErrors':len(failures),'officialLegality':'unknown','actualAegisVerified':False,'historicalReplayVerified':False}))
if __name__=='__main__':main()
