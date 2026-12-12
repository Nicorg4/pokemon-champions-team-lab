# M1.2 — Mechanics extraction and performance diagnostic

Date: 2026-12-09. References: exact SHA-256-verified I5b and GK-01 HTML files. Neither HTML nor personal backup was modified.

## Extracted mechanics

- src/domain/types.mjs: original type chart and eff(); neutral fallback is preserved, not endorsed for uncertain data.
- src/domain/stat-points.mjs: original parser. Syntactic validity is distinct from competitive legality. Legacy vStatRead already checks duplicates, per-stat and total limits.
- tests/mechanics.test.mjs: 4/4 local unit tests passed.
- scripts/compare_legacy_mechanics.mjs: 9,723 type comparisons and 624 parser comparisons per reference, zero differences (20,694 total). Combined with the prior sampled stat arithmetic comparisons: 180,508. These are function comparisons, not battle simulations.
- Git blob hashes of all four files match locally tested content.

## Runtime diagnostic

Environment: Linux, Chromium 144.0.7559.96, Playwright Python, offline set_content with no persistent origin. The two runs below imported the same complete local backup (336 logs, five teams), then cleared logs and opponentIntel and reset preview/live state for the same six-member known team and six-rival synthetic preview. This is a zero-history execution test, not an unseen-team generalization test or a validated legal matchup for the current regulation.

| Metric | I5b | GK-01 |
| --- | ---: | ---: |
| Boot (s) | 0.62 | 0.73 |
| Import (s) | 3.75 | 3.75 |
| Analyze (s) | 26.81 | 27.11 |
| Distinct quartets | 15 | 15 |
| Structural checks | PASS | PASS |
| Live T1 (s) | 1.41 | 1.40 |
| Live primary/alternate present | yes/yes | yes/yes |
| Live actions | 2 | 2 |
| Page errors | 0 | 0 |
| Heavy Analyze target under 8 s | FAIL | FAIL |

One prior 15-second process-budget run completed four quartets before timing out (NOT VERIFIED); a subsequent instrumented exploratory run completed all 15 in 27.12 s. The final two measurements use the committed harness, whose Git blob matches the tested local script.

In I5b, bestLead took 26.15 s over 21 calls, evaluatePreviewOpening 33.15 s over 186 calls, rr22SelectionForwardAdjustment 0.30 s over 9 calls. The timings are inclusive; nested/reentrant instrumentation overlaps and must not be summed. The lead/opening search is the observed bottleneck, not proof of any individual cache or scoring defect. GK-01 has comparable cost in this single paired case; no general performance improvement is established. Profiling introduces overhead and this environment is not the user's device.

## Reproduce locally

Requires trusted local artifacts, Python Playwright, Chromium and an external process timeout. On Linux:

    timeout -k 2s 80s python scripts/profile_legacy_analyze.py <trusted-html> <local-backup> --team <team-key> --rivals <six-distinct-names> --zero-history --profile

Use shell quoting for names with spaces. Keep all raw logs and private inputs local. Exit 124 or any incomplete execution is NOT VERIFIED, not a pass. The script only tests boot/import and structural recommendation output; it does not verify all migrations, historical metadata, action legality, tactical correctness, persistent storage or the full UI interaction path.

## CI

Public CI passed on commit 54fe2c50639819e7d8e54b085f3a4b0464e4e899 (run 48438633601), which includes the extracted modules and syntax checks for all current scripts. Private browser and differential checks are local only.

## Next

Profile the effective opening-search wrappers and characterize repeated context keys before attempting cache reuse. Test that field, Mega state, actual lead, backline, evidence and build changes invalidate results correctly. Do not prune branches or adjust strategic weights solely to meet the time target. Extract effective species/move resolvers against injected catalogs using the proposed knowledge contract. Full historical and genuinely unseen-team regression suites remain pending. No engine, schema or knowledge version change; modules are not wired into the legacy UI. No public executable app yet.
