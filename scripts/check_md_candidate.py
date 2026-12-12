"""Real worker checks for the partial M-D data candidate, not a legality certificate."""
import argparse
import json
from pathlib import Path
from md_catalog import compile_data, VERSION
from md_candidate import query

CHECK = r'''()=>{
 const facts=mdCandidateData,assert=(x,label)=>{if(!x)throw Error(label)};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let stats=0,abilities=0,learnsets=0,official=0,metaFree=0;
 for(const [name,expected] of Object.entries(facts.species)){
  const k=speciesKnowledgeFor(name);assert(k&&!k.approximate&&same(k.stats,expected.stats)&&same(k.types,expected.types)&&same(k.abilities,expected.abilities)&&k.weightkg===expected.weightkg,'Facts: '+name);stats+=k.stats.length;abilities+=k.abilities.length;
  // New exact data never supplies usage counts or curated meta priors.
  const b=rivalKnowledgeBundle(name);assert(!b.observed.evidenceGames,'Unexpected observation');if(!b.meta.moves.length&&!b.meta.abilities.length&&!b.meta.items.length)metaFree++;
 }
 for(const [name,expected] of Object.entries(facts.learnsets)){const actual=legalMovesForSpecies(name);assert(actual?.moves?.length&&expected.moves.every(m=>actual.moves.includes(m)),'Learnset: '+name);learnsets++;}
 for(const [move,names] of Object.entries(facts.officialAdditions))for(const name of names){assert(legalMovesForSpecies(name)?.moves?.includes(move),'Official addition: '+name);official++;}
 const plain=(name,item='',megaForm='',ability='',megaAbility='',moves=[])=>({name,item,megaForm,ability,megaAbility,moves});
 const reject=(members,label)=>{assert(!mdRules(members).rulesReady,label);return label;};
 const checks=[reject([plain('Rotom Wash'),plain('Rotom Heat')],'regional/alternate National Dex duplicate'),reject([plain('Greninja'),plain('Greninja Battle Bond')],'special identity duplicate'),reject([plain('Tatsugiri Curly'),plain('Tatsugiri Droopy')],'Tatsugiri form duplicate'),reject([plain('Ninetales'),plain('Ninetales Alola')],'regional duplicate'),reject([plain('Latias','Latiosite','Mega Latias')],'wrong new Mega Stone'),reject([plain('Charizard','Charizardite Y','Mega Charizard X')],'wrong Mega suffix'),reject([plain('Tatsugiri Droopy','Tatsugirinite','Mega Tatsugiri Curly')],'wrong Mega form'),reject([plain('Latias','Latiasite')],'stone without form'),reject([plain('Aegislash Blade')],'battle-only input'),reject([plain('Greninja Ash')],'unavailable transformation'),reject([plain('Latias','Eviolite')],'official item absence')];
 assert(mdRules([plain('Latias','Latiasite','Mega Latias','Levitate','Levitate')]).rulesReady,'valid stone');
 assert(mdRules([plain('Tatsugiri Droopy','Tatsugirinite','Mega Tatsugiri Droopy','Storm Drain','Special Order')]).coverage.length===1,'unsupported Mega ability');
 assert(mdRules([plain('Regidrago','Life Orb','','Dragon\'s Maw','',['Dragon Energy'])]).coverage.length===2,'dynamic effect gap');
 assert(mdRules([plain('Latias','Sharp Beak')]).rulesReady,'official item must not be rejected due to missing model');
 assert(mdRules([plain('Unknown fixture')]).unknown.length===1&&mdRules([plain('Unknown fixture')]).rulesReady,'unknown is not illegal');
 assert(mdRules([plain('Meowstic Female','Meowsticite','Mega Meowstic Female')]).rulesReady,'female Mega base identity');
 assert(mdRules([plain('Scolipede','Scolipite','Mega Scolipede')]).rulesReady,'official and source Mega mapping agree');
 for(const stone of ['Latiasite','Latiosite','Heatranite','Tatsugirinite'])assert(canonicalItemName(stone)===stone&&itemKnowledge(stone)?.tags?.includes('mega-stone'),'Missing stone');
 return {knowledge:GAME_KNOWLEDGE_VERSION,stats,abilityEntries:abilities,learnsets,official,metaFree,checks,officialItems:mdItems.size,secondaryIdentities:Object.values(facts.identity).filter(x=>x.secondaryPresent).length,unknownCoverage:mdCandidateData.unsupported};
}'''


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('projection',type=Path);a=p.parse_args()
    bundle=json.loads(a.bundle.read_text());facts=compile_data(bundle,a.projection);r=query(bundle,a.projection,CHECK,{})
    if r['knowledge']!=VERSION or (r['stats'],r['learnsets'],r['official'],r['officialItems'],r['secondaryIdentities'])!=(192,44,34,178,381):raise RuntimeError('Coverage count mismatch')
    print(json.dumps(r),flush=True)

if __name__=='__main__':main()
