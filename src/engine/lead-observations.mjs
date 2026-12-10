import {historyBeforeDecision} from './battle-context.mjs';
import {contextWeight} from './opponent-history.mjs';

// New evidence-quality path, independent of the legacy predictor. An explicit
// array is not proof of observation: the caller must attest its provenance.
export function indexLeadObservations(logs,context,{availableAt,isEligible,leadSlotId,isConfirmed}){
  if(typeof leadSlotId!=='function'||typeof isConfirmed!=='function')throw new TypeError('Explicit identity and confirmation ports required');
  const {accepted,excluded}=historyBeforeDecision(logs,context,{availableAt,isEligible});
  const counts={confirmed:0,unverifiedExplicit:0,inferred:0,unknown:0}, mons=new Map(),pairs=new Map();
  const idOf=x=>leadSlotId(typeof x==='string'?x:x?.name);
  const unique=rows=>[...new Set(rows.map(idOf).filter(Boolean))];
  const record=(map,key)=>{if(!map.has(key))map.set(key,{confirmedSeen:0,confirmedHits:0,unverifiedExplicitSeen:0,unverifiedExplicitHits:0,inferredSeen:0,inferredHits:0});return map.get(key)};
  accepted.forEach((log,i)=>{
    const preview=unique(log.previewRivals||[]),set=new Set(preview);
    const explicit=Array.isArray(log.rivalLead)?unique(log.rivalLead):[];
    const fallback=unique((log.rivals||[]).slice(0,2));
    const valid=ids=>ids.length===2&&ids.every(id=>set.has(id));
    let kind='unknown',lead=[];
    if(log.rivalLead!=null&&(!Array.isArray(log.rivalLead)||log.rivalLead.length>0)){
      if(Array.isArray(log.rivalLead)&&log.rivalLead.length===2&&valid(explicit)){kind=isConfirmed(log)===true?'confirmed':'unverifiedExplicit';lead=explicit;}
    }else if(valid(fallback)){kind='inferred';lead=fallback;}
    counts[kind]++;
    if(kind==='unknown')return;
    const w=contextWeight(log,i,accepted.length,context),seenKey=kind+'Seen',hitsKey=kind+'Hits';
    for(const a of preview){const m=record(mons,a);m[seenKey]+=w;if(lead.includes(a))m[hitsKey]+=w;}
    for(let x=0;x<preview.length;x++)for(let y=x+1;y<preview.length;y++){
      const a=preview[x],b=preview[y],p=record(pairs,[a,b].sort().join('|'));p[seenKey]+=w;if(lead.includes(a)&&lead.includes(b))p[hitsKey]+=w;
    }
  });
  return {counts,excluded,mons,pairs};
}
