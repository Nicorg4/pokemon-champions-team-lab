"""M33 strict, read-only native feedback attribution.

One observed session is one unit of evidence. No result-derived labels, no
legacy import, no fit/rerank, no cross-build/season/revision transfer.
"""
from datetime import datetime, timezone
from math import sqrt
from native_register import feedback_observation_quality

LABELS=('yes','partial','no','unknown')
QUALITIES=('confirmed','unconfirmed','contradicted')
MAX_SESSIONS=2000
MIN_BINARY=5

def boundary(preview):
    """Server journal time is authoritative for availability, not Analyze start.
    A valid earlier client start can only narrow the window, never extend it.
    The client clock is not independently verified.
    """
    server=preview['availableAt']
    raw=preview['body']['input'].get('decisionTimestamp')
    if isinstance(raw,str):
        try:
            value=datetime.fromisoformat(raw.replace('Z','+00:00'))
            if value.tzinfo is not None:
                start=value.astimezone(timezone.utc).isoformat(timespec='microseconds')
                if start<=server:
                    return start,'client-start-conservative'
        except (ValueError,OverflowError):
            pass
    return server,'journal-preview-only'

def bucket():
    return {**{k:dict.fromkeys(LABELS,0) for k in QUALITIES},'excluded':{}}

def exclude(b,reason):
    b['excluded'][reason]=b['excluded'].get(reason,0)+1

def attribute(b,label,quality):
    if label not in LABELS or quality not in QUALITIES:raise ValueError('Invalid feedback attribution')
    b[quality][label]+=1

def summarize(b):
    n=b['confirmed']['yes']+b['confirmed']['no']
    interval=None
    if n>=MIN_BINARY:
        z=1.959963984540054;p=b['confirmed']['yes']/n;den=1+z*z/n
        center=(p+z*z/(2*n))/den;radius=z*sqrt(p*(1-p)/n+z*z/(4*n*n))/den
        interval=[max(0,center-radius),min(1,center+radius)]
    declared=b['unconfirmed']['yes']+b['unconfirmed']['no']+b['unconfirmed']['partial']
    confirmed=n+b['confirmed']['partial']
    state='confirmed-binary-sample' if n>=MIN_BINARY else 'limited-confirmed' if confirmed else 'declared-only' if declared else 'no-usable-evidence'
    return {**b,'confirmedBinarySample':n,'confirmedWorkedInterval95':interval,'state':state,
            'probability':None,'scoreAdjustment':None}

def context_reason(target,prior):
    i=target['input'];j=prior['input'];p=target['preview'];q=prior['preview']
    for field in ('catalogSha256','regulation','season'):
        if i.get(field)!=j.get(field):return field
    if i['draft']['members']!=j['draft']['members']:return 'build'
    if p['revision']!=q['revision']:return 'revision'
    if p['scope'].get('settings')!=q['scope'].get('settings') or i.get('settings')!=j.get('settings'):return 'settings'
    if i['rivals']!=j['rivals'] or i.get('rivalDraft')!=j.get('rivalDraft'):return 'opponent-context'
    return None

def same_bring(a,b):return set(a['bring'])==set(b['bring'])
def same_lead(a,b):return same_bring(a,b) and set(a['lead'])==set(b['lead']) and a.get('mega')==b.get('mega')

def plan_identity(plan,live):
    # A display label or a fabricated empty plan cannot count as evidence.
    # Preserve full recorded action identity, including target and pivot.
    if not isinstance(plan,dict) or not isinstance(plan.get('key'),str) or not plan['key']:return None
    actions=plan.get('actions')
    if not isinstance(actions,list) or len(actions)!=2 or any(not isinstance(a,dict) for a in actions):return None
    if {str(a.get('actor')) for a in actions}!={'o'+str(s) for s in live['lead']}:return None
    targets={'o'+str(s) for s in live['lead']}|{'r'+str(s) for s in live.get('reveal',[])}
    reserves={'o'+str(s) for s in live['bring'] if s not in live['lead']}
    used=set()
    for a in actions:
        kind=a.get('kind');target=a.get('target');replacement=a.get('replacement')
        if not isinstance(kind,str) or not kind or kind=='unavailable':return None
        if target is not None and (not isinstance(target,str) or target not in targets):return None
        if replacement is not None:
            if not isinstance(replacement,str) or replacement not in reserves or replacement in used:return None
            used.add(replacement)
        if kind=='switch':
            if replacement is None or target is not None:return None
        elif not isinstance(a.get('move'),str) or not a['move']:return None
    return {'key':plan['key'],'actions':actions}

