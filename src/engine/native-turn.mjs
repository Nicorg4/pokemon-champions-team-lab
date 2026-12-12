// A bounded native T1 resolved-action simulator. All attacks in a branch
// are assumed to land, no stochastic secondary/crit, no switching or full T2.
// Explicit omissions are surfaced by the decision layer.
import {eff} from '../domain/types.mjs';
import {damageInput,resolvedDamageRolls} from '../domain/resolved-damage.mjs';
import {fixedStat} from './entry-stat.mjs';
import {createEntryBoard,applyOwnedEntryEvent,canAct as entryCanAct} from './entry-state.mjs';
import {moveCapability,WEATHER_ABILITIES,TERRAIN_ABILITIES,IMMUNE_ABILITIES,PRIORITY_BLOCKERS,BOOST_BLOCKERS,CHOICE_ITEMS,TYPE_ITEMS} from './native-capabilities.mjs';
const ONE=4096,HALF=2048,BOOST=6144,DOUBLE=8192,QUARTER=1024,SCREEN=2732;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const blank=()=>({Atk:0,Def:0,SpA:0,SpD:0,Spe:0});
// Resolved entry state has two extra accuracy fields not used by T1 actors.
const projectStages=s=>({Atk:s.Atk,Def:s.Def,SpA:s.SpA,SpD:s.SpD,Spe:s.Spe});
const other=s=>s==='ours'?'rival':'ours';
const live=a=>a.hp>0&&!a.swallowedBy;
const able=a=>live(a)&&!a.blocked&&!a.flinch;
const active=(b,side)=>b.actors.filter(a=>a.side===side&&live(a));
const find=(b,id)=>b.actors.find(a=>a.id===id);
const aliveAll=b=>b.actors.filter(live);
const ability=(a,...ids)=>ids.includes(a.ability);
const item=(a,id)=>!a.consumed&&a.item===id;
const flags=(m,k)=>m.flags?.includes(k);
const grounded=a=>!a.types.includes('Flying')&&!ability(a,'levitate')&&!item(a,'airballoon');
const copyActor=a=>({...a,stages:{...a.stages}});
const clone=b=>({actors:b.actors.map(copyActor),...(b.reserves?{reserves:b.reserves.map(copyActor),turn:b.turn}:{}),field:{...b.field,ours:{...b.field.ours},rival:{...b.field.rival}},trace:[]});
const event=(b,type,detail)=>b.trace.push({type,...detail});
const statusImmune=(b,a,s)=>(s==='brn'&&a.types.includes('Fire'))||(s==='par'&&a.types.includes('Electric'))||
 (['psn','tox'].includes(s)&&a.types.some(t=>['Poison','Steel'].includes(t)))||(b.field.terrain==='misty'&&grounded(a));
