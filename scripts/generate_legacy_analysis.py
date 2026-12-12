#!/usr/bin/env python3
"""Generate a local, uncached capability/mode analysis bridge from an exact reference.

No catalogs, backups or UI code are extracted. The generated source stays under
private/ until the legacy publication review is complete. Never use untrusted HTML.
"""
import argparse
import hashlib
from pathlib import Path

ALLOWED = {
    'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d',
    'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e',
}


def section(source, start, end):
    if source.count(start) != 1 or source.count(end) != 1:
        raise ValueError('Non-unique extraction boundary: ' + start)
    a = source.index(start)
    b = source.index(end, a + len(start))
    return source[a:b].rstrip() + '\n'


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Unexpected reference structure: ' + old)
    return source.replace(old, new, 1)


def generate(raw):
    if hashlib.sha256(raw).hexdigest() not in ALLOWED:
        raise ValueError('Unrecognized reference SHA-256')
    html = raw.decode('utf-8')
    ability = section(html, 'function ownKnownAbilities(', 'function hydratedOwnMove(moveObj={})')
    ability += section(html, 'function ownBattleAbility(', 'function derivedOwnTags(mon,formName=\'\'){')
    base_tags = section(html, 'function derivedOwnTags(mon,formName=\'\'){', 'function battleMemberForMode(mon,activeMegaBase=\'\'){')
    base_tags = replace_once(base_tags, 'function derivedOwnTags(', 'function baseDerivedOwnTags(')
    tags = section(html, 'const v3rOldDerivedOwnTags=derivedOwnTags;', 'function v3rTrickRoomActive(')
    tags = replace_once(tags, 'const v3rOldDerivedOwnTags=derivedOwnTags;', 'const v3rOldDerivedOwnTags=baseDerivedOwnTags;')
    tags = replace_once(tags, 'derivedOwnTags=function(', 'function v4LegacyDerivedOwnTags(')
    constants = section(html, 'const BUILD_CAPABILITY_SCHEMA_VERSION=3;', 'function v4ProfileFor(')
    constants = replace_once(constants, 'const BUILD_CAPABILITY_CACHE=new Map();', '')
    constants = replace_once(constants, 'const v4LegacyDerivedOwnTags=derivedOwnTags;', '')
    signature = section(html, 'function v4CapabilitySignature(', 'function buildCapabilityProfile(')
    profile = section(html, 'function buildCapabilityProfile(', '// All existing systems keep their legacy tags')
    profile = replace_once(profile, ",sig=v4CapabilitySignature(mon,form);if(BUILD_CAPABILITY_CACHE.has(sig))return BUILD_CAPABILITY_CACHE.get(sig);", ';')
    profile = replace_once(profile, 'if(BUILD_CAPABILITY_CACHE.size>600)BUILD_CAPABILITY_CACHE.clear();BUILD_CAPABILITY_CACHE.set(sig,profile);return profile;', 'return profile;')
    final_tags = section(html, 'derivedOwnTags=function(mon,formName=\'\'){const tags=new Set(v5PreviousDerivedOwnTags', 'const v5PreviousSelectionRuleAdjustment=')
    final_tags = replace_once(final_tags, 'derivedOwnTags=function(', 'function decisionTags(')
    final_tags = replace_once(final_tags, 'v5PreviousDerivedOwnTags(mon,formName)', 'buildCapabilityProfile(mon,formName).legacyTags')
    modes = section(html, 'function v5ModeAnalysisUncached(', 'function teamModeAnalysis(')
    # The exact legacy grounding rule is an injected dependency of the mode analyzer.
    header = '''// Generated from a SHA-verified Engine 52 reference. Local-only transitional source.
// Scores/heuristics preserved; legacy global profile/mode caches deliberately not used.
export function createCapabilityAnalyzer(knowledge,{eff,megaAbilityFallbacks={}}){
 const {normalizePokemonName,findPokemonByName,speciesKnowledgeFor,inferMegaFormForMember,baseSpeciesNameForMember,abilityKnowledge,canonicalItemName,itemKnowledge,calculateOwnBattleStats,hydratedOwnMove,moveKnowledge,v3rMoveCapabilities,isMegaStone}=knowledge;
 const damageMoveMeta=knowledge.damageMoveMeta;
 if(typeof damageMoveMeta!=='function'||typeof eff!=='function')throw Error('Explicit damage metadata and type effectiveness ports required');
 const OWN_MEGA_ABILITY_FALLBACK=megaAbilityFallbacks;
'''
    # v5ForwardSpeedControl is needed only by the final decision-tag wrapper.
    forward = section(html, 'function v5ForwardSpeedControl(', 'function v5MoveTypePressure(')
    cap = header + ability + base_tags + tags + constants + signature + profile + forward + final_tags + 'return {buildCapabilityProfile,decisionTags,v4CapabilitySignature,canonicalTypesForOwn,ownBattleAbility};\n}\n'
    mode_header = '''export function createTeamModeAnalyzer({profileFor,canonicalOpponentId,hydratedOwnMove,canonicalTypesForOwn,damageGrounded}){
 const TEAM_MODE_SCHEMA_VERSION=1;
 const v4CapScore=(p,id)=>p?.capabilities?.[id]?.score||0;
 const v4Cap=(p,id,min=50)=>v4CapScore(p,id)>=min;
 const v5Clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,Number(n)||0));
 const v5Profile=mon=>profileFor(mon,mon?.battleFormName||mon?.name||'');
 const v5C=(mon,id)=>v4CapScore(v5Profile(mon),id);
 const v5Offense=mon=>Math.max(v5C(mon,'physical-offense'),v5C(mon,'special-offense'));
'''
    mode_helpers = section(html, 'function v5MoveTypePressure(', 'function v5OpponentTRBenefit(')
    mode = mode_header + mode_helpers + '''return function analyzeModes(members,context){
 if(!context?.matchup||!Number.isFinite(context.opponentSpeed?.slow)||!Number.isFinite(context.opponentSpeed?.fast))throw Error('Explicit matchup and opponent speed summary required');
 const matchupProfile=()=>context.matchup;
 const v5OpponentTRBenefit=()=>context.opponentSpeed;
 const v5WeatherFromProfile=()=>context.matchup.weather||'';
''' + modes + 'return v5ModeAnalysisUncached(members);\n};\n}\n'
    return cap + '\n' + mode


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('html', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if 'private' not in args.output.resolve().parts:
        raise ValueError('Generated source must stay in private/')
    source = generate(args.html.read_bytes())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(source, encoding='utf-8')
    print(hashlib.sha256(source.encode()).hexdigest(), len(source.encode()), 'bytes')


if __name__ == '__main__':
    main()
