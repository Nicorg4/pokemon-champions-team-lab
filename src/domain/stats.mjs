// Engine 52 characterization: preserve legacy numeric behavior, not legality validation.
const OWN_STAT_ENGINE = { level: 50, iv: 31, pointToEV: 8, evCap: 252 };
const NATURE_EFFECTS = {
  Adamant:['Atk','SpA'],Bashful:[null,null],Bold:['Def','Atk'],Brave:['Atk','Spe'],Calm:['SpD','Atk'],Careful:['SpD','SpA'],
  Docile:[null,null],Gentle:['SpD','Def'],Hardy:[null,null],Hasty:['Spe','Def'],Impish:['Def','SpA'],Jolly:['Spe','SpA'],
  Lax:['Def','SpD'],Lonely:['Atk','Def'],Mild:['SpA','Def'],Modest:['SpA','Atk'],Naive:['Spe','SpD'],Naughty:['Atk','SpD'],
  Quiet:['SpA','Spe'],Quirky:[null,null],Rash:['SpA','SpD'],Relaxed:['Def','Spe'],Sassy:['SpD','Spe'],Serious:[null,null],Timid:['Spe','Atk']
};

export const battleNatures = Object.freeze(Object.keys(NATURE_EFFECTS));

export function statPointEV(points) {
  return Math.min(OWN_STAT_ENGINE.evCap, Math.max(0, Math.round(Number(points) || 0) * OWN_STAT_ENGINE.pointToEV));
}

export function natureModifier(nature, stat) {
  const [up, down] = NATURE_EFFECTS[nature] || [null, null];
  return stat === up ? 1.1 : stat === down ? 0.9 : 1;
}

export function calculateBattleStat(base, points, stat, nature) {
  const ev = statPointEV(points), evQuarter = Math.floor(ev / 4), L = OWN_STAT_ENGINE.level, iv = OWN_STAT_ENGINE.iv;
  if (stat === 'HP') return Math.floor(((2 * base + iv + evQuarter) * L) / 100) + L + 10;
  const raw = Math.floor(((2 * base + iv + evQuarter) * L) / 100) + 5;
  return Math.floor(raw * natureModifier(nature, stat));
}
