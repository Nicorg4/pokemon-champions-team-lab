#!/usr/bin/env python3
"""Offline Node compatibility runner. Requires a locally built, hash-verified bundle."""
import argparse
import json
import os
import select
import subprocess
import tempfile
import time
from pathlib import Path
from build_node_bundle import verify_bundle, sha
from decision_snapshot import capture_input, complete_record, verify_run
from generate_forward_mechanics import FORWARD_PORTS, RISK_PORTS
from runtime_mechanics import INSTALL
from local_runtime import ROOT, SETUP, PREVIEW, REVEAL, isolated_backup, load_modules, write_private

WORKER = ROOT / 'scripts/node_worker.mjs'
EFFECTIVE = '()=>({team:teams[state.team],weights:state.weights,advanced:state.advanced,algorithm:state.algorithm,rivals:state.rivals,season:rr25CurrentSeason(),speedSimulation:state.speedSimulation,historyCount:state.logs.length})'
MAX_LINE = 16 * 1024 * 1024


class Worker:
    """Line-framed, deadline-bounded subprocess. No shell, no private payload logging."""
    def __init__(self, argv, timeout):
        if not 0 < timeout <= 600:
            raise ValueError('Timeout must be in (0, 600] seconds')
        self.argv = argv
        self.deadline = time.monotonic() + timeout
        self.buffer = bytearray()

    def __enter__(self):
        self.stderr = tempfile.TemporaryFile()
        try:
            self.proc = subprocess.Popen(self.argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.stderr, bufsize=0)
        except BaseException:
            self.stderr.close()
            raise
        self.in_fd, self.out_fd = self.proc.stdin.fileno(), self.proc.stdout.fileno()
        os.set_blocking(self.in_fd, False); os.set_blocking(self.out_fd, False)
        return self

    def remaining(self):
        remaining = self.deadline - time.monotonic()
        if remaining <= 0:
            raise TimeoutError('Node decision exceeded deadline')
        return remaining

    def send(self, message):
        data = json.dumps(message, ensure_ascii=False, allow_nan=False).encode('utf-8') + b'\n'
        if len(data) > MAX_LINE:
            raise ValueError('Protocol input too large')
        view = memoryview(data)
        while view:
            if not select.select([], [self.in_fd], [], self.remaining())[1]:
                raise TimeoutError('Node input deadline exceeded')
            view = view[os.write(self.in_fd, view):]

    def receive(self, expected):
        while b'\n' not in self.buffer:
            if not select.select([self.out_fd], [], [], self.remaining())[0]:
                raise TimeoutError('Node output deadline exceeded')
            chunk = os.read(self.out_fd, 65536)
            if not chunk:
                raise RuntimeError('Node exited before completing ' + expected)
            self.buffer.extend(chunk)
            if len(self.buffer) > MAX_LINE:
                raise RuntimeError('Protocol output too large')
        line, _, rest = self.buffer.partition(b'\n'); self.buffer = bytearray(rest)
        msg = json.loads(line)
        if not isinstance(msg, dict) or msg.get('phase') != expected or 'data' not in msg:
            raise RuntimeError('Unexpected Node phase')
        return msg['data']

    def finish(self):
        self.proc.stdin.close()
        if self.proc.wait(timeout=self.remaining()) != 0:
            raise RuntimeError('Node worker failed')
        if self.buffer or os.read(self.out_fd, 1):
            raise RuntimeError('Unexpected extra Node output')
        if self.stderr.tell():
            raise RuntimeError('Unexpected Node worker diagnostic')

    def __exit__(self, *_):
        if self.proc.poll() is None:
            self.proc.kill()
        self.proc.wait()
        self.proc.stdin.close(); self.proc.stdout.close(); self.stderr.close()


