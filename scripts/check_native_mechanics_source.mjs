// Real secondary simulator differential; deterministic ordinary rolls and
// stat/speed checks, isolated upstream checkout, no personal battle data.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {openSource,projectCatalog,FORMAT} from './showdown-source.mjs';
import {calculateBattleStat,battleNatures} from '../src/domain/stats.mjs';
import {moveCapability} from '../src/engine/native-capabilities.mjs';
import {initializeBoard,createDamageOracle,actorSpeed,simulateTurn} from '../src/engine/native-turn.mjs';
const root=resolve(process.argv[2]),source=openSource(root),catalog=projectCatalog(source);
const require=createRequire(resolve(root,'package.json'));
const {Battle}=require(resolve(root,'dist/sim/battle.js'));
const keys=['HP','Atk','Def','SpA','SpD','Spe'],lower=['hp','atk','def','spa','spd','spe'];
const species=new Map(catalog.species.map(x=>[x.id,x])),moves=new Map(catalog.moves.map(x=>[x.id,x]));
const points={HP:2,Atk:32,Def:0,SpA:0,SpD:0,Spe:32};
const statContext={dex:source.dex,ruleTable:source.rules,trunc:source.dex.trunc};
const statModify=source.dex.data.Scripts.statModify;
assert.equal(typeof statModify,'function');
let statChecks=0;
for(const base of [1,30,50,70,90,100,103,123,150,190,200,255])for(const n of battleNatures)for(let sp=0;sp<=32;sp++)for(let i=0;i<keys.length;i++){
 const k=keys[i],l=lower[i],expected=statModify.call(statContext,{[l]:base},{evs:{[l]:sp},level:50,nature:n},l);
 assert.equal(calculateBattleStat(base,sp,k,n),expected,JSON.stringify({base,n,sp,k,expected}));statChecks++;
}
function fixture(id,slot,{ability,item='',move='protect',nature='Hardy',sp=points}={}){
 const s=species.get(id);assert.ok(s&&!s.nonstandard&&!s.sourceBanned,id);
 const ab=ability??s.abilities[0],m=moves.get(move);
 assert.ok(s.abilities.includes(ab),id+' ability '+ab);
 assert.ok(m&&s.learnset.includes(move),id+' move '+move);
 const stats=Object.fromEntries(keys.map(k=>[k,calculateBattleStat(s.baseStats[k],sp[k],k,nature)]));
 return {member:{slot,id:s.id,num:s.num,name:s.name,stats,types:s.types,ability:ab,item:source.dex.items.get(item).id||null,moves:[m],mega:null},
  set:{name:s.name,species:s.name,ability:source.dex.abilities.get(ab).name,item,nature,moves:[m.name],
   level:50,evs:Object.fromEntries(lower.map((l,i)=>[l,sp[keys[i]]])),ivs:Object.fromEntries(lower.map(k=>[k,31]))}};
}
function bench(excluded){
 return ['venusaur','charizard','blastoise','beedrill','pidgeot','arbok'].filter(id=>!excluded.has(id)).slice(0,2).map((id,i)=>fixture(id,i+3,{move:'protect'}));
}
function battle(own,rival){
 const side=xs=>[...xs,...bench(new Set(xs.map(x=>x.member.id)))].map(x=>x.set);
 const b=new Battle({formatid:FORMAT,seed:'1,2,3,4',strictChoices:true,p1:{name:'A',team:side(own)},p2:{name:'B',team:side(rival)}});
 if(b.requestState==='teampreview')b.makeChoices('team 1234','team 1234');
 assert.equal(b.turn,1);
 // Guarantee only events whose probability is 1, and fix the ordinary
 // damage randomizer per comparison. No stochastic win-rate claim.
 b.randomChance=(n,d)=>n>=d;
 return b;
}
const rows=[];
function compareCase(name,attacker,defender,{partner=null,rivalPartner=null,spread=1,stage=0,defStage=0}={}){
 const own=[attacker,partner??fixture('pidgeot',2)],rival=[defender,rivalPartner??fixture('arbok',2)];
 const native=initializeBoard(own.map(x=>x.member),rival.map(x=>x.member));
 const b=battle(own,rival);
 try{
  const a=native.actors[0],d=native.actors[2],pa=b.p1.active[0],pd=b.p2.active[0],move=moveCapability(attacker.member.moves[0]);
  assert.ok(move.supported,name+' outside supported scope');
  for(const [i,k] of keys.entries())assert.equal(k==='HP'?pa.maxhp:pa.storedStats[lower[i]],a.stats[k],name+' stat '+k);
  const atk=move.category==='Physical'?'Atk':'SpA',df=move.category==='Physical'?'Def':'SpD';
  a.stages[atk]=stage;d.stages[df]=defStage;pa.boosts[atk.toLowerCase()]=stage;pd.boosts[df.toLowerCase()]=defStage;
  const oracle=createDamageOracle(),r=oracle.rolls(native,a,d,move,spread),actual=[];
  for(let i=0;i<16;i++){
   b.randomizer=damage=>Math.floor(damage*(85+i)/100);
   const m=b.dex.getActiveMove(move.id);m.willCrit=false;m.spreadHit=spread>1;
   b.setActiveMove(m,pa,pd);
   const roll=b.actions.getDamage(pa,pd,m,true);actual.push(typeof roll==='number'?roll:0);
   b.clearActiveMove();
  }
  assert.deepEqual(r.all,actual,name+' damage rolls');
  assert.equal(actorSpeed(native,a),pa.getStat('spe'),name+' speed');
  rows.push({name,min:r.min,max:r.max});
 }finally{b.destroy();}
}
compareCase('ordinary STAB',fixture('dragapult',1,{ability:'clearbody',move:'shadowball'}),fixture('charizard',1,{ability:'blaze'}));
compareCase('choice specs and offensive drop',fixture('dragapult',1,{ability:'clearbody',item:'Choice Specs',move:'dracometeor',sp:{...points,Atk:0,SpA:32}}),fixture('charizard',1,{ability:'blaze'}),{stage:-2});
compareCase('spread rock slide',fixture('garchomp',1,{ability:'roughskin',move:'rockslide'}),fixture('charizard',1,{ability:'blaze'}),{spread:2});
compareCase('choice band physical stage',fixture('lucario',1,{ability:'innerfocus',item:'Choice Band',move:'closecombat'}),fixture('pidgeot',1,{ability:'keeneye'}),{stage:-1,defStage:1});
compareCase('transistor attack modifier',fixture('regieleki',1,{ability:'transistor',move:'thunderbolt',sp:{...points,Atk:0,SpA:32}}),fixture('blastoise',1,{ability:'torrent'}));
compareCase('dragons maw attack modifier',fixture('regidrago',1,{ability:'dragonsmaw',move:'dragonpulse',sp:{...points,Atk:0,SpA:32}}),fixture('blastoise',1,{ability:'torrent'}));
compareCase('slow start attack and speed',fixture('regigigas',1,{ability:'slowstart',move:'bodyslam'}),fixture('blastoise',1,{ability:'torrent'}));
compareCase('unaware defensive stage',fixture('lucario',1,{ability:'innerfocus',move:'closecombat'}),fixture('dondozo',1,{ability:'unaware'}),{stage:2,defStage:1});
compareCase('grassy terrain attack modifier',fixture('rillaboom',1,{ability:'grassysurge',move:'woodhammer'}),fixture('blastoise',1,{ability:'torrent'}));
compareCase('choice scarf speed',fixture('dragapult',1,{ability:'clearbody',item:'Choice Scarf',move:'shadowball'}),fixture('blastoise',1,{ability:'torrent'}));
console.log(JSON.stringify({status:'PASS',secondarySimulator:true,statChecks,damageCases:rows.length,rollComparisons:rows.length*16,speedChecks:rows.length,rows,officialGameVerified:false}));

