// Engine 52 parity extraction; no rules or strategy changes.
const STAT_POINT_KEYS=['HP','Atk','Def','SpA','SpD','Spe'];
export function parseStatPoints(text){
  const out=Object.fromEntries(STAT_POINT_KEYS.map(k=>[k,0]));let found=0;
  String(text||'').split('/').forEach(part=>{const m=part.trim().match(/^(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)$/i);if(!m)return;const canonical=STAT_POINT_KEYS.find(k=>k.toLowerCase()===m[2].toLowerCase());if(!canonical)return;out[canonical]=+m[1];found++});
  return{values:out,total:Object.values(out).reduce((a,b)=>a+b,0),valid:found>0&&found===String(text||'').split('/').filter(Boolean).length,found};
}
