# M6 — Browser-free local compatibility runtime

## Sources and scope

Reopened the attached technical handoff, original Engine 52 / Schema 36 I5b HTML, GK-01 partial knowledge delta HTML and current backup. Both original HTML SHA-256 values and the 336-log, five-team backup hash still match baseline. The handoff's older backup is superseded by the current attached data. Both original embedded scripts per reference pass node --check. Prior CI #182 passed on 0abbe66. No strategy tuning or current-regulation data changes.

## M6.1: Node compatibility kernel

scripts/node_kernel.py extracts the exact original dynamic boot source from SHA-allowlisted HTMLs. It replaces DOM element binding, removes three top-level UI registrations and the event-binding section, skips startup render/observation datalists, removes persistence/rendering from the Analyze publication tail while retaining saved recommendation rows, and exposes migration exceptions instead of silently swallowing them. The rest of the source (including unused UI functions and the legacy catalogs) remains. Directly invokes migrateState, rebuildOpponentIntel and normalizeTeamBuilds on a projected no-history input. This is a transitional compatibility kernel, not a clean independent tactical engine.

scripts/build_node_bundle.py creates a deterministic local private JSON bundle. Runtime checks exact kernel and mechanics SHA-256 values against the reference registry; modified or unknown source is rejected before execution. Kernel bytes: I5b 1,604,144, GK-01 1,608,470; their digests are recorded in KERNEL_HASHES. Both use the same M4.2 generated mechanics (55,971 bytes, SHA-256 024aeef50cfb05dec500c7da927feaae9676498a0f5362f24d003c873b8ca194). Both kernel and mechanics strings pass node --check for each bundle. Do not publish generated bundles or source: they contain third-party catalog data.

scripts/node_worker.mjs hosts the kernel in a Node 22 compiled function with a fresh VM context, no DOM, browser API or persistent storage supplied. The window alias is a compatibility object, not a browser. node:vm is NOT a security sandbox. Only use the exact locally verified bundle and trusted repository source. Do not expose the worker or its code-bearing protocol to arbitrary remote/untrusted input. Two exploratory host variants (global VM and compiled-function closure) matched the mixed-roster control; selected the latter because observed Analyze was 26.69 s vs 32.07 s in those exploratory runs. These are single observations, not controlled benchmarks.

scripts/node_runtime.py projects the existing backup before importing, constructs the private bundle/ports, runs the published Selection, Lead, Opening and Forward coordinators and M4.2 generated mechanics. The remaining tactical, knowledge and learning providers still live inside the locally generated legacy kernel. Current Node host is tested on Linux, uses selectable subprocess pipes, requires Node 22 and Python 3, and does not require Playwright or Chromium at runtime. A fresh process is used per invocation. Once generated, only the bundle, repository code and the requested build configuration are needed; the original HTML does not need to be loaded at execution. The full HTML is still needed to generate the local bundle. No deployable public bundle, independent catalogs or complete module-only engine yet.

## M6.2: phased protocol and replay

The parent sends initial config with no revealed lead; receives actual effective builds/config; captures detached preview inputs; sends Analyze authorization; receives completed preview; then sends reveal or finish. The reveal is never part of the initial message. Existing PREVIEW/REVEAL checks enforce 15 distinct quartet rows, two valid selected leads per quartet and unchanged saved preview after Live T1. Worker communication is line-framed with 16 MiB limits, shared deadline, exit/phase/diagnostic checks, no shell and process cleanup on failure. Output files must be new JSON paths under private/. No success on timeout.

Linked decision records include reference, generated kernel, mechanics, coordinators, worker, adapter, runner, snapshot, bridge hashes and Node version. The host captures before authorizing Analyze, then separately captures the reveal request. These are local content digests, not digital signatures, externally authenticated time, full historical evidence availability or complete runtime/environment pinning. Replay uses the projected backup embedded in the saved record, verifies outputs and input/provenance fields, and does not load the original backup. The CLI still represents a one-shot request, not a persistent user-interactive battle session. Old browser snapshots retain their original format.

## Completed functional gates

Used completed M5.2 browser outputs as controls with identical projected backup, effective state, preview, season and requested revealed lead. scripts/compare_node_records.py independently checked both stored record digests, inputs, source reference/coordinator identity and all compared outputs. All three Node executions exited 0, no unexpected diagnostics. Full 45 saved recommendation rows, metadata, effective configuration, mode counts, selected Live T1 and generated call counts match exactly. Counts are not simulated battles or individually differential-checked values.

