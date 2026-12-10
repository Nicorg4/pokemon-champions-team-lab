// Native local catalogue source from an explicitly pinned, trusted upstream checkout.
// Does not execute the legacy HTML or consume private battle history.
// The upstream code is MIT; do not redistribute generated game data without review.
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

export const REVISION='dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24';
export const FORMAT='gen9championsvgc2026regmd';
export const UPSTREAM='https://github.com/smogon/pokemon-showdown';
const BLOBS={
 'LICENSE':'118e1fe24a70c2c458983920662d53aa431bacfb',
 'config/formats.ts':'4bc6c75b4363c2b953d14f71043c5d8d62e3e71a',
 'data/pokedex.ts':'1bc65480258bab3ac42c02fde1a487feebc44dc0',
 'data/moves.ts':'dbcab2f1ef6d02bee371d669c858410693e734dd',
 'data/items.ts':'732304ba0e92dd2f6a9d88ec6fb6492bf9cb0491',
 'data/abilities.ts':'cb10a380cde63579518861cc617318ca3db8e294',
 'data/mods/champions/formats-data.ts':'9156ec4fcac6e6237a1fb16d2e83931e72639796',
 'data/mods/champions/learnsets.ts':'2e3d32a85f40862da2d0afeac7b0be7b7e8cc0bc',
 'data/mods/champions/moves.ts':'51c0f519a44c73a44828a8817bc41bcfadaa58f1',
 'data/mods/champions/items.ts':'b3bdbfa188c3758ce73d5869b30631ce7b1de185',
 'data/mods/champions/abilities.ts':'4ae559e5dbb2f6b75b1eb48020341714f7f608de',
 'data/mods/champions/scripts.ts':'dde6659d3d8bde68d5c92935bbf3828a283e3c4b'
};
const stats=['hp','atk','def','spa','spd','spe'];
const sp=['HP','Atk','Def','SpA','SpD','Spe'];
const sha=(raw,algorithm='sha256')=>createHash(algorithm).update(raw).digest('hex');
const gitBlob=raw=>sha(Buffer.concat([Buffer.from('blob '+raw.length+'\0'),raw]),'sha1');
const id=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const list=x=>x==null?[]:Array.isArray(x)?[...x]:[x];
const order=xs=>[...xs].sort((a,b)=>a.id.localeCompare(b.id,'en'));
const numeric=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const text=x=>typeof x==='string'&&x.trim()&&x.length<=100;

export function verifyCheckout(directory){
 const root=realpathSync(directory);
 const git=args=>execFileSync('git',['-C',root,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024}).trim();
 if(git(['rev-parse','HEAD'])!==REVISION)throw Error('Unexpected Showdown revision');
 if(git(['status','--porcelain','--untracked-files=no']))throw Error('Tracked upstream source is not clean');
 for(const [path,expected] of Object.entries(BLOBS))
  if(gitBlob(readFileSync(resolve(root,path)))!==expected)throw Error('Unexpected upstream source blob: '+path);
 return root;
}

export function openSource(directory){
 const root=verifyCheckout(directory);
 // The caller must build this trusted checkout locally; this is not a
 // security sandbox or proof that arbitrary existing dist files are safe.
 const require=createRequire(resolve(root,'package.json'));
 const {Dex}=require(resolve(root,'dist/sim/dex.js'));
 const {TeamValidator}=require(resolve(root,'dist/sim/team-validator.js'));
 const format=Dex.formats.get(FORMAT);
 if(!format.exists||format.mod!=='champions'||format.gameType!=='doubles')throw Error('Expected pinned Champions doubles format');
 const dex=Dex.forFormat(format),rules=dex.formats.getRuleTable(format);
 return {dex,rules,validator:TeamValidator.get(format),
  provenance:{repository:UPSTREAM,revision:REVISION,format:FORMAT,formatName:format.name,mod:format.mod,
   sourceBlobs:{...BLOBS},license:'MIT',licenseNotice:readFileSync(resolve(root,'LICENSE'),'utf8'),
   compiledDexSha256:sha(readFileSync(resolve(root,'dist/sim/dex.js'))),
   compiledValidatorSha256:sha(readFileSync(resolve(root,'dist/sim/team-validator.js'))),
   nodeVersion:process.version,officialLegality:'unknown'}};
}

