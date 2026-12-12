# M1.4 — Pair-cache ownership and injected move lookup

Date: 2026-12-09. No modifications to either HTML reference, personal backup, or engine/schema/knowledge versions. Both reference SHA-256 values were verified before execution.

## Pair cache: reproduced mutation

Static inspection: the M4-era tacticalPairScore wrapper stores a mutable result in openingPairMemo. Later wrappers can change score and notes on that object. A later cache hit may therefore receive a value that differs from what was originally inserted. The key also omits some plan/field/evidence dependencies; this experiment does not certify key completeness.

Local Chromium, offline, full backup imported, zero execution history, known team, six-rival balance preview. Evaluate the same two active members with two different backlines (base-form own members). Snapshot score and serialized notes at insertion and compare on hits and at the end of the operation.

| Mode | Writes | Hits | Hits with mutated score/notes | Entries changed at end | Maximum absolute score drift on hits |
| --- | ---: | ---: | ---: | ---: | ---: |
| Legacy, A then B | 62 | 62 | 1 | 1 | 46 |
| Legacy, B then A | 62 | 62 | 1 | 1 | 46 |
| Defensive copy, A then B | 62 | 62 | 0 | 0 | 0 |
| Defensive copy, B then A | 62 | 62 | 0 | 0 | 0 |

All four runs produced equal serialized selected opening outputs (score, primary, alternative, audit) for each quartet, and zero page errors. One initial reverse-copy invocation exceeded the combined tool budget; its separate retry completed. Mutation is reproduced, but a final ranking or recommendation regression is not. A separate single-quartet run observed three mutated entries at the end and no cache hits. A second preview on GK-01 with a different known team and the full history (336 logs) had 49 writes, 49 hits, zero changed entries/hits. One initial form-name input was not recognized, stopped before analysis, and was excluded.

The experimental copy creates a new result object and a new notes array on insertion and retrieval. It does not deep-clone nested values or correct incomplete cache keys. It is NOT integrated into Engine 52. Do not combine it with the prior action-risk scalar memo until both are characterized independently across builds, fields, Mega branches, history and genuine cold starts.

Reproduction: scripts/probe_pair_cache_ownership.py accepts trusted local HTML and backup, team and six recognized rival names, with optional --history, --copy and --reverse. Run under an external hard timeout. It reports counts and hashes, not raw recommendations. The published revision adds input and output guards to the locally tested prototype; only its syntax was checked remotely. Browser execution of that exact revision is pending.

## Move Knowledge extraction

src/knowledge/move-lookup.mjs accepts a catalog and normalization function. It preserves insertion-order first-match semantics and null on misses. It retains value references (not a deep immutable snapshot), so create a fresh resolver per catalog revision/operation and keep catalog entries read-only. This is a lookup port, not regulation or mechanic-coverage validation.

- Local Node tests: 3/3 passed (synthetic normalized collisions, missing/falsy entries, rebuild after replacing or adding catalog entries).
- Local Chromium differential against effective moveKnowledge with and without _analysisMemo: 575 entries and 3,454 queries per reference, 6,908 comparisons per reference, 13,816 total. Object.is identity comparisons all equal. Queries include case, whitespace and punctuation variants and unknown/null/default inputs. Zero normalized-key collisions in either current reference; synthetic collision behavior separately tested.
- Published module Git blob SHA matches locally tested source: 0fc74341210bc1fa1faeb4370e14ebe7f62bb14d.
- scripts/compare_legacy_move_lookup.py contains the organized comparison harness; exact published revision browser execution pending. No third-party catalog data exported or committed.
- Public CI #34 passed on e9019489c0226204410943b091e54529a5751274.

## Remaining gates

This milestone does not run complete Analyze or Live T1, migrations, full regressions, cold-start suites, or new performance benchmarks. Prior scalar memo remains experimental; field/build/Mega/repeated-search invalidation and nested cache ownership remain unverified. Next: characterize the effective species resolver, including alias and exact-form precedence, and compare all entries before extracting. Keep the current public branch as a development draft, with private source and backup artifacts excluded.
