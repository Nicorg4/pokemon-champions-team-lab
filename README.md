# Pokémon Champions Team Lab

Competitive doubles team analysis, battle simulation and explainable tactical recommendations.

**Status: Competitive Trial 0.1.0-rc.1 (M32.3 candidate), on develop.** The native workspace supports building a team, analysis, live T1 adaptation, optional decision journaling and replay without the original HTML or a compatibility bundle. A locally generated, hash-verified secondary catalog is required. M23 is the Trial default for normal play through Live T1; M31 is an opt-in integrated experimental policy with separate revisioned feedback and replay. M16 remains available as control. None is certified against legacy history or the official game. The original compatibility path remains separate.

## Product goal

Enter six legal builds and six opponents, even with zero own match history. Obtain Bring 4, lead, primary and alternative turn-one actions, and an adaptation after revealing the opposing lead. Predictions are hypotheses, not guarantees.

## Competitive Trial 0.1 candidate

The first source-only candidate passed clean extracted-package setup, real
pinned catalog generation, Chromium play workflow, restart and semantic
replay. See [installation guide](docs/m26-trial-01.md) and [measured validation](docs/m26-validation.md).
The latest tested package is the artifact of [run 48905765800](https://github.com/Nicorg4/pokemon-champions-team-lab/actions/runs/48905765800)
at commit `c4c1d36cfcd4f02d6d981df63fbb549d5893abce` (seven-day artifact retention). See [M32 performance checkpoint](docs/m31-tactical-parity.md) for the controlled A/B comparison, integrated validation and limitations.
It is source-only, not an official installer or a stable release.

## Competitive trial setup

After a one-time trusted catalog preparation, adopt the inert data and
optionally copy a legacy backup byte-for-byte:

```sh
python3 scripts/prepare_trial.py --catalog /path/to/showdown-md.json --sha256 COMPILER_PRINTED_SHA256 --backup /path/to/backup.json
python3 scripts/trial.py check
python3 scripts/trial.py
```

Omit `--backup` for a new workspace. The setup never replaces a different
existing input or config. The trial preselects M23 and two workers when
the browser reports at least two logical processors; sequential and
four-worker modes remain available. Save the preview before Live T1,
then record reveal and qualitative feedback. See [M25](docs/m25-performance-and-preparation.md)
for the fresh catalog build option, benchmark and private review commands.
No upstream code is executed during everyday play.

To try the integrated candidate, open Settings and select M31 before Analyze. It chooses among M23 finalists using a training-only gate and retains the chosen selection at reveal. M23 remains default. M31 is experimental, slower than the target, and does not activate Learning or historical priors. Stored previews and reveals retain their engine revision.

See [M24 trial guide](docs/m24-competitive-trial.md) for session recovery and full evidence export. Linux/macOS or WSL inside its Linux filesystem; native Windows is not supported yet.

## Start the independent native workspace

Use the isolated pinned source build in [M15 catalog setup](docs/m15-native-catalog.md) once to generate the latest catalog. The usual local application needs only Python 3 and a browser; it does not execute the upstream simulator or legacy HTML.

```sh
node scripts/showdown-source.mjs catalog private/showdown-source private/catalog/showdown-md.json
python scripts/data_workspace.py --catalog private/catalog/showdown-md.json --catalog-sha256 PRINTED_SHA256 --native-journal private/native.sqlite3
```

Replace PRINTED_SHA256 with the exact value emitted by the compiler.
Open the loopback URL printed by the server. An optional positional backup path
enables read-only history and build copying. Omit --native-journal for an
ephemeral workspace. See [native runtime scope, verification and replay](docs/m16-m18-native-runtime.md). Regenerate old catalogs to obtain native effect metadata.

For the consolidated workflow, select **M23 · candidato unificado** in the engine selector before Analyze. It automatically evaluates reserves, refines the winning quartet's lead, then uses a broader Live T1 search. Accuracy, T2 and withheld responses are diagnostics of the same two recommended plans; they do not rerank them. Journal and replay use the same M23 revision. See [M23 consolidated candidate](docs/m23-unified-candidate.md).

In the M16 control mode, after standard Live T1, the opt-in **Comparar con reservas** button evaluates
hard switches and supported pivots against all six unseen opponent reserve
pairs per lead hypothesis. It is a separate diagnostic and export, not the
journaled recommendation. See [M19](docs/m19-reserves.md).

M20 adds **Comparar cuartetos con reservas** before reveal and **Explorar T2**
after Live T1. The latter also compares base-accuracy sensitivity of the two
M19 finalist plans. These are separately exported diagnostics; the M16
journal and default recommendation remain unchanged. See [M20–M21](docs/m20-m21-decision-comparison.md).

M22 adds **Auditar apertura** in Live T1 (wider bounded candidate pool,
common rival response set and withheld-response check) and **Evaluar los
seis leads** for an explicitly selected quartet before reveal. The user
may load the refined selection into Live without rewriting the original
M16 preview. See [M22](docs/m22-opening-coverage.md).

For private A/B review, use the explicit current-build case pack format in the M23 documentation:

```sh
node scripts/compare_native_private.mjs private/catalog/showdown-md.json PRINTED_SHA256 private/cases.json private/new-review.json
```

No logs or builds are uploaded; the report is a new private file, not historical replay certification.

## Development

- [Architecture and migration](docs/architecture.md)
- [Baseline registry](docs/baseline.md)
- [Roadmap](docs/roadmap.md)
- [Testing policy](tests/README.md)
- [M1.2 mechanics and performance results](docs/m1-mechanics-performance.md)
- [Proposed knowledge contract](docs/knowledge-contract.md)
- [Local legacy setup](legacy/README.md)

The initial local inspector requires Python 3 and Node.js. It verifies exact reference hashes and parses the two embedded JavaScript scripts with Node.

```sh
python scripts/inspect_legacy.py private/legacy/pokemon_champions_team_lab_engine52_rr25dev_i5b_aegis.html --reference i5b
python scripts/inspect_legacy.py private/legacy/pokemon_champions_team_lab_engine52_i5b_gk01_partial.html --reference gk01
```

The extracted domain modules can be tested with Node 22: `node --test tests/*.test.mjs`. See the M1.2 results for the local differential and browser diagnostic commands.

Private artifacts are not distributed through this repository. A static check is not a battle regression, legality check or release certification.

## Local browser-free runtime (M6)

On Linux, with Python 3, Node 22, the exact trusted HTML and a local schema-36 backup:

```sh
python scripts/build_node_bundle.py private/legacy/reference.html private/engine.json
python scripts/node_runtime.py private/engine.json --timeout 150 analyze private/backup.json \
  --team TEAM_KEY --season SEASON_LABEL \
  --rivals RIVAL1 RIVAL2 RIVAL3 RIVAL4 RIVAL5 RIVAL6 \
  --reveal RIVAL1 RIVAL2 --out private/decision.json
python scripts/node_runtime.py private/engine.json replay private/decision.json
```

Replace placeholders with actual local values; quote multiword names. Omit reveal for preview only. The HTML is needed for bundle generation, not for each Analyze. Generated bundles and snapshots must remain private. This is a zero-execution-history runtime, not a current-legality validator or production release. The compatibility VM is not a security sandbox; only use verified source. See [M6 runtime and verification](docs/m6-node-runtime.md) for scope, exact comparisons and the separate experimental risk-cache probe.

## Interactive sessions and persistence (M7)

After creating the same private Node bundle, start a local session with the standard uncached path:

```sh
python scripts/session_runtime.py private/engine.json private/backup.json private/sessions.sqlite3 \
  --team TEAM_KEY --season SEASON_LABEL --regulation REGULATION_LABEL \
  --rivals RIVAL1 RIVAL2 RIVAL3 RIVAL4 RIVAL5 RIVAL6
```

The CLI prints the preview before requesting two revealed slot indices. Press Enter to finish without a reveal. The private journal records the preview, completion and optional explicit feedback. Use `python scripts/journal_cli.py --help` for inspection and feedback, and `python scripts/replay_session.py private/engine.json private/sessions.sqlite3 SESSION_ID private/replay.sqlite3` to re-execute a recorded decision.

A separate **experimental** combined-cache candidate is available with the same inputs through `scripts/fast_session_runtime.py`. Its default is audit (recompute every hit); explicitly add `--cached` for fast execution. Four tested previews completed in 5.08–7.93 s with full output parity, not a general performance or competitive certification. The normal runner is unchanged.

Before migration, preserve raw bytes with `python scripts/backup_archive.py private/archive.sqlite3 add private/backup.json`. The archive is separate from the session journal and does not import historical evidence into learning. Legacy normalization can reclassify old adherence, so raw evidence must remain available.

See [M7 verification and limitations](docs/m7-session-performance-persistence.md). Private storage is not encrypted; use trusted local files. Regulation and Season arguments are caller labels, not verified legality. Neither candidate nor standard bridge is a public deployment.

## Local application (M8)

With the private Node bundle and backup prepared as above, launch the experimental single-user interface:

```sh
python scripts/local_app.py private/engine.json private/backup.json private/sessions.sqlite3 --port 8765
```

Open the printed loopback address in your local browser. Choose a saved team, enter six rival names, run Analyze, reveal the opponent lead and optionally save actual feedback. The interface can reopen recent journaled decisions. Normal mode is the default; fast mode is experimental and explicit. The new read-only shadow-learning view matches feedback available before the recorded decision; it never adjusts scores.

The app binds only to 127.0.0.1; do not expose it to other users or the internet. It now supports creating and revising builds (M9), but does not independently certify current legality. Local API integration was verified with real decisions; offline Chromium UI smoke passed with synthetic replies. Direct Chromium-to-loopback integration was blocked by the test environment and is not yet verified. See [M8 verification](docs/m8-local-app-shadow-learning.md).

## Team Builder (M9)

The local app can start with an existing backup or a separate empty schema-36 input containing `{"state":{"engineVersion":52,"dataSchemaVersion":36},"teams":{}}`. Do not replace an existing backup with this example. Use **Equipo nuevo** or **Copiar equipo seleccionado**, enter six builds, validate locally, and save as a new revision. Revisions are stored separately under the journal's private sibling directory `team-drafts`; optionally supply `--drafts private/my-drafts`. The input backup is read-only. Revisions are tied to the reference bundle hash, and do not inherit manual team rules or historical learning.

The editor checks the local stat budget, four moves, unique canonical identities/items, known ability/nature and local Mega compatibility, and displays coverage warnings. Its Build Audit is not a complete M-D validator. Different forms of a species still need National Dex Species Clause validation. Missing and stale current game data remain a release blocker.

See [M9 builder and regression verification](docs/m9-team-builder-validation.md) and the [M-D source baseline](docs/m9-md-source-baseline.md). The standard runner remains the default, and the faster path remains opt-in.

## Partial M-D knowledge candidate (M10)

A separate, validation-only data overlay for the exact GK-01 bundle is available. It uses seven hash-pinned local text projections derived from the identified Showdown revision and official item/balance publications. Obtain the separately supplied projection package and extract it under `private/md`. Do not replace the original bundle or enable this candidate for normal learning sessions.

```sh
python scripts/check_md_candidate.py private/node-gk01-bundle.json private/md
python scripts/md_candidate.py private/node-gk01-bundle.json private/md audit private/md/authored-example.json
```

See [M10 candidate and verification](docs/m10-md-knowledge-candidate.md) for analyze/replay commands, source limits, Species Clause and Mega mapping checks, and actual performance. The full M-D official roster and effects are not certified; the default application remains unchanged.

## M-D damage and validation app (M11)

Reuse the M10 projection package and exact GK-01 bundle. The separate M11 candidate adds the typed offensive-stat effects of Transistor and Dragon's Maw, and exposes officially listed type-boosting items already supported by the generic damage formula.

```sh
python scripts/check_md_damage.py private/node-gk01-bundle.json private/md
python scripts/md_local_app.py private/node-gk01-bundle.json private/md private/backup.json private/md-validation.sqlite3 --port 8765
```

Open the printed loopback address locally. Use a separate validation journal and drafts. The M-D UI defaults to audited mode; the cached candidate is optional. It displays known rule errors, unknown eligibility and unsupported effects, and rejects feedback. It does not certify current legality or full simulation. The standard local app and M10 replay path remain unchanged. See [M11 verification](docs/m11-md-damage-app.md) for results, replay and limitations.

## M12 state mechanics and Tailwind validation

The resolved entry-state module models explicit Commander, Special Order, Costar, Download, Slow Start and Order Up events. It is tested against the real damage calculator, but is not yet connected to automatic rankings. Unsupported-ability guards remain active.

A separate M11-derived Tailwind validation/replay session connects the existing projection repair to actual forward search. Use the trusted GK-01 bundle and M10 projection:

```sh
python scripts/check_entry_state.py private/node-gk01-bundle.json private/md
python scripts/check_md_tailwind.py private/node-gk01-bundle.json private/md
```

See [M12 verification and reproduction](docs/m12-entry-state-tailwind.md), including complete candidate comparisons, journal replay and historical Mega slot reconstruction. Neither the normal local app nor the M11 validation web app activates M12 automatically.

## M13 resolved-state projection (partial)

The detached entry-state ports and ordered plan executor project action eligibility, actual foe targets, damage stages, speed factors and explicit branch transitions. A scoped Slow Start damage diagnostic and an opt-in audited plan memo remain separate from ranking. Before running the private diagnostics, use:

```sh
python scripts/check_private_inputs.py --require diagnostics
python scripts/check_entry_projection.py private/node-gk01-bundle.json private/md
python scripts/check_entry_slowstart.py private/node-gk01-bundle.json private/md
python scripts/check_entry_branch.py private/node-gk01-bundle.json private/md
```

Input preflight is not runtime validation; the actual M13 private diagnostics have not yet been executed in the new environment. Rankings and unsupported-effect guards are unchanged. See [M13 scope and verification](docs/m13-entry-projection.md).

## M14 — independent product tools

Start a read-only history and timeline workspace with only a local backup (no legacy HTML or generated engine):

```sh
python scripts/data_workspace.py private/backup.json --port 8765
```

Omit the backup argument to run the independent damage tools alone. The regular app also exposes history, raw JSON details and explicit source/working/session exports. Without the optional native catalog the workspace is read-only and does not analyze. With that catalog the separate native candidate can analyze, but learning remains inactive. Older backups are not silently promoted to the current engine. See [M14](docs/m14-product-tools.md).

## Independent secondary catalogue (M15.1)

The pinned Showdown source can be built locally and projected into a private versioned catalogue without the HTML. It also exposes an explicit six-build validator using the actual secondary M-D rules. This is not official legality or complete simulation. See [M15 source setup](docs/m15-native-catalog.md). With a generated JSON and its printed SHA-256, launch the independent catalog-backed Team Builder, coverage diagnostics and damage/speed tools using the instructions in [M15 native workspace](docs/m15-native-workspace.md). No upstream runtime or legacy kernel is required for ordinary workspace use.

## Contributing

Develop on a branch; keep knowledge updates, behavior changes and refactors separate. Explain the evidence, invariant, before/after behavior and verification limits in each pull request. Do not upload personal backups or raw logs. Only reviewed synthetic fixtures and approved third-party data may be committed.

This is an unofficial fan project, not affiliated with Nintendo, The Pokémon Company or Game Freak. Pokémon names and related intellectual property belong to their respective owners. Redistribution of third-party datasets and assets is subject to their respective terms; a project-wide license has not yet been selected.
