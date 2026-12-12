"""No-history shadow evidence, strict decision-time context and candidate attribution."""
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from decision_snapshot import capture_input, complete_record
from session_store import Journal
from learning_shadow import report


def decision(j, rivals='UVWXYZ', season='S', live=False):
    metadata={'engine':52,'knowledge':'K','season':season,'history':0,'rivals':list(rivals)}
    effective={'historyCount':0,'team':{'members':[{'name':n,'moves':['Protect']} for n in 'ABCDEF']}}
    preview={'rows':[{'rank':1,'names':list('ABCD'),'lead':list('AB'),'turn':'protect','turnAlternative':'attack'}, {'rank':2,'names':list('ABCE'),'lead':list('AC'),'turn':'other'}]}
    record=complete_record(capture_input('preview',{'metadata':metadata,'effective':effective,'provenance':{'referenceSha256':'ref'}}),preview)
    outcome={'revealed':list(rivals[:2]),'primary':'live protect','alternative':'live attack'} if live else None
    reveal=complete_record(capture_input('reveal',{'requestedLead':list(rivals[:2])},record['sha256']),outcome) if live else None
    sid=j.begin(record,preview,'R');j.complete(sid,{'referenceSha256':'ref','metadata':metadata,'preview':preview,'live':outcome,'decisionRecords':{'preview':record,'reveal':reveal}})
    return sid


def feedback(j,sid,**kwargs):
    p=dict(actual_bring=list('ABCD'),actual_lead=list('AB'),selection='worked',lead='partial',turn='failed',plan='alternative',adherence='partial',turn_decision='preview',result='win');p.update(kwargs);j.feedback(sid,**p)


class ShadowTests(unittest.TestCase):
    def test_same_preview_before_cutoff_and_dimension_separation(self):
        with tempfile.TemporaryDirectory() as d, Journal(Path(d)/'private'/'j.sqlite3') as j:
            first=decision(j);feedback(j,first)
            wrong=decision(j,rivals='UVWXYQ');feedback(j,wrong)
            season=decision(j,season='old');feedback(j,season)
            second=decision(j,rivals='ZYXWVU');r=report(j,j.read(second))
            self.assertEqual(r['matchedFeedback'],1);self.assertEqual(r['rows'][0]['selection']['worked'],1)
            self.assertEqual(r['rows'][0]['lead']['partial'],1);self.assertEqual(r['rows'][0]['turn']['preview:alternative:partial']['failed'],1)
            self.assertEqual(sum(r['rows'][1]['selection'].values()),0)
            feedback(j,second,result='loss');self.assertEqual(report(j,j.read(second)),r)
            self.assertEqual(report(j,j.read(first))['matchedFeedback'],0)
    def test_live_evidence_needs_exact_reveal_and_line(self):
        with tempfile.TemporaryDirectory() as d, Journal(Path(d)/'private'/'j.sqlite3') as j:
            first=decision(j,live=True);feedback(j,first,turn_decision='live',plan='primary',adherence='exact')
            changed=decision(j,rivals='ZYXWVU',live=True);self.assertEqual(report(j,j.read(changed))['rows'][0]['turn'],{})
            same=decision(j,live=True);self.assertEqual(report(j,j.read(same))['rows'][0]['turn']['live:primary:exact']['failed'],1)
            no_live=decision(j);self.assertEqual(report(j,j.read(no_live))['rows'][0]['turn'],{})
    def test_deviated_and_own_plan_not_tactical_evidence(self):
        with tempfile.TemporaryDirectory() as d, Journal(Path(d)/'private'/'j.sqlite3') as j:
            first=decision(j);feedback(j,first,plan='own',adherence='deviated')
            second=decision(j);r=report(j,j.read(second));self.assertEqual(r['rows'][0]['turn'],{});self.assertEqual(r['rows'][0]['selection']['worked'],1)

if __name__=='__main__':unittest.main()
