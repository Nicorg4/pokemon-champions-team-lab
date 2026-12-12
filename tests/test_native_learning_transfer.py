import copy
import sys
import tempfile
import unittest
from datetime import datetime,timezone,timedelta
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_journal import NativeJournal
from native_learning_transfer import evaluate,relation,roles,similarity
from test_native_journal import fixture,revealed,feedback,SHA
from test_native_learning import PLAN,ALT

def features(body):
    own=[{'slot':i,'base':{'id':m['name'],'types':['Normal'],'stats':{'Spe':m.get('speed',100)},'abilityRoles':[]},
          'mega':None,'itemRoles':[],'roles':['kind:damage'],'build':m} for i,m in enumerate(body['input']['draft']['members'],1)]
    return {'own':own,'rival':{'kind':'source-possibilities','members':body['input']['rivals']},'modes':[{'activeMega':None,'links':[]}]}

class TransferTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.j=NativeJournal(Path(self.tmp.name)/'private'/'study.sqlite3',SHA);self.addCleanup(self.j.close)
        self.time=datetime(2026,1,1,tzinfo=timezone.utc)
        def tick():
            self.time+=timedelta(seconds=1);return self.time.isoformat(timespec='microseconds')
        self.tick=tick;clock=patch('native_journal.now',side_effect=tick);clock.start();self.addCleanup(clock.stop)
        self.ids=[]
    def record(self,bench=None,selected=None,season='M-9',yes=True,plan='primary',adherence='yes',opponent=None,confirmed=True):
        p=fixture(season=season)
        if bench is not None:p['input']['draft']['members'][5]['item']=bench
        if selected is not None:p['input']['draft']['members'][0]['speed']=selected
        if opponent:p['input']['rivals'][-1]=opponent
        sid=self.j.preview(p)['session'];self.ids.append(sid)
        self.j.reveal(revealed(sid,read={'best':PLAN,'alternative':ALT}))
        label='yes' if yes else 'no'
        d=self.j.register_get({'id':sid})['draft'];f=feedback(sid,selection=label,lead=label,turn=label,plan=plan,adherence=adherence,result='loss' if yes else 'win')
        if confirmed:
            d.update(actualBring=[1,2,3,4],actualLead=[1,2],turns=[{'turn':1,'our':[{'slot':1,'actionType':'move','move':'Hit','targetRef':'r3'},{'slot':2,'actionType':'move','move':'Protect'}]}])
            f['register']={'expectedRevision':0,'draft':d}
        self.j.feedback(f);return sid,d
    def study(self,as_of=None,limit=200):
        records=[(self.j.read(s),self.j._register_read(s,self.j.read(s))) for s in self.ids]
        fs={e['preview']['session']:features(e['preview']['body']) for e,_ in records}
        return evaluate(records,fs,as_of or self.tick(),limit)
    def test_bench_transfer_adds_coverage_without_changing_exact(self):
        for n in range(5):self.record(bench=str(n))
        self.record(bench='target',yes=False)
        r=self.study(limit=1)
        for d in r['dimensions'].values():
            self.assertEqual(d['eligible'],1)
            self.assertEqual(d['methods']['exact']['scored'],0)
            self.assertEqual(d['methods']['combined']['scored'],1)
            self.assertAlmostEqual(d['methods']['combined']['meanPrediction'],6/7)
            self.assertEqual(d['pairedVsExact']['combined']['additionalCoverage'],1)
            self.assertEqual(d['pairedVsExact']['combined']['count'],0)
            self.assertIsNone(d['pairedVsExact']['combined']['meanBrierDelta'])
            self.assertAlmostEqual(d['pairedVsExact']['combined']['additionalCoverageBrier'],(6/7)**2)
            self.assertEqual(d['pairedVsExact']['combined']['additionalCoverageConstantHalfBrier'],.25)
            self.assertEqual(d['comparisonReadiness']['combined'],'no-paired-evidence')
            self.assertFalse(d['promotionEligible'])
    def test_same_roles_changed_selected_build_never_transfers_credit(self):
        for n in range(5):self.record(selected=101+n)
        self.record(selected=120)
        r=self.study(limit=1)
        for d in r['dimensions'].values():
            self.assertEqual(d['changedSelectedComparisons'],5);self.assertEqual(d['sameRoleSignatureComparisons'],5)
            self.assertEqual(d['selectedChangeKinds']['stats'],5)
            self.assertEqual(d['changedSelectedCredit'],0);self.assertEqual(d['methods']['combined']['scored'],0)
    def test_cutoff_season_opponent_and_correction(self):
        sid,d=self.record(bench='early')
        for n in range(4):self.record(bench=str(n))
        self.record(bench='other',season='M-8');self.record(bench='other',opponent='g')
        self.record(bench='target',yes=False)
        cutoff=self.tick();before=self.study(cutoff,1)
        self.assertEqual(before['dimensions']['tactical']['methods']['combined']['scored'],1)
        d['turns'][0]['our'][0]['move']='Other'
        self.j.register_save({'id':sid,'expectedRevision':1,'draft':d,'reason':'Later observed correction'})
        self.record(bench='future')
        self.assertEqual(self.study(cutoff,1),before)
        later=self.study(limit=1)
        self.assertEqual(later['dimensions']['tactical']['methods']['combined']['scored'],1)
        self.assertEqual(later['dimensions']['tactical']['methods']['combined']['meanPriorLabels'],5)
    def test_fixed_recency_windows_and_paired_comparison(self):
        for _ in range(5):self.record()
        self.time+=timedelta(days=100)
        self.record(yes=False)
        r=self.study(limit=1)
        for d in r['dimensions'].values():
            self.assertEqual(d['methods']['exact']['scored'],1);self.assertEqual(d['methods']['combined']['scored'],1)
            self.assertEqual(d['pairedVsExact']['combined']['meanBrierDelta'],0)
            self.assertEqual(d['comparisonReadiness']['combined'],'paired-evidence-descriptive-only')
            self.assertFalse(d['promotionEligible'])
            for m in ('combined30d','combined90d'):
                self.assertEqual(d['methods'][m]['scored'],0)
                self.assertEqual(d['pairedVsExact'][m]['lostCoverage'],1)
                self.assertEqual(d['pairedRecencyVsCombined'][m]['lostCoverage'],1)
    def test_recency_effect_is_paired_against_combined_not_exact(self):
        for n in range(5):self.record(bench='old'+str(n),yes=False)
        self.time+=timedelta(days=100)
        for n in range(5):self.record(bench='recent'+str(n),yes=True)
        self.record(bench='target',yes=True)
        r=self.study(limit=1)
        for d in r['dimensions'].values():
            self.assertEqual(d['methods']['exact']['scored'],0)
            self.assertAlmostEqual(d['methods']['combined']['meanPrediction'],.5)
            self.assertAlmostEqual(d['methods']['combined30d']['meanPrediction'],6/7)
            paired=d['pairedRecencyVsCombined']['combined30d']
            self.assertEqual(paired['count'],1);self.assertAlmostEqual(paired['meanBrierDelta'],(1/7)**2-.25)
            self.assertEqual(d['pairedVsExact']['combined30d']['count'],0)
            self.assertFalse(d['promotionEligible'])
    def test_own_and_partial_plan_excluded_only_from_tactical(self):
        for n in range(3):self.record(bench=str(n),plan='own',adherence='no')
        for n in range(2):self.record(bench='p'+str(n),adherence='partial')
        self.record(bench='target')
        r=self.study(limit=1)
        self.assertEqual(r['dimensions']['selection']['methods']['combined']['scored'],1)
        self.assertEqual(r['dimensions']['tactical']['methods']['combined']['scored'],0)

if __name__=='__main__':unittest.main()
