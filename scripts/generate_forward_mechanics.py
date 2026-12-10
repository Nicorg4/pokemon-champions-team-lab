#!/usr/bin/env python3
"""Generate local board projection and joint-risk mechanics from exact trusted references.
No data catalogs or backups are copied. Generated code stays under private/.
"""
import argparse
import hashlib
from pathlib import Path
from generate_opponent_analysis import ALLOWED, section, replace_once

# Include effective wrappers in their original evaluation order, not just M5.1.
FORWARD_SECTIONS = [
    ('const M51_FORWARD_SCHEMA_VERSION=1;', 'const m51PriorPairScore=tacticalPairScore;'),
    ('const M52_FORWARD_SCHEMA_VERSION=2;', 'function m52ForwardSnapshot('),
    ('m52OpponentResponseDistribution=function(actions=[],post=[],board=[],denial=null,outEvents=[]){\n  const guardPriority=', 'const rr2PriorWarnings=tacticalWarnings;'),
    ('const rr21PriorResponseDistribution=m52OpponentResponseDistribution;', 'const RR21_STATE_DAMAGE_CACHE='),
    ('const rr21PriorRivalBestT2Action=m52RivalBestT2Action;', '// Expose the corrected forward state'),
    ('function rr23UnburdenActivation(', '// M5 selection authority remains bounded'),
]
RISK_SECTIONS = [
    ('function rr23Cap(', 'let RR23_WIDE_MODE_CACHE='),
    ('function rr25ActionMoveName(', 'const rr25PriorTacticalPairScore=tacticalPairScore;'),
]
FORWARD_PORTS = 'V4_TERRAIN_MOVES,V4_WEATHER_MOVES,abilityKnowledge,buildCapabilityProfile,buildHasCapability,canonicalAbilityName,canonicalItemName,canonicalMoveName,canonicalOpponentId,controlProfileForPair,damageMoveMeta,hydratedOwnMove,itemKnowledge,m33ActionDenialCoverage,m3fActionExecutionRisk,m3fTrickRoomCoverage,mcContextMove,normalizePokemonName,opponentControlProfile,ownBattleAbility,quickDamageOpponentFour,quickDamageRivalStats,readSpeedSimulation,rivalKnownAbility,rivalKnownItem,rivalProtectProfile,rr21ActionMoveType,rr21TypeChangeAbility,rr2SwitchCandidateRows,speedPairProbability,speedStage,stageMultiplier,tTerrainEffects,tacticalActionHits,tacticalActsBefore,tacticalMoveAccuracy,tacticalMoveMultiplier,tacticalOwnContext,tacticalOwnDamage,tacticalOwnSpeed,tacticalPostMon,tacticalRedirectionInfo,tacticalRisk,tacticalRivalDamage,tacticalRivalMovePool,tacticalRivalProfile,tacticalRivalSpeed,tacticalTerrain,tacticalThreatRows,tacticalWeather,v3rMoveCapabilities'
RISK_PORTS = 'adaptiveKnowledgeFor,buildHasCapability,canonicalOpponentId,controlProfileForPair,damageMoveMeta,fakeOutLegalInto,fakeOutSuccessProbability,hydratedOwnMove,m33ActionDenialCoverage,m42OpponentCapabilityProfile,m4OpponentMechanics,megaFormsForBase,moveKnowledge,normalizePokemonName,ownSpeedModel,readPreviewRivals,readSpeedSimulation,rivalSpeedModel,rr22SpeedUpsetExecutionRisk,rr22TrickRoomThreatConfidence,rrActionDamageFloor,speedPairProbability,tacticalActsBefore,tacticalClamp,tacticalMoveAccuracy,tacticalMoveOrderProbability,tacticalOwnSpeed,tacticalTerrain,tacticalThreatRows,tacticalWeather'

def generate(raw):
    if hashlib.sha256(raw).hexdigest() not in ALLOWED:
        raise ValueError('Unrecognized reference SHA-256')
    html=raw.decode('utf-8')
    def one_line(marker):
        if html.count(marker)!=1:raise ValueError('Non-unique helper: '+marker)
        return html[html.index(marker):].splitlines()[0]+'\n'
    clamp23=one_line('function rr23Clamp(')
    forward=one_line('function rr2Clamp(')+clamp23+'\n'.join(section(html,a,b) for a,b in FORWARD_SECTIONS)
    forward=replace_once(forward,'!!state.speedSimulation?.ourTailwind','!!readSpeedSimulation()?.ourTailwind')
    forward=replace_once(forward,'!!state.speedSimulation?.rivalTailwind','!!readSpeedSimulation()?.rivalTailwind')
    forward=replace_once(forward,'!!state.speedSimulation?.trickRoom','!!readSpeedSimulation()?.trickRoom')
    risk=clamp23+'\n'.join(section(html,a,b) for a,b in RISK_SECTIONS)
    risk=replace_once(risk,'(state.rivals||[])','(readPreviewRivals()||[])')
    risk=replace_once(risk,'!state.speedSimulation?.trickRoom','!readSpeedSimulation()?.trickRoom')
    return ('// Local generated transitional mechanics, exact legacy formulas.\n'
            +'export function createForwardMechanics(ports){\n const {'+FORWARD_PORTS+'}=ports;\n'+forward
            +'return {m51ForwardBoardState,m51TargetProjection,m51StageDelta,rr23ChoiceLockFriction,rr23UnburdenActivation};\n}\n'
            +'export function createJointRisk(ports){\n const {'+RISK_PORTS+'}=ports;\n'+risk
            +'return {rr24ActionEraseBeforeActRisk,rr23ScenarioModeRisk,rr25JointTurnAdjustment};\n}\n')

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('html',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
    if 'private' not in a.output.resolve().parts:raise ValueError('Generated source must stay under private/')
    source=generate(a.html.read_bytes());a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(source,encoding='utf-8');print(hashlib.sha256(source.encode()).hexdigest(),len(source.encode()),'bytes')
if __name__=='__main__':main()
