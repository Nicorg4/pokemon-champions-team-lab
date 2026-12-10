import subprocess
import sys
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from check_entry_branch import build_setup,branch_check,ANCHOR
from check_entry_state import CHECK

class EntryBranchDiagnosticTests(unittest.TestCase):
    def test_exact_anchor_preserves_m12_controls(self):
        result=branch_check()
        self.assertIn('Commander actual attack rolls',result)
        self.assertIn('Real branch damage parity',result)
        self.assertIn('Real damage after resolved KO',result)
        self.assertIn('branchCases:2,branchDamageCalls:4',result)
        self.assertIn('rankingIntegrated:false',result)
        with self.assertRaises(ValueError):branch_check(CHECK.replace(ANCHOR,''))
        with self.assertRaises(ValueError):branch_check(CHECK+ANCHOR)

    def test_generated_branch_closure_syntax(self):
        setup=build_setup(ROOT)
        r=subprocess.run(['node','--check','-'],input='('+setup+');\n',text=True,capture_output=True)
        self.assertEqual(r.returncode,0,r.stderr)
        self.assertIn('const {createEntryBranch,runEntryPlan}=(()=>{',setup)

if __name__=='__main__':unittest.main()
