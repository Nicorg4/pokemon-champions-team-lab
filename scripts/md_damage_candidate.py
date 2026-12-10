"""M11 validation-only damage overlay on the exact M10 catalog, without changing M10 replay."""
import json
from pathlib import Path
from build_node_bundle import sha, verify_bundle
from generate_opponent_analysis import replace_once
from md_catalog import patch_kernel, VERSION
from md_candidate import AUDIT_MD
from fast_session_runtime import FastDecisionSession
from node_runtime import Worker, WORKER
from team_builder import validate_request, from_member

REVISION = VERSION + '+typed-offense-v1'
# Source: pinned Showdown base abilities and Champions overrides (M10 revision).
# Fixed-point offensive-stat modifiers, not final damage multipliers.
RULES = {"Transistor": ['Electric', 5325], "Dragon's Maw": ['Dragon', 6144]}
INSTALL = r'''
const mdOffenseRules=new Map(Object.entries(__RULES__).map(([name,[type,fixed]])=>[normalizePokemonName(name),{name,type,fixed}]));
for(const [key,rule] of mdOffenseRules){
 OPPONENT_ABILITY_ALIASES[key]=rule.name;
 ABILITY_KNOWLEDGE[key]={tags:[],text:'Boosts offensive stat for '+rule.type+' attacks.'};
}
// All supported type boosters already have the generic BP modifier. Expose only
// officially listed ones, without changing existing catalog entries or effects.
const mdNewTypeItems=[];
for(const [item,type] of Object.entries(DAMAGE_TYPE_ITEMS)){
 if(!mdItems.has(mdId(item))||itemKnowledge(item))continue;
 ITEM_KNOWLEDGE[item]={tags:['damage-boost'],text:'Boosts '+type+' moves by 20%.'};
 OPPONENT_ITEM_ALIASES[normalizePokemonName(item)]=item;mdNewTypeItems.push(item);
}
mdCandidateData.unsupported.abilities=mdCandidateData.unsupported.abilities.filter(a=>!mdOffenseRules.has(normalizePokemonName(a)));
function mdOffenseModifier(ability,moveType){const r=mdOffenseRules.get(normalizePokemonName(ability));return r?.type===moveType?r:null;}
'''


def transform(bundle, projection, kernel=None):
    source = patch_kernel(verify_bundle(bundle), projection, kernel)
    source = replace_once(source, 'const GAME_KNOWLEDGE_VERSION='+json.dumps(VERSION)+';', 'const GAME_KNOWLEDGE_VERSION='+json.dumps(REVISION)+';')
    old = '  const moveType=damageMoveType(meta,attacker).type;\n  if(atkAbility!==\'mold breaker\'&&((['
    new = "  const moveType=damageMoveType(meta,attacker).type;\n  const mdBoost=mdOffenseModifier(attacker.ability,moveType);if(mdBoost){mods.push(mdBoost.fixed);notes.push(mdBoost.name+' offensive stat ×'+(mdBoost.fixed===6144?'1.5':'1.3'));}\n  if(atkAbility!=='mold breaker'&&((["
    # Match the exact attack-stat section, preserving the existing modifier chain.
    source = replace_once(source, old, new)
    return source + '\n' + INSTALL.replace('__RULES__',json.dumps(RULES,ensure_ascii=True)) + '\n'


def query(bundle, projection, setup, config, timeout=30):
    kernel=transform(bundle, projection)
    initial={'phase':'init','kernel':kernel,'projectedBackup':{'state':{'engineVersion':52,'dataSchemaVersion':36,'logs':[],'opponentIntel':{}},'teams':{}},'mechanics':None,'install':'()=>{}','setup':'cfg=>{window.runtimeGenerator=(function*(){})();return ('+setup+')(cfg)}','effective':'()=>({})','preview':'()=>({catalogOnly:true})','revealCode':'()=>null','config':config}
    with Worker(['node',str(WORKER)],timeout) as worker:
        worker.send(initial);result=worker.receive('input')['metadata'];worker.send({'phase':'analyze'});worker.receive('preview');worker.send({'phase':'finish'});worker.receive('complete');worker.finish()
    return result


def audit(bundle,projection,value):
    return query(bundle,projection,AUDIT_MD,validate_request(value))


class DamageCandidateSession(FastDecisionSession):
    """Explicit validation/replay candidate; no existing session/replay contracts edited."""
    def __init__(self,journal,bundle,data,team,rivals,season,regulation,*,projection,audit_cache=True,timeout=150,idle_timeout=300,purpose='validation'):
        if purpose not in ('validation','replay') or regulation!='M-D':raise ValueError('Damage candidate is validation/replay only')
        checked=audit(bundle,projection,{'name':data['teams'][team]['name'],'members':[from_member(m) for m in data['teams'][team]['members']]})
        if not checked['candidateReady']:raise ValueError('Own build not ready for damage candidate; inspect audit')
        super().__init__(journal,bundle,data,team,rivals,season,regulation,audit=audit_cache,timeout=timeout,idle_timeout=idle_timeout,purpose=purpose)
        self.initial['kernel']=transform(bundle,projection,self.initial['kernel'])
        self.initial['setup']='cfg=>{const meta=('+self.initial['setup']+r''')(cfg);
          const rules=mdRules(meta.rivals.map(name=>({name})));
          if(!rules.rulesReady)throw Error('M-D preview identity validation failed');
          const possibleUnmodeledAbilities=meta.rivals.flatMap(name=>{const abilities=(speciesKnowledgeFor(name)?.abilities||[]).filter(a=>mdCandidateData.unsupported.abilities.some(x=>mdId(x)===mdId(a)));return abilities.length?[{name,abilities}]:[];});
          return {...meta,mdCoverage:{unknown:rules.unknown,possibleUnmodeledAbilities,typedOffense:true,newTypeItems:[...mdNewTypeItems]}};}'''
        self.provenance.update(kernelSha256=sha(self.initial['kernel']),bridgeSha256=sha(''.join(self.initial[k] for k in ('setup','preview','revealCode','effective'))),sessionVariant='md-damage-candidate',damageRunnerSha256=sha(Path(__file__).read_text()))
