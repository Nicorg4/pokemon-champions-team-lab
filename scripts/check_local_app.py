"""Real loopback API smoke with a trusted M6 control and NEW private test journal."""
import argparse
import http.client
import json
import re
import signal
import subprocess
import sys
from pathlib import Path
from decision_snapshot import verify_run
from session_store import Journal


def smoke(bundle, backup, control, journal):
    saved=json.loads(control.read_text());assert verify_run(saved) and saved['live']
    inputs=saved['decisionRecords']['preview']['body']['inputs'];meta=inputs['metadata'];team=inputs['projectedBackup']['state']['team'];reveal=saved['live']['revealed'];top=saved['preview']['rows'][0]
    if journal.exists() or 'private' not in journal.resolve().parts:raise ValueError('Use a NEW private test journal; synthetic feedback must never train real sessions')
    def launch():
        proc=subprocess.Popen([sys.executable,str(Path(__file__).with_name('local_app.py')),str(bundle),str(backup),str(journal),'--port','0'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
        origin=proc.stdout.readline().strip()
        if not origin.startswith('http://127.0.0.1:'):
            proc.kill();proc.wait();raise RuntimeError('Local app failed to launch')
        port=int(origin.rsplit(':',1)[1]);token=None
        def request(path,value=None,expected=200):
            headers={} if token is None else {'X-Team-Lab-Token':token,'Origin':origin,'Content-Type':'application/json'}
            c=http.client.HTTPConnection('127.0.0.1',port,timeout=170)
            try:
                c.request('GET' if value is None else 'POST',path,None if value is None else json.dumps(value),headers)
                r=c.getresponse();raw=r.read();assert r.status==expected,(path,r.status,expected)
                return json.loads(raw) if path.startswith('/api/') else raw.decode()
            finally:c.close()
        token=re.search(r'name="team-lab-token" content="([^"]+)"',request('/')).group(1)
        return proc,request
    def stop(proc):
        proc.send_signal(signal.SIGINT);proc.wait(timeout=15);proc.stdout.close()
    config={'team':team,'season':meta['season'],'regulation':'test-only','mode':'combined-cached','rivals':meta['rivals']}
    proc,request=launch()
    try:
        assert len(request('/api/state')['teams'])>0
        first=request('/api/analyze',config);assert len(first['rows'])==15 and first['canReveal']
        assert request('/api/state')['current']['id']==first['id']
        request('/api/complete',{'id':first['id'],'reveal':[reveal[0]]*2},400)
        request('/api/analyze',config,400)
        completed=request('/api/complete',{'id':first['id'],'reveal':reveal});assert completed['live']==saved['live']
        f={'id':first['id'],'actual_bring':top['names'],'actual_lead':top['lead'],'selection':'worked','lead':'partial','turn':'failed','plan':'primary','adherence':'exact','turn_decision':'live','result':'win'}
        after=request('/api/feedback',f);assert after['hasFeedback'] and after['evidence']['matchedFeedback']==0
        request('/api/feedback',f,400)
        second=request('/api/analyze',config);assert second['evidence']['matchedFeedback']==1
        completed=request('/api/complete',{'id':second['id'],'reveal':reveal});assert completed['evidence']['rows'][0]['turn']['live:primary:exact']['failed']==1
        with Journal(journal) as j:
            sids=[row[0] for row in j.db.execute("SELECT session FROM events WHERE phase='preview' ORDER BY available_at")];assert len(sids)==2
            for sid in sids:
                r=j.read(sid)['complete']['payload'];assert verify_run(r)
                for k in ('metadata','preview','live'):assert r[k]==saved[k],k
            assert j.read(sids[0])['feedback'] and not j.read(sids[1])['feedback']
            seconds=[round(j.read(s)['complete']['payload']['analyzeSeconds'],3) for s in sids]
    finally:stop(proc)
    proc,request=launch()
    try:
        assert len(request('/api/state')['history'])==2
        reopened=request('/api/select',{'id':sids[0]});assert reopened['live']==saved['live'] and len(reopened['rows'])==15 and reopened['hasFeedback'] and not reopened['canFeedback']
    finally:stop(proc)
    return {'status':'PASS','completeSessions':2,'matchedRows':30,'liveParity':True,'activeStatePreserved':True,'restartRecoveredHistory':True,'syntheticFeedback':1,'shadowBefore':0,'shadowNext':1,'seconds':seconds}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ('bundle','backup','control','journal'):p.add_argument(arg,type=Path)
    a=p.parse_args();print(json.dumps(smoke(a.bundle,a.backup,a.control,a.journal)),flush=True)

if __name__=='__main__':main()
