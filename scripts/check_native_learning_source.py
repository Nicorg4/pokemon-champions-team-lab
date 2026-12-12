"""Positive M33 control using actual source-catalog decision snapshots.

All repeated sessions and labels are authored synthetic evidence, never game
results. Run in the clean source package gate, isolated disposable journal.
"""
import copy
import json
import tempfile
from pathlib import Path
from native_journal import NativeJournal,now
from native_learning import plan_identity,same_lead
from audit_native_learning import audit

def observable_plan(live):
    for label,key in (('primary','best'),('alternative','alternative')):
        identity=plan_identity(live['read'].get(key),live)
        if not identity:continue
        actions=[]
        for a in identity['actions']:
            slot=int(a['actor'][1:])
            if a['kind']=='switch':
                actions.append({'slot':slot,'actionType':'switch','switchTo':int(a['replacement'][1:])})
            elif a.get('replacement') or not isinstance(a.get('moveName'),str) or not a['moveName']:
                break
            else:
                row={'slot':slot,'actionType':'move','move':a['moveName']}
                if a.get('target'):row['targetRef']=a['target']
                actions.append(row)
        if len(actions)==2:return label,actions
    return None

def verify_source_shadow(*records,catalog=None):
    # Select an actually computed, fully observable non-pivot plan from
    # public controls, never a hardcoded species or invented action.
    chosen=None
    for record in records:
        pre=record['events']['preview']['body'];live=record['events']['reveal']['body']
        plan=observable_plan(live)
        if plan and same_lead(pre['preview']['top'],live):
            chosen=(pre,live,*plan);break
    if not chosen:raise RuntimeError('No observable adopted source plan for positive learning control')
    pre,live,label,actions=chosen;sha=pre['input']['catalogSha256']
    with tempfile.TemporaryDirectory(prefix='team-lab-source-learning-') as d:
        j=NativeJournal(Path(d)/'private'/'shadow.sqlite3',sha)
        try:
            def create():
                body=copy.deepcopy(pre)
                body['input']['decisionTimestamp']=now()
                sid=j.preview(body)['session'];j.reveal({'id':sid,'live':live})
                assert j.read(sid)['preview']['body']['preview']==pre['preview']
                assert j.read(sid)['reveal']['body']==live
                return sid
            def finish(sid,value):
                draft=j.register_get({'id':sid})['draft']
                draft.update(actualBring=live['bring'],actualLead=live['lead'],turns=[{'turn':1,'our':copy.deepcopy(actions)}])
                j.feedback({'id':sid,'selection':value,'lead':value,'turn':value,'plan':label,'adherence':'yes',
                            'result':'loss' if value=='yes' else 'win','register':{'expectedRevision':0,'draft':draft}})
                return draft
            cold=create();assert j.learning_shadow({'id':cold,'phase':'preview'})['matchedSessions']==0
            initial=finish(cold,'yes')
            for _ in range(4):finish(create(),'yes')
            target=create();p=j.learning_shadow({'id':target,'phase':'preview'});t=j.learning_shadow({'id':target,'phase':'live'})
            assert p['rows'][0]['selection']['confirmedBinarySample']==5
            assert p['rows'][0]['leadEvidence']['confirmedBinarySample']==5
            assert t['plans'][label]['evidence']['confirmedBinarySample']==5
            assert t['plans'][label]['evidence']['confirmedWorkedInterval95'] is not None
            finish(target,'no')
            at=now();evaluation=audit(j,at)
            for b in evaluation['dimensions'].values():
                assert b['eligible']==6 and b['scored']==1
                assert abs(b['meanPrediction']-6/7)<1e-12 and b['observedYesRate']==0
            transfer=None
            if catalog is not None:transfer=verify_transfer_study(j,pre,live,at,catalog,Path(d))
            # A correction after the target does not leak into its prior.
            a=initial['turns'][0]['our'][0]
            if a['actionType']=='move':a['move']='Synthetic contradictory move'
            else:
                a['actionType']='move';a['move']='Synthetic contradictory move';a.pop('switchTo',None)
            j.register_save({'id':cold,'expectedRevision':1,'draft':initial,'reason':'Authored correction for cutoff control'})
            assert j.learning_shadow({'id':target,'phase':'preview'})==p
            assert j.learning_shadow({'id':target,'phase':'live'})==t
            assert audit(j,at)==evaluation
            future=create();later=j.learning_shadow({'id':future,'phase':'live'})['plans'][label]['evidence']
            assert later['confirmed']['yes']==4 and later['confirmed']['no']==1 and later['contradicted']['yes']==1
            assert j.read(cold)['feedback']['body']['turn']=='yes'
            return {'status':'PASS','scope':'actual-source-snapshot-learning-control-v1','revision':live['revision'],
                    'syntheticFinalizedSessions':6,'confirmedPriorPerDimension':5,'scoredHeldOutPerDimension':1,
                    'laterContradictionsExcluded':1,'frozenCutoff':True,'decisionSnapshotsUnchanged':True,
                    'learningActive':False,'independentGameEvidence':False,'transferStudy':transfer}
        finally:j.close()


