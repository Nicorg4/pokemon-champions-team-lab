"""Explicit Mega slot mapping never invents activation timing or collapses forms."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from reconstruct_mega_reveal import resolve_reveal, fixture

PREVIEW=['A','B','C','D','E','F']
IDENTITY={'a':'a','b':'b','c':'c','d':'d','e':'e','f':'f','megaax':'amegax','megaay':'amegay','aregional':'aregional','megaaregional':'aregionalmega'}
MEGA={'amegax':{'base':'a'},'amegay':{'base':'a'},'aregionalmega':{'base':'aregional'}}

class MegaRevealTests(unittest.TestCase):
    def test_explicit_relation_maps_both_megas_to_the_correct_base_only(self):
        for name in ('Mega A X','Mega A Y'):
            slots,rows=resolve_reveal(PREVIEW,[name,'B'],IDENTITY,MEGA)
            self.assertEqual(slots,['A','B']);self.assertEqual(rows[0],{'recorded':name,'previewSlot':'A','megaActivationTime':'unverified'});self.assertIsNone(rows[1]['megaActivationTime'])
    def test_unmapped_form_duplicate_and_ambiguous_rejected(self):
        for lead in (['Mega A Regional','B'],['A Regional','B'],['Mega A X','Mega A Y'],['A','A']):
            with self.assertRaises(ValueError):resolve_reveal(PREVIEW,lead,IDENTITY,MEGA)
        with self.assertRaises(ValueError):resolve_reveal(['A','A alias','C','D','E','F'],['Mega A X','C'],{**IDENTITY,'aalias':'a'},MEGA)
    def test_projection_keeps_original_preview_and_excludes_later_battle_evidence(self):
        log={'id':'abcdef0123456789','team':'t','season':'S','previewRivals':[{'name':n,'moves':['later']} for n in PREVIEW],'rivalLead':['Mega A X','B'],'rivalMega':'Mega A X','result':'win','battleTimeline':{'late':True}}
        result=fixture({'state':{'logs':[log]},'teams':{'t':{}}},'abcdef01',IDENTITY,MEGA)
        self.assertEqual(result['rivals'],PREVIEW);self.assertEqual(result['reveal'],['A','B']);self.assertEqual(set(result),{'team','season','rivals','reveal','mappings'})

if __name__=='__main__':unittest.main()
