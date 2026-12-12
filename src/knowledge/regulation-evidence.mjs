// Regulation membership is not inferred from mechanics catalogs or Build Audit readiness.
// Inputs are normalized stable IDs and scoped, reviewed evidence, not display names.
function validText(value){return typeof value==='string'&&value.trim().length>0}
function time(value){return typeof value==='string'?Date.parse(value):NaN}
export function assessMembership(snapshot,key,context){
  const unknown=reason=>({status:'unknown',reason,source:null});
  if(!validText(key)||!validText(context?.regulation)||!validText(context?.knowledgeRevision)||!Number.isFinite(time(context?.decisionTimestamp)))return unknown('missing-context-or-identity');
  if(!snapshot||snapshot.regulation!==context.regulation||snapshot.knowledgeRevision!==context.knowledgeRevision||!validText(snapshot.source))return unknown('missing-or-mismatched-evidence');
  const published=time(snapshot.publishedAt),decision=time(context.decisionTimestamp);
  if(!Number.isFinite(published)||published>decision)return unknown('evidence-not-available-at-decision');
  if(!Array.isArray(snapshot.allowed)||!Array.isArray(snapshot.denied)||typeof snapshot.complete!=='boolean')return unknown('invalid-membership-evidence');
  const allowed=snapshot.allowed.includes(key),denied=snapshot.denied.includes(key);
  if(allowed&&denied)return unknown('conflicting-evidence');
  if(allowed)return {status:'legal',reason:'explicit-allow',source:snapshot.source};
  if(denied)return {status:'illegal',reason:'explicit-deny',source:snapshot.source};
  if(snapshot.complete)return {status:'illegal',reason:'absent-from-complete-list',source:snapshot.source};
  return unknown('absent-from-partial-list');
}
// Callers must enumerate every required check; this function cannot establish completeness of a ruleset.
export function summarizeBuildEvidence({legality=[],knowledge=[],simulation=[]}={}){
  function classify(values,domain,negative,positive,partial){
    if(!Array.isArray(values)||!values.length)return 'unknown';
    const states=Array.from(values,value=>domain.includes(value)?value:'unknown');
    if(states.includes(negative))return negative;
    if(states.includes('unknown'))return 'unknown';
    if(partial&&states.includes(partial))return partial;
    return states.every(value=>value===positive)?positive:'unknown';
  }
  return {
    legality:classify(legality,['legal','illegal','unknown'],'illegal','legal'),
    knowledge:classify(knowledge,['complete','partial','missing','unknown'],'missing','complete','partial'),
    simulation:classify(simulation,['supported','partial','unsupported','unknown'],'unsupported','supported','partial')
  };
}
