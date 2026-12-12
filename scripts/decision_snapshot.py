"""Local decision records: deterministic content digests, not authenticity proofs."""
import hashlib
import json
from datetime import datetime, timezone


def record_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def digest(value):
    return hashlib.sha256(record_json(value).encode('utf-8')).hexdigest()


def capture_input(phase, inputs, parent=None):
    if phase not in ('preview', 'reveal') or (phase == 'preview' and parent is not None) or (phase == 'reveal' and not parent):
        raise ValueError('Invalid decision phase or parent')
    # Detach from mutable caller state before executing any decision.
    return {'schema': 1, 'phase': phase, 'capturedAtUtc': datetime.now(timezone.utc).isoformat(),
            'parentSha256': parent, 'inputs': json.loads(record_json(inputs))}


def complete_record(captured, output):
    body = {**captured, 'outputSha256': digest(output)}
    return {'body': body, 'sha256': digest(body)}


def verify_record(record, output, parent=None):
    try:
        body = record['body']
        if body['schema'] != 1 or body['phase'] not in ('preview', 'reveal'):
            return False
        if (body['phase'] == 'preview' and parent is not None) or (body['phase'] == 'reveal' and not parent):
            return False
        return body['parentSha256'] == parent and record['sha256'] == digest(body) and body['outputSha256'] == digest(output)
    except (KeyError, TypeError, ValueError):
        return False


def verify_run(result):
    """Verify the two linked decision records and their outputs, not authenticity."""
    try:
        records = result['decisionRecords']
        preview = records['preview']
        inputs = preview['body']['inputs']
        if not verify_record(preview, result['preview']) or inputs['metadata'] != result['metadata'] or inputs['provenance']['referenceSha256'] != result['referenceSha256']:
            return False
        reveal = records['reveal']
        return (reveal is None and result['live'] is None) or (reveal is not None and result['live'] is not None and verify_record(reveal, result['live'], preview['sha256']))
    except (KeyError, TypeError, ValueError):
        return False
