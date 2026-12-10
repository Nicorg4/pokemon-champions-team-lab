"""Synthetic phase, feedback and persistence tests; no private inputs."""
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from decision_snapshot import capture_input, complete_record
from session_store import Journal, timestamp


def fixture():
    metadata={'engine':52,'knowledge':'K','season':'S','history':0,'rivals':list('UVWXYZ')}
    effective={'historyCount':0,'team':{'members':[{'name':n,'moves':['Protect']} for n in 'ABCDEF']}}
    preview={'rows':[{'names':list('ABCD'),'lead':list('AB'),'turn':'protect','turnAlternative':'attack'}]}
    record=complete_record(capture_input('preview',{'metadata':metadata,'effective':effective,'provenance':{'referenceSha256':'ref'}}),preview)
    result={'referenceSha256':'ref','metadata':metadata,'preview':preview,'live':None,'decisionRecords':{'preview':record,'reveal':None}}
    return record,preview,result


class SessionStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.path=Path(self.temp.name)/'private'/'journal.sqlite3';self.j=Journal(self.path)
    def tearDown(self):
        self.j.close();self.temp.cleanup()
    def begin(self):
        record,preview,result=fixture();return self.j.begin(record,preview,'R'),result
    def completed(self):
        sid,result=self.begin();self.j.complete(sid,result);return sid,result
    def feedback(self,sid,**kwargs):
        params=dict(actual_bring=list('ABCD'),actual_lead=list('AB'),selection='worked',lead='partial',turn='failed',plan='primary',adherence='exact',turn_decision='preview',result='win');params.update(kwargs);return self.j.feedback(sid,**params)
    def test_phase_and_reopen(self):
        sid,result=self.completed()
        with self.assertRaises(ValueError): self.j.complete(sid,result)
        with self.assertRaises(ValueError): self.j.abandon(sid)
        with Journal(self.path) as reopened:
            self.assertEqual(reopened.read(sid)['complete']['payload'],result)
            self.assertEqual(reopened.path.stat().st_mode & 0o777,0o600)
        with self.assertRaises(sqlite3.IntegrityError):
            self.j.db.execute("UPDATE events SET sha256='changed' WHERE session=?",(sid,))
        self.j.db.rollback()
    def test_abandoned_cannot_be_completed_or_learn(self):
        sid,result=self.begin();self.j.abandon(sid)
        self.assertIsNotNone(self.j.read(sid)['abandoned'])
        with self.assertRaises(ValueError): self.j.complete(sid,result)
        with self.assertRaises(ValueError): self.feedback(sid)
    def test_feedback_temporal_boundary_and_context(self):
        sid,_=self.completed();before=timestamp();p=self.feedback(sid);at=self.j.read(sid)['feedback']['availableAt']
        self.assertEqual(self.j.evidence_before(p['context'],before),[])
        self.assertEqual(self.j.evidence_before(p['context'],at),[])
        self.assertEqual(self.j.summary_before({**p['context'],'season':'another'},timestamp())['records'],0)
        with self.assertRaises(ValueError):self.j.evidence_before(p['context'],'2026-01-01T00:00:00')
        summary=self.j.summary_before(p['context'],timestamp())['dimensions'];self.assertEqual(summary['selection']['worked'],1);self.assertEqual(summary['lead']['partial'],1);self.assertEqual(summary['turn']['preview:primary:exact']['failed'],1)
        with self.assertRaises(ValueError):self.feedback(sid)
    def test_unadopted_selection_and_own_plan_not_credited(self):
        sid,_=self.completed();p=self.feedback(sid,actual_bring=list('ABCE'),plan='own',adherence='deviated')
        self.assertFalse(p['selectionTested']);self.assertFalse(p['leadTested']);self.assertFalse(p['turnTested'])
        summary=self.j.summary_before(p['context'],timestamp())['dimensions'];self.assertEqual(summary['selection']['not_tested'],1);self.assertEqual(summary['turn']['not_tested'],1)
    def test_outcome_is_not_target_and_alternative_separate(self):
        for outcome in ('win','loss'):
            sid,_=self.completed();p=self.feedback(sid,plan='alternative',adherence='partial',result=outcome)
        summary=self.j.summary_before(p['context'],timestamp())['dimensions'];self.assertEqual(summary['selection']['worked'],2);self.assertEqual(summary['turn']['preview:alternative:partial']['failed'],2);self.assertEqual(summary['turn']['preview:primary:exact']['failed'],0)
        index=self.j.candidate_evidence_before(p['context'],timestamp());self.assertEqual(index['selection'][0]['feedback']['worked'],2);self.assertEqual(index['turn'][0]['key']['line'],'attack');self.assertEqual(index['turn'][0]['feedback']['failed'],2)
    def test_validation_and_replay_never_become_learning_evidence(self):
        for purpose in ('validation','replay'):
            record,preview,result=fixture();sid=self.j.begin(record,preview,'R',purpose);self.j.complete(sid,result)
            with self.assertRaises(ValueError):self.feedback(sid)
            self.assertIsNone(self.j.read(sid)['feedback'])
    def test_invalid_feedback_and_storage_path(self):
        sid,_=self.completed()
        for args in ({'actual_bring':list('ABCA')},{'actual_lead':list('AE')},{'turn_decision':'live'},{'selection':'yes'}):
            with self.assertRaises(ValueError):self.feedback(sid,**args)
        self.assertIsNone(self.j.read(sid)['feedback'])
        with self.assertRaises(ValueError):Journal(Path(self.temp.name)/'outside.sqlite3')

if __name__=='__main__':unittest.main()
