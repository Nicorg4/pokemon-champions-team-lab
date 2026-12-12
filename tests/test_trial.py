import base64
import hashlib
import json
import sys
import tempfile
import unittest
import threading
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from trial import create_config,load_trial
from native_catalog import REVISION,FORMAT
from data_workspace import DataWorkspace
from trial_sprites import LocalSprites,MAX_BYTES
from local_app import Server

class TrialTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.private=self.root/'private';self.private.mkdir()
        self.config=self.private/'trial.json';self.catalog=self.private/'catalog.json'
        raw=json.dumps({'format':'team-lab-showdown-catalog-v1','provenance':{'revision':REVISION,'format':FORMAT,'officialLegality':'unknown'},**{k:[{}] for k in ('species','moves','items','abilities')}}).encode()
        self.catalog.write_bytes(raw);self.sha=hashlib.sha256(raw).hexdigest()
    def create(self,**kwargs):
        return create_config(self.root,self.config,'private/catalog.json',self.sha,kwargs.get('backup'),kwargs.get('journal','private/native.sqlite3'),8765)
    def test_config_is_explicit_non_overwriting_and_pinned(self):
        self.create();c,data,path,raw,meta=load_trial(self.root,self.config)
        self.assertEqual(data['sha256'],self.sha);self.assertEqual(path,self.private/'native.sqlite3')
        self.assertIsNone(raw);self.assertFalse(path.exists())
        with self.assertRaises(FileExistsError):self.create()
        self.catalog.write_bytes(self.catalog.read_bytes()+b' ')
        with self.assertRaisesRegex(ValueError,'SHA-256'):load_trial(self.root,self.config)
    def test_backup_preserved_and_trial_requires_journal(self):
        raw=b'{"teams":{},"state":{"logs":[],"engineVersion":51,"dataSchemaVersion":36}}'
        p=self.private/'source.json';p.write_bytes(raw)
        self.create(backup='private/source.json');c,data,path,loaded,meta=load_trial(self.root,self.config)
        self.assertEqual(raw,loaded);self.assertEqual(p.read_bytes(),raw);self.assertEqual(meta['engine'],51)
        with self.assertRaises(ValueError):DataWorkspace(raw,data,trial=True)
    def test_exact_backup_download_authorized_and_read_only(self):
        # Deliberately noncanonical JSON; the large integer is not exactly
        # representable by a JavaScript Number.
        raw=b' { "teams": {}, "state": {"logs":[],"engineVersion":51,"dataSchemaVersion":36,"unknown":9007199254740993} }\n'
        for source in (raw,None):
            with Server(DataWorkspace(source),0) as server:
                worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
                try:
                    url=server.origin+'/api/data/backup/raw'
                    self.assertEqual(server.app.state()['rawBackupExport'],source is not None)
                    with self.assertRaises(HTTPError) as error:urlopen(url,timeout=5)
                    self.assertEqual(error.exception.code,403)
                    request=Request(url,headers={'X-Team-Lab-Token':server.token})
                    if source is None:
                        with self.assertRaises(HTTPError) as error:urlopen(request,timeout=5)
                        self.assertEqual(error.exception.code,404)
                    else:
                        with urlopen(request,timeout=5) as response:
                            self.assertEqual(response.read(),raw)
                            self.assertEqual(response.headers['Cache-Control'],'no-store')
                            self.assertEqual(response.headers['Content-Type'],'application/octet-stream')
                        self.assertEqual(server.app.export_backup({'kind':'source'}),json.loads(raw))
                finally:server.shutdown();worker.join()
    def test_local_sprite_identity_bounds_and_symlink(self):
        folder=self.private/'sprites';folder.mkdir()
        png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Wl1sAAAAASUVORK5CYII=')
        (folder/'allowed.png').write_bytes(png)
        (folder/'unknown.png').write_bytes(png)
        (folder/'broken.png').write_bytes(b'not an image')
        (folder/'large.png').write_bytes(png+b'x'*MAX_BYTES)
        (folder/'linked.png').symlink_to(folder/'allowed.png')
        s=LocalSprites(folder,{'species':[{'id':x} for x in ('allowed','broken','large','linked')]})
        self.assertEqual(s.list(),['allowed'])
        self.assertEqual(s.read('allowed'),png)
        for bad in ('../allowed','unknown','linked','broken','large','allowed.png'):
            self.assertIsNone(s.read(bad))
    def test_private_boundary_and_duplicate_config_keys(self):
        with self.assertRaises(ValueError):self.create(journal='../outside.sqlite3')
        self.create();self.config.write_text('{"format":1,"format":2}')
        with self.assertRaisesRegex(ValueError,'Duplicate'):load_trial(self.root,self.config)
if __name__=='__main__':unittest.main()
