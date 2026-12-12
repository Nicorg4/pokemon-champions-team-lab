"""Chronological diagnostic of native Learning evidence, never a ranking policy.

Reads an exported native evidence pack into a disposable private journal using
the existing hash/body/phase verifier. No private input is modified or uploaded.
Only aggregate counts and held-out descriptive prediction diagnostics are printed.
"""
import argparse
import json
import tempfile
from pathlib import Path
from math import log
from native_journal import NativeJournal
from native_learning import same_bring,same_lead,plan_identity,MIN_BINARY
from native_register import feedback_observation_quality
from trial_restore import (MAX_PACK,PACK_FIELDS,unique,fail_constant,timestamp,hexdigest,restore_session)

MAX_TARGETS=1000
DIMENSIONS=('selection','lead','tactical')

def accumulator():
    return {'eligible':0,'scored':0,'priorStates':{},'excluded':{},'priorTruncated':0,
            'priorSampleTotal':0,'observedYes':0,'predictedTotal':0.,'brierSum':0.,'logLossSum':0.}

def bump(d,k):d[k]=d.get(k,0)+1

def observe(out,evidence,actual,quality,eligible_reason=None,*,truncated=False):
    if eligible_reason is not None:bump(out['excluded'],eligible_reason);return
    if actual not in ('yes','no'):bump(out['excluded'],'nonbinary-label');return
    if quality!='confirmed':bump(out['excluded'],quality);return
    out['eligible']+=1
    if evidence is None:bump(out['priorStates'],'missing-plan');return
    bump(out['priorStates'],evidence['state'])
    if truncated:out['priorTruncated']+=1;return
    n=evidence['confirmedBinarySample']
    if n<MIN_BINARY:return
    # Fixed Beta(1,1) smoothing, an exploratory label predictor ONLY.
    # Never used to choose a plan, a team, or a probability of winning.
    p=(evidence['confirmed']['yes']+1)/(n+2)
    y=int(actual=='yes')
    out['scored']+=1;out['priorSampleTotal']+=n
    out['observedYes']+=y;out['predictedTotal']+=p
    out['brierSum']+=(p-y)**2
    out['logLossSum']-=log(p if y else 1-p)

def finalize(out):
    n=out['scored']
    result={k:v for k,v in out.items() if k not in ('priorSampleTotal','predictedTotal','brierSum','logLossSum')}
    result.update({'coverage':n/out['eligible'] if out['eligible'] else None,
        'meanPriorBinarySample':out['priorSampleTotal']/n if n else None,
        'meanPrediction':out['predictedTotal']/n if n else None,
        'observedYesRate':out['observedYes']/n if n else None,
        'brier':out['brierSum']/n if n else None,
        'logLoss':out['logLossSum']/n if n else None,
        'constantHalfBrier':.25 if n else None,'constantHalfLogLoss':log(2) if n else None})
    return result

