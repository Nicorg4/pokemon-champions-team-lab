# M1.7–M1.9 — Identity, mechanics, integrated knowledge and regulation evidence

## M1.7 — Identity / Mega and mechanic lookup

Extracted identity.mjs and mechanic-lookup.mjs. The first preserves effective legacy normalization, aliases, last-write identity index precedence, base-species and Mega inference (including a supplied form fallback map). The second preserves name resolution, item and ability catalog lookup, move hydration, damage-calculability checks, semantic tags and effective coverage classification. A Mega Stone name heuristic or known move/item is not proof of legality. The legacy coverage classification still describes heuristic support, not complete simulation.

Four synthetic tests passed locally. Against each SHA-verified HTML in offline Chromium:

| Comparisons | I5b | GK-01 |
| --- | ---: | ---: |
| Identity / aliases | 29,785 | 29,785 |
| Mega resolution | 15,910 | 15,910 |
| Mechanic lookup | 25,991 | 25,991 |
| Move coverage | 8,524 | 8,524 |
| Total | 80,210 | 80,210 |
| Differences | 0 | 0 |
| Page errors | 0 | 0 |

First combined invocation exceeded the time budget after I5b completed. GK-01 was rerun individually and completed successfully. The published comparator was aligned to the exact executed bytes (blob fedf06939a3ae46df47feae80aae781ac361ab0f). Run each reference separately under an external timeout:

    timeout -k 2s 60s python scripts/compare_legacy_identity_mechanics.py <trusted-html>

## M1.8 — Integrated knowledge facade

createKnowledge composes the extracted identity, move, species, mechanics, coverage, build stat and audit services. One catalog revision per facade; input catalogs are caller-owned and should not be mutated in place. Legacy damageMoveMeta is still injected, and callers must supply catalog data. No browser or historical globals are required by the facade itself. Two synthetic integration tests passed locally, including independent catalog snapshots.

Both original HTMLs booted in Chromium and imported all 336 logs and five teams, with external requests blocked. The facade uses the effective catalogs and remaining injected damage metadata function from the reference. Compared both references against the composed modules:

| Comparisons | I5b | GK-01 |
| --- | ---: | ---: |
| Own stats | 1,182 | 1,182 |
| Allocation audit | 432 | 432 |
| Individual build audit | 360 | 360 |
| Team audit | 15 | 15 |
| Total | 1,989 | 1,989 |
| Differences | 0 | 0 |
| Page errors | 0 | 0 |

The 3,978 integration comparisons include previously characterized inputs; they test composition, not additional distinct teams. Source, tests and comparator match locally executed Git blob hashes. Run:

    timeout -k 2s 60s python scripts/compare_knowledge_integration.py <local-backup> <trusted-html>

## M1.9 — Regulation evidence (new contract, not a parity change)

assessMembership requires normalized stable identity, regulation, knowledge revision, source, publication time and a decision timestamp. Explicit allows/denials are evaluated only in the matching context; absent entries in incomplete lists, contradictory, mismatched, malformed or future evidence remain unknown. Absence is illegal only in a list explicitly designated complete by its provider. summarizeBuildEvidence separates legality, knowledge completeness and simulation support. Empty or sparse check sets cannot certify success. Six synthetic unit tests passed. This does NOT verify the truth or completeness of source assertions, implement the full build/team ruleset, or include current M-D data. Callers must provide all required checks, exact scope, reviewed evidence and complete-list declarations. Not wired into legacy ready or Analyze.

## Status and limits

12 new local unit tests passed; 164,398 new differential checks across both references, zero differences. Cumulative prior plus current sampled comparisons: 470,718; public suite now has 30 tests. Comparisons are not battle simulations. Both original HTML SHA-256 values unchanged. No original HTML, personal backup, historical data or third-party catalog exported to GitHub. Engine 52 / Schema 36 unchanged; extracted modules remain unintegrated in the UI. No full Analyze/Live T1, historical metadata/migration parity, persistence, regression suite, genuinely unseen-team suite or new performance benchmark in this batch. Previous scalar/ownership cache experiments remain experimental; under-eight-second target unmet. Public repository does not yet have a runnable battle engine.

Next: extract and characterize effective Capability Profile with explicit knowledge dependencies, separating per-build facts from strategic inference. Validate capability mutation and cold-start behavior. Then connect reviewed regulation membership evidence to all required build/team rules, including forms and item/species clauses. Maintain source provenance review and historical temporal integrity before production integration.
