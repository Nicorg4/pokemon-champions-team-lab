# M1.3 — Opening search cache experiment

Status: experimental only. No changes to the two legacy HTML files, the personal backup, or engine/schema/knowledge versions.

## Evidence and hypothesis

The effective opening evaluator is the M4 implementation wrapped by RR2.3. It already memoizes openings by quartet, form and lead. The later RR2.5 joint turn adjustment repeatedly invokes rr24ActionEraseBeforeActRisk for each action in multiple joint candidates. This scalar calculation loops over threat rows, move order and potential Mega speed branches.

Test a narrow memo: WeakMap keyed by the *identity* of the current openingContext, then board array, then action object. Do not share across contexts or with live evaluation. No changes to search breadth, scoring formulas or probability weights. The control mode calculates each repeated value and asserts Object.is equality; candidate mode returns the previously computed number. Each run starts with a fresh browser and executes calculate synchronously. This assumes no mutation of relevant context/actions during a synchronous hypothesis; it is not a general cross-session cache.

## First paired experiment

Trusted Engine 52 I5b reference, local complete backup imported and execution history cleared; same known six-member team and six-rival balance preview in both fresh Chromium sessions, network blocked. These are instrumented local timings, not uninstrumented product benchmarks.

| Metric | Control (recompute) | Candidate (reuse) |
| --- | ---: | ---: |
| Analyze wall seconds | 38.47 | 16.95 |
| Risk helper calls | 16,398 | 16,398 |
| Repeated object-context combinations | 12,036 | 12,036 |
| Risk helper inclusive milliseconds | 29,207.6 | 7,871.0 |
| Opening calls | 186 | 186 |
| Existing opening memo hits | 6 | 6 |
| Result rows | 15 | 15 |
| Page errors | 0 | 0 |

All repeated control-mode scalar results were exactly equal. All 15 serialized recommendation rows and the Live T1 primary, alternative and cockpit actions were equal between control and candidate. Wall time decreased 55.9% in this single comparison; 73.4% of risk calls reused values. Both timings exceed the 8 s target. This is a single known team without execution history, not a full cold-start validation, statistical benchmark, tactical correctness check, or release gate. Instrumentation itself adds overhead. Do not compare directly with the M1.2 timing as if the environments and measurement methods were identical.

## Second paired experiment (partial)

Different known team, six-rival Trick Room-oriented preview, zero execution history, one quartet in base form. The first attempted input used unrecognized form aliases and stopped before analysis; after correction both runs completed. Control 2.98 s, candidate 2.54 s; 564 risk calls each, 418 repeated combinations, all scalar rechecks equal. Risk helper inclusive time 885.6 ms vs 261.1 ms. The serialized selected lead, runner-up pair and score, primary/alternative, opening audit and mode-risk data were equal; zero page errors. This is a one-quartet comparison only; no full Analyze or Live T1 for this case. Two known teams are not an unseen-team suite.

## Separate audit finding

The legacy openingPairMemo caches a mutable result object before later tacticalPairScore wrappers. Some outer wrappers mutate score and notes on returned objects. That creates a plausible cache ownership/ordering risk. Static inspection supports the risk, not a demonstrated ranking defect in this run. Do not combine a fix for this with the scalar cache experiment. Characterize aliasing and order dependence, then use immutable values or copy-on-write with differential tests. Existing control/profile cache keys also deserve a field/evidence dependency audit before expanding reuse.

## Local reproduction

The published scripts/probe_opening_cache.py is the organized version of the local probe, with extra input and output-path guards. CI syntax-checks it; its exact published revision has not yet been browser-run. Run with trusted local inputs, Playwright/Chromium and an external hard timeout:

    timeout -k 2s 80s python scripts/probe_opening_cache.py <trusted-html> <local-backup> --team <key> --rivals <six names> --out private/control.json
    timeout -k 2s 80s python scripts/probe_opening_cache.py <trusted-html> <local-backup> --team <key> --rivals <same six names> --candidate --out private/candidate.json

Compare rows and live values as parsed JSON, not timing metadata. Output includes local recommendation snapshots; do not publish it. Incomplete runs are NOT VERIFIED. Single-quartet mode is exploratory and does not test complete Analyze or Live T1.

## Integration gate

Keep this as a probe until paired runs over mechanically different teams, fields, Mega modes, revealed evidence and build changes are clean. Test repeated searches and reset behavior; test scalar stability with real historical context as well as zero history. Repeat timing without profiling and run the complete historical regression and cold-start suites before integrating. No production cache change or merge in this milestone.
