import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const resolve=vm.runInNewContext(fs.readFileSync(new URL('../app/trial-sprite-resolver.js',import.meta.url),'utf8')+'\ntrialSpriteUrls');
const sd='https://play.pokemonshowdown.com/sprites/gen5/';
const urls=x=>Array.from(resolve(x));
test('base identities and punctuated names use canonical catalog ids',()=>{
 for(const id of ['lucario','ceruledge','rillaboom','incineroar','dragapult','metagross','mrmime','hooh','porygonz'])assert.deepEqual(urls({id,baseId:id}),[sd+id+'.png']);
});
test('forms preserve Showdown spelling, no silent base fallback',()=>{
 for(const [id,baseId,form,slug] of [
 ['ninetalesalola','ninetales','Alola','ninetales-alola'],
 ['charizardmegax','charizard','Mega-X','charizard-megax'],
 ['meowsticf','meowstic','F','meowstic-f'],
 ['taurospaldeablaze','tauros','Paldea-Blaze','tauros-paldeablaze'],
 ['ogerponwellspring','ogerpon','Wellspring','ogerpon-wellspring']]){
  const result=urls({id,baseId,form});assert.equal(result[0],sd+slug+'.png');assert(!result.includes(sd+baseId+'.png'));
 }
});
test('I5b exceptional art sources and fallback order',()=>{
 assert.equal(urls({id:'lucariomegaz',baseId:'lucario',form:'Mega-Z'})[0],'https://img.gamewith.jp/article_tools/pokemon-champions/gacha/448_2.png');
 assert.equal(urls({id:'raichumegax',baseId:'raichu',form:'Mega-X'})[0],'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/10304.png');
 assert.equal(urls({id:'toxtricitylowkey',baseId:'toxtricity',form:'Low-Key'})[1],sd+'toxtricity-lowkey.png');
});
test('unknown and injection-like identities cannot produce remote URLs',()=>{
 for(const x of [null,{}, {id:'../foo'}, {id:'https://evil.example/x'}, {id:'a?secret'}])assert.deepEqual(urls(x),[]);
});
