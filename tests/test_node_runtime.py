"""Synthetic tests for the local Node bridge; no HTML or personal backup required."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_node_bundle import verify_bundle, build, FORMAT, KERNEL_HASHES
from node_runtime import Worker, WORKER


class NodeRuntimeTests(unittest.TestCase):
    def test_unknown_or_mutated_bundle_rejected_before_execution(self):
        with self.assertRaises(ValueError):
            build(b'<script>untrusted</script>')
        with self.assertRaises(ValueError):
            verify_bundle({'format': FORMAT})
        with self.assertRaises(ValueError):
            verify_bundle({'format': FORMAT, 'referenceSha256': next(iter(KERNEL_HASHES)), 'kernel': 'tampered', 'mechanics': 'tampered'})

    def test_deadline_and_worker_cleanup(self):
        with Worker([sys.executable, '-c', 'import time;time.sleep(10)'], .15) as worker:
            with self.assertRaises(TimeoutError):
                worker.receive('input')
        self.assertIsNotNone(worker.proc.poll())

    def test_wrong_phase_and_early_exit_not_pass(self):
        with Worker([sys.executable, '-c', 'print("{\\"phase\\":\\"wrong\\",\\"data\\":null}",flush=True)'], 3) as worker:
            with self.assertRaises(RuntimeError):
                worker.receive('input')
        with Worker([sys.executable, '-c', 'raise SystemExit(1)'], 3) as worker:
            with self.assertRaises(RuntimeError):
                worker.receive('input')

    def test_protocol_requires_separate_analyze_and_reveal_messages(self):
        # An artificial kernel tests the protocol, not competitive mechanics.
        initial = {'phase': 'init', 'kernel': 'let received=null;function migrateState(){}function rebuildOpponentIntel(){}function normalizeTeamBuilds(){}',
                   'projectedBackup': {}, 'mechanics': None, 'install': '()=>{}',
                   'setup': '()=>{window.runtimeGenerator=(function*(){yield 1;return 2})();return {history:0}}',
                   'effective': '()=>({revealed:received})', 'preview': '()=>({revealed:received})',
                   'revealCode': 'names=>{received=names;return {revealed:received}}', 'config': {}}
        with Worker(['node', str(WORKER)], 5) as worker:
            worker.send(initial)
            self.assertIsNone(worker.receive('input')['effective']['revealed'])
            worker.send({'phase': 'analyze'})
            self.assertIsNone(worker.receive('preview')['preview']['revealed'])
            worker.send({'phase': 'reveal', 'names': ['A', 'B']})
            self.assertEqual(worker.receive('complete')['live']['revealed'], ['A', 'B'])
            worker.finish()
        with Worker(['node', str(WORKER)], 5) as worker:
            worker.send({**initial, 'reveal': ['A', 'B']})
            with self.assertRaises(RuntimeError):
                worker.receive('input')
        with Worker(['node', str(WORKER)], 5) as worker:
            worker.send(initial); worker.receive('input'); worker.send({'phase': 'reveal', 'names': ['A', 'B']})
            with self.assertRaises(RuntimeError):
                worker.receive('preview')


if __name__ == '__main__':
    unittest.main()
