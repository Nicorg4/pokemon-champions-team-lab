// Convert historical preview/reveal identities into an explicit
// current-build A/B case pack. No historical build or Mega timing inference.
import {readFileSync,statSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';

const names=(xs,n)=>Array.isArray(xs)&&xs.length===n?xs.map(x=>typeof x==='string'?x:x?.name):null;
const valid=xs=>xs&&xs.every(x=>typeof x==='string'&&x.trim()&&x.length<=100);
export function resolveReveal(knowledge,facts,reveal){
 if(!valid(reveal)||reveal.length!==2)throw Error('Expected two recorded reveal identities');
 const mapped=reveal.map(name=>{
  const info=knowledge.getOptions(name);
  if(!info)throw Error('Unknown reveal identity');
  const direct=facts.filter(f=>f.species.id===info.species.id);
  if(direct.length===1)return {slot:direct[0].slot,kind:'direct-source-identity',sourceId:info.species.id};
  const via=facts.filter(f=>f.megas.some(g=>g.form.id===info.species.id));
  if(via.length!==1)throw Error('Reveal identity not uniquely mapped to preview');
  return {slot:via[0].slot,kind:'source-mega-stone-form-identity',sourceId:info.species.id};
 });
 if(new Set(mapped.map(x=>x.slot)).size!==2)throw Error('Duplicate mapped reveal slot');
 return mapped;
}
export function prepareCases(knowledge,backup,draft,teamKey,{sourceSha256=null,limit=30}={}){
 if(!backup?.state||!Array.isArray(backup.state.logs)||!backup.teams||!Object.hasOwn(backup.teams,teamKey))throw Error('Explicit team key in backup required');
 if(!Number.isInteger(limit)||limit<1||limit>30)throw Error('Invalid case limit');
 const canonical=knowledge.canonicalDraft(draft),audit=knowledge.auditTeam(canonical.draft);
 const cases=[],excluded=[],seen=new Set(),logs=backup.state.logs.filter(l=>l?.team===teamKey);
 const report={scope:'current-build-vs-historical-preview-diagnostic',sourceEngine:backup.state.engineVersion??null,sourceSchema:backup.state.dataSchemaVersion??null,
  sourceSha256,matchedLogs:logs.length,limit,projectionCheck:audit.projectionCheck,errors:audit.errors,unknown:audit.unknown,
  canonicalChanges:canonical.changes,historicalReplayVerified:false,officialLegality:'unknown',learningActive:false};
 if(audit.projectionCheck!=='pass')return {format:'team-lab-private-review-v1',cases,report:{...report,prepared:0,excluded:logs.length,reason:'current-build-audit-failed'}};
 for(const [index,l] of logs.entries()){
  const id=typeof l.id==='string'&&l.id.length<=100&&l.id.trim()?l.id:null;
  let reason=null;
  if(!id||seen.has(id))reason='missing-or-duplicate-log-id';
  else if(cases.length>=limit)reason='explicit-case-limit';
  else{
   seen.add(id);
   const preview=names(l.previewRivals,6),reveal=names(l.rivalLead,2);
   if(!valid(preview)||!valid(reveal))reason='missing-preview-or-reveal';
   else{
    try{
     const facts=knowledge.previewFacts(preview),mapped=resolveReveal(knowledge,facts,reveal);
     cases.push({id,draft:structuredClone(canonical.draft),rivals:facts.map(f=>f.species.name),reveal:mapped.map(x=>x.slot),
      context:{...report,canonicalChanges:undefined,errors:undefined,unknown:undefined,
       identityResolution:mapped,megaActivation:'not-inferred',actualSelection:'not-inferred',historicalBuild:'not-inferred'}});
    }catch(e){reason=e.message;}
   }
  }
  if(reason)excluded.push({index,id,reason});
 }
 return {format:'team-lab-private-review-v1',cases,report:{...report,prepared:cases.length,excluded:excluded.length,excludedCases:excluded}};
}
function bounded(path,max){
 if(statSync(path).size>max)throw Error('Input exceeds bound');
 return readFileSync(path);
}
export function main(args=process.argv.slice(2)){
 if(args.length!==6&&args.length!==7)throw Error('Usage: prepare_native_review.mjs CATALOG SHA256 BACKUP DRAFT TEAM_KEY NEW_PRIVATE_CASES_JSON [LIMIT]');
 const [catalog,sha,backup,draft,team,out,limitArg='30']=args,raw=bounded(catalog,16*1024*1024);
 const limit=Number(limitArg);if(!Number.isInteger(limit)||limit<1||limit>30||String(limit)!==limitArg)throw Error('Invalid case limit');
 if(!/^[0-9a-f]{64}$/.test(sha)||createHash('sha256').update(raw).digest('hex')!==sha)throw Error('Catalog fingerprint mismatch');
 const source=bounded(backup,128*1024*1024),result=prepareCases(createNativeCatalog(JSON.parse(raw)),JSON.parse(source),JSON.parse(bounded(draft,65536)),team,
  {sourceSha256:createHash('sha256').update(source).digest('hex'),limit});
 const dest=resolve(out);
 if(!dest.split(sep).includes('private')||!dest.endsWith('.json'))throw Error('Use a new private JSON path');
 mkdirSync(dirname(dest),{recursive:true,mode:0o700});
 if(!realpathSync(dirname(dest)).split(sep).includes('private'))throw Error('Private output boundary');
 writeFileSync(dest,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify({status:result.cases.length?'PREPARED':'NO_CASES',matched:result.report.matchedLogs,prepared:result.cases.length,excluded:result.report.excluded,
  projectionCheck:result.report.projectionCheck,historicalReplayVerified:false}));
 if(!result.cases.length)process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
