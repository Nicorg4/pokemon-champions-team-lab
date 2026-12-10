#!/usr/bin/env python3
"""Re-execute a newly recorded local no-history decision, not an old battle log."""
import argparse
import hashlib
import json
from pathlib import Path
from decision_snapshot import verify_run
from local_runtime import run, load_modules


def replay(html, saved, chromium='/usr/bin/chromium'):
    if not verify_run(saved):
        raise ValueError('Decision record or output integrity mismatch')
    records = saved['decisionRecords']
    inputs = records['preview']['body']['inputs']
    provenance = inputs['provenance']
    data = inputs['projectedBackup']
    metadata = inputs['metadata']
    raw = Path(html).read_bytes()
    if hashlib.sha256(raw).hexdigest() != provenance['referenceSha256']:
        raise ValueError('Reference mismatch')
    source = load_modules() if provenance['modular'] else ''
    if hashlib.sha256(source.encode()).hexdigest() != provenance['coordinatorsSha256']:
        raise ValueError('Coordinator mismatch')
    reveal = records['reveal']['body']['inputs']['requestedLead'] if records['reveal'] else None
    actual = run(html, data, data['state']['team'], metadata['rivals'], metadata['season'], reveal, chromium,
                 provenance['modular'], provenance['generatedMechanics'])
    if not verify_run(actual):
        raise RuntimeError('Re-executed decision record invalid')
    new_inputs = actual['decisionRecords']['preview']['body']['inputs']
    for key in ('provenance', 'projectedBackup', 'effective', 'metadata'):
        if new_inputs[key] != inputs[key]:
            raise RuntimeError('Replay input mismatch: ' + key)
    for key in ('metadata', 'preview', 'live', 'generatedMechanics'):
        if actual[key] != saved[key]:
            raise RuntimeError('Replay output mismatch: ' + key)
    return {'status': 'PASS', 'rows': len(actual['preview']['rows']), 'live': actual['live'] is not None,
            'seconds': round(actual['analyzeSeconds'], 3)}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('html', type=Path); p.add_argument('record', type=Path)
    p.add_argument('--chromium', default='/usr/bin/chromium')
    a = p.parse_args()
    print(json.dumps(replay(a.html, json.loads(a.record.read_text(encoding='utf-8')), a.chromium)), flush=True)


if __name__ == '__main__':
    main()
