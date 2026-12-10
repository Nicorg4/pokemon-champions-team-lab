"""Local catalog-backed builder, immutable revisions, no historical evidence import."""
import json
import os
import re
import tempfile
from pathlib import Path
from uuid import uuid4
from build_node_bundle import verify_bundle
from decision_snapshot import digest
from node_runtime import Worker, WORKER

STATS = ('HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe')
FIELDS = ('name', 'item', 'ability', 'nature', 'megaForm', 'megaAbility', 'points', 'moves')


def validate_request(value):
    if not isinstance(value, dict) or set(value) != {'name', 'members'}:
        raise ValueError('Expected team name and members')
    name = value['name']
    members = value['members']
    if not isinstance(name, str) or not name.strip() or len(name)>80 or not isinstance(members,list) or len(members)!=6:
        raise ValueError('Expected team name and six members')
    for m in members:
        if not isinstance(m,dict) or set(m)!=set(FIELDS):raise ValueError('Unexpected build fields')
        for key in FIELDS[:-2]:
            if not isinstance(m[key],str) or len(m[key])>100 or (key in ('name','ability','nature') and not m[key].strip()):raise ValueError('Invalid build text')
        p=m['points']
        if not isinstance(p,dict) or set(p)!=set(STATS) or any(type(n) is not int or not 0<=n<=32 for n in p.values()) or sum(p.values())>66:
            raise ValueError('Stat Points: integers 0–32, total at most 66')
        moves=m['moves']
        if not isinstance(moves,list) or len(moves)!=4 or any(not isinstance(n,str) or not n.strip() or len(n)>100 for n in moves):raise ValueError('Exactly four moves required')
        if bool(m['megaForm'].strip())!=bool(m['megaAbility'].strip()):raise ValueError('Mega form and ability must be provided together')
    return json.loads(json.dumps(value,allow_nan=False))


CATALOG = r'''()=>{
 const species=POKEMON_DB.filter(p=>!/^Mega\s+/i.test(p.name)).map(p=>p.name);
 const supported=species.filter(n=>{const k=speciesKnowledgeFor(n);return k?.stats&&!k.approximate&&k.abilities?.length});
 return {knowledge:GAME_KNOWLEDGE_VERSION,species,supported,natures:Object.keys(NATURE_EFFECTS),items:Object.keys(ITEM_KNOWLEDGE),moves:[...new Set([...Object.keys(MOVE_KNOWLEDGE),...Object.keys(OWN_MOVE_META)])],legality:'unknown'};
}'''
DETAILS = r'''names=>names.map(name=>{
 const p=findPokemonByName(name);if(!p||/^Mega\s+/i.test(p.name))return {requested:name,found:false};
 const k=speciesKnowledgeFor(p.name),learnset=legalMovesForSpecies(p.name);
 return {requested:name,found:true,name:p.name,types:k?.types||[],source:k?.source||'unknown',exactStats:!!k?.stats&&!k.approximate,abilities:k?.abilities||[],moves:learnset?.moves||[],learnsetSource:learnset?.source||'unknown',megaForms:megaFormsForBase(p.name).map(f=>({name:f.name,abilities:speciesKnowledgeFor(f.name)?.abilities||[]})),legality:'unknown'};
})'''
AUDIT = r'''cfg=>{
 const errors=[],warnings=[],members=[],seen=new Set(),items=new Set(),builds=[];
 const issue=(i,msg)=>errors.push('Slot '+(i+1)+': '+msg);
 for(const [i,raw] of cfg.members.entries()){
  const p=findPokemonByName(raw.name);if(!p||/^Mega\s+/i.test(p.name)){issue(i,'Select a recognized base species');continue;}
  const base=baseSpeciesNameForMember({name:p.name}),id=canonicalOpponentId(base);if(seen.has(id))issue(i,'Duplicate canonical identity');seen.add(id);
  const item=canonicalItemName(raw.item);if(raw.item.trim()&&!item)issue(i,'Unknown held item');if(item){const key=normalizePokemonName(item);if(items.has(key))issue(i,'Duplicate held item');items.add(key);}
  const k=speciesKnowledgeFor(base),ability=(k?.abilities||[]).find(a=>normalizePokemonName(a)===normalizePokemonName(raw.ability));if(!ability)issue(i,'Base ability not verified by local catalog');
  const nature=Object.keys(NATURE_EFFECTS).find(n=>n.toLowerCase()===raw.nature.trim().toLowerCase());if(!nature)issue(i,'Unknown nature');
  const mon=defaultCustomMember(p);Object.assign(mon,{item:item||'',ability:ability||raw.ability,nature:nature||raw.nature,stats:['HP','Atk','Def','SpA','SpD','Spe'].filter(s=>raw.points[s]>0).map(s=>raw.points[s]+' '+s).join(' / '),tags:[]});
  if(raw.megaForm.trim()){
   const f=megaFormsForBase(base).find(x=>normalizePokemonName(x.name)===normalizePokemonName(raw.megaForm));
   if(!f)issue(i,'Mega form does not belong to base species');
   else {const a=(speciesKnowledgeFor(f.name)?.abilities||[]).find(x=>normalizePokemonName(x)===normalizePokemonName(raw.megaAbility));if(!a)issue(i,'Mega ability not verified by local catalog');Object.assign(mon,{isMega:true,baseSpecies:base,megaForm:f.name,baseAbility:mon.ability,megaAbility:a||raw.megaAbility});}
   if(!isMegaStone(mon.item))issue(i,'Mega requires stone');
   else if(!itemKnowledge(mon.item))warnings.push({slot:i+1,severity:'warning',text:'Mega Stone mapping not modeled by local item catalog'});
  }else if(isMegaStone(mon.item))issue(i,'Specify the Mega form and ability for a Mega Stone');
  const moves=raw.moves.map(n=>canonicalMoveName(n)||'');if(moves.some(n=>!n))issue(i,'Unknown move');if(new Set(moves.map(normalizePokemonName)).size!==4)issue(i,'Duplicate moves');
  mon.moves=moves.map((n,j)=>normalizeBuildMove({name:n||raw.moves[j]}));
  mon.tags=derivedOwnTags(mon,base);const a=vBuildAudit(mon);
  for(const x of a.issues){if(x.severity==='error')issue(i,x.text);else warnings.push({slot:i+1,severity:x.severity,text:x.text});}
  builds.push({name:mon.name,stats:calculateOwnBattleStats(mon,base),megaStats:mon.isMega?calculateOwnBattleStats(mon,mon.megaForm):null,points:a.stats.total,coverage:a.moves.map(m=>({name:m.name,level:m.level,text:m.text}))});members.push(mon);
 }
 return {knowledge:GAME_KNOWLEDGE_VERSION,legality:'unknown',ready:errors.length===0&&members.length===6,errors,warnings,builds,team:errors.length===0&&members.length===6?{name:cfg.name.trim(),members,synergy:{},turns:{},ruleProfile:''}:null};
}'''


