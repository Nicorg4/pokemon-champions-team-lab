"""Local snapshot integrity and temporal linkage, synthetic inputs only."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from decision_snapshot import capture_input, complete_record, verify_record, digest, verify_run


class DecisionSnapshotTests(unittest.TestCase):
    def test_capture_detaches_inputs_before_decision(self):
        config = {'members': [{'name': 'A', 'moves': ['Protect']}], 'rivals': ['B', 'C']}
        captured = capture_input('preview', config)
        config['members'][0]['moves'].append('Later')
        self.assertEqual(captured['inputs']['members'][0]['moves'], ['Protect'])
        output = {'rows': [{'score': 1}]}
        record = complete_record(captured, output)
        self.assertTrue(verify_record(record, output))
        output['rows'][0]['score'] = 2
        self.assertFalse(verify_record(record, output))

    def test_link_reveal_without_rewriting_preview(self):
        output = {'rows': ['A']}
        first = complete_record(capture_input('preview', {'rivals': ['B', 'C']}), output)
        original = digest(first)
        live = {'action': 'Protect'}
        second = complete_record(capture_input('reveal', {'requestedLead': ['B', 'C']}, first['sha256']), live)
        self.assertTrue(verify_record(second, live, first['sha256']))
        self.assertFalse(verify_record(second, live, 'incorrect'))
        self.assertEqual(digest(first), original)
        self.assertNotIn('requestedLead', first['body']['inputs'])
        self.assertTrue(verify_record(first, output))

    def test_object_order_preserved_and_hashed(self):
        inputs = {'z': 1, 'a': 2}
        captured = capture_input('preview', inputs)
        self.assertEqual(list(captured['inputs']), ['z', 'a'])
        self.assertNotEqual(digest(inputs), digest({'a': 2, 'z': 1}))
        self.assertFalse(verify_record({}, {}))

    def test_run_verification_checks_reference_metadata_and_link(self):
        metadata = {'engine': 52}
        output = {'rows': ['A']}
        record = complete_record(capture_input('preview', {'metadata': metadata, 'provenance': {'referenceSha256': 'ref'}}), output)
        result = {'referenceSha256': 'ref', 'metadata': metadata, 'preview': output, 'live': None, 'decisionRecords': {'preview': record, 'reveal': None}}
        self.assertTrue(verify_run(result))
        result['metadata'] = {'engine': 51}
        self.assertFalse(verify_run(result))

    def test_mutated_inputs_and_invalid_phase_rejected(self):
        output = {'score': 1}
        record = complete_record(capture_input('preview', {'season': 'fixture'}), output)
        record['body']['inputs']['season'] = 'changed'
        self.assertFalse(verify_record(record, output))
        for phase, parent in [('preview', 'parent'), ('reveal', None), ('other', None)]:
            with self.assertRaises(ValueError):
                capture_input(phase, {}, parent)
        with self.assertRaises(ValueError):
            capture_input('preview', {'score': float('nan')})


if __name__ == '__main__':
    unittest.main()
