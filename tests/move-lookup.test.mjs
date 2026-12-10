import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMoveLookup } from '../src/knowledge/move-lookup.mjs';
const normalize = name => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
test('first normalized name wins, and misses are null', () => {
  const first = { power: 10 }, second = { power: 20 };
  const lookup = createMoveLookup({ 'Test-Move': first, 'test move': second }, normalize);
  assert.equal(lookup('TEST MOVE'), first);
  assert.equal(lookup('missing'), null);
  assert.equal(lookup(), null);
});
test('rebuild index after catalog replacement or additions', () => {
  const catalog = { Sample: { power: 10 } };
  const before = createMoveLookup(catalog, normalize);
  catalog.Sample = { power: 20 };
  catalog.New = { power: 30 };
  const after = createMoveLookup(catalog, normalize);
  assert.equal(before('Sample').power, 10);
  assert.equal(before('New'), null);
  assert.equal(after('Sample').power, 20);
  assert.equal(after('New').power, 30);
});
test('falsy first match is not replaced by later aliases', () => {
  const lookup = createMoveLookup({ 'X-Y': null, 'x y': { power: 20 } }, normalize);
  assert.equal(lookup('x y'), null);
});
