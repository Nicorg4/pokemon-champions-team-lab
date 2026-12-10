"""Pinned M-D partial data projection. Facts and runtime coverage stay separate."""
import hashlib
import json
import re
from pathlib import Path
from build_node_bundle import verify_bundle
from generate_opponent_analysis import replace_once

SOURCE = 'smogon/pokemon-showdown@dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24'
OFFICIAL_ITEMS = 'https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/en/item.html'
VERSION = 'MD-2026-12-02-PS-dd7a835-candidate2'
BASE_REF = 'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'
# SHA-256 of transferred projections, not a signature or an official legality certificate.
HASHES = {
    'battle-only.txt':'6aeaf0e46c52712f795aade4c0424b2f280311b65f035b0ed2353e14fc92ec8e',
    'identity.txt':'e3a2edd3095baf5d70d5ee2a70d9c1cd0188c16060d9c458ef3fc997a60b5ad6',
    'items-official.txt':'a48976450d48a8fa98a2a22979e9d9671af84fe1a9816d1c78939ae794db3654',
    'learnsets.txt':'ab19cf324d9d6bf4919edaa6804c62d55e2bb3fba2efe6da77fa32510bfe0682',
    'mega.txt':'5be01ac9a1546f91f79016ca9d87bad2219e4ab6c852408351886c3b2688f79d',
    'moves.txt':'a58fe6ba520261612f806bcbb3b96fe309d5a57f04faee5a91fd87b255053b3a',
    'species.txt':'58295200d76e9a1eea560e870d123eff14ed94a4c7ca4ae64cf60af9ed54febd',
}
# Explicit identity translations, not strategic rules. Unmatched forms stay unknown.
ALIASES = dict(zip(
    'taurospaldeacombatbreed taurospaldeablazebreed taurospaldeaaquabreed greninjabattlebond pyroarmale meowsticmale meowsticmalemega meowsticfemalemega aegislashshield gourgeistaverage lycanrocmidday mimikyudisguised toxtricityamped indeedeemale indeedeefemale morpekofullbelly basculegionmale basculegionfemale mausholdfamilyoffour squawkabillygreenplumage squawkabillyblueplumage squawkabillyyellowplumage squawkabillywhiteplumage palafinzero tatsugiricurly'.split(),
    'taurospaldeacombat taurospaldeablaze taurospaldeaaqua greninjabond pyroar meowstic meowsticmmega meowsticfmega aegislash gourgeist lycanroc mimikyu toxtricity indeedee indeedeef morpeko basculegion basculegionf maushold squawkabilly squawkabillyblue squawkabillyyellow squawkabillywhite palafin tatsugiri'.split(), strict=True))
ALIASES['meowsticfemale']='meowsticf'
# Additional National Dex identity relationships; do not imply format eligibility.
NUMBER_ONLY = {'meowsticfemale':678,'mimikyubusted':778,'mimikyutotemdisguised':778,'mimikyutotembusted':778,'morpekohangry':877,'mausholdfamilyofthree':925,'palafinhero':964,'greninjaash':658}
BATTLE_ONLY = {'mimikyubusted','mimikyutotembusted','morpekohangry','palafinhero','greninjaash'}
# New data-only effects remain deliberately inactive in this candidate.
UNSUPPORTED_MOVES = ('Conversion','Conversion 2','Crush Grip','Doodle','Dragon Energy','Luster Purge','Magma Storm','Mist Ball','Order Up','Thunder Cage')
UNSUPPORTED_ABILITIES = ('Battle Bond','Color Change','Commander','Costar','Download',"Dragon's Maw",'Slow Start','Special Order','Toxic Boost','Transistor','Water Compaction')
UNSUPPORTED_ITEMS = ('Adrenaline Orb','Flame Orb','Mirror Herb','Toxic Orb','Weakness Policy')
OFFICIAL_ADDITIONS = {'Psych Up': 'Alakazam|Starmie|Mr. Mime|Mawile|Altaria|Castform|Absol|Roserade|Weavile|Rotom|Rotom Heat|Rotom Wash|Rotom Frost|Rotom Fan|Rotom Mow|Liepard|Musharna|Audino|Cofagrigus|Slurpuff|Drampa|Annihilape'.split('|'), 'Slack Off':['Emboar'], 'Roost':['Beedrill','Hydreigon'], 'Tailwind':['Emolga'], 'Wonder Room':['Umbreon'], 'Play Rough':'Vaporeon Jolteon Flareon Espeon Umbreon Leafeon Glaceon'.split()}


def to_id(value):
    return re.sub('[^a-z0-9]', '', value.lower())


