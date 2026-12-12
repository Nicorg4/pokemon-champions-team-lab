// M13.6: operation-owned memo for resolved entry plans. Independent of the
// production tactical cache. The caller owns the full outer context revision.
import {entryBranchKey,runEntryPlan} from './entry-branch.mjs';

export const ENTRY_PLAN_MEMO_REVISION='entry-plan-memo-v1';
const copy=x=>JSON.parse(JSON.stringify(x));

// Strict JSON input contract avoids aliases from undefined, nonfinite numbers,
// sparse arrays, functions, dates, or custom serializers. Object key order is
// preserved because the result and resolver may expose that representation.
function encode(value){
 const check=(x,ancestors)=>{
  if(x===null||typeof x==='string'||typeof x==='boolean')return;
  if(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return;
  if(!x||typeof x!=='object'||ancestors.has(x))throw Error('Expected acyclic JSON memo input');
  const array=Array.isArray(x),proto=Object.getPrototypeOf(x);
  if(!array&&proto!==Object.prototype&&proto!==null)throw Error('Expected plain JSON object');
  if(Object.getOwnPropertySymbols(x).length)throw Error('Symbol memo input');
  const keys=Object.keys(x),all=Object.getOwnPropertyNames(x);
  if(array){
   if(keys.length!==x.length||keys.some((k,i)=>k!==String(i))||all.length!==keys.length+1)throw Error('Sparse or extended memo array');
  }else if(all.length!==keys.length)throw Error('Hidden memo field');
  const next=new Set(ancestors);next.add(x);
  for(const k of keys){
   const d=Object.getOwnPropertyDescriptor(x,k);
   if(!d||!Object.hasOwn(d,'value'))throw Error('Accessor memo input');
   check(d.value,next);
  }
 };
 check(value,new Set());
 return JSON.stringify(value);
}

export function createEntryPlanMemo({contextKey,resolve,mode='audit',maxEntries=128}={}){
 if(typeof contextKey!=='string'||!contextKey.trim()||typeof resolve!=='function'||
  !['audit','cached','off'].includes(mode)||!Number.isSafeInteger(maxEntries)||maxEntries<1||maxEntries>4096)
  throw Error('Invalid entry memo configuration');
 const cache=new Map(),counts={calls:0,hits:0,misses:0,bypassed:0,recomputedHits:0,evictions:0,incomplete:0};
 const calculate=(input,steps)=>runEntryPlan(input,steps,resolve);
 function evaluate(input,steps){
  // Include the exact JSON representation (including prior audit events and
  // actor order), not only the mechanical fragment. The output retains that
  // prefix, so using a purely mechanical key would risk returning stale trace.
  const exact=encode([input,steps]);
  const key=JSON.stringify([ENTRY_PLAN_MEMO_REVISION,contextKey,entryBranchKey(input),exact]);
  counts.calls++;
  if(mode==='off'){counts.bypassed++;const r=calculate(copy(input),copy(steps));if(r.status==='incomplete')counts.incomplete++;return copy(r);}
  if(cache.has(key)){
   counts.hits++;
   const saved=cache.get(key);
   if(mode==='audit'){
    counts.recomputedHits++;
    const actual=calculate(copy(input),copy(steps));
    if(encode(actual)!==saved)throw Error('Entry plan memo audit mismatch');
   }
   cache.delete(key);cache.set(key,saved);
   return JSON.parse(saved);
  }
  counts.misses++;
  const result=calculate(copy(input),copy(steps));
  const encoded=encode(result);
  if(result.status==='incomplete'){counts.incomplete++;return JSON.parse(encoded);}
  if(cache.size===maxEntries){cache.delete(cache.keys().next().value);counts.evictions++;}
  cache.set(key,encoded);
  return JSON.parse(encoded);
 }
 return {evaluate,metrics:()=>({...counts,size:cache.size}),clear:()=>cache.clear()};
}
