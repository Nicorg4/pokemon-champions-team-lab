import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statPointEV, natureModifier, calculateBattleStat } from '../src/domain/stats.mjs';

test('legacy point conversion rounds and caps; not a legality check', () => {
  for (const [input, expected] of [[0,0],[1,8],[31,248],[32,252],[33,252],[-1,0],[1.5,16],['2',16],['invalid',0]]) {
    assert.equal(statPointEV(input), expected);
  }
});

test('nature modifies only the indicated stats for valid stat keys', () => {
  assert.equal(natureModifier('Adamant','Atk'), 1.1);
  assert.equal(natureModifier('Adamant','SpA'), 0.9);
  assert.equal(natureModifier('Adamant','Spe'), 1);
  assert.equal(natureModifier('Hardy','Atk'), 1);
  assert.equal(natureModifier('unknown','Atk'), 1);
});

test('synthetic base 100 level-50 benchmark', () => {
  assert.equal(calculateBattleStat(100,0,'HP','Hardy'), 175);
  assert.equal(calculateBattleStat(100,32,'HP','Adamant'), 207);
  assert.equal(calculateBattleStat(100,32,'Atk','Hardy'), 152);
  assert.equal(calculateBattleStat(100,32,'Atk','Adamant'), 167);
  assert.equal(calculateBattleStat(100,32,'SpA','Adamant'), 136);
});

test('stat allocation monotonicity and HP nature invariance', () => {
  for (const base of [1, 50, 100, 200, 255]) {
    for (const stat of ['HP','Atk','Def','SpA','SpD','Spe']) {
      for (let points = 1; points <= 32; points++) {
        assert.ok(calculateBattleStat(base,points,stat,'Jolly') >= calculateBattleStat(base,points-1,stat,'Jolly'));
        if (stat === 'HP') assert.equal(calculateBattleStat(base,points,stat,'Jolly'), calculateBattleStat(base,points,stat,'Brave'));
      }
    }
  }
});