// Conservative base-power scenario gate, not full effect coverage.
function damagePrefill(m){
 const reasons=[];
 if(!['Physical','Special'].includes(m.category)||!numeric(m.basePower,1,1000))reasons.push('not-ordinary-power');
 if(m.basePowerCallback||m.damageCallback||m.damage!==undefined||m.multihit||m.ohko)reasons.push('variable-fixed-or-multihit');
 if(m.overrideOffensivePokemon||m.overrideOffensiveStat||m.overrideDefensivePokemon||m.overrideDefensiveStat||
    m.ignoreNegativeOffensive||m.ignorePositiveDefensive||m.ignoreOffensive||m.ignoreDefensive||
    m.ignoreImmunity||m.ignoreAbility||m.forceSTAB||m.spreadModifier!==undefined||m.critModifier!==undefined||m.willCrit!==undefined)
   reasons.push('special-stat-or-damage-rules');
 if(['onBasePower','onModifyMove','onModifyType','onModifyDamage','onEffectiveness','onTryHit','onTry','onDamage','onTryImmunity'].some(k=>typeof m[k]==='function'))
   reasons.push('conditional-move-hook');
 if(!['normal','adjacentFoe','any','allAdjacentFoes','allAdjacent'].includes(m.target))reasons.push('unsupported-target');
 return {eligible:reasons.length===0,reasons};
}
// Data-only projection of simple effect descriptors. Callbacks remain an
// explicit limitation; never serialize or execute them in the native app.
function nativeEffect(m){
 const effect=x=>x?{boosts:{...(x.boosts||{})},status:x.status||null,volatile:x.volatileStatus||null,
   unsupported:!!(x.onHit||x.sideCondition||x.slotCondition||x.pseudoWeather||x.terrain||x.weather||x.heal),
   ...(x.self?{self:effect(x.self)}:{})}:null;
 return {boosts:{...(m.boosts||{})},self:effect(m.self),selfBoost:effect(m.selfBoost),
   secondaries:(m.secondaries||[]).map(s=>({...effect(s),chance:s.chance??100})),
   recoil:m.recoil||null,drain:m.drain||null,heal:m.heal||null,status:m.status||null,
   volatile:m.volatileStatus||null,pivot:!!m.selfSwitch,forceSwitch:!!m.forceSwitch,
   selfdestruct:!!m.selfdestruct,breaksProtect:!!m.breaksProtect,willCrit:m.willCrit===true,
   unsupported:!!(m.hasCrashDamage||m.callsMove||m.stealsBoosts||m.smartTarget||m.tracksTarget||
     m.mindBlownRecoil||m.chloroblastRecoil||m.struggleRecoil||m.noDamageVariance||
     m.flags?.charge||m.flags?.recharge||m.flags?.futuremove||
     m.sideCondition||m.slotCondition||m.pseudoWeather||m.terrain||m.weather),
   hooks:Object.keys(m).filter(k=>/^(on[A-Z]|beforeMoveCallback|beforeTurnCallback|priorityChargeCallback)/.test(k)&&typeof m[k]==='function').sort()};
}
function availability(row,rules,kind){
 return {nonstandard:row.isNonstandard||null,explicitBan:rules.isBanned(kind+':'+row.id)};
}

