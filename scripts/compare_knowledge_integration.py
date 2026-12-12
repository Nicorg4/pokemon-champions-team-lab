#!/usr/bin/env python3
"""Local parity check against SHA-verified HTML and a local backup. No builds printed."""
import hashlib
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ALLOWED = {'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d', 'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}
ROOT = Path(__file__).resolve().parents[1]
if len(sys.argv) < 3:
    raise SystemExit('Usage: python scripts/compare_knowledge_integration.py <local backup> <trusted HTML> [...]')
paths = ['src/domain/stats.mjs','src/domain/stat-points.mjs','src/knowledge/identity.mjs','src/knowledge/move-lookup.mjs','src/knowledge/species-lookup.mjs','src/knowledge/mechanic-lookup.mjs','src/knowledge/build-stats.mjs','src/knowledge/build-audit.mjs','src/knowledge/knowledge.mjs']
source = '\n'.join((ROOT / path).read_text() for path in paths)
source = '\n'.join(line for line in source.splitlines() if not line.startswith('import ')).replace('export function ', 'function ').replace('export const ', 'const ')
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    try:
        for filename in sys.argv[2:]:
            raw = Path(filename).read_bytes()
            digest = hashlib.sha256(raw).hexdigest()
            if digest not in ALLOWED:
                raise ValueError('Unrecognized reference')
            page = browser.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: d.dismiss())
            page.route('**/*', lambda route: route.abort())
            page.set_content(raw.decode(), wait_until='domcontentloaded')
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
            page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""", Path(sys.argv[1]).read_text())
            result = page.evaluate(r"""source=>{
              const extracted = new Function(source+'\nreturn {createKnowledge,vStatRead}')();
              const k = extracted.createKnowledge({roster:POKEMON_DB,megaFallbacks:{'floette eternal':'mega floette'},core:GAME_SPECIES_KNOWLEDGE,capabilities:RIVAL_SPECIES_CANONICAL,learnsets:RIVAL_LEGAL_MOVESETS,speciesAliases:KNOWLEDGE_SPECIES_ALIASES,ambiguousForms:new Set(['mega charizard','mega raichu']),moveCatalog:MOVE_KNOWLEDGE,items:ITEM_KNOWLEDGE,abilities:ABILITY_KNOWLEDGE,itemAliases:OPPONENT_ITEM_ALIASES,abilityAliases:OPPONENT_ABILITY_ALIASES,moveAliases:MOVE_ALIASES,ownMoveMeta:OWN_MOVE_META,damageMoveMeta,baseOverrides:OWN_BASE_STATS,previewNames:CHAMPIONS_PREVIEW_NAMES,natureEffects:NATURE_EFFECTS});
              const calc=k.calculateOwnBattleStats,audit=k;
              const counts={stats:0,allocations:0,buildAudit:0,teamAudit:0};
              const compare=(key,a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Parity mismatch: '+key);counts[key]++;};
              const allocations=['',null,undefined,'32 HP / 32 Atk / 2 Spe','99 HP','1 HP/2 HP','1 HP//2 Spe','bad','-1 HP','1.5 HP','32 HP/32 Atk/32 Spe','0 HP'];
              for(const stat of STAT_POINT_KEYS) for(let n=0;n<=34;n++) allocations.push(n+' '+stat,n+' '+stat+'/'+n+' '+stat);
              for(const input of allocations)compare('allocations',vStatRead(input),extracted.vStatRead(input));
              for(const name of CHAMPIONS_PREVIEW_NAMES) for(const nature of ['Hardy']) for(const stats of ['','32 HP / 32 Atk / 2 Spe','2 HP / 32 SpA / 32 Spe']){
                const mon={name,nature,stats};compare('stats',calculateOwnBattleStats(mon),calc(mon));
              }
              for(const name of ['unknown-test-species','mega charizard','mega raichu'])compare('stats',calculateOwnBattleStats({name}),calc({name}));
              for(const team of Object.values(teams)){
                compare('teamAudit',vTeamAudit(team),audit.vTeamAudit(team));
                compare('teamAudit',vTeamAudit({...team,members:team.members.slice(0,5)}),audit.vTeamAudit({...team,members:team.members.slice(0,5)}));
                const repeated={...team,members:team.members.map(m=>({...m,item:'Choice Specs'}))};compare('teamAudit',vTeamAudit(repeated),audit.vTeamAudit(repeated));
                for(const mon of team.members){
                  for(const form of [undefined,mon.name,mon.megaForm,mon.baseSpecies])compare('stats',calculateOwnBattleStats(mon,form),calc(mon,form));
                  const variants=[mon,{...mon,stats:'99 HP'},{...mon,stats:'1 HP/2 HP'},{...mon,stats:''},{...mon,nature:'invalid'},{...mon,item:''},{...mon,item:'unknown-test-item'},{...mon,baseAbility:'unknown-test-ability',ability:'unknown-test-ability'},{...mon,moves:[]},{...mon,moves:[...mon.moves,mon.moves[0]]},{...mon,isMega:true,item:'Choice Specs'},{...mon,item:'Assault Vest',moves:[{name:'Protect'}]}];
                  for(const variant of variants)compare('buildAudit',vBuildAudit(variant),audit.vBuildAudit(variant));
                }
              }
              return {...counts,teams:Object.keys(teams).length,logs:state.logs.length};
            }""", source)
            if errors:
                raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=digest, **result, pageErrors=len(errors))), flush=True)
            page.close()
    finally:
        browser.close()
