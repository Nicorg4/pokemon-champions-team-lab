import subprocess
import sys
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))

from check_entry_projection import build_setup, projected_check, REPLACEMENTS
from check_entry_state import CHECK

class EntryProjectionDiagnosticTests(unittest.TestCase):
    def test_exact_port_replacements(self):
        result=projected_check()
        for old,new in REPLACEMENTS:
            self.assertEqual(CHECK.count(old),1)
            self.assertNotIn(old,result)
            self.assertIn(new,result)
        self.assertIn('Projection rejects swallowed action',result)
        self.assertIn('Commander actual attack rolls',result)
        self.assertIn('Commander actual defense/spread rolls',result)
        self.assertIn('rankingIntegrated:false',result)

    def test_missing_or_duplicate_boundary_fails_closed(self):
        old,_=REPLACEMENTS[0]
        with self.assertRaises(ValueError):
            projected_check(CHECK.replace(old,'missing'))
        with self.assertRaises(ValueError):
            projected_check(CHECK+'\n'+old)

    def test_generated_javascript_syntax(self):
        setup=build_setup(ROOT)
        self.assertIn('const baseline=',setup)
        self.assertIn('const candidate=',setup)
        self.assertNotIn("from './entry-state.mjs'",setup)
        # Syntax only: no private catalog, damage kernel or runtime is loaded.
        result=subprocess.run(['node','--check','-'],input='('+setup+');\n',
                              text=True,capture_output=True,check=False)
        self.assertEqual(result.returncode,0,result.stderr)

if __name__=='__main__':
    unittest.main()
