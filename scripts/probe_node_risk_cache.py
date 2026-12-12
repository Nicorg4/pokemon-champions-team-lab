#!/usr/bin/env python3
"""Local audited cache experiment, not a production bundle or gameplay fix."""
import argparse
import json
from pathlib import Path
from build_node_bundle import verify_bundle
from decision_snapshot import verify_run
from generate_opponent_analysis import replace_once
from generate_forward_mechanics import FORWARD_PORTS, RISK_PORTS
from local_runtime import SETUP, PREVIEW, REVEAL, load_modules
from node_runtime import Worker, WORKER, EFFECTIVE
from runtime_mechanics import INSTALL

MEMO = r'''
const riskCacheMetrics={calls:0,hits:0,misses:0,bypassed:0,recomputedHits:0,helperMs:0};
const contextMemo=new WeakMap();
function rr24ActionEraseBeforeActRisk(action,board=[]){
  riskCacheMetrics.calls++;
  const context=readOpeningContext();
  const compute=()=>{const start=performance.now();try{return uncachedEraseRisk(action,board)}finally{riskCacheMetrics.helperMs+=performance.now()-start}};
  if(!context||!action||!Array.isArray(board)){riskCacheMetrics.bypassed++;return compute()}
  let boards=contextMemo.get(context);if(!boards){boards=new WeakMap();contextMemo.set(context,boards)}
  let actions=boards.get(board);if(!actions){actions=new WeakMap();boards.set(board,actions)}
  if(actions.has(action)){
    riskCacheMetrics.hits++;const prior=actions.get(action);
    if(CACHE_AUDIT){riskCacheMetrics.recomputedHits++;const fresh=compute();if(!Object.is(prior,fresh))throw Error('Risk cache hit mismatch');return fresh}
    return prior;
  }
  riskCacheMetrics.misses++;const value=compute();actions.set(action,value);return value;
}
'''


def prepare(bundle, audit):
    source = bundle['mechanics'].replace('export function ', 'function ')
    source = replace_once(source, 'const {' + RISK_PORTS + '}', 'const {' + RISK_PORTS + ',readOpeningContext}')
    source = replace_once(source, 'function rr24ActionEraseBeforeActRisk(action,board=[]){', 'function uncachedEraseRisk(action,board=[]){')
    source = replace_once(source, 'function rr23ScenarioModeRisk(', MEMO.replace('CACHE_AUDIT', 'true' if audit else 'false') + '\nfunction rr23ScenarioModeRisk(')
    source = replace_once(source, 'return {rr24ActionEraseBeforeActRisk,rr23ScenarioModeRisk,rr25JointTurnAdjustment};', 'return {rr24ActionEraseBeforeActRisk,rr23ScenarioModeRisk,rr25JointTurnAdjustment,riskCacheMetrics};')
    install = replace_once(INSTALL, 'const readSpeedSimulation=', 'const readOpeningContext=()=>openingContext;const readSpeedSimulation=')
    install = replace_once(install, 'const counts={forward:0,risk:0,joint:0};', 'const counts={forward:0,risk:0,joint:0,riskCache:risk.riskCacheMetrics};')
    return {'source': source, 'forwardPorts': FORWARD_PORTS, 'riskPorts': RISK_PORTS + ',readOpeningContext'}, install


def run(bundle, saved, audit, node, timeout):
    if not verify_run(saved) or saved.get('mode') != 'node-compatibility-bridge' or saved['referenceSha256'] != bundle['referenceSha256']:
        raise ValueError('Expected matching verified Node record')
    inputs = saved['decisionRecords']['preview']['body']['inputs']; metadata = inputs['metadata']; data = inputs['projectedBackup']
    reveal = saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    mechanics, install = prepare(bundle, audit)
    initial = {'phase': 'init', 'kernel': bundle['kernel'], 'projectedBackup': data, 'mechanics': mechanics,
               'install': install, 'setup': SETUP, 'preview': PREVIEW, 'effective': EFFECTIVE, 'revealCode': REVEAL,
               'config': {'team': data['state']['team'], 'rivals': metadata['rivals'], 'season': metadata['season'], 'modular': True, 'source': load_modules()}}
    with Worker([node, str(WORKER)], timeout) as worker:
        worker.send(initial); actual = worker.receive('input')
        if actual != {'metadata': metadata, 'effective': inputs['effective']}:raise RuntimeError('Input mismatch')
        worker.send({'phase': 'analyze'}); analyzed = worker.receive('preview')
        worker.send({'phase': 'reveal', 'names': reveal} if reveal is not None else {'phase': 'finish'})
        complete = worker.receive('complete'); worker.finish()
    counts = complete['generatedMechanics']; metrics = counts.pop('riskCache')
    if analyzed['preview'] != saved['preview'] or complete['live'] != saved['live'] or counts != saved['generatedMechanics']:
        raise RuntimeError('Recommendation or call-count mismatch')
    if not metrics['hits'] or metrics['calls'] != metrics['hits'] + metrics['misses'] + metrics['bypassed']:
        raise RuntimeError('Incomplete cache exercise')
    if metrics['recomputedHits'] != (metrics['hits'] if audit else 0):
        raise RuntimeError('Cache verification mismatch')
    return {'mode': 'audit' if audit else 'cached', 'rows': len(analyzed['preview']['rows']), 'seconds': analyzed['analyzeSeconds'], **metrics}


def main():
    p = argparse.ArgumentParser(description=__doc__); p.add_argument('bundle', type=Path); p.add_argument('record', type=Path); p.add_argument('--node', default='node'); p.add_argument('--timeout', type=float, default=120); a=p.parse_args()
    bundle=verify_bundle(json.loads(a.bundle.read_text(encoding='utf-8'))); saved=json.loads(a.record.read_text(encoding='utf-8'))
    # Sequential in one process; audit recomputes every hit, cached skips those calls.
    for audit in (True, False): print(json.dumps(run(bundle,saved,audit,a.node,a.timeout)),flush=True)


if __name__ == '__main__':
    main()
