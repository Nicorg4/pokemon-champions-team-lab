"""Separate diagnostic: restrict risk memo to one explicit withField invocation."""
import argparse
import json
from pathlib import Path
from build_node_bundle import verify_bundle
from decision_snapshot import verify_run
from generate_opponent_analysis import replace_once
from local_runtime import SETUP, REVEAL, load_modules
from node_runtime import Worker, WORKER, EFFECTIVE
from session_runtime import cache_adapter

ORIGINAL_FIELD = 'const withField=(field,fn)=>{const prior=openingContext;openingContext=field;try{return fn()}finally{openingContext=prior}};'
SCOPED_FIELD = 'const withField=(field,fn)=>{const prior=openingContext,previousScope=window.runtimeRiskScope;openingContext=field;window.runtimeRiskScope={field};try{return fn()}finally{openingContext=prior;window.runtimeRiskScope=previousScope}};'
SCOPE_READER = '()=>{const s=window.runtimeRiskScope;return !window.runtimePreviewComplete&&openingContext&&s?.field===openingContext?s:null}'


def adapter(bundle, audit):
    mechanics, install, preview = cache_adapter(bundle,'audit' if audit else 'cached')
    install = replace_once(install,'()=>window.runtimePreviewComplete?null:openingContext',SCOPE_READER)
    setup = replace_once(SETUP,ORIGINAL_FIELD,SCOPED_FIELD)
    return mechanics,install,preview,setup


def run(bundle,saved,audit,timeout):
    if not verify_run(saved) or saved.get('mode')!='node-compatibility-bridge' or saved['referenceSha256']!=bundle['referenceSha256']:
        raise ValueError('Expected matching verified M6 record')
    inputs=saved['decisionRecords']['preview']['body']['inputs'];meta=inputs['metadata'];data=inputs['projectedBackup']
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    mechanics,install,preview,setup=adapter(bundle,audit)
    initial={'phase':'init','kernel':bundle['kernel'],'projectedBackup':data,'mechanics':mechanics,'install':install,'setup':setup,'preview':preview,'effective':EFFECTIVE,'revealCode':REVEAL,'config':{'team':data['state']['team'],'rivals':meta['rivals'],'season':meta['season'],'modular':True,'source':load_modules()}}
    with Worker(['node',str(WORKER)],timeout) as worker:
        worker.send(initial);actual=worker.receive('input')
        if actual!={'metadata':meta,'effective':inputs['effective']}:raise RuntimeError('Input mismatch')
        worker.send({'phase':'analyze'});analyzed=worker.receive('preview')
        worker.send({'phase':'reveal','names':reveal} if reveal is not None else {'phase':'finish'})
        complete=worker.receive('complete');worker.finish()
    counts=complete['generatedMechanics'];metrics=counts.pop('riskCache')
    if analyzed['preview']!=saved['preview'] or complete['live']!=saved['live'] or counts!=saved['generatedMechanics']:raise RuntimeError('Output mismatch')
    if not metrics['hits'] or metrics['calls']!=metrics['hits']+metrics['misses']+metrics['bypassed'] or metrics['recomputedHits']!=(metrics['hits'] if audit else 0):raise RuntimeError('Incomplete cache validation')
    return {'mode':'scoped-audit' if audit else 'scoped-cached','rows':len(analyzed['preview']['rows']),'seconds':round(analyzed['analyzeSeconds'],3),**metrics}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('record',type=Path);p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    bundle=verify_bundle(json.loads(a.bundle.read_text()));saved=json.loads(a.record.read_text())
    for audit in (True,False):print(json.dumps(run(bundle,saved,audit,a.timeout)),flush=True)

if __name__=='__main__':main()
