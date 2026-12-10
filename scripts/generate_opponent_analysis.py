#!/usr/bin/env python3
"""Local-only extraction of effective M4.2/M4.3 opponent scoring, not catalogs."""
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
    profile = section(html, 'function m42OpponentCapabilityProfile(r={}){', '// Compatibility wrapper: older M4 callers')
    profile = replace_once(profile, 'function m42OpponentCapabilityProfile(', 'function baseProfile(')
    profile = replace_once(profile, 'const key=m42ProfileKey(r);if(M42_PROFILE_CACHE.has(key))return M42_PROFILE_CACHE.get(key);', '')
    profile = replace_once(profile, 'M42_PROFILE_CACHE.set(key,profile);return profile;', 'return profile;')
    mechanics = section(html, 'm4OpponentMechanics=function(r){', 'function m42PairConfidence(')
    mechanics = replace_once(mechanics, 'm4OpponentMechanics=function(r){', 'function m4OpponentMechanics(r){')
    mechanics = replace_once(mechanics, '\n};', '\n}')
    motif = section(html, 'm4PairMotif=function(a,b){\n const A=m4OpponentMechanics(a)', '// Bring-4 coherence now uses')
    motif = replace_once(motif, 'm4PairMotif=function(a,b){', 'function basePairMotif(a,b){')
    motif = replace_once(motif, '\n};', '\n}')
    quartet = section(html, 'opponentQuartetCoherence=function(entries){', 'function m42LeadDistributionSummary(')
    quartet = replace_once(quartet, 'opponentQuartetCoherence=function(entries){', 'function opponentQuartetCoherence(entries){')
    quartet = replace_once(quartet, '\n};', '\n}')
    enhanced = section(html, 'const m43PriorOpponentCapabilityProfile=m42OpponentCapabilityProfile;', '// Add only broad mechanics-first pair motifs.')
    enhanced = replace_once(enhanced, 'const m43PriorOpponentCapabilityProfile=m42OpponentCapabilityProfile;', '')
    enhanced = replace_once(enhanced, 'm42OpponentCapabilityProfile=function(r={}){', 'function m42OpponentCapabilityProfile(r={}){')
    enhanced = replace_once(enhanced, 'm43PriorOpponentCapabilityProfile(r)', 'baseProfile(r)')
    enhanced = replace_once(enhanced, '\n};', '\n}')
    final = section(html, 'const m43PriorPairMotif=m4PairMotif;', '// Make the UI/audit explicit that probabilities')
    final = replace_once(final, 'const m43PriorPairMotif=m4PairMotif;', '')
    final = replace_once(final, 'm4PairMotif=function(a,b){', 'function m4PairMotif(a,b){')
    final = replace_once(final, 'm43PriorPairMotif(a,b)', 'basePairMotif(a,b)')
    final = replace_once(final, '\n};', '\n}')
    fit = section(html, 'function opponentMatchupBringFit(r){', 'function opponentQuartetCoherence(entries){')
    fit = replace_once(fit, 'function opponentMatchupBringFit(r){', 'function opponentMatchupBringFit(r,ours){')
    fit = replace_once(fit, 'const defs=rivalDefs(r),ours=teams[state.team]?.members||[];', 'const defs=rivalDefs(r);')
    header = '''// Generated from a SHA-verified reference. No catalogs or persistent caches.
export function createOpponentAnalysis(ports){
 const {adaptiveKnowledgeFor,rivalKnowledgeBundle,m42RawMeta,observedOpponentSignals,canonicalMoveName,canonicalAbilityName,abilityKnowledge,moveKnowledge,normalizePokemonName,megaFormsForBase,speciesKnowledgeFor,rivalDefs,eff,combo}=ports;
 const m42Clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,Number(n)||0));
 const m42PairConfidence=(a,b)=>Math.sqrt(m42Clamp(a)*m42Clamp(b));
'''
    return header + profile + enhanced + mechanics + motif + final + quartet + fit + 'return {m42OpponentCapabilityProfile,m4OpponentMechanics,m4PairMotif,opponentQuartetCoherence,opponentMatchupBringFit};\n}\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('html', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if 'private' not in args.output.resolve().parts:
        raise ValueError('Generated source must stay under private/')
    source = generate(args.html.read_bytes())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(source, encoding='utf-8')
    print(hashlib.sha256(source.encode()).hexdigest(), len(source.encode()), 'bytes')


if __name__ == '__main__':
    main()
