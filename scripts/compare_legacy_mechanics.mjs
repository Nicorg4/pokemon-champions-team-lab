// Evaluate only the extracted snippets of two SHA-verified local references.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { eff, battleTypes } from '../src/domain/types.mjs';
import { parseStatPoints } from '../src/domain/stat-points.mjs';

const allowed = new Set(['dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d','acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e']);
if (!process.argv[2]) throw new Error('Usage: node scripts/compare_legacy_mechanics.mjs <trusted HTML>');
const bytes = readFileSync(process.argv[2]);
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.ok(allowed.has(sha256), 'Unrecognized reference');
const html = bytes.toString('utf8');
const patterns = [/^const TYPES=.*$/gm, /^const chart=\{\n[^\n]+$/gm, /^function eff\([^\n]+$/gm, /^const STAT_POINT_KEYS=.*$/gm, /^function parseStatPoints\(text\)\{\n[\s\S]*?^\}/gm];
const source = patterns.map(pattern => {
  const matches = [...html.matchAll(pattern)];
  assert.equal(matches.length,1,`Expected one source block: ${pattern}`);
  return matches[0][0];
}).join('\n');
const legacy = runInNewContext(source+'\n({eff,parseStatPoints,TYPES})', {}, {timeout:1000});
assert.deepEqual(battleTypes, Array.from(legacy.TYPES).filter(t => t !== 'None'));
const types = [...battleTypes,'None','Unknown',''];
let typeChecks=0, parserChecks=0;
for (const a of types) {
  assert.equal(eff(a,[]),legacy.eff(a,[])); typeChecks++;
  for (const b of types) {
    assert.equal(eff(a,[b]),legacy.eff(a,[b])); typeChecks++;
    for (const c of types) {
      assert.equal(eff(a,[b,c]),legacy.eff(a,[b,c])); typeChecks++;
    }
  }
}
const samples = ['',null,undefined,0, '1 HP/2 HP','1 HP//2 Atk','1 HP/ ','1 HP/garbage','-1 HP','1.5 Spe','99 HP','32 HP / 32 Atk / 2 Spe'];
for (const stat of ['HP','Atk','Def','SpA','SpD','Spe']) for(let n=0;n<=33;n++) {
  samples.push(`${n} ${stat}`,`${n}${stat.toLowerCase()} / 1 HP`,`${n} ${stat}/2 ${stat}`);
}
for (const input of samples) {
  assert.equal(JSON.stringify(parseStatPoints(input)),JSON.stringify(legacy.parseStatPoints(input))); parserChecks++;
}
console.log(JSON.stringify({status:'PASS',sha256,typeChecks,parserChecks}));