def read_projection(path):
    path = Path(path); parts = {}
    for file, sha in HASHES.items():
        raw = (path/file).read_bytes()
        if hashlib.sha256(raw).hexdigest() != sha:raise ValueError('Unrecognized M-D projection: '+file)
        parts[file] = raw.decode().rstrip('\n')
    moves = parts['moves.txt'].split('|');learnsets = {};species = {};numbers = {};mega = {};battle = {}
    for line in parts['learnsets.txt'].splitlines():
        key,encoded=line.split('|'); ids=[int(encoded[i:i+2],36) for i in range(0,len(encoded),2)]
        if key in learnsets or len(encoded)%2 or len(ids)!=len(set(ids)) or any(i>=len(moves) for i in ids):raise ValueError('Malformed learnset')
        learnsets[key]=[moves[i] for i in ids]
    for line in parts['identity.txt'].splitlines():
        n,ids=line.split('|')
        for key in ids.split():
            if key in numbers:raise ValueError('Duplicate source identity')
            numbers[key]=int(n)
    for line in parts['species.txt'].splitlines():
        key,name,n,stats,types,abilities,weight,learnset,item=line.split('|')
        stats=list(map(int,stats.split(',')))
        if key in species or len(stats)!=6 or any(not 1<=v<=255 for v in stats) or numbers.get(key)!=int(n) or learnset not in learnsets:raise ValueError('Malformed species projection')
        species[key]={'name':name,'num':int(n),'stats':stats,'types':types.split(','),'abilities':abilities.split(','),'weightkg':float(weight),'learnset':learnset,'requiredItem':item}
    for line in parts['mega.txt'].splitlines():
        key,base,item=line.split('|')
        if key in mega or key not in numbers or (base in numbers and numbers[key]!=numbers[base]):raise ValueError('Malformed Mega projection')
        mega[key]={'base':base,'item':item}
    for line in parts['battle-only.txt'].splitlines():
        key,base=line.split('|');battle[key]=base
    items=parts['items-official.txt'].splitlines()
    if (len(moves),len(learnsets),sum(map(len,learnsets.values())),len(species),len(numbers),len(mega),len(items))!=(364,36,2029,32,381,88,178) or len(set(map(to_id,items)))!=178:raise ValueError('Unexpected projection counts')
    return {'species':species,'learnsets':learnsets,'numbers':numbers,'mega':mega,'battleOnly':battle,'items':items}


def compile_data(bundle, path):
    bundle=verify_bundle(bundle)
    if bundle['referenceSha256']!=BASE_REF:raise ValueError('M-D candidate requires the exact GK-01 reference')
    source=read_projection(path);kernel=bundle['kernel']
    db=json.loads(re.search(r'const POKEMON_DB=(\[.*?\]);\n',kernel).group(1))
    identity={};by_source={}
    for row in db:
        key=to_id(row['id']);sid=ALIASES.get(key,key)
        n=source['numbers'].get(sid,NUMBER_ONLY.get(key))
        if n is None:continue
        # Known number without source availability is not a positive eligibility claim.
        identity[row['id']]={'sourceId':sid,'num':n,'secondaryPresent':sid in source['numbers'],'battleOnly':sid in source['battleOnly'] or key in BATTLE_ONLY or sid in source['mega']}
        if sid in source['numbers']:
            if sid in by_source:raise ValueError('Ambiguous source identity: '+sid)
            by_source[sid]=row
    species={};learnsets={}
    for sid,r in source['species'].items():
        row=by_source.get(sid)
        if not row:raise ValueError('Missing M-D engine identity: '+sid)
        if [row['t1']]+([row['t2']] if row['t2']!='None' else [])!=r['types']:raise ValueError('Type mismatch: '+sid)
        species[row['name']]={k:r[k] for k in ('stats','types','abilities','weightkg')}
        learnsets[row['name']]={'moves':source['learnsets'][r['learnset']], 'inheritedFrom':r['learnset'] if r['learnset']!=sid else None}
    for sid,moves in source['learnsets'].items():
        if sid in source['species'] or sid=='greninja':continue
        row=by_source.get(sid)
        if not row:raise ValueError('Missing learnset engine identity: '+sid)
        learnsets[row['name']]={'moves':moves,'inheritedFrom':None}
    return {'identity':identity,'species':species,'learnsets':learnsets,'mega':source['mega'],'items':source['items'],'officialAdditions':OFFICIAL_ADDITIONS,'unsupported':{'moves':UNSUPPORTED_MOVES,'abilities':UNSUPPORTED_ABILITIES,'items':UNSUPPORTED_ITEMS},'source':SOURCE,'version':VERSION}