const turns=[];
function compareTurn(name,own,rival,targets,misses=[]){
 const members=[...own,...rival],ids=members.map((m,i)=>(i<2?'o':'r')+m.member.slot);
 const native=initializeBoard(own.map(x=>x.member),rival.map(x=>x.member));
 const b=battle(own,rival);
 try{
  b.randomizer=damage=>Math.floor(damage*92/100);
  const actions=members.map((m,i)=>({actor:ids[i],move:m.member.moves[0].id,kind:moveCapability(m.member.moves[0]).kind,target:targets[i]==null?null:ids[targets[i]]}));
  const choices=members.map((m,i)=>'move '+m.member.moves[0].id+(targets[i]==null?'':' '+(targets[i]%2+1)));
  const actual=simulateTurn(native,actions,createDamageOracle(),{rollMode:'mid',misses});
  b.makeChoices(choices.slice(0,2).join(', '),choices.slice(2).join(', '));
  for(const [i,p] of [...b.p1.active,...b.p2.active].entries()){
   const a=actual.actors.find(a=>a.id===ids[i]);assert.equal(a.hp,p.hp,name+' HP '+a.id);
   assert.equal(a.status??'',p.status,name+' status '+a.id);
   for(const k of keys.slice(1))assert.equal(a.stages[k],p.boosts[k.toLowerCase()],name+' '+k+' '+a.id);
  }
  assert.equal(actual.field.ours.tailwind>0,!!b.p1.sideConditions.tailwind,name+' own Tailwind');
  assert.equal(actual.field.rival.tailwind>0,!!b.p2.sideConditions.tailwind,name+' rival Tailwind');
  assert.equal(actual.field.trickRoom>0,!!b.field.pseudoWeather.trickroom,name+' Trick Room');
  turns.push({name,hp:actual.actors.map(a=>a.hp)});
 }finally{b.destroy();}
}
compareTurn('Fake Out denies Tailwind',[
 fixture('blastoise',1,{ability:'torrent',move:'fakeout'}),fixture('dragapult',2,{ability:'clearbody',move:'shadowball'})],[
 fixture('pidgeot',1,{ability:'keeneye',move:'tailwind'}),fixture('charizard',2,{ability:'blaze'})],[2,3,null,null]);
