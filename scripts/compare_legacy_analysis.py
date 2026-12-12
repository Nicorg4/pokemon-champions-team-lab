#!/usr/bin/env python3
"""Local capability and mode analysis characterization. No builds printed."""
import hashlib
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from generate_legacy_analysis import generate

ALLOWED = {'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d', 'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}
ROOT = Path(__file__).resolve().parents[1]
if len(sys.argv) < 3:
    raise SystemExit('Usage: python scripts/compare_legacy_analysis.py <local backup> <trusted HTML> [...]')
paths = ['src/domain/stats.mjs','src/domain/stat-points.mjs','src/knowledge/identity.mjs','src/knowledge/move-lookup.mjs','src/knowledge/species-lookup.mjs','src/knowledge/mechanic-lookup.mjs','src/knowledge/build-stats.mjs','src/knowledge/build-audit.mjs','src/knowledge/knowledge.mjs','src/engine/team-analysis.mjs']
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
            generated = generate(raw).replace("export function ", "function ")
            result = page.evaluate(r"""source=>{
              const extracted = new Function(source+'\nreturn {createKnowledge,createCapabilityAnalyzer,createTeamModeAnalyzer,createTeamAnalysis}')();
              const k = extracted.createKnowledge({roster:POKEMON_DB,megaFallbacks:{'floette eternal':'mega floette'},core:GAME_SPECIES_KNOWLEDGE,capabilities:RIVAL_SPECIES_CANONICAL,learnsets:RIVAL_LEGAL_MOVESETS,speciesAliases:KNOWLEDGE_SPECIES_ALIASES,ambiguousForms:new Set(['mega charizard','mega raichu']),moveCatalog:MOVE_KNOWLEDGE,items:ITEM_KNOWLEDGE,abilities:ABILITY_KNOWLEDGE,itemAliases:OPPONENT_ITEM_ALIASES,abilityAliases:OPPONENT_ABILITY_ALIASES,moveAliases:MOVE_ALIASES,ownMoveMeta:OWN_MOVE_META,damageMoveMeta,baseOverrides:OWN_BASE_STATS,previewNames:CHAMPIONS_PREVIEW_NAMES,natureEffects:NATURE_EFFECTS});
              const cap=extracted.createCapabilityAnalyzer({...k,damageMoveMeta},{eff,megaAbilityFallbacks:OWN_MEGA_ABILITY_FALLBACK});
              const modes=extracted.createTeamModeAnalyzer({profileFor:(m,f)=>m.capabilityProfile||cap.buildCapabilityProfile(m,f),canonicalOpponentId:k.canonicalOpponentId,hydratedOwnMove:k.hydratedOwnMove,canonicalTypesForOwn:cap.canonicalTypesForOwn,damageGrounded});
              const analyzeTeam=extracted.createTeamAnalysis({buildCapabilityProfile:cap.buildCapabilityProfile,createModeAnalyzer:profileFor=>extracted.createTeamModeAnalyzer({profileFor,canonicalOpponentId:k.canonicalOpponentId,hydratedOwnMove:k.hydratedOwnMove,canonicalTypesForOwn:cap.canonicalTypesForOwn,damageGrounded})});
              const counts={profile:0,tags:0,modes:0,scopedModes:0,cacheMutation:0};
              const compare=(key,a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Parity mismatch: '+key);counts[key]++;};
              const variants=mon=>[mon,{...mon,tags:[...(mon.tags||[]),'synthetic-custom-tag']},{...mon,stats:'32 HP / 32 Atk / 2 Spe'},{...mon,stats:'2 HP / 32 SpA / 32 Spe'},{...mon,item:'Choice Scarf'},{...mon,item:'Focus Sash'},{...mon,nature:'Brave'},{...mon,moves:[{name:'Trick Room'},{name:'Protect'}]},{...mon,moves:[{name:'Tailwind'},{name:'Helping Hand'}]},{...mon,moves:[{name:'Fake Out'},{name:'Parting Shot'}]},{...mon,moves:[{name:'Unknown Fixture Move',power:120,type:'Fire'}]},{...mon,ability:'Drizzle',baseAbility:'Drizzle'}];
              const check=(mon,form)=>{BUILD_CAPABILITY_CACHE.clear();compare('profile',buildCapabilityProfile(mon,form),cap.buildCapabilityProfile(mon,form));compare('tags',derivedOwnTags(mon,form),cap.decisionTags(mon,form));};
              for(const team of Object.values(teams))for(const mon of team.members){
                for(const v of variants(mon))check(v,undefined);
                const form=inferMegaFormForMember(mon);if(form)check({...mon,megaActive:true},form);
                BUILD_CAPABILITY_CACHE.clear();const first=buildCapabilityProfile(mon);const changed={...mon,tags:[...(mon.tags||[]),'synthetic-custom-tag']};const warm=buildCapabilityProfile(changed);BUILD_CAPABILITY_CACHE.clear();const cold=buildCapabilityProfile(changed);
                if(!first.legacyTags.includes('synthetic-custom-tag')&& !warm.legacyTags.includes('synthetic-custom-tag') && cold.legacyTags.includes('synthetic-custom-tag') && cap.buildCapabilityProfile(changed).legacyTags.includes('synthetic-custom-tag'))counts.cacheMutation++;
              }
              for(const name of CHAMPIONS_PREVIEW_NAMES)check({name,stats:'32 HP / 32 Atk / 2 Spe',nature:'Hardy',moves:[{name:'Protect'}]},undefined);
              for(const [teamKey,team] of Object.entries(teams)){
                state.team=teamKey;BUILD_CAPABILITY_CACHE.clear();TEAM_MODE_CACHE.clear();
                const members=team.members.map(m=>battleMemberForMode(m,''));
                const context={matchup:matchupProfile(),opponentSpeed:v5OpponentTRBenefit()};
                compare('modes',v5ModeAnalysisUncached(members),modes(members,context));
                compare('scopedModes',v5ModeAnalysisUncached(members),analyzeTeam(members,context).modes);
                for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
                  const quartet=members.filter((_,n)=>n!==i&&n!==j);compare('modes',v5ModeAnalysisUncached(quartet),modes(quartet,context));compare('scopedModes',v5ModeAnalysisUncached(quartet),analyzeTeam(quartet,context).modes);
                }
              }
              return {...counts,teams:Object.keys(teams).length,logs:state.logs.length};
            }""", source+"\n"+generated)
            if errors:
                raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=digest, **result, pageErrors=len(errors))), flush=True)
            page.close()
    finally:
        browser.close()
