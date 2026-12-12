import {historyBeforeDecision} from './battle-context.mjs';
import {contextWeight,buildOpponentHistoryIndex} from './opponent-history.mjs';
// Legacy parity provider on an explicitly bounded, integrity-eligible snapshot.
// This path preserves legacy lead fallback; lead-observations.mjs is the separate
// stricter evidence-quality experiment, not yet used to change model scores.
export function createPreviewEvidence(logs,context,{availableAt,isEligible,leadSlotId,canonicalOpponentId}){
  if(typeof leadSlotId!=='function'||typeof canonicalOpponentId!=='function')throw new TypeError('Explicit identity ports required');
  const ports={availableAt,isEligible,leadSlotId};
  const {accepted,excluded}=historyBeforeDecision(logs,context,ports);
  const index=buildOpponentHistoryIndex(accepted,context,{availableAt,isEligible,leadSlotId});
  const mons=new Map(),pairs=new Map();
  const mon=id=>{if(!mons.has(id))mons.set(id,{seen:0,brought:0,currentSeen:0});return mons.get(id)};
  const pair=(a,b)=>{const key=[a,b].sort().join('|');if(!pairs.has(key))pairs.set(key,{seen:0,together:0,currentSeen:0,leadSeen:0,hits:0,leadCurrentSeen:0});return pairs.get(key)};
  accepted.forEach((log,i)=>{
    const w=contextWeight(log,i,accepted.length,context);
    const preview=[...new Set((log.previewRivals||[]).map(r=>leadSlotId(r.name)).filter(Boolean))],used=new Set((log.rivals||[]).map(r=>leadSlotId(r.name)).filter(Boolean));
    const stored=Array.isArray(log.rivalLead)&&log.rivalLead.length>=2?log.rivalLead:(log.rivals||[]).slice(0,2).filter(r=>r?.name).map(r=>r.name);
    const lead=stored.map(x=>leadSlotId(typeof x==='string'?x:x?.name)).filter(Boolean);
    for(let x=0;x<preview.length;x++){
      const a=preview[x],m=mon(a);m.seen+=w;if(w>=1)m.currentSeen+=w;if(used.has(a))m.brought+=w;
      for(let y=x;y<preview.length;y++){
        const b=preview[y],p=pair(a,b);p.seen+=w;if(w>=1)p.currentSeen+=w;if(used.has(a)&&used.has(b))p.together+=w;
        if(lead.length>=2){p.leadSeen+=w;if(w>=1)p.leadCurrentSeen+=w;if(lead.includes(a)&&lead.includes(b))p.hits+=w;}
      }
    }
  });
  const ctx=index.context;
  function opponentBringEvidence(name){const {seen,brought,currentSeen}=mons.get(canonicalOpponentId(name))||{seen:0,brought:0,currentSeen:0};return {p:(4+brought)/(6+seen),seen,brought,currentSeen,reliability:Math.min(1,seen/8),context:ctx};}
  function opponentPairBringEvidence(a,b){const {seen,together,currentSeen}=pairs.get([canonicalOpponentId(a),canonicalOpponentId(b)].sort().join('|'))||{seen:0,together:0,currentSeen:0};return {p:(2+together)/(5+seen),seen,together,currentSeen};}
  function opponentLeadEvidence(a,b){const r=pairs.get([canonicalOpponentId(a),canonicalOpponentId(b)].sort().join('|')),seen=r?.leadSeen||0,hits=r?.hits||0,currentSeen=r?.leadCurrentSeen||0;return {p:(1/15*14+hits)/(14+seen),seen,hits,currentSeen};}
  function m4OpponentLeadPropensity(name){const m=index.mons.get(leadSlotId(name))||{leadSeen:0,leadHits:0,bringHits:0};return {preview:(1/3*8+m.leadHits)/(8+m.leadSeen),givenBrought:(.5*6+m.leadHits)/(6+m.bringHits),seen:m.leadSeen,brought:m.bringHits,hits:m.leadHits,reliability:Math.min(1,m.leadSeen/10)};}
  function m4OpponentPairLeadPropensity(a,b){const p=index.pairs.get([leadSlotId(a),leadSlotId(b)].sort().join('|'))||{leadSeen:0,leadHits:0,together:0};return {preview:(1/15*10+p.leadHits)/(10+p.leadSeen),givenTogether:(1/6*7+p.leadHits)/(7+p.together),seen:p.leadSeen,together:p.together,hits:p.leadHits,reliability:Math.min(1,(p.leadSeen+p.together)/16)};}
  return {context:ctx,excluded,opponentBringEvidence,opponentPairBringEvidence,opponentLeadEvidence,m4OpponentLeadPropensity,m4OpponentPairLeadPropensity};
}