compareTurn('Feint opens Protect for ally',[
 fixture('lucario',1,{ability:'innerfocus',move:'feint'}),fixture('dragapult',2,{ability:'clearbody',move:'shadowball'})],[
 fixture('blastoise',1,{ability:'torrent'}),fixture('charizard',2,{ability:'blaze'})],[2,2,null,null]);
compareTurn('Tailwind and setup resolve',[
 fixture('pidgeot',1,{ability:'keeneye',move:'tailwind'}),fixture('lucario',2,{ability:'innerfocus',move:'swordsdance'})],[
 fixture('blastoise',1,{ability:'torrent'}),fixture('charizard',2,{ability:'blaze'})],[null,null,null,null]);
for(const guard of ['quickguard','wideguard']){
 const candidates=catalog.species.filter(s=>!s.nonstandard&&!s.sourceBanned&&s.learnset.includes(guard)&&s.abilities.includes('innerfocus'));
 assert.ok(candidates.length,guard+' fixture');
 const g=candidates[0];
 compareTurn('Feint removes '+guard,[
  fixture('lucario',1,{ability:'innerfocus',move:'feint'}),fixture('dragapult',2,{ability:'clearbody',move:'shadowball'})],[
  fixture(g.id,1,{ability:'innerfocus',move:guard}),fixture('blastoise',2,{ability:'torrent'})],[3,3,null,null]);
}
console.log(JSON.stringify({status:'PASS',deterministicTurnCases:turns.length,turns,officialGameVerified:false}));