def verify_transfer_study(j,pre,live,cutoff,catalog,root):
    """Actual catalog bridge and exported-pack study on authored outcomes.
    Build mutations below are projection probes ONLY, not recorded decisions.
    """
    from audit_native_transfer import audit_pack,project
    from native_learning_transfer import relation,roles,similarity
    pack={'format':'team-lab-trial-evidence-v1','exportedAt':cutoff,'currentCatalogSha256':j.catalog_sha,
          'sourceBackup':None,'sessions':j.export_sessions(),'draftRevisions':[],'learningActive':False}
    path=root/'study.json';path.write_text(json.dumps(pack));original=path.read_bytes()
    report=audit_pack(path,catalog)
    assert path.read_bytes()==original
    assert report['projectedFinalizedSessions']==6 and report['projectionExcluded']=={}
    for d in report['dimensions'].values():
        assert d['eligible']==6 and d['methods']['exact']['scored']==1
        assert d['methods']['benchOnly']['scored']==0
        for method in ('combined','combined30d','combined90d'):
            assert d['methods'][method]['scored']==1
            assert abs(d['methods'][method]['meanPrediction']-6/7)<1e-12
            assert d['pairedVsExact'][method]['meanBrierDelta']==0
        for method in ('combined30d','combined90d'):
            assert d['pairedRecencyVsCombined'][method]['meanBrierDelta']==0
    def mutation(slot):
        q=copy.deepcopy(pre);points=q['input']['draft']['members'][slot-1]['points']
        # Preserve total points and per-stat cap; deterministic generic edit.
        donor,receiver=next((a,b) for a in points for b in points if a!=b and points[a]>=2 and points[b]<=30)
        points[donor]-=2;points[receiver]+=2
        return q
    outside=next(s for s in range(1,7) if s not in live['bring'])
    inside=live['bring'][0]
    bench=mutation(outside);changed=mutation(inside)
    probes=[({'preview':{'session':str(i)*32,'body':body}},[]) for i,body in enumerate((pre,bench,changed))]
    projected,excluded=project(catalog,j.catalog_sha,probes)
    assert not excluded and len(projected)==3
    f,b,c=[projected[str(i)*32] for i in range(3)]
    assert relation(pre,pre,f,f,live)=='exact'
    assert relation(pre,bench,f,b,live)=='benchOnly'
    assert relation(pre,changed,f,c,live)=='changed-selected'
    assert f['own'][outside-1]!=b['own'][outside-1]
    assert f['own'][inside-1]!=c['own'][inside-1]
    assert similarity(roles(f,live,'lead'),roles(c,live,'lead'))==1
    assert report['learningActive'] is False and report['rankingActive'] is False
    return {'status':'PASS','actualCatalogProjection':True,'sourcePackUnchanged':True,
            'projectedSyntheticFinalizedSessions':6,'exactCombinedParity':True,
            'benchMutationRelation':'benchOnly','selectedMutationRelation':'changed-selected',
            'sameRolesChangedStatsExcluded':True,'independentGameEvidence':False}
