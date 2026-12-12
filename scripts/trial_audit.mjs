// Local data-only preflight. No upstream executable, journal or ranking updates.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {capabilityProfile,moveCapability,abilityCoverage,itemCoverage} from '../src/engine/native-capabilities.mjs';
export function auditDraft(catalogBytes,expected,draft){
 if(!/^[0-9a-f]{64}$/.test(expected)||createHash('sha256').update(catalogBytes).digest('hex')!==expected)throw Error('Catalog fingerprint mismatch');
 const k=createNativeCatalog(JSON.parse(catalogBytes)),canonical=k.canonicalDraft(draft),audit=k.auditTeam(canonical.draft);
 const members=audit.projectionCheck==='pass'?k.decisionRoster(canonical.draft).map(m=>{
  const p=capabilityProfile(m);
  return {slot:m.slot,name:m.name,stats:m.stats,types:m.types,ability:m.ability,abilityCoverage:p.abilityCoverage,item:m.item,itemCoverage:p.itemCoverage,
   supported:p.moves.filter(x=>x.supported).map(x=>({id:x.id,kind:x.kind})),unsupported:p.unsupported,
   mega:m.mega?{name:m.mega.name,stats:m.mega.stats,types:m.mega.types,ability:m.mega.ability,abilityCoverage:abilityCoverage(m.mega.ability)}:null};
 }):[];
 return {format:'team-lab-trial-audit-v1',status:audit.projectionCheck==='pass'?'PROJECTED_PASS':'REVIEW_REQUIRED',
  catalogSha256:expected,sourceRevision:k.revision,projectionCheck:audit.projectionCheck,officialLegality:'unknown',
  upstreamTeamValidator:'not-run',competitiveValidity:'not-verified',historicalReplayVerified:false,learningActive:false,
  name:draft.name,canonicalChanges:canonical.changes,errors:audit.errors,unknown:audit.unknown,members,
  limitations:['Projected legality is not TeamValidator or official validation.','Capability coverage is effect support, not proof of optimal decisions.','Input draft unchanged; no private data uploaded.']};
}
export function main(args=process.argv.slice(2)){
 if(args.length!==2)throw Error('Usage: trial_audit.mjs CATALOG SHA256 < DRAFT.json');
 const [catalog,sha]=args;
 if(statSync(catalog).size>16*1024*1024)throw Error('Catalog exceeds byte limit');
 const raw=readFileSync(0);
 if(raw.length>65536)throw Error('Draft exceeds byte limit');
 const r=auditDraft(readFileSync(catalog),sha,JSON.parse(raw));console.log(JSON.stringify(r));
 if(r.status!=='PROJECTED_PASS')process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
