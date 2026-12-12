"""Offline, chronological comparison of exact and selected-build transfer.

M33.5 remains unchanged. No score, history input or confidence is delivered
to the engine. Changed selected builds are descriptive role comparisons only.
"""
from collections import Counter
from datetime import datetime
from math import log
from native_learning import boundary, same_bring, same_lead, plan_identity, evidence_quality, MIN_BINARY
from native_register import blank_register
from trial_restore import timestamp

MAX_RECORDS=3000
MAX_PRIOR=2000
MAX_TARGETS=1000
DIMENSIONS=('selection','lead','tactical')
METHODS=('exact','benchOnly','combined','combined30d','combined90d')

def at(value):return datetime.fromisoformat(value)

def policy_equal(a,b):
    i,j=a['input'],b['input'];p,q=a['preview'],b['preview']
    return (all(i.get(k)==j.get(k) for k in ('catalogSha256','regulation','season','rivals','rivalDraft','settings','engineRevision'))
            and all(p.get(k)==q.get(k) for k in ('revision','sourceRevision'))
            and all(p['scope'].get(k)==q['scope'].get(k) for k in ('settings','policy')))

def member_map(features):
    return {m['slot']:m for m in features['own']}

def relation(target,prior,tf,pf,selection):
    """Same selected slots and exact raw AND projected selected builds.
    This deliberately does not remap slots or assume identical roles imply
    identical damage, speed, items, interactions or species mechanics.
    """
    if not policy_equal(target,prior):return None
    if not tf or not pf or tf['rival']!=pf['rival']:return None
    t,p=target['input']['draft']['members'],prior['input']['draft']['members']
    selected=selection['bring'];tm,pm=member_map(tf),member_map(pf)
    if set(tm)!=set(range(1,7)) or set(pm)!=set(range(1,7)):return None
    if any(t[s-1]!=p[s-1] or tm.get(s)!=pm.get(s) for s in selected):return 'changed-selected'
    return 'exact' if t==p else 'benchOnly'

def roles(features,selection,dimension):
    """Unweighted multiset of slot-local modeled roles and conditional links.
    The statistic is diagnostic only; not a weight or a neighbor selector.
    """
    bring=set(selection['bring']);lead=set(selection['lead']);mega=selection.get('mega')
    result=Counter()
    for m in features['own']:
        s=m['slot']
        if s not in bring:continue
        form=m['mega'] if mega==s and m['mega'] else m['base']
        group='lead' if dimension!='selection' and s in lead else 'back' if dimension!='selection' else 'bring'
        prefix=(s,group)
        for value in m['roles']+form['abilityRoles']+m['itemRoles']:
            result[prefix+('role',value)]+=1
        for value in form['types']:result[prefix+('type',value)]+=1
    mode=next((m for m in features['modes'] if m['activeMega']==mega),None)
    if mode:
        for link in mode['links']:
            if link['sourceSlot'] in bring and link['consumerSlot'] in bring:
                result[('link',link['kind'],link['sourceSlot'],link['consumerSlot'])]+=1
    return result

def similarity(a,b):
    union=sum((a|b).values())
    return sum((a&b).values())/union if union else None

def adopted(events,dimension):
    p=events['preview']['body']['preview']['top'];r=events['reveal']['body'];f=events['feedback']['body']
    if dimension=='selection':return (p,None,'selection') if same_bring(p,r) else (None,'not-adopted','selection')
    if dimension=='lead':return (p,None,'lead') if same_lead(p,r) else (None,'not-adopted','lead')
    if f['plan'] not in ('primary','alternative'):return None,'own-or-unknown','turn'
    if f['adherence']!='yes':return None,'adherence-'+f['adherence'],'turn'
    if r['status']!='experimental-partial' or plan_identity(r['read'].get('best' if f['plan']=='primary' else 'alternative'),r) is None:
        return None,'invalid-plan','turn'
    return r,None,'turn'

def same_decision(target,prior,dimension):
    if dimension=='selection':return same_bring(target,prior)
    if dimension=='lead':return same_lead(target,prior)
    return all(target.get(k)==prior.get(k) for k in ('bring','lead','mega','reveal'))

def used_plan(events):
    r=events['reveal']['body'];f=events['feedback']['body']
    return plan_identity(r['read'].get('best' if f['plan']=='primary' else 'alternative'),r)

def register_at(history,cutoff):
    for r in reversed(history):
        if r['availableAt']<cutoff and r['body']['kind'] in ('final','correction'):
            return {**blank_register(),**r['body']['draft']}
    return None

