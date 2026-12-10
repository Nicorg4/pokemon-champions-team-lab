// Build a fresh evaluation scope for each call. Inputs must remain read-only during
// synchronous analysis. No persistent cache, global team state or history lookup.
export function createTeamAnalysis({ buildCapabilityProfile, createModeAnalyzer }) {
  if (typeof buildCapabilityProfile !== 'function' || typeof createModeAnalyzer !== 'function') {
    throw new TypeError('Capability and mode analyzer ports required');
  }
  return function analyzeTeam(members, context) {
    if (!Array.isArray(members) || members.some(m => !m || typeof m !== 'object')) {
      throw new TypeError('Expected member objects');
    }
    if (!context?.matchup || !Number.isFinite(context.opponentSpeed?.slow) || !Number.isFinite(context.opponentSpeed?.fast)) {
      throw new TypeError('Explicit matchup and opponent speed summary required');
    }
    const cache = new Map();
    const profileFor = (member, form = member.battleFormName || member.name || '') => {
      if (!cache.has(member)) cache.set(member, new Map());
      const forms = cache.get(member);
      if (!forms.has(form)) forms.set(form, buildCapabilityProfile(member, form));
      return forms.get(form);
    };
    const profiles = members.map(member => ({ member, profile: profileFor(member) }));
    const modes = createModeAnalyzer(profileFor)(members, context);
    return { profiles, modes };
  };
}
