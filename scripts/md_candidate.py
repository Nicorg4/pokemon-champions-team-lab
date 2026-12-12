"""Validation-only M-D runtime. No default app, strategy or historical record changes."""
import argparse
import json
from pathlib import Path
from build_node_bundle import sha,verify_bundle
from md_catalog import patch_kernel,compile_data
from fast_session_runtime import FastDecisionSession
from node_runtime import Worker,WORKER
from team_builder import AUDIT, validate_request, from_member
from session_store import Journal
from decision_snapshot import verify_run


def query(bundle,projection,setup,config,timeout=30):
    kernel=patch_kernel(verify_bundle(bundle),projection)
    initial={'phase':'init','kernel':kernel,'projectedBackup':{'state':{'engineVersion':52,'dataSchemaVersion':36,'logs':[],'opponentIntel':{}},'teams':{}},'mechanics':None,'install':'()=>{}','setup':'cfg=>{window.runtimeGenerator=(function*(){})();return ('+setup+')(cfg)}','effective':'()=>({})','preview':'()=>({catalogOnly:true})','revealCode':'()=>null','config':config}
    with Worker(['node',str(WORKER)],timeout) as worker:
        worker.send(initial);result=worker.receive('input')['metadata'];worker.send({'phase':'analyze'});worker.receive('preview');worker.send({'phase':'finish'});worker.receive('complete');worker.finish()
    return result


AUDIT_MD = '''cfg=>{const result=('''+AUDIT+''')(cfg),rules=mdRules(cfg.members);
 // Positive source evidence only. Inherited or omitted move entries are not definitive prohibitions.
 for(const [i,m] of cfg.members.entries()){
  const p=findPokemonByName(m.name),facts=mdCandidateData.learnsets[p?.name];
  if(facts)for(const move of m.moves)if(!legalMovesForSpecies(p.name)?.moves?.some(n=>mdId(n)===mdId(move)))rules.unknown.push('Slot '+(i+1)+': '+move+' not found in candidate learnset');
 }
 const candidateReady=result.ready&&rules.rulesReady&&!rules.coverage.length;
 return {...result,rules,candidateReady,team:candidateReady?result.team:null};}'''


def audit(bundle,projection,value):
    return query(bundle,projection,AUDIT_MD,validate_request(value))


class MDCandidateSession(FastDecisionSession):
    """Only validation/replay journals; new mechanics and full legality unverified."""
    def __init__(self,journal,bundle,data,team,rivals,season,regulation,*,projection,audit_cache=True,timeout=150,purpose='validation'):
        if purpose not in ('validation','replay') or regulation!='M-D':raise ValueError('M-D candidate is validation/replay only')
        checked=audit(bundle,projection,{'name':data['teams'][team]['name'],'members':[from_member(m) for m in data['teams'][team]['members']]})
        if not checked['candidateReady']:raise ValueError('Own build not ready for M-D candidate; inspect audit')
        super().__init__(journal,bundle,data,team,rivals,season,regulation,audit=audit_cache,timeout=timeout,purpose=purpose)
        self.initial['kernel']=patch_kernel(bundle,projection,self.initial['kernel'])
        # Check Species Clause and battle-only identities on the preview too. Unknown
        # source membership is not a definitive rejection. Report effect gaps as
        # possibilities, not observed or probable abilities.
        self.initial['setup'] = "cfg=>{const meta=("+self.initial['setup']+r""")(cfg);
          const rules=mdRules(meta.rivals.map(name=>({name})));
          if(!rules.rulesReady)throw Error('M-D preview identity validation failed: '+rules.errors.join('; '));
          const possibleUnmodeledAbilities=meta.rivals.flatMap(name=>{
            const abilities=(speciesKnowledgeFor(name)?.abilities||[]).filter(a=>mdCandidateData.unsupported.abilities.some(x=>mdId(x)===mdId(a)));
            return abilities.length?[{name,abilities}]:[];
          });return {...meta,mdCoverage:{unknown:rules.unknown,possibleUnmodeledAbilities}};}"""
        facts=compile_data(bundle,projection)
        self.provenance.update(kernelSha256=sha(self.initial['kernel']),bridgeSha256=sha(''.join(self.initial[k] for k in ('setup','preview','revealCode','effective'))),sessionVariant='md-data-candidate',mdProjectionSha256=sha(json.dumps(facts,ensure_ascii=True,separators=(',',':'))),mdRunnerSha256=sha(Path(__file__).read_text()))



