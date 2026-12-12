import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from check_trial_acceptance import audit_inputs,backup_audit

class AcceptanceTests(unittest.TestCase):
    def fixture(self):
        mon={'name':'Unit','item':'Item','ability':'Ability','nature':'Hardy','stats':'2 HP / 32 Atk / 32 Spe','moves':[{'name':x} for x in ('A','B','C','D')]}
        logs=[{'id':str(i),'team':'a','season':'S1' if i<20 else 'S2','result':'Victoria' if i%2 else 'Derrota',
               'unknown':9007199254740993,'battleTimeline':{'turns':[]}} for i in range(26)]
        return {'state':{'engineVersion':51,'dataSchemaVersion':36,'logs':logs},'teams':{'a':{'name':'Fixture','members':[mon]*6}}}

    def test_all_records_exact_bytes_and_older_version_not_current(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'backup.json';raw=(' '+json.dumps(self.fixture())+'\n').encode();path.write_bytes(raw)
            r=audit_inputs(path)
            self.assertEqual(r['status'],'NOT_READY')
            self.assertEqual(r['backup']['status'],'PASS')
            self.assertEqual(r['backup']['recordDetails'],26)
            self.assertEqual(r['backup']['pages'],2)
            self.assertEqual(r['backup']['convertedMembers'],6)
            self.assertTrue(r['backup']['exactArchiveRoundtrip'])
            self.assertTrue(r['backup']['sourceFileUnchanged'])
            self.assertFalse(r['backup']['currentEngineSchema'])
            self.assertFalse(r['historicalReplayVerified'])
            self.assertEqual(path.read_bytes(),raw)

    def test_unknown_schema_or_unconvertible_team_not_complete(self):
        data=self.fixture();data['state']['dataSchemaVersion']=35
        r,drafts=backup_audit(json.dumps(data).encode())
        self.assertEqual(r['status'],'REVIEW_REQUIRED');self.assertEqual(drafts,[])
        data['state']['dataSchemaVersion']=36;data['teams']['a']['members'][0]['stats']='33 Atk'
        r,drafts=backup_audit(json.dumps(data).encode())
        self.assertEqual(r['status'],'REVIEW_REQUIRED');self.assertEqual(r['conversionRejected'],1)
        self.assertEqual(r['recordDetails'],26)

    def test_missing_wrong_original_and_duplicate_input_are_not_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'backup.json';original=Path(tmp)/'wrong.html';original.write_text('not original')
            r=audit_inputs(path,i5b=original)
            self.assertEqual(r['backup']['status'],'NOT_VERIFIED')
            self.assertEqual(r['original']['status'],'FAIL')
            path.write_text('{"teams":{},"teams":{},"state":{"engineVersion":52,"dataSchemaVersion":36,"logs":[]}}')
            r=audit_inputs(path)
            self.assertEqual(r['backup']['status'],'FAIL')
            self.assertEqual(r['status'],'NOT_READY')

if __name__=='__main__':unittest.main()
