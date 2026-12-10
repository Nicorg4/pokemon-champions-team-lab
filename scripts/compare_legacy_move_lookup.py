#!/usr/bin/env python3
"""Compare the injected move lookup against trusted local legacy references.
Requires Python Playwright and Chromium. Catalog contents remain local.
"""
import hashlib
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ALLOWED = {
    'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d',
    'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e',
}
SOURCE = Path(__file__).resolve().parents[1] / 'src/knowledge/move-lookup.mjs'
if len(sys.argv) < 2:
    raise SystemExit('Usage: python scripts/compare_legacy_move_lookup.py <trusted HTML> [...]')
source = SOURCE.read_text().replace('export function', 'function', 1)
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                args=['--no-sandbox', '--disable-dev-shm-usage'])
    try:
        for filename in sys.argv[1:]:
            raw = Path(filename).read_bytes()
            digest = hashlib.sha256(raw).hexdigest()
            if digest not in ALLOWED:
                raise ValueError('Unrecognized reference')
            page = browser.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', lambda route: route.abort())
            page.set_content(raw.decode(), wait_until='domcontentloaded')
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
            report = page.evaluate(r"""source=>{
              const create=(new Function(source+'\nreturn createMoveLookup'))();
              const lookup=create(MOVE_KNOWLEDGE,normalizePokemonName);
              const names=Object.keys(MOVE_KNOWLEDGE);
              const queries=names.flatMap(n=>[n,n.toUpperCase(),n.toLowerCase(),'  '+n+'  ',n.replace(/ /g,'-'),n.replace(/-/g,' ')]).concat(['','unknown-test-move',null,undefined]);
              let comparisons=0;const old=_analysisMemo;
              try{
                for(const cached of [false,true]){
                  _analysisMemo=cached?createAnalysisMemo():null;
                  for(const q of queries){
                    if(!Object.is(lookup(q),moveKnowledge(q)))throw Error('lookup mismatch');
                    comparisons++;
                  }
                }
              }finally{_analysisMemo=old}
              return{entries:names.length,queries:queries.length,comparisons,collisions:names.length-new Set(names.map(normalizePokemonName)).size};
            }""", source)
            if errors:
                raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=digest, **report, pageErrors=len(errors))), flush=True)
            page.close()
    finally:
        browser.close()
