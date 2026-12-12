// Local A/B decision review. Inputs are explicit current builds and
// preview/reveal facts. Historical metadata is not fed into either engine.
import {readFileSync,statSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';

export function readCases(value){
 if(value?.format!=='team-lab-private-review-v1'||!Array.isArray(value.cases)||!value.cases.length||value.cases.length>30)throw Error('Expected 1–30 explicit review cases');
 const ids=new Set();
 for(const c of value.cases){
  if(!c||typeof c.id!=='string'||!c.id.trim()||c.id.length>100||ids.has(c.id))throw Error('Expected unique case ID');
  ids.add(c.id);
  if(!c.draft||!Array.isArray(c.rivals)||c.rivals.length!==6||new Set(c.rivals).size!==6||c.rivals.some(x=>typeof x!=='string'||!x.trim()))throw Error('Expected draft and six distinct rival identities');
  if(!Array.isArray(c.reveal)||c.reveal.length!==2||new Set(c.reveal).size!==2||c.reveal.some(x=>!Number.isInteger(x)||x<1||x>6))throw Error('Expected two reveal slot numbers');
  if(c.actualSelection!=null){
   const {bring,lead,mega}=c.actualSelection;
   if(!Array.isArray(bring)||bring.length!==4||new Set(bring).size!==4||bring.some(x=>!Number.isInteger(x)||x<1||x>6)||
    !Array.isArray(lead)||lead.length!==2||new Set(lead).size!==2||lead.some(x=>!bring.includes(x))||mega!==null&&!lead.includes(mega))throw Error('Invalid actual selection');
  }
 }
 return value.cases;
}
const selection=x=>x?{bring:x.bring,lead:x.lead,mega:x.mega}:null;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const timed=fn=>{const t=performance.now(),value=fn();return {value,ms:Math.round(performance.now()-t)};};
export function reviewCases(knowledge,pack,{settings}={}){
 const cases=readCases(pack),rows=[];
 for(const c of cases){
  // The reveal, actual selection and context note are intentionally absent
  // from both constructors and Analyze calls.
  const options={rivalDraft:c.rivalDraft??null,settings};
  const old=createNativeDecision(knowledge,c.draft,c.rivals,options),next=createNativeDecision(knowledge,c.draft,c.rivals,{...options,keyMode:'compact'});
  const a=timed(()=>old.analyze()),b=timed(()=>next.analyzeUnified());
  const before=[JSON.stringify(a.value),JSON.stringify(b.value)];
  const common=c.actualSelection??selection(a.value.top);
  const oldLive=common&&a.value.top?timed(()=>old.adapt(c.reveal,common)):null;
  const nextLive=common&&b.value.top?timed(()=>next.adaptUnified(c.reveal,common)):null;
  const ownNext=b.value.top&&!equal(common,selection(b.value.top))?timed(()=>next.adaptUnified(c.reveal,selection(b.value.top))):nextLive;
  if(before[0]!==JSON.stringify(a.value)||before[1]!==JSON.stringify(b.value))throw Error('Reveal mutated preview');
  rows.push({id:c.id,context:c.context??null,source:'explicit-current-build-diagnostic',historicalReplay:false,
   baseline:{preview:a.value,analyzeMs:a.ms,live:oldLive?.value??null,liveMs:oldLive?.ms??null},
   unified:{preview:b.value,analyzeMs:b.ms,live:nextLive?.value??null,liveMs:nextLive?.ms??null,
    recommendedSelectionLive:ownNext?.value??null,recommendedSelectionLiveMs:ownNext?.ms??null},
   commonSelection:common,reveal:c.reveal,bringChanged:!equal(a.value.top?.bring,b.value.top?.bring),
   leadChanged:!equal(a.value.top?.lead,b.value.top?.lead),
   supported:!!(a.value.top&&b.value.top&&oldLive?.value.read.best&&nextLive?.value.read.best),
   warnings:['M16 and M23 scores are not comparable across different board models.',
    'Common-selection live comparison locks the same quartet, lead and initial Mega. No actual outcome, legality or superiority is inferred.']});
 }
 return {format:'team-lab-private-review-result-v1',rows,summary:{cases:rows.length,supported:rows.filter(r=>r.supported).length,
  bringChanged:rows.filter(r=>r.bringChanged).length,leadChanged:rows.filter(r=>r.leadChanged).length,
  negativeHoldout:rows.filter(r=>r.unified.live?.comparison?.holdout?.delta<0).length,
  historicalReplayVerified:false,competitiveSuperiorityVerified:false,rankingActiveLearning:false}};
}
function bytes(path,max){
 if(statSync(path).size>max)throw Error('Input exceeds bound');
 return readFileSync(path);
}
export function main(args=process.argv.slice(2)){
 if(args.length!==4)throw Error('Usage: compare_native_private.mjs CATALOG SHA256 CASES_JSON NEW_PRIVATE_REPORT_JSON');
 const [catalog,sha,cases,out]=args,raw=bytes(catalog,16*1024*1024);
 if(!/^[0-9a-f]{64}$/.test(sha)||createHash('sha256').update(raw).digest('hex')!==sha)throw Error('Catalog fingerprint mismatch');
 const dest=resolve(out);
 if(!dest.split(sep).includes('private')||!dest.endsWith('.json'))throw Error('Use a new private JSON report path');
 const result=reviewCases(createNativeCatalog(JSON.parse(raw)),JSON.parse(bytes(cases,4*1024*1024)));
 mkdirSync(dirname(dest),{recursive:true,mode:0o700});
 writeFileSync(dest,JSON.stringify({catalogSha256:sha,...result},null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify({status:result.summary.supported===result.summary.cases?'PASS':'PARTIAL',...result.summary}));
 if(result.summary.supported!==result.summary.cases)process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
