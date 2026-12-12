// Local M23/M31 same-control diagnostic. Explicit current builds and
// preview/reveal facts only. No history, journal, learning or promotion.
import {readFileSync,statSync,writeFileSync,mkdirSync,existsSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {performance} from 'node:perf_hooks';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
import {integratePreview,integratePreviewParallel,adaptIntegrated} from '../src/engine/native-integrated.mjs';
import {createNodeLeadPool} from './native-lead-pool.mjs';
import {readCases} from './compare_native_private.mjs';

const selection=x=>x?{bring:[...x.bring],lead:[...x.lead],mega:x.mega}:null;
const sameSet=(a,b)=>a.length===b.length&&a.every(v=>b.includes(v));
const sameSelection=(a,b)=>!!a&&!!b&&sameSet(a.bring,b.bring)&&sameSet(a.lead,b.lead)&&a.mega===b.mega;
const plan=x=>x?{key:x.key,actions:structuredClone(x.actions)}:null;
// Joint actions are a simultaneous choice, not an execution order.
export function actionIdentity(plan){
 if(!Array.isArray(plan)||plan.length!==2||plan.some(a=>!a||typeof a.actor!=='string'||typeof a.kind!=='string')||new Set(plan.map(a=>a.actor)).size!==2)return null;
 return plan.map(a=>[a.actor,a.kind,a.move??null,a.target??null,a.replacement??null]).sort((a,b)=>a[0].localeCompare(b[0],'en'));
}
const samePlan=(a,b)=>{const x=actionIdentity(a),y=actionIdentity(b);if(!x||!y)throw Error('Invalid joint plan identity');return isDeepStrictEqual(x,y);};
const fingerprint=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const lockedLive=(live,locked,reveal)=>isDeepStrictEqual(selection(live),locked)&&isDeepStrictEqual(live.reveal,reveal);
const previewView=x=>({revision:x.revision,status:x.status,selection:selection(x.top),coverage:x.top?.coverage??null,
 branches:x.metrics.branches,rankedQuartets:x.ranking.length,policy:x.candidatePolicy?{
  selectedControlRank:x.candidatePolicy.selectedControlRank,reason:x.candidatePolicy.reason,planSource:x.candidatePolicy.previewPlanSource,
  validation:x.candidatePolicy.validation??null}:null});
const liveView=x=>({revision:x.revision,status:x.status,selection:selection(x),coverage:x.read.coverage,
 primary:plan(x.read.best),alternative:plan(x.read.alternative),policy:x.candidatePolicy?{
  planSource:x.candidatePolicy.livePlanSource,reason:x.candidatePolicy.reason,validation:x.candidatePolicy.validation??null}:null});
function require(condition,message){if(!condition)throw Error(message);}
export async function prepareCandidateContext(catalog,c,{workers=2}={}){
 require([0,2,4].includes(workers),'Invalid worker count');
 const draft=structuredClone(c.draft),rivals=structuredClone(c.rivals),rivalDraft=structuredClone(c.rivalDraft??null);
 const originalInput=fingerprint({draft,rivals,rivalDraft});
 const knowledge=createNativeCatalog(catalog);
 // Match the worker's production search path and preserve the same control
 // snapshot for both revisions. No reveal or actual selection enters here.
 const options={rivalDraft,keyMode:'compact',pressureMode:'direct'};
 const t0=performance.now(),session=createNativeDecision(knowledge,draft,rivals,options);
 let pool=null,m23,m31,controlMs,mixedMs,setupMs;
 try{
  if(workers)pool=createNodeLeadPool({catalog,draft,rivals,options},workers);
  const t=performance.now();setupMs=Math.round(t-t0);
  m23=pool?await session.analyzeUnifiedParallel(pool.execute,()=>{}):session.analyzeUnified();
  controlMs=Math.round(performance.now()-t);
  const frozen=fingerprint(m23),mixedStart=performance.now();
  m31=pool?await integratePreviewParallel(knowledge,draft,rivals,m23,pool.execute,{rivalDraft}):integratePreview(knowledge,draft,rivals,m23,{rivalDraft});
  mixedMs=Math.round(performance.now()-mixedStart);
  require(fingerprint(m23)===frozen,'M31 mutated the M23 preview');
 }finally{if(pool)await pool.close();}
 const previews=[fingerprint(m23),fingerprint(m31)],a=selection(m23.top),b=selection(m31.top);
 const base={scope:'explicit-current-build-diagnostic',m23:previewView(m23),m31:previewView(m31),setupMs,controlMs,mixedMs,
  bringChanged:a&&b?!sameSet(a.bring,b.bring):null,leadChanged:a&&b?!sameSet(a.lead,b.lead):null,megaChanged:a&&b?a.mega!==b.mega:null};
 require(m31.candidatePolicy.learningActive===false&&m31.candidatePolicy.selectionUsedHoldout===false,'Unexpected M31 preview policy');
 require(fingerprint({draft,rivals,rivalDraft})===originalInput,'Preview mutated inputs');
 return {knowledge,draft,rivals,rivalDraft,session,m23,m31,a,b,base,originalInput,previews};
}
export function compareReveal(context,c){
 const {knowledge,draft,rivals,rivalDraft,session,m23,m31,a,b,base,originalInput,previews}=context;
 const row={id:c.id,...structuredClone(base)};
 if(!a||!b)return {...row,supported:false,reason:'no-supported-preview'};
 // This happens only AFTER both previews were generated. Actual selection
 // is optional, not inferred from a prior result or old team.
 const reveal=[...c.reveal],locked=structuredClone(c.actualSelection??a);
 const start=performance.now(),control=session.adaptUnified(reveal,locked),controlLiveMs=Math.round(performance.now()-start);
 const candidateStart=performance.now(),candidate=adaptIntegrated(knowledge,draft,rivals,session,m31,reveal,locked,{rivalDraft}),candidateLiveMs=Math.round(performance.now()-candidateStart);
 require(lockedLive(control,locked,reveal)&&lockedLive(candidate,locked,reveal),'Live changed locked selection or reveal');
 require(candidate.candidatePolicy.selectionUsedHoldout===false&&candidate.candidatePolicy.learningActive===false,'Unexpected M31 live policy');
 // When recommendations differ, provide M31 own-selection T1 separately.
 // It is not a paired plan comparison: the starting own board differs.
 let own=null,ownMs=null;
 if(!sameSelection(locked,b)){
  const start=performance.now();own=adaptIntegrated(knowledge,draft,rivals,session,m31,reveal,b,{rivalDraft});ownMs=Math.round(performance.now()-start);
  require(lockedLive(own,b,reveal),'Own-selection Live changed selection');
 }
 require(fingerprint(m23)===previews[0]&&fingerprint(m31)===previews[1],'Reveal mutated preview');
 require(fingerprint({draft,rivals,rivalDraft})===originalInput,'Live mutated inputs');
 return {...row,reveal,lockedSelection:locked,selectionSource:c.actualSelection?'explicit-actual-selection':'M23-preview-control',
  supported:!!(control.read.best&&candidate.read.best&&(!own||own.read.best)),previewSnapshotsUnchanged:true,
  common:{m23:liveView(control),m31:liveView(candidate),controlLiveMs,candidateLiveMs,
   primaryChanged:control.read.best&&candidate.read.best?!samePlan(control.read.best.plan,candidate.read.best.plan):null,
   selectedHeldDelta:candidate.candidatePolicy.proposal?.heldDelta??null,
   rawChallengerHeldDelta:candidate.candidatePolicy.validation?.deltas?.held??null},
  ownM31:own?{live:liveView(own),ms:ownMs,pairedComparison:false}:null};
}
export async function compareCase(catalog,c,options={}){
 return compareReveal(await prepareCandidateContext(catalog,c,options),c);
}
export async function compareCandidates(catalog,pack,{workers=2}={}){
 const cases=readCases(pack);require(cases.length<=10,'Use at most 10 explicit cases per review');
 const before=fingerprint(pack),rows=[],contexts=new Map();
 for(const c of cases){
  // A context is exactly the information available before reveal. Do not
  // pool similar builds, use post-reveal labels, or retain across calls.
  const key=JSON.stringify([c.draft,c.rivals,c.rivalDraft??null]);
  // A per-case failure is not a PASS or a skipped denominator.
  try{
   const reused=contexts.has(key);
   if(!reused)contexts.set(key,await prepareCandidateContext(catalog,c,{workers}));
   rows.push({...compareReveal(contexts.get(key),c),previewReused:reused});
  }
  catch(e){rows.push({id:c.id,supported:false,reason:/deadline|timeout/i.test(String(e?.message))?'timeout':'case-failed'});}
 }
 require(fingerprint(pack)===before,'Input case pack mutated');
 const count=f=>rows.filter(f).length;
 const summary={cases:rows.length,previewContexts:contexts.size,reusedPreviews:count(r=>r.previewReused===true),supported:count(r=>r.supported),failed:count(r=>!r.supported),timeouts:count(r=>r.reason==='timeout'),
  bringChanged:count(r=>r.bringChanged===true),leadChanged:count(r=>r.leadChanged===true),megaChanged:count(r=>r.megaChanged===true),
  sameSelectionPrimaryChanged:count(r=>r.common?.primaryChanged===true),previewSnapshotsUnchanged:count(r=>r.previewSnapshotsUnchanged),
  historicalReplayVerified:false,officialLegality:'unknown',competitiveSuperiorityVerified:false,learningActive:false,automaticPromotion:false};
 return {format:'team-lab-native-candidate-review-v1',status:summary.supported===summary.cases?'PASS':'PARTIAL',workers,rows,summary};
}
function bounded(path,max){if(statSync(path).size>max)throw Error('Input exceeds bound');return readFileSync(path);}
export async function main(args=process.argv.slice(2)){
 if(args.length!==4&&args.length!==5)throw Error('Usage: compare_native_candidates.mjs CATALOG SHA256 CASES_JSON NEW_PRIVATE_REPORT_JSON [0|2|4]');
 const [catalog,sha,cases,out,workerArg='2']=args,raw=bounded(catalog,16*1024*1024);
 require(/^[0-9a-f]{64}$/.test(sha)&&createHash('sha256').update(raw).digest('hex')===sha,'Catalog fingerprint mismatch');
 const dest=resolve(out);require(dest.split(sep).includes('private')&&dest.endsWith('.json')&&!existsSync(dest),'Use a new private JSON report');
 const workers=Number(workerArg);require([0,2,4].includes(workers)&&String(workers)===workerArg,'Invalid worker count');
 mkdirSync(dirname(dest),{recursive:true,mode:0o700});
 require(realpathSync(dirname(dest)).split(sep).includes('private'),'Output must resolve within private storage');
 const result=await compareCandidates(JSON.parse(raw),JSON.parse(bounded(cases,4*1024*1024)),{workers});
 writeFileSync(dest,JSON.stringify({catalogSha256:sha,...result},null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify({status:result.status,scope:'current-build-m23-m31-diagnostic',workers,...result.summary}));
 if(result.status!=='PASS')process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main();}catch{console.error('Candidate review failed; check local input format, catalog fingerprint and output path.');process.exitCode=1;}
}
