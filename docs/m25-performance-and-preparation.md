# M25 — performance, local preparation, private review

## Execution policy (no new ranking revision)

The recommendation remains native-decision-m23-v1. M25's direct pressure
evaluation visits exactly the damaging actions contributing to the
existing deduplicated next-pressure score, without allocating irrelevant
switch/status candidates or resolving the same target twice. It does not
change legal action generation, score, branch count, or T1/T2 semantics.

Independent base lead/Mega, fixed-quartet reserve, and winning-quartet
refinement tasks are evaluated by workers. Each task uses the same
catalog, own build, rival hypotheses, bounds and resolved board scoring.
Results are assembled in original task order, not completion order;
branch totals and reused winning mode are preserved. Caches are local to
each task rather than shared across them. No partial results are accepted
as a successful preview. A failed batch is an error, not a silent fallback.
The browser provides sequential, two-worker and four-worker execution.
Competitive Trial selects two if at least two logical CPUs are reported;
M16 is unchanged and the ordinary M23 workspace remains sequential by
default. Browser cancellation terminates the parent worker; the nested
pool is closed on normal completion/failure. Two-worker performance varies
by CPU quota, memory and roster; no universal 8 s promise.

## Verification

- b057452 source CI 48674179081: exact compact control -> direct
  snapshots, 17.118 -> 15.891 s, 164,840 branches. M25.3 source
  48675119245 repeated 14.348 -> 13.303 s.
- 6e54ee5 source 48675353141: compact control 12.308 s, direct
  11.470 s, two real Node workers 7.083 s. Full unified preview and
  Live snapshot equal, 164,840 branches. 4e72625 source 48675676499:
  11.714 -> 11.288 -> 6.798 s. Public browser two-worker CLI restart
  and evidence path PASS.
- 547f17b source 48676123251: additional paired control 10.380 ->
  9.696 -> 6.335 s on the same source fixture. Three distinct
  source-validated cold-start rosters, 476,506 branches in total,
  six reveals; full snapshot equality between sequential compact,
  direct sequential and two-worker direct. Hardest team also compared
  four workers. All original 50 bounded M16 previews retained.

| Team | Compact sequential | Direct sequential | Two workers | Four workers |
|---|---:|---:|---:|---:|
| Two Mega candidates | 13.318 s | 12.620 s | 7.761 s | 8.105 s |
| No own Mega | 11.808 s | 10.808 s | 7.171 s | — |
| One Mega, provided rival draft | 3.776 s | 3.542 s | 2.654 s | — |

These are one paired cold-start run on CI, not timings measured on the
user's machine. No tactical branch pruning. Prior M23 negative
withheld-response case is preserved by exact parity. No improvement in
competitive decision quality is asserted for an execution optimization.

- 547f17b public CI 48676123381: 212 Node, 106 Python, four real
  Chromium flows. Two/four browser worker snapshot parity and cancellation.
- 506cac6 public CI 48676364114: 212 Node, 107 Python, trial preview
  recording gate and optional notes (including recovered session) pass.
  Two response-write BrokenPipeErrors during a cancelled connection were
  observed; e8bcbb2 handles these transport disconnects only, with a
  targeted test. Application serialization failures still propagate.
- 8935997 public 48676678764: 212 Node and 109 Python, four real
  Chromium flows, no page errors. Snapshot comparison and setup
  orchestration tests passed. e8bcbb2 selects two workers in trial after
  the source parity gate; see its final functional CI for verification.

## First-time setup

Python runtime has no third-party dependencies. Node 22.18+ and Git
are needed only for building the source catalog, or for offline private
A/B analysis. Linux/macOS/WSL inside Linux filesystem (Linux CI only);
native Windows remains unsupported.

With an existing trusted inert catalog and its compiler-printed hash:

    python3 scripts/prepare_trial.py --catalog /path/to/showdown-md.json --sha256 COMPILER_PRINTED_SHA256 --backup /path/to/backup.json
    python3 scripts/trial.py check
    python3 scripts/trial.py

Omit backup for new workspace. Adoption copies bytes, validates hash
and backup structure, accepts an identical file, rejects differing
existing data, and creates private/trial.json exclusively. Actual
catalog adoption and trial check passed in source CI 48675676499 and
48676123251. Fresh build orchestration is covered by a simulated
subprocess test; full new fetch/build through that wrapper is not yet
independently verified (the component compiler steps run in source CI).

If the catalog does not exist, use a disposable environment without
private user data:

    python3 scripts/prepare_trial.py --build-catalog --accept-upstream-risk --catalog-only

This explicitly fetches only the pinned upstream commit, installs the
pinned dependencies with npm lifecycle scripts disabled, builds the
trusted checkout, runs source catalog controls and generates inert JSON.
It runs external upstream code: a temporary directory is not a
security sandbox. Prior upstream dependency audit findings remain
unresolved; do not run the upstream server or build in a sensitive
environment. Copy only the resulting catalog and its printed SHA-256
into the normal trial environment and adopt it there. No generated
catalog is published by this project. The normal launcher has no
network download or upstream execution.

## Private review and provenance

The selected team's complete explicitly exported current draft is the
input, not inferred historical builds. Prepare an A/B case pack from
an actual backup and that draft:

    node scripts/prepare_native_review.mjs private/catalog/showdown-md.json PRINTED_SHA256 private/backup.json private/draft.json TEAM_KEY private/new-cases.json
    node scripts/compare_native_private.mjs private/catalog/showdown-md.json PRINTED_SHA256 private/new-cases.json private/new-review.json

The preparer uses the pinned native catalog identity index to resolve
the six recorded preview names and the two reveal names. Mega form
aliases map back to a unique original base slot only through the
source's explicit stone/form mapping. Unknown or ambiguous identities
are excluded with reasons, never guessed. No Mega activation timing,
actual selection or rival build inferred. Current draft must pass
projected audit, which is not official legality. No result, later
timeline, candidate snapshot or opponent model enters the engine.
At most 30 explicitly bounded cases; reports remain private.
This is a current-build comparison, not a historical replay.

Compare archive versions without rewriting metadata or merging logs:

    python3 scripts/compare_backup_versions.py private/older.json private/newer.json

Matches explicit stable IDs, reports changes and missing/new records,
and distinguishes raw member fields, cosmetic-only positions and
convertible combat-projection differences. Do not use current builds
to reconstruct missing historical data.

## Feedback

Competitive Trial M23 requires an explicit saved preview before adapting
the revealed pair. A reveal must still be explicitly recorded for the
actual selection. Optional free text notes up to 2,000 characters
preserve observed actions/failures and other relevant battle context.
New session resets notes, including recovery form isolation.
No automated parsing or ranking update. Existing journal events remain
unchanged. Full private evidence export includes notes.

## Remaining blockers

Real Aegis audit and A/B have NOT been executed: local environment
could not obtain the trusted compiled catalog/checkout. Older
Engine 48 and Engine 51 backups were locally compared structurally;
the exact current Engine 52 and I5b/GK-01 references remain unavailable.
No historical replay certification, official game legality certification,
or active learning. Full T2+ and additional mechanics/priors still
partial. Main unchanged, no private logs or generated data committed.
