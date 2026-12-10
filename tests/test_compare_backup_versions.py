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
    def test_duplicate_ids_reject_instead_of_last_wins(self):
        a={'state':{'logs':[{'id':'a'},{'id':'a'}]},'teams':{}}
        with self.assertRaisesRegex(ValueError,'duplicate'):compare(a,a)
if __name__=='__main__':unittest.main()
