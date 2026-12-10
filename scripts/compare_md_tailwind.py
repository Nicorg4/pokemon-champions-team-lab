"""Compare M12 audit/cached sessions and characterize semantic differences vs M11."""
import argparse
import json
from pathlib import Path
from decision_snapshot import verify_run
from local_runtime import write_private
from md_damage_candidate import query
from md_tailwind_candidate import TailwindCandidateSession, TACTICAL_REVISION
from session_store import Journal

CONFIDENCE='names=>{const board=names.map(name=>({name}));state.rivals=board;return board.map(r=>rr23ModeProfile(r,board).tailwind);}'

def compare(bundle,projection,saved,root,timeout=150):
    if not verify_run(saved):raise ValueError('Expected verified M11 decision')
    inputs=saved['decisionRecords']['preview']['body']['inputs'];meta=inputs['metadata'];data=inputs['projectedBackup']
    if inputs['provenance'].get('sessionVariant')!='md-damage-candidate' or not saved['live']:raise ValueError('Expected completed M11 control with reveal')
    if root.exists() or 'private' not in root.resolve().parts:raise ValueError('Use new private validation directory')
    root.mkdir(parents=True,mode=0o700)
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead']
    confidence=query(bundle,projection,CONFIDENCE,meta['rivals'])
    runs=[];metrics=[]
    for audited in (True,False):
        name='audit' if audited else 'cached'
        with Journal(root/(name+'.sqlite3')) as journal,TailwindCandidateSession(journal,bundle,data,data['state']['team'],meta['rivals'],meta['season'],'M-D',projection=projection,audit_cache=audited,timeout=timeout,purpose='validation') as s:
            p=s.analyze();result=s.complete(reveal)
            if not verify_run(result) or result['metadata']!={**meta,'tacticalRevision':TACTICAL_REVISION} or s.effective!=inputs['effective']:raise RuntimeError('Unexpected candidate input/provenance')
            write_private(root/(name+'.json'),result)
            runs.append(result);metrics.append({'seconds':round(result['analyzeSeconds'],3),'names':result['generatedMechanics']['normalization']['hits'],'risk':result['cacheMetrics']['hits'],'sessionId':p['sessionId']})
    a,b=runs
    for key in ('metadata','preview','live'):
        if a[key]!=b[key]:raise RuntimeError('Audit/cached mismatch: '+key)
    for key in ('forward','risk','joint'):
        if a['generatedMechanics'][key]!=b['generatedMechanics'][key]:raise RuntimeError('Mechanics count mismatch: '+key)
    old={tuple(sorted(row['names'])):row for row in saved['preview']['rows']};new={tuple(sorted(row['names'])):row for row in b['preview']['rows']}
    if set(old)!=set(new) or len(new)!=15:raise RuntimeError('Candidate set mismatch')
    differences=[abs(new[k]['score']-old[k]['score']) for k in new]
    eligible=any(c>=.35 for c in confidence)
    if not eligible and (b['preview']!=saved['preview'] or b['live']!=saved['live']):raise RuntimeError('Unexpected change in no eligible setter control')
    return {'status':'STRUCTURAL_PASS','eligibleTailwind':eligible,'confidence':confidence,'rows':len(new),'rowsChanged':sum(new[k]!=old[k] for k in new),'scoreChanges':sum(d>1e-10 for d in differences),'maxScoreDelta':max(differences),'topBringUnchanged':b['preview']['rows'][0]['names']==saved['preview']['rows'][0]['names'],'topLeadUnchanged':b['preview']['rows'][0]['lead']==saved['preview']['rows'][0]['lead'],'liveUnchanged':b['live']==saved['live'],'audit':metrics[0],'cached':metrics[1]}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);p.add_argument('control',type=Path);p.add_argument('root',type=Path);p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    print(json.dumps(compare(json.loads(a.bundle.read_text()),a.projection,json.loads(a.control.read_text()),a.root,a.timeout)),flush=True)

if __name__=='__main__':main()
