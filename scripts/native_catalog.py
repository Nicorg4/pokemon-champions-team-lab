"""Explicit local data-only catalog load; never execute upstream code."""
import hashlib
import json
import re

REVISION='dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24'
FORMAT='gen9championsvgc2026regmd'
MAX_CATALOG_BYTES=16*1024*1024

def load_catalog(path,expected_sha):
    if not isinstance(expected_sha,str) or not re.fullmatch(r'[0-9a-f]{64}',expected_sha):
        raise ValueError('Expected explicit catalog SHA-256')
    with path.open('rb') as f:
        raw=f.read(MAX_CATALOG_BYTES+1)
    if len(raw)>MAX_CATALOG_BYTES or hashlib.sha256(raw).hexdigest()!=expected_sha:
        raise ValueError('Catalog size or SHA-256 mismatch')
    def unique(pairs):
        result={}
        for k,v in pairs:
            if k in result:raise ValueError('Duplicate JSON key')
            result[k]=v
        return result
    def invalid(value):raise ValueError('Non-finite JSON number')
    data=json.loads(raw,object_pairs_hook=unique,parse_constant=invalid)
    if not isinstance(data,dict) or data.get('format')!='team-lab-showdown-catalog-v1':
        raise ValueError('Unexpected catalog format')
    p=data.get('provenance')
    if not isinstance(p,dict) or p.get('revision')!=REVISION or p.get('format')!=FORMAT or p.get('officialLegality')!='unknown':
        raise ValueError('Unexpected catalog provenance')
    for k in ('species','moves','items','abilities'):
        if not isinstance(data.get(k),list) or not 1<=len(data[k])<=10000:
            raise ValueError('Invalid catalog table: '+k)
    return {'sha256':expected_sha,'catalog':data}
