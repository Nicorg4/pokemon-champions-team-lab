import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from trial import create_config,load_trial
from native_catalog import REVISION,FORMAT
from data_workspace import DataWorkspace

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
    def test_private_boundary_and_duplicate_config_keys(self):
        with self.assertRaises(ValueError):self.create(journal='../outside.sqlite3')
        self.create();self.config.write_text('{"format":1,"format":2}')
        with self.assertRaisesRegex(ValueError,'Duplicate'):load_trial(self.root,self.config)
if __name__=='__main__':unittest.main()
