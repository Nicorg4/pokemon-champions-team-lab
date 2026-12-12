// Local-only characterization of exact known legacy artifacts. Never execute untrusted HTML.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import * as current from '../src/domain/stats.mjs';

const hashes = new Set([
  'dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d',
  'acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e'
]);
const path = process.argv[2];
if (!path) throw new Error('Usage: node scripts/compare_legacy_stats.mjs <trusted local HTML>');
const bytes = readFileSync(path);
const digest = createHash('sha256').update(bytes).digest('hex');
assert.ok(hashes.has(digest), 'Unrecognized reference SHA-256; refusing to evaluate');
const html = bytes.toString('utf8');
function one(pattern) {
  const matches = [...html.matchAll(pattern)];
  assert.equal(matches.length, 1, `Expected unique source block: ${pattern}`);
  return matches[0][0];
}
const source = [
  one(/^const OWN_STAT_ENGINE=\{[^\n]+\};$/gm),
  one(/^const NATURE_EFFECTS=\{[\s\S]*?^\};$/gm),
  one(/^function statPointEV\([^\n]+$/gm),
  one(/^function natureModifier\([^\n]+$/gm),
  one(/^function calculateBattleStat\([^\n]+\n[\s\S]*?^\}$/gm)
].join('\n');
const legacy = runInNewContext(source + '\n({statPointEV,natureModifier,calculateBattleStat,natures:Object.keys(NATURE_EFFECTS)})', {}, {timeout:1000});
const stats = ['HP','Atk','Def','SpA','SpD','Spe'];
const points = [...Array.from({length:33},(_,i)=>i), -1, 33, 1.5, '2', 'invalid', undefined, Infinity, -Infinity];
const natures = [...legacy.natures, '', 'unknown'];
let comparisons = 0;
function compare(a,b) { assert.equal(a,b); comparisons++; }
for (const p of points) compare(current.statPointEV(p),legacy.statPointEV(p));
for (const n of natures) for (const s of stats) compare(current.natureModifier(n,s),legacy.natureModifier(n,s));
for (const base of [1,20,50,60,75,100,110,120,150,180,200,255]) {
  for (const p of points) for (const s of stats) for (const n of natures) {
    compare(current.calculateBattleStat(base,p,s,n),legacy.calculateBattleStat(base,p,s,n));
  }
}
console.log(JSON.stringify({status:'PASS',referenceSha256:digest,comparisons,scope:'numeric stat functions only'}));
