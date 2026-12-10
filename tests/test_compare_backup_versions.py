import sys
import unittest
from copy import deepcopy
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from compare_backup_versions import compare
class CompareBackupVersionsTests(unittest.TestCase):
    def test_metadata_not_overwritten_and_member_positions_reported(self):
        a={'state':{'logs':[{'id':'a','engineVersion':48,'candidateSnapshot':[]},{'id':'b','result':'Victoria'}]},'teams':{'x':{'members':[{'name':'A','item':'one'}]}}}
        b=deepcopy(a);b['state']['logs'][0].update(engineVersion=51,candidateSnapshot=[1]);b['state']['logs'].append({'id':'c'})
        b['teams']['x']['members'][0]['item']='two'
        before=deepcopy(a);r=compare(a,b)
        self.assertEqual(r['shared'],2);self.assertEqual(r['newIds'],1);self.assertEqual(r['changedSharedRecords'],1)
        self.assertEqual(r['changedFields'],{'candidateSnapshot':1,'engineVersion':1})
        self.assertEqual(r['changedMemberPositionsOrCount'],1);self.assertFalse(r['historicalBuildsVerified']);self.assertEqual(a,before)
    def test_cosmetic_and_combat_projection_differences_are_distinct(self):
        member={'name':'A','ability':'Plain','nature':'Hardy','item':'one','stats':'32 Atk / 32 Spe / 2 HP','moves':[{'name':x} for x in 'abcd']}
        a={'state':{'logs':[]},'teams':{'x':{'members':[member,deepcopy(member)]}}}
        b=deepcopy(a);b['teams']['x']['members'][0]['nickname']='new';b['teams']['x']['members'][1]['item']='two'
        r=compare(a,b)
        self.assertEqual(r['combatProjectionCompared'],2);self.assertEqual(r['combatProjectionChanged'],1)
        self.assertEqual(r['cosmeticOnlyPositions'],1);self.assertEqual(r['changedMemberFields'],{'item':1,'nickname':1})
    def test_duplicate_ids_reject_instead_of_last_wins(self):
        a={'state':{'logs':[{'id':'a'},{'id':'a'}]},'teams':{}}
        with self.assertRaisesRegex(ValueError,'duplicate'):compare(a,a)
if __name__=='__main__':unittest.main()
