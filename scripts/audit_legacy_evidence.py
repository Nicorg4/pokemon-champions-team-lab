"""Read-only structural review of legacy decision evidence.
No exact historical builds are reconstructed from today's team.
No post-reveal field is used as preview input. No training or export of logs.
"""
import argparse
import json
from collections import Counter
from pathlib import Path

def names(xs,n):
    if not isinstance(xs,list) or len(xs)!=n:return None
    out=[]
    for x in xs:
        if isinstance(x,dict):x=x.get('name')
        if not isinstance(x,str) or not x.strip():return None
        out.append(' '.join(x.casefold().split()))
    return frozenset(out) if len(set(out))==n else None

def labels(logs,key):
    return dict(Counter(str(l.get(key) or 'Sin registrar') for l in logs))

def snapshot_witness(log):
    """Structural I5b rr23CandidateSnapshot top-five control, not a replay.

    Candidate turn text and selected live turn text are different phases.
    A chosen rank outside retained top five is not evidence of corruption.
    """
    rows=log.get('candidateSnapshot')
    counts=Counter()
    if not isinstance(rows,list) or not rows:return counts
    counts['records']=1;counts['rows']=len(rows)
    valid=[]
    for row in rows:
        if not isinstance(row,dict) or row.get('schema')!=1 or type(row.get('rank')) is not int or not 1<=row['rank']<=15:continue
        bring=names(row.get('names'),4);lead=names(row.get('lead'),2)
        if bring and lead and lead<=bring:valid.append(row)
    counts['wellFormedRows']=len(valid)
    ranks=[r['rank'] for r in valid]
    top5=len(rows)==len(valid)==5 and sorted(ranks)==[1,2,3,4,5]
    if top5:counts['completeRetainedTop5']=1
    rec=log.get('recommended')
    if not isinstance(rec,dict) or log.get('recommendationSnapshotInvalid'):
        counts['notComparable']=1;return counts
    rank=rec.get('rank')
    if top5 and type(rank) is int and 6<=rank<=15:
        counts['chosenRankOutsideRetainedTop5']=1;return counts
    match=[r for r in valid if r['rank']==rank]
    if len(match)!=1:
        counts['notComparable']=1;return counts
    row=match[0];counts['chosenRankComparable']=1
    if names(row.get('names'),4)==names(rec.get('names'),4):counts['chosenBringEqual']=1
    if names(row.get('lead'),2)==names(rec.get('lead'),2):counts['chosenLeadEqual']=1
    if isinstance(row.get('turn'),str) and isinstance(rec.get('turn'),str) and row['turn']!=rec['turn']:
        counts['candidateVsSelectedTurnTextDifferent']=1
    return counts

def review(logs):
    counts=Counter();snapshots=Counter()
    for l in logs:
        if not isinstance(l,dict):raise ValueError('Invalid log record')
        r=l.get('recommended') or {};s=l.get('candidateSnapshot') or []
        counts['logs']+=1;snapshots.update(snapshot_witness(l))
        preview=names(l.get('previewRivals'),6);reveal=names(l.get('rivalLead'),2)
        if preview:counts['sixPreview']+=1
        if preview and reveal and reveal<=preview:counts['revealSubset']+=1
        if s:counts['candidateSnapshots']+=1
        if s and isinstance(s,list):counts['candidateRows']+=len(s)
        if l.get('recommendationSnapshotInvalid'):counts['flaggedSnapshot']+=1
        if l.get('learningEligible') is True:counts['declaredEligible']+=1
        rec=names(r.get('names'),4);actual=names(r.get('loggedSelection'),4)
        lead=names(r.get('lead'),2);actual_lead=names(r.get('loggedLead'),2)
        if rec and actual:
            counts['selectionComparable']+=1
            same=rec==actual
            if same:counts['selectionSetEqual']+=1
            if type(r.get('selectionMatched')) is bool and r['selectionMatched']!=same:
                counts['selectionFlagDiffersFromSetEquality']+=1
        if lead and actual_lead:
            counts['leadComparable']+=1
            if lead==actual_lead:counts['leadSetEqual']+=1
        if s and isinstance(s,list) and type(r.get('rank')) is int:
            if not any(isinstance(x,dict) and x.get('rank')==r['rank'] for x in s):counts['recordedRankOutsideSnapshot']+=1
        if s and preview and reveal and reveal<=preview and not l.get('recommendationSnapshotInvalid'):
            counts['structuralReviewCandidates']+=1
        # Do not infer historical build from current teams, timeline names,
        # statless rival previews, or action text.
        if (l.get('turnActionAdherence') or {}).get('status')=='exact':counts['exactActionAdherenceLabel']+=1
    return {'counts':dict(counts),'snapshotWitnesses':dict(snapshots),'feedback':{k:labels(logs,k) for k in ('selectionWorked','leadWorked','turnWorked','turnPlanUsed','result')},
            'adherence':dict(Counter(str((l.get('turnActionAdherence') or {}).get('status') or 'Sin registrar') for l in logs))}

def audit(data):
    if not isinstance(data,dict) or not isinstance(data.get('state'),dict):raise ValueError('Invalid backup')
    s=data['state'];logs=s.get('logs')
    if not isinstance(logs,list):raise ValueError('Invalid log list')
    report=review(logs)
    teams={}
    for key in sorted({str(l.get('team') or 'unknown') for l in logs}):
        teams[key]=review([l for l in logs if str(l.get('team') or 'unknown')==key])
    return {'scope':'read-only-structural-legacy-evidence','engine':s.get('engineVersion'),'schema':s.get('dataSchemaVersion'),
        'total':report,'teams':teams,'historicalBuildsVerified':False,'semanticReplayVerified':False,'rankingActive':False,
        'warnings':['Set comparison is literal normalized identity, not proof of historical flag semantics.',
                    'Candidate snapshots retain only top five; selected live turn text is not equivalent to preview candidate text. Timing is not certified; no archived builds inferred.',
                    'Feedback and W/L are descriptive, not training evidence.']}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('backup',type=Path);args=p.parse_args()
    print(json.dumps(audit(json.loads(args.backup.read_bytes())),ensure_ascii=False,indent=2))
