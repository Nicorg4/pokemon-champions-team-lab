// RR2.5 aggregation only: pair mechanics, evidence and matchup fit are explicit ports.
export function combinations(items,k){
  if(!Array.isArray(items)||!Number.isInteger(k)||k<0)throw new TypeError('Invalid combination input');
  const out=[];function rec(start,p){if(p.length===k){out.push(p);return;}for(let i=start;i<items.length;i++)rec(i+1,[...p,items[i]]);}rec(0,[]);return out;
}
export function matchupFromSignals({rivals,manualThreats=[],autoKnowledge,detected}){
  const threats=[...new Set([...manualThreats,...(autoKnowledge?detected.signals:[])])];
  const weather=['Rain','Sun','Snow','Sand'].find(x=>threats.includes(x))||'';
  const speedPressure=(threats.includes('Tailwind')?2:0)+(threats.includes('Weather speed')?3:0)+(threats.includes('Speed spam')?2:0)+(weather?1:0)+Math.min(3,detected.fast)*.65;
  return {threats,weather,speedPressure,weatherOffense:!!weather&&(threats.includes('Weather speed')||threats.includes('Tailwind')||threats.includes('Speed spam')),groundPressure:threats.includes('Ground spread')||rivals.filter(r=>r.type1==='Ground'||r.type2==='Ground').length>=2,specialPressure:threats.includes('Daño especial')};
}
export function createPreviewModel({canonicalOpponentId,adaptiveKnowledgeFor,opponentQuartetCoherence,opponentBringEvidence,opponentPairBringEvidence,opponentMatchupBringFit,m4PairMotif,m4OpponentPairLeadPropensity,m4OpponentLeadPropensity,opponentLeadEvidence}){
  function bringModel(rivals,ctx){
    const filled=rivals.map((r,i)=>({r,i,k:adaptiveKnowledgeFor(r.name),id:canonicalOpponentId(r.name)})).filter(x=>x.r.name),evidenceGames=ctx.rawGames;
    let base;
    if(filled.length<4)base={quartets:[],monMap:new Map(),evidenceGames,label:'Base',score:25,ambiguous:true};
    else {
      const raw=combinations(filled,4).map(group=>{
        const coherence=opponentQuartetCoherence(group);let score=coherence.score;
        group.forEach(x=>{const ev=opponentBringEvidence(x.r.name);score+=(ev.p-2/3)*20+opponentMatchupBringFit(x.r)});
        combinations(group,2).forEach(pair=>{const ev=opponentPairBringEvidence(pair[0].r.name,pair[1].r.name);score+=(ev.p-.4)*4*Math.min(1,ev.seen/5)});
        return {entries:group,score,coherence};
      });
      const max=Math.max(...raw.map(x=>x.score)),exps=raw.map(x=>Math.exp((x.score-max)/6.5)),sum=exps.reduce((a,b)=>a+b,0)||1;
      raw.forEach((x,i)=>x.weight=exps[i]/sum);raw.sort((a,b)=>b.weight-a.weight);
      const monMap=new Map();filled.forEach(x=>{const structural=raw.reduce((a,q)=>a+(q.entries.some(e=>e.id===x.id)?q.weight:0),0),ev=opponentBringEvidence(x.r.name),p=Math.max(.08,Math.min(.96,structural*.82+ev.p*.18)),effectiveP=p*.78+(2/3)*.22;monMap.set(x.id,{name:x.r.name,p,rawP:structural,evidence:ev,effectiveP})});
      const denom=[...monMap.values()].reduce((a,m)=>a+m.effectiveP,0)||1;monMap.forEach(m=>m.normalizedWeight=m.effectiveP/denom);
      const gap=raw.length>1?(raw[0].weight-raw[1].weight)*100:100,score=Math.min(92,32+Math.min(24,evidenceGames*1.3)+Math.min(30,gap*1.4));
      base={quartets:raw.slice(0,5),monMap,evidenceGames,label:score>=72?'Alta':score>=50?'Media':'Baja',score,ambiguous:!raw[1]||gap<9,gap};
    }
    const gap=Number(base.gap||0),effective=ctx.effectiveGames,score=Math.min(88,28+Math.min(28,effective*1.6)+Math.min(20,gap*.95));
    return {...base,evidenceGames:ctx.rawGames,effectiveEvidenceGames:+effective.toFixed(2),currentContextGames:ctx.currentGames,contextSeason:ctx.season,contextKnowledge:ctx.knowledge,score,label:score>=72?'Alta':score>=50?'Media':'Baja',ambiguous:base.ambiguous||effective<5};
  }
  function allLeadPairs(rivals,bring){
    const filled=rivals.map((r,i)=>({r,i,id:canonicalOpponentId(r.name)})).filter(x=>x.r.name);
    return combinations(filled,2).map(([a,b])=>{
      const motif=m4PairMotif(a.r,b.r),hist=m4OpponentPairLeadPropensity(a.r.name,b.r.name),la=m4OpponentLeadPropensity(a.r.name),lb=m4OpponentLeadPropensity(b.r.name);let score=motif.score;
      const quartetSupport=bring.quartets.reduce((sum,q)=>sum+(q.entries.some(e=>e.id===a.id)&&q.entries.some(e=>e.id===b.id)?q.weight:0),0);score+=(quartetSupport-.4)*20;
      score+=(hist.preview-1/15)*34*(.35+.65*hist.reliability);score+=(hist.givenTogether-1/6)*20*hist.reliability;
      score+=((la.preview-1/3)*(4+8*la.reliability)+(lb.preview-1/3)*(4+8*lb.reliability));score+=((la.givenBrought-.5)*6*la.reliability+(lb.givenBrought-.5)*6*lb.reliability);
      const reasons=[...motif.reasons];if(hist.hits>=1)reasons.push(`pair led ${hist.hits.toFixed(1)} weighted times`);if(la.hits>=2||lb.hits>=2)reasons.push('individual lead history supports this pair');if(quartetSupport>=.5)reasons.push('strong predicted bring-4 support');
      const roles=new Set([...(motif.A.k?.roles||[]),...(motif.B.k?.roles||[])]),signals=new Set([...(motif.A.k?.signals||[]),...(motif.B.k?.signals||[])]);
      return {pair:[a.r,b.r],score,roles,signals,quartetSupport,leadEvidence:opponentLeadEvidence(a.r.name,b.r.name),m4Evidence:hist,leadPropensity:[la,lb],motif,reasons:[...new Set(reasons)].slice(0,6)};
    }).sort((x,y)=>y.score-x.score);
  }
  return {bringModel,allLeadPairs};
}
// Input is the score-ranked output of allLeadPairs, as in RR2.5.
export function leadWeights(all,bring){
  if(!all.length)return [];
  const max=Math.max(...all.map(x=>x.score)),temperature=bring?.ambiguous?18:15,exps=all.map(x=>Math.exp((x.score-max)/temperature)),sum=exps.reduce((a,b)=>a+b,0)||1,raw=all.map((x,i)=>({...x,rawWeight:exps[i]/sum*100}));
  const chosen=[];let mass=0;for(const x of raw){chosen.push(x);mass+=x.rawWeight;if(chosen.length>=4&&mass>=78)break;if(chosen.length>=6)break;}
  const denom=chosen.reduce((s,x)=>s+x.rawWeight,0)||1;return chosen.map(x=>({...x,weight:x.rawWeight/denom*100,coveredMass:mass,rr25Flattened:true}));
}
export function openingScenarios(ws,bring){
  if(!ws.length)return [];
  const uncertain=bring?.ambiguous||bring?.score<65||(ws[0]?.rawWeight||0)<42,count=uncertain?Math.min(3,ws.length):Math.min(2,ws.length),chosen=ws.slice(0,count),sum=chosen.reduce((s,x)=>s+x.weight,0)||1;
  return chosen.map(x=>({board:x.pair,raw:x,weight:x.weight/sum,modelWeight:x.rawWeight||x.weight,rr25ScenarioCount:count}));
}
