// Declarative move/ability/item capabilities. Exact identities are mechanics
// data; decisions never branch on species names. Unsupported != neutral fact.
const statMap={atk:'Atk',def:'Def',spa:'SpA',spd:'SpD',spe:'Spe'};
const convert=x=>Object.fromEntries(Object.entries(x||{}).filter(([k,v])=>statMap[k]&&Number.isInteger(v)).map(([k,v])=>[statMap[k],v]));
const simpleBoosts=x=>!x||Object.keys(x).every(k=>Object.hasOwn(statMap,k));
const CONTROL=Object.freeze({
 protect:{kind:'protect'},detect:{kind:'protect'},tailwind:{kind:'tailwind'},trickroom:{kind:'trickroom'},
 taunt:{kind:'taunt'},helpinghand:{kind:'help'},followme:{kind:'redirect'},ragepowder:{kind:'redirect',powder:true},
 reflect:{kind:'screen',screen:'physical'},lightscreen:{kind:'screen',screen:'special'},
 wideguard:{kind:'wideguard'},quickguard:{kind:'quickguard'},
 swordsdance:{kind:'boost',boosts:{Atk:2}},nastyplot:{kind:'boost',boosts:{SpA:2}},
 calmmind:{kind:'boost',boosts:{SpA:1,SpD:1}},bulkup:{kind:'boost',boosts:{Atk:1,Def:1}},
 dragondance:{kind:'boost',boosts:{Atk:1,Spe:1}},quiverdance:{kind:'boost',boosts:{SpA:1,SpD:1,Spe:1}},
 agility:{kind:'boost',boosts:{Spe:2}},irondefense:{kind:'boost',boosts:{Def:2}},amnesia:{kind:'boost',boosts:{SpD:2}},
 willowoisp:{kind:'status',status:'brn'},thunderwave:{kind:'status',status:'par'},
 recover:{kind:'heal'},roost:{kind:'unsupported'},slackoff:{kind:'heal'},softboiled:{kind:'heal'},
 partingshot:{kind:'unsupported',reason:'pivot-replacement-not-modeled'},
 sunnyday:{kind:'weather',value:'sun'},raindance:{kind:'weather',value:'rain'},
 sandstorm:{kind:'weather',value:'sand'},snowscape:{kind:'weather',value:'snow'},
 grassyterrain:{kind:'terrain',value:'grassy'},psychicterrain:{kind:'terrain',value:'psychic'},
 electricterrain:{kind:'terrain',value:'electric'},mistyterrain:{kind:'terrain',value:'misty'}
});
const SPECIAL=Object.freeze({
 fakeout:{firstOnly:true,flinch:true},firstimpression:{firstOnly:true},
 grassyglide:{terrainPriority:'grassy'},steelroller:{terrainRequired:true,clearTerrain:true},
 feint:{breaksProtect:true}
});
export const WEATHER_ABILITIES=Object.freeze({drought:'sun',drizzle:'rain',sandstream:'sand',snowwarning:'snow'});
export const TERRAIN_ABILITIES=Object.freeze({grassysurge:'grassy',psychicsurge:'psychic',electricsurge:'electric',mistysurge:'misty'});
export const IMMUNE_ABILITIES=Object.freeze({levitate:'Ground',flashfire:'Fire',waterabsorb:'Water',stormdrain:'Water',dryskin:'Water',
 voltabsorb:'Electric',lightningrod:'Electric',motordrive:'Electric',sapsipper:'Grass',eartheater:'Ground'});
export const PRIORITY_BLOCKERS=new Set(['armortail','dazzling','queenlymajesty']);
export const BOOST_BLOCKERS=new Set(['clearbody','whitesmoke','fullmetalbody']);
export const CHOICE_ITEMS=Object.freeze({choiceband:'Atk',choicespecs:'SpA',choicescarf:'Spe'});
export const TYPE_ITEMS=Object.freeze({charcoal:'Fire',mysticwater:'Water',magnet:'Electric',miracleseed:'Grass',nevermeltice:'Ice',
 blackbelt:'Fighting',poisonbarb:'Poison',softsand:'Ground',sharpbeak:'Flying',twistedspoon:'Psychic',silverpowder:'Bug',
 hardstone:'Rock',spelltag:'Ghost',dragonfang:'Dragon',blackglasses:'Dark',metalcoat:'Steel',fairyfeather:'Fairy',silkscarf:'Normal'});