def collect(target,selection,dimension,records,features):
    pre=target['preview'];cutoff,_=boundary(pre);body=pre['body'];sid=pre['session'];tf=features.get(sid)
    counts={m:Counter() for m in METHODS}
    report={'scanned':0,'truncated':False,'changedSelected':0,'sameRoleSignature':0,'roleSimilaritySum':0.,'roleSimilarityCount':0}
    # Bound before inspecting labels; future feedback cannot enter the cohort.
    pool=[(e,h) for e,h in records if e['preview']['session']!=sid and e['feedback']['availableAt']<cutoff
          and e['preview']['availableAt']<cutoff and e['reveal']['availableAt']<cutoff
          and policy_equal(body,e['preview']['body'])]
    pool.sort(key=lambda x:(x[0]['feedback']['availableAt'],x[0]['preview']['session']),reverse=True)
    report['truncated']=len(pool)>MAX_PRIOR
    for e,h in pool[:MAX_PRIOR]:
        report['scanned']+=1
        prior,reason,field=adopted(e,dimension)
        if reason or not same_decision(selection,prior,dimension):continue
        pf=features.get(e['preview']['session'])
        kind=relation(body,e['preview']['body'],tf,pf,selection)
        if kind is None:continue
        if kind=='changed-selected':
            report['changedSelected']+=1
            x=similarity(roles(tf,selection,dimension),roles(pf,prior,dimension))
            if x is not None:
                report['roleSimilaritySum']+=x;report['roleSimilarityCount']+=1
                report['sameRoleSignature']+=int(x==1)
            continue
        if dimension=='tactical' and used_plan(target)!=used_plan(e):continue
        f=e['feedback']['body'];quality=evidence_quality(register_at(h,cutoff),e['reveal']['body'],f)
        label=f[field]
        if quality[field]!='confirmed' or label not in ('yes','no'):continue
        counts[kind][label]+=1;counts['combined'][label]+=1
        # Availability age, not unreliable game date. Fixed study windows;
        # no optimized half-life and no cross-season pool.
        age=(at(cutoff)-at(e['feedback']['availableAt'])).total_seconds()/86400
        for days in (30,90):
            if age<=days:counts['combined'+str(days)+'d'][label]+=1
    return counts,report

def predict(counts,truncated):
    n=counts['yes']+counts['no']
    return None if truncated or n<MIN_BINARY else (counts['yes']+1)/(n+2)

def scores(p,y):
    return (p-y)**2,-log(p if y else 1-p)

def method_bucket():return {'scored':0,'brierSum':0.,'logLossSum':0.,'priorLabels':0,'predictedSum':0.,'observedYes':0}
def dimension_bucket():
    return {'eligible':0,'excluded':Counter(),'priorTruncatedTargets':0,
            'methods':{m:method_bucket() for m in METHODS},
            'paired':{m:{'count':0,'brierDeltaSum':0.,'logLossDeltaSum':0.,'additionalCoverage':0,'lostCoverage':0} for m in METHODS if m!='exact'},
            'changedSelectedComparisons':0,'sameRoleSignatureComparisons':0,'roleSimilaritySum':0.,'roleSimilarityCount':0}

def finalize(out):
    eligible=out['eligible'];methods={}
    for name,b in out['methods'].items():
        n=b['scored']
        methods[name]={'scored':n,'coverage':n/eligible if eligible else None,'meanPriorLabels':b['priorLabels']/n if n else None,
          'brier':b['brierSum']/n if n else None,'logLoss':b['logLossSum']/n if n else None,
          'meanPrediction':b['predictedSum']/n if n else None,'observedYesRate':b['observedYes']/n if n else None,
          'constantHalfBrier':.25 if n else None,'constantHalfLogLoss':log(2) if n else None}
    paired={}
    for name,b in out['paired'].items():
        n=b['count'];paired[name]={'count':n,'meanBrierDelta':b['brierDeltaSum']/n if n else None,
          'meanLogLossDelta':b['logLossDeltaSum']/n if n else None,
          'additionalCoverage':b['additionalCoverage'],'lostCoverage':b['lostCoverage']}
    # Explicitly describe evidence availability rather than promoting on
    # a small favorable sample or choosing a recency window post hoc.
    readiness={m:('no-paired-evidence' if b['count']==0 else 'paired-evidence-descriptive-only') for m,b in paired.items()}
    return {'eligible':eligible,'excluded':dict(out['excluded']),'priorTruncatedTargets':out['priorTruncatedTargets'],
      'comparisonReadiness':readiness,'promotionEligible':False,
      'methods':methods,'pairedVsExact':paired,'changedSelectedComparisons':out['changedSelectedComparisons'],
      'sameRoleSignatureComparisons':out['sameRoleSignatureComparisons'],
      'meanRoleSimilarity':out['roleSimilaritySum']/out['roleSimilarityCount'] if out['roleSimilarityCount'] else None,
      'changedSelectedCredit':0}

