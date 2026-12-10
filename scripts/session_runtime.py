"""Interactive local application adapter; existing M6 replay contract stays intact."""
import argparse
import json
import subprocess
import time
from pathlib import Path
from build_node_bundle import verify_bundle, sha
from decision_snapshot import capture_input, complete_record, verify_run
from generate_forward_mechanics import FORWARD_PORTS, RISK_PORTS
from local_runtime import ROOT, SETUP, PREVIEW, REVEAL, isolated_backup, load_modules
from node_runtime import Worker, WORKER, EFFECTIVE
from runtime_mechanics import INSTALL
from session_store import Journal
from probe_node_risk_cache import prepare


def cache_adapter(bundle, mode):
    if mode == 'off':
        return {'source':bundle['mechanics'].replace('export function ','function '), 'forwardPorts':FORWARD_PORTS, 'riskPorts':RISK_PORTS}, INSTALL, PREVIEW
    if mode not in ('audit','cached'): raise ValueError('Invalid cache mode')
    mechanics, install = prepare(bundle, mode=='audit')
    # No cache reads/writes after preview even if the live engine creates an opening context.
    install=install.replace('()=>openingContext;', '()=>window.runtimePreviewComplete?null:openingContext;', 1)
    if '()=>window.runtimePreviewComplete?null:openingContext;' not in install: raise RuntimeError('Unexpected cache adapter boundary')
    return mechanics, install, '()=>{const result=('+PREVIEW+')();window.runtimePreviewComplete=true;return result}'


