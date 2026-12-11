'use strict';
// Presentation-only identity adapter, based on the I5b Gen5 sprite resolver.
// These mappings are asset filenames, not species-specific battle policy.
const trialSpriteOverrides=Object.freeze({
 lucariomegaz:'https://img.gamewith.jp/article_tools/pokemon-champions/gacha/448_2.png',
 baxcaliburmega:'https://img.gamewith.jp/article_tools/pokemon-champions/gacha/998_1.png',
 toxtricitylowkey:'https://img.gamewith.jp/article_tools/pokemon-champions/gacha/849_1.png',
 raichumegax:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/10304.png',
 raichumegay:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/10305.png'
});
const trialSpriteAliases=Object.freeze({
 nidoranf:'nidoranf',nidoranm:'nidoranm',toxtricitylowkey:'toxtricity-lowkey',
 lucariomegaz:'lucario-megaz',aegislashshield:'aegislash',mimikyudisguised:'mimikyu',
 morpekofullbelly:'morpeko',lycanrocmidday:'lycanroc',kommoototem:'kommoo',
 frillishmale:'frillish',jellicentmale:'jellicent',pyroarmale:'pyroar',meowsticmale:'meowstic',
 indeedeemale:'indeedee',basculegionmale:'basculegion',oinkolognemale:'oinkologne',
 mausholdfamilyofthree:'maushold',mausholdfamilyoffour:'maushold-four',mausholdfour:'maushold-four',
 taurospaldeacombatbreed:'tauros-paldeacombat',taurospaldeablazebreed:'tauros-paldeablaze',
 taurospaldeaaquabreed:'tauros-paldeaaqua',darmanitangalarstandard:'darmanitan-galar',
 meowsticmalemega:'meowstic-mmega',meowsticfemalemega:'meowstic-fmega',
 meowsticmega:'meowstic-mmega',meowsticfmega:'meowstic-fmega'
});
function trialSpriteUrls(species){
 if(!species||typeof species.id!=='string'||!/^[a-z0-9]{1,100}$/.test(species.id))return [];
 const id=species.id,base=/^[a-z0-9]{1,100}$/.test(species.baseId||'')?species.baseId:id;
 const form=String(species.form||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const suffix=form==='female'?'f':form==='male'?'':form;
 const alias=Object.hasOwn(trialSpriteAliases,id)?trialSpriteAliases[id]:null;
 const slug=alias||(base!==id&&suffix?base+'-'+suffix:id);
 const urls=[];
 const add=url=>{if(url&&!urls.includes(url))urls.push(url);};
 if(Object.hasOwn(trialSpriteOverrides,id))add(trialSpriteOverrides[id]);
 for(const candidate of [slug,slug.replace(/-/g,''),id]){
  if(/^[a-z0-9-]{1,120}$/.test(candidate))add('https://play.pokemonshowdown.com/sprites/gen5/'+candidate+'.png');
 }
 // Do not display a different form silently when a form-specific asset is missing.
 // The UI retains its identity fallback instead (unlike I5b's broad base-form retry).
 return urls;
}
