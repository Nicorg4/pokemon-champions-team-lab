// Explicit decision context; never infer from the active team or current clock.
function timestamp(value){
  if(typeof value==='number')return Number.isSafeInteger(value)&&Math.abs(value)<=8640000000000000?value:NaN;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return NaN;
  return Date.parse(value);
}
export function createBattleContext(input){
  const fields=['gameVersion','regulation','season','knowledgeRevision'];
  for(const key of fields)if(typeof input?.[key]!=='string'||!input[key].trim())throw new TypeError('Missing '+key);
  const decisionMs=timestamp(input.decisionTimestamp);
  if(!Number.isFinite(decisionMs))throw new TypeError('Explicit decision timestamp required');
  return Object.freeze({...Object.fromEntries(fields.map(key=>[key,input[key]])),decisionTimestamp:new Date(decisionMs).toISOString(),decisionMs});
}
// The adapter must provide a trusted availability time, not an inferred date.
export function historyBeforeDecision(logs,context,{availableAt,isEligible}){
  if(!Number.isFinite(context?.decisionMs)||typeof availableAt!=='function'||typeof isEligible!=='function')throw new TypeError('Explicit context and history adapters required');
  const accepted=[],excluded={unverifiedTime:0,atOrAfterDecision:0,ineligible:0};
  for(const log of logs){
    const when=timestamp(availableAt(log));
    if(!Number.isFinite(when)){excluded.unverifiedTime++;continue;}
    if(when>=context.decisionMs){excluded.atOrAfterDecision++;continue;}
    if(!isEligible(log)){excluded.ineligible++;continue;}
    accepted.push(log);
  }
  return {accepted,excluded};
}
