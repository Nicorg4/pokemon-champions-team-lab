// Arithmetic extracted from calculateSteps; all strategic inputs are supplied.
// This is not a Selection engine and does not choose a lead or simulate a turn.
const clamp = n => Math.max(0,Math.min(100,n));
export function scoreSelectionMode({individual,pairSynergy,completeness,interactionScore,leadScore,selectionRuleScore,leadRuleScore,selectionLearning,historicalCalibration,competitiveTeamSample,empirical,weights,megaWeatherBonus,megaCandidateCount,shadowExpected,shadowMean,shadowEnabled}){
  if(individual.length!==4||shadowExpected.length!==4)throw new TypeError('Expected a four-member mode');
  const offense=individual.reduce((a,b)=>a+b.offense,0)/4,defense=individual.reduce((a,b)=>a+b.defense,0)/4,utility=individual.reduce((a,b)=>a+b.utility,0)/4;
  const selectionLearningCap=competitiveTeamSample>=6?12:8,selectionLearningImpact=Math.max(-selectionLearningCap,Math.min(selectionLearningCap,selectionLearning));
  const syn=clamp(35+pairSynergy*3.3+completeness+interactionScore),w=weights,totalW=Object.values(w).reduce((a,b)=>a+b,0)||1;
  let score=(offense*w.offense+defense*w.defense+utility*w.utility+syn*w.synergy+clamp(leadScore)*w.speed+empirical*w.empirical)/totalW+historicalCalibration;
  const ruleImpact=Math.min(0,selectionRuleScore)*.22+Math.max(0,selectionRuleScore)*.08+Math.min(0,leadRuleScore)*.05+Math.max(0,leadRuleScore)*.025;
  score=Math.max(1,score+ruleImpact+selectionLearningImpact+megaWeatherBonus);
  if(megaCandidateCount>1)score-=3.5*(megaCandidateCount-1);
  const shadowQuartet=shadowExpected.reduce((a,x)=>a+(x??shadowMean),0)/4;
  const shadowAssist=shadowEnabled?Math.max(-3.5,Math.min(3.5,(shadowQuartet-shadowMean)*.28)):0;
  score=Math.max(1,score+shadowAssist);
  return {score,offense,defense,utility,syn,selectionLearningCap,selectionLearningImpact,shadowQuartet,shadowAssist};
}
// Effective RR2.3 bound, not the obsolete -6 comment inside calculateSteps.
// Only guarantees that skipped modes cannot overtake the #1 mode under a
// penalty-only forward adjustment with this bound; lower ranks may differ.
export function forwardGate(preScores,maxPenalty){
  if(!Array.isArray(preScores)||preScores.some(n=>!Number.isFinite(n)||n<1)||!Number.isFinite(maxPenalty)||maxPenalty<0)throw new TypeError('Finite scores >=1 and a nonnegative penalty bound required');
  if(!preScores.length)return {cutoff:null,eligible:[]};
  const cutoff=Math.max(...preScores)-maxPenalty-.05;
  return {cutoff,eligible:preScores.map(s=>s>=cutoff)};
}
