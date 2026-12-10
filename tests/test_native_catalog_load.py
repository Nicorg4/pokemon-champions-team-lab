import hashlib
import json
import tempfile
import unittest
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_catalog import load_catalog,REVISION,FORMAT
from data_workspace import DataWorkspace

class NativeCatalogLoadTests(unittest.TestCase):
    def fixture(self):
        return {'format':'team-lab-showdown-catalog-v1','provenance':{'revision':REVISION,'format':FORMAT,'officialLegality':'unknown'},**{k:[{'id':'fixture'}] for k in ('species','moves','items','abilities')}}
    def read(self,raw,sha=None):
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/'catalog.json';path.write_bytes(raw)
            return load_catalog(path,sha if sha is not None else hashlib.sha256(raw).hexdigest())
    def test_exact_bytes_and_opt_in(self):
        data=self.fixture();r=self.read(json.dumps(data).encode())
        self.assertEqual(r['catalog'],data)
        w=DataWorkspace(None,r);self.assertTrue(w.state()['nativeCatalog']);self.assertEqual(w.native_catalog(),r)
        self.assertFalse(DataWorkspace(None).state()['nativeCatalog'])
        self.assertFalse(hasattr(DataWorkspace(None),'native_catalog'))
    def test_reject_bad_hash_revision_duplicate_and_nonfinite(self):
        data=self.fixture();raw=json.dumps(data).encode()
        for sha in ('x','0'*64):
            with self.assertRaises(ValueError):self.read(raw,sha)
        data['provenance']['revision']='wrong'
        with self.assertRaises(ValueError):self.read(json.dumps(data).encode())
        for raw in (b'{"x":1,"x":2}',b'{"x":NaN}'):
            with self.assertRaises(ValueError):self.read(raw)
if __name__=='__main__':unittest.main()
