"""M12 semantic candidate: bind the existing M4.3 Tailwind repair to M11 forward ports."""
import argparse
import json
from pathlib import Path
from build_node_bundle import sha
from generate_opponent_analysis import replace_once
from local_runtime import ROOT
from md_damage_candidate import DamageCandidateSession, audit
from decision_snapshot import verify_run
from session_store import Journal

TACTICAL_REVISION='md-tailwind-projection-v1'
MARKER='function m51FieldProjection(actions=[],board=[],baseResult=null){'
FIELD=' if(!current.rivalTailwind&&ctl.tailwind){'
BRANCH="if(ctl.tailwind)cands.push({kind:'control',control:'tailwind',value:68,evidence:.68,label:'Tailwind'});"
RETURN='return {m51ForwardBoardState,m51TargetProjection,m51StageDelta,rr23ChoiceLockFriction,rr23UnburdenActivation};'


def patch_mechanics(mechanics, diagnostic=False):
    source=mechanics['source']
    module=(ROOT/'src/engine/tailwind-projection.mjs').read_text().replace('export function ','function ')
    adapter='const rrTailwindProjection=createTailwindProjection({confidenceFor:(r,board)=>rr23ModeProfile(r,board).tailwind,identity:canonicalOpponentId,isActive:()=>!!readSpeedSimulation()?.rivalTailwind});\n'
    source=replace_once(source,MARKER,module+'\n'+adapter+MARKER)
    if source.count(FIELD)!=1 or source.count(BRANCH)!=2:raise ValueError('Unexpected Tailwind boundaries')
    line=source[source.index(FIELD):].splitlines()[0]
    source=replace_once(source,line,' next.rivalTailwindProbability=rrTailwindProjection.project(board,baseResult?.actionDenial);')
    source=source.replace(BRANCH,"{const tw=rrTailwindProjection.response(rival,board);if(tw)cands.push(tw);}")
    ports=replace_once(mechanics['forwardPorts'],'opponentControlProfile,','rr23ModeProfile,')
    source=replace_once(source,'opponentControlProfile,','rr23ModeProfile,')
    if diagnostic:
        source=replace_once(source,RETURN,RETURN.replace('};',',m51FieldProjection,m52OpponentResponseDistribution};'))
    return {**mechanics,'source':source,'forwardPorts':ports}


class TailwindCandidateSession(DamageCandidateSession):
    """Separate semantic experiment; unchanged M11 and previous replays."""
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        mechanics=patch_mechanics(self.initial['mechanics'])
        self.initial['mechanics']=mechanics
        self.initial['setup']='cfg=>{const meta=('+self.initial['setup']+')(cfg);return {...meta,tacticalRevision:'+json.dumps(TACTICAL_REVISION)+'};}'
        self.provenance.update(mechanicsSha256=sha(mechanics['source']),bridgeSha256=sha(''.join(self.initial[k] for k in ('setup','preview','revealCode','effective'))),sessionVariant='md-tailwind-candidate',tailwindRunnerSha256=sha(Path(__file__).read_text()))


def replay(bundle,projection,original,sid,destination,timeout=150):
    if Path(destination).exists():raise ValueError('Replay requires a new journal')
    with Journal(original) as j:e=j.read(sid)
    if not e['preview'] or not e['complete'] or e['abandoned']:raise ValueError('Expected completed candidate session')
    p=e['preview']['payload'];saved=e['complete']['payload'];i=p['record']['body']['inputs'];provenance=i['provenance'];meta=i['metadata'];data=i['projectedBackup']
    if not verify_run(saved) or saved['decisionRecords']['preview']!=p['record'] or saved['preview']!=p['preview']:raise ValueError('Invalid stored decision')
    if provenance.get('sessionVariant')!='md-tailwind-candidate' or provenance.get('cacheMode') not in ('combined-audit','combined-cached'):raise ValueError('Expected M12 Tailwind record')
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    with Journal(destination) as j,TailwindCandidateSession(j,bundle,data,data['state']['team'],meta['rivals'],meta['season'],p['regulation'],projection=projection,audit_cache=provenance['cacheMode']=='combined-audit',timeout=timeout,purpose='replay') as s:
        if s.provenance!=provenance:raise ValueError('Source/runtime provenance mismatch')
        s.analyze();actual=s.complete(reveal)
        if s.record['body']['inputs']!=i:raise RuntimeError('Replay input mismatch')
        for key in ('metadata','preview','live','generatedMechanics'):
            if actual[key]!=saved[key]:raise RuntimeError('Replay output mismatch: '+key)
        strip=lambda x:{k:v for k,v in x.items() if k!='helperMs'}
        if strip(actual['cacheMetrics'])!=strip(saved['cacheMetrics']):raise RuntimeError('Replay cache mismatch')
        return {'status':'PASS','rows':len(actual['preview']['rows']),'live':actual['live'] is not None,'seconds':round(actual['analyzeSeconds'],3)}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);sub=p.add_subparsers(dest='command',required=True)
    a=sub.add_parser('analyze');a.add_argument('draft',type=Path);a.add_argument('journal',type=Path);a.add_argument('--rivals',nargs=6,required=True);a.add_argument('--reveal',nargs=2);a.add_argument('--cached',action='store_true');a.add_argument('--timeout',type=float,default=150)
    r=sub.add_parser('replay');r.add_argument('journal',type=Path);r.add_argument('session');r.add_argument('destination',type=Path);r.add_argument('--timeout',type=float,default=150)
    a=p.parse_args();bundle=json.loads(a.bundle.read_text())
    if a.command=='replay':print(json.dumps(replay(bundle,a.projection,a.journal,a.session,a.destination,a.timeout)),flush=True);return
    checked=audit(bundle,a.projection,json.loads(a.draft.read_text()))
    if not checked['candidateReady']:raise ValueError('Candidate build not ready; inspect M11 audit')
    data={'state':{'engineVersion':52,'dataSchemaVersion':36},'teams':{'candidate':checked['team']}}
    with Journal(a.journal) as j,TailwindCandidateSession(j,bundle,data,'candidate',a.rivals,'M-9','M-D',projection=a.projection,audit_cache=not a.cached,timeout=a.timeout) as s:
        p=s.analyze();result=s.complete(a.reveal)
        print(json.dumps({'status':'STRUCTURAL_PASS','tacticalRevision':TACTICAL_REVISION,'sessionId':p['sessionId'],'rows':len(result['preview']['rows']),'seconds':result['analyzeSeconds'],'live':result['live'] is not None}),flush=True)

if __name__=='__main__':main()
