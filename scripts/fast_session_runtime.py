"""Explicit opt-in combined-cache candidate for the local interactive session."""
import argparse
import json
import select
import sys
from pathlib import Path
from build_node_bundle import sha, verify_bundle
from generate_opponent_analysis import replace_once
from local_runtime import REVEAL
from node_runtime import EFFECTIVE
from probe_normalization_cache import kernel_with_memo
from probe_scoped_risk_cache import adapter
from session_runtime import DecisionSession
from session_store import Journal


def guarded_install(install,audit):
    guard="""Object.defineProperty(counts,'normalization',{enumerable:true,get(){const m=window.runtimeNormalizationMetrics;if(!m||!m.hits||m.calls!==m.hits+m.misses+m.bypassed||m.recomputedHits!==(AUDIT?m.hits:0))throw Error('Normalization accounting mismatch');return m}});window.runtimeMechanicsCounts=counts;"""
    return replace_once(install,'window.runtimeMechanicsCounts=counts;',guard.replace('AUDIT','true' if audit else 'false'))


class FastDecisionSession(DecisionSession):
    """Candidate only. Audit is default; cached execution requires explicit opt-in."""
    def __init__(self,journal,bundle,data,team,rivals,season,regulation,*,audit=True,node='node',timeout=120,idle_timeout=120,purpose='decision'):
        bundle=verify_bundle(bundle)
        if not isinstance(audit,bool):raise ValueError('Explicit boolean audit mode required')
        super().__init__(journal,bundle,data,team,rivals,season,regulation,node=node,timeout=timeout,idle_timeout=idle_timeout,cache='audit' if audit else 'cached',purpose=purpose)
        mechanics,install,preview,setup=adapter(bundle,audit);install=guarded_install(install,audit);kernel=kernel_with_memo(bundle['kernel'],audit)
        self.initial.update(kernel=kernel,mechanics=mechanics,install=install,setup=setup,preview=preview)
        self.provenance.update(kernelSha256=sha(kernel),mechanicsSha256=sha(mechanics['source']),adapterSha256=sha(install),bridgeSha256=sha(setup+preview+REVEAL+EFFECTIVE),cacheMode='combined-audit' if audit else 'combined-cached',sessionVariant='combined-cache-candidate',candidateRunnerSha256=sha(Path(__file__).read_text()))


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('backup',type=Path);p.add_argument('journal',type=Path);p.add_argument('--team',required=True);p.add_argument('--season',required=True);p.add_argument('--regulation',required=True);p.add_argument('--rivals',nargs=6,required=True);p.add_argument('--cached',action='store_true',help='Opt in to experimental memo reuse without per-hit recomputation');p.add_argument('--timeout',type=float,default=120);p.add_argument('--idle-timeout',type=float,default=120);a=p.parse_args()
    with Journal(a.journal) as journal, FastDecisionSession(journal,json.loads(a.bundle.read_text()),json.loads(a.backup.read_text()),a.team,a.rivals,a.season,a.regulation,audit=not a.cached,timeout=a.timeout,idle_timeout=a.idle_timeout) as session:
        preview=session.analyze();top=preview['preview']['rows'][0]
        print(json.dumps({'experimental':True,'cacheMode':session.provenance['cacheMode'],'sessionId':preview['sessionId'],'top':{k:top[k] for k in ('names','lead','turn','turnAlternative','megaPlan')},'rivals':preview['metadata']['rivals']},ensure_ascii=False),flush=True)
        print('Enter two rival indices (1–6, space separated), or press Enter to finish:',flush=True)
        if not select.select([sys.stdin],[],[],session.worker.remaining())[0]:raise TimeoutError('Reveal input deadline')
        line=sys.stdin.readline()
        if line=='':raise EOFError('Input closed without a decision')
        indices=line.split();reveal=None
        if indices:
            if len(indices)!=2 or any(i not in ('1','2','3','4','5','6') for i in indices):raise ValueError('Expected two indices')
            reveal=[preview['metadata']['rivals'][int(i)-1] for i in indices]
        result=session.complete(reveal)
        print(json.dumps({'status':'PASS','experimental':True,'sessionId':preview['sessionId'],'seconds':round(result['analyzeSeconds'],3),'live':result['live']},ensure_ascii=False),flush=True)

if __name__=='__main__':main()
