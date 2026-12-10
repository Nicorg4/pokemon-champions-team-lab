# M1.6 — Own build calculation and audit extraction

## Scope

Extracted two new modules without editing either legacy reference:

- src/knowledge/build-stats.mjs composes the previously extracted arithmetic and parser. The explicit form argument takes precedence over the member name; OWN_BASE_STATS overrides take precedence over species catalog stats. Missing base stats return null. The legacy calculator does not enforce legal allocation.
- src/knowledge/build-audit.mjs extracts vStatRead, vBuildAudit and vTeamAudit. Knowledge, identity, Mega inference and coverage functions are injected. Team audit requires an explicit team rather than reading global state.

This is a behavior-preserving boundary, not a new regulation validator. The audit still returns the original member reference; treat inputs as read-only. The injected dependencies still require migration. No tactical or species-specific scoring changes.

## Verification

Local Node 22: 4/4 new synthetic tests passed. Public CI #50 succeeded on commit 0c9bca00e35c5bcb31f4959378fd68e8787f23ea. Both legacy SHA-256 values matched their registered references. The four new files and the two previously extracted domain dependencies match the published Git blob hashes; the local differential was repeated using these exact bytes.

Local Chromium, network blocked, both references imported the same local backup. The backup contents were not exported to GitHub.

| Check | I5b | GK-01 |
| --- | ---: | ---: |
| Own stat result comparisons | 26,598 | 26,598 |
| Allocation audit comparisons | 432 | 432 |
| Individual build audit comparisons | 360 | 360 |
| Team audit comparisons | 15 | 15 |
| Total | 27,405 | 27,405 |
| Differences | 0 | 0 |
| Imported logs | 336 | 336 |
| Imported teams | 5 | 5 |
| Page errors | 0 | 0 |

Stats cover the 353 historical preview entries, 25 natures, three allocation patterns, unknown and ambiguous-form names, and imported members with explicit form arguments. Build checks cover the 30 imported members and 11 mutations per member (invalid/empty points, invalid nature, missing/unknown item or ability, incomplete/duplicate moves, invalid Mega item and Assault Vest with Protect). Team checks use original, five-member and repeated-item variants. Comparisons use JSON equality, including errors/warnings and readiness. Total: 54,810 new comparisons, 306,320 cumulative sampled comparisons, 18 public unit tests. No battle-simulation parity claim.

Reproduce with trusted local references and backup, Playwright/Chromium and a hard process timeout:

    node --test tests/build-knowledge.test.mjs
    timeout -k 2s 65s python scripts/compare_legacy_build.py <local-backup> <i5b-html> <gk01-html>

## Findings: readiness is not legality

Confirmed in the extracted legacy code and synthetic tests:
- vStatRead rejects duplicate stat keys, >32 per stat, >66 total, and malformed segments; missing or unspent points are warnings at build audit level.
- Missing/approximate base stats, invalid nature, incompatible known ability and duplicate moves can block readiness.
- Unknown item, fewer than four moves, missing/unmatched learnset and repeated held items are warnings. The team audit checks six ready members, not verified regulation legality. It does not itself enforce unique species; the build audit does not itself reject more than four distinct moves. Other UI paths may restrict input; this observation concerns these audit functions, not proof that every invalid build can be entered through the UI.

Preserve these outcomes in the parity extraction. The next regulation-aware validation layer must distinguish verified legal, verified illegal and unknown, from simulation support and completeness. Do not treat incomplete learnsets as definitive evidence of illegality; do not treat a ready flag as proof of legality.

## Remaining work

Extract or adapt identity/Mega resolution, item/ability lookup and move coverage; introduce explicit regulation evidence before tightening validation. Then characterize the effective capability profile using previously unseen synthetic builds and mutation tests. Current regulation data still needs a separate verification and coverage pass. No complete Analyze or Live T1, migrations/history metadata comparison, persistence, regression suite, cold-start suite or new performance benchmark in this milestone. Cache candidates remain unintegrated. Original HTMLs, backup and Engine 52 / Schema 36 unchanged. No public executable replacement yet.
