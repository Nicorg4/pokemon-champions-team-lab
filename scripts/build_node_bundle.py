#!/usr/bin/env python3
"""Create a local-only, deterministic Node compatibility bundle from a trusted HTML."""
import argparse
import hashlib
import json
from pathlib import Path
from node_kernel import generate_kernel
from generate_forward_mechanics import generate
from local_runtime import write_private

FORMAT = 'team-lab-node-bridge-1'
KERNEL_HASHES = {
    'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d': '380b454fb850137dadbba355c98b002d95e37db835d875c4b9abe72cfbff53e6',
    'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e': '8ee46c6419dc26446f2a1029aa9e0e78af00ada4216083bebf8636ba353f2f01',
}
MECHANICS_HASH = '024aeef50cfb05dec500c7da927feaae9676498a0f5362f24d003c873b8ca194'


def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def verify_bundle(bundle):
    if not isinstance(bundle, dict) or bundle.get('format') != FORMAT or set(bundle) != {'format', 'referenceSha256', 'kernel', 'mechanics'}:
        raise ValueError('Unexpected bundle format')
    ref = bundle['referenceSha256']
    if ref not in KERNEL_HASHES or not isinstance(bundle['kernel'], str) or sha(bundle['kernel']) != KERNEL_HASHES[ref]:
        raise ValueError('Unrecognized kernel')
    if not isinstance(bundle['mechanics'], str) or sha(bundle['mechanics']) != MECHANICS_HASH:
        raise ValueError('Unrecognized mechanics')
    return bundle


def build(raw):
    return verify_bundle({'format': FORMAT, 'referenceSha256': hashlib.sha256(raw).hexdigest(), 'kernel': generate_kernel(raw), 'mechanics': generate(raw)})


def main():
    p = argparse.ArgumentParser(description=__doc__); p.add_argument('html', type=Path); p.add_argument('output', type=Path)
    a = p.parse_args(); bundle = build(a.html.read_bytes()); write_private(a.output, bundle)
    print(json.dumps({'status': 'PASS', 'format': FORMAT, 'referenceSha256': bundle['referenceSha256'], 'kernelSha256': sha(bundle['kernel']), 'mechanicsSha256': sha(bundle['mechanics'])}))


if __name__ == '__main__':
    main()