const reserveCases=[];
function compareReserve(name,own,rival,ownBench,rivalBench,actions,choices,pivot=false){
 const native=initializeBoard(own.map(x=>x.member),rival.map(x=>x.member),null,null,{ownReserve:ownBench.map(x=>x.member),rivalReserve:rivalBench.map(x=>x.member)});
 const b=new Battle({formatid:FORMAT,seed:'1,2,3,4',strictChoices:true,
  p1:{name:'A',team:[...own,...ownBench].map(x=>x.set)},p2:{name:'B',team:[...rival,...rivalBench].map(x=>x.set)}});
 try{
  if(b.requestState==='teampreview')b.makeChoices('team 1234','team 1234');
  b.randomChance=(n,d)=>n>=d;b.randomizer=damage=>Math.floor(damage*92/100);
  const actual=simulateTurn(native,actions,createDamageOracle(),{rollMode:'mid'});
  b.makeChoices(...choices);
  if(pivot){assert.equal(b.requestState,'switch',name+' pivot request');b.makeChoices('switch 3','');}
  for(const [side,ps] of [['ours',b.p1],['rival',b.p2]]){
   for(const p of ps.active){
    const a=actual.actors.find(x=>x.side===side&&x.name===p.name);assert.ok(a,name+' actor '+p.name);
    assert.equal(a.hp,p.hp,name+' HP '+p.name);
    for(const k of keys.slice(1))assert.equal(a.stages[k],p.boosts[k.toLowerCase()],name+' '+k+' '+p.name);
   }
   for(const p of ps.pokemon.filter(p=>!p.isActive)){
    const a=actual.reserves.find(x=>x.side===side&&x.name===p.name);assert.ok(a,name+' reserve '+p.name);
    assert.equal(a.hp,p.hp,name+' reserve HP '+p.name);
   }
  }
  reserveCases.push({name,active:actual.actors.map(a=>a.name),hp:actual.actors.map(a=>a.hp)});
 }finally{b.destroy();}
}
const ownBench=[fixture('rillaboom',3,{ability:'grassysurge',item:'Grassy Seed',move:'fakeout'}),fixture('lucario',4,{ability:'innerfocus'})];
const rivalBench=[fixture('arbok',3,{ability:'intimidate'}),fixture('pidgeot',4,{ability:'keeneye'})];
const protect=(actor)=>({actor,move:'protect',kind:'protect',target:null});
const attack=(actor,move,target,replacement)=>({actor,move,kind:'damage',target,replacement});
const rival=[fixture('blastoise',1,{ability:'torrent',move:'waterpulse'}),fixture('charizard',2,{ability:'blaze'})];
const fast=fixture('dragapult',1,{ability:'clearbody',move:'uturn'}),partner=fixture('venusaur',2,{ability:'overgrow'});
compareReserve('hard switch redirects attack into new slot',[fast,partner],rival,ownBench,rivalBench,
 [{actor:'o1',kind:'switch',replacement:'o3'},protect('o2'),attack('r1','waterpulse','o1'),protect('r2')],
 ['switch 3, move protect','move waterpulse 1, move protect']);
compareReserve('U-turn replaces before slower attack',[fast,partner],rival,ownBench,rivalBench,
 [attack('o1','uturn','r1','o3'),protect('o2'),attack('r1','waterpulse','o1'),protect('r2')],
 ['move uturn 1, move protect','move waterpulse 1, move protect'],true);
const slow=fixture('incineroar',1,{ability:'intimidate',move:'partingshot'});
compareReserve('Parting Shot changes stages and exits',[slow,partner],rival,ownBench,rivalBench,
 [attack('o1','partingshot','r1','o3'),protect('o2'),attack('r1','waterpulse','o1'),protect('r2')],
 ['move partingshot 1, move protect','move waterpulse 1, move protect'],true);