# Appended only inside the trusted compatibility kernel, before state migration.
INSTALL_DATA = r'''
const mdCandidateData=__MD_DATA__;
for(const [name,facts] of Object.entries(mdCandidateData.species)){
 const key=normalizePokemonName(name),value={...facts,source:mdCandidateData.source};
 GAME_SPECIES_KNOWLEDGE[key]=value;RIVAL_SPECIES_CANONICAL[key]={...value};
}
for(const [name,facts] of Object.entries(mdCandidateData.learnsets)){
 const key=normalizePokemonName(name);RIVAL_LEGAL_MOVESETS[key]={moves:[...facts.moves],source:mdCandidateData.source+(facts.inheritedFrom?' · inherited candidate':' · direct candidate')};
}
for(const [move,names] of Object.entries(mdCandidateData.officialAdditions))for(const name of names){
 const key=normalizePokemonName(name),prior=RIVAL_LEGAL_MOVESETS[key];if(!prior?.moves?.length)throw Error('Missing base learnset for official addition: '+name);
 if(!prior.moves.includes(move))RIVAL_LEGAL_MOVESETS[key]={...prior,moves:[...prior.moves,move],source:prior.source+' + official balance 2026-12-02'};
}
const mdId=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const mdIdentity=name=>mdCandidateData.identity[findPokemonByName(name)?.id]||null;
const mdItems=new Set(mdCandidateData.items.map(mdId));
const mdMegaStoneNames=new Set(Object.values(mdCandidateData.mega).map(x=>mdId(x.item)));
for(const [form,rule] of Object.entries(mdCandidateData.mega)){
 if(!mdItems.has(mdId(rule.item)))continue; // do not infer equivalence across conflicting sources
 if(!itemKnowledge(rule.item)&&Object.keys(mdCandidateData.species).some(n=>mdIdentity(n)?.sourceId===form)){
   const base=Object.entries(mdCandidateData.identity).find(([,r])=>r.sourceId===rule.base)?.[0];
   const name=POKEMON_DB.find(p=>p.id===base)?.name||rule.base;
   ITEM_KNOWLEDGE[rule.item]={tags:['mega-stone'],text:'Enables '+name+' to Mega Evolve.'};OPPONENT_ITEM_ALIASES[normalizePokemonName(rule.item)]=rule.item;
 }
}
// Explicitly mapped Mega Stones take precedence over legacy natural-language inference.
const mdPriorBuildAudit=vBuildAudit;
vBuildAudit=function(mon){
 const result=mdPriorBuildAudit(mon),base=mdIdentity(mon.baseSpecies||baseSpeciesNameForMember(mon)),form=mon.isMega?mdIdentity(inferMegaFormForMember(mon)):null,rule=mdCandidateData.mega[form?.sourceId];
 if(rule&&base?.sourceId===rule.base&&mdId(rule.item)===mdId(mon.item)&&mdItems.has(mdId(mon.item)))result.issues=result.issues.filter(x=>x.text!=='Mega Stone belongs to another species');
 result.ready=!result.issues.some(x=>x.severity==='error');return result;
};
function mdRules(members){
 const errors=[],unknown=[],coverage=[],seen=new Set();
 const unsupported=(kind,value)=>mdCandidateData.unsupported[kind].some(x=>mdId(x)===mdId(value));
 for(const [i,m] of members.entries()){
  const label='Slot '+(i+1)+': ',b=mdIdentity(m.name),f=m.megaForm?mdIdentity(m.megaForm):null;
  if(b){if(seen.has(b.num))errors.push(label+'Duplicate National Dex species #'+b.num);seen.add(b.num);if(b.battleOnly)errors.push(label+'Battle-only form cannot be entered as base');if(!b.secondaryPresent)unknown.push(label+'Form availability unverified');}
  else unknown.push(label+'Species availability and National Dex identity unverified');
  if(m.item&&!mdItems.has(mdId(m.item)))errors.push(label+'Held item absent from official M-D list');
  if(m.megaForm){const rule=mdCandidateData.mega[f?.sourceId];if(!rule)unknown.push(label+'Mega mapping unavailable');else if(!mdItems.has(mdId(rule.item)))unknown.push(label+'Mega Stone source conflict');else if((b&&rule.base!==b.sourceId)||mdId(rule.item)!==mdId(m.item))errors.push(label+'Mega form / base / stone mismatch');else if(!b)unknown.push(label+'Mega base identity unverified');}
  else if(mdMegaStoneNames.has(mdId(m.item)))errors.push(label+'Mega Stone requires matching form');
  for(const ability of [m.ability,m.megaAbility].filter(Boolean))if(unsupported('abilities',ability))coverage.push(label+ability+' effect not implemented in candidate');
  for(const move of m.moves||[])if(unsupported('moves',move))coverage.push(label+move+' mechanics not activated');
  if(unsupported('items',m.item))coverage.push(label+m.item+' effect not implemented in candidate');
 }
 return {errors,unknown,coverage,officialLegality:'unknown',itemList:'official-M-D',speciesSource:'secondary-static',rulesReady:errors.length===0};
}
'''


def patch_kernel(bundle,path,kernel=None):
    data=compile_data(bundle,path)
    # No user-supplied executable source. Kernel argument is internal transformed trusted code.
    source=bundle['kernel'] if kernel is None else kernel
    source=replace_once(source,"const GAME_KNOWLEDGE_VERSION='MC-2026-09-11+balance-2026-12-02-partial';",'const GAME_KNOWLEDGE_VERSION='+json.dumps(VERSION)+';')
    return source+'\n'+replace_once(INSTALL_DATA,'__MD_DATA__',json.dumps(data,ensure_ascii=True,separators=(',',':')))+'\n'
