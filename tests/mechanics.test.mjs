import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eff, battleTypes } from '../src/domain/types.mjs';
import { parseStatPoints } from '../src/domain/stat-points.mjs';

test('type chart handles immunity, stacking and neutral fallback', () => {
  assert.equal(battleTypes.length, 18);
  assert.equal(eff('Ground', ['Flying', 'Steel']), 0);
  assert.equal(eff('Ice', ['Dragon', 'Ground']), 4);
  assert.equal(eff('Fire', ['Fire', 'Water']), 0.25);
  assert.equal(eff('None', ['Steel']), 1);
  assert.equal(eff('Unknown', ['Steel']), 1);
});

test('defending type order does not affect the multiplier', () => {
  for (const a of battleTypes) for (const b of battleTypes) for (const c of battleTypes) {
    assert.equal(eff(a,[b,c]), eff(a,[c,b]));
  }
});

test('parse legacy allocations case-insensitively and preserve zero stats', () => {
  assert.deepEqual(parseStatPoints('32 hp / 2 atk / 32 spe'), {
    values:{HP:32,Atk:2,Def:0,SpA:0,SpD:0,Spe:32},total:66,valid:true,found:3
  });
});

test('legacy syntactic validity is not competitive legality', () => {
  assert.equal(parseStatPoints('99 HP').valid,true);
  assert.equal(parseStatPoints('1 HP/2 HP').total,2);
  assert.equal(parseStatPoints('1 HP/2 HP').found,2);
  assert.equal(parseStatPoints('1 HP/garbage').valid,false);
  assert.equal(parseStatPoints('').valid,false);
});
