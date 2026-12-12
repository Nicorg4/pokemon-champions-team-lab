// Effective RR2.3 lead ranking. Tactical and history providers remain explicit ports.
export function createLeadSearch(ports){
 const {combo,pairKey,pairLookup,leadRuleAdjustment,positionHistoryAdjustment,hierarchicalLearning,v4bHistoricalCalibration,leadSaturationAdjustment,leadSafetyAdjustment,pairInteractionAnalysis,turnPlanFor,evaluatePreviewOpening}=ports;
function bestLead(members,t){
  const ranked=[];
  combo(members,2).forEach(pair=>{
    const key=pairKey(pair[0].name,pair[1].name);let s=pairLookup(t.synergy,key)*8;const tags=pair.flatMap(x=>x.tags);
    if(tags.includes('fakeout'))s+=10;if(tags.includes('speed'))s+=8;if(tags.includes('setup')&&(tags.includes('fakeout')||tags.includes('speed')))s+=9;
    const rules=leadRuleAdjustment(pair,members),hist=positionHistoryAdjustment(pair,members),learn=hierarchicalLearning(members,pair),historicalCalibration=v4bHistoricalCalibration(members,pair),saturation=leadSaturationAdjustment(pair),safety=leadSafetyAdjustment(pair),allyInteraction=pairInteractionAnalysis(pair),plan=turnPlanFor(pair,members,t);
    s+=rules.score+hist.score+learn.lead+learn.turn*.55+historicalCalibration.lead+saturation.score+safety.score+allyInteraction.score+plan.score;
    const opening=evaluatePreviewOpening(pair,members);if(opening){const wideSafetyPenalty=Math.max(-12,Math.min(0,safety.score*.48)),modeAdj=opening.rr23ModeRisk?.leadAdjustment||0;s=50+40*Math.tanh(opening.score/160)+Math.max(-3,Math.min(3,learn.lead))+Math.max(-6,Math.min(6,historicalCalibration.lead))+Math.max(-3,Math.min(3,pairLookup(t.synergy,key)*.3))+wideSafetyPenalty+modeAdj;opening.audit=opening.audit||{};opening.audit.wideDistributionSafety={rawScore:safety.score,applied:wideSafetyPenalty,notes:[...(safety.notes||[])],scenarioCount:safety.scenarioCount||0,coveredMass:safety.coveredMass||0,expectedThreat:safety.expected||0,tailThreat:safety.tail||0};opening.audit.rr23ModeRisk=opening.rr23ModeRisk||null;Object.assign(plan,{primary:opening.primary,alternative:opening.alternative,warnings:[...plan.warnings,...(opening.warnings||[])]});}
    ranked.push({pair,s,key,rules,hist,learn,historicalCalibration,saturation,safety,allyInteraction,plan,opening});
  });ranked.sort((a,b)=>b.s-a.s);const best=ranked[0];if(best)best.runnerUp=ranked[1]||null;return best;
}
 return bestLead;
}
