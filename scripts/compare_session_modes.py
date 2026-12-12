"""Compare the local session adapter against an existing M6 record in a NEW journal."""
import argparse
import json
from pathlib import Path
from decision_snapshot import verify_run
from session_runtime import DecisionSession
from session_store import Journal


def compare(bundle, saved, journal_path, modes=('off','audit','cached'), timeout=150):
    if not verify_run(saved) or saved.get('mode') != 'node-compatibility-bridge' or bundle.get('referenceSha256')!=saved['referenceSha256']:
        raise ValueError('Expected matching verified M6 record')
    if Path(journal_path).exists(): raise ValueError('Use a new validation journal')
    inputs=saved['decisionRecords']['preview']['body']['inputs'];meta=inputs['metadata'];data=inputs['projectedBackup']
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    for mode in modes:
        with Journal(journal_path) as journal, DecisionSession(journal,bundle,data,data['state']['team'],meta['rivals'],meta['season'],'validation-label',cache=mode,timeout=timeout,purpose='validation') as session:
            p=session.analyze();sid=p['sessionId'];stored=journal.read(sid)
            if p['preview']!=saved['preview'] or p['metadata']!=meta or stored['complete'] is not None or session.effective!=inputs['effective'] or session.projected!=data:
                raise RuntimeError('Preview or effective input mismatch')
            p['preview']['rows'][0]['score']=-123 # verify detached result
            try:session.complete([meta['rivals'][0]]*2)
            except ValueError:pass
            else:raise RuntimeError('Invalid reveal accepted')
            result=session.complete(reveal)
            for key in ('metadata','preview','live','generatedMechanics'):
                if result[key]!=saved[key]:raise RuntimeError('Output mismatch: '+key)
            if not verify_run(result):raise RuntimeError('Record integrity mismatch')
        with Journal(journal_path) as reopened:
            if reopened.read(sid)['complete']['payload']!=result:raise RuntimeError('Persistence mismatch')
        yield {'cache':mode,'rows':len(result['preview']['rows']),'seconds':round(result['analyzeSeconds'],3),'live':result['live'] is not None,'metrics':result['cacheMetrics']}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('record',type=Path);p.add_argument('journal',type=Path);p.add_argument('--modes',nargs='+',choices=('off','audit','cached'),default=('off','audit','cached'));p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    for report in compare(json.loads(a.bundle.read_text()),json.loads(a.record.read_text()),a.journal,a.modes,a.timeout):print(json.dumps(report),flush=True)

if __name__=='__main__':main()
