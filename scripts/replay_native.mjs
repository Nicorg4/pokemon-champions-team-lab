// Read-only, deterministic native output replay. No legacy kernel,
// no journal write and no claim of official or battle-semantic validity.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision,NATIVE_DECISION_REVISION,UNIFIED_DECISION_REVISION} from '../src/engine/native-decision.mjs';
import {createIntegratedDecision,INTEGRATED_DECISION_REVISION} from '../src/engine/native-integrated.mjs';

const clone=x=>JSON.parse(JSON.stringify(x));
function semantics(snapshot){
 const {metrics,...value}=clone(snapshot);
 return value;
}
function unpack(record){
 if(record?.format==='team-lab-native-analysis-v1')return record;
 if(record?.format==='team-lab-native-journal-v1'){
  const body=record.events?.preview?.body;
  return {...body,live:record.events?.reveal?.body??null};
 }
 throw Error('Unknown native snapshot format');
}
export function replayNative(catalogBytes,record){
 const {input,preview,live}=unpack(record);
 const sha=createHash('sha256').update(catalogBytes).digest('hex');
 if(input?.catalogSha256!==sha)throw Error('Catalog fingerprint mismatch');
 if(![NATIVE_DECISION_REVISION,UNIFIED_DECISION_REVISION,INTEGRATED_DECISION_REVISION].includes(preview?.revision)||live&&live.revision!==preview.revision)throw Error('Native revision mismatch');
 const knowledge=createNativeCatalog(JSON.parse(catalogBytes));
 const integrated=preview.revision===INTEGRATED_DECISION_REVISION,unified=preview.revision===UNIFIED_DECISION_REVISION;
 const d=(integrated?createIntegratedDecision:createNativeDecision)(knowledge,input.draft,input.rivals,{rivalDraft:input.rivalDraft??null,settings:integrated||unified?preview.scope.settings.baseline:preview.scope.settings,keyMode:integrated?'compact':'object',pressureMode:integrated?'direct':'actions'});
 const actual=unified?d.analyzeUnified():d.analyze(),previewMatch=isDeepStrictEqual(semantics(actual),semantics(preview));
 let liveMatch=null;
 if(live){
  const replayed=(unified?d.adaptUnified:d.adapt)(live.reveal,{bring:live.bring,lead:live.lead,mega:live.mega});
  liveMatch=isDeepStrictEqual(semantics(replayed),semantics(live));
 }
 return {status:previewMatch&&liveMatch!==false?'PASS':'FAIL',previewMatch,liveMatch,catalogSha256:sha,revision:preview.revision,
  scope:'same-code semantic output; excludes operational cache metrics; no journal hash-chain authentication or official game certification'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [catalog,record]=process.argv.slice(2);
  if(!catalog||!record)throw Error('Usage: node scripts/replay_native.mjs CATALOG.json SNAPSHOT.json');
  if(statSync(catalog).size>16*1024*1024||statSync(record).size>12*1024*1024)throw Error('Input too large');
  const result=replayNative(readFileSync(catalog),JSON.parse(readFileSync(record,'utf8')));
  console.log(JSON.stringify(result));if(result.status!=='PASS')process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