def run(bundle, data, team, rivals, season, reveal=None, node='node', timeout=120):
    bundle = verify_bundle(bundle)
    if not isinstance(season, str) or not season.strip():
        raise ValueError('Explicit season label required')
    if len(rivals) != 6 or any(not isinstance(n, str) or not n.strip() for n in rivals):
        raise ValueError('Six nonempty rival names required')
    if reveal is not None and (len(reveal) != 2 or any(not isinstance(n, str) or not n.strip() for n in reveal)):
        raise ValueError('Two nonempty revealed names required')
    projected = isolated_backup(data, team)
    source = load_modules()
    version = subprocess.run([node, '--version'], capture_output=True, text=True, check=True, timeout=5).stdout.strip()
    if not version.startswith('v22.'):
        raise ValueError('Node 22 required for this compatibility runtime')
    provenance = {'referenceSha256': bundle['referenceSha256'], 'kernelSha256': sha(bundle['kernel']), 'mechanicsSha256': sha(bundle['mechanics']), 'coordinatorsSha256': sha(source), 'workerSha256': sha(WORKER.read_text()), 'adapterSha256': sha(INSTALL), 'runnerSha256': sha(Path(__file__).read_text()), 'snapshotSha256': sha((ROOT/'scripts/decision_snapshot.py').read_text()), 'bridgeSha256': sha(SETUP+PREVIEW+REVEAL+EFFECTIVE), 'nodeVersion': version}
    initial = {'phase': 'init', 'kernel': bundle['kernel'], 'projectedBackup': projected,
               'mechanics': {'source': bundle['mechanics'].replace('export function ', 'function '), 'forwardPorts': FORWARD_PORTS, 'riskPorts': RISK_PORTS},
               'install': INSTALL, 'setup': SETUP, 'preview': PREVIEW, 'effective': EFFECTIVE, 'revealCode': REVEAL,
               'config': {'team': team, 'rivals': rivals, 'season': season.strip(), 'modular': True, 'source': source}}
    with Worker([node, str(WORKER)], timeout) as worker:
        worker.send(initial)
        decision_input = worker.receive('input')
        metadata, effective = decision_input['metadata'], decision_input['effective']
        # Capture detached inputs before authorizing the first Analyze step.
        captured = capture_input('preview', {'provenance': provenance, 'projectedBackup': projected, 'effective': effective, 'metadata': metadata})
        worker.send({'phase': 'analyze'})
        analyzed = worker.receive('preview')
        preview = analyzed['preview']; preview_record = complete_record(captured, preview)
        reveal_input = capture_input('reveal', {'requestedLead': reveal}, preview_record['sha256']) if reveal is not None else None
        worker.send({'phase': 'reveal', 'names': reveal} if reveal is not None else {'phase': 'finish'})
        complete = worker.receive('complete'); worker.finish()
    live, counts = complete['live'], complete['generatedMechanics']
    if not counts or any(counts.get(k, 0) <= 0 for k in ('forward', 'risk', 'joint')):
        raise RuntimeError('Generated mechanics not exercised')
    result = {'referenceSha256': bundle['referenceSha256'], 'mode': 'node-compatibility-bridge', 'scope': 'isolated-build-config-no-history; catalog identity, not legality or historical replay', 'metadata': metadata, 'analyzeSeconds': analyzed['analyzeSeconds'], 'preview': preview, 'live': live, 'generatedMechanics': counts, 'decisionRecords': {'preview': preview_record, 'reveal': complete_record(reveal_input, live) if reveal_input else None}}
    if not verify_run(result):
        raise RuntimeError('Decision record integrity failure')
    return result


def replay(bundle, saved, node='node', timeout=120):
    if not verify_run(saved) or saved.get('mode') != 'node-compatibility-bridge':
        raise ValueError('Expected valid Node decision record')
    records = saved['decisionRecords']; inputs = records['preview']['body']['inputs']
    data, metadata = inputs['projectedBackup'], inputs['metadata']
    if bundle.get('referenceSha256') != saved['referenceSha256']:
        raise ValueError('Reference mismatch')
    reveal = records['reveal']['body']['inputs']['requestedLead'] if records['reveal'] else None
    actual = run(bundle, data, data['state']['team'], metadata['rivals'], metadata['season'], reveal, node, timeout)
    if actual['decisionRecords']['preview']['body']['inputs'] != inputs:
        raise RuntimeError('Replay input/provenance mismatch')
    for key in ('metadata', 'preview', 'live', 'generatedMechanics'):
        if actual[key] != saved[key]:
            raise RuntimeError('Replay output mismatch: ' + key)
    return actual


def main():
    p = argparse.ArgumentParser(description=__doc__); p.add_argument('bundle', type=Path)
    p.add_argument('--node', default='node'); p.add_argument('--timeout', type=float, default=120)
    subs = p.add_subparsers(dest='command', required=True)
    a = subs.add_parser('analyze'); a.add_argument('backup', type=Path); a.add_argument('--team', required=True); a.add_argument('--season', required=True); a.add_argument('--rivals', nargs=6, required=True); a.add_argument('--reveal', nargs=2); a.add_argument('--out', type=Path, required=True)
    r = subs.add_parser('replay'); r.add_argument('record', type=Path)
    args = p.parse_args(); bundle = json.loads(args.bundle.read_text(encoding='utf-8'))
    if args.command == 'analyze':
        if 'private' not in args.out.resolve().parts or args.out.suffix != '.json' or args.out.exists():
            raise ValueError('Provide a new JSON output path under private/')
        result = run(bundle, json.loads(args.backup.read_text(encoding='utf-8')), args.team, args.rivals, args.season, args.reveal, args.node, args.timeout)
        write_private(args.out, result)
    else:
        result = replay(bundle, json.loads(args.record.read_text(encoding='utf-8')), args.node, args.timeout)
    print(json.dumps({'status': 'PASS', 'rows': len(result['preview']['rows']), 'modes': result['preview']['modes'], 'forward': result['preview']['forward'], 'live': result['live'] is not None, 'seconds': round(result['analyzeSeconds'], 3)}), flush=True)


if __name__ == '__main__':
    main()
