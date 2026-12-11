// Independent read-only catalog consumer. A projected move pool is not
// an upstream TeamValidator result, official legality, or effect support.
import {battleNatures,calculateBattleStat} from '../domain/stats.mjs';
import {battleTypes} from '../domain/types.mjs';
import {teamTypeProfiles} from '../domain/team-type-profile.mjs';
import {teamModeReport} from '../engine/native-team-modes.mjs';
import {damageInput,calculateResolvedDamage} from '../domain/resolved-damage.mjs';
export const SOURCE_REVISION='dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24';
export const SOURCE_FORMAT='gen9championsvgc2026regmd';
export const statKeys=Object.freeze(['HP','Atk','Def','SpA','SpD','Spe']);
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const str=x=>typeof x==='string'&&x.trim().length>0&&x.length<=100;
const ids=x=>Array.isArray(x)&&x.every(str);
const norm=x=>typeof x==='string'?x.toLowerCase().replace(/[^a-z0-9]/g,''):'';
const available=x=>x&&x.nonstandard===null&&!x.explicitBan&&!x.sourceBanned;
const validPoints=p=>p&&Object.keys(p).length===6&&statKeys.every(k=>int(p[k],0,32))&&statKeys.reduce((s,k)=>s+p[k],0)<=66;
const clone=x=>JSON.parse(JSON.stringify(x));
function index(rows,kind){
 if(!Array.isArray(rows))throw Error('Missing '+kind);
 const byId=new Map(),byName=new Map(),aliases=new Map();
 const addAlias=(name,r)=>{const key=norm(name);if(!key)return;if(!aliases.has(key))aliases.set(key,r);else if(aliases.get(key)?.id!==r.id)aliases.set(key,null);};
 for(const r of rows){
  if(!r||!str(r.id)||norm(r.id)!==r.id||!str(r.name)||!Object.hasOwn(r,'nonstandard')||(r.nonstandard!==null&&!str(r.nonstandard)))throw Error('Malformed '+kind+' row');
  // Some upstream move aliases can share an id. Reject conflicting
  // projections instead of silently using whichever is listed last.
  if(byId.has(r.id)){
   if(JSON.stringify(byId.get(r.id))!==JSON.stringify(r))throw Error('Conflicting '+kind+' identity '+r.id);
   continue;
  }
  byId.set(r.id,r);
  const key=norm(r.name);
  if(!byName.has(key))byName.set(key,r);
  else if(byName.get(key)?.id!==r.id)byName.set(key,null);
 }
 if(kind==='species')for(const r of byId.values()){
  // A name-order alias is derived from the actual source form name, not
  // from the requested species, and never guesses an ambiguous Mega suffix.
  const mega=r.mega&&r.name.match(/^(.+?)[ -]Mega(?:[ -](.+))?$/i);
  if(mega)addAlias('Mega '+mega[1]+(mega[2]?' '+mega[2]:''),r);
  if(!r.form&&str(r.baseForm))addAlias(r.name+' '+r.baseForm,r);
 }
 return {all:[...byId.values()],get:x=>{
  const key=norm(x);
  if(byId.has(key))return byId.get(key);
  if(byName.has(key))return byName.get(key);
  return aliases.get(key)??null;
 }};
}
export function createNativeCatalog(raw){
 const c=clone(raw);
 if(c?.format!=='team-lab-showdown-catalog-v1'||c.provenance?.revision!==SOURCE_REVISION||
   c.provenance?.format!==SOURCE_FORMAT||c.provenance?.officialLegality!=='unknown')throw Error('Unexpected catalog provenance');
 const species=index(c.species,'species'),moves=index(c.moves,'move'),items=index(c.items,'item'),abilities=index(c.abilities,'ability');
 for(const s of species.all){
  if(!int(s.num,1,100000)||!s.baseStats||!statKeys.every(k=>int(s.baseStats[k],1,255))||
   !ids(s.types)||s.types.length<1||s.types.length>2||s.types.some(t=>!battleTypes.includes(t))||
   !ids(s.abilities)||!ids(s.battleOnly)||!ids(s.requiredItems)||typeof s.sourceBanned!=='boolean'||
   typeof s.mega!=='boolean'||!(s.learnset===null||ids(s.learnset)))throw Error('Malformed species facts: '+s.id);
 }
 for(const x of [...moves.all,...items.all,...abilities.all])if(typeof x.explicitBan!=='boolean')throw Error('Missing source ban flag');
 for(const i of items.all)if(!i.megaStone||Array.isArray(i.megaStone)||typeof i.megaStone!=='object'||Object.values(i.megaStone).some(v=>!str(v)))throw Error('Malformed stone mapping');
 function getOptions(name){
  const s=species.get(name);
  if(!s)return null;
  return clone({species:s,abilities:s.abilities.map(abilities.get).filter(available),
   moves:(s.learnset??[]).map(moves.get).filter(available),
   megas:items.all.filter(available).flatMap(i=>{
    const f=species.get(i.megaStone[s.id]);return f&&available(f)&&f.mega&&f.num===s.num?[{item:i,form:f,abilities:f.abilities.map(abilities.get).filter(available)}]:[];
   })});
 }
 function statLine(s,m){
  return Object.fromEntries(statKeys.map(k=>[k,calculateBattleStat(s.baseStats[k],m.points[k],k,m.nature)]));
 }
 function auditMember(m,slot=1){
  const errors=[],unknown=[],label='Slot '+slot+': ';
  const err=x=>errors.push(label+x),unk=x=>unknown.push(label+x);
  if(!m||!str(m.name)||!str(m.ability)||!battleNatures.includes(m.nature)||!validPoints(m.points)||
   typeof m.item!=='string'||m.item.length>100||typeof m.megaForm!=='string'||typeof m.megaAbility!=='string'||!Array.isArray(m.moves)||m.moves.length!==4||m.moves.some(x=>!str(x))){
   err('build incompleta o Stat Points inválidos');return {slot,errors,unknown,build:null};
  }
  const s=species.get(m.name),a=abilities.get(m.ability),i=m.item.trim()?items.get(m.item):null;
  if(!s){unk('especie sin identidad exacta en la fuente');return {slot,errors,unknown,build:null};}
  if(!available(s)||s.battleOnly.length)err('especie no seleccionable según la fuente');
  if(!a)unk('habilidad no reconocida');
  else if(!available(a)||!s.abilities.includes(a.id))err('habilidad incompatible según la fuente');
  if(m.item.trim()&&!i)unk('item no reconocido');
  if(i&&!available(i))err('item no disponible según la fuente');
  if(s.requiredItems.length&&!s.requiredItems.includes(i?.id))err('falta item requerido por la forma');
  let form=null,megaAbility=null;
  if(m.megaForm||m.megaAbility||Object.keys(i?.megaStone??{}).length){
   form=species.get(m.megaForm);megaAbility=abilities.get(m.megaAbility);
   if(!form||!megaAbility||!i||!available(form)||!available(megaAbility)||!form.mega||form.num!==s.num||
     i.megaStone[s.id]!==form.id||!form.abilities.includes(megaAbility.id))err('Mega, piedra o habilidad Mega incompatible o incompleta');
  }
  const known=new Set();
  const ms=m.moves.map(name=>{
   const move=moves.get(name);
   if(!move){unk('movimiento no reconocido: '+name);return null;}
   if(known.has(move.id))err('movimiento duplicado: '+move.name);
   known.add(move.id);
   if(!available(move))err('movimiento no disponible según la fuente: '+move.name);
   if(!s.learnset?.includes(move.id))unk('movimiento no confirmado por el pool proyectado: '+move.name);
   return move;
  });
  return {slot,errors,unknown,build:{species:s.id,num:s.num,name:s.name,item:i?.id??null,ability:a?.id??null,
   stats:statLine(s,m),types:s.types,points:statKeys.reduce((n,k)=>n+m.points[k],0),
   mega:form&&megaAbility?{id:form.id,stats:statLine(form,m),types:form.types,ability:megaAbility.id}:null,
   moves:ms.map(x=>x?.id??null)}};
 }
 function auditTeam(draft){
  if(!draft||!str(draft.name)||!Array.isArray(draft.members)||draft.members.length!==6)throw Error('Se requieren seis builds y un nombre');
  const rows=draft.members.map((m,i)=>auditMember(m,i+1)),errors=rows.flatMap(r=>r.errors),unknown=rows.flatMap(r=>r.unknown),seen=new Set(),held=new Set();
  for(const r of rows){const b=r.build;if(!b)continue;
   if(seen.has(b.num))errors.push('Slot '+r.slot+': Species Clause duplicada');seen.add(b.num);
   if(b.item){if(held.has(b.item))errors.push('Slot '+r.slot+': item duplicado');held.add(b.item);}
  }
  return clone({revision:SOURCE_REVISION,projectionCheck:errors.length?'fail':unknown.length?'unknown':'pass',
   officialLegality:'unknown',upstreamTeamValidator:'not-run',simulationCoverage:'unknown',errors,unknown,rows});
 }
 // Detached facts for the independent decision engine; no strategy in the catalog.
 function decisionRoster(draft){
  const audit=auditTeam(draft);
  if(audit.projectionCheck!=='pass')throw Error('El equipo debe pasar la auditoría proyectada antes de analizar');
  return clone(audit.rows.map(({slot,build:b})=>{
   const s=species.get(b.species);
   const form=b.mega?species.get(b.mega.id):null;
   return {slot,id:b.species,num:b.num,name:b.name,stats:b.stats,types:b.types,ability:b.ability,item:b.item,
    moves:b.moves.map(moves.get),mega:form?{id:form.id,name:form.name,stats:b.mega.stats,types:b.mega.types,ability:b.mega.ability}:null};
  }));
 }
 function previewFacts(names){
  if(!Array.isArray(names)||names.length!==6||names.some(n=>!str(n)))throw Error('Elegí seis identidades rivales');
  const rows=names.map(n=>getOptions(n));
  if(rows.some(r=>!r||!available(r.species)||r.species.battleOnly.length)||new Set(rows.map(r=>r.species.num)).size!==6)
   throw Error('Identidad rival desconocida, duplicada o no seleccionable');
  return rows.map((r,i)=>({...r,slot:i+1}));
 }
 function canonicalDraft(draft){
  const d=clone(draft),changes=[];
  if(!d||!Array.isArray(d.members)||d.members.length!==6)throw Error('Se requieren seis builds');
  function convert(row,key,lookup,slot){
   const old=row[key];if(!old)return;
   const exact=lookup.get(old);
   if(exact&&old!==exact.name){row[key]=exact.name;changes.push({slot,field:key,from:old,to:exact.name});}
  }
  for(const [i,m] of d.members.entries()){
   const slot=i+1;
   for(const [key,lookup] of [['name',species],['megaForm',species],['ability',abilities],['megaAbility',abilities],['item',items]])convert(m,key,lookup,slot);
   for(const j of m.moves.keys()){
    const old=m.moves[j],exact=moves.get(old);
    if(exact&&old!==exact.name){m.moves[j]=exact.name;changes.push({slot,field:'move'+(j+1),from:old,to:exact.name});}
   }
  }
  return {draft:d,changes};
 }
 function profileTeam(draft){
  const audit=auditTeam(draft);
  if(audit.projectionCheck!=='pass')throw Error('El equipo debe pasar la auditoría proyectada');
  const omitted=[];
  const roster=audit.rows.map(({slot,build:b})=>{
   const attacks=b.moves.flatMap(id=>{
    const m=moves.get(id);
    if(m?.damagePrefill?.eligible===true&&available(m)&&['Physical','Special'].includes(m.category)&&battleTypes.includes(m.type))
     return [{name:m.name,type:m.type}];
    if(m?.category!=='Status')omitted.push({slot,move:m?.name??id,reason:'outside-ordinary-base-power-scope'});
    return [];
   });
   return {slot,name:b.name,types:b.types,speed:b.stats.Spe,attacks,
    mega:b.mega?{name:species.get(b.mega.id).name,types:b.mega.types,speed:b.mega.stats.Spe}:null};
  });
  return {scope:'type-only-ordinary-move-coverage',officialLegality:'unknown',profiles:teamTypeProfiles(roster),omitted,mechanisms:teamModeReport(decisionRoster(draft)),
   warnings:['No incluye inmunidades por habilidad, items, cambios de tipo, daño, prioridad, clima, terreno ni roles.',
    'Cobertura ofensiva contra monotipo; solo movimientos de alcance ordinario. Mega: cero o una activa por modo. Speed: stat sin campo.']};
 }
 function prepareSpeed({attacker,defender,attackerMega=false,defenderMega=false}){
  if(typeof attackerMega!=='boolean'||typeof defenderMega!=='boolean')throw Error('Mega debe ser explícita');
  const a=auditMember(attacker),d=auditMember(defender,2);
  if(a.errors.length||d.errors.length||a.unknown.length||d.unknown.length||!a.build||!d.build)throw Error('Revisá ambas builds antes de comparar Speed');
  function side(row,m,mega){
   const identity=mega?row.build.mega?.id:row.build.species;
   if(!identity)throw Error('Forma Mega no resuelta');
   return {base:species.get(identity).baseStats.Spe,nature:m.nature,points:m.points.Spe,stage:0,modifiers:[],priority:0};
  }
  return {own:side(a,attacker,attackerMega),opponent:side(d,defender,defenderMega),
   maxPoints:Math.min(32,66-statKeys.filter(k=>k!=='Spe').reduce((s,k)=>s+attacker.points[k],0))};
 }
 function prepareDamage({attacker,defender,move,attackerMega=false,defenderMega=false}){
  if(typeof attackerMega!=='boolean'||typeof defenderMega!=='boolean')throw Error('Mega debe ser explícita');
  const a=auditMember(attacker),d=auditMember(defender,2);
  if(a.errors.length||d.errors.length||a.unknown.length||d.unknown.length||!a.build||!d.build)throw Error('Revisá ambas builds antes de preparar daño');
  const ma=attackerMega?a.build.mega:a.build,md=defenderMega?d.build.mega:d.build;
  if(!ma||!md)throw Error('Forma Mega no resuelta');
  const m=moves.get(move);
  if(!m||!available(m)||!a.build.moves.includes(m.id)||!['Physical','Special'].includes(m.category)||!int(m.power,1,1000)||
   !battleTypes.includes(m.type)||m.variablePower!==false||m.fixedDamage!==false||m.multihit!==false||m.damagePrefill?.eligible!==true||
   !['normal','adjacentFoe','any','allAdjacentFoes','allAdjacent'].includes(m.target))throw Error('Movimiento fuera del alcance del prefill de golpe simple');
  // This is a base-power scenario only, not an automatic mechanic resolver.
  const physical=m.category==='Physical',atk=physical?'Atk':'SpA',def=physical?'Def':'SpD';
  const input=damageInput({power:m.power,attack:ma.stats[atk],defense:md.stats[def],maxHP:md.stats.HP,currentHP:md.stats.HP,
   category:physical?'physical':'special',moveType:m.type,attackerTypes:ma.types,defenderTypes:md.types});
  calculateResolvedDamage(input);
  return clone({input,move:m.name,sourceTarget:m.target,attackerBase:species.get(attackerMega?ma.id:a.build.species).baseStats,
   defenderBase:species.get(defenderMega?md.id:d.build.species).baseStats,attackerNature:attacker.nature,defenderNature:defender.nature,
   offensiveBudget:Math.min(32,66-statKeys.filter(k=>k!==atk).reduce((s,k)=>s+attacker.points[k],0)),
   bulkBudget:Math.min(64,66-statKeys.filter(k=>k!=='HP'&&k!==def).reduce((s,k)=>s+defender.points[k],0)),
   warnings:['Potencia base y tipos de la fuente; habilidades, items, cambios de tipo, prioridad, efectos especiales y campo no se resuelven automáticamente.',
    'Spread inicial = 1; indicá los objetivos realmente alcanzados. No es una recomendación ni una simulación completa.']});
 }
 return Object.freeze({revision:SOURCE_REVISION,
  lists:()=>clone({species:species.all.filter(s=>available(s)&&!s.battleOnly.length),moves:moves.all.filter(available),items:items.all.filter(available),natures:battleNatures}),
  getOptions,auditTeam,prepareDamage,prepareSpeed,profileTeam,canonicalDraft,decisionRoster,previewFacts});
}