def evidence_quality(draft,live,feedback):
    quality=feedback_observation_quality(draft,live,feedback)
    # The recorded selection's planned initial Mega is not an observation.
    # Explicit contrary T1 Mega flags invalidate Lead/Tactical attribution;
    # missing flags remain unknown, never inferred from a stone or form name.
    if draft and draft.get('turns'):
        mega=live.get('mega')
        for actor in draft['turns'][0]['our']:
            if actor.get('mega') is True and actor['slot']!=mega or actor.get('mega') is False and actor['slot']==mega:
                quality['lead']='contradicted';quality['turn']='contradicted';break
    return quality

def report(target,records,phase,*,available_count):
    """Records are verified journal events and cutoff-scoped register drafts.
    The preview path never reads target reveal or feedback.
    """
    if phase not in ('preview','live'):raise ValueError('Invalid learning phase')
    pre=target['preview'];body=pre['body'];cutoff,cutoff_kind=boundary(pre)
    rows=[];plans={}
    if phase=='preview':
        for index,row in enumerate(body['preview']['ranking'],1):
            rows.append({'rank':index,'bring':list(row['bring']),'lead':list(row['lead']),'mega':row.get('mega'),
                         'selection':bucket(),'leadEvidence':bucket()})
    else:
        live=target['reveal']['body']
        for label,key in (('primary','best'),('alternative','alternative')):
            identity=plan_identity(live['read'].get(key),live)
            if identity:plans[label]={'identity':identity,'evidence':bucket()}
    skipped={};matched=0;seen=set()
    def skip(reason):skipped[reason]=skipped.get(reason,0)+1
    for events,draft in records:
        old=events['preview'];feedback=events.get('feedback');reveal=events.get('reveal')
        sid=old['session']
        if sid in seen:raise ValueError('Duplicate learning evidence session')
        seen.add(sid)
        if sid==pre['session'] or not feedback or not reveal or any(e['availableAt']>=cutoff for e in (old,reveal,feedback)):
            skip('outside-cutoff');continue
        reason=context_reason(body,old['body'])
        if reason:skip(reason);continue
        prior=old['body']['preview']['top'];r=reveal['body'];f=feedback['body']
        if phase=='live' and (any(r.get(k)!=live.get(k) for k in ('bring','lead','mega','reveal')) or r['status']!='experimental-partial'):
            skip('live-context');continue
        matched+=1;quality=evidence_quality(draft,r,f)
        if phase=='preview':
            for row in rows:
                for key,dimension,match in (('selection','selection',same_bring),('leadEvidence','lead',same_lead)):
                    b=row[key]
                    if not match(row,prior):exclude(b,'different-recommendation')
                    elif not match(prior,r):exclude(b,'not-adopted')
                    else:attribute(b,f[dimension],quality[dimension])
        else:
            used=plan_identity(r['read'].get('best' if f['plan']=='primary' else 'alternative'),r) if f['plan'] in ('primary','alternative') else None
            for plan in plans.values():
                b=plan['evidence']
                if used is None:exclude(b,'own-unknown-or-invalid-plan')
                elif used!=plan['identity']:exclude(b,'different-actions')
                elif f['adherence']!='yes':exclude(b,'adherence-'+f['adherence'])
                else:attribute(b,f['turn'],quality['turn'])
    for row in rows:
        for k in ('selection','leadEvidence'):row[k]=summarize(row[k])
    for plan in plans.values():plan['evidence']=summarize(plan['evidence'])
    return {'scope':'native-learning-shadow-v1','phase':phase,'cutoff':cutoff,'cutoffKind':cutoff_kind,
            'serverPreviewAt':pre['availableAt'],'matchedSessions':matched,'scannedSessions':len(seen),
            'availableSessions':available_count,'truncated':available_count>len(seen),'excludedContexts':skipped,
            'rows':rows,'plans':plans,'learningActive':False,'rankingActive':False,'confidenceCalibrated':False,
            'limits':['Strict ordered build, opponent preview, season, catalog and policy context; no cross-team transfer.',
                      'Selection/Lead support only prior adopted recommendations; Tactical requires exact adopted actions and full declared adherence.',
                      'Confirmed means corroborated reported roster/actions, not independently verified game result or Mega execution.',
                      'Contradictions and unconfirmed feedback are kept separate; partial and unknown labels are not binary outcomes.',
                      'Intervals describe confirmed binary feedback, not win odds or calibrated confidence. Client Analyze start is not trusted server evidence.',
                      'Legacy records and W/L do not enter this report.']}
