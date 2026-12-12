import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTeamAnalysis } from '../src/engine/team-analysis.mjs';
const context = { matchup: { weather: 'Rain' }, opponentSpeed: { slow: 1, fast: 3 } };
function fixture() {
  let calls = 0;
  const analyze = createTeamAnalysis({
    buildCapabilityProfile: (m, form) => ({ form, item: m.item, tags: [...(m.tags || [])], serial: ++calls }),
    createModeAnalyzer: profileFor => (members, ctx) => ({
      profiles: members.map(m => profileFor(m)),
      repeated: members.map(m => profileFor(m)),
      weather: ctx.matchup.weather
    })
  });
  return { analyze, calls: () => calls };
}
test('profiles reused only inside one synchronous operation', () => {
  const { analyze, calls } = fixture();
  const member = { name: 'Synthetic', item: 'A', tags: ['original'], capabilityProfile: { stale: true } };
  const first = analyze([member], context);
  assert.equal(calls(), 1);
  assert.equal(first.profiles[0].profile, first.modes.profiles[0]);
  assert.equal(first.modes.profiles[0], first.modes.repeated[0]);
  member.item = 'B'; member.tags.push('changed'); member.battleFormName = 'Synthetic Form';
  const second = analyze([member], { ...context, matchup: { weather: 'Sun' } });
  assert.equal(calls(), 2);
  assert.equal(second.profiles[0].profile.form, 'Synthetic Form');
  assert.equal(second.profiles[0].profile.item, 'B');
  assert.deepEqual(second.profiles[0].profile.tags, ['original', 'changed']);
  assert.equal(second.modes.weather, 'Sun');
  assert.equal(first.profiles[0].profile.item, 'A');
  assert.deepEqual(first.profiles[0].profile.tags, ['original']);
});
test('same display name does not merge distinct build objects', () => {
  const { analyze, calls } = fixture();
  const result = analyze([{ name: 'Synthetic', item: 'A' }, { name: 'Synthetic', item: 'B' }], context);
  assert.equal(calls(), 2);
  assert.deepEqual(result.profiles.map(r => r.profile.item), ['A', 'B']);
});
test('requires explicit opponent and matchup inputs', () => {
  const { analyze } = fixture();
  assert.throws(() => analyze([], {}), /Explicit matchup/);
  assert.throws(() => analyze([null], context), /member objects/);
});
