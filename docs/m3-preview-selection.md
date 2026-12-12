# M2.7–M3.3 — Opponent preview, evidence ports and Selection arithmetic

## Scope

Both exact SHA-verified HTMLs and private backup remain unchanged. Public modules: opponent-preview.mjs (combination enumeration, matchup signal aggregation, opponent Bring/Lead aggregation and scenario distribution); lead-observations.mjs (new separate quality classification); preview-evidence.mjs (bounded legacy-parity evidence providers); selection-score.mjs (pre-forward own Selection arithmetic and forward contender gate). No changes to strategic weights, species-specific decisions, engine or schema. These are components, not a complete battle engine. Motif, matchup-fit and adaptive opponent knowledge ports are still injected legacy functions; they can read history independently. The full predictor is NOT certified temporally isolated merely because its explicit history-count ports are bounded.

## Results

Both references booted in real offline Chromium and imported the local backup (336 logs, 5 teams). First preview comparator used five complete stored previews, five own teams, each with/without execution history (10 contexts per reference). Matched complete serialized Maps/Sets and results: 49 combination checks, 20 matchup, 10 Bring model, 10 all lead pairs, 10 lead distributions, 10 opening scenario sets per reference (109). New bounded provider comparator repeated those 109 checks with explicit fixture season, plus 570 legacy evidence query comparisons and 570 temporal invariants per reference. All passed, zero differences and zero page errors. The 570 temporal comparisons per reference compare queries against the same input truncated at midpoint vs all input filtered by cutoff. Some cases repeat prior inputs to characterize composition.

The evidence comparator initially failed with Missing season when history was cleared. The fixture now supplies an explicit season from its corresponding stored team context (or fixture-only fallback) to both implementations. No partial run counted as pass. createdAt used only for retrospective comparison, not proven observation-availability metadata. Providers require deterministic trusted adapters and preserve RR2.5 weights and both distinct M4/RR2.5 denominators. New lead-observations classifier requires confirmation from a caller; a stored explicit array alone does not imply observation. Unknown/malformed explicit input cannot fall back to inferred evidence; missing or empty explicit lead may be inferred. Quality classes not yet used for predictor scoring.

Selection arithmetic comparator instruments the exact existing calculateSteps in memory, captures actual inputs from a single known-team zero-history Analyze, and checks the extracted result and forward-gate threshold without changing legacy outputs. Both references completed 15 mode score checks and one gate check; 15 unique quartet rows, zero page errors, effective penalty bound 12. Observed times 20.888 s and 21.004 s in concurrent Chromium runs, not a controlled performance benchmark. The legacy comment about universal -6 is stale: RR2.3 uses ordinary cap 6, hard cap 12. The gate protects the #1 under a penalty-only bound; lower ranks and alternate Mega choices are not necessarily fully evaluated. The new arithmetic has not replaced production Selection. Live T1 not run in this batch.

Totals: 218 first preview comparisons + 1,358 composed preview/evidence comparisons + 32 in-situ Selection comparisons = 1,608 new differential checks, zero differences, plus 1,140 temporal query invariants counted separately. Cumulative sampled differential count 480,722. Fourteen new synthetic local tests pass (52 public tests total); all new module/script syntax checks pass; Git blob hashes for all 11 new code/test/comparator files match locally executed bytes. One initial unit test used exact equality for a decimal represented with floating point error; corrected the assertion tolerance, not production arithmetic. Malformed non-array lead evidence additionally tested. Prior CI #95 success; latest CI tracked separately.

## Reproduce

Use trusted local artifacts and hard process timeout. Run each reference individually for reproducible timing:

    node --test tests/*.test.mjs
    timeout -k 2s 65s python scripts/compare_legacy_preview.py <local-backup> <trusted-html>
    timeout -k 2s 65s python scripts/compare_legacy_preview_evidence.py <local-backup> <trusted-html>
    timeout -k 2s 80s python scripts/compare_legacy_selection_score.py <local-backup> <trusted-html>

No personal output printed beyond aggregate counts. Incomplete/timeout = NOT VERIFIED. No current M-D legality verification, full historical regression/cold-start suite, persistence or historical metadata validation in this batch. Performance target still unmet; prior cache candidates not integrated. Generated Capability/Mode bridge remains local. Public repository not yet standalone executable.

## Next

Extract opponent capability and pair motif providers, then eliminate any independent unbounded history reads from those ports; connect scoped team interactions and own Selection/Lead orchestration with exact score and recommendation parity. Add historical replay snapshots and legal unseen-team fixtures before tuning or release. Keep PR draft and main intact.
