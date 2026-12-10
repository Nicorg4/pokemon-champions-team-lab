#!/usr/bin/env python3
"""Local parity comparison; no catalog contents are exported. Use a hard timeout."""
import hashlib
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ALLOWED = {'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d', 'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}
ROOT = Path(__file__).resolve().parents[1]
if len(sys.argv) < 2:
    raise SystemExit('Usage: python scripts/compare_legacy_identity_mechanics.py <trusted HTML> [...]')
source = '\n'.join((ROOT / 'src/knowledge' / f).read_text() for f in ['identity.mjs','mechanic-lookup.mjs']).replace('export function', 'function')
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
            page.route('**/*', lambda route: route.abort())
            page.set_content(raw.decode(), wait_until='domcontentloaded')
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
            result = page.evaluate(r"""source=>{
              const {normalizePokemonName:norm,createIdentityLookup,createMechanicLookup,createMoveCoverage}=new Function(source+'\nreturn {normalizePokemonName,createIdentityLookup,createMechanicLookup,createMoveCoverage}')();
              const id=createIdentityLookup({roster:POKEMON_DB,megaFallbacks:{'floette eternal':'mega floette'}});
              const mk=createMechanicLookup({items:ITEM_KNOWLEDGE,abilities:ABILITY_KNOWLEDGE,itemAliases:OPPONENT_ITEM_ALIASES,abilityAliases:OPPONENT_ABILITY_ALIASES,moveAliases:MOVE_ALIASES,moveCatalog:MOVE_KNOWLEDGE,moveKnowledge,normalize:norm});
              const cov=createMoveCoverage({moveKnowledge,ownMoveMeta:OWN_MOVE_META,damageMoveMeta,normalize:norm});
              const counts={identity:0,mega:0,mechanics:0,coverage:0};
              const cmp=(kind,a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(kind+' mismatch: '+JSON.stringify(a)+' vs '+JSON.stringify(b));counts[kind]++};
              const variants=names=>new Set([...names.flatMap(n=>[n,n.toUpperCase(),'  '+n+'  ',n.replace(/ /g,'-')]),'',null,undefined,'unknown-test','Mega Unknown X']);
              for(const p of POKEMON_DB)cmp('identity',pokemonAliases(p),id.pokemonAliases(p));
              const queries=variants(POKEMON_DB.flatMap(p=>pokemonAliases(p)));
              for(const q of queries){cmp('identity',normalizePokemonName(q),norm(q));if(findPokemonByName(q)!==id.findPokemonByName(q))throw Error('identity reference mismatch');counts.identity++;cmp('identity',canonicalOpponentId(q),id.canonicalOpponentId(q));}
              for(const name of new Set([...CHAMPIONS_PREVIEW_NAMES,...POKEMON_DB.filter(p=>/^Mega /i.test(p.name)).map(p=>baseSpeciesNameForMember(p)), 'Floette Eternal','Unknown'])){
                cmp('mega',megaFormsForBase(name),id.megaFormsForBase(name));
                for(const item of ['','Eviolite','Testite','Testite X','Testite Y','Testite Z','Choice Specs'])for(const isMega of [true,false,undefined]){
                  const mon={name,item,isMega};cmp('mega',baseSpeciesNameForMember(mon),id.baseSpeciesNameForMember(mon));cmp('mega',inferMegaFormForMember(mon),id.inferMegaFormForMember(mon));
                }
              }
              for(const q of variants([...Object.keys(ITEM_KNOWLEDGE),...Object.values(OPPONENT_ITEM_ALIASES),...Object.values(OPPONENT_ABILITY_ALIASES),...Object.keys(ABILITY_KNOWLEDGE),...Object.keys(MOVE_KNOWLEDGE),...Object.keys(MOVE_ALIASES)])){
                for(const f of ['canonicalItemName','canonicalAbilityName','canonicalMoveName','canonicalOrRawMoveName','itemKnowledge','abilityKnowledge'])cmp('mechanics',window[f](q),mk[f](q));cmp('mechanics',isMegaStone(q),id.isMegaStone(q));
              }
              for(const name of variants([...Object.keys(MOVE_KNOWLEDGE),...Object.keys(OWN_MOVE_META)])){
                cmp('coverage',vMoveCoverage(name),cov.vMoveCoverage(name));cmp('coverage',[...v3rMoveCapabilities(name)],[...cov.v3rMoveCapabilities(name)]);cmp('coverage',hydratedOwnMove({name}),cov.hydratedOwnMove({name}));const meta=damageMoveMeta({name});cmp('coverage',damageMoveCanCalculate(meta),cov.damageMoveCanCalculate(meta));
              }
              return counts;
            }""", source)
            if errors:
                raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=digest, **result, pageErrors=len(errors))), flush=True)
            page.close()
    finally:
        browser.close()
