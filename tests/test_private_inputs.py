import contextlib
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from check_private_inputs import html_check,bundle_check,projection_check,backup_check,report,main
from md_catalog import HASHES,BASE_REF

class PrivateInputTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
    def put(self,name,data):
        p=self.root/name;p.write_text(json.dumps(data),encoding='utf-8');return p
    def test_exact_html_hash_and_missing(self):
        p=self.root/'reference.html';p.write_bytes(b'synthetic')
        digest=hashlib.sha256(b'synthetic').hexdigest()
        self.assertEqual(html_check(p,digest)['status'],'PASS')
        self.assertEqual(html_check(p,'wrong')['reason'],'reference-hash-mismatch')
        self.assertEqual(html_check(self.root/'missing',digest)['status'],'MISSING')
    def test_backup_shape_and_only_safe_counts(self):
        data={'state':{'engineVersion':52,'dataSchemaVersion':36,'logs':[{'private':'hidden'}]},'teams':{'secret-team':{'members':[{'name':'private-name'}]*6}}}
        p=self.put('backup.json',data);r=backup_check(p)
        self.assertEqual((r['status'],r['teams'],r['logs']),('PASS',1,1))
        self.assertTrue(r['olderThanM12LogCount']);self.assertNotIn('private',json.dumps(r));self.assertNotIn('secret-team',json.dumps(r))
        data['state']['dataSchemaVersion']=35
        self.assertEqual(backup_check(self.put('backup.json',data))['status'],'FAIL')
        data['state']['dataSchemaVersion']=36;data['teams']['secret-team']['members'].pop()
        self.assertEqual(backup_check(self.put('backup.json',data))['status'],'FAIL')
    def test_bundle_must_be_verified_gk01(self):
        p=self.put('bundle.json',{'fixture':True})
        self.assertEqual(bundle_check(p)['status'],'FAIL')
        with patch('check_private_inputs.verify_bundle',return_value={'referenceSha256':BASE_REF}):
            self.assertEqual(bundle_check(p)['status'],'PASS')
        with patch('check_private_inputs.verify_bundle',return_value={'referenceSha256':'wrong'}):
            self.assertEqual(bundle_check(p)['status'],'FAIL')
    def test_projection_missing_corrupt_and_verified(self):
        self.assertEqual(len(projection_check(self.root)['missing']),7)
        for name in HASHES:(self.root/name).write_text('synthetic')
        self.assertEqual(projection_check(self.root)['status'],'FAIL')
        with patch('check_private_inputs.read_projection',return_value={}):
            self.assertEqual(projection_check(self.root),{'status':'PASS','files':7})
    def test_diagnostics_can_run_without_backup_or_legacy_html(self):
        data={'bundle':self.root/'bundle','projection':self.root,'backup':self.root/'backup','i5b':self.root/'i5b','gk01':self.root/'gk01'}
        with patch('check_private_inputs.bundle_check',return_value={'status':'PASS'}),patch('check_private_inputs.projection_check',return_value={'status':'PASS'}):
            r=report(**data)
        self.assertEqual(r['readiness'],{'diagnostics':True,'session':False,'legacy':False})
        self.assertFalse(r['runtimeVerified']);self.assertFalse(r['legalityVerified'])
    def test_cli_missing_inputs_not_ready_and_nonzero(self):
        args=['--bundle',str(self.root/'bundle'),'--projection',str(self.root),'--backup',str(self.root/'backup'),'--i5b',str(self.root/'i5b'),'--gk01',str(self.root/'gk01')]
        stdout=io.StringIO()
        with contextlib.redirect_stdout(stdout):status=main(args)
        self.assertEqual(status,2)
        r=json.loads(stdout.getvalue());self.assertEqual(r['status'],'NOT_READY')
        self.assertFalse(r['readiness']['diagnostics']);self.assertFalse(r['runtimeVerified'])

if __name__=='__main__':unittest.main()