function status(b,a,s){if(live(a)&&!a.status&&!statusImmune(b,a,s)){a.status=s;event(b,'status',{actor:a.id,status:s});}}
function adjust(b,a,delta,source){
 if(!live(a))return;
 const foe=source&&source.side!==a.side;let fell=false;
 for(const [k,v] of Object.entries(delta||{})){
  if(!Object.hasOwn(a.stages,k)||!Number.isInteger(v))continue;
  if(v<0&&foe&&(BOOST_BLOCKERS.has(a.ability)||item(a,'clearamulet')||(k==='Atk'&&ability(a,'hypercutter'))||(k==='Def'&&ability(a,'bigpecks'))))continue;
  const before=a.stages[k];a.stages[k]=clamp(before+v,-6,6);
  if(a.stages[k]<before)fell=true;
 }
 if(fell&&foe&&ability(a,'defiant','competitive')){const k=a.ability==='defiant'?'Atk':'SpA';a.stages[k]=clamp(a.stages[k]+2,-6,6);}
 return fell;
}
function terrain(b,value){b.field.terrain=value;
 for(const a of aliveAll(b)){
  if(!item(a,value+'seed'))continue;
  a.consumed=true;adjust(b,a,{[value==='grassy'||value==='electric'?'Def':'SpD']:1},a);
 }
}
function faint(b,a){
 if(a.hp>0)return;
 a.hp=0;event(b,'faint',{actor:a.id});
 for(const p of b.actors)if(p.swallowedBy===a.id){p.swallowedBy=null;p.blocked=true;}
}
function heal(b,a,amount){if(live(a))a.hp=Math.min(a.stats.HP,a.hp+Math.max(1,Math.floor(amount)));}
function hurt(b,a,amount,{direct=false}={}){
 amount=Math.floor(amount);
 if(!live(a)||amount<=0)return 0;
 if(!direct&&ability(a,'magicguard'))return 0;
 let hp=a.hp;
 if(direct&&hp===a.stats.HP&&amount>=hp&&(item(a,'focussash')||ability(a,'sturdy'))){
  if(item(a,'focussash'))a.consumed=true;
  amount=hp-1;
 }
 a.hp=Math.max(0,hp-amount);
 if(a.hp===0){faint(b,a);return hp;}
 if(item(a,'airballoon')&&direct)a.consumed=true;
 if(item(a,'sitrusberry')&&a.hp*2<=a.stats.HP){a.consumed=true;heal(b,a,a.stats.HP/4);}
 return Math.min(hp,amount);
}
function abilityEntry(b,a){
 if(WEATHER_ABILITIES[a.ability])b.field.weather=WEATHER_ABILITIES[a.ability];
 if(TERRAIN_ABILITIES[a.ability])terrain(b,TERRAIN_ABILITIES[a.ability]);
 if(a.ability==='intimidate')for(const d of active(b,other(a.side))){
  if(ability(d,'innerfocus','oblivious','owntempo','scrappy'))continue;
  adjust(b,d,{Atk:-1},a);
 }
}
function makeActor(m,side,slot,reserveMode=false){
 return {id:(side==='ours'?'o':'r')+m.slot,rosterSlot:m.slot,side,slot,formId:m.id,num:m.num,name:m.name,
  stats:m.stats,types:m.types,ability:m.ability,item:m.item,moves:m.moves.map(x=>moveCapability(x,{reserveMode})),mega:m.mega,
  hp:m.stats.HP,stages:blank(),status:null,consumed:false,swallowedBy:null,blocked:false,slowStartTurns:0,
  first:true,protect:false,priorProtect:false,flinch:false,taunt:false,redirect:null,help:false,choiceLock:null,
  flashFire:false,revealedMega:false};
}
function speed(b,a){
 const mods=[];
 if(item(a,'choicescarf'))mods.push(BOOST);
 if(a.slowStartTurns>0)mods.push(HALF);
 if(a.status==='par')mods.push(HALF);
 if(b.field[a.side].tailwind)mods.push(DOUBLE);
 if(({rain:'swiftswim',sun:'chlorophyll',sand:'sandrush',snow:'slushrush'})[b.field.weather]===a.ability)mods.push(DOUBLE);
 return Math.max(1,fixedStat(a.stats.Spe,a.stages.Spe,mods));
}
function priority(b,a,m){
 return m.priority+(a.ability==='prankster'&&m.category==='Status'?1:0)+(m.terrainPriority===b.field.terrain&&grounded(a)?1:0);
}
function order(b,a,ma,d,md,tie){
 const p=priority(b,d,md)-priority(b,a,ma);if(p)return p;
 const s=speed(b,d)-speed(b,a);if(s)return b.field.trickRoom?-s:s;
 return (tie==='rival-first'?-1:1)*(a.side===d.side?0:a.side==='ours'?-1:1)||a.id.localeCompare(d.id,'en');
}
export function initializeBoard(own,rivals,ownMega=null,rivalMega=null,{ownReserve=null,rivalReserve=null}={}){
 if(own.length!==2||rivals.length!==2)throw Error('Two lead actors per side required');
 const reserveMode=ownReserve!==null||rivalReserve!==null;
 if(reserveMode){
  for(const [lead,reserve] of [[own,ownReserve],[rivals,rivalReserve]]){
   if(!Array.isArray(reserve)||reserve.length!==2||new Set([...lead,...reserve].map(m=>m.slot)).size!==4)throw Error('Explicit distinct Bring 4 required on both sides');
  }
 }
 const b={actors:[...own.map((m,i)=>makeActor(m,'ours',i,reserveMode)),...rivals.map((m,i)=>makeActor(m,'rival',i,reserveMode))],
  field:{weather:'neutral',terrain:null,trickRoom:0,ours:{tailwind:0,physical:0,special:0,wideguard:false,quickguard:false},rival:{tailwind:0,physical:0,special:0,wideguard:false,quickguard:false}},trace:[]};
 if(reserveMode){b.turn=1;b.reserves=[...ownReserve.map(m=>makeActor(m,'ours',-1,true)),...rivalReserve.map(m=>makeActor(m,'rival',-1,true))];}
 // Reuse the M12 resolved entry-state contract; custom field and Intimidate
 // effects are applied in the same explicit speed-ordered activation sequence.
 const eb=createEntryBoard(b.actors.map(a=>({id:a.id,side:a.side,slot:a.slot,speciesNumber:a.num,formId:a.formId,ability:a.ability})));
 function sync(){
  for(const a of b.actors){
   const e=eb.actors.find(x=>x.id===a.id);
   a.stages=projectStages(e.stages);
   a.swallowedBy=e.swallowedBy;a.blocked=e.actionBlockedTurn===eb.turn;a.slowStartTurns=e.slowStartTurns;a.commanded=e.commanded;
  }
 }
 function captureStages(){
  for(const a of b.actors){
   const e=eb.actors.find(x=>x.id===a.id),delta=Object.fromEntries(Object.keys(a.stages).map(k=>[k,a.stages[k]-e.stages[k]]));
   if(Object.values(delta).some(Boolean))applyOwnedEntryEvent(eb,{type:'stages',id:a.id,delta});
  }
 }
 function activation(a,mega){
  if(a.ability!==null){
   const defenses=Object.fromEntries(active(b,other(a.side)).map(d=>[d.id,{Def:fixedStat(d.stats.Def,d.stages.Def),SpD:fixedStat(d.stats.SpD,d.stages.SpD)}]));
   applyOwnedEntryEvent(eb,{type:mega?'mega-ability':'activate',id:a.id,ability:a.ability,defenses});
   sync();
   abilityEntry(b,a);captureStages();
   applyOwnedEntryEvent(eb,{type:'commander-check'});sync();
  }
 }
 const entryOrder=[...b.actors].sort((a,d)=>speed(b,d)-speed(b,a)||a.id.localeCompare(d.id,'en'));
 for(const a of entryOrder)if(entryCanAct(eb,a.id))activation(a,false);
 const megaOrder=entryOrder.filter(a=>(a.side==='ours'?ownMega:rivalMega)===a.rosterSlot);
 for(const a of megaOrder){
  if(!a.mega||!entryCanAct(eb,a.id))return null;
  const old=a.ability;
  a.formId=a.mega.id;a.name=a.mega.name;a.stats=a.mega.stats;a.types=a.mega.types;a.ability=a.mega.ability;a.hp=a.stats.HP;a.revealedMega=true;
  if(a.ability!==old)activation(a,true);
  eb.actors.find(x=>x.id===a.id).formId=a.formId;
 }
 return b;
}
// Reserve mode only: model persistent identity separately from field slot.
// All replacements are explicit inputs, never inferred from future evidence.
const reserveOptions=(b,a)=>b.reserves?.filter(x=>x.side===a.side&&x.hp>0)??[];
function switchAllowed(b,a){return !!b.reserves&&live(a)&&!a.commanded&&!active(b,other(a.side)).some(d=>
 d.ability==='shadowtag'&&!ability(a,'shadowtag')&&!a.types.includes('Ghost')||
 d.ability==='arenatrap'&&grounded(a)&&!a.types.includes('Ghost')||
 d.ability==='magnetpull'&&a.types.includes('Steel')&&!a.types.includes('Ghost'));}