def evaluate(records,features,as_of,limit=200):
    timestamp(as_of)
    if type(limit) is not int or not 1<=limit<=MAX_TARGETS:raise ValueError('Invalid target limit')
    if len(records)>MAX_RECORDS:raise ValueError('Evidence study record bound exceeded')
    ids=[e['preview']['session'] for e,_ in records]
    if len(set(ids))!=len(ids):raise ValueError('Duplicate session in study')
    finalized=[(e,h) for e,h in records if all(k in e for k in ('preview','reveal','feedback')) and e['feedback']['availableAt']<as_of]
    finalized.sort(key=lambda x:(x[0]['preview']['availableAt'],x[0]['preview']['session']))
    targets=finalized[-limit:];outputs={d:dimension_bucket() for d in DIMENSIONS}
    for target,history in targets:
        sid=target['preview']['session'];f=target['feedback']['body'];live=target['reveal']['body']
        quality=evidence_quality(register_at(history,as_of),live,f)
        for dim,out in outputs.items():
            selection,reason,field=adopted(target,dim)
            if reason:out['excluded'][reason]+=1;continue
            if f[field] not in ('yes','no'):out['excluded']['nonbinary-label']+=1;continue
            if quality[field]!='confirmed':out['excluded'][quality[field]]+=1;continue
            out['eligible']+=1
            if sid not in features:out['excluded']['unprojectable-target']+=1;continue
            counts,diag=collect(target,selection,dim,finalized,features)
            out['priorTruncatedTargets']+=int(diag['truncated'])
            for a,b in (('changedSelectedComparisons','changedSelected'),('sameRoleSignatureComparisons','sameRoleSignature'),
                        ('roleSimilaritySum','roleSimilaritySum'),('roleSimilarityCount','roleSimilarityCount')):
                out[a]+=diag[b]
            y=int(f[field]=='yes');ps={m:predict(c,diag['truncated']) for m,c in counts.items()}
            for name,p in ps.items():
                if p is None:continue
                b=out['methods'][name];br,ll=scores(p,y)
                b['scored']+=1;b['brierSum']+=br;b['logLossSum']+=ll
                b['priorLabels']+=sum(counts[name].values());b['predictedSum']+=p;b['observedYes']+=y
            exact=ps['exact']
            for name,b in out['paired'].items():
                p=ps[name]
                if exact is None and p is not None:b['additionalCoverage']+=1
                elif exact is not None and p is None:b['lostCoverage']+=1
                elif exact is not None and p is not None:
                    old=scores(exact,y);new=scores(p,y);b['count']+=1
                    b['brierDeltaSum']+=new[0]-old[0];b['logLossDeltaSum']+=new[1]-old[1]
    return {'scope':'native-learning-transfer-study-v1','evaluationCutoff':as_of,'finalizedTargets':len(finalized),
            'evaluatedTargets':len(targets),'targetsTruncated':len(targets)<len(finalized),
            'projectedFinalizedSessions':sum(e['preview']['session'] in features for e,_ in finalized),
            'dimensions':{k:finalize(v) for k,v in outputs.items()},'predictor':'fixed-beta-1-1-min-5',
            'learningActive':False,'rankingActive':False,'confidenceCalibrated':False,'independentGameEvidence':False,
            'limits':['Same catalog/season/regulation/revision/settings and exact ordered opponent context.',
                      'Bench-only transfer requires exact selected slots and selected raw/projected builds; excluded slots may change selection alternatives, so this is a hypothesis, not equivalence.',
                      'Tactical additionally requires same ordered Live selection/reveal/actions and full adherence. Changed selected builds receive zero credit.',
                      'Role similarity is descriptive and never selects neighbors. Recency windows are fixed 30/90 days from feedback availability.',
                      'Paired deltas compare identical scored targets; coverage changes are separate. No confidence or win-probability claim.']}
