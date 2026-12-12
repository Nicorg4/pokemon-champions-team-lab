"""Combined diagnostic: bounded pure-string memo plus field-scoped tactical memo."""
import argparse
import json
from pathlib import Path
from build_node_bundle import verify_bundle
from decision_snapshot import verify_run
from generate_opponent_analysis import replace_once
from local_runtime import REVEAL, load_modules
from node_runtime import Worker, WORKER, EFFECTIVE
from probe_scoped_risk_cache import adapter

NORMALIZATION_MEMO = r'''
const normalizedNameMemo=new Map();
const normalizationMetrics={calls:0,hits:0,misses:0,bypassed:0,recomputedHits:0};
window.runtimeNormalizationMetrics=normalizationMetrics;
function normalizePokemonName(value){
 normalizationMetrics.calls++;
 if(typeof value!=='string'||value.length>256){normalizationMetrics.bypassed++;return uncachedNormalizePokemonName(value)}
 const previous=normalizedNameMemo.get(value);
 if(previous!==undefined){normalizationMetrics.hits++;if(NORMALIZATION_AUDIT){normalizationMetrics.recomputedHits++;const fresh=uncachedNormalizePokemonName(value);if(!Object.is(previous,fresh))throw Error('Normalization cache hit mismatch');return fresh}return previous}
 const result=uncachedNormalizePokemonName(value);
 if(normalizedNameMemo.size<8192){normalizedNameMemo.set(value,result);normalizationMetrics.misses++}else normalizationMetrics.bypassed++;
 return result;
}
'''


def kernel_with_memo(kernel,audit):
    kernel=replace_once(kernel,'function normalizePokemonName(value){','function uncachedNormalizePokemonName(value){')
    return replace_once(kernel,'const OWN_NICKNAMES={',NORMALIZATION_MEMO.replace('NORMALIZATION_AUDIT','true' if audit else 'false')+'\nconst OWN_NICKNAMES={')


def run(bundle,saved,audit,timeout):
    if not verify_run(saved) or saved.get('mode')!='node-compatibility-bridge' or saved['referenceSha256']!=bundle['referenceSha256']:
        raise ValueError('Expected matching verified M6 record')
    inputs=saved['decisionRecords']['preview']['body']['inputs'];meta=inputs['metadata'];data=inputs['projectedBackup']
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    mechanics,install,preview,setup=adapter(bundle,audit)
    install=replace_once(install,'window.runtimeMechanicsCounts=counts;','counts.normalization=window.runtimeNormalizationMetrics;window.runtimeMechanicsCounts=counts;')
    initial={'phase':'init','kernel':kernel_with_memo(bundle['kernel'],audit),'projectedBackup':data,'mechanics':mechanics,'install':install,'setup':setup,'preview':preview,'effective':EFFECTIVE,'revealCode':REVEAL,'config':{'team':data['state']['team'],'rivals':meta['rivals'],'season':meta['season'],'modular':True,'source':load_modules()}}
    with Worker(['node',str(WORKER)],timeout) as worker:
        worker.send(initial);actual=worker.receive('input')
        if actual!={'metadata':meta,'effective':inputs['effective']}:raise RuntimeError('Input mismatch')
        worker.send({'phase':'analyze'});analyzed=worker.receive('preview')
        worker.send({'phase':'reveal','names':reveal} if reveal is not None else {'phase':'finish'})
        complete=worker.receive('complete');worker.finish()
    counts=complete['generatedMechanics'];risk=counts.pop('riskCache');names=counts.pop('normalization')
    if analyzed['preview']!=saved['preview'] or complete['live']!=saved['live'] or counts!=saved['generatedMechanics']:raise RuntimeError('Output mismatch')
    for metrics in (risk,names):
        if not metrics['hits'] or metrics['calls']!=metrics['hits']+metrics['misses']+metrics['bypassed'] or metrics['recomputedHits']!=(metrics['hits'] if audit else 0):raise RuntimeError('Incomplete cache exercise')
    return {'mode':'combined-audit' if audit else 'combined-cached','rows':len(analyzed['preview']['rows']),'seconds':round(analyzed['analyzeSeconds'],3),'normalization':names,'risk':risk}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('record',type=Path);p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    bundle=verify_bundle(json.loads(a.bundle.read_text()));saved=json.loads(a.record.read_text())
    for audit in (True,False):print(json.dumps(run(bundle,saved,audit,a.timeout)),flush=True)

if __name__=='__main__':main()
