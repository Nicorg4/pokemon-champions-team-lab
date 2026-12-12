#!/usr/bin/env python3
"""Offline preview/reveal CLI with a trusted reference and hybrid orchestration."""
import argparse
import hashlib
import json
import time
from pathlib import Path
from decision_snapshot import capture_input, complete_record, verify_record

ALLOWED = {'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d', 'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}

ROOT = Path(__file__).resolve().parents[1]
MODULES = ('selection-score.mjs', 'lead-search.mjs', 'selection-search.mjs', 'opening-search.mjs', 'forward-selection.mjs')


def load_modules():
    source = '\n'.join((ROOT / 'src/engine' / p).read_text(encoding='utf-8') for p in MODULES)
    return '\n'.join(line for line in source.splitlines() if not line.startswith('import ')).replace('export function ', 'function ')


def isolated_backup(data, team):
    state = data.get('state', {})
    if state.get('dataSchemaVersion') != 36:
        raise ValueError('Schema 36 required; migrate separately')
    roster = data.get('teams', {}).get(team)
    if not isinstance(roster, dict) or len(roster.get('members', [])) != 6:
        raise ValueError('Expected existing six-member team')
    selected = {k: roster[k] for k in ('name', 'members', 'synergy', 'turns', 'ruleProfile') if k in roster}
    clean = {k: state[k] for k in ('engineVersion', 'dataSchemaVersion', 'weights', 'advanced', 'algorithm') if k in state}
    clean.update(team=team, logs=[], rivals=[], opponentIntel={}, lastResults=[], lastRecommendation=None)
    return {'state': clean, 'teams': {team: selected}}


SETUP = r'''cfg=>{
  const t=teams[cfg.team];
  if(!t||t.members?.length!==6||Object.keys(teams).length!==1||state.logs.length!==0||Object.keys(state.opponentIntel?.species||{}).length!==0)throw Error('Isolation/import failed');
  if(state.engineVersion!==52||state.dataSchemaVersion!==36)throw Error('Unexpected engine or schema');
  const roster=t.members.map(m=>canonicalOpponentId(m.name));if(roster.some(x=>!x)||new Set(roster).size!==6)throw Error('Own identities must be distinct');
  const rivals=cfg.rivals.map(name=>{const p=findPokemonByName(name);if(!p)throw Error('Unknown rival identity');return {name:p.name,type1:p.t1,type2:p.t2}});
  const ids=rivals.map(r=>canonicalOpponentId(r.name));if(ids.length!==6||ids.some(x=>!x)||new Set(ids).size!==6)throw Error('Expected six distinct recognized rivals');
  state.team=cfg.team;state.rivals=rivals;state.archetypes=[];state.registerDraft={season:cfg.season};
  state.revealedOpponentLead=[];state.revealedOpponentBack=[];state.revealedOpponentMega='';state.battleTimeline=null;state.speedSimulation={stages:{},ourTailwind:false,rivalTailwind:false,trickRoom:false};
  state.lastResults=[];state.lastRecommendation=null;state.manualPlanOverride=null;state.selectedRecommendationIndex=0;state.battleSessionId='isolated-runtime-v1';runtimeResults=[];
  BUILD_CAPABILITY_CACHE.clear();TEAM_MODE_CACHE.clear();
  const audit=vTeamAudit(t);
  if(cfg.modular){
    const {createSelectionSearch,createLeadSearch,createOpeningSearch,createForwardSelection}=new Function(cfg.source+'\nreturn {createSelectionSearch,createLeadSearch,createOpeningSearch,createForwardSelection}')();
    const withField=(field,fn)=>{const prior=openingContext;openingContext=field;try{return fn()}finally{openingContext=prior}};
    const opening=createOpeningSearch({scenarioSet:m4OpeningScenarioSet,battleMemberForMode,openingFields,withField,tacticalEnsureCache,tacticalTurnActionCandidates,controlProfileForPair,tacticalPairScore,tacticalTurnActionRecord,canonicalOpponentId,rr23ScenarioModeRisk,rr23WideModeSafety});
    const forward=createForwardSelection({openingFields,withField,tacticalEnsureCache,m51ForwardBoardState,maxPenalty:RR23_FORWARD_MAX_PENALTY});
    const lead=createLeadSearch({combo,pairKey,pairLookup,leadRuleAdjustment,positionHistoryAdjustment,hierarchicalLearning,v4bHistoricalCalibration,leadSaturationAdjustment,leadSafetyAdjustment,pairInteractionAnalysis,turnPlanFor,evaluatePreviewOpening:opening});
    window.runtimeSelect=createSelectionSearch({combo,megaCandidatesForMembers,battleMemberForMode,shadowOwnEvaluations,monScores,pairLookup,pairKey,bestLead:lead,rr22DeploymentAdjustedInteractions,selectionRuleAdjustment,hierarchicalLearning,v4bHistoricalCalibration,completeness,empiricalBonus,megaWeatherControlBonus,explainCombo,normalizePokemonName,rr22SelectionForwardAdjustment:forward,recommendationTrust});
    const text=calculateSteps.toString(),start=text.indexOf('  const scoreMode='),end=text.indexOf('runtimeResults=results;');
    if(start<0||end<=start)throw Error('Unknown legacy boundary');
    const replacement='  const results=yield* window.runtimeSelect(t,{weights:state.weights,competitiveTeamSample:0,shadowEnabled:state.algorithm?.shadowAssist,maxPenalty:RR23_FORWARD_MAX_PENALTY});const trust=results[0]?.trust;';
    window.runtimeGenerator=(0,eval)('('+text.slice(0,start)+replacement+text.slice(end)+')')();
  }else window.runtimeGenerator=calculateSteps();
  return {engine:ENGINE_VERSION,schema:DATA_SCHEMA_VERSION,knowledge:GAME_KNOWLEDGE_VERSION,season:rr25CurrentSeason(),buildAuditReady:audit.ready,history:state.logs.length,teams:Object.keys(teams).length,rivals:rivals.map(r=>r.name)};
}'''
PREVIEW = r'''()=>{
  if(openingContext!==null||state.logs.length!==0||state.revealedOpponentLead.length!==0)throw Error('Unexpected decision context');
  const rows=state.lastResults;
  if(rows.length!==15||new Set(rows.map(r=>[...r.names].sort().join('|'))).size!==15||rows.some(r=>r.names.length!==4||new Set(r.names).size!==4||r.lead.length!==2||new Set(r.lead).size!==2||!r.lead.every(n=>r.names.includes(n))||!r.turn||!Number.isFinite(r.score)))throw Error('Incomplete recommendations');
  window.runtimePreviewSnapshot=JSON.stringify(rows);
  return {rows,modes:runtimeResults.reduce((a,r)=>a+(r._rr22Modes||[r]).length,0),forward:runtimeResults.flatMap(r=>r._rr22Modes||[r]).filter(r=>!r.forwardSelection?.skippedByPerformanceGate).length};
}'''
REVEAL = r'''names=>{
  const ids=names.map(canonicalOpponentId),board=ids.map(id=>state.rivals.find(r=>canonicalOpponentId(r.name)===id));
  if(ids.length!==2||new Set(ids).size!==2||board.some(r=>!r))throw Error('Reveal must identify two distinct preview rivals');
  state.revealedOpponentLead=board.map(r=>r.name);
  const p=tacticalLivePlan(selectedRecommendation());
  if(!p?.primary||!Array.isArray(p.cockpitActions)||p.cockpitActions.length!==2)throw Error('Incomplete live recommendation');
  if(window.runtimePreviewSnapshot!==JSON.stringify(state.lastResults))throw Error('Live decision mutated stored preview');
  return {revealed:state.revealedOpponentLead,primary:p.primary,alternative:p.alternative,actions:p.cockpitActions.map(tacticalTurnActionRecord),warnings:p.warnings||[]};
}'''


def run(html, data, team, rivals, season, reveal=None, chromium='/usr/bin/chromium', modular=True, generated_mechanics=False):
    from playwright.sync_api import sync_playwright
    raw = Path(html).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest not in ALLOWED:
        raise ValueError('Unrecognized reference SHA-256')
    if not isinstance(season, str) or not season.strip():
        raise ValueError('Explicit season label required')
    if len(rivals) != 6 or any(not isinstance(n, str) or not n.strip() for n in rivals):
        raise ValueError('Six nonempty rival names required')
    if reveal is not None and (len(reveal) != 2 or any(not isinstance(n, str) or not n.strip() for n in reveal)):
        raise ValueError('Two nonempty revealed names required')
    sanitized = json.dumps(isolated_backup(data, team), ensure_ascii=False, allow_nan=False)
    if generated_mechanics and not modular:
        raise ValueError('Generated mechanics requires hybrid orchestration')
    source = load_modules() if modular else ''
    mechanics = None
    if generated_mechanics:
        from runtime_mechanics import prepare, INSTALL
        mechanics = prepare(raw)
    provenance = {'referenceSha256': digest, 'coordinatorsSha256': hashlib.sha256(source.encode()).hexdigest(), 'mechanicsSha256': hashlib.sha256(mechanics['source'].encode()).hexdigest() if mechanics else None, 'runnerSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), 'snapshotSha256': hashlib.sha256((ROOT / 'scripts/decision_snapshot.py').read_bytes()).hexdigest(), 'adapterSha256': hashlib.sha256(INSTALL.encode()).hexdigest() if mechanics else None, 'modular': modular, 'generatedMechanics': generated_mechanics}

    errors, console, dialogs = [], [], []
    with sync_playwright() as w:
        browser = w.chromium.launch(executable_path=chromium, headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
        context = browser.new_context(offline=True, service_workers='block')
        page = context.new_page(); page.route('**/*', lambda r: r.abort())
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: console.append(m.text) if m.type == 'error' and not m.text.startswith('Failed to load resource') else None)
        page.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
        try:
            page.set_content(raw.decode('utf-8'), wait_until='domcontentloaded', timeout=30000)
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'", timeout=30000)
            page.evaluate("async raw=>{await importData(new File([raw],'isolated.json',{type:'application/json'}))}", sanitized)
            if mechanics:
                page.evaluate(INSTALL, mechanics)
            metadata = page.evaluate(SETUP, dict(team=team, rivals=rivals, season=season.strip(), modular=modular, source=source))
            effective = page.evaluate("()=>({team:teams[state.team],weights:state.weights,advanced:state.advanced,algorithm:state.algorithm,rivals:state.rivals,season:rr25CurrentSeason(),speedSimulation:state.speedSimulation,historyCount:state.logs.length})")
            captured = capture_input('preview', {'provenance': provenance, 'projectedBackup': json.loads(sanitized), 'effective': effective, 'metadata': metadata})
            start = time.monotonic()
            for _ in range(80):
                if page.evaluate('()=>window.runtimeGenerator.next().done'):
                    break
            else:
                raise RuntimeError('Incomplete generator')
            seconds = time.monotonic() - start
            preview = page.evaluate(PREVIEW)
            preview_record = complete_record(captured, preview)
            live = None
            reveal_record = None
            if reveal is not None:
                reveal_input = capture_input('reveal', {'requestedLead': reveal}, preview_record['sha256'])
                live = page.evaluate(REVEAL, reveal)
                reveal_record = complete_record(reveal_input, live)
            if not verify_record(preview_record, preview) or (reveal_record and not verify_record(reveal_record, live, preview_record['sha256'])):
                raise RuntimeError('Decision record integrity check failed')
            counts = page.evaluate('()=>window.runtimeMechanicsCounts||null')
            if generated_mechanics and (not counts or any(counts.get(k, 0) <= 0 for k in ('forward', 'risk', 'joint'))):
                raise RuntimeError('Generated mechanics not exercised')
            if errors or console or dialogs:
                raise RuntimeError('Unexpected page/console/dialog error: '+str((errors,console,dialogs)))
            return {'referenceSha256': digest, 'mode': 'hybrid-browser-bridge' if modular else 'legacy-browser-bridge', 'scope': 'isolated-build-config-no-history; catalog identity, not legality or historical replay', 'metadata': metadata, 'analyzeSeconds': seconds, 'preview': preview, 'live': live, 'generatedMechanics': counts, 'decisionRecords': {'preview': preview_record, 'reveal': reveal_record}}
        finally:
            context.close(); browser.close()


def write_private(path, result):
    path = Path(path).resolve()
    if 'private' not in path.parts or path.suffix != '.json':
        raise ValueError('Output must be a JSON file inside private/')
    encoded = json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x', encoding='utf-8') as f:
        f.write(encoded)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('html', type=Path); p.add_argument('backup', type=Path)
    p.add_argument('--team', required=True); p.add_argument('--season', required=True)
    p.add_argument('--rivals', nargs=6, required=True); p.add_argument('--reveal', nargs=2)
    p.add_argument('--legacy', action='store_true'); p.add_argument('--generated-mechanics', action='store_true'); p.add_argument('--out', type=Path, required=True); p.add_argument('--chromium', default='/usr/bin/chromium')
    a = p.parse_args()
    if 'private' not in a.out.resolve().parts or a.out.suffix != '.json' or a.out.exists():
        raise ValueError('Provide a new JSON output path under private/')
    result = run(a.html, json.loads(a.backup.read_text(encoding='utf-8')), a.team, a.rivals, a.season, a.reveal, a.chromium, not a.legacy, a.generated_mechanics)
    write_private(a.out, result)
    print(json.dumps({'status': 'PASS', 'mode': result['mode'], 'rows': len(result['preview']['rows']), 'modes': result['preview']['modes'], 'forward': result['preview']['forward'], 'live': result['live'] is not None, 'seconds': round(result['analyzeSeconds'], 3)}, allow_nan=False), flush=True)


if __name__ == '__main__':
    main()
