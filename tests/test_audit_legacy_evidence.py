import sys
import unittest
from copy import deepcopy
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from audit_legacy_evidence import audit

class AuditLegacyEvidenceTests(unittest.TestCase):
    def test_distinct_phase_and_metadata_comparisons_preserve_backup(self):
        log={'team':'test','previewRivals':[{'name':x} for x in 'abcdef'],'rivalLead':['a','b'],
             'recommended':{'names':['a','b','c','d'],'loggedSelection':['d','c','b','a'],'lead':['a','b'],'loggedLead':['b','a'],'selectionMatched':False,'rank':14},
             'candidateSnapshot':[{'rank':1}], 'selectionWorked':'Parcialmente','leadWorked':'No','turnWorked':'Sí','result':'Victoria',
             'turnActionAdherence':{'status':'exact'}}
        data={'state':{'engineVersion':51,'dataSchemaVersion':36,'logs':[log]}}
        before=deepcopy(data);r=audit(data);c=r['total']['counts']
        self.assertEqual(c['selectionSetEqual'],1);self.assertEqual(c['selectionFlagDiffersFromSetEquality'],1)
        self.assertEqual(c['leadSetEqual'],1);self.assertEqual(c['recordedRankOutsideSnapshot'],1)
        self.assertEqual(c['structuralReviewCandidates'],1)
        self.assertEqual(r['total']['feedback']['selectionWorked']['Parcialmente'],1)
        self.assertFalse(r['semanticReplayVerified']);self.assertFalse(r['rankingActive']);self.assertEqual(data,before)
    def test_no_fabricated_preview_or_form_alias(self):
        data={'state':{'logs':[{'team':'test','previewRivals':[{'name':x} for x in 'abcdee'],'rivalLead':['a','b'],
            'recommended':{'names':['Mega A','b','c','d'],'loggedSelection':['a','b','c','d']},'candidateSnapshot':[{'rank':1}]}]}}
        c=audit(data)['total']['counts'];self.assertNotIn('sixPreview',c);self.assertNotIn('structuralReviewCandidates',c);self.assertNotIn('selectionSetEqual',c)
if __name__=='__main__':unittest.main()
