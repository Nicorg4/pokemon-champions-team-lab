// Legacy interaction scores, not a guarantee of a legal or executable turn.
// All ports must use the same stable evaluation context and member forms.
export function createInteractionAnalyzer({hydratedOwnMove, abilityKnowledge, eff, ownSpeedModel, speedPairProbability, canonicalItemName, normalizePokemonName, ownBattleAbility, profileFor}) {
  const immunityTags={Electric:'electric-immunity',Water:'water-immunity',Fire:'fire-immunity',Grass:'grass-immunity',Ground:'ground-immunity'};
  const spreadTargets=new Set(['all-adjacent','all-other']);
  const names=m=>new Set((m?.moves||[]).map(x=>normalizePokemonName(x.name||'')));
  const cap=(m,id)=>profileFor(m,m.battleFormName||m.name)?.capabilities?.[id]?.score||0;
  const sort=rows=>rows.sort((a,b)=>b.score-a.score);
  function allySpreadInteractions(members=[]){
    const records=[];
    for(const attacker of members)for(const ally of members){
      if(attacker===ally)continue;
      for(const candidate of (attacker.moves||[]).map(hydratedOwnMove)){
        const move=hydratedOwnMove(candidate);
        if(!(move.power>0&&spreadTargets.has(move.target)))continue;
        const tags=new Set(abilityKnowledge(ally.ability)?.tags||[]), need=immunityTags[move.type];
        const abilityImmune=Boolean(need&&tags.has(need)), typeImmune=eff(move.type,(ally.types||[]).filter(x=>x&&x!=='None'))===0, itemImmune=move.type==='Ground'&&ally.item==='Air Balloon';
        if(!abilityImmune&&!typeImmune&&!itemImmune)continue;
        const monTags=new Set(ally.tags||[]), benefits=[];let benefit=0;
        if(abilityImmune){
          if(tags.has('spa-boost')){benefit+=monTags.has('special')||monTags.has('mixed')?8:5;benefits.push('Sp. Atk boost')}
          if(tags.has('atk-boost')){benefit+=monTags.has('physical')||monTags.has('mixed')?8:5;benefits.push('Attack boost')}
          if(tags.has('speed-boost')){benefit+=7;benefits.push('Speed boost')}
          if(tags.has('heal-on-hit')){benefit+=5;benefits.push('healing')}
          if(tags.has('fire-boost')){benefit+=monTags.has('special')||monTags.has('physical')||monTags.has('mixed')?6:4;benefits.push('Fire boost')}
        }
        let p=null;
        if(benefit){const a=ownSpeedModel(attacker),b=ownSpeedModel(ally);p=Number.isFinite(a.exactSpeed)&&Number.isFinite(b.exactSpeed)?(a.exactSpeed>b.exactSpeed?1:a.exactSpeed<b.exactSpeed?0:.5):speedPairProbability(a,b)}
        const before=p>.65,score=5+benefit+(benefit?(before?4:1):0)+((attacker.types||[]).includes(move.type)?1:0);
        const reason=itemImmune?'Air Balloon (intact)':abilityImmune?ally.ability:`${(ally.types||[]).join('/')||'typing'} immunity`;
        records.push({kind:benefit?'beneficial-proc':'safe-spread',score,attacker:attacker.name,attackerForm:attacker.battleFormName||attacker.name,ally:ally.name,allyForm:ally.battleFormName||ally.name,allyMegaActive:!!ally.megaActive,move:move.name,moveType:move.type,ability:ally.ability||'',reason,benefits,orderP:p,attackerFirst:before,attackerItem:canonicalItemName(attacker.item||'')});
      }
    }
    return sort(records);
  }
  function terrainSources(mon){
    const out=[],ability=ownBattleAbility(mon,mon?.battleFormName||mon?.name,!!mon?.megaActive)||mon?.ability||'';
    const byAbility={'grassy surge':'Grassy','psychic surge':'Psychic','electric surge':'Electric','misty surge':'Misty'};
    const byMove={'grassy terrain':'Grassy','psychic terrain':'Psychic','electric terrain':'Electric','misty terrain':'Misty'};
    if(byAbility[normalizePokemonName(ability)])out.push({terrain:byAbility[normalizePokemonName(ability)],source:'ability',label:ability});
    for(const mv of mon?.moves||[]){const terrain=byMove[normalizePokemonName(mv.name||'')];if(terrain)out.push({terrain,source:'move',label:mv.name})}
    return out;
  }
  function portableInteractions(members=[]){
    const rows=[];
    const add=(a,b,score,kind,reason,benefits)=>rows.push({attacker:a.name,ally:b.name,move:kind,score,kind,reason,benefits});
    for(const source of members)for(const consumer of members){
      if(source===consumer)continue;
      const sm=names(source),cm=names(consumer),item=canonicalItemName(consumer.item||'')||consumer.item||'';
      for(const field of terrainSources(source)){
        if(item===`${field.terrain} Seed`)add(source,consumer,11,'terrain→seed',`${field.label} sets ${field.terrain} Terrain`,[`${item} activation`]);
        if(field.terrain==='Grassy'&&cm.has('grassy glide'))add(source,consumer,7,'terrain→priority',`${field.label} sets Grassy Terrain`,['Grassy Glide priority']);
        if(cm.has('steel roller'))add(source,consumer,7,'terrain→consumer',`${field.label} creates a legal Steel Roller window`,['Steel Roller enabled','terrain can be removed']);
      }
      const setup=[...cm].some(n=>['calm mind','bulk up','swords dance','nasty plot','dragon dance','quiver dance','shell smash','iron defense'].includes(n));
      if([...sm].some(n=>['light screen','reflect','aurora veil'].includes(n))&&setup)add(source,consumer,6,'screen→setup','screen support protects a setup turn',['setup survival']);
      if(sm.has('fake out')&&setup)add(source,consumer,7,'fakeout→setup','Fake Out can buy a setup action',['tempo','setup window']);
      if(sm.has('helping hand')&&Math.max(cap(consumer,'physical-offense'),cap(consumer,'special-offense'))>=70)add(source,consumer,5,'helping-hand→burst','Helping Hand amplifies an immediate attacker',['burst damage']);
      if(sm.has('parting shot')&&['fake-out','terrain-setter','intimidate'].some(id=>cap(consumer,id)>=55))add(source,consumer,4,'pivot→reentry','Parting Shot can recycle an entry-value partner',['reposition','entry value']);
    }
    return sort(rows);
  }
  function teamInteractionAnalysis(members=[]){
    const portable=portableInteractions(members),records=sort([...allySpreadInteractions(members),...portable]);
    const [best=null,second,third]=records.filter(r=>r.score>0);
    return {records,best,selectionScore:Math.min(24,(best?.score||0)+(second?.score||0)*.35+(third?.score||0)*.15),portableInteractions:portable};
  }
  function pairInteractionAnalysis(pair=[]){
    const portable=portableInteractions(pair),records=sort([...allySpreadInteractions(pair),...portable]);
    return {records,best:records[0]||null,score:Math.min(20,(records[0]?.score||0)+(records[1]?.score||0)*.25),portableInteractions:portable};
  }
  return {allySpreadInteractions,terrainSources,portableInteractions,teamInteractionAnalysis,pairInteractionAnalysis};
}
