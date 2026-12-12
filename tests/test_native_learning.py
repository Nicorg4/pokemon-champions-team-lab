import copy
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_journal import NativeJournal,REVISION
from native_learning import boundary,bucket,attribute,summarize,plan_identity,evidence_quality
from test_native_journal import fixture,revealed,feedback,SHA

PLAN={'key':'o1:hit:r3|o2:protect:', 'actions':[
    {'actor':'o1','kind':'damage','move':'hit','moveName':'Hit','target':'r3'},
    {'actor':'o2','kind':'protect','move':'protect','moveName':'Protect','target':None}]}
ALT={'key':'o1:wave:r4|o2:protect:', 'actions':[
    {'actor':'o1','kind':'damage','move':'wave','moveName':'Wave','target':'r4'},PLAN['actions'][1]]}

class NativeLearningTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.j=NativeJournal(Path(self.tmp.name)/'private'/'native.sqlite3',SHA);self.addCleanup(self.j.close)
    def preview(self,p=None):
        return self.j.preview(p or fixture())['session']
    def reveal(self,sid,**kwargs):
        self.j.reveal(revealed(sid,read={'best':PLAN,'alternative':ALT},**kwargs))
    def record(self,*,p=None,confirmed=True,plan='primary',adherence='yes',result='loss',selection='yes',lead='partial',turn='no',**override):
        sid=self.preview(p);self.reveal(sid,**override)
        f=feedback(sid,plan=plan,adherence=adherence,result=result,selection=selection,lead=lead,turn=turn)
        d=self.j.register_get({'id':sid})['draft']
        if confirmed:
            live=self.j.read(sid)['reveal']['body']
            d['actualBring']=live['bring'];d['actualLead']=live['lead']
            d['turns']=[{'turn':1,'our':[{'slot':1,'actionType':'move','move':'Wave' if plan=='alternative' else 'Hit','targetRef':'r4' if plan=='alternative' else 'r3'},
                                           {'slot':2,'actionType':'move','move':'Protect'}]}]
            f['register']={'expectedRevision':0,'draft':d}
        self.j.feedback(f);return sid,d
    def shadow(self,sid,phase='preview'):
        return self.j.learning_shadow({'id':sid,'phase':phase})
    def test_dimension_separation_and_no_wl_inference(self):
        self.record(result='win');self.record(result='loss');self.record(confirmed=False,turn='yes')
        self.record(plan='own',adherence='no',turn='yes')
        target=self.preview();p=self.shadow(target);row=p['rows'][0]
        self.assertEqual(row['selection']['confirmed']['yes'],3)
        self.assertEqual(row['selection']['unconfirmed']['yes'],1)
        self.assertEqual(row['leadEvidence']['confirmed']['partial'],3)
        self.assertEqual(p['plans'],{})
        self.reveal(target);r=self.shadow(target,'live')['plans']['primary']['evidence']
        self.assertEqual(r['confirmed']['no'],2)
        self.assertEqual(r['unconfirmed']['yes'],1)
        self.assertEqual(r['excluded']['own-unknown-or-invalid-plan'],1)
        self.assertFalse(p['learningActive']);self.assertEqual(p,self.shadow(target))
    def test_context_isolation_and_candidate_attribution(self):
        self.record(confirmed=False)
        for edit in ('build','opponent','season','settings'):
            p=fixture()
            if edit=='build':p['input']['draft']['members'][0]['item']='Different'
            if edit=='opponent':p['input']['rivals'][0]='Different'
            if edit=='season':p['input']['season']='M-8'
            if edit=='settings':p['preview']['scope']['settings']={'ownPlans':2}
            self.record(p=p,confirmed=False)
        p=fixture();p['preview']['ranking'].append({'bring':[1,2,3,5],'lead':[1,2],'mega':None})
        sid=self.preview(p);r=self.shadow(sid)
        self.assertEqual(r['matchedSessions'],1)
        self.assertEqual(r['rows'][1]['selection']['excluded']['different-recommendation'],1)
        self.assertEqual(r['rows'][1]['selection']['state'],'no-usable-evidence')
        cold=fixture();cold['input']['draft']['members'][0]['item']='New'
        self.assertEqual(self.shadow(self.preview(cold))['matchedSessions'],0)
    def test_cutoff_correction_and_plan_role_swap(self):
        old,d=self.record(plan='alternative',turn='yes')
        target=self.preview();self.reveal(target)
        before=self.shadow(target,'live')
        self.assertEqual(before['plans']['alternative']['evidence']['confirmed']['yes'],1)
        d['turns'][0]['our'][0]['move']='Hit'
        self.j.register_save({'id':old,'expectedRevision':1,'draft':d,'reason':'Correct executed move'})
        self.assertEqual(self.shadow(target,'live'),before)
        later=self.preview();self.j.reveal(revealed(later,read={'best':ALT,'alternative':PLAN}))
        r=self.shadow(later,'live')['plans']['primary']['evidence']
        self.assertEqual(r['contradicted']['yes'],1);self.assertEqual(r['confirmedBinarySample'],0)
        self.assertIsNone(r['confirmedWorkedInterval95'])
        self.j.feedback(feedback(target))
        self.assertEqual(self.shadow(target,'live'),before)
    def test_start_boundary_and_cold_start(self):
        with patch('native_journal.now',side_effect=['2026-01-01T00:00:01.000000+00:00','2026-01-01T00:00:02.000000+00:00','2026-01-01T00:00:03.000000+00:00']):
            self.record(confirmed=False)
        p=fixture();p['input']['decisionTimestamp']='2026-01-01T00:00:02Z'
        with patch('native_journal.now',return_value='2026-01-01T00:00:04.000000+00:00'):
            target=self.preview(p)
        r=self.shadow(target);self.assertEqual(r['cutoffKind'],'client-start-conservative');self.assertEqual(r['matchedSessions'],0)
        self.assertEqual(r['rows'][0]['selection']['state'],'no-usable-evidence')
        self.assertIsNone(r['rows'][0]['selection']['probability'])
        with self.assertRaises(ValueError):self.shadow(target,'live')
    def test_confirmed_binary_interval_is_not_model_confidence(self):
        b=bucket()
        for _ in range(20):attribute(b,'yes','unconfirmed');attribute(b,'yes','contradicted')
        for _ in range(4):attribute(b,'yes','confirmed')
        attribute(b,'partial','confirmed')
        self.assertIsNone(summarize(b)['confirmedWorkedInterval95'])
        attribute(b,'no','confirmed')
        r=summarize(b);self.assertEqual(r['confirmedBinarySample'],5)
        self.assertLess(r['confirmedWorkedInterval95'][0],.8)
        self.assertGreater(r['confirmedWorkedInterval95'][1],.8)
        self.assertIsNone(r['scoreAdjustment'])
        self.assertIsNone(plan_identity({'key':'x','actions':[]},{'lead':[1,2],'bring':[1,2,3,4]}))

    def test_invalid_action_target_and_duplicate_reserve_do_not_count(self):
        live={'bring':[1,2,3,4],'lead':[1,2],'reveal':[3,4]}
        self.assertIsNotNone(plan_identity(PLAN,live))
        for field,value in [('target','r6'),('actor','o4'),('kind','unavailable'),('replacement','o2')]:
            invalid=copy.deepcopy(PLAN);invalid['actions'][0][field]=value
            self.assertIsNone(plan_identity(invalid,live),field)
        switches={'key':'switches','actions':[{'actor':'o1','kind':'switch','replacement':'o3'},
                                             {'actor':'o2','kind':'switch','replacement':'o3'}]}
        self.assertIsNone(plan_identity(switches,live))
        switches['actions'][1]['replacement']='o4'
        self.assertIsNotNone(plan_identity(switches,live))
    def test_explicit_mega_contradiction_excludes_lead_and_turn_not_selection(self):
        sid,d=self.record(turn='yes')
        d['turns'][0]['our'][0]['mega']=True
        self.j.register_save({'id':sid,'expectedRevision':1,'draft':d,'reason':'Explicit observed Mega'})
        target=self.preview();self.reveal(target)
        p=self.shadow(target)['rows'][0]
        self.assertEqual(p['selection']['confirmed']['yes'],1)
        self.assertEqual(p['leadEvidence']['contradicted']['partial'],1)
        self.assertEqual(self.shadow(target,'live')['plans']['primary']['evidence']['contradicted']['yes'],1)

if __name__=='__main__':unittest.main()