const electric=fixture('regieleki',1,{ability:'transistor',move:'voltswitch'});
compareReserve('Volt Switch replaces before slower attack',[electric,partner],rival,ownBench,rivalBench,
 [attack('o1','voltswitch','r1','o3'),protect('o2'),attack('r1','waterpulse','o1'),protect('r2')],
 ['move voltswitch 1, move protect','move waterpulse 1, move protect'],true);
const ground=[fixture('garchomp',1,{ability:'roughskin',move:'swordsdance'}),fixture('charizard',2,{ability:'blaze'})];
compareReserve('Volt Switch immunity prevents exit',[electric,partner],ground,ownBench,rivalBench,
 [attack('o1','voltswitch','r1','o3'),protect('o2'),attack('r1','swordsdance'),protect('r2')],
 ['move voltswitch 1, move protect','move swordsdance, move protect']);
const water=fixture('blastoise',1,{ability:'torrent',move:'flipturn',nature:'Jolly'});
compareReserve('Flip Turn resolves replacement',[water,partner],rival,ownBench,rivalBench,
 [attack('o1','flipturn','r1','o3'),protect('o2'),attack('r1','waterpulse','o1'),protect('r2')],
 ['move flipturn 1, move protect','move waterpulse 1, move protect'],true);
const blocked=[fixture('dragapult',1,{ability:'clearbody',move:'shadowball'}),fixture('charizard',2,{ability:'blaze'})];
compareReserve('Parting Shot blocked by Clear Body',[slow,partner],blocked,ownBench,rivalBench,
 [attack('o1','partingshot','r1','o3'),protect('o2'),attack('r1','shadowball','o1'),protect('r2')],
 ['move partingshot 1, move protect','move shadowball 1, move protect']);
console.log(JSON.stringify({status:'PASS',reserveTurnCases:reserveCases.length,reserveCases,officialGameVerified:false}));

const beforeMissCases=turns.length;
compareTurn('Draco Meteor miss prevents damage and self drop',[
 fixture('dragapult',1,{ability:'clearbody',move:'dracometeor'}),fixture('lucario',2,{ability:'innerfocus',move:'swordsdance'})],[
 fixture('blastoise',1,{ability:'torrent',move:'waterpulse'}),fixture('charizard',2,{ability:'blaze'})],[2,null,0,null],['o1|single']);
console.log(JSON.stringify({status:'PASS',accuracyMissCases:turns.length-beforeMissCases,officialGameVerified:false}));

const guardBefore=turns.length;
const guardUser=catalog.species.find(s=>!s.nonstandard&&!s.sourceBanned&&s.learnset.includes('wideguard')&&s.abilities.includes('innerfocus'));
assert.ok(guardUser);
compareTurn('Wide Guard denies Earthquake without Feint',[
 fixture(guardUser.id,1,{ability:'innerfocus',move:'wideguard'}),fixture('blastoise',2,{ability:'torrent',move:'protect'})],[
 fixture('garchomp',1,{ability:'roughskin',move:'earthquake'}),fixture('charizard',2,{ability:'blaze'})],[null,null,null,null]);
const quickUser=catalog.species.find(s=>!s.nonstandard&&!s.sourceBanned&&s.learnset.includes('quickguard')&&s.abilities.includes('innerfocus'));
assert.ok(quickUser);
compareTurn('Quick Guard denies opposing Fake Out',[
 fixture(quickUser.id,1,{ability:'innerfocus',move:'quickguard',nature:'Jolly'}),fixture('pidgeot',2,{ability:'keeneye',move:'tailwind'})],[
 fixture('blastoise',1,{ability:'torrent',move:'fakeout',sp:{HP:32,Atk:32,Def:2,SpA:0,SpD:0,Spe:0}}),fixture('charizard',2,{ability:'blaze'})],[null,null,1,null]);
console.log(JSON.stringify({status:'PASS',guardControls:turns.length-guardBefore,officialGameVerified:false}));