def query(bundle, data, setup, config, timeout=30):
    bundle=verify_bundle(bundle)
    # Catalog and build validation are always independent of imported teams/logs.
    projected={'state':{'engineVersion':52,'dataSchemaVersion':36,'logs':[],'opponentIntel':{}},'teams':{}}
    initial={'phase':'init','kernel':bundle['kernel'],'projectedBackup':projected,'mechanics':None,'install':'()=>{}','setup':'cfg=>{window.runtimeGenerator=(function*(){})();return ('+setup+')(cfg)}','effective':'()=>({})','preview':'()=>({catalogOnly:true})','revealCode':'()=>null','config':config}
    with Worker(['node',str(WORKER)],timeout) as worker:
        worker.send(initial);result=worker.receive('input')['metadata'];worker.send({'phase':'analyze'});worker.receive('preview');worker.send({'phase':'finish'});worker.receive('complete');worker.finish()
    return result


class Drafts:
    """New immutable local team keys; never modify an input backup or previous revision."""
    def __init__(self,path):
        self.path=Path(path).resolve()
        if 'private' not in self.path.parts:raise ValueError('Draft directory must be under private/')
        self.path.mkdir(parents=True,exist_ok=True,mode=0o700)
        if self.path.stat().st_mode & 0o077:raise PermissionError('Draft directory must be private (0700)')
    def add(self,team,knowledge,reference):
        key='draft-'+uuid4().hex
        body={'key':key,'team':team,'knowledge':knowledge,'referenceSha256':reference,'legality':'unknown'}
        raw=json.dumps({'body':body,'sha256':digest(body)},ensure_ascii=False,allow_nan=False).encode()
        fd,temp=tempfile.mkstemp(prefix='.pending-',dir=self.path)
        try:
            with os.fdopen(fd,'wb') as f:
                f.write(raw);f.flush();os.fsync(f.fileno())
            os.link(temp,self.path/(key+'.json')) # atomic, no overwrite
        finally:os.unlink(temp)
        return key
    def load(self,reference):
        teams={}
        for path in sorted(self.path.glob('draft-*.json')):
            if path.is_symlink() or path.stat().st_mode & 0o077:raise PermissionError('Draft file must be private')
            record=json.loads(path.read_text());body=record['body'];key=body['key']
            if not re.fullmatch(r'draft-[0-9a-f]{32}',key) or path.stem!=key or digest(body)!=record['sha256']:raise ValueError('Draft integrity failure')
            if body['referenceSha256']==reference:teams[key]=body['team']
        return teams


def from_member(mon):
    points={s:0 for s in STATS}
    seen=set()
    for part in str(mon.get('stats') or '').split('/'):
        if not part.strip():continue
        m=re.fullmatch(r'\s*(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)\s*',part,re.I)
        if not m:raise ValueError('Cannot clone malformed Stat Points')
        stat=next(s for s in STATS if s.lower()==m[2].lower())
        if stat in seen:raise ValueError('Cannot clone repeated Stat Points')
        seen.add(stat);points[stat]=int(m[1])
    if len(mon.get('moves',[]))>4:raise ValueError('Cannot clone more than four moves')
    return {'name':mon.get('baseSpecies') or mon['name'],'item':mon.get('item',''),'ability':mon.get('baseAbility') or mon.get('ability',''),'nature':mon.get('nature',''),'megaForm':mon.get('megaForm','') if mon.get('isMega') else '', 'megaAbility':mon.get('megaAbility','') if mon.get('isMega') else '', 'points':points,'moves':([m.get('name','') for m in mon.get('moves',[])]+['']*4)[:4]}