def replay(bundle,projection,original_path,session_id,replay_path,timeout=150):
    if Path(replay_path).exists():raise ValueError('Replay requires a new journal')
    with Journal(original_path) as original:entry=original.read(session_id)
    if not entry['preview'] or not entry['complete'] or entry['abandoned']:raise ValueError('Expected completed session')
    first=entry['preview']['payload'];saved=entry['complete']['payload']
    if not verify_run(saved) or saved['decisionRecords']['preview']!=first['record'] or saved['preview']!=first['preview']:raise ValueError('Invalid stored decision')
    inputs=first['record']['body']['inputs'];data=inputs['projectedBackup'];meta=inputs['metadata'];provenance=inputs['provenance']
    if provenance.get('sessionVariant')!='md-data-candidate' or provenance.get('cacheMode') not in ('combined-audit','combined-cached'):raise ValueError('Not an M-D candidate record')
    reveal=saved['decisionRecords']['reveal']['body']['inputs']['requestedLead'] if saved['decisionRecords']['reveal'] else None
    with Journal(replay_path) as journal,MDCandidateSession(journal,bundle,data,data['state']['team'],meta['rivals'],meta['season'],first['regulation'],projection=projection,audit_cache=provenance['cacheMode']=='combined-audit',timeout=timeout,purpose='replay') as session:
        if session.provenance!=provenance:raise ValueError('Source/runtime provenance mismatch')
        p=session.analyze()
        if session.record['body']['inputs']!=inputs or p['preview']!=saved['preview']:raise RuntimeError('Preview mismatch')
        actual=session.complete(reveal)
        for k in ('metadata','preview','live','generatedMechanics'):
            if actual[k]!=saved[k]:raise RuntimeError('Replay mismatch: '+k)
        strip=lambda x:{k:v for k,v in x.items() if k!='helperMs'}
        if strip(actual['cacheMetrics'])!=strip(saved['cacheMetrics']):raise RuntimeError('Replay cache mismatch')
        return {'status':'PASS','rows':len(actual['preview']['rows']),'live':actual['live'] is not None,'seconds':round(actual['analyzeSeconds'],3),'sessionId':p['sessionId']}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);sub=p.add_subparsers(dest='command',required=True)
    a=sub.add_parser('audit');a.add_argument('draft',type=Path)
    r=sub.add_parser('analyze');r.add_argument('draft',type=Path);r.add_argument('journal',type=Path);r.add_argument('--rivals',nargs=6,required=True);r.add_argument('--reveal',nargs=2);r.add_argument('--cached',action='store_true');r.add_argument('--timeout',type=float,default=150)
    q=sub.add_parser('replay');q.add_argument('journal',type=Path);q.add_argument('session');q.add_argument('replay_journal',type=Path);q.add_argument('--timeout',type=float,default=150)
    args=p.parse_args();bundle=json.loads(args.bundle.read_text())
    if args.command=='replay':
        print(json.dumps(replay(bundle,args.projection,args.journal,args.session,args.replay_journal,args.timeout)),flush=True);return
    draft=json.loads(args.draft.read_text());checked=audit(bundle,args.projection,draft)
    if args.command=='audit':
        print(json.dumps({k:v for k,v in checked.items() if k!='team'},ensure_ascii=False,indent=2));return
    if not checked['candidateReady']:raise ValueError('Candidate audit not ready')
    data={'state':{'engineVersion':52,'dataSchemaVersion':36},'teams':{'candidate':checked['team']}}
    with Journal(args.journal) as journal, MDCandidateSession(journal,bundle,data,'candidate',args.rivals,'M-9','M-D',projection=args.projection,audit_cache=not args.cached,timeout=args.timeout) as session:
        preview=session.analyze();result=session.complete(args.reveal);top=result['preview']['rows'][0]
        print(json.dumps({'status':'STRUCTURAL_PASS','officialLegality':'unknown','sessionId':preview['sessionId'],'knowledge':result['metadata']['knowledge'],'rows':len(result['preview']['rows']),'seconds':result['analyzeSeconds'],'top':{k:top.get(k) for k in ('names','lead','turn','turnAlternative','megaPlan')},'live':result['live']},ensure_ascii=False),flush=True)

if __name__=='__main__':main()
