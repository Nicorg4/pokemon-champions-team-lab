// Bounded local JSON bridge for the offline evidence audit. No network.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {projectLearningContext} from '../src/domain/learning-context.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
try{
 const [path,expected]=process.argv.slice(2);
 if(!path||!(/^[0-9a-f]{64}$/).test(expected??'')||statSync(path).size>16*1024*1024)throw Error('Expected catalog and fingerprint');
 const raw=readFileSync(path);
 if(sha(raw)!==expected)throw Error('Catalog fingerprint mismatch');
 const knowledge=createNativeCatalog(JSON.parse(raw));
 const input=readFileSync(0);
 if(input.length>32*1024*1024)throw Error('Projection input too large');
 const rows=JSON.parse(input);
 if(!Array.isArray(rows)||rows.length>3000||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('Invalid bounded projection batch');
 const projected=rows.map(({id,input})=>{
  if(typeof id!=='string'||!(/^[0-9a-f]{32}$/).test(id))throw Error('Invalid session id');
  if(input?.catalogSha256!==expected)return {id,error:'catalog-mismatch'};
  try{return {id,features:projectLearningContext(knowledge,input)};}
  catch{return {id,error:'unprojectable-context'};}
 });
 console.log(JSON.stringify({scope:'learning-context-projection-batch-v1',rows:projected}));
}catch(e){console.error(e.message);process.exitCode=1;}