def audit(journal,as_of,limit=200):
    timestamp(as_of)
    if type(limit) is not int or not 1<=limit<=MAX_TARGETS:raise ValueError('Target limit out of range')
    results={k:accumulator() for k in DIMENSIONS}
    cutoff_kinds={};truncated_targets=0
    with journal.lock:
        # Only finalized sessions available at the explicit evaluation cutoff.
        # Order by preview time, never by W/L or the feedback labels.
        query="""FROM native_events p JOIN native_events f ON f.session=p.session AND f.phase='feedback'
                 WHERE p.phase='preview' AND p.available_at<? AND f.available_at<?"""
        total=journal.db.execute('SELECT COUNT(*) '+query,(as_of,as_of)).fetchone()[0]
        targets=journal.db.execute('SELECT p.session '+query+' ORDER BY p.available_at DESC,p.session DESC LIMIT ?',(as_of,as_of,limit)).fetchall()
        for (sid,) in reversed(targets):
            events=journal._read(sid);p=events['preview']['body']['preview']['top'];r=events['reveal']['body'];f=events['feedback']['body']
            # Label can use the target's finalized observations as of evaluation.
            # Prediction can use only observations before the original preview.
            draft=journal._prior_register_draft(sid,events,as_of)
            quality=feedback_observation_quality(draft,r,f)
            preview=journal.learning_shadow({'id':sid,'phase':'preview'})
            live=journal.learning_shadow({'id':sid,'phase':'live'})
            bump(cutoff_kinds,preview['cutoffKind'])
            truncated_targets+=int(preview['truncated'] or live['truncated'])
            assert preview['cutoff']==live['cutoff']
            row=preview['rows'][0]
            observe(results['selection'],row['selection'],f['selection'],quality['selection'],
                    None if same_bring(p,r) else 'not-adopted',truncated=preview['truncated'])
            observe(results['lead'],row['leadEvidence'],f['lead'],quality['lead'],
                    None if same_lead(p,r) else 'not-adopted',truncated=preview['truncated'])
            plan=f['plan'];reason=None;prior=None
            if plan not in ('primary','alternative'):reason='own-or-unknown'
            elif f['adherence']!='yes':reason='adherence-'+f['adherence']
            elif plan_identity(r['read'].get('best' if plan=='primary' else 'alternative'),r) is None:reason='invalid-plan'
            else:prior=live['plans'].get(plan,{}).get('evidence')
            observe(results['tactical'],prior,f['turn'],quality['turn'],reason,truncated=live['truncated'])
    return {'scope':'native-learning-walk-forward-v1','evaluationCutoff':as_of,'finalizedTargets':total,
        'evaluatedTargets':len(targets),'targetsTruncated':len(targets)<total,'priorTruncatedTargets':truncated_targets,
        'cutoffKinds':cutoff_kinds,'dimensions':{k:finalize(v) for k,v in results.items()},
        'predictor':'fixed-beta-1-1-confirmed-binary-min-'+str(MIN_BINARY),'learningActive':False,'rankingActive':False,
        'confidenceCalibrated':False,'independentGameEvidence':False,'semanticReplayVerified':False,
        'limits':['Retrospective, selective evaluation of the adopted recommendation only; no counterfactual for unplayed actions.',
                  'Prediction uses exact prior context, target label uses finalized observations available before evaluation cutoff.',
                  'Brier/log loss are for binary corroborated worked labels, not W/L or game-win probabilities.',
                  'Fixed smoothing is an unfitted diagnostic, not a promoted model. Small or sparse samples do not establish calibration.',
                  'No legacy imports, no cross-context transfer, no private identifiers or raw logs in aggregate output.']}

def audit_pack(source,limit=200):
    with Path(source).open('rb') as f:raw=f.read(MAX_PACK+1)
    if len(raw)>MAX_PACK:raise ValueError('Evidence pack too large')
    pack=json.loads(raw,object_pairs_hook=unique,parse_constant=fail_constant)
    if not isinstance(pack,dict) or set(pack)!=PACK_FIELDS or pack['format']!='team-lab-trial-evidence-v1' or pack['learningActive'] is not False:
        raise ValueError('Expected native trial evidence pack')
    sha=hexdigest(pack['currentCatalogSha256']);as_of=timestamp(pack['exportedAt'])
    if not isinstance(pack['sessions'],list) or not isinstance(pack['draftRevisions'],list):raise ValueError('Invalid evidence collections')
    with tempfile.TemporaryDirectory(prefix='team-lab-learning-') as d:
        journal=NativeJournal(Path(d)/'private'/'audit.sqlite3',sha)
        try:
            with journal.db:
                for record in pack['sessions']:restore_session(journal,record)
            result=audit(journal,as_of,limit)
            return {**result,'sessionHashChainsVerified':True,'sourceBackupMatched':False,
                    'draftRevisionsVerified':False,'authenticityVerified':False}
        finally:journal.close()

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('evidence_pack',type=Path)
    p.add_argument('--limit',type=int,default=200);a=p.parse_args()
    print(json.dumps(audit_pack(a.evidence_pack,a.limit),ensure_ascii=False,indent=2,allow_nan=False))
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,RuntimeError) as e:raise SystemExit('Learning audit: '+str(e))
