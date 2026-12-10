// Experimental semantic repair. Confidence is a legacy heuristic, not a
// calibrated probability. Reuse RR2.3's existing .35 Tailwind threat threshold.
const clamp01 = n => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
export function createTailwindProjection({confidenceFor, identity, isActive}) {
  const confidence = (rival, board) => {
    const c = clamp01(confidenceFor(rival, board));
    return c >= .35 ? c : 0;
  };
  function project(board, denial) {
    if (isActive()) return 1;
    return Math.max(0, ...board.map(r => {
      const denied = denial?.rows?.find(x => identity(x.target?.name) === identity(r.name))?.combined;
      return .62 * confidence(r, board) * (1 - clamp01(denied));
    }));
  }
  function response(rival, board) {
    if (isActive()) return null;
    const c = confidence(rival, board);
    return c ? {kind:'control',control:'tailwind',value:68,evidence:.68*c,label:'Tailwind'} : null;
  }
  return {project, response};
}
