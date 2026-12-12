import hashlib
import http.client
import threading
import json
import tempfile
import unittest
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_catalog import load_catalog,REVISION,FORMAT
from data_workspace import DataWorkspace
from local_app import Server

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
    def test_native_clone_route_with_authorization_and_source_preservation(self):
        member={'name':'Unit','nature':'Hardy','item':'','ability':'Plain','isMega':False,'stats':'32 Atk / 32 Spe / 2 HP','moves':[{'name':'Hit'}]*4}
        backup={'state':{'engineVersion':51,'dataSchemaVersion':36,'logs':[]},'teams':{'fixture':{'name':'Example','members':[member]*6}}}
        catalog=self.read(json.dumps(self.fixture()).encode())
        app=DataWorkspace(json.dumps(backup).encode(),catalog)
        with Server(app) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            try:
                def call(path,value=None,authorized=True):
                    c=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=5)
                    headers={'Content-Type':'application/json'}
                    if authorized:headers.update({'X-Team-Lab-Token':server.token,'Origin':server.origin})
                    try:
                        c.request('GET' if value is None else 'POST','/api/native/'+path,None if value is None else json.dumps(value),headers)
                        r=c.getresponse();return r.status,json.loads(r.read())
                    finally:c.close()
                self.assertEqual(call('teams',authorized=False)[0],403)
                self.assertEqual(call('clone',{'key':'fixture'},False)[0],403)
                self.assertEqual(call('teams')[1],[{'key':'fixture','name':'Example'}])
                status,d=call('clone',{'key':'fixture'});self.assertEqual(status,200)
                self.assertEqual(d['members'][0]['points']['Atk'],32);self.assertEqual(app.data,backup)
                self.assertEqual(call('clone',{'key':'unknown'})[0],400)
            finally:server.shutdown();thread.join()
if __name__=='__main__':unittest.main()
