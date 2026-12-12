"""Real loopback M-D validation-only app smoke with a matching saved candidate control."""
import argparse
import hashlib
import http.client
import json
import re
import signal
import subprocess
import sys
from pathlib import Path
from decision_snapshot import verify_run
from session_store import Journal
from team_builder import from_member
from md_damage_candidate import REVISION


def smoke(bundle,projection,control_path,work):
    if work.exists() or 'private' not in work.resolve().parts:raise ValueError('Use new private test directory')
    work.mkdir(mode=0o700,parents=True);backup=work/'empty.json';journal=work/'validation.sqlite3';drafts=work/'drafts'
    control=json.loads(control_path.read_text());assert verify_run(control) and control['live']
    inputs=control['decisionRecords']['preview']['body']['inputs'];meta=inputs['metadata'];team=inputs['effective']['team'];draft={'name':team['name'],'members':[from_member(m) for m in team['members']]}
    backup.write_text(json.dumps({'state':{'engineVersion':52,'dataSchemaVersion':36},'teams':{}}));before=hashlib.sha256(backup.read_bytes()).hexdigest()
    def launch():
        proc=subprocess.Popen([sys.executable,str(Path(__file__).with_name('md_local_app.py')),str(bundle),str(projection),str(backup),str(journal),'--port','0','--drafts',str(drafts)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
        origin=proc.stdout.readline().strip()
        if not origin.startswith('http://127.0.0.1:'):
            proc.kill();proc.wait();raise RuntimeError('Candidate app launch failed')
        port=int(origin.rsplit(':',1)[1]);token=None
        def request(path,value=None,expected=200):
            headers={} if token is None else {'X-Team-Lab-Token':token,'Origin':origin,'Content-Type':'application/json'}
            c=http.client.HTTPConnection('127.0.0.1',port,timeout=170)
            try:
                c.request('GET' if value is None else 'POST',path,None if value is None else json.dumps(value),headers);r=c.getresponse();raw=r.read();assert r.status==expected,(path,r.status,expected)
                return json.loads(raw) if path.startswith('/api/') else raw.decode()
            finally:c.close()
        token=re.search(r'name="team-lab-token" content="([^"]+)"',request('/')).group(1)
        return proc,request
    def stop(proc):
        proc.send_signal(signal.SIGTERM)
        try:proc.wait(timeout=15)
        except subprocess.TimeoutExpired:proc.kill();proc.wait();raise
        finally:proc.stdout.close()
    proc,request=launch()
    try:
        state=request('/api/state');assert state['validationOnly'] and state['catalogRevision']==REVISION and not state['teams']
        catalog=request('/api/catalog');assert catalog['knowledge']==REVISION and 'Regieleki' in catalog['supported'] and 'Sharp Beak' in catalog['items']
        checked=request('/api/builder/audit',draft);assert checked['candidateReady'] and checked['ready'] and checked['legality']=='unknown'
        bad=json.loads(json.dumps(draft));bad['members'][0]['item']='Eviolite';rejected=request('/api/builder/save',bad);assert not rejected['ready'] and rejected['rules']['errors']
        bad=json.loads(json.dumps(draft));bad['members'][0]['ability']='Commander';rejected=request('/api/builder/save',bad);assert not rejected['ready'] and rejected['rules']['coverage']
        saved=request('/api/builder/save',draft);key=saved['key'];assert len(saved['teams'])==1
        config={'team':key,'rivals':meta['rivals'],'season':'M-9','regulation':'M-D','mode':'combined-cached'}
        bad={**config,'rivals':['Rotom Wash','Rotom Heat',*meta['rivals'][2:]]};rejected=request('/api/analyze',bad);assert rejected['rejected'] and any('Duplicate National Dex' in s for s in rejected['errors'])
        request('/api/analyze',{**config,'mode':'off'},400)
        assert request('/api/state')['history']==[]
        preview=request('/api/analyze',config);sid=preview['id'];assert len(preview['rows'])==15 and preview['canReveal'] and not preview['canFeedback'];assert preview['metadata']==meta
        request('/api/builder/save',draft,400)
        complete=request('/api/complete',{'id':sid,'reveal':control['live']['revealed']});assert complete['live']==control['live'] and not complete['canFeedback']
        request('/api/feedback',{'id':sid},400)
        with Journal(journal) as j:
            e=j.read(sid);r=e['complete']['payload'];assert verify_run(r) and e['preview']['payload']['purpose']=='validation' and e['feedback'] is None
            assert r['metadata']==control['metadata'] and r['decisionRecords']['preview']['body']['inputs']['effective']==inputs['effective']
            assert all(row['teamKey']==key for row in r['preview']['rows'])
            normalized={**r['preview'],'rows':[{**row,'teamKey':inputs['projectedBackup']['state']['team']} for row in r['preview']['rows']]};assert normalized==control['preview']
            seconds=r['analyzeSeconds']
    finally:stop(proc)
    proc,request=launch()
    try:
        s=request('/api/state');assert s['teams'][0]['key']==key and s['history'][0]['id']==sid
        restored=request('/api/select',{'id':sid});assert restored['live']==control['live'] and not restored['canFeedback']
    finally:stop(proc)
    assert hashlib.sha256(backup.read_bytes()).hexdigest()==before
    return {'status':'PASS','rows':15,'liveParity':True,'validationOnly':True,'invalidBuildsRejected':2,'duplicateSpeciesRejected':True,'normalModeRejected':True,'feedbackRejected':True,'restartRecovered':True,'seconds':round(seconds,3)}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for key in ('bundle','projection','control','work'):p.add_argument(key,type=Path)
    a=p.parse_args();print(json.dumps(smoke(a.bundle,a.projection,a.control,a.work)),flush=True)

if __name__=='__main__':main()
