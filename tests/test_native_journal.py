import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_journal import NativeJournal,REVISION,UNIFIED_REVISION,SOURCE_REVISION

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
