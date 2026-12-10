# M3.6 — Full Selection + Lead integration

## Goal

Move from isolated function characterization to a runnable hybrid pipeline. Both original references and the 336-log, five-team private backup were inspected again. Their registered SHA-256 values match; both original HTML scripts (including the text/plain boot source) pass node --check in each reference. Engine 52 / Schema 36 are unchanged. Prior CI #128 passed.

## Implementation

src/engine/selection-search.mjs composes scoreSelectionMode, forwardGate and injected Lead and legacy evaluation ports. It enumerates quartets and Mega modes, evaluates every candidate lead, applies the bounded forward gate, re-resolves Mega mode, computes relative weights and ranks the results, including explanation fields and trust. It exposes a generator with progress yields; it has no direct browser, persistence or current-clock dependency.

The current legacy code declares preForwardScore but does not store it on the result object; its initial sort by that absent field leaves mode order unchanged. Preserve that order until the forward pass rather than silently correcting the reference and changing the order of calls to mutable legacy caches. This is a documented legacy flaw, not a verified ranking regression. The new coordinator assumes its input team/context and injected ports remain stable even between yields. It preserves the circular legacy _rr22Modes result structure and mutation contract for now.

The coordinator is not a standalone tactical engine. monScores, deployment adjustments, rules, learning, calibration, opening evaluation and forward simulation still arrive from the legacy application; Live T1 itself is unchanged.

## Integration evidence

Two independent public Node tests passed locally: a six-member synthetic team with two Mega candidates yields 15 quartets, 21 modes, 126 lead-pair evaluations, all six dual-candidate Mega alternatives and normalized ranking weights; empty roster yields no work. These are synthetic control-flow tests, not competitive builds or a true legal cold-start test.

scripts/compare_selection_integration.py actually runs the original generator and then a hybrid in a fresh Chromium page, replacing only the orchestration section of calculateSteps in memory with the published coordinator and the previously published createLeadSearch. It keeps the original initialization and publication tail, and uses the same explicit fixture session ID, own Aegis roster and first stored six-rival preview. Both pages import the full backup, then clear execution history and opponent intel before Analyze. After completion, the first two preview rivals are revealed as lead and the existing tacticalLivePlan is called. Full saved recommendation rows are compared as parsed JSON (all 15, including scores, lead, T1, alternatives, audits, Mega plan and forward summaries), as well as mode/forward counts, progress yields and Live T1 primary, alternative and cockpit actions.

| Result | I5b control | I5b hybrid | GK-01 control | GK-01 hybrid |
| --- | ---: | ---: | ---: | ---: |
| Imported logs | 336 | 336 | 336 | 336 |
| Imported teams | 5 | 5 | 5 | 5 |
| Distinct quartets | 15 | 15 | 15 | 15 |
| Deployment modes | 21 | 21 | 21 | 21 |
| Forward evaluated modes | 13 | 13 | 13 | 13 |
| Analyze seconds | 21.935 | 22.021 | 22.071 | 21.320 |
| Page errors | 0 | 0 | 0 | 0 |
| Unexpected console errors | 0 | 0 | 0 | 0 |

Both comparison processes exited 0. Per reference, all 15 saved recommendations, 35 progress yields, and the selected Live T1 values matched exactly. Aggregate mode counts also match. This is a single paired known-team preview per reference, with execution history removed, not the full suite; it does not establish equality of every internal candidate object or tactical correctness. Console errors for expected blocked network resources are excluded. Timings are from concurrent reference processes, not a controlled speed benchmark. The 8-second target remains unmet. Both code/test/harness dependencies from the prior branch and the three new files were compared to locally executed Git blob hashes. No original HTML changes, personal data or third-party catalog export committed.

## Reproduce

Use local trusted reference HTML and backup only, Python Playwright and Chromium. External hard timeout is mandatory; incomplete comparison = NOT VERIFIED.

    node --test tests/selection-search.test.mjs
    timeout -k 2s 130s python scripts/compare_selection_integration.py <trusted-html> <local-backup> --team <local-team-key>

Repeat separately for each reference. No recommendations or personal history are printed. Public CI runs the synthetic unit and syntax tests, not the private Chromium comparison.

## Next

Prioritize functional migration over additional isolated helpers: isolate the opening/tactical action search, compose opponent preview and tactical evaluation with explicit scoped context, then replace legacy forward/learning ports. Add multiple independent known/unknown-team previews and historical replay gates. A standalone public engine and deployable app remain pending, as do current regulation verification, full migrations/history-metadata parity, persistent-origin storage, full historical and legal cold-start suites, and performance optimization. Previous cache candidates are still experimental. No merge or stable release.

## Follow-up fixture correction (M4.1)

The original comparator selected the first log with six preview slots; direct imported-state inspection found only five nonempty names in that fixture. The original paired output equality is valid but does not establish full six-rival preview coverage. M4.1 introduced a stricter selector (six recognized, canonically distinct rivals) and passed full paired tests in both references with Aegis, plus Mono on GK-01 with history retained. See [M4.1](m4-opening-forward-integration.md) for exact results and limits.
