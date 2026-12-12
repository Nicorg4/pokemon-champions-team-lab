#!/usr/bin/env python3
"""Local parity comparison; no catalog contents are exported. Use a hard timeout."""
import hashlib
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ALLOWED = {'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d', 'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}
SOURCE = Path(__file__).resolve().parents[1] / 'src/knowledge/species-lookup.mjs'
if len(sys.argv) < 2:
    raise SystemExit('Usage: python scripts/compare_legacy_species_lookup.py <trusted HTML> [...]')
source = SOURCE.read_text().replace('export function', 'function', 1)
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
    try:
        for filename in sys.argv[1:]:
            raw = Path(filename).read_bytes()
            digest = hashlib.sha256(raw).hexdigest()
            if digest not in ALLOWED:
                raise ValueError('Unrecognized reference')
            page = browser.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', lambda r: r.abort())
            page.set_content(raw.decode(), wait_until='domcontentloaded')
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
            result = page.evaluate(r"""source=>{
              const create = new Function(source+'\nreturn createSpeciesLookup')();
              const lookup = create({core:GAME_SPECIES_KNOWLEDGE,capabilities:RIVAL_SPECIES_CANONICAL,learnsets:RIVAL_LEGAL_MOVESETS,aliases:KNOWLEDGE_SPECIES_ALIASES,normalize:normalizePokemonName,findPokemon:findPokemonByName,canonicalId:canonicalOpponentId,ambiguousForms:new Set(['mega charizard','mega raichu'])});
              const names = new Set([...POKEMON_DB.flatMap(p=>[p.name,p.id,...pokemonAliases(p)]),...Object.keys(GAME_SPECIES_KNOWLEDGE),...Object.keys(RIVAL_SPECIES_CANONICAL),...Object.keys(RIVAL_LEGAL_MOVESETS),...Object.keys(KNOWLEDGE_SPECIES_ALIASES)]);
              const queries = new Set([...names].flatMap(n=>[n,n.toUpperCase(),'  '+n+'  ',n.replace(/ /g,'-')]));
              for(const q of ['mega charizard','mega raichu','mega unknown','unknown-test-species','',null,undefined])queries.add(q);
              let comparisons=0,approximate=0,missing=0,typeOnly=0;
              for(const q of queries){
                const expected=speciesKnowledgeFor(q),actual=lookup.species(q);
                if(JSON.stringify(expected)!==JSON.stringify(actual))throw Error('species mismatch: '+q);
                if(JSON.stringify(speciesKnowledgeKeys(q))!==JSON.stringify(lookup.keys(q)))throw Error('keys mismatch: '+q);
                if(!Object.is(legalMovesForSpecies(q),lookup.legalMoves(q)))throw Error('learnset mismatch: '+q);
                comparisons+=3;
                if(!actual)missing++;else{if(actual.approximate)approximate++;if(!actual.stats)typeOnly++;}
              }
              return {names:names.size,queries:queries.size,comparisons,approximate,missing,noStats:typeOnly};
            }""", source)
            if errors:
                raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=digest, **result, pageErrors=len(errors))), flush=True)
            page.close()
    finally:
        browser.close()
