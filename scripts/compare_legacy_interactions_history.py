#!/usr/bin/env python3
"""Local differential check; never publish the backup or individual outputs."""
import hashlib, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ALLOWED={'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d','acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'}
ROOT=Path(__file__).resolve().parents[1]
source='\n'.join((ROOT/'src/engine'/p).read_text() for p in ['interactions.mjs','battle-context.mjs','opponent-history.mjs'])
source='\n'.join(l for l in source.splitlines() if not l.startswith('import ')).replace('export function ','function ')
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    try:
        for filename in sys.argv[2:]:
            raw=Path(filename).read_bytes(); digest=hashlib.sha256(raw).hexdigest()
            if digest not in ALLOWED: raise ValueError('Unrecognized reference')
            page=browser.new_page(); errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('dialog',lambda d:d.dismiss());page.route('**/*',lambda r:r.abort())
            page.set_content(raw.decode(),wait_until='domcontentloaded',timeout=30000)
            page.wait_for_function("document.documentElement.dataset.teamLabReady==='true'")
            page.evaluate("""async raw=>{await importData(new File([raw],'backup.json',{type:'application/json'}))}""",Path(sys.argv[1]).read_text())
            result=page.evaluate(r"""source=>{
              const mod=new Function(source+'\nreturn {createInteractionAnalyzer,createBattleContext,buildOpponentHistoryIndex,contextWeight}')();
              const analyzer=mod.createInteractionAnalyzer({hydratedOwnMove,abilityKnowledge,eff,ownSpeedModel,speedPairProbability,canonicalItemName,normalizePokemonName,ownBattleAbility,profileFor:v4ProfileFor});
              const counts={terrain:0,spread:0,portable:0,team:0,pair:0,weights:0,index:0,futureIsolation:0};
              const compare=(key,a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Mismatch '+key);counts[key]++};
              _analysisMemo=null;
              for(const [key,t] of Object.entries(teams)){
                state.team=key;BUILD_CAPABILITY_CACHE.clear();
                const megaModes=['',...t.members.filter(m=>inferMegaFormForMember(m)).map(m=>m.baseSpecies||baseSpeciesNameForMember(m))];
                for(const mode of megaModes){
                  const ms=t.members.map(m=>battleMemberForMode(m,mode));
                  for(const m of ms)compare('terrain',rr25TerrainSources(m),analyzer.terrainSources(m));
                  const check=(members,isPair=false)=>{compare('spread',allySpreadInteractions(members),analyzer.allySpreadInteractions(members));compare('portable',rr25PortableInteractions(members),analyzer.portableInteractions(members));if(isPair)compare('pair',pairInteractionAnalysis(members),analyzer.pairInteractionAnalysis(members));else compare('team',teamInteractionAnalysis(members),analyzer.teamInteractionAnalysis(members))};
                  check(ms);
                  for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){check(ms.filter((_,n)=>n!==i&&n!==j));check([ms[i],ms[j]],true);}
                }
              }
              const all=state.logs.slice();
              const ports={availableAt:l=>l.createdAt,isEligible:learningLogIntegrity,leadSlotId:m4LeadSlotId};
              const stable=x=>({logs:x.logs,effectiveLogs:x.effectiveLogs,currentContextGames:x.currentContextGames,mons:[...x.mons],pairs:[...x.pairs],context:x.context});
              for(const [key,t] of Object.entries(teams)){
                state.team=key;const season=rr25CurrentSeason(),knowledgeRevision=rr25CurrentKnowledgeVersion();
                if(!season||!knowledgeRevision)throw Error('Missing context');
                // Retrospective parity only: createdAt is not certified historical availability.
                const context=mod.createBattleContext({gameVersion:'legacy-fixture',regulation:'legacy-fixture',season,knowledgeRevision,decisionTimestamp:Math.max(...all.map(l=>l.createdAt))+1});
                const logs=fullPreviewLearningLogs();logs.forEach((l,i)=>compare('weights',rr25LogContextWeight(l,i,logs.length),mod.contextWeight(l,i,logs.length,context)));
                M4_HISTORY_CACHE={key:'',value:null};RR25_CONTEXT_CACHE.key='';
                compare('index',stable(m4OpponentHistoryIndex()),stable(mod.buildOpponentHistoryIndex(all,context,ports)));
                const cutoff=mod.createBattleContext({...context,decisionTimestamp:all[Math.floor(all.length/2)].createdAt});
                const prior=all.filter(l=>l.createdAt<cutoff.decisionMs);
                compare('futureIsolation',stable(mod.buildOpponentHistoryIndex(all,cutoff,ports)),stable(mod.buildOpponentHistoryIndex(prior,cutoff,ports)));
              }
              return {...counts,teams:Object.keys(teams).length,logs:all.length};
            }""",source)
            if errors: raise RuntimeError('Unexpected page errors')
            print(json.dumps(dict(sha256=digest,**result,pageErrors=len(errors))),flush=True);page.close()
    finally: browser.close()
