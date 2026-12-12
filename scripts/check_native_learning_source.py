"""Positive M33 control using actual source-catalog decision snapshots.

All repeated sessions and labels are authored synthetic evidence, never game
results. Run in the clean source package gate, isolated disposable journal.
"""
import copy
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

def verify_source_shadow(*records):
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
                    'learningActive':False,'independentGameEvidence':False}
        finally:j.close()