function resetVolatiles(a){
 return {...a,stages:blank(),slot:-1,swallowedBy:null,commanded:false,blocked:false,flinch:false,
  first:true,protect:false,priorProtect:false,taunt:false,redirect:null,help:false,choiceLock:null,flashFire:false,slowStartTurns:0};
}
function activateReplacement(b,a){
 const eb=createEntryBoard(b.actors.map(x=>({id:x.id,side:x.side,slot:x.slot,speciesNumber:x.num,formId:x.formId,ability:x.ability,stages:x.stages})));
 eb.turn=b.turn;
 for(const e of eb.actors){
  const x=find(b,e.id);e.fainted=x.hp<=0;e.activated=x.id!==a.id;e.swallowedBy=x.swallowedBy;e.commanded=!!x.commanded;
  e.actionBlockedTurn=x.blocked?b.turn:null;e.slowStartTurns=x.slowStartTurns;
 }
 if(a.ability!==null){
  const defenses=Object.fromEntries(active(b,other(a.side)).map(d=>[d.id,{Def:fixedStat(d.stats.Def,d.stages.Def),SpD:fixedStat(d.stats.SpD,d.stages.SpD)}]));
  applyOwnedEntryEvent(eb,{type:'activate',id:a.id,defenses});
 }
 for(const e of eb.actors){const x=find(b,e.id);x.stages=projectStages(e.stages);x.slowStartTurns=e.slowStartTurns;}
 abilityEntry(b,a);
 // Seeds also trigger for a new grounded or airborne holder when the
 // matching terrain already exists; consumption persists on the bench.
 if(b.field.terrain&&item(a,b.field.terrain+'seed')){
  a.consumed=true;adjust(b,a,{[b.field.terrain==='grassy'||b.field.terrain==='electric'?'Def':'SpD']:1},a);
 }
 for(const e of eb.actors){const x=find(b,e.id);Object.assign(e.stages,x.stages);}
 applyOwnedEntryEvent(eb,{type:'commander-check'});
 for(const e of eb.actors){const x=find(b,e.id);x.stages=projectStages(e.stages);x.swallowedBy=e.swallowedBy;x.commanded=e.commanded;x.blocked=e.actionBlockedTurn===b.turn;}
}
function replaceActor(b,a,replacement,{forced=false,pivot=false}={}){
 const incoming=reserveOptions(b,a).find(x=>x.id===replacement);
 if(!incoming||(!forced&&(pivot?(!live(a)||a.commanded):!switchAllowed(b,a)))||(forced&&a.hp>0))return false;
 if(a.hp>0&&ability(a,'regenerator'))heal(b,a,a.stats.HP/3);
 if(a.hp>0&&ability(a,'naturalcure'))a.status=null;
 const out=resetVolatiles(a),next={...resetVolatiles(incoming),slot:a.slot,enteredThisTurn:!forced};
 b.reserves=b.reserves.filter(x=>x.id!==incoming.id);b.reserves.push(out);
 b.actors=b.actors.map(x=>x.id===a.id?next:x);
 event(b,forced?'replacement':pivot?'pivot':'switch',{actor:a.id,incoming:next.id,slot:next.slot});
 activateReplacement(b,next);return true;
}
export function replaceFainted(initial,replacements){
 if(!initial.reserves)throw Error('Reserve mode required');
 const b=clone(initial);
 if(!Array.isArray(replacements)||new Set(replacements.map(x=>x.actor)).size!==replacements.length||new Set(replacements.map(x=>x.replacement)).size!==replacements.length)throw Error('Invalid replacements');
 for(const row of replacements){const a=find(b,row.actor);if(!a||!replaceActor(b,a,row.replacement,{forced:true}))throw Error('Invalid fainted replacement');}
 return b;
}
function immune(a,d,m){
 if(ability(d,'soundproof')&&flags(m,'sound')||ability(d,'bulletproof')&&flags(m,'bullet'))return true;
 if(m.type==='Ground'&&item(d,'airballoon'))return true;
 return IMMUNE_ABILITIES[d.ability]===m.type;
}
const LOW_HP_TYPES={overgrow:'Grass',blaze:'Fire',torrent:'Water',swarm:'Bug'};
const TERRAIN_TYPES={grassy:'Grass',electric:'Electric',psychic:'Psychic'};
function powerModifiers(b,a,d,m){
 const mods=[];
 if(TYPE_ITEMS[a.item]===m.type&&!a.consumed)mods.push(4915);
 if(item(a,'muscleband')&&m.category==='Physical'||item(a,'wiseglasses')&&m.category==='Special')mods.push(4505);
 if(a.ability==='technician'&&m.power<=60)mods.push(BOOST);
 if((a.ability==='sharpness'&&flags(m,'slicing'))||(a.ability==='strongjaw'&&flags(m,'bite'))||(a.ability==='megalauncher'&&flags(m,'pulse')))mods.push(BOOST);
 if(a.ability==='ironfist'&&flags(m,'punch'))mods.push(4915);
 if(a.ability==='toughclaws'&&flags(m,'contact'))mods.push(5325);
 if(a.ability==='flashfire'&&a.flashFire&&m.type==='Fire')mods.push(BOOST);
 if(a.hp*3<=a.stats.HP&&LOW_HP_TYPES[a.ability]===m.type)mods.push(BOOST);
 if(grounded(a)&&TERRAIN_TYPES[b.field.terrain]===m.type)mods.push(5325);
 if(b.field.terrain==='misty'&&grounded(d)&&m.type==='Dragon')mods.push(HALF);
 if(b.field.terrain==='grassy'&&grounded(d)&&['earthquake','bulldoze','magnitude'].includes(m.id))mods.push(HALF);
 if(a.help)mods.push(BOOST);
 return mods;
}
// Compact key order is the exact public damageInput field order.
const DAMAGE_FIELDS=Object.freeze(Object.keys(damageInput()));
export function createDamageOracle({maxEntries=24000,keyMode='object',pressureMode='actions',compactReference=false}={}){
 if(!['actions','direct'].includes(pressureMode))throw Error('Unknown pressure mode');
 if(!['object','compact'].includes(keyMode))throw Error('Unknown damage key mode');
 const cache=new Map();let calls=0,hits=0;
 function rolls(b,a,d,m,count){
  calls++;
  const physical=m.category==='Physical',atk=physical?'Atk':'SpA',def=physical?'Def':'SpD',attackModifiers=[],defenseModifiers=[],finalModifiers=[];
  if(CHOICE_ITEMS[a.item]===atk&&!a.consumed)attackModifiers.push(BOOST);
  if(physical&&ability(a,'hugepower','purepower'))attackModifiers.push(DOUBLE);
  if(physical&&a.slowStartTurns>0)attackModifiers.push(HALF);
  if(physical&&a.ability==='guts'&&a.status)attackModifiers.push(BOOST);
  if((a.ability==='transistor'&&m.type==='Electric')||(a.ability==='dragonsmaw'&&m.type==='Dragon'))attackModifiers.push(a.ability==='transistor'?5325:6144);
  if(!physical&&item(d,'assaultvest'))defenseModifiers.push(BOOST);
  if(physical&&d.ability==='furcoat')defenseModifiers.push(DOUBLE);
  if(!physical&&b.field.weather==='sand'&&d.types.includes('Rock')||physical&&b.field.weather==='snow'&&d.types.includes('Ice'))defenseModifiers.push(BOOST);
  if(ability(d,'thickfat')&&['Fire','Ice'].includes(m.type)||ability(d,'heatproof')&&m.type==='Fire')attackModifiers.push(HALF);
  if(item(a,'lifeorb'))finalModifiers.push(5324);
  const effectiveness=eff(m.type,d.types);
  if(item(a,'expertbelt')&&effectiveness>1)finalModifiers.push(4915);
  if(effectiveness>1&&ability(d,'filter','solidrock'))finalModifiers.push(3072);
  if(d.ability==='multiscale'&&d.hp===d.stats.HP||d.ability==='icescales'&&!physical)finalModifiers.push(HALF);
  if(b.actors.some(x=>x.side===d.side&&live(x)&&x.id!==d.id&&x.ability==='friendguard'))finalModifiers.push(3072);
  if(b.field[d.side][physical?'physical':'special']&&!m.critical&&a.ability!=='infiltrator')finalModifiers.push(SCREEN);
  let input,key;
  if(keyMode==='compact'&&!compactReference){
   // Cache hit path skips allocating the resolved object and defaults.
   // Arrays, flags, ordering and numeric precision are unchanged.
   const values=[m.power,a.stats[atk],d.stats[def],d.stats.HP,d.stats.HP,
    physical?'physical':'special',m.type,a.types,d.types,a.stages[atk],d.stages[def],count,
    ['sun','rain'].includes(b.field.weather)?b.field.weather:'neutral',
    attackModifiers,defenseModifiers,powerModifiers(b,a,d,m),finalModifiers,
    !!m.critical,d.ability==='unaware',a.ability==='unaware',physical&&a.status==='brn'&&a.ability!=='guts',immune(a,d,m),a.ability==='adaptability'];
   key=JSON.stringify(values);
   if(cache.has(key)){hits++;return cache.get(key);}
   input=Object.fromEntries(DAMAGE_FIELDS.map((k,i)=>[k,values[i]]));
  }else{
   input=damageInput({power:m.power,attack:a.stats[atk],defense:d.stats[def],maxHP:d.stats.HP,currentHP:d.stats.HP,
   category:physical?'physical':'special',moveType:m.type,attackerTypes:a.types,defenderTypes:d.types,attackStage:a.stages[atk],defenseStage:d.stages[def],
   spreadTargets:count,weather:['sun','rain'].includes(b.field.weather)?b.field.weather:'neutral',
   attackModifiers,defenseModifiers,powerModifiers:powerModifiers(b,a,d,m),finalModifiers,
   critical:!!m.critical,ignoreAttackStage:d.ability==='unaware',ignoreDefenseStage:a.ability==='unaware',
   burnPenalty:physical&&a.status==='brn'&&a.ability!=='guts',abilityImmune:immune(a,d,m),adaptability:a.ability==='adaptability'});
   key=JSON.stringify(keyMode==='compact'?Object.values(input):input);
   if(cache.has(key)){hits++;return cache.get(key);}
  }
  const r=resolvedDamageRolls(input);const v=Object.freeze({min:r.min,max:r.max,mid:r.rolls[7],all:Object.freeze([...r.rolls]),immune:r.immune});
  if(cache.size>=maxEntries)cache.clear();cache.set(key,v);return v;
 }
 return {rolls,pressureMode,metrics:()=>({calls,hits,size:cache.size})};
}
function targetList(b,a,m,target){
 if(m.target==='allAdjacentFoes')return active(b,other(a.side));
 if(m.target==='allAdjacent')return aliveAll(b).filter(d=>d.id!==a.id);
 const foe=active(b,other(a.side));
 let d=find(b,target);
 if(b.targetSlots?.[target]){const pos=b.targetSlots[target];d=b.actors.find(x=>x.side===pos.side&&x.slot===pos.slot);}
 if(d?.swallowedBy)d=find(b,d.swallowedBy);
 if(!d||!live(d)||d.side===a.side)d=foe[0];
 if(!d)return [];
 if(m.kind==='damage'||m.kind==='taunt'||m.kind==='status'||m.kind==='parting'){
  const redirect=foe.find(x=>x.redirect&&(x.redirect!=='powder'||(!a.types.includes('Grass')&&!ability(a,'overcoat')&&!item(a,'safetygoggles'))));
  if(redirect)d=redirect;
  if(m.kind==='damage'&&['Electric','Water'].includes(m.type)){
   const attract=aliveAll(b).find(x=>x.id!==a.id&&x.ability===(m.type==='Electric'?'lightningrod':'stormdrain'));
   if(attract)d=attract;
  }
 }
 return [d];
}
function priorityDenied(b,a,d,m){
 const p=priority(b,a,m);
 if(d.side===a.side||p<=0)return false;
 return (b.field[d.side].quickguard&&!m.breaksProtect)||active(b,d.side).some(x=>PRIORITY_BLOCKERS.has(x.ability))||
 (b.field.terrain==='psychic'&&grounded(d))||(a.ability==='prankster'&&m.category==='Status'&&d.types.includes('Dark'));
}
function absorb(b,a,d,m){
 if(IMMUNE_ABILITIES[d.ability]!==m.type)return;
 if(ability(d,'waterabsorb','voltabsorb','dryskin','eartheater'))heal(b,d,d.stats.HP/4);
 if(ability(d,'stormdrain','lightningrod'))adjust(b,d,{SpA:1},d);
 if(ability(d,'motordrive'))adjust(b,d,{Spe:1},d);
 if(ability(d,'sapsipper'))adjust(b,d,{Atk:1},d);
 if(d.ability==='flashfire')d.flashFire=true;
}
function isLegal(b,a,m,{selection=false}={}){
 if(!m.supported||!able(a)||a.choiceLock&&a.choiceLock!==m.id||m.firstOnly&&!a.first||m.terrainRequired&&!b.field.terrain&&!selection)return false;
 if(m.category==='Status'&&(a.taunt||item(a,'assaultvest')))return false;
 if(m.kind==='protect'&&a.priorProtect)return false; // repeated-protect RNG outside scope
 return true;
}
export function actionCandidates(b,a,{turn=1}={}){
 if(!able(a))return [{actor:a.id,kind:'unavailable',move:null,target:null}];
 const rows=[];
 for(const m of a.moves){
  if(!isLegal(b,a,m,{selection:true}))continue;
  const add=(target=null)=>rows.push({actor:a.id,kind:m.kind,move:m.id,target});
  if(m.kind==='help'){for(const d of active(b,a.side).filter(x=>x.id!==a.id))add(d.id);}
  else if(m.kind==='taunt'||m.kind==='status'||m.kind==='parting'||m.kind==='damage'&&!['allAdjacentFoes','allAdjacent'].includes(m.target)){
   for(const d of active(b,other(a.side))){if(m.pivot&&reserveOptions(b,a).length){for(const r of reserveOptions(b,a))rows.push({actor:a.id,kind:m.kind,move:m.id,target:d.id,replacement:r.id});}else add(d.id);}
  }else add();
 }
 if(switchAllowed(b,a))for(const r of reserveOptions(b,a))rows.push({actor:a.id,kind:'switch',move:null,target:null,replacement:r.id});
 return rows;
}
function actionMove(a,action){return a.moves.find(m=>m.id===action.move);}
function execute(b,action,oracle,rollMode,missSet){
 const a=find(b,action.actor);
 if(!a||!able(a)){event(b,'cancel',{actor:action.actor,move:action.move,reason:'unavailable-or-flinch'});return;}
 if(action.kind==='switch'){
  if(!replaceActor(b,a,action.replacement))event(b,'cancel',{actor:a.id,reason:'switch-unavailable'});
  return;
 }
 const m=actionMove(a,action);
 if(!m||!isLegal(b,a,m)){event(b,'cancel',{actor:a.id,move:action.move,reason:'action-no-longer-legal'});return;}
 event(b,'act',{actor:a.id,move:m.id,target:action.target});
 if(CHOICE_ITEMS[a.item]&&!a.consumed)a.choiceLock=m.id;
 const fs=b.field[a.side];
 const missed=d=>{
  if(ability(a,'noguard')||ability(d,'noguard'))return false;
  const key=['allAdjacent','allAdjacentFoes'].includes(m.target)?a.id+'|'+d.side+':'+d.slot:a.id+'|single';
  if(!missSet?.has(key))return false;
  event(b,'miss',{actor:a.id,target:d.id,move:m.id});return true;
 };
 switch(m.kind){
 case 'protect':a.protect=true;return;
 case 'tailwind':if(!fs.tailwind)fs.tailwind=4;return;
 case 'trickroom':b.field.trickRoom=b.field.trickRoom?0:5;return;
 case 'screen':if(!fs[m.screen])fs[m.screen]=item(a,'lightclay')?8:5;return;
 case 'wideguard':fs.wideguard=true;return;
 case 'quickguard':fs.quickguard=true;return;
 case 'redirect':a.redirect=m.powder?'powder':'all';return;
 case 'weather':b.field.weather=m.value;return;
 case 'terrain':terrain(b,m.value);return;
 case 'boost':adjust(b,a,m.boosts,a);return;
 case 'heal':heal(b,a,a.stats.HP/2);return;
 case 'help':{const pos=b.targetSlots?.[action.target],d=pos?b.actors.find(x=>x.side===pos.side&&x.slot===pos.slot):find(b,action.target);if(d&&live(d)&&d.side===a.side)d.help=true;return;}
 case 'parting':{
  const d=targetList(b,a,m,action.target)[0];
  if(!d||d.protect||priorityDenied(b,a,d,m)||ability(d,'soundproof','magicbounce','mirrorarmor','contrary')||missed(d))return;
  if(adjust(b,d,{Atk:-1,SpA:-1},a)&&action.replacement)replaceActor(b,a,action.replacement,{pivot:true});
  return;
 }
 case 'taunt':case 'status':{
  const d=targetList(b,a,m,action.target)[0];
  if(!d||d.protect||priorityDenied(b,a,d,m))return;
  if(m.kind==='taunt'){if(!ability(d,'oblivious')&&!missed(d))d.taunt=true;}
  else if(!(m.id==='thunderwave'&&(d.types.includes('Ground')||immune(a,d,m)))&&!missed(d))status(b,d,m.status);
  return;
 }
 case 'damage':break;
 default:return;
 }
 const targets=targetList(b,a,m,action.target),count=Math.max(1,targets.length);let total=0,hit=false;
 for(const d of targets){
  if(!live(d)||priorityDenied(b,a,d,m))continue;
  if(!m.breaksProtect&&(d.protect&&flags(m,'protect')||['allAdjacent','allAdjacentFoes'].includes(m.target)&&b.field[d.side].wideguard))continue;
  const r=oracle.rolls(b,a,d,m,count);
  if(r.immune){absorb(b,a,d,m);event(b,'immune',{actor:d.id,move:m.id});continue;}
  if(missed(d))continue;
  if(m.breaksProtect){d.protect=false;b.field[d.side].quickguard=false;b.field[d.side].wideguard=false;event(b,'break-protection',{actor:a.id,target:d.id});}
  const roll=rollMode==='stress'?(a.side==='ours'?r.min:r.max):r.mid;
  const damage=hurt(b,d,roll,{direct:true});total+=damage;hit=true;
  event(b,'damage',{from:a.id,to:d.id,move:m.id,amount:damage,hp:d.hp});
  if(damage>0&&item(d,'rockyhelmet')&&flags(m,'contact'))hurt(b,a,a.stats.HP/6);
  if(live(d)&&!item(d,'covertcloak')&&!ability(d,'shielddust')){
   adjust(b,d,m.targetBoosts,a);
   if(m.flinch&&!ability(d,'innerfocus'))d.flinch=true;
   for(const s of m.secondary||[]){
    adjust(b,d,s.boosts,a);if(s.status)status(b,d,s.status);if(s.flinch&&!ability(d,'innerfocus'))d.flinch=true;
   }
  }
  if(live(a))for(const s of m.secondary||[])adjust(b,a,s.selfBoosts,a);
 }
 if(hit&&live(a)){
  adjust(b,a,m.selfBoosts,a);
  if(m.drain&&total>0)heal(b,a,total*m.drain[0]/m.drain[1]);
  if(m.recoil&&total>0&&!ability(a,'rockhead'))hurt(b,a,Math.max(1,Math.floor(total*m.recoil[0]/m.recoil[1])));
  if(item(a,'lifeorb')&&total>0)hurt(b,a,Math.max(1,Math.floor(a.stats.HP/10)));
  if(m.clearTerrain)b.field.terrain=null;
  if(m.pivot&&action.replacement)replaceActor(b,a,action.replacement,{pivot:true});
 }
}
function endTurn(b){
 for(const a of aliveAll(b)){
  if(a.status==='brn')hurt(b,a,Math.max(1,Math.floor(a.stats.HP/16)));
  if(a.status==='psn')hurt(b,a,Math.max(1,Math.floor(a.stats.HP/8)));
  if(a.status==='tox')hurt(b,a,Math.max(1,Math.floor(a.stats.HP/16)));
  if(b.field.weather==='sand'&&!a.types.some(t=>['Rock','Ground','Steel'].includes(t))&&!ability(a,'overcoat','sandrush')&&!item(a,'safetygoggles'))hurt(b,a,Math.max(1,Math.floor(a.stats.HP/16)));
  if(b.field.terrain==='grassy'&&grounded(a))heal(b,a,a.stats.HP/16);
  if(item(a,'leftovers')||item(a,'blacksludge')&&a.types.includes('Poison'))heal(b,a,a.stats.HP/16);
  if(item(a,'blacksludge')&&!a.types.includes('Poison'))hurt(b,a,Math.max(1,Math.floor(a.stats.HP/8)));
 }
 for(const a of b.actors){a.first=!!a.enteredThisTurn;delete a.enteredThisTurn;a.priorProtect=a.protect;a.protect=false;a.flinch=false;a.blocked=false;a.redirect=null;a.help=false;a.slowStartTurns=Math.max(0,a.slowStartTurns-1);}
 for(const side of ['ours','rival']){
  for(const k of ['tailwind','physical','special'])b.field[side][k]=Math.max(0,b.field[side][k]-1);
  b.field[side].quickguard=false;b.field[side].wideguard=false;
 }
 b.field.trickRoom=Math.max(0,b.field.trickRoom-1);
}
// Independent base-accuracy events, not game-adjusted hit probabilities.
// Spread attacks get separate events by field slot, including potential
// switch-ins. A cancelled/blocked action simply leaves its event unused.
export function baseAccuracyBranches(b,actions,{maxEvents=6}={}){
 if(!Number.isInteger(maxEvents)||maxEvents<0||maxEvents>8)throw Error('Invalid accuracy event bound');
 const events=[],unsupported=[];
 for(const action of actions){
  const a=find(b,action.actor),m=a&&actionMove(a,action);
  if(!m?.supported||typeof m.accuracy!=='number'||m.accuracy===100)continue;
  if(!Number.isFinite(m.accuracy)||m.accuracy<=0||m.accuracy>100){unsupported.push(action.actor+':invalid-accuracy');continue;}
  const chance=m.accuracy/100;
  if(['allAdjacentFoes','allAdjacent'].includes(m.target)&&m.kind==='damage'){
   for(const d of b.actors.filter(x=>x.id!==a.id&&(m.target==='allAdjacent'||x.side!==a.side)))
    events.push({key:a.id+'|'+d.side+':'+d.slot,chance});
  }else if(['normal','adjacentFoe','any'].includes(m.target)&&['damage','status','taunt','parting'].includes(m.kind)){
   events.push({key:a.id+'|single',chance});
  }else unsupported.push(action.actor+':unsupported-accuracy-target');
 }
 if(new Set(events.map(x=>x.key)).size!==events.length)throw Error('Duplicate accuracy event');
 if(unsupported.length||events.length>maxEvents)return {events,branches:null,reason:unsupported.length?unsupported.join(','):'accuracy-event-limit'};
 let branches=[{misses:[],weight:1}];
 for(const e of events)branches=branches.flatMap(x=>[
  {misses:x.misses,weight:x.weight*e.chance},
  {misses:[...x.misses,e.key],weight:x.weight*(1-e.chance)}
 ]);
 return {events,branches,reason:null};
}

