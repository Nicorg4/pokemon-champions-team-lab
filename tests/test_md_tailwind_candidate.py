"""Check the integration boundaries; no private bundle required."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from md_tailwind_candidate import patch_mechanics, MARKER, FIELD, BRANCH, RETURN


def fixture():
    return {'source':'const {opponentControlProfile,other}=ports;\n'+MARKER+'\n'+FIELD+' old();}\n}\n'+BRANCH+'\n'+BRANCH+'\n'+RETURN,'forwardPorts':'opponentControlProfile,other','riskPorts':'unchanged'}


class TailwindRuntimeTests(unittest.TestCase):
    def test_port_and_both_response_sites_replace_exactly(self):
        old=fixture();new=patch_mechanics(old)
        self.assertEqual(old,fixture());self.assertEqual(new['forwardPorts'],'rr23ModeProfile,other');self.assertEqual(new['riskPorts'],'unchanged')
        self.assertNotIn(FIELD,new['source']);self.assertNotIn(BRANCH,new['source']);self.assertNotIn('opponentControlProfile,',new['source'])
        self.assertEqual(new['source'].count('rrTailwindProjection.response(rival,board)'),2)
        self.assertIn('rrTailwindProjection.project(board,baseResult?.actionDenial)',new['source'])
        self.assertIn(RETURN,new['source'])
        d=patch_mechanics(old,diagnostic=True);self.assertIn('rr23UnburdenActivation,m51FieldProjection,m52OpponentResponseDistribution};',d['source']);self.assertNotIn('rr23UnburdenActivation,m51FieldProjection',new['source'])
    def test_missing_duplicate_and_reapplied_source_rejected(self):
        for source in (fixture()['source'].replace(BRANCH,'',1),fixture()['source']+BRANCH,fixture()['source']+MARKER,fixture()['source'].replace(FIELD,'')):
            with self.assertRaises(ValueError):patch_mechanics({**fixture(),'source':source})
        with self.assertRaises(ValueError):patch_mechanics(patch_mechanics(fixture()))

if __name__=='__main__':unittest.main()
