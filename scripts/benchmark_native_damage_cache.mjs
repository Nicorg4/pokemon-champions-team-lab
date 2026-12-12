// Deterministic synthetic hot-loop benchmark; not game results or an SLA.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {initializeBoard,createDamageOracle,simulateTurn,boardValue,actionCandidates} from '../src/engine/native-turn.mjs';
const attack=(id,type,category,power,target='normal')=>({id,name:id,type,category,power,target,accuracy:100,priority:0,flags:['protect'],damagePrefill:{eligible:true},nativeEffect:{hooks:[],secondaries:[]}});
const control=(id,target='self')=>({id,name:id,type:'Normal',category:'Status',target,priority:0,accuracy:true});
const types=['Fire','Grass','Water','Electric','Ground','Steel'];
const r=Array.from({length:6},(_,i)=>({slot:i+1,id:'unit'+i,num:i+1,name:'Unit '+i,types:[types[i]],stats:{HP:175,Atk:125+i*7,Def:100+i*5,SpA:135+i*5,SpD:110+i*4,Spe:80+i*13},item:['lifeorb','sitrusberry','choicespecs','assaultvest','focussash','leftovers'][i],ability:['drought','grassysurge','stormdrain','intimidate','levitate','friendguard'][i],moves:[attack('hit'+i,types[i],'Special',90),attack('spread'+i,'Ground','Physical',100,'allAdjacent'),control('protect'),control('tailwind')],mega:null}));
const b=initializeBoard(r.slice(0,2),r.slice(2,4),null,null,{ownReserve:r.slice(4,6),rivalReserve:r.slice(0,2)});
const lists=b.actors.map(a=>actionCandidates(b,a)),plans=[];
for(const a of lists[0])for(const d of lists[1])for(const x of lists[2])for(const y of lists[3]){if(a.replacement&&a.replacement===d.replacement||x.replacement&&x.replacement===y.replacement)continue;plans.push([a,d,x,y]);}
const count=Number(process.argv[2]??30000);
if(!Number.isInteger(count)||count<100||count>200000)throw Error('Benchmark iterations out of range');
function run(reference,n){
 const oracle=createDamageOracle({keyMode:'compact',pressureMode:'direct',compactReference:reference});let total=0;
 const t=performance.now();for(let i=0;i<n;i++)total+=boardValue(simulateTurn(b,plans[i%plans.length],oracle),oracle,{dedupeThreats:true}).score;
 return {ms:Math.round(performance.now()-t),total,metrics:oracle.metrics()};
}
run(true,2000);run(false,2000);
const rows=[];
for(const order of [[true,false],[false,true]]){const values=order.map(ref=>run(ref,count)),reference=values[order.indexOf(true)],fast=values[order.indexOf(false)];
 assert.equal(fast.total,reference.total);assert.deepEqual(fast.metrics,reference.metrics);rows.push({reference,fast});}
console.log(JSON.stringify({status:'PASS',scope:'synthetic-cache-hot-loop',count,plans:plans.length,rows,exactAggregateAndCacheCounters:true}));
