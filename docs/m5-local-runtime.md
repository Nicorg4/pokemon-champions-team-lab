# M5.1 — Isolated local hybrid runtime

## Scope and sources

Reopened the technical handoff and inspected both current HTMLs and the private backup. Both HTML SHA-256 values and backup SHA-256 match the registered baseline; the current backup supersedes the older backup described in the handoff (Engine 52 / Schema 36, 336 logs, five teams). Both embedded scripts per original HTML pass node --check. Prior public CI #165 succeeded on e7aa33d.

scripts/local_runtime.py is a one-shot offline command-line adapter, not an autonomous engine. It imports a projected schema-36 backup into a fresh headless Chromium context with external requests blocked and service workers disabled. Its default path integrates the published Selection arithmetic, Selection/Lead, Opening and Forward Selection coordinators (M4.1); the detailed mechanics, learning/knowledge ports and Live T1 are from the trusted legacy reference. M4.2 generated mechanics and M4.3 experimental Tailwind fix are not wired into this CLI. This is a deliberate functional bridge. It does not require interacting with the legacy UI but still boots it internally.

Before import, isolated_backup keeps one selected six-member roster and explicit team/build configuration (including manual synergy/turn maps and ruleProfile if present), plus selected algorithm settings. It excludes other teams, all state logs, accumulated opponent intel, old recommendations, revealed observations, timelines, active draft and performance peak overrides. It does not independently sanitize arbitrary fields inside build objects; use a trusted backup. The mode is zero execution history, not certified historical replay, unbiased legacy scoring or a legal-team validator. The legacy Build Audit readiness flag is reported, not treated as current-regulation legality. Six rivals must resolve to six distinct canonical identities, and an optional explicit Season label is passed to legacy (required CLI argument; not independently verified). The revealed lead is passed to the browser only after Analyze completes, must be two distinct preview identities, and the saved preview JSON must remain unchanged afterward. Each invocation closes its isolated browser context. Output must be a new JSON path under private/, and is serialized before writing. No raw recommendations are printed on successful execution, no original file is modified.

## Reproduction

Requires Python Playwright and Chromium plus a local trusted HTML and schema-36 backup. From the repository root:

    timeout -k 2s 120s python scripts/local_runtime.py <trusted-html> <local-backup> --team <key> --season <label> --rivals <six-names> --reveal <two-names> --out private/run.json

Omit --reveal for preview-only. Add --legacy for the reference path; use a separate output filename. Multiword names need shell quoting. External hard timeout required because Playwright evaluate itself is not a process deadline. A timeout or incomplete output is NOT VERIFIED. Keep outputs and input artifacts out of Git; private/ is ignored. The adapter only accepts the two registered HTML hashes. No production browser build or public standalone runtime is produced.

## Actual checks

Four public Python tests passed (synthetic state projection and preservation of input; missing roster and old schema rejection; private/non-overwrite/non-finite output guard; module-bundle inclusion). The workflow now runs Python unittest discovery as well as existing Node tests and syntax checks. The five modular source Git blob hashes matched develop exactly; both new runner/test blobs also match locally executed files. CI #170 succeeded on f2f781b.

Seven complete offline Chromium invocations exited 0, all with zero unexpected page/console errors or dialogs and legacy build-audit-ready true. Control paths for the first two cases were run with the initial legacy-only runner; the final hybrid runner uses the identical control generator and setup, with the added modular path. No parity is claimed with earlier fixtures that imported history before clearing it.

| Fixture/reference | Mode | Quartets | Deployment modes | Forward modes | Analyze s |
| --- | --- | ---: | ---: | ---: | ---: |
| Aegis I5b | control | 15 | 21 | 9 | 27.577 |
| Aegis I5b | hybrid | 15 | 21 | 9 | 33.022 |
| Aegis GK-01 | control | 15 | 21 | 9 | 27.681 |
| Aegis GK-01 | hybrid | 15 | 21 | 9 | 32.374 |
| New mixed roster GK-01 | control | 15 | 15 | 10 | 18.923 |
| New mixed roster GK-01 | hybrid | 15 | 15 | 10 | 18.482 |
| New mixed roster GK-01 | hybrid, alternate revealed lead | 15 | 15 | 10 | 18.713 |

All three paired comparisons have exact parsed-JSON equality for metadata, full preview including all 15 rows, mode/forward counts, and selected live output. 45 paired saved recommendations, no differences. The additional hybrid invocation for the new mixed roster changed only the revealed lead; the full preview stayed exactly identical and the Live T1 primary changed. The new roster combines six existing imported build records under a new team key with no ruleProfile and empty synergy/turn maps; item names are distinct. It is not a previously stored composition, but its individual builds and catalog priors are known; current legality was not independently checked. No fixture roster or personal backup committed. Timings are concurrent and uninstrumented apart from harness boundaries, not controlled performance comparisons. Target below 8 s remains unmet.

## Historical replay provenance inspection

Inspected the 336 actual log records locally. 234 have a recommendation, 275 an opponent model, 181 a battle timeline, 151 a rosterBeforeReview, and 14 nonempty candidateSnapshot arrays (70 rows). All 336 have integer createdAt values. The candidate rows contain rank, quartet/lead names, T1/alternative, scores, Mega plan, trust, forward/mode-risk and breakdown, not all six historical build records. Timeline own roster and rosterBeforeReview own lists contain names rather than full build snapshots. createdAt is record metadata, not proof of when each observation became available. There may be other archival sources, but these fields alone do not certify full historical build or evidence availability. Do not quietly replay old logs using the current roster and full backup evidence as if they were exact historical snapshots. Label reconstruction/structural tests separately from certified replay. No individual regression ID or historical data exported. No historical tactical invariant declared PASS this batch.

## Remaining limits / next

Engine 52 / Schema 36 and original HTML/backup hashes unchanged after the runs. No full backup migration/persistence recheck this batch (runner deliberately imports only projected data), current regulation or learnsets verification, historical regression suite, genuine legal unseen-team suite, controlled performance benchmark or standalone engine. The M4.2 board simulator and M4.3 candidate still require a separately verified integration. Next prioritize making the CLI runtime consume those generated mechanics and isolate remaining damage/action/learning ports; add immutable decision-time build/evidence snapshots and controlled regression/performance gates before a new production release. Do not confuse the local CLI with the final deployable application.
