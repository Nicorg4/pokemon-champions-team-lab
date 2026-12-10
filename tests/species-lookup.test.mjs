import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSpeciesLookup} from '../src/knowledge/species-lookup.mjs';
const normalize = x => String(x || '').toLowerCase().trim();
const make = () => createSpeciesLookup({
  core: {sample: {stats: [100,90,80,70,60,50], types: ['Fire'], abilities: ['Base'], source: 'fixture'}, 'mega sample x': {stats: [100,120,100,90,80,80], types: ['Fire','Dragon'], abilities: ['Exact']}, 'mega sample y': {abilities: ['Other']}},
  capabilities: {sample: {abilities: ['Prior'], role: 'fixture'}, 'mega sample x': {abilities: ['Prior Mega']}},
  learnsets: {sample: ['Test Move']}, aliases: {'alternate sample': 'sample'}, normalize,
  findPokemon: name => normalize(name) === 'type only' ? {name:'Type Only',id:'type-only',t1:'Water',t2:'None'} : null,
  canonicalId: name => normalize(name).startsWith('mega sample') ? 'sample' : normalize(name), ambiguousForms: new Set(['mega sample'])
});
test('exact form stats and abilities override base and capability prior', () => {
  const r = make().species('mega sample x');
  assert.deepEqual(r.stats,[100,120,100,90,80,80]);
  assert.deepEqual(r.abilities,['Exact']);
  assert.deepEqual(r.types,['Fire','Dragon']);
  assert.equal(r.approximate,false);
});
test('fallback stats marked approximate; ambiguous form has no stats', () => {
  const lookup = make();
  assert.equal(lookup.species('mega sample y').approximate,true);
  assert.deepEqual(lookup.species('mega sample y').abilities,['Other']);
  assert.equal(lookup.species('mega sample').stats,null);
  assert.equal(lookup.species('mega sample').approximate,true);
});
test('alias and learnset precedence, unknown and type-only results', () => {
  const lookup = make();
  assert.deepEqual(lookup.keys('alternate sample'),['alternate sample','sample']);
  assert.deepEqual(lookup.legalMoves('alternate sample'),['Test Move']);
  assert.equal(lookup.legalMoves('missing'),null);
  assert.equal(lookup.species('missing'),null);
  assert.deepEqual(lookup.species('type only').types,['Water']);
  assert.equal(lookup.species('type only').stats,null);
});
