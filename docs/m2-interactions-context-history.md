# M2.4–M2.6 — Team interactions, explicit battle context and opponent history

## Scope and references

Both original HTML SHA-256 values match baseline.md. Prior CI #84 succeeded at 9f4067a. No original source, personal backup or third-party catalog data was published or modified. The existing capability/mode generator remains local-only; direct publication of the generated scoring module is still pending.

### Team Interaction Analyzer

src/engine/interactions.mjs consolidates the original ally-spread layer and the RR2.5 portable-interaction wrappers. It takes move hydration, ability facts, type effectiveness, speed model/order, item/name normalization, form ability and profile lookup as ports. It retains the legacy score aggregation, limits and explanation records. There are no new species- or team-specific strategic rules. This extraction describes potential interactions, not actual field-state action legality: e.g., Air Balloon intact, terrain duration, Parting Shot outcomes and groundedness still need to be verified by the tactical/forward engine.

Synthetic tests cover terrain/seed/priority/consumer, screens/setup, Fake Out/setup, Helping Hand, entry-value recycling, ally immunities and beneficial procs. Renaming synthetic members preserves the interaction scores; changing the terrain source removes terrain edges.

### BattleContext and history index

src/engine/battle-context.mjs requires explicit gameVersion, regulation, season, knowledgeRevision and decisionTimestamp (epoch milliseconds or timezone-qualified ISO timestamp). It returns a frozen context. historyBeforeDecision filters unavailable or unverified timestamps, timestamps at or after the decision and ineligible logs before indexing. The caller must supply a trusted availability timestamp adapter and eligibility policy. No implicit current clock or active team is read.

src/engine/opponent-history.mjs extracts effective M4/RR2.5 history aggregation, preserving weights for the same eligible input sequence. It builds fresh maps per evaluation, including weighted single-slot and pair Bring/Lead counts, and exposes exclusion counts. Regulation/gameVersion are explicit fields but the preserved weight formula uses season and knowledge revision only. Do not infer direct regulation equality from these weights. Recency still follows input order, as in legacy. The fallback of using the first two recorded rivals when rivalLead is absent is retained for parity; distinguishing inferred from observed leads is a separate pending evidence-quality fix. This index is not the complete opponent model.

The time filter is a new behavior at the new boundary, not a change applied to the legacy engine. It does not certify that the existing backup's createdAt timestamps reflect when every observation was available. Backfilled records, later edits and revealed facts require timestamped provenance and correct replay snapshots.

## Verification

Both SHA-verified HTMLs booted in offline Chromium, imported 336 logs and five teams. The comparison used injected legacy ports and bypassed the operation memo for interaction parity. Five teams across 12 base/Mega configurations; each configuration tests all 15 quartets and 15 pairs.

| Check | I5b | GK-01 |
| --- | ---: | ---: |
| Terrain sources | 72 | 72 |
| Ally spread interactions | 372 | 372 |
| Portable interactions | 372 | 372 |
| Team / quartet aggregation | 192 | 192 |
| Pair aggregation | 180 | 180 |
| RR2.5 weight comparisons | 1,405 | 1,405 |
| Complete index comparisons | 5 | 5 |
| Parity comparisons | 2,598 | 2,598 |
| Differences | 0 | 0 |
| Future-isolation checks | 5 | 5 |
| Page errors | 0 | 0 |

The index comparison serializes the entire weighted maps and summary, using the original 281 integrity-eligible logs per context. For retrospective parity only, createdAt was supplied as the availability adapter with a cutoff after all stored timestamps. The isolation checks compare the same new index with all input rows versus only rows prior to a midpoint cutoff. Exclusion counters are deliberately not part of the parity payload. The fixtures are known-team and synthetic-input checks, not true unseen-team battle replays.

Five new public Node unit tests passed. The initial local run exposed a missing context argument in the new index; it was corrected and all tests plus both browser comparisons rerun. Syntax checks passed for all three new modules and Python comparator. All five published module/test/comparator Git blob hashes match local tested files.

5,196 new differential comparisons plus 10 separate temporal-isolation invariants. Cumulative sampled function comparisons: 479,114; public unit suite now has 38 tests. These counts do not represent battle simulations.

## Reproduction

Use trusted local references and a local-only backup, Python Playwright and Chromium. External process timeout is mandatory; incomplete runs are NOT VERIFIED.

    node --test tests/interactions-history.test.mjs
    timeout -k 2s 65s python scripts/compare_legacy_interactions_history.py <local-backup> <trusted-html>

Repeat for each reference. No individual builds or raw history outputs are printed.

## Limits and next block

No complete Analyze/Live T1, current regulation legality, historical metadata/persistence checks, historical regression suite, true cold-start suite or performance benchmark were executed in this block. No change to Engine 52, Schema 36, or legacy UI. The public source still cannot produce a complete battle recommendation. Opening risk and mutable pair-cache candidates remain experimental.

Next: compose interaction analysis with operation-scoped profile reuse, characterize the full effective opponent preview model and distinguish explicit versus inferred lead observations. Extract matchup profile using explicit context and verified catalog/evidence ports, then Selection/Lead. Continue current-knowledge/provenance review and build temporal regression fixtures before replacing strategy or declaring stability.
