#!/usr/bin/env python3
"""Compare complete local browser and Node decision outputs on identical inputs."""
import argparse
import json
from pathlib import Path
from decision_snapshot import verify_run


def compare(control, candidate):
    if not verify_run(control) or not verify_run(candidate):
        raise ValueError('Record integrity mismatch')
    if control.get('mode') != 'hybrid-browser-bridge' or candidate.get('mode') != 'node-compatibility-bridge':
        raise ValueError('Expected browser control and Node candidate')
    c, n = (r['decisionRecords']['preview']['body']['inputs'] for r in (control, candidate))
    for k in ('projectedBackup', 'effective', 'metadata'):
        if c[k] != n[k]:
            raise RuntimeError('Input mismatch: ' + k)
    for k in ('referenceSha256', 'coordinatorsSha256'):
        if c['provenance'][k] != n['provenance'][k]:
            raise RuntimeError('Source mismatch: ' + k)
    if not c['provenance'].get('generatedMechanics'):
        raise ValueError('Expected generated-mechanics control')
    # Browser provenance hashes the source with export declarations removed;
    # Node hashes the stored generated module. Effective implementation is hash-pinned separately.
    for key in ('metadata', 'preview', 'live', 'generatedMechanics'):
        if control[key] != candidate[key]:
            raise RuntimeError('Output mismatch: ' + key)
    def requested(record):
        reveal = record['decisionRecords']['reveal']
        return reveal['body']['inputs']['requestedLead'] if reveal else None
    if requested(control) != requested(candidate):
        raise RuntimeError('Requested reveal mismatch')
    return {'status': 'PASS', 'rows': len(candidate['preview']['rows']), 'modes': candidate['preview']['modes'], 'forward': candidate['preview']['forward'], 'live': candidate['live'] is not None}


def main():
    p = argparse.ArgumentParser(description=__doc__); p.add_argument('control', type=Path); p.add_argument('candidate', type=Path); a = p.parse_args()
    print(json.dumps(compare(json.loads(a.control.read_text(encoding='utf-8')), json.loads(a.candidate.read_text(encoding='utf-8')))))


if __name__ == '__main__':
    main()
