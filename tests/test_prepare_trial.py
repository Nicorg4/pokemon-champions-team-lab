import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from prepare_trial import adopt,write_new,CATALOG,BACKUP
from native_catalog import REVISION,FORMAT
from trial import load_trial

class PrepareTrialTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name);self.config=self.root/'private/trial.json'
        self.catalog=self.root/'source-catalog.json'
        self.raw=json.dumps({'format':'team-lab-showdown-catalog-v1','provenance':{'revision':REVISION,'format':FORMAT,'officialLegality':'unknown'},**{k:[{}] for k in ('species','moves','items','abilities')}}).encode()
        self.catalog.write_bytes(self.raw);self.sha=hashlib.sha256(self.raw).hexdigest()
        self.backup=self.root/'old.json';self.legacy=b'{"teams":{},"state":{"engineVersion":51,"dataSchemaVersion":36,"logs":[]}}'
        self.backup.write_bytes(self.legacy)
    def test_adopt_exact_bytes_and_non_overwrite(self):
        r=adopt(self.root,self.config,self.catalog,self.sha,self.backup)
        self.assertEqual(r['status'],'PASS');self.assertEqual(r['backup']['engine'],51)
        self.assertEqual((self.root/CATALOG).read_bytes(),self.raw)
        self.assertEqual((self.root/BACKUP).read_bytes(),self.legacy)
        self.assertEqual(load_trial(self.root,self.config)[3],self.legacy)
        with self.assertRaises(FileExistsError):adopt(self.root,self.config,self.catalog,self.sha,self.backup)
        self.assertEqual(self.catalog.read_bytes(),self.raw);self.assertEqual(self.backup.read_bytes(),self.legacy)
    def test_different_existing_backup_does_not_overwrite_or_leave_new_catalog(self):
        p=self.root/BACKUP;p.parent.mkdir();p.write_bytes(b'other')
        with self.assertRaises(ValueError):adopt(self.root,self.config,self.catalog,self.sha,self.backup)
        self.assertEqual(p.read_bytes(),b'other');self.assertFalse((self.root/CATALOG).exists());self.assertFalse(self.config.exists())
    def test_hash_and_backup_invalid_before_write(self):
        with self.assertRaises(ValueError):adopt(self.root,self.config,self.catalog,'0'*64,self.backup)
        self.backup.write_text('{}')
        with self.assertRaises(ValueError):adopt(self.root,self.config,self.catalog,self.sha,self.backup)
        self.assertFalse((self.root/CATALOG).exists())
    def test_existing_identical_catalog_reused(self):
        p=self.root/CATALOG;self.assertTrue(write_new(p,self.raw));self.assertFalse(write_new(p,self.raw))
        adopt(self.root,self.config,p,self.sha)
        self.assertEqual(p.read_bytes(),self.raw)
if __name__=='__main__':unittest.main()
