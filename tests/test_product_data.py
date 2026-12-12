import sys
import unittest
from pathlib import Path
from copy import deepcopy
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from product_data import history_page,history_detail,backup_export,session_export,team_overview

class ProductDataTests(unittest.TestCase):
    def setUp(self):
        self.source={'state':{'engineVersion':52,'dataSchemaVersion':36,'logs':[
            {'id':'a','team':'a','date':'old','season':'S1','result':'Victoria','p1':'A','turnWorked':'No','battleTimeline':{'turns':[{'private':'note'}]}},
            {'id':'b','team':'b','season':'S2','result':'Derrota','p1':'B','recommended':{'x':1}},
            {'id':'c','team':'a','season':'S2','result':'Victoria','p1':'C','selectionWorked':'Sí'},
            None]},'teams':{'a':{'members':[]}}}
    def test_pagination_keeps_source_index_and_invalid_rows(self):
        one=history_page(self.source,{'limit':2})
        self.assertEqual([r['index'] for r in one['rows']],[3,2]);self.assertFalse(one['rows'][0]['valid'])
        self.assertEqual(one['nextOffset'],2)
        two=history_page(self.source,{'offset':2,'limit':2})
        self.assertEqual([r['index'] for r in two['rows']],[1,0]);self.assertIsNone(two['nextOffset'])
    def test_filters_and_raw_feedback(self):
        r=history_page(self.source,{'team':'a','result':'Victoria','query':'C','season':'S2'})
        self.assertEqual(r['matched'],1);self.assertEqual(r['rows'][0]['id'],'c')
        self.assertEqual(r['rows'][0]['selectionWorked'],'Sí');self.assertEqual(r['rows'][0]['leadWorked'],'')
        self.assertEqual(r['results'],{'Victoria':1});self.assertEqual(r['feedback']['selectionWorked'],{'Sí':1});self.assertEqual(r['filters']['season'],['S1','S2'])
    def test_legacy_analytics_raw_slots_and_explicit_rival_evidence(self):
        row=self.source['state']['logs'][0]
        row.update(p1='A',p2='B',p3='C',p4='D',rank='Master Ball 2',matchType='Ranked',mvp='A',
                   rivals=[{'name':'X'},{'name':'X'},{'name':'Y'}],rivalLead=['Y','Z'],
                   previewRivals=['X','Y','Z','U','V','W'],recommended={'lead':['C','D']})
        self.source['state']['logs'][1].update(rank='Unranked',p2='D',rivals=[{'name':'Q'}])
        before=deepcopy(self.source)
        r=history_page(self.source,{'analytics':True,'limit':1})
        a=r['analytics'];self.assertEqual(a['matched'],4);self.assertEqual(a['valid'],3)
        self.assertEqual(a['fullBring'],1);self.assertEqual(a['fullLead'],2);self.assertEqual(a['fullPreview'],1)
        self.assertEqual(a['matchKinds'],{'unknown':2,'ranked':1,'calibration':1})
        own={x['name']:x for x in a['own']['rows']}
        self.assertEqual((own['A']['lead'],own['A']['mvp']),(1,1))
        self.assertEqual(own['C']['back'],1)
        rivals={x['name']:x for x in a['rivals']['rows']}
        self.assertEqual((rivals['X']['count'],rivals['X']['revealed']),(1,0))
        self.assertEqual(rivals['Z']['revealed'],1)
        self.assertNotIn('U',rivals);self.assertEqual(rivals['Q']['revealed'],0)
        ranked=history_page(self.source,{'analytics':True,'matchType':'ranked'})['analytics']
        self.assertEqual(ranked['valid'],1);self.assertEqual(ranked['leads']['rows'][0]['name'],['A','B'])
        self.assertEqual(self.source,before)
        with self.assertRaises(ValueError):history_page(self.source,{'matchType':'wrong'})
    def test_detail_detached_and_preserves_unknown_fields(self):
        before=deepcopy(self.source);d=history_detail(self.source,{'index':0})
        self.assertEqual(d['record'],before['state']['logs'][0])
        d['record']['battleTimeline']['turns'][0]['private']='changed'
        self.assertEqual(self.source,before)
    def test_timeline_preserves_attempted_and_resolved_actions(self):
        row=self.source['state']['logs'][0]
        row['battleTimeline']={'turns':[{'turn':1,'our':[{'name':'A','move':'','attemptedMove':'Attack','fainted':False,'target':'B','order':0}],'opp':[],'field':{'trickRoom':False}}]}
        r=history_detail(self.source,{'index':0})['timeline']
        self.assertTrue(r['available']);a=r['turns'][0]['our'][0]
        self.assertEqual(a['move'],'');self.assertEqual(a['attemptedMove'],'Attack');self.assertIs(a['fainted'],False);self.assertEqual(a['order'],0)
        self.assertIs(r['turns'][0]['field']['trickRoom'],False)
        self.assertFalse(history_detail(self.source,{'index':1})['timeline']['available'])
    def test_original_and_working_exports_distinct(self):
        working=deepcopy(self.source);working['teams']['draft-1']={}
        raw=backup_export(self.source,working,{'kind':'source'})
        copy=backup_export(self.source,working,{'kind':'working'})
        self.assertEqual(raw,self.source);self.assertEqual(copy,working)
        copy['state']['logs'].clear();self.assertEqual(len(working['state']['logs']),4)
        self.assertNotIn('draft-1',raw['teams'])
    def test_session_export_separate_format(self):
        class J:
            def read(self,id):return {'preview':{'payload':{'id':id}} if id=='yes' else None,'complete':None,'abandoned':None,'feedback':None}
        r=session_export(J(),{'id':'yes'})
        self.assertEqual(r['format'],'team-lab-journal-session-v1')
        self.assertEqual(r['events']['preview']['payload']['id'],'yes')
        with self.assertRaises(ValueError):session_export(J(),{'id':'no'})
    def test_team_overview_counts_exact_keys_and_unknown_outcomes(self):
        self.source['teams']['a']={'name':'Display A','members':[{}]*6}
        self.source['teams']['empty']={'name':'Empty','members':[{}]*6}
        self.source['state']['logs'].append({'team':'a','result':'unknown'})
        self.source['state']['logs'].append({'team':'Display A','result':'Derrota'})
        before=deepcopy(self.source);a,b=team_overview(self.source)
        self.assertEqual((a['matches'],a['wins'],a['losses'],a['unknown'],a['winRate']),(3,2,0,1,1))
        self.assertEqual(a['recentStorageOrder'],['unknown','Victoria','Victoria'])
        self.assertIsNone(b['winRate']);self.assertEqual(b['matches'],0)
        self.assertEqual(self.source,before);self.assertEqual(team_overview(None),[])
    def test_invalid_inputs(self):
        for request in [{'offset':True},{'offset':-1},{'limit':0},{'limit':51},{'query':5},{'extra':1}]:
            with self.assertRaises(ValueError):history_page(self.source,request)
        for request in [{'index':True},{'index':-1},{'index':4},{'index':0,'extra':1}]:
            with self.assertRaises(ValueError):history_detail(self.source,request)
        with self.assertRaises(ValueError):backup_export(self.source,self.source,{'kind':'anything'})

if __name__=='__main__':unittest.main()
