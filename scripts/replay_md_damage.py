"""Reproduce an M11 decision into a new validation-only journal."""
import argparse
import json
from pathlib import Path
from decision_snapshot import verify_run
from md_damage_candidate import DamageCandidateSession
from session_store import Journal


def replay(bundle,projection,original,sid,destination,timeout=150):
    if Path(destination).exists():raise ValueError('Replay requires a new journal')
    with Journal(original) as j:entry=j.read(sid)
    if not entry['preview'] or not entry['complete'] or entry['abandoned']:raise ValueError('Expected completed session')
    p=entry['preview']['payload'];saved=entry['complete']['payload'];inputs=p['record']['body']['inputs'];provenance=inputs['provenance'];meta=inputs['metadata'];data=inputs['projectedBackup']
    if not verify_run(saved) or saved['decisionRecords']['preview']!=p['record'] or saved['preview']!=p['preview']:raise ValueError('Invalid stored decision')
    if provenance.get('sessionVariant')!='md-damage-candidate' or provenance.get('cacheMode') not in ('combined-audit','combined-cached'):raise ValueError('Expected M11 candidate record')
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    with Journal(destination) as j,DamageCandidateSession(j,bundle,data,data['state']['team'],meta['rivals'],meta['season'],p['regulation'],projection=projection,audit_cache=provenance['cacheMode']=='combined-audit',timeout=timeout,purpose='replay') as s:
        if s.provenance!=provenance:raise ValueError('Source/runtime provenance mismatch')
        s.analyze()
        if s.record['body']['inputs']!=inputs or s.preview!=saved['preview']:raise RuntimeError('Preview input/output mismatch')
        actual=s.complete(reveal)
        for key in ('metadata','preview','live','generatedMechanics'):
            if actual[key]!=saved[key]:raise RuntimeError('Replay mismatch: '+key)
        strip=lambda x:{k:v for k,v in x.items() if k!='helperMs'}
        if strip(actual['cacheMetrics'])!=strip(saved['cacheMetrics']):raise RuntimeError('Replay cache counts mismatch')
        return {'status':'PASS','rows':len(actual['preview']['rows']),'live':actual['live'] is not None,'seconds':round(actual['analyzeSeconds'],3)}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for key in ('bundle','projection','original'):p.add_argument(key,type=Path)
    p.add_argument('session');p.add_argument('destination',type=Path);a=p.parse_args()
    print(json.dumps(replay(json.loads(a.bundle.read_text()),a.projection,a.original,a.session,a.destination)),flush=True)

if __name__=='__main__':main()
