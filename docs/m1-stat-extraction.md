# M1 — First pure domain extraction (2026-12-09)

Source: immutable I5b and GK-01 references in baseline.md. Original files remain unchanged.

## Dependency audit (targeted, not complete)

| Legacy symbol | Dependencies / finding | Extraction |
| --- | --- | --- |
| statPointEV, natureModifier, calculateBattleStat | fixed numeric rules and nature table; no DOM/state | extracted to src/domain/stats.mjs |
| eff | type chart; one definition found | next candidate |
| calculateOwnBattleStats | normalization, species catalog, legacy base-stat overrides, build string parsing | defer until knowledge contracts |
| speciesKnowledgeFor | initial function and two later wrappers | resolve effective catalog before extraction |
| moveKnowledge | initial function and later wrapper | resolve effective catalog before extraction |
| selectionRuleAdjustment | initial function and two later wrappers | defer until characterization of final behavior |
| leadRuleAdjustment | initial function and later wrapper | defer until characterization of final behavior |
| observedOpponentSignals | initial function and later wrapper | defer until evidence/time context |

Counts above are targeted textual matches in the original I5b script, not a full call graph.

## Reproduce

    node --test tests/stats.test.mjs
    node scripts/compare_legacy_stats.mjs private/legacy/pokemon_champions_team_lab_engine52_rr25dev_i5b_aegis.html
    node scripts/compare_legacy_stats.mjs private/legacy/pokemon_champions_team_lab_engine52_i5b_gk01_partial.html

Local execution under Node 22.16.0: 4/4 public unit tests passed; 79,907 differential comparisons per reference (159,814 total), zero differences. Inputs cover all 25 legacy natures, empty/unknown nature, six stat keys, twelve base values and valid/selected invalid points. Git blob hashes match the locally tested files.

This reproduces legacy numeric behavior; it does not establish live game accuracy or validate legal allocations. Keep the current rounding, caps and fallback behavior until a separate evidence-backed change. The module has not been wired into the HTML or the battle engine. No engine/schema/knowledge version bump. No browser, backup migration, Analyze, Live T1, historical replay or full cold-start verification in this iteration.

Next: extract type effectiveness and stat parsing; characterize runtime Analyze through a bounded, isolated harness before moving selection/lead code. Keep data/provenance review separate from numerical parity.
