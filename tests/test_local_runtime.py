"""Public, synthetic tests: no Chromium or local backup required."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from local_runtime import isolated_backup, write_private, load_modules


class LocalRuntimeTests(unittest.TestCase):
    def fixture(self):
        return {
            'state': {'engineVersion': 52, 'dataSchemaVersion': 36, 'team': 'other', 'weights': {'offense': 10}, 'logs': [{'id': 'future'}], 'opponentIntel': {'species': {'x': {'moves': ['future']}}}, 'lastResults': ['old'], 'lastRecommendation': 'old', 'revealedOpponentLead': ['hidden'], 'revealedOpponentMega': 'hidden', 'battleTimeline': {'later': True}, 'registerDraft': {'season': 'old'}, 'manualPlanOverride': 'old'},
            'teams': {'fixture': {'name': 'Fixture', 'members': [{'name': str(i)} for i in range(6)], 'synergy': {'a|b': 1}, 'turns': {}, 'ruleProfile': 'generic', 'peakOverride': 'old'}, 'other': {'name': 'Other'}},
        }

    def test_projection_omits_evidence_and_other_teams(self):
        original = self.fixture()
        before = json.dumps(original)
        result = isolated_backup(original, 'fixture')
        self.assertEqual(json.dumps(original), before)
        self.assertEqual(list(result['teams']), ['fixture'])
        self.assertNotIn('peakOverride', result['teams']['fixture'])
        self.assertEqual(result['state']['logs'], [])
        self.assertEqual(result['state']['opponentIntel'], {})
        self.assertEqual(result['state']['lastResults'], [])
        self.assertIsNone(result['state']['lastRecommendation'])
        for key in ('revealedOpponentLead', 'revealedOpponentMega', 'battleTimeline', 'registerDraft', 'manualPlanOverride'):
            self.assertNotIn(key, result['state'])
        self.assertEqual(result['state']['weights'], {'offense': 10})
        self.assertEqual(result['teams']['fixture']['members'], original['teams']['fixture']['members'])

    def test_reject_missing_roster_and_old_schema(self):
        data = self.fixture()
        with self.assertRaises(ValueError):
            isolated_backup(data, 'missing')
        data['state']['dataSchemaVersion'] = 35
        with self.assertRaises(ValueError):
            isolated_backup(data, 'fixture')

    def test_output_guard_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'public' / 'result.json'
            with self.assertRaises(ValueError):
                write_private(path, {'status': 'test'})
            out = Path(d) / 'private' / 'result.json'
            write_private(out, {'status': 'test'})
            with self.assertRaises(FileExistsError):
                write_private(out, {'status': 'changed'})
            self.assertEqual(json.loads(out.read_text()), {'status': 'test'})
            bad = out.with_name('bad.json')
            with self.assertRaises(ValueError):
                write_private(bad, {'score': float('nan')})
            self.assertFalse(bad.exists())

    def test_module_bundle_includes_the_coordinators(self):
        source = load_modules()
        for name in ('scoreSelectionMode', 'createSelectionSearch', 'createLeadSearch', 'createOpeningSearch', 'createForwardSelection'):
            self.assertIn('function ' + name, source)
        self.assertNotIn('export function ', source)
        self.assertFalse(any(line.startswith('import ') for line in source.splitlines()))


if __name__ == '__main__':
    unittest.main()
