"""Re-execute a journaled decision into a separate, non-learning validation journal."""
import argparse
import json
from pathlib import Path
from decision_snapshot import verify_run
from session_runtime import DecisionSession
from session_store import Journal


def replay(bundle, original_path, session_id, replay_path, timeout=150):
    if Path(replay_path).exists(): raise ValueError('Replay requires a new journal')
    with Journal(original_path) as original:
        entry=original.read(session_id)
    if not entry['preview'] or not entry['complete'] or entry['abandoned']:
        raise ValueError('Expected completed session')
    saved=entry['complete']['payload'];first=entry['preview']['payload']
    if not verify_run(saved) or saved['decisionRecords']['preview']!=first['record'] or saved['preview']!=first['preview']:
        raise ValueError('Invalid stored decision')
    inputs=first['record']['body']['inputs'];data=inputs['projectedBackup'];meta=inputs['metadata'];provenance=inputs['provenance']
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    variant=provenance.get('sessionVariant')
    if variant=='combined-cache-candidate':
        from fast_session_runtime import FastDecisionSession
        if provenance['cacheMode'] not in ('combined-audit','combined-cached'):raise ValueError('Invalid combined cache mode')
        session_class=FastDecisionSession;options={'audit':provenance['cacheMode']=='combined-audit'}
    elif variant is None:
        session_class=DecisionSession;options={'cache':provenance['cacheMode']}
    else:raise ValueError('Unknown session variant')
    with Journal(replay_path) as journal, session_class(journal,bundle,data,data['state']['team'],meta['rivals'],meta['season'],first['regulation'],timeout=timeout,purpose='replay',**options) as session:
        if session.provenance!=provenance:raise ValueError('Source/runtime provenance mismatch')
        p=session.analyze()
        if session.record['body']['inputs']!=inputs or p['preview']!=saved['preview']:raise RuntimeError('Preview input/output mismatch')
        actual=session.complete(reveal)
        for key in ('metadata','preview','live','generatedMechanics'):
            if actual[key]!=saved[key]:raise RuntimeError('Replay mismatch: '+key)
        if actual['cacheMetrics'] is not None:
            strip=lambda x:{k:v for k,v in x.items() if k!='helperMs'}
            if strip(actual['cacheMetrics'])!=strip(saved['cacheMetrics']):raise RuntimeError('Replay cache counts mismatch')
        return {'status':'PASS','rows':len(actual['preview']['rows']),'live':actual['live'] is not None,'seconds':round(actual['analyzeSeconds'],3),'sessionId':p['sessionId']}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('journal',type=Path);p.add_argument('session');p.add_argument('replay_journal',type=Path);p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    print(json.dumps(replay(json.loads(a.bundle.read_text()),a.journal,a.session,a.replay_journal,a.timeout)),flush=True)

if __name__=='__main__':main()
