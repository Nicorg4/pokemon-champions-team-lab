"""Actual local HTTP builder, fresh roster, persisted revision and full decision parity."""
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
from team_builder import from_member
from session_store import Journal


def smoke(bundle,control_path,work):
    if work.exists() or 'private' not in work.resolve().parts:raise ValueError('Use a new private test directory')
    work.mkdir(mode=0o700,parents=True);backup=work/'empty.json';journal=work/'journal.sqlite3';drafts=work/'drafts'
    control=json.loads(control_path.read_text());assert verify_run(control) and control['live']
    inputs=control['decisionRecords']['preview']['body']['inputs'];meta=inputs['metadata'];team=inputs['effective']['team'];draft={'name':team['name'],'members':[from_member(m) for m in team['members']]}
    state={'engineVersion':52,'dataSchemaVersion':36};backup.write_text(json.dumps({'state':state,'teams':{}}));before=hashlib.sha256(backup.read_bytes()).hexdigest()
    def launch():
        proc=subprocess.Popen([sys.executable,str(Path(__file__).with_name('local_app.py')),str(bundle),str(backup),str(journal),'--port','0','--drafts',str(drafts)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
        origin=proc.stdout.readline().strip()
        if not origin.startswith('http://127.0.0.1:'):
            proc.kill();proc.wait();raise RuntimeError('Local app failed to launch')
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
        except subprocess.TimeoutExpired:
            proc.kill();proc.wait();raise
        finally:proc.stdout.close()
    proc,request=launch()
    try:
        assert request('/api/state')['teams']==[]
        catalog=request('/api/catalog');assert catalog['legality']=='unknown' and len(catalog['species'])>6
        details=request('/api/builder/options',{'names':[m['name'] for m in draft['members']]});assert all(x['found'] for x in details)
        audit=request('/api/builder/audit',draft);assert audit['ready'] and audit['legality']=='unknown'
        bad=json.loads(json.dumps(draft));bad['members'][0]['points']['HP']=33;request('/api/builder/save',bad,400)
        bad=json.loads(json.dumps(draft));bad['members'][0]['item']=bad['members'][1]['item'];assert not request('/api/builder/save',bad)['ready']
        assert request('/api/state')['teams']==[]
        saved=request('/api/builder/save',draft);key=saved['key'];assert len(saved['teams'])==1 and saved['teams'][0]['draft']
        assert request('/api/builder/source',{'team':key})['members']==draft['members']
        config={'team':key,'season':meta['season'],'regulation':'test-only','mode':'combined-cached','rivals':meta['rivals']}
        preview=request('/api/analyze',config);sid=preview['id'];assert preview['canReveal'] and len(preview['rows'])==15
        request('/api/builder/save',draft,400)
        completed=request('/api/complete',{'id':sid,'reveal':control['live']['revealed']});assert completed['live']==control['live']
        with Journal(journal) as j:
            record=j.read(sid)['complete']['payload'];assert verify_run(record)
            assert record['metadata']==control['metadata'] and record['live']==control['live']
            assert record['decisionRecords']['preview']['body']['inputs']['effective']==inputs['effective']
            # A new immutable revision intentionally receives a different team key.
            assert all(r['teamKey']==key for r in record['preview']['rows'])
            normalized={**record['preview'],'rows':[{**r,'teamKey':inputs['projectedBackup']['state']['team']} for r in record['preview']['rows']]}
            assert normalized==control['preview']
            seconds=record['analyzeSeconds']
    finally:stop(proc)
    proc,request=launch()
    try:
        assert request('/api/state')['teams'][0]['key']==key and request('/api/state')['history'][0]['id']==sid
        assert request('/api/select',{'id':sid})['live']==control['live']
    finally:stop(proc)
    assert before==hashlib.sha256(backup.read_bytes()).hexdigest()
    return {'status':'PASS','savedRevisions':1,'invalidSavesRejected':2,'activeSaveRejected':True,'emptyOriginalUnchanged':True,'restartRecoveredRevisionAndDecision':True,'rows':15,'liveParity':True,'seconds':round(seconds,3)}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('control',type=Path);p.add_argument('work',type=Path);a=p.parse_args();print(json.dumps(smoke(a.bundle,a.control,a.work)),flush=True)

if __name__=='__main__':main()
