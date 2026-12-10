// Operation-scoped opening search. Mechanics and field context are injected.
// Preserve legacy ordering, cache key and mutable audit/seed ownership.
export function openingActionPairs(ca=[],cb=[],board=[],canonicalOpponentId){
 const out=[],seen=new Set(),add=(x,y)=>{if(!x||!y)return;const k=`${x.mon.name}:${x.text}|${y.mon.name}:${y.text}`;if(!seen.has(k)){seen.add(k);out.push([x,y])}};
 const A=ca.slice(0,3),B=cb.slice(0,3);for(const x of A)for(const y of B)add(x,y);
 const strategic=a=>a.kind!=='damage'||a.kind==='pivot'||a.kind==='feint';
 for(const x of ca.filter(strategic))for(const y of B.slice(0,2))add(x,y);
 for(const y of cb.filter(strategic))for(const x of A.slice(0,2))add(x,y);
 const targets=(board||[]).map(r=>canonicalOpponentId(r.name)),best=(arr,t,kinds=['damage','pivot','feint','fakeout','taunt'])=>arr.find(a=>a.target&&canonicalOpponentId(a.target.name)===t&&kinds.includes(a.kind));
 if(targets.length===2){
  const [t0,t1]=targets,a0=best(ca,t0),a1=best(ca,t1),b0=best(cb,t0),b1=best(cb,t1);add(a0,b0);add(a1,b1);add(a0,b1);add(a1,b0);
  for(const x of ca.filter(a=>a.kind==='fakeout')){const xt=canonicalOpponentId(x.target?.name||'');add(x,best(cb,xt));add(x,best(cb,xt===t0?t1:t0))}
  for(const y of cb.filter(a=>a.kind==='fakeout')){const yt=canonicalOpponentId(y.target?.name||'');add(best(ca,yt),y);add(best(ca,yt===t0?t1:t0),y)}
 }
 for(const x of ca.filter(a=>a.kind==='damage'&&!a.target).slice(0,1))for(const y of B.slice(0,2))add(x,y);
 for(const y of cb.filter(a=>a.kind==='damage'&&!a.target).slice(0,1))for(const x of A.slice(0,2))add(x,y);
 return out;
}
export function weightedLowerQuartile(reads=[]){const xs=[...reads].sort((a,b)=>a.best.score-b.best.score);let c=0;for(const x of xs){c+=x.weight;if(c>=.25)return x.best.score}return xs[0]?.best?.score||0}
export function createOpeningSearch({scenarioSet,battleMemberForMode,openingFields,withField,tacticalEnsureCache,tacticalTurnActionCandidates,controlProfileForPair,tacticalPairScore,tacticalTurnActionRecord,canonicalOpponentId,rr23ScenarioModeRisk,rr23WideModeSafety}){
 const memo=new Map();let hypotheses=null;
 function baseOpening(pair,members){
  if(!hypotheses)hypotheses=scenarioSet();if(!hypotheses.length)return null;
  const key='m4#'+members.map(m=>`${m.name}:${m.battleFormName}`).sort().join('|')+'#'+pair.map(m=>m.name).sort().join('|');if(memo.has(key))return memo.get(key);
  const active=new Set(pair.map(m=>m.name)),legalMembers=members.map(m=>active.has(m.name)?m:battleMemberForMode(m,'')),legalPair=pair.map(m=>legalMembers.find(p=>p.name===m.name));const reads=[];
  for(const h of hypotheses){const board=h.board;if(!board?.length)continue;const field=openingFields(legalPair,board);withField(field,()=>{
   tacticalEnsureCache(board);const ca=tacticalTurnActionCandidates(legalPair[0],legalPair,board,legalMembers),cb=tacticalTurnActionCandidates(legalPair[1],legalPair,board,legalMembers),control=controlProfileForPair(board),pairs=openingActionPairs(ca,cb,board,canonicalOpponentId);let best=null,alt=null;
   for(const [x,y] of pairs){const sc=tacticalPairScore([x,y],{pair:legalPair,members:legalMembers},board,control);if(!best||sc.score>best.score){alt=best;best=sc}else if(!alt||sc.score>alt.score)alt=sc}
   if(best)reads.push({board,weight:h.weight,modelWeight:h.modelWeight,best,alt,raw:h.raw,forwardContext:field});
  });}
  if(!reads.length)return null;const mean=reads.reduce((s,r)=>s+r.best.score*r.weight,0),downside=weightedLowerQuartile(reads),line=actions=>actions.map(a=>`${a.mon.name}: ${a.text}`).join(' · '),first=reads[0],robust=mean*.80+downside*.20;
  const value={score:robust,primary:line(first.best.actions),alternative:line(first.alt?.actions||[]),warnings:[],audit:{engine:'joint-opening-m4-robust',scenarioCoverage:reads.reduce((s,r)=>s+(r.modelWeight||0),0),scenarios:reads.map(r=>({opponents:r.board.map(m=>m.name),activeMega:legalPair.find(m=>m.megaActive)?.name||'',weight:r.weight,modelWeight:r.modelWeight,score:r.best.score,forwardRaw:null,ourFaint:null,turn2Speed:null,reasons:r.raw?.reasons||[],actions:r.best.actions.map(tacticalTurnActionRecord)})),mean,downside,score:robust},_rr22ForwardSeeds:reads.map(r=>({board:r.board,weight:r.weight,actions:r.best.actions,base:r.best,plan:{pair:legalPair,members:legalMembers},context:r.forwardContext}))};
  if(legalPair.some(m=>m.megaActive)){const baseMembers=members.map(m=>battleMemberForMode(m,'')),basePair=pair.map(m=>baseMembers.find(x=>x.name===m.name)),base=evaluate(basePair,baseMembers);if(base&&base.score>value.score){memo.set(key,base);return base}}memo.set(key,value);return value;
 }
 function evaluate(pair,members){
  const opening=baseOpening(pair,members);if(!opening||opening._rr23Applied)return opening;
  const seeds=opening._rr22ForwardSeeds||[],scenarios=[];for(const seed of seeds){const field=seed.context||openingFields(seed.plan?.pair||pair,seed.board||[]);withField(field,()=>{const r=rr23ScenarioModeRisk(seed.actions||[],seed.plan||{pair,members},seed.board||[],seed.base||null);scenarios.push({...r,weight:+seed.weight||0,opponents:(seed.board||[]).map(x=>x.name)})})}
  if(!scenarios.length){opening._rr23Applied=true;return opening}
  const wsum=scenarios.reduce((s,x)=>s+x.weight,0)||1,expected=scenarios.reduce((s,x)=>s+x.risk*x.weight,0)/wsum,worst=Math.max(...scenarios.map(x=>x.risk)),trRise=scenarios.reduce((s,x)=>s+x.trRise*x.weight,0)/wsum,speedTail=Math.max(...scenarios.map(x=>x.speedTail||0)),wide=rr23WideModeSafety(pair,members);
  const exactPenalty=Math.min(14,expected*.42+Math.max(0,worst-10)*.22+trRise*2.5+speedTail*3.5),leadPenalty=Math.min(20,exactPenalty+Math.max(0,-wide.leadAdjustment));opening.rr23ModeRisk={expected,worst,trRise,speedTail,wideExpected:wide.expected,wideTail:wide.tail,leadAdjustment:-leadPenalty,wideAdjustment:wide.leadAdjustment,scenarios:scenarios.map(x=>({opponents:x.opponents,weight:x.weight,risk:+x.risk.toFixed(2),trRise:+x.trRise.toFixed(3),speedTail:+x.speedTail.toFixed(3)})),wideScenarios:wide.scenarios};opening._rr23Applied=true;
  if(expected>=7||wide.tail>=10){opening.warnings=[...(opening.warnings||[]),`MODE RISK · critical board-state actions retain ${expected.toFixed(1)} weighted risk points after denial${wide.tail>=10?` · wider preview tail ${wide.tail.toFixed(1)}`:''}.`]}
  return opening;
 }
 return evaluate;
}
