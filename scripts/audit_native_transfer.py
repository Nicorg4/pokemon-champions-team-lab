"""Local offline study; original native evidence pack and catalog untouched."""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path
from native_catalog import load_catalog
from native_journal import NativeJournal
from trial_restore import MAX_PACK,PACK_FIELDS,unique,fail_constant,timestamp,hexdigest,restore_session
from native_learning_transfer import evaluate,MAX_RECORDS

ROOT=Path(__file__).resolve().parents[1]

def project(catalog,sha,records):
    # Send only decision-time inputs, never labels or reveals to projection.
    payload=[{'id':e['preview']['session'],'input':e['preview']['body']['input']} for e,_ in records]
    raw=json.dumps(payload,ensure_ascii=False,allow_nan=False).encode()
    if len(raw)>32*1024*1024:raise ValueError('Projection input bound exceeded')
    result=subprocess.run(['node',str(ROOT/'scripts/project_learning_contexts.mjs'),str(catalog),sha],
                          input=raw,capture_output=True,timeout=180)
    if result.returncode:raise ValueError('Local catalog projection failed')
    if len(result.stdout)>128*1024*1024:raise ValueError('Projection output bound exceeded')
    report=json.loads(result.stdout,object_pairs_hook=unique,parse_constant=fail_constant)
    rows=report.get('rows')
    if report.get('scope')!='learning-context-projection-batch-v1' or not isinstance(rows,list) or [r.get('id') for r in rows]!=[r['id'] for r in payload]:
        raise ValueError('Invalid projection response')
    features={};excluded={}
    for row in rows:
        if set(row)=={'id','features'} and row['features'].get('scope')=='learning-context-features-v1':
            features[row['id']]=row['features']
        elif set(row)=={'id','error'} and row['error'] in ('catalog-mismatch','unprojectable-context'):
            reason=row['error'];excluded[reason]=excluded.get(reason,0)+1
        else:raise ValueError('Invalid projection row')
    return features,excluded

def audit_pack(source,catalog,limit=200):
    with Path(source).open('rb') as f:raw=f.read(MAX_PACK+1)
    if len(raw)>MAX_PACK:raise ValueError('Evidence pack too large')
    pack=json.loads(raw,object_pairs_hook=unique,parse_constant=fail_constant)
    if not isinstance(pack,dict) or set(pack)!=PACK_FIELDS or pack['format']!='team-lab-trial-evidence-v1' or pack['learningActive'] is not False:
        raise ValueError('Expected native Trial evidence pack')
    sha=hexdigest(pack['currentCatalogSha256']);as_of=timestamp(pack['exportedAt'])
    if not isinstance(pack['sessions'],list) or len(pack['sessions'])>MAX_RECORDS or not isinstance(pack['draftRevisions'],list):
        raise ValueError('Invalid or oversized evidence collections')
    load_catalog(Path(catalog),sha)
    with tempfile.TemporaryDirectory(prefix='team-lab-transfer-') as d:
        j=NativeJournal(Path(d)/'private'/'study.sqlite3',sha)
        try:
            with j.db:
                for row in pack['sessions']:restore_session(j,row)
            records=[]
            for row in pack['sessions']:
                sid=row['events']['preview']['session'];events=j.read(sid)
                if 'feedback' in events and events['feedback']['availableAt']<as_of:
                    records.append((events,j._register_read(sid,events)))
            features,excluded=project(catalog,sha,records)
            result=evaluate(records,features,as_of,limit)
            return {**result,'projectionExcluded':excluded,'sessionHashChainsVerified':True,
                    'catalogFingerprintVerified':True,'sourceBackupMatched':False,'draftRevisionsVerified':False,
                    'authenticityVerified':False,'semanticReplayVerified':False}
        finally:j.close()

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('evidence_pack',type=Path)
    p.add_argument('catalog',type=Path);p.add_argument('--limit',type=int,default=200);a=p.parse_args()
    print(json.dumps(audit_pack(a.evidence_pack,a.catalog,a.limit),ensure_ascii=False,indent=2,allow_nan=False))
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,RuntimeError,subprocess.SubprocessError) as e:raise SystemExit('Transfer study: '+str(e))