export function projectCatalog(source){
 const {dex,rules,provenance}=source;
 const species=order(dex.species.all().filter(s=>s.exists&&s.num>0&&!s.isCosmeticForme&&
  stats.every(k=>numeric(s.baseStats[k],1,255))).map(s=>{
  const sourceBanned=rules.isBannedSpecies(s,dex.species.get(s.baseSpecies));
  let learnset=null,learnsetSources=[],learnsetStatus='not-projected';
  if(!s.isNonstandard&&!sourceBanned){
   try{
    const sets=dex.species.getFullLearnset(s.id);
    learnsetSources=[...new Set(sets.map(x=>x.species.id))].sort();
    learnset=[...new Set(sets.flatMap(x=>Object.keys(x.learnset)))].filter(m=>dex.moves.get(m).exists).sort();
    learnsetStatus=learnset.length?'source-move-pool':'missing';
   }catch{learnsetStatus='missing';}
  }
  return {id:s.id,name:s.name,num:s.num,baseId:id(s.baseSpecies),form:s.forme||null,baseForm:s.baseForme||null,
   baseStats:Object.fromEntries(stats.map((k,i)=>[sp[i],s.baseStats[k]])),types:[...s.types],abilities:[...new Set(Object.values(s.abilities).map(id))],
   weightkg:s.weightkg,nonstandard:s.isNonstandard||null,sourceBanned,
   battleOnly:list(s.battleOnly).map(id),mega:!!s.isMega,changesFrom:s.changesFrom?id(s.changesFrom):null,
   requiredItems:list(s.requiredItems).map(id),learnset,learnsetSources,learnsetStatus};
 }));
 // Upstream can return typed aliases with the same canonical ID (e.g. Hidden Power).
 // Project the canonical lookup once; do not silently choose a variant by array order.
 const moveIds=[...new Set(dex.moves.all().filter(m=>m.exists&&m.num>0).map(m=>m.id))];
 const moves=order(moveIds.map(k=>dex.moves.get(k)).map(m=>({id:m.id,name:m.name,
  type:m.type,category:m.category,power:m.basePower,accuracy:m.accuracy,priority:m.priority,target:m.target,
  flags:Object.keys(m.flags||{}).filter(k=>m.flags[k]).sort(),
  variablePower:!!m.basePowerCallback,fixedDamage:!!m.damageCallback||m.damage!==undefined,multihit:!!m.multihit,damagePrefill:damagePrefill(m),nativeEffect:nativeEffect(m),
  ...availability(m,rules,'move')})));
 const items=order(dex.items.all().filter(x=>x.exists&&x.num>0).map(x=>({id:x.id,name:x.name,
  megaStone:Object.fromEntries(Object.entries(x.megaStone||{}).map(([a,b])=>[id(a),id(b)])),...availability(x,rules,'item')})));
 const abilities=order(dex.abilities.all().filter(x=>x.exists&&x.num>0).map(x=>({id:x.id,name:x.name,...availability(x,rules,'ability')})));
 const validSpecies=species.filter(s=>!s.nonstandard&&!s.sourceBanned);
 return {format:'team-lab-showdown-catalog-v1',provenance,
  disclaimer:'Secondary simulator facts and move pools, not official legality or implemented effects. No usage priors.',
  counts:{species:species.length,sourceUnflagged:validSpecies.length,sourceSelectable:validSpecies.filter(s=>!s.battleOnly.length).length,
   sourceWithMovePool:validSpecies.filter(s=>s.learnsetStatus==='source-move-pool').length,moves:moves.length,items:items.length,abilities:abilities.length},
  species,moves,items,abilities};
}