const ABILITIES=new Set([...Object.keys(WEATHER_ABILITIES),...Object.keys(TERRAIN_ABILITIES),...Object.keys(IMMUNE_ABILITIES),
 ...PRIORITY_BLOCKERS,...BOOST_BLOCKERS,'intimidate','costar','download','slowstart','commander','specialorder','innerfocus',
 'oblivious','owntempo','scrappy','hypercutter','defiant','competitive','prankster','adaptability','hugepower','purepower',
 'technician','sharpness','ironfist','strongjaw','toughclaws','megalauncher','unaware','guts','overgrow','blaze','torrent','swarm',
 'swiftswim','chlorophyll','sandrush','slushrush','soundproof','bulletproof','overcoat','infiltrator','sturdy','multiscale','filter','solidrock',
 'friendguard','thickfat','heatproof','furcoat','icescales','magicguard','rockhead','shielddust','bigpecks','pressure','transistor','dragonsmaw']);
const ITEMS=new Set([...Object.keys(CHOICE_ITEMS),...Object.keys(TYPE_ITEMS),'lifeorb','assaultvest','focussash','sitrusberry','leftovers',
 'airballoon','covertcloak','safetygoggles','lightclay','clearamulet','grassyseed','psychicseed','electricseed','mistyseed',
 'blacksludge','rockyhelmet','expertbelt','muscleband','wiseglasses']);
export function abilityCoverage(id){return id==null?'unknown':ABILITIES.has(id)?'partial':'unmodeled';}
export function itemCoverage(id,megaStone=false){return id==null?'none':megaStone||ITEMS.has(id)?'partial':'unmodeled';}
export function moveCapability(m,{reserveMode=false}={}){
 if(!m||typeof m.id!=='string')throw Error('Expected projected move');
 if(reserveMode&&m.id==='partingshot')return {...m,kind:'parting',pivot:true,supported:true};
 const ctrl=CONTROL[m.id];
 if(ctrl)return {...m,...ctrl,supported:ctrl.kind!=='unsupported'};
 if(m.category==='Status')return {...m,kind:'unsupported',supported:false,reason:'status-effect-not-modeled'};
 const e=m.nativeEffect,special=SPECIAL[m.id];
 const pivot=reserveMode&&e?.pivot&&['uturn','voltswitch','flipturn'].includes(m.id);
 if(!e)return {...m,kind:'unsupported',supported:false,reason:'missing-native-effect-metadata'};
 const allowedHooks=special?e.hooks.every(k=>['onDisableMove','onTry','onTryHit','onModifyPriority','onAfterHit','onHit'].includes(k)):e.hooks.length===0;
 if(!['Physical','Special'].includes(m.category)||!Number.isInteger(m.power)||m.power<=0||m.variablePower||m.fixedDamage||m.multihit||
    !['normal','adjacentFoe','any','allAdjacentFoes','allAdjacent'].includes(m.target)||
    (!special&&m.damagePrefill?.eligible!==true)||!allowedHooks||e.unsupported||e.forceSwitch||e.selfdestruct||(e.pivot&&!pivot)||
    !simpleBoosts(e.boosts)||!simpleBoosts(e.self?.boosts)||!simpleBoosts(e.selfBoost?.boosts)||e.self?.unsupported||e.selfBoost?.unsupported||
    e.status||e.volatile||e.heal||e.secondaries.some(s=>s.chance===100&&(s.unsupported||s.self?.unsupported||!simpleBoosts(s.boosts)||!simpleBoosts(s.self?.boosts)||
     (s.status&&!['brn','par','psn','tox'].includes(s.status))||(s.volatile&&s.volatile!=='flinch'))))
  return {...m,kind:'unsupported',supported:false,reason:e.pivot?'pivot-replacement-not-modeled':'special-damage-or-effect-not-modeled'};
 return {...m,kind:'damage',supported:true,...(pivot?{pivot:true}:{}),...special,breaksProtect:!!(special?.breaksProtect||e.breaksProtect),selfBoosts:{...convert(e.self?.boosts),...convert(e.selfBoost?.boosts)},
  targetBoosts:convert(e.boosts),secondary:e.secondaries.filter(s=>s.chance===100).map(s=>({boosts:convert(s.boosts),selfBoosts:convert(s.self?.boosts),status:s.status,flinch:s.volatile==='flinch'})),
  randomSecondary:e.secondaries.some(s=>s.chance!==100),drain:e.drain,recoil:e.recoil,critical:e.willCrit};
}
export function capabilityProfile(member){
 const moves=member.moves.map(moveCapability),supported=moves.filter(m=>m.supported);
 return {id:member.id,name:member.name,physical:supported.filter(m=>m.kind==='damage'&&m.category==='Physical').map(m=>m.id),
 special:supported.filter(m=>m.kind==='damage'&&m.category==='Special').map(m=>m.id),
 control:supported.filter(m=>m.kind!=='damage'||m.firstOnly||m.secondary?.some(s=>Object.keys(s.boosts).length)).map(m=>({id:m.id,kind:m.kind})),
 moves,unsupported:moves.filter(m=>!m.supported).map(m=>({id:m.id,reason:m.reason})),
 abilityCoverage:abilityCoverage(member.ability),itemCoverage:itemCoverage(member.item,!!member.mega)};
}
