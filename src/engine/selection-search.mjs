import {scoreSelectionMode,forwardGate} from './selection-score.mjs';
// Transitional coordinator. Ports must be stable for the entire synchronous
// operation, including between generator yields. No UI, persistence or clock.
export function createSelectionSearch(ports){
  const {combo,megaCandidatesForMembers,battleMemberForMode,shadowOwnEvaluations,monScores,pairLookup,pairKey,bestLead,rr22DeploymentAdjustedInteractions,selectionRuleAdjustment,hierarchicalLearning,v4bHistoricalCalibration,completeness,empiricalBonus,megaWeatherControlBonus,explainCombo,normalizePokemonName,rr22SelectionForwardAdjustment,recommendationTrust}=ports;
  return function* select(team,{weights,competitiveTeamSample,shadowEnabled,maxPenalty}){
    if(!team?.members?.length)return [];
    const scoreMode=(rawMembers,idx,activeMegaBase='')=>{
      const members=rawMembers.map(m=>battleMemberForMode(m,activeMegaBase)),shadowRoster=shadowOwnEvaluations(activeMegaBase),shadowMap=new Map(shadowRoster.map(x=>[x.name,x.expected])),shadowMean=shadowRoster.length?shadowRoster.reduce((a,b)=>a+b.expected,0)/shadowRoster.length:50;
      const indiv=members.map(monScores);
      let pairSynergy=0;combo(members,2).forEach(p=>pairSynergy+=pairLookup(team.synergy,pairKey(p[0].name,p[1].name)));
      const lead=bestLead(members,team),interactions=rr22DeploymentAdjustedInteractions(members,lead),selectionRules=selectionRuleAdjustment(members),selectionLearning=hierarchicalLearning(members),historicalCalibration=v4bHistoricalCalibration(members),complete=completeness(members);
      const emp=empiricalBonus(members.map(m=>m.name)),weatherBonus=megaWeatherControlBonus(activeMegaBase,rawMembers),candidates=megaCandidatesForMembers(rawMembers);
      const scored=scoreSelectionMode({individual:indiv,pairSynergy,completeness:complete,interactionScore:interactions.selectionScore,leadScore:lead.s,selectionRuleScore:selectionRules.score,leadRuleScore:lead.rules.score,selectionLearning:selectionLearning.selection,historicalCalibration:historicalCalibration.selection,competitiveTeamSample,empirical:emp.score,weights,megaWeatherBonus:weatherBonus,megaCandidateCount:candidates.length,shadowExpected:members.map(m=>shadowMap.get(m.name)),shadowMean,shadowEnabled});
      const forwardSelection={score:0,expected:null,worst:null,penalty:0,deferred:true};
      const ex=explainCombo(members,lead,selectionRules,interactions),active=candidates.find(c=>normalizePokemonName(c.base)===normalizePokemonName(activeMegaBase))||null;
      return {idx:idx+1,members,rawMembers,lead,selectionRules,interactions,forwardSelection,score:scored.score,ex,offense:scored.offense,defense:scored.defense,utility:scored.utility,syn:scored.syn,empirical:emp.score,empUses:emp.used,selectionLearning,historicalCalibration,selectionLearningCap:scored.selectionLearningCap,selectionLearningImpact:scored.selectionLearningImpact,shadowQuartet:scored.shadowQuartet,shadowAssist:scored.shadowAssist,turn:lead.plan.primary,turnAlternative:lead.plan.alternative,turnWarnings:lead.plan.warnings,megaPlan:active?{base:active.base,active:active.form}:null};
    };
    const groups=[],quartets=combo(team.members,4);
    for(const [idx,rawMembers] of quartets.entries()){
      const candidates=megaCandidatesForMembers(rawMembers),modes=[];
      if(!candidates.length)modes.push(scoreMode(rawMembers,idx));
      else for(const c of candidates){modes.push(scoreMode(rawMembers,idx,c.base));yield {completed:idx,total:quartets.length};}
      // Preserve reference enumeration order: preForwardScore is not stored by
      // the legacy scoreMode. Do not reorder the calls to mutable legacy ports.
      groups.push(modes);yield {completed:idx+1,total:quartets.length};
    }
    const {cutoff}=forwardGate(groups.flat().map(m=>m.score),maxPenalty),results=[];
    for(const modes of groups){
      for(const mode of modes){
        const pre=mode.score;
        if(pre>=cutoff){mode.forwardSelection=rr22SelectionForwardAdjustment(mode.lead);mode.score=Math.max(1,pre+(mode.forwardSelection.score||0));}
        else{mode.forwardSelection={score:0,expected:null,worst:null,penalty:0,skippedByPerformanceGate:true,preForwardScore:pre,cutoff};mode.score=pre;}
      }
      modes.sort((a,b)=>b.score-a.score);const best=modes[0];best._rr22Modes=modes;best.megaAlternative=modes[1]?{base:modes[1].megaPlan?.base||'',active:modes[1].megaPlan?.active||'',gap:best.score-modes[1].score}:null;results.push(best);
    }
    if(!results.length)return results;
    const max=Math.max(...results.map(r=>r.score)),exps=results.map(r=>Math.exp((r.score-max)/6)),sum=exps.reduce((a,b)=>a+b,0);
    results.forEach((r,i)=>r.prob=exps[i]/sum*100);
    results.sort((a,b)=>b.score-a.score||b.lead.s-a.lead.s||b.offense-a.offense||b.defense-a.defense);
    const trust=recommendationTrust(results);results.forEach(r=>r.trust=trust);return results;
  };
}
