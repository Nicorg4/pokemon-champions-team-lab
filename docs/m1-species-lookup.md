# M1.5 — Effective species and learnset resolution

## Scope and implementation

Extracted src/knowledge/species-lookup.mjs, which accepts injected core/capability catalogs, learnsets, aliases, normalization, identity functions and an ambiguous-form set. It preserves the effective speciesKnowledgeFor behavior, including the two subsequent wrappers: ambiguous Mega forms lose their stats and exact-form abilities override merged abilities. No species-specific strategic decisions were added. The legacy identity functions are still injected rather than independently migrated. Returned catalog values can retain references; treat inputs and outputs as read-only.

The resolver does not assert current regulation legality or mechanic coverage. In particular, legacy approximate is a narrow Mega fallback flag, not proof of exact provenance when false. A returned learnset can be incomplete.

## Verification

Both exact original HTML SHA-256 values were verified. Local Chromium booted each with external requests blocked and no personal backup import. The exact published differential script was run against each reference; Git blob hashes for the module, test and comparator match the locally executed files.

| Metric | I5b | GK-01 |
| --- | ---: | ---: |
| Distinct source names and aliases | 3,387 | 3,387 |
| Distinct queries including variants and unknown inputs | 9,531 | 9,531 |
| Species, keys and learnset comparisons | 28,593 | 28,593 |
| Differences | 0 | 0 |
| Queries returning no species result | 11 | 11 |
| Queries returning a result without stats | 6,926 | 6,926 |
| Queries marked approximate | 22 | 22 |
| Page errors | 0 | 0 |

Comparisons use JSON equality for species results and lookup keys, and object identity for learnsets. Query counts are not distinct species counts. Three new synthetic unit tests passed locally (exact form, ambiguous/fallback stats, alias, learnset, unknown and type-only paths). Public CI run 48453337914 succeeded on commit 7138bc19e9bd6c4f8d30623eae8dd9971279aa55. Combined with previous milestones, there are 251,510 sampled differential checks, zero differences, and 14 public unit tests. No new full battle simulations are claimed.

Reproduce locally (trusted inputs, Playwright and Chromium, Linux external timeout):

    timeout -k 2s 60s python scripts/compare_legacy_species_lookup.py <i5b-html> <gk01-html>
    node --test tests/species-lookup.test.mjs

## Coverage audit: legacy preview roster

A separate local Chromium evaluation traversed CHAMPIONS_PREVIEW_NAMES (the September snapshot used by the existing app), checking each effective species result and learnset presence.

| Metric | I5b | GK-01 |
| --- | ---: | ---: |
| Preview roster entries | 353 | 353 |
| Stats present and not marked approximate | 277 | 277 |
| Any learnset returned | 263 | 264 |
| Both | 260 | 261 |
| Missing one or both | 93 | 92 |
| Marked approximate | 2 | 2 |

Reproduction in the booted legacy page (lexical globals):

```js
const names = [...CHAMPIONS_PREVIEW_NAMES];
const rows = names.map(name => {
  const s = speciesKnowledgeFor(name), l = legalMovesForSpecies(name);
  return { stats: !!s?.stats && !s.approximate, learnset: !!l, approximate: !!s?.approximate };
});
console.log({
  names: rows.length,
  stats: rows.filter(r => r.stats).length,
  learnsets: rows.filter(r => r.learnset).length,
  both: rows.filter(r => r.stats && r.learnset).length,
  approximate: rows.filter(r => r.approximate).length
});
```

This is coverage of an internal historical roster, NOT a verified M-D legal roster. Counts do not establish stats accuracy, learnset completeness or full mechanical support. The audit identifies a concrete cold-start limitation even before evaluating selection/tactics. Do not fill gaps with invented stats, or treat a legal possibility as a likely opponent move.

## Next steps

- Extract own-build stat computation with injected lookup and preserve OWN_BASE_STATS override precedence. Then characterize the separate strict validator and capability profile.
- Independently verify current regulation and roster data, provenance, forms and full learnsets. Separate known / legal / supported states and audit coverage for legal teams.
- Keep prior cache experiments unintegrated until context invalidation and full regression tests pass.

Both HTML originals and backup unchanged. No engine/schema/knowledge bump. No new backup import, Analyze, Live T1, historical replay, cold-start suite or performance verification in this milestone. The public repository is not yet an executable replacement app; no catalog export or personal data was committed.