| Case | Reference | Quartet rows | Deployment modes | Forward modes | Board calls | Risk calls | Joint calls | Analyze s |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Aegis | I5b | 15 | 21 | 9 | 33 | 519 | 8,465 | 44.956 |
| Aegis | GK-01 | 15 | 21 | 9 | 60 | 519 | 8,492 | 48.811 |
| Mixed roster | GK-01 | 15 | 15 | 10 | 36 | 360 | 5,729 | 32.461 |

Additional complete Node runs: replay mixed record from embedded inputs, 15 rows/full Live T1/inputs/counts identical (31.438 s); preview-only mixed record, same 15 rows, live and reveal record null (31.866 s). Both exited 0. All five final full invocations verified. Concurrent timings are not a controlled browser-vs-Node performance comparison; no claim of speedup from removing Chromium. Mixed composition uses six builds previously present in backup, without ruleProfile or manual synergy/turns. Not verified legal in current regulation. Zero execution history rather than truly unseen legal team or historical replay.

Four new Python tests passed (13 total): unrecognized/mutated bundle rejection, actual subprocess deadline and cleanup, wrong phase/early exit, real Node artificial-kernel phase handshake including premature reveal rejection. All local Python scripts compile; node worker syntax passes. Public CI #193 passed: 64 Node tests plus 13 Python tests. Seven published source/test/comparator/probe blobs match the executed local files exactly. Public CI does not run private bundle/browser comparisons.

## M6.3: separate audited risk-cache experiment

scripts/probe_node_risk_cache.py patches the generated module only in memory, as a diagnostic. No modification to the verified production bundle or default Node runtime. It measures repeated rr24ActionEraseBeforeActRisk computations during opening searches. The candidate uses nested WeakMaps keyed by opening-context object, board array and action object identity; bypasses non-opening contexts. The audit variant recomputes every cache hit and asserts Object.is equality of the scalar, then the cached variant skips those recomputations. Both must match the saved Node control's entire preview, selected Live T1 and generated call counts. Context assumptions and legacy provider mutations mean this is not yet a general safe cache contract.

Two sequential audit/cached pairs completed successfully on GK-01, same instrumented harness, no competing test processes deliberately launched during each pair. Single run per variant, not a repeated statistical benchmark. Helper time includes preview and live calls; Analyze time is preview only.

| Case | Audit Analyze s | Cached Analyze s | Reduction | Calls | Repeated hits verified | Audit helper ms | Cached helper ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mixed roster | 27.622 | 14.269 | 48.34% | 10,844 | 8,010 | 17,881 | 4,698 |
| Aegis | 43.904 | 19.139 | 56.41% | 16,461 | 12,036 | 33,267 | 8,623 |

20,046 exact repeated-hit checks, zero mismatches. Both saved recommendation sets and Live T1 identical in audit and cached paths. These results are specific to the tested scenarios and audit-recompute control, not an acceleration measured against the normal uninstrumented runtime. Does not establish safe reuse across field/build/revelation changes, historical scenarios or broader teams. Keep candidate experimental; no default cache change. Goal below 8 s still unmet.

## Reproduce locally

Run from repo root on Linux with Python 3 and Node 22. Inputs and outputs under private/ or other trusted local locations, never commit raw records or generated bundles. Multiword names shell-quoted.

    python scripts/build_node_bundle.py <trusted-html> private/engine.json
    python scripts/node_runtime.py private/engine.json --timeout 150 analyze <local-backup> --team <key> --season <label> --rivals <six-names> --reveal <two-names> --out private/node-decision.json
    python scripts/node_runtime.py private/engine.json replay private/node-decision.json
    python scripts/compare_node_records.py <M5.2-browser-control-record> private/node-decision.json
    python scripts/probe_node_risk_cache.py private/engine.json private/node-decision.json
    python -m unittest discover -s tests -p 'test_*.py'
    node --test tests/*.test.mjs

Omit --reveal for preview only. For the browser control use the prior local_runtime.py with --generated-mechanics and matching inputs. Do not count incomplete/timeout as a pass.

## Next / limits

The new host removes Chromium/HTML at execution, not the dependency on extracted legacy source at bundle generation. Legacy UI functions remain dormant inside the kernel. Known undefined Tailwind projection branch remains unchanged; M4.3 semantic candidate is not integrated. No independent damage/action/learning modules, current regulation and learnsets verification, full historical regressions, truly legal unseen-team suite, full backup migration/persistence recheck, real-browser boot on a new production HTML, or controlled multi-run performance certification this iteration. No production stable release. Engine 52 / Schema 36, original HTMLs, backup and main untouched. No private data/catalogs committed.

Next: reduce/replace compatibility-kernel ports by domain, strengthen structured persistence/learning and evidence snapshots, expand legal cold-start and reconstructed historical regression gates, validate safe cache scope and optimize toward 8 s. Build a thin application interface around the Node process only after the runtime contract is established. Keep PR draft.