export function validateDraft(source,draft){
 const {dex,validator}=source;
 if(!draft||!text(draft.name)||!Array.isArray(draft.members)||draft.members.length!==6)throw Error('Expected named six-member draft');
 const errors=[],sets=[],builds=[],seen=new Set(),held=new Set();
 for(const [i,m] of draft.members.entries()){
  const label='Slot '+(i+1)+': ';
  if(!m||!text(m.name)||!text(m.ability)||!text(m.nature)||typeof m.item!=='string'||m.item.length>100||
    typeof m.megaForm!=='string'||typeof m.megaAbility!=='string'||m.megaForm.length>100||m.megaAbility.length>100||
    !m.points||Object.keys(m.points).length!==6||sp.some(k=>!numeric(m.points[k],0,32))||
    sp.reduce((n,k)=>n+m.points[k],0)>66||!Array.isArray(m.moves)||m.moves.length!==4||m.moves.some(n=>!text(n))){
   errors.push(label+'invalid build shape or Stat Point budget');continue;
  }
  const species=dex.species.get(m.name),ability=dex.abilities.get(m.ability),nature=dex.natures.get(m.nature),
   item=dex.items.get(m.item),moves=m.moves.map(n=>dex.moves.get(n));
  if(!species.exists||species.num<=0||species.battleOnly){errors.push(label+'unknown or battle-only base identity');continue;}
  if(seen.has(species.num))errors.push(label+'duplicate National Dex species');
  seen.add(species.num);
  if(!ability.exists||!Object.values(species.abilities).some(x=>id(x)===ability.id))errors.push(label+'ability does not match source species');
  if(!nature.exists)errors.push(label+'unknown nature');
  if(m.item.trim()&&!item.exists)errors.push(label+'unknown item');
  if(item.id){if(held.has(item.id))errors.push(label+'duplicate held item');held.add(item.id);}
  if(moves.some(x=>!x.exists)||new Set(moves.map(x=>x.id)).size!==4)errors.push(label+'unknown or duplicate move');
  if(m.megaForm||m.megaAbility){
   const form=dex.species.get(m.megaForm),megaAbility=dex.abilities.get(m.megaAbility);
   const mapped=Object.entries(item.megaStone||{}).some(([a,b])=>id(a)===species.id&&id(b)===form.id);
   if(!form.exists||!form.isMega||form.num!==species.num||!mapped||!megaAbility.exists||
     !Object.values(form.abilities).some(x=>id(x)===megaAbility.id))errors.push(label+'invalid explicit Mega form, stone or ability');
  }else if(item.megaStone)errors.push(label+'explicit Mega form and ability required');
  sets.push({name:species.name,species:species.name,ability:ability.name,item:item.name,nature:nature.name,
   moves:moves.map(x=>x.name),level:50,evs:Object.fromEntries(stats.map((k,j)=>[k,m.points[sp[j]]])),ivs:Object.fromEntries(stats.map(k=>[k,31]))});
  builds.push({species:species.id,num:species.num,item:item.id,ability:ability.id,moves:moves.map(x=>x.id)});
 }
 // TeamValidator may mutate sets; the caller's draft and audit identities
 // stay detached. No normalized set is silently written back into user data.
 const upstreamErrors=errors.length?[]:(validator.validateTeam(sets)||[]);
 return {sourceValidation:errors.length||upstreamErrors.length?'fail':'pass',officialLegality:'unknown',
  simulationCoverage:'unknown',regulationSource:FORMAT,revision:REVISION,errors:[...errors,...upstreamErrors],builds};
}

function privateWrite(path,body){
 const target=resolve(path);
 if(!target.split(sep).includes('private')||!target.endsWith('.json'))throw Error('Output must be a new JSON path under private/');
 mkdirSync(dirname(target),{recursive:true,mode:0o700});
 const raw=Buffer.from(JSON.stringify(body,null,2)+'\n');
 writeFileSync(target,raw,{flag:'wx',mode:0o600});
 return sha(raw);
}
export function main(args=process.argv.slice(2)){
 const [command,checkout,value]=args;
 if(args.length!==3||!['catalog','validate'].includes(command))throw Error('Usage: showdown-source.mjs catalog|validate CHECKOUT OUTPUT_OR_DRAFT_JSON');
 const source=openSource(checkout);
 if(command==='catalog'){
  const catalog=projectCatalog(source),sha256=privateWrite(value,catalog);
  console.log(JSON.stringify({status:'PASS',sha256,counts:catalog.counts,officialLegality:'unknown',revision:REVISION}));
 }else{
  const result=validateDraft(source,JSON.parse(readFileSync(value,'utf8')));
  console.log(JSON.stringify(result));if(result.sourceValidation!=='pass')process.exitCode=2;
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
