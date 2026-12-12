import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path
from datetime import datetime,timezone,timedelta
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_journal import NativeJournal
from audit_native_learning import audit,audit_pack
from test_native_journal import fixture,revealed,feedback,SHA
from test_native_learning import PLAN,ALT

class WalkForwardTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name);self.j=NativeJournal(self.root/'private'/'native.sqlite3',SHA);self.addCleanup(self.j.close)
        self.t=datetime(2026,1,1,tzinfo=timezone.utc)
        def tick():
            self.t+=timedelta(seconds=1)
            return self.t.isoformat(timespec='microseconds')
        self.tick=tick;self.clock=patch('native_journal.now',side_effect=tick)
        self.clock.start();self.addCleanup(self.clock.stop)
    def record(self,*,yes=True,result='loss',confirmed=True,plan='primary',adherence='yes',p=None):
        sid=self.j.preview(p or fixture())['session']
        self.j.reveal(revealed(sid,read={'best':PLAN,'alternative':ALT}))
        d=self.j.register_get({'id':sid})['draft']
        f=feedback(sid,selection='yes' if yes else 'no',lead='yes' if yes else 'no',turn='yes' if yes else 'no',
                   plan=plan,adherence=adherence,result=result)
        if confirmed:
            d['actualBring']=[1,2,3,4];d['actualLead']=[1,2]
            d['turns']=[{'turn':1,'our':[{'slot':1,'actionType':'move','move':'Hit','targetRef':'r3'},
                                           {'slot':2,'actionType':'move','move':'Protect'}]}]
            f['register']={'expectedRevision':0,'draft':d}
        self.j.feedback(f)
        return sid,d
    def test_prior_only_and_fixed_diagnostic(self):
        for _ in range(5):self.record(yes=True,result='loss')
        self.record(yes=False,result='win')
        at=self.tick();r=audit(self.j,at)
        for d in r['dimensions'].values():
            self.assertEqual(d['eligible'],6);self.assertEqual(d['scored'],1)
            self.assertEqual(d['meanPriorBinarySample'],5)
            self.assertAlmostEqual(d['meanPrediction'],6/7)
            self.assertEqual(d['observedYesRate'],0);self.assertAlmostEqual(d['brier'],(6/7)**2)
        self.assertFalse(r['rankingActive']);self.assertFalse(r['confidenceCalibrated'])
        self.record(yes=True);self.assertEqual(audit(self.j,at),r)
        short=audit(self.j,at,limit=1);self.assertTrue(short['targetsTruncated'])
        self.assertEqual(short['dimensions']['selection']['scored'],1)
    def test_cold_start_and_exclusion(self):
        self.record(confirmed=False)
        self.record(plan='own',adherence='no')
        p=fixture();p['input']['draft']['members'][0]['item']='new'
        self.record(p=p)
        r=audit(self.j,self.tick())
        self.assertEqual(r['dimensions']['tactical']['excluded'],{'unconfirmed':1,'own-or-unknown':1})
        self.assertEqual(r['dimensions']['tactical']['eligible'],1)
        self.assertEqual(r['dimensions']['tactical']['scored'],0)
        self.assertIsNone(r['dimensions']['tactical']['brier'])
        self.assertEqual(r['dimensions']['selection']['eligible'],2)
    def test_later_correction_never_changes_earlier_audit(self):
        for _ in range(5):self.record()
        sid,d=self.record(yes=False)
        at=self.tick();r=audit(self.j,at)
        d['turns'][0]['our'][0]['move']='Other'
        self.j.register_save({'id':sid,'expectedRevision':1,'draft':d,'reason':'Correct observed move'})
        self.assertEqual(audit(self.j,at),r)
        later=audit(self.j,self.tick())
        self.assertEqual(later['dimensions']['tactical']['excluded']['contradicted'],1)
        self.assertEqual(later['dimensions']['tactical']['scored'],0)
        self.assertEqual(later['dimensions']['selection'],r['dimensions']['selection'])
    def test_pack_roundtrip_and_tamper_refusal(self):
        self.record()
        pack={'format':'team-lab-trial-evidence-v1','exportedAt':self.tick(),'currentCatalogSha256':SHA,
              'sourceBackup':None,'sessions':self.j.export_sessions(),'draftRevisions':[],'learningActive':False}
        path=self.root/'evidence.json';path.write_text(json.dumps(pack));before=path.read_bytes()
        r=audit_pack(path);self.assertTrue(r['sessionHashChainsVerified']);self.assertEqual(r['evaluatedTargets'],1)
        self.assertEqual(path.read_bytes(),before)
        bad=copy.deepcopy(pack);bad['sessions'][0]['events']['feedback']['body']['turn']='no'
        path.write_text(json.dumps(bad))
        with self.assertRaisesRegex(ValueError,'hash'):audit_pack(path)

if __name__=='__main__':unittest.main()
