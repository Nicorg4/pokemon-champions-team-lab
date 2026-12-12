"""Synthetic fixture projection; do not replay hindsight fields as preview evidence."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from reconstruct_regression import fixture

class ReconstructionTests(unittest.TestCase):
    def test_projection_does_not_include_later_evidence(self):
        log={'id':'abcdefgh-1','team':'T','season':'S','previewRivals':[{'name':n,'moves':['future']} for n in 'ABCDEF'],'rivalLead':['B','C'],'rivalMega':'future','recommended':{'score':100},'result':'win'}
        data={'state':{'logs':[log]},'teams':{'T':{}}}
        self.assertEqual(fixture(data,'abcdefgh'),{'logId':'abcdefgh-1','team':'T','season':'S','rivals':list('ABCDEF'),'reveal':['B','C']})
    def test_incomplete_or_inferred_reveal_rejected(self):
        log={'id':'abcdefgh-1','team':'T','season':'S','previewRivals':[{'name':n} for n in 'ABCDEF'],'rivals':[{'name':'A'},{'name':'B'}]}
        data={'state':{'logs':[log]},'teams':{'T':{}}}
        with self.assertRaises(ValueError):fixture(data,'abcdefgh')
        log['rivalLead']=['A','Mega B']
        with self.assertRaises(ValueError):fixture(data,'abcdefgh')
        log['rivalLead']=['A','B'];data['state']['logs'].append({**log,'id':'abcdefgh-2'})
        with self.assertRaises(ValueError):fixture(data,'abcdefgh')

if __name__=='__main__':unittest.main()
