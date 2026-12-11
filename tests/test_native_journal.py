import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_journal import NativeJournal,REVISION,UNIFIED_REVISION,INTEGRATED_REVISION,SOURCE_REVISION

SHA='a'*64

def fixture(name='Example',season='M-9'):
    top={'bring':[1,2,3,4],'lead':[1,2],'mega':None}
    return {'input':{'catalogSha256':SHA,'draft':{'name':name,'members':[{'name':str(i)} for i in range(6)]},
                     'rivals':['a','b','c','d','e','f'],'season':season,'regulation':'M-D'},
            'preview':{'revision':REVISION,'sourceRevision':SOURCE_REVISION,'scope':{'probabilities':None},'status':'experimental-partial','top':top,'ranking':[top]}}

def revealed(sid,**overrides):
    return {'id':sid,'live':{'revision':REVISION,'status':'experimental-partial','bring':[1,2,3,4],'lead':[1,2],'mega':None,
                            'reveal':[3,4],'read':{'best':{'actions':[]},'alternative':None},**overrides}}

def feedback(sid,**overrides):
    return {'id':sid,'selection':'yes','lead':'yes','turn':'no','plan':'primary','adherence':'yes','result':'win',**overrides}

class NativeJournalTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'private'/'native.sqlite3'
        self.j=NativeJournal(self.path,SHA);self.addCleanup(self.j.close)
    def test_m31_revision_is_separate_and_requires_matching_policy(self):
        flags=dict(controlRevision=UNIFIED_REVISION,learningActive=False,historyUsed=False,automaticPromotion=False,selectionUsedHoldout=False,independentGameEvidence=False,probabilities=None)
        p=fixture();p['input']['engineRevision']=INTEGRATED_REVISION;p['preview']['revision']=INTEGRATED_REVISION
        with self.assertRaises(ValueError):self.j.preview(p)
        p['preview']['candidatePolicy']={**flags,'selectedControlRank':1,'controlTop':p['preview']['top'],'previewPlanSource':'mixed-training'}
        sid=self.j.preview(p)['session']
        r=revealed(sid,revision=INTEGRATED_REVISION,candidatePolicy={**flags,'lockedSelection':p['preview']['top'],'selectionOverride':True,'previewControlRank':1,'livePlanSource':'M23-same-selection'})
        with self.assertRaises(ValueError):self.j.reveal(r)
        r['live']['candidatePolicy']['selectionOverride']=False;self.j.reveal(r);self.j.feedback(feedback(sid))
        self.assertEqual(self.j.product_history({'revision':INTEGRATED_REVISION})['matched'],1)
        old=self.j.preview(fixture())['session'];self.j.reveal(revealed(old));self.j.feedback(feedback(old))
        self.assertEqual(self.j.product_history({'revision':INTEGRATED_REVISION})['matched'],1)
        self.assertEqual(self.j.evidence({'id':sid})['feedback']['turn']['yes'],0)
    def test_append_only_order_and_integrity(self):
        p=self.j.preview(fixture());sid=p['session']
        with self.assertRaises(ValueError):self.j.feedback(feedback(sid))
        r=self.j.reveal(revealed(sid));f=self.j.feedback(feedback(sid))
        self.assertEqual(r['previous'],p['sha256']);self.assertEqual(f['previous'],r['sha256'])
        self.assertEqual(self.j.read(sid)['preview'],p)
        self.assertEqual(self.j.detail({'id':sid})['events']['feedback'],f)
        self.assertEqual(self.j.history()[0]['phase'],'feedback')
        with self.assertRaises(ValueError):self.j.reveal(revealed(sid))
        with self.assertRaises(ValueError):self.j.feedback(feedback(sid))
        with self.assertRaises(sqlite3.IntegrityError):
            with self.j.db:self.j.db.execute("UPDATE native_events SET body='{}'")
        with self.assertRaises(sqlite3.IntegrityError):
            with self.j.db:self.j.db.execute("DELETE FROM native_events")
    def test_product_history_pagination_full_counts_and_filters(self):
        first=self.j.preview(fixture(name='Same'))['session']
        self.j.reveal(revealed(first));self.j.feedback(feedback(first,turn='partial'))
        for i in range(51):self.j.preview(fixture(name='Same' if i%2 else 'Other',season='M-8'))
        last=self.j.preview(fixture(name='Same'))['session'];self.j.reveal(revealed(last))
        self.assertEqual(len(self.j.history()),50)
        report=self.j.product_history({'limit':1,'team':'Same','season':'M-9'})
        self.assertEqual(report['total'],53);self.assertEqual(report['matched'],2)
        self.assertEqual(report['results'],{'pending':1,'win':1})
        self.assertEqual(report['feedback']['turn'],{'partial':1})
        self.assertEqual(report['rows'][0]['id'],last);self.assertEqual(report['nextOffset'],1)
        second=self.j.product_history({'limit':1,'offset':1,'team':'Same','season':'M-9'})
        self.assertEqual(second['rows'][0]['id'],first);self.assertIsNone(second['nextOffset'])
        self.assertEqual(self.j.product_history({'phase':'feedback'})['matched'],1)
        self.assertEqual(self.j.product_history({'result':'pending'})['matched'],52)
        self.assertFalse(report['rankingActive']);self.assertFalse(report['allRecordsIntegrityVerified'])
        for request in ({'limit':51},{'offset':True},{'phase':'invalid'},{'team':5},{'extra':1}):
            with self.assertRaises(ValueError):self.j.product_history(request)
    def test_product_analytics_uses_recorded_reveal_not_recommended_selection(self):
        a=self.j.preview(fixture(name='Same'))['session']
        self.j.reveal(revealed(a,bring=[1,2,5,6],lead=[5,6],reveal=[1,6]))
        self.j.feedback(feedback(a,result='loss'))
        b=self.j.preview(fixture(name='Same'))['session']
        c=self.j.preview(fixture(name='Other',season='M-8'))['session']
        self.j.reveal(revealed(c));self.j.feedback(feedback(c))
        self.assertNotIn('analytics',self.j.product_history({'limit':1}))
        r=self.j.product_history({'limit':1,'team':'Same','analytics':True})['analytics']
        self.assertEqual((r['sessions'],r['reveals']),(2,1))
        own={x['name']:x for x in r['own']['rows']}
        self.assertEqual((own['4']['available'],own['4']['count'],own['4']['lead'],own['4']['loss']),(2,1,1,1))
        self.assertEqual((own['2']['available'],own['2']['count'],own['2']['lead']),(2,0,0))
        self.assertEqual(r['leads']['rows'][0]['name'],['4','5'])
        self.assertEqual(r['leads']['rows'][0]['count'],1)
        rivals={x['name']:x for x in r['rivals']['rows']}
        self.assertEqual((rivals['a']['count'],rivals['a']['revealed'],rivals['c']['revealed']),(2,1,0))
        self.assertEqual(r['recent'],['loss','pending'])
        self.assertFalse(r['rankingActive'])
        self.assertFalse(r['allRecordsIntegrityVerified'])
        with self.assertRaises(ValueError):self.j.product_history({'analytics':'yes'})
    def test_register_roundtrip_correction_and_immutable_decisions(self):
        sid=self.j.preview(fixture())['session'];self.j.reveal(revealed(sid))
        pre=self.j.read(sid)
        d=self.j.register_get({'id':sid})
        self.assertEqual(d['revision'],0);self.assertEqual(d['draft']['turns'],[])
        draft=d['draft'];draft['actualBring']=[1,2,3,4];draft['actualLead']=[1,2]
        draft['turns']=[{'turn':1,'our':[{'slot':1,'actionType':'move','move':'Hit','target':'rival 3'}],
                         'opp':[{'slot':3,'actionType':'none','attemptedMove':'Protect','noActionReason':'flinch','item':'Berry'}]}]
        r=self.j.register_save({'id':sid,'expectedRevision':0,'draft':draft})
        self.assertEqual(r['revision'],1);self.assertEqual(r['facts'][0]['attemptedMove'],'Protect')
        self.assertNotIn('move',r['facts'][0]);self.assertIsNone(r['draft']['turns'][0]['field']['trickRoom'])
        self.assertEqual(self.j.read(sid),pre)
        with self.assertRaises(ValueError):self.j.register_save({'id':sid,'expectedRevision':0,'draft':draft})
        with self.assertRaises(ValueError):self.j.feedback(feedback(sid))
        self.j.feedback({**feedback(sid),'register':{'expectedRevision':1,'draft':draft}})
        detail=self.j.detail({'id':sid});self.assertEqual(detail['register']['revisions'][-1]['body']['kind'],'final')
        original=detail['events']
        draft['comment']='Later correction'
        with self.assertRaises(ValueError):self.j.register_save({'id':sid,'expectedRevision':2,'draft':draft})
        updated=self.j.register_save({'id':sid,'expectedRevision':2,'draft':draft,'reason':'Reviewed recording'})
        self.assertEqual(updated['kind'],'correction');self.assertEqual(updated['revision'],3)
        self.assertEqual(self.j.detail({'id':sid})['events'],original)
        self.assertEqual(self.j.export_sessions()[0]['register']['revisions'][-1]['body']['reason'],'Reviewed recording')
        with self.assertRaises(sqlite3.IntegrityError):
            with self.j.db:self.j.db.execute("UPDATE native_register SET body='{}'")
    def test_register_validation_and_finalization_atomicity(self):
        sid=self.j.preview(fixture())['session']
        with self.assertRaises(ValueError):self.j.register_get({'id':sid})
        self.j.reveal(revealed(sid))
        d=self.j.register_get({'id':sid})['draft']
        d['turns']=[{'turn':1,'opp':[{'slot':6,'actionType':'move','move':'Unknown'}]}]
        with self.assertRaises(ValueError):self.j.register_save({'id':sid,'expectedRevision':0,'draft':d})
        d['turns']=[];d['actualBring']=[1,2,5,6];d['actualLead']=[5,6]
        with self.assertRaises(ValueError):self.j.feedback({**feedback(sid),'register':{'expectedRevision':0,'draft':d}})
        self.assertNotIn('feedback',self.j.read(sid));self.assertEqual(self.j.register_get({'id':sid})['revision'],0)
        self.j.feedback({**feedback(sid,selection='unknown',lead='unknown',turn='unknown',plan='own',adherence='no'),
                         'register':{'expectedRevision':0,'draft':d}})
        self.assertTrue(self.j.register_get({'id':sid})['selectionConflicts']['bring'])
    def test_feedback_draft_is_not_final_evidence_and_history_quality_is_filtered(self):
        sid=self.j.preview(fixture())['session'];self.j.reveal(revealed(sid))
        d=self.j.register_get({'id':sid})['draft'];d['feedbackDraft']['result']='win';d['feedbackDraft']['notes']='pending'
        d['actualBring']=[1,2,3,4];d['actualLead']=[1,2];d['turns']=[{'turn':1}]
        self.j.register_save({'id':sid,'expectedRevision':0,'draft':d})
        self.assertNotIn('feedback',self.j.read(sid))
        h=self.j.product_history({'registerState':'draft','analytics':True})
        self.assertEqual(h['matched'],1);self.assertEqual(h['results'],{'pending':1});self.assertEqual(h['rows'][0]['registerTurns'],1)
        self.assertEqual(h['analytics']['registerQuality']['confirmedSelection'],1)
        self.assertEqual(self.j.register_get({'id':sid})['draft']['feedbackDraft']['notes'],'pending')
        self.j.feedback({**feedback(sid,result='loss'),'register':{'expectedRevision':1,'draft':d}})
        self.assertEqual(self.j.register_get({'id':sid})['draft']['feedbackDraft']['result'],'loss')
        self.assertEqual(self.j.product_history({'registerState':'draft'})['matched'],0)
        self.assertEqual(self.j.product_history({'registerState':'final'})['matched'],1)
        self.j.register_save({'id':sid,'expectedRevision':2,'draft':d,'reason':'Correct observations'})
        self.assertEqual(self.j.register_get({'id':sid})['draft']['feedbackDraft']['result'],'loss')
        self.assertEqual(self.j.product_history({'registerState':'correction'})['matched'],1)
    def test_manual_rival_observations_are_distinct_and_unknown_turns_remain_unknown(self):
        sid=self.j.preview(fixture())['session'];self.j.reveal(revealed(sid))
        d=self.j.register_get({'id':sid})['draft']
        d['rivalBack']=[5]
        d['rivalObservations']=[{'slot':3,'moves':['Protect'],'ability':'Reported ability','mega':False}]
        d['turns']=[{'turn':1,'opp':[{'slot':3,'actionType':'move','move':'Hit','ability':'Other reported ability'}]}]
        d['outcomeCause']='RNG'
        r=self.j.register_save({'id':sid,'expectedRevision':0,'draft':d})
        self.assertEqual(r['draft']['rivalBack'],[5]);self.assertEqual(r['draft']['outcomeCause'],'RNG')
        self.assertEqual([x['source'] for x in r['facts']],['manual','timeline'])
        self.assertIsNone(r['facts'][0]['turn']);self.assertIs(r['facts'][0]['mega'],False)
        self.assertEqual(r['facts'][1]['turn'],1)
        self.assertEqual([x['ability'] for x in r['facts']],['Reported ability','Other reported ability'])
        d['rivalBack']=[3]
        with self.assertRaises(ValueError):self.j.register_save({'id':sid,'expectedRevision':1,'draft':d})
    def test_register_adherence_translates_real_engine_action_categories(self):
        from native_register import action_comparison,blank_register,normalize_register
        sid=self.j.preview(fixture())['session']
        plan={'actions':[{'actor':'o1','kind':'damage','move':'hit','moveName':'Hit','target':'r3','targetName':'c'},
                         {'actor':'o2','kind':'tailwind','move':'tailwind','moveName':'Tailwind','target':None}]}
        r=revealed(sid,read={'best':plan,'alternative':None})
        d=blank_register();d['turns']=[{'turn':1,'our':[{'slot':1,'actionType':'move','move':'Hit','targetRef':'r3'},
                       {'slot':2,'actionType':'move','move':'Tailwind'}]}]
        d=normalize_register(d,fixture(),r['live'])
        self.assertEqual(action_comparison(d,r['live'])['primary']['matched'],2)
        for kind in ('protect','boost','taunt','screen','redirect','help','parting','trickroom'):
            plan['actions'][1]['kind']=kind
            self.assertEqual(action_comparison(d,r['live'])['primary']['matched'],2,kind)
        plan['actions'][0]['replacement']='o4'
        self.assertEqual(action_comparison(d,r['live'])['primary']['unknown'],1)
        plan['actions'][1]={'actor':'o2','kind':'unavailable','move':None,'moveName':'Sin acción disponible'}
        self.assertEqual(action_comparison(d,r['live'])['primary']['unknown'],2)
        d['turns'][0]['our'][0]['move']='Different'
        self.assertEqual(action_comparison(d,r['live'])['primary']['mismatch'],1)
    def test_observation_comparison_never_infers_targets_or_attempted_moves(self):
        sid=self.j.preview(fixture())['session']
        plan={'actions':[{'actor':'o1','kind':'move','moveName':'Hit','target':'r3','targetName':'c'},
                         {'actor':'o2','kind':'switch','replacement':'o4'}]}
        self.j.reveal(revealed(sid,read={'best':plan,'alternative':None}))
        d=self.j.register_get({'id':sid})['draft']
        d['turns']=[{'turn':1,'our':[{'slot':1,'actionType':'move','move':'hit','target':'c'},
                                      {'slot':2,'actionType':'switch','switchTo':4}]}]
        result=self.j.register_save({'id':sid,'expectedRevision':0,'draft':d})['adherence']['primary']
        self.assertEqual((result['matched'],result['unknown'],result['mismatch']),(1,1,0))
        d['turns'][0]['our'][0]['targetRef']='r3'
        result=self.j.register_save({'id':sid,'expectedRevision':1,'draft':d})['adherence']['primary']
        self.assertEqual((result['matched'],result['unknown'],result['mismatch']),(2,0,0))
        d['turns'][0]['our'][0]['targetRef']='o3'
        result=self.j.register_save({'id':sid,'expectedRevision':2,'draft':d})['adherence']['primary']
        self.assertEqual((result['matched'],result['unknown'],result['mismatch']),(1,0,1))
        d['turns'][0]['our'][0]={'slot':1,'actionType':'none','attemptedMove':'hit'}
        result=self.j.register_save({'id':sid,'expectedRevision':3,'draft':d})['adherence']['primary']
        self.assertEqual((result['matched'],result['unknown'],result['mismatch']),(1,0,1))
    def test_register_migrates_v1_without_rewriting_events(self):
        sid=self.j.preview(fixture())['session'];self.j.reveal(revealed(sid));before=self.j.read(sid)
        with self.j.db:
            self.j.db.execute('DROP TABLE native_register');self.j.db.execute('PRAGMA user_version=1')
        from native_journal import NativeJournal
        other=NativeJournal(self.path,SHA)
        try:
            self.assertEqual(other.read(sid),before)
            self.assertEqual(other.register_get({'id':sid})['revision'],0)
            self.assertEqual(other.db.execute('PRAGMA user_version').fetchone()[0],2)
        finally:other.close()
    def test_opponent_observations_use_finalized_revision_as_of_preview_not_current_state(self):
        def record(season='M-9',move='Hit',final=True):
            p=fixture(season=season);p['input']['rivalDraft']={'members':[{'moves':['Not observed']}]}
            sid=self.j.preview(p)['session'];self.j.reveal(revealed(sid))
            d=self.j.register_get({'id':sid})['draft']
            d['rivalBack']=[5]
            d['turns']=[{'turn':1,'opp':[{'slot':3,'actionType':'move','move':move}]},{'turn':2,'opp':[{'slot':3,'actionType':'move','move':move},{'slot':4,'actionType':'none','attemptedMove':'Protect'}]}]
            d['rivalObservations']=[{'slot':3,'moves':[move],'ability':'Reported ability','item':'Reported item'}]
            self.j.register_save({'id':sid,'expectedRevision':0,'draft':d})
            if final:self.j.feedback({**feedback(sid),'register':{'expectedRevision':1,'draft':d}})
            return sid,d
        early,d=record();record(season='M-8',move='Old move');pending,dp=record(move='Pending',final=False)
        # Correction available before target is used; later correction is not.
        d['rivalObservations'][0]['item']='Corrected item'
        self.j.register_save({'id':early,'expectedRevision':2,'draft':d,'reason':'Early review'})
        target=self.j.preview(fixture())['session']
        first=self.j.opponent_observations({'id':target})
        self.assertEqual(first['previewId'],target)
        self.assertEqual(first['previewSha256'],self.j.read(target)['preview']['sha256'])
        d['rivalObservations'][0]['item']='Future correction'
        self.j.register_save({'id':early,'expectedRevision':3,'draft':d,'reason':'Later review'})
        self.j.feedback({**feedback(pending),'register':{'expectedRevision':1,'draft':dp}})
        self.assertEqual(first,self.j.opponent_observations({'id':target}))
        rows={r['name']:r for r in first['rows']}
        self.assertEqual(first['sessions'],{'sameSeason':1,'otherSeason':1})
        same=rows['c']['sameSeason']
        self.assertEqual((same['previews'],same['lead'],same['observedBack']),(1,1,0))
        self.assertEqual(same['moves']['labels'],[{'label':'Hit','sessions':1}])
        self.assertEqual(same['items']['labels'],[{'label':'Corrected item','sessions':1}])
        self.assertEqual(rows['c']['otherSeason']['moves']['labels'],[{'label':'Old move','sessions':1}])
        self.assertEqual(rows['d']['sameSeason']['moves']['labels'],[])
        self.assertEqual(rows['d']['sameSeason']['attemptedMoves']['labels'],[{'label':'Protect','sessions':1}])
        self.assertEqual(rows['e']['sameSeason']['observedBack'],1)
        self.assertFalse(first['rankingActive']);self.assertIsNone(first['probabilities'])
        self.assertNotIn('Not observed',json.dumps(first))
    def test_observation_quality_respects_cutoff_without_rewriting_declared_feedback(self):
        plan={'key':'real-plan','actions':[{'actor':'o1','kind':'damage','move':'hit','moveName':'Hit','target':'r3'},
              {'actor':'o2','kind':'protect','move':'protect','moveName':'Protect'}]}
        def record(action='move'):
            sid=self.j.preview(fixture())['session'];self.j.reveal(revealed(sid,read={'best':plan,'alternative':None}))
            d=self.j.register_get({'id':sid})['draft'];d['actualBring']=[1,2,3,4];d['actualLead']=[1,2]
            d['turns']=[{'turn':1,'our':[{'slot':1,'actionType':action,**({'move':'Hit','targetRef':'r3'} if action=='move' else {'attemptedMove':'Hit','noActionReason':'flinch'})},
                         {'slot':2,'actionType':'move','move':'Protect'}]}]
            self.j.feedback({**feedback(sid,turn='yes'),'register':{'expectedRevision':0,'draft':d}})
            return sid,d
        early,d=record();record('none')
        target=self.j.preview(fixture())['session'];self.j.reveal(revealed(target,read={'best':plan,'alternative':None}))
        a=self.j.evidence({'id':target});b=self.j.live_evidence({'id':target})
        self.assertEqual(a['observationQuality']['turn'],{'confirmed':1,'unconfirmed':1,'contradicted':0,'notAttributed':0})
        self.assertEqual(b['plans']['primary']['observationQuality'],a['observationQuality']['turn'])
        d['turns'][0]['our'][0]['move']='Different'
        self.j.register_save({'id':early,'expectedRevision':1,'draft':d,'reason':'Correct observed move'})
        self.assertEqual(a,self.j.evidence({'id':target}));self.assertEqual(b,self.j.live_evidence({'id':target}))
        later=self.j.preview(fixture())['session'];self.j.reveal(revealed(later,read={'best':plan,'alternative':None}))
        c=self.j.evidence({'id':later});self.assertEqual(c['observationQuality']['turn']['contradicted'],1)
        self.assertEqual(c['feedback']['turn']['yes'],2)
        self.assertEqual(self.j.read(early)['feedback']['body']['turn'],'yes')
    def test_feedback_cutoff_and_attribution_are_separate(self):
        early=self.j.preview(fixture())['session'];self.j.reveal(revealed(early));self.j.feedback(feedback(early))
        own=self.j.preview(fixture())['session'];self.j.reveal(revealed(own,bring=[1,2,3,5]));self.j.feedback(feedback(own,plan='own'))
        other=self.j.preview(fixture(season='M-8'))['session'];self.j.reveal(revealed(other));self.j.feedback(feedback(other))
        late=self.j.preview(fixture())['session']
        cutoff=self.j.preview(fixture())['session']
        self.j.reveal(revealed(late));self.j.feedback(feedback(late))
        report=self.j.evidence({'id':cutoff})
        self.assertEqual(report['sample'],2)
        self.assertEqual(report['feedback']['selection'],{'yes':1,'partial':0,'no':0,'unknown':0,'notAttributed':1})
        self.assertEqual(report['feedback']['lead']['notAttributed'],1)
        self.assertEqual(report['feedback']['turn']['no'],1)
        self.assertEqual(report['feedback']['turn']['notAttributed'],1)
        self.assertEqual(report['resultSecondary']['win'],2)
        self.assertFalse(report['rankingActive'])
    def test_partial_feedback_and_plan_attribution_exact_preview(self):
        a=self.j.preview(fixture())['session']
        self.j.reveal(revealed(a))
        self.j.feedback(feedback(a,selection='partial',lead='partial',turn='partial',adherence='yes',result='loss'))
        b=self.j.preview(fixture())['session']
        self.j.reveal(revealed(b,read={'best':{'actions':[]},'alternative':{'actions':[]}}))
        self.j.feedback(feedback(b,plan='alternative',turn='partial',adherence='partial'))
        different=fixture();different['input']['rivals']=['a','b','c','d','e','g']
        c=self.j.preview(different)['session'];self.j.reveal(revealed(c));self.j.feedback(feedback(c))
        target=self.j.preview(fixture())['session'];r=self.j.evidence({'id':target})
        self.assertEqual(r['sample'],3);self.assertEqual(r['feedback']['selection']['partial'],1)
        self.assertEqual(r['feedback']['lead']['partial'],1);self.assertEqual(r['feedback']['turn']['partial'],1)
        self.assertEqual(r['turnByPlan']['primary']['partial'],1)
        self.assertEqual(r['turnByPlan']['alternative']['notAttributed'],1)
        self.assertEqual(r['exactPreview']['sample'],2)
        self.assertEqual(r['exactPreview']['feedback']['selection']['partial'],1)
        self.assertFalse(r['rankingActive'])
    def test_reject_invalid_catalog_selection_and_plan(self):
        p=fixture();p['input']['catalogSha256']='b'*64
        with self.assertRaises(ValueError):self.j.preview(p)
        sid=self.j.preview(fixture())['session']
        with self.assertRaises(ValueError):self.j.reveal(revealed(sid,lead=[1,6]))
        self.j.reveal(revealed(sid))
        with self.assertRaises(ValueError):self.j.feedback(feedback(sid,plan='alternative'))
    def test_revision_and_policy_isolate_feedback_without_migration(self):
        old=self.j.preview(fixture())['session'];self.j.reveal(revealed(old));self.j.feedback(feedback(old))
        p=fixture();p['input']['engineRevision']=UNIFIED_REVISION;p['preview']['revision']=UNIFIED_REVISION
        p['preview']['scope']['settings']={'policy':'fixed'}
        a=self.j.preview(p)['session']
        with self.assertRaisesRegex(ValueError,'revision'):self.j.reveal(revealed(a))
        self.j.reveal(revealed(a,revision=UNIFIED_REVISION));self.j.feedback(feedback(a,turn='partial'))
        target=self.j.preview(p)['session'];r=self.j.evidence({'id':target})
        self.assertEqual(r['sample'],1);self.assertEqual(r['feedback']['turn']['partial'],1)
        self.assertEqual(r['revision'],UNIFIED_REVISION)
        other=fixture();other['input']['engineRevision']=UNIFIED_REVISION;other['preview']['revision']=UNIFIED_REVISION
        other['preview']['scope']['settings']={'policy':'different'}
        self.assertEqual(self.j.evidence({'id':self.j.preview(other)['session']})['sample'],0)
        self.assertEqual(self.j.read(old)['preview']['body']['preview']['revision'],REVISION)
    def test_live_evidence_exact_actions_cutoff_and_adherence(self):
        plan={'key':'o1:hit:r3|o2:protect:', 'actions':[{'actor':'o1','move':'hit','target':'r3'},{'actor':'o2','move':'protect'}]}
        other={'key':'different','actions':[{'actor':'o1','move':'wave'},{'actor':'o2','move':'protect'}]}
        def record(draft=None,plan_used='primary',turn='yes',adherence='yes',reveal=None):
            p=fixture()
            if draft is not None:p['input']['rivalDraft']=draft
            sid=self.j.preview(p)['session']
            live=revealed(sid,read={'best':plan,'alternative':other},**(reveal or {}))
            self.j.reveal(live)
            self.j.feedback(feedback(sid,plan=plan_used,turn=turn,adherence=adherence))
        for _ in range(5):record()
        record(turn='partial');record(adherence='partial');record(plan_used='alternative')
        record(draft={'members':[{'name':'different'}]})
        record(reveal={'reveal':[3,5]})
        target=self.j.preview(fixture())['session']
        record()
        with self.assertRaisesRegex(ValueError,'reveal'):self.j.live_evidence({'id':target})
        self.j.reveal(revealed(target,read={'best':other,'alternative':plan}))
        r=self.j.live_evidence({'id':target})
        self.assertEqual(r['matchedSessions'],8)
        a=r['plans']['alternative'];self.assertEqual(a['yes'],5);self.assertEqual(a['partial'],1)
        self.assertEqual(a['notAttributed'],2);self.assertEqual(a['binarySample'],5)
        self.assertLess(a['workedInterval95'][0],1);self.assertEqual(a['workedInterval95'][1],1)
        self.assertEqual(r['plans']['primary']['yes'],1)
        self.assertIsNone(r['plans']['primary']['workedInterval95'])
        self.assertFalse(r['rankingActive'])
    def test_optional_feedback_notes_preserved_without_changing_labels(self):
        sid=self.j.preview(fixture())['session'];self.j.reveal(revealed(sid))
        with self.assertRaisesRegex(ValueError,'notes'):self.j.feedback({**feedback(sid),'notes':'x'*2001})
        self.j.feedback({**feedback(sid,turn='partial'),'notes':'Observed action; no inferred learning.'})
        stored=self.j.detail({'id':sid})['events']['feedback']['body']
        self.assertEqual(stored['notes'],'Observed action; no inferred learning.')
        self.assertEqual(stored['turn'],'partial')
        self.assertEqual(self.j.export_sessions()[0]['events']['feedback']['body'],stored)
    def test_export_includes_all_sessions_and_checks_byte_bound(self):
        ids=[self.j.preview(fixture())['session'] for _ in range(52)]
        self.j.reveal(revealed(ids[0]));self.j.feedback(feedback(ids[0]))
        rows=self.j.export_sessions()
        self.assertEqual(len(rows),52)
        self.assertEqual({r['events']['preview']['session'] for r in rows},set(ids))
        self.assertEqual(next(r for r in rows if r['events']['preview']['session']==ids[0]),self.j.detail({'id':ids[0]}))
        with self.assertRaisesRegex(ValueError,'byte limit'):self.j.export_sessions(max_bytes=1)
    def test_reopen_preserves_events_and_separate_store(self):
        sid=self.j.preview(fixture())['session']
        other=NativeJournal(self.path,SHA)
        try:self.assertEqual(other.read(sid),self.j.read(sid))
        finally:other.close()
    def test_tampering_detected_even_after_external_trigger_removal(self):
        sid=self.j.preview(fixture())['session']
        with self.j.db:
            self.j.db.execute('DROP TRIGGER native_no_update')
            self.j.db.execute("UPDATE native_events SET body='{}'")
        with self.assertRaises(RuntimeError):self.j.read(sid)
if __name__=='__main__':unittest.main()