export function simulateTurn(initial,actions,oracle,{rollMode='stress',tie='rival-first',misses=[]}={}){
 if(!['stress','mid'].includes(rollMode)||!['rival-first','ours-first'].includes(tie))throw Error('Unknown resolved branch');
 if(!Array.isArray(misses)||new Set(misses).size!==misses.length)throw Error('Invalid accuracy mask');
 const missSet=misses.length?new Set(misses):null;
 if(missSet){const valid=baseAccuracyBranches(initial,actions,{maxEvents:8}).events.map(x=>x.key);if(misses.some(k=>!valid.includes(k)))throw Error('Unknown accuracy event');}
 const b=clone(initial),pending=[...actions];
 if(b.reserves){b.targetSlots=Object.fromEntries(b.actors.map(a=>[a.id,{side:a.side,slot:a.slot}]));}
 if(new Set(pending.map(a=>a.actor)).size!==pending.length)throw Error('Duplicate action actor');
 if(b.reserves){
  const destinations=pending.filter(a=>a.replacement).map(a=>a.replacement);if(new Set(destinations).size!==destinations.length)throw Error('Duplicate reserved replacement');
  for(const action of pending){const actor=find(b,action.actor);if(!actor)throw Error('Action actor must occupy a field slot');
   if(action.replacement&&!reserveOptions(b,actor).some(r=>r.id===action.replacement))throw Error('Invalid planned replacement');
  }
 }
 while(pending.length){
  // Dynamic speed and priority after each resolved action.
  pending.sort((x,y)=>{
   const a=find(b,x.actor),d=find(b,y.actor),ma=a&&actionMove(a,x),md=d&&actionMove(d,y);
   if(x.kind==='switch'||y.kind==='switch'){
    if(x.kind!==y.kind)return x.kind==='switch'?-1:1;
    return speed(b,d)-speed(b,a)||a.id.localeCompare(d.id,'en');
   }
   if(!ma||!md)return (ma?0:1)-(md?0:1);
   return order(b,a,ma,d,md,tie);
  });
  const a=pending.shift();if(a.kind!=='unavailable')execute(b,a,oracle,rollMode,missSet);
 }
 endTurn(b);if(b.reserves){delete b.targetSlots;b.turn++;}return b;
}
export function actorSpeed(b,a){return speed(b,a);}
export function actorPriority(b,a,m){return priority(b,a,m);}
export function actionThreat(b,action,oracle){
 const a=find(b,action.actor),m=a&&actionMove(a,action);if(!m||!able(a)||m.kind!=='damage')return 0;
 const ds=targetList(b,a,m,action.target);let score=0;
 for(const d of ds){if(priorityDenied(b,a,d,m))continue;
  const r=oracle.rolls(b,a,d,m,Math.max(1,ds.length)),v=Math.min(d.hp,r.mid)/d.stats.HP;
  score+=(d.side===a.side?-1:1)*v;
 }return score;
}
// Exact option value for the deduplicated pressure path. This is not
// action generation for play: only damaging moves can affect this score.
// Pivot destinations do not affect actionThreat, and target resolution is
// shared between damage scoring and order evaluation.
function directPressure(b,a,oracle){
 if(!able(a))return 0;
 let best=0;
 const foes=active(b,other(a.side));
 for(const m of a.moves){
  if(m.kind!=='damage'||!isLegal(b,a,m,{selection:true}))continue;
  const targets=['allAdjacentFoes','allAdjacent'].includes(m.target)?[null]:foes.map(d=>d.id);
  for(const target of targets){
   const ds=targetList(b,a,m,target);let v=0;
   for(const d of ds){
    if(priorityDenied(b,a,d,m))continue;
    const r=oracle.rolls(b,a,d,m,Math.max(1,ds.length));
    v+=(d.side===a.side?-1:1)*(Math.min(d.hp,r.mid)/d.stats.HP);
   }
   const before=ds.every(d=>d.side===a.side||priority(b,a,m)>0||
    (b.field.trickRoom?speed(b,a)<speed(b,d):speed(b,a)>speed(b,d)));
   if(!before)v*=.5;
   best=Math.max(best,v);
  }
 }
 return best;
}
export function boardValue(b,oracle,{dedupeThreats=false}={}){
 // Material in HP/occupancy units; next-turn pressure is a discounted
 // option-value estimate, not a full search or calibrated win probability.
 const material=side=>[...b.actors,...(b.reserves??[])].filter(a=>a.side===side).reduce((s,a)=>s+a.hp/a.stats.HP+(a.hp>0?1:0),0);
 const pressure=side=>active(b,side).reduce((s,a)=>{
  if(dedupeThreats&&oracle.pressureMode==='direct')return s+directPressure(b,a,oracle);
  let best=0;let seen=null;
  for(const action of actionCandidates(b,a,{turn:2})){
   const m=actionMove(a,action);if(m?.kind!=='damage')continue;
   // Immediate pressure does not depend on a pivot's replacement ID.
   if(dedupeThreats&&action.replacement){seen??=new Set();const k=action.move+'|'+(action.target??'');if(seen.has(k))continue;seen.add(k);}
   const targets=targetList(b,a,m,action.target);
   let v=actionThreat(b,action,oracle);
   const before=targets.every(d=>d.side===a.side||priority(b,a,m)>0||
    (b.field.trickRoom?speed(b,a)<speed(b,d):speed(b,a)>speed(b,d)));
   if(!before)v*=.5;
   best=Math.max(best,v);
  }return s+best;
 },0);
 const hp=material('ours')-material('rival'),future=pressure('ours')-pressure('rival');
 return {score:hp+.5*future,material:hp,nextPressure:future};
}
