# M4.1 — Hybrid opening search and forward selection

## Scope

Both immutable references match baseline SHA-256. The latest private backup has 336 logs and five teams. Re-read the handoff; Engine 52 / Schema 36 unchanged. Previous CI #135 passed.

- src/engine/opening-search.mjs extracts the effective M4 opening orchestration, M3.4 joint-action beam and RR2.3 mode-risk aggregation. It preserves same-target/split-target pressure, Fake Out denial combinations, strategic moves and spread pressure beyond the top-three beam. Weighted mean and lower-quartile aggregation, first-scenario primary/alternate, Mega/base recursive fallback and audit/forward seeds are unchanged. Its memo and hypotheses are scoped to a newly created search; inputs must remain stable within the operation. The legacy key and mutable audit contract remain intentionally unchanged, not certified safe across arbitrary input changes.
- src/engine/forward-selection.mjs extracts the deferred scenario simulation coordinator and effective RR2.3 bounded feedback (ordinary cap 6, hard-mode cap 12 in the references). It preserves choice-lock audit data and shares the forward seed ownership contract. Detailed M5.1 board simulation remains injected.
- The browser adapter applies/restores openingContext with try/finally. Detailed action candidates, joint scoring, critical mode risk, field derivation, wider tail safety, damage, forward state and Live T1 remain legacy providers. No strategy tuning, no species-specific decisions and no production integration.

Four new local Node tests passed: joint-action beam preservation, robust scenario/risk aggregation and operation-scoped reuse, forward simulation and caps, and field restoration on exceptions. These are synthetic tests, not legal-team or real battle validation.

## Fixture correction

The original M3.6 comparison and initial M4.1 comparator selected the first stored record with previewRivals.length === 6. Direct examination of the imported state in both references shows that record has six slots but only five nonempty names. Its parity result is still valid for that incomplete preview, not a full six-rival fixture. Of 308 records with six slots, 301 pass the stricter check of nonempty recognized names and six distinct canonical identities; this is identity completeness, not current-regulation legality. Other older harnesses with slot-count-only checks need a separate audit. Do not reinterpret their results as verified six-rival previews without checking their actual inputs.

The initial M4.1 comparator (blob 193d0a54c02b2be19b363a78698a1e2b3bc40a67) passed both references: 15 saved rows, 21 deployment modes, 13 forward-evaluated modes, 35 progress yields and selected Live T1 exact match, zero page/unexpected console errors. These two cases are explicitly incomplete-preview characterization.

The revised comparator selects a complete recognized preview from the chosen team's logs, with zero-based --preview-index and optional --keep-history. Its executed and published blob is c81b14a5590d3b9129626072dd5f339cd041c2f5. It requires six distinct canonical rival identities. Control and hybrid run in separate fresh offline Chromium pages, import the same backup, and compare all 15 serialized saved results, counts, progress and selected Live T1 primary, alternative and actions. It substitutes Selection/Lead/Opening/Forward orchestration in memory, not the HTML file; the production tactical mechanics ports remain original. The adapter asserts openingContext is null after Analyze.

## Completed six-rival integration cases

| Fixture | Reference | Execution logs retained | Quartet rows | Deployment modes | Forward modes | Control s | Hybrid s | Result |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Aegis, preview index 0 | I5b | 0 | 15 | 21 | 17 | 30.963 | 31.368 | PASS |
| Aegis, preview index 0 | GK-01 | 0 | 15 | 21 | 17 | 30.592 | 31.156 | PASS |
| Mono, preview index 1 | GK-01 | 336 | 15 | 15 | 12 | 23.394 | 23.401 | PASS |

All three processes exited 0. All 45 saved recommendation rows matched, selected Live T1 matched in each case, progress matched (35, 35, 25), zero page errors and zero unexpected console errors (expected blocked-resource errors excluded). Four new source/test/harness blobs verified against local files, including both revisions of the harness. Concurrent timings are not controlled performance measurements. Do not claim acceleration; the target below 8 seconds remains unmet. Aegis with history removed is still a known team; Mono with full current backup history is a retrospective parity test, not a temporally bounded replay. Six recognized identities do not certify current regulation legality.

## Import integrity recheck

Re-executed the supplied local GK-01 smoke harness against both original references. Node syntax checks: 2/2 scripts each (including dynamic boot source). Chromium teamLabReady true, 336/336 unique historical IDs, five imported teams, Engine 52 / Schema 36, 0 missing IDs, 0 differences across the five metadata fields engineVersion, engineLabel, engineVersionSource, tacticalEngine and knowledgeVersion (1,680 comparisons per reference), zero page errors and unexpected console errors. The smoke harness does not assert every historical field, all migration paths or persistent storage. The report remains private. Original SHA-256 values unchanged. I5b still uses September knowledge; GK-01 is a partial December balance delta, not verified current M-D data.

## Reproduction

Use the trusted local references and backup. Python Playwright + Chromium, with external timeout:
    
    node --test tests/opening-forward.test.mjs
    timeout -k 2s 200s python scripts/compare_opening_integration.py <trusted-html> <local-backup> --team <local-team-key>
    timeout -k 2s 200s python scripts/compare_opening_integration.py <trusted-html> <local-backup> --team <local-team-key> --preview-index 1 --keep-history

No raw plans or backup exported. Incomplete or timed-out execution = NOT VERIFIED. Public CI runs unit tests and syntax checks, not the private browser suite.

## Next functional gate

Extract the detailed tactical pair scoring/forward board mechanics in larger coherent sections and isolate context-dependent caches. Connect remaining opponent and learning ports to an explicit battle snapshot. Then build the local autonomous runtime with legal cold-start fixtures and historical replay boundaries, and controlled performance comparison. No full historical regression suite, unseen legal team suite, persistent storage test, current regulation verification, independent Live T1 refactor or standalone battle app this milestone. Earlier experimental cache optimizations remain unintegrated. No original HTML, backup, personal data or third-party catalog export committed. Draft only.
