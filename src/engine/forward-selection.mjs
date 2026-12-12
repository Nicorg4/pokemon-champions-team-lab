// RR2.3 bounded feedback. The detailed forward board simulator is a port.
// Preserve legacy mutation of the operation-owned seeds and scenario audit.
export function createForwardSelection({openingFields,withField,tacticalEnsureCache,m51ForwardBoardState,maxPenalty=12}){
 return function forward(lead={}){
  const opening=lead?.opening,rows=opening?.audit?.scenarios||[];if(!rows.length)return{score:0,expected:null,worst:null};let valid=rows.filter(r=>Number.isFinite(r.forwardRaw));
  if(!valid.length&&opening?._rr22ForwardSeeds?.length){opening._rr22ForwardSeeds.forEach((seed,i)=>{if(seed.forwardState)return;const field=seed.context||openingFields(seed.plan?.pair||[],seed.board||[]);withField(field,()=>{tacticalEnsureCache(seed.board||[]);seed.forwardState=m51ForwardBoardState(seed.actions||[],seed.plan||{},seed.board||[],seed.base||null)});const f=seed.forwardState,row=rows[i];if(row&&f){row.forwardRaw=f.quality?.raw??f.rawScore??null;row.ourFaint=f.ourFaint??null;row.turn2Speed=f.turn2Speed??null;row.rr23ChoiceLock=f.rr23ChoiceLock?.penalty||0}});valid=rows.filter(r=>Number.isFinite(r.forwardRaw))}
  if(!valid.length)return{score:0,expected:null,worst:null};const wsum=valid.reduce((s,r)=>s+(+r.weight||0),0)||1,expected=valid.reduce((s,r)=>s+(+r.forwardRaw)*(+r.weight||0),0)/wsum,worst=Math.min(...valid.map(r=>+r.forwardRaw)),mode=opening.rr23ModeRisk||{},hard=(mode.expected||0)>=6||(mode.trRise||0)>=.35||(mode.speedTail||0)>=.15||(mode.wideTail||0)>=10,cap=hard?maxPenalty:6;
  const base=Math.max(0,(-expected-6)*.16)+Math.max(0,(-worst-11)*.15),tail=hard?Math.max(0,(mode.expected||0)-5)*.20+Math.max(0,(mode.worst||0)-11)*.10+Math.max(0,(mode.wideTail||0)-10)*.08:0,penalty=Math.min(cap,base+tail);
  return{score:-penalty,expected,worst,penalty,scenarioCount:valid.length,hardMode:hard,cap,modeRisk:mode.expected||0,trRise:mode.trRise||0,speedTail:mode.speedTail||0,wideExpected:mode.wideExpected||0,wideTail:mode.wideTail||0};
 };
}
