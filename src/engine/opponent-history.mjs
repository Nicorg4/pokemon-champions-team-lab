import {historyBeforeDecision} from './battle-context.mjs';
// Preserve RR2.5 weighting on the temporally bounded eligible list.
export function contextWeight(log,index,total,{season,knowledgeRevision}){
  const sameKnowledge=Boolean(knowledgeRevision&&log?.knowledgeVersion===knowledgeRevision),sameSeason=Boolean(season&&log?.season===season);
  let weight=sameKnowledge&&sameSeason?1.35:sameKnowledge?1:sameSeason?.72:.18;
  if(!log?.knowledgeVersion)weight*=.72;
  if(!log?.season)weight*=.8;
  if(index>=Math.max(0,total-20))weight*=1.15;
  return weight;
}
export function buildOpponentHistoryIndex(logs,context,{availableAt,isEligible,leadSlotId}){
  if(typeof leadSlotId!=='function')throw new TypeError('Explicit opponent identity port required');
  const {accepted,excluded}=historyBeforeDecision(logs,context,{availableAt,isEligible});
  const mons=new Map(),pairs=new Map();
  const mon=id=>{if(!mons.has(id))mons.set(id,{bringSeen:0,bringHits:0,leadSeen:0,leadHits:0});return mons.get(id)};
  const pair=(a,b)=>{const k=[a,b].sort().join('|');if(!pairs.has(k))pairs.set(k,{bringSeen:0,together:0,leadSeen:0,leadHits:0});return pairs.get(k)};
  let effectiveGames=0,currentGames=0;
  accepted.forEach((log,i)=>{
    const w=contextWeight(log,i,accepted.length,context);effectiveGames+=w;
    if(log.season===context.season&&log.knowledgeVersion===context.knowledgeRevision)currentGames++;
    const preview=[...new Set((log.previewRivals||[]).map(r=>leadSlotId(r.name)).filter(Boolean))];
    const used=new Set((log.rivals||[]).map(r=>leadSlotId(r.name)).filter(Boolean));
    const stored=Array.isArray(log.rivalLead)&&log.rivalLead.length>=2?log.rivalLead:(log.rivals||[]).slice(0,2).filter(r=>r?.name).map(r=>r.name);
    const lead=new Set(stored.map(x=>leadSlotId(typeof x==='string'?x:x?.name)).filter(Boolean));
    for(const id of preview){const m=mon(id);m.bringSeen+=w;m.leadSeen+=w;if(used.has(id))m.bringHits+=w;if(lead.has(id))m.leadHits+=w;}
    for(let x=0;x<preview.length;x++)for(let y=x+1;y<preview.length;y++){
      const z=pair(preview[x],preview[y]);z.bringSeen+=w*.96;z.leadSeen+=w;if(used.has(preview[x])&&used.has(preview[y]))z.together+=w*.96;if(lead.has(preview[x])&&lead.has(preview[y]))z.leadHits+=w;
    }
  });
  return {logs:accepted.length,effectiveLogs:effectiveGames,currentContextGames:currentGames,mons,pairs,context:{season:context.season,knowledge:context.knowledgeRevision,rawGames:accepted.length,effectiveGames,currentGames},excluded};
}
