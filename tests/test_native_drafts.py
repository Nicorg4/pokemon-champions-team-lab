import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_drafts import DraftStore
def fixture():
    return {'name':'Example','members':[{'name':str(i),'item':'','ability':'A','nature':'Hardy','megaForm':'','megaAbility':'','points':dict.fromkeys(('HP','Atk','Def','SpA','SpD','Spe'),0),'moves':['a','b','c','d']} for i in range(6)]}
class DraftStoreTests(unittest.TestCase):
    def test_reopen_dedup_and_revision(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'private'/'drafts.sqlite3';s=DraftStore(p,'a'*64)
            d=fixture();a=s.save({'draft':d});self.assertEqual(s.save({'draft':d}),a)
            d['members'][0]['points']['HP']=1;b=s.save({'draft':d})
            self.assertNotEqual(a['id'],b['id']);s.close()
            s=DraftStore(p,'b'*64)
            try:
                self.assertEqual(len(s.list()),2);self.assertFalse(s.get({'id':a['id']})['catalogMatches'])
                self.assertEqual(s.get({'id':a['id']})['draft'],fixture())
                self.assertEqual(len(s.export_revisions()),2)
                with self.assertRaisesRegex(ValueError,'byte limit'):s.export_revisions(max_bytes=1)
                self.assertTrue(s.save({'draft':d})['catalogMatches'])
            finally:s.close()
    def test_reject_invalid_points_and_wrong_store(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'private'/'drafts.sqlite3';s=DraftStore(p,'a'*64)
            try:
                d=fixture();d['members'][0]['points'].update(HP=32,Atk=32,Def=3)
                with self.assertRaises(ValueError):s.save({'draft':d})
                self.assertEqual(s.list(),[])
            finally:s.close()
if __name__=='__main__':unittest.main()
