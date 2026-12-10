"""Audit/cached parity for explicitly reconstructed current-build historical fixtures."""
import argparse
import json
from pathlib import Path
from reconstruct_regression import fixture
from session_store import Journal
from fast_session_runtime import FastDecisionSession
from decision_snapshot import verify_run


def compare(bundle,data,prefix,root,timeout):
    try:f=fixture(data,prefix)
    except ValueError:return {'status':'NOT_VERIFIED','prefix':prefix,'reason':'incomplete or non-matching explicit reveal/preview'}
    results=[];metrics=[]
    for audit in (True,False):
        with Journal(root/(prefix+('-audit' if audit else '-cached')+'.sqlite3')) as journal, FastDecisionSession(journal,bundle,data,f['team'],f['rivals'],f['season'],'historical-unverified',audit=audit,timeout=timeout,purpose='validation') as s:
            s.analyze();r=s.complete(f['reveal'])
            if not verify_run(r):raise RuntimeError('Record verification failure')
            results.append(r);metrics.append({'seconds':r['analyzeSeconds'],'risk':r['cacheMetrics']['hits'],'names':r['generatedMechanics']['normalization']['hits']})
    a,b=results
    for k in ('metadata','preview','live'):
        if a[k]!=b[k]:raise RuntimeError('Cache parity mismatch: '+k)
    for k in ('forward','risk','joint'):
        if a['generatedMechanics'][k]!=b['generatedMechanics'][k]:raise RuntimeError('Mechanics count mismatch: '+k)
    if a['decisionRecords']['preview']['body']['inputs']['effective']!=b['decisionRecords']['preview']['body']['inputs']['effective']:raise RuntimeError('Effective input mismatch')
    return {'status':'STRUCTURAL_PARITY','prefix':prefix,'rows':len(a['preview']['rows']),'audit':metrics[0],'cached':metrics[1],'exactHistoricalReplay':False}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('backup',type=Path);p.add_argument('root',type=Path);p.add_argument('--prefixes',nargs='+',required=True);p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    if a.root.exists() or 'private' not in a.root.resolve().parts:raise ValueError('Use a new private output directory')
    if len(set(a.prefixes))!=len(a.prefixes) or any(len(s)<8 or any(c not in '0123456789abcdef' for c in s) for s in a.prefixes):raise ValueError('Expected unique hex ID prefixes')
    a.root.mkdir(parents=True,mode=0o700);bundle=json.loads(a.bundle.read_text());data=json.loads(a.backup.read_text());failed=0;passed=0;skipped=0
    for prefix in a.prefixes:
        try:r=compare(bundle,data,prefix,a.root,a.timeout)
        except Exception as e:r={'status':'NOT_VERIFIED','prefix':prefix,'reason':type(e).__name__};failed+=1
        else:
            if r['status']=='STRUCTURAL_PARITY':passed+=1
            else:skipped+=1
        print(json.dumps(r),flush=True)
    print(json.dumps({'completed':passed,'skipped':skipped,'failed':failed,'exactHistoricalReplay':False}),flush=True)
    if failed or skipped:raise SystemExit(1)

if __name__=='__main__':main()