class DecisionSession:
    """One local worker, one preview, at most one revealed lead. Use a with block."""
    def __init__(self, journal, bundle, data, team, rivals, season, regulation, *, node='node', timeout=120, idle_timeout=120, cache='off', purpose='decision'):
        bundle=verify_bundle(bundle)
        if not all(isinstance(x,str) and x.strip() for x in (season,regulation)) or len(rivals)!=6 or any(not isinstance(x,str) or not x.strip() for x in rivals):
            raise ValueError('Explicit season, regulation and six rival names required')
        if not 0<timeout<=600 or not 0<idle_timeout<=600: raise ValueError('Invalid timeout')
        if purpose not in ('decision','validation','replay'): raise ValueError('Invalid session purpose')
        self.purpose=purpose;self.journal=journal;self.timeout=timeout;self.idle_timeout=idle_timeout;self.regulation=regulation.strip();self.cache=cache
        self.bundle=bundle;self.projected=isolated_backup(data,team)
        source=load_modules();mechanics,install,preview=cache_adapter(bundle,cache)
        version=subprocess.run([node,'--version'],capture_output=True,text=True,check=True,timeout=5).stdout.strip()
        if not version.startswith('v22.'): raise ValueError('Node 22 required')
        self.provenance={'referenceSha256':bundle['referenceSha256'],'kernelSha256':sha(bundle['kernel']),'mechanicsSha256':sha(mechanics['source']), 'coordinatorsSha256':sha(source),'workerSha256':sha(WORKER.read_text()),'adapterSha256':sha(install),'runnerSha256':sha(Path(__file__).read_text()),'snapshotSha256':sha((ROOT/'scripts/decision_snapshot.py').read_text()),'bridgeSha256':sha(SETUP+preview+REVEAL+EFFECTIVE),'nodeVersion':version,'cacheMode':cache,'regulation':self.regulation}
        self.initial={'phase':'init','kernel':bundle['kernel'],'projectedBackup':self.projected,'mechanics':mechanics,'install':install,'setup':SETUP,'preview':preview,'effective':EFFECTIVE,'revealCode':REVEAL,'config':{'team':team,'rivals':rivals,'season':season.strip(),'modular':True,'source':source}}
        self.worker=Worker([node,str(WORKER)],timeout);self.state='new';self.session_id=None

    def __enter__(self):
        if self.state!='new': raise RuntimeError('Session already used')
        self.worker.__enter__();self.state='open';return self

    def analyze(self):
        if self.state!='open': raise RuntimeError('Expected new session')
        self.state='analyzing'
        self.worker.send(self.initial);initial=self.worker.receive('input')
        self.metadata=initial['metadata'];self.effective=initial['effective']
        captured=capture_input('preview',{'provenance':self.provenance,'projectedBackup':self.projected,'effective':self.effective,'metadata':self.metadata})
        self.worker.send({'phase':'analyze'});self.analyzed=self.worker.receive('preview');self.preview=self.analyzed['preview']
        self.record=complete_record(captured,self.preview)
        self.session_id=self.journal.begin(self.record,self.preview,self.regulation,self.purpose)
        self.state='preview';self.worker.deadline=time.monotonic()+self.idle_timeout
        # Return detached output. Caller mutation cannot rewrite stored decisions.
        return json.loads(json.dumps({'sessionId':self.session_id,'metadata':self.metadata,'preview':self.preview,'analyzeSeconds':self.analyzed['analyzeSeconds']}))

    def complete(self, reveal=None):
        if self.state!='preview': raise RuntimeError('Expected completed preview')
        self.worker.remaining()
        if reveal is not None:
            # Application passes resolved preview names, not a fuzzy alias.
            if len(reveal)!=2 or len(set(reveal))!=2 or any(n not in self.metadata['rivals'] for n in reveal): raise ValueError('Reveal must be two distinct preview identities')
        self.state='completing';self.worker.deadline=time.monotonic()+self.timeout
        captured=capture_input('reveal',{'requestedLead':reveal},self.record['sha256']) if reveal is not None else None
        self.worker.send({'phase':'reveal','names':reveal} if reveal is not None else {'phase':'finish'})
        done=self.worker.receive('complete');self.worker.finish()
        counts=done['generatedMechanics'];live=done['live'];metrics=counts.pop('riskCache',None)
        if any(counts.get(k,0)<=0 for k in ('forward','risk','joint')): raise RuntimeError('Mechanics not exercised')
        if self.cache!='off':
            if not metrics or metrics['calls']!=metrics['hits']+metrics['misses']+metrics['bypassed'] or metrics['recomputedHits']!=(metrics['hits'] if self.cache=='audit' else 0): raise RuntimeError('Cache accounting mismatch')
        result={'referenceSha256':self.bundle['referenceSha256'],'mode':'node-session-bridge','scope':'isolated-build-config-no-history; identity not legality','metadata':self.metadata,'analyzeSeconds':self.analyzed['analyzeSeconds'],'preview':self.preview,'live':live,'generatedMechanics':counts,'cacheMetrics':metrics,'decisionRecords':{'preview':self.record,'reveal':complete_record(captured,live) if captured else None}}
        if not verify_run(result): raise RuntimeError('Record verification failure')
        self.journal.complete(self.session_id,result);self.state='complete'
        return result

    def __exit__(self,*exc):
        try:
            if self.session_id and self.state!='complete': self.journal.abandon(self.session_id)
        finally:
            self.worker.__exit__(*exc);self.state='closed'


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('backup',type=Path);p.add_argument('journal',type=Path);p.add_argument('--team',required=True);p.add_argument('--season',required=True);p.add_argument('--regulation',required=True);p.add_argument('--rivals',nargs=6,required=True);p.add_argument('--cache',choices=('off','audit','cached'),default='off');p.add_argument('--timeout',type=float,default=120);p.add_argument('--idle-timeout',type=float,default=120);a=p.parse_args()
    # Local CLI displays preview before reading the lead; no HTTP/server exposure.
    with Journal(a.journal) as journal, DecisionSession(journal,json.loads(a.bundle.read_text()),json.loads(a.backup.read_text()),a.team,a.rivals,a.season,a.regulation,timeout=a.timeout,idle_timeout=a.idle_timeout,cache=a.cache) as session:
        preview=session.analyze();top=preview['preview']['rows'][0]
        print(json.dumps({'sessionId':preview['sessionId'],'top':{k:top[k] for k in ('names','lead','turn','turnAlternative','megaPlan')},'rivals':preview['metadata']['rivals']},ensure_ascii=False),flush=True)
        print('Enter two rival indices (1–6, space separated), or press Enter to finish:',flush=True)
        # POSIX terminal/stdin timeout; API callers must also respect idle deadline.
        import select,sys
        if not select.select([sys.stdin],[],[],session.worker.remaining())[0]: raise TimeoutError('Reveal input deadline')
        line=sys.stdin.readline()
        if line=='': raise EOFError('Input closed without a decision')
        indices=line.split();reveal=None
        if indices:
            if len(indices)!=2 or any(i not in ('1','2','3','4','5','6') for i in indices): raise ValueError('Expected two indices')
            reveal=[preview['metadata']['rivals'][int(i)-1] for i in indices]
        result=session.complete(reveal)
        print(json.dumps({'status':'PASS','sessionId':preview['sessionId'],'live':result['live']},ensure_ascii=False),flush=True)


if __name__=='__main__':main()